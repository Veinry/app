package com.veinry.app

import android.content.Context
import android.database.Cursor
import android.database.MatrixCursor
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import android.provider.DocumentsContract.Root
import android.provider.DocumentsProvider
import android.webkit.MimeTypeMap
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.util.Locale

class VeinryDocumentsProvider : DocumentsProvider() {
    companion object {
        const val ROOT_ID = "veinry_data"
        const val ROOT_DOCUMENT_ID = "."

        private val DEFAULT_ROOT_PROJECTION = arrayOf(
            Root.COLUMN_ROOT_ID,
            Root.COLUMN_MIME_TYPES,
            Root.COLUMN_FLAGS,
            Root.COLUMN_ICON,
            Root.COLUMN_TITLE,
            Root.COLUMN_SUMMARY,
            Root.COLUMN_DOCUMENT_ID,
            Root.COLUMN_AVAILABLE_BYTES,
        )

        private val DEFAULT_DOCUMENT_PROJECTION = arrayOf(
            Document.COLUMN_DOCUMENT_ID,
            Document.COLUMN_MIME_TYPE,
            Document.COLUMN_DISPLAY_NAME,
            Document.COLUMN_LAST_MODIFIED,
            Document.COLUMN_FLAGS,
            Document.COLUMN_SIZE,
        )

        fun rootDir(context: Context): File {
            val raw = context.applicationInfo?.dataDir?.takeIf { it.isNotBlank() }?.let(::File)
                ?: context.dataDir
            return try {
                raw.canonicalFile
            } catch (_: IOException) {
                raw.absoluteFile
            }
        }

        fun documentIdForPath(context: Context, target: File): String {
            val root = rootDir(context)
            val resolved = try {
                target.canonicalFile
            } catch (_: IOException) {
                target.absoluteFile
            }
            val rootPath = root.path.trimEnd(File.separatorChar)
            val targetPath = resolved.path.trimEnd(File.separatorChar)
            if (targetPath == rootPath) {
                return ROOT_DOCUMENT_ID
            }
            val prefix = "$rootPath${File.separator}"
            return if (targetPath.startsWith(prefix)) {
                targetPath.substring(prefix.length).replace(File.separatorChar, '/').ifEmpty { ROOT_DOCUMENT_ID }
            } else {
                ROOT_DOCUMENT_ID
            }
        }
    }

    private fun appContext(): Context {
        return context ?: throw IllegalStateException("DocumentsProvider context unavailable")
    }

    private fun resolveFile(documentId: String?): File {
        val root = rootDir(appContext())
        if (documentId.isNullOrBlank() || documentId == ROOT_DOCUMENT_ID) {
            return root
        }
        val cleanRel = documentId.trimStart('/').replace('/', File.separatorChar)
        val candidate = File(root, cleanRel)
        val canonicalRoot = root.path.trimEnd(File.separatorChar)
        val canonicalCandidate = try {
            candidate.canonicalFile
        } catch (_: IOException) {
            throw FileNotFoundException("Invalid document path: $documentId")
        }
        val candidatePath = canonicalCandidate.path.trimEnd(File.separatorChar)
        if (candidatePath != canonicalRoot && !candidatePath.startsWith("$canonicalRoot${File.separator}")) {
            throw FileNotFoundException("Path escapes Veinry root: $documentId")
        }
        if (!canonicalCandidate.exists()) {
            throw FileNotFoundException("Document not found: $documentId")
        }
        return canonicalCandidate
    }

    private fun docIdForFile(file: File): String {
        return documentIdForPath(appContext(), file)
    }

    private fun mimeTypeForFile(file: File): String {
        if (file.isDirectory) return Document.MIME_TYPE_DIR
        val ext = file.extension.lowercase(Locale.ROOT)
        if (ext.isNotEmpty()) {
            val mapped = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext)
            if (!mapped.isNullOrBlank()) return mapped
        }
        return "application/octet-stream"
    }

    private fun includeFile(cursor: MatrixCursor, docId: String?, fileOverride: File? = null) {
        val file = fileOverride ?: resolveFile(docId)
        val resolvedId = docId ?: docIdForFile(file)
        val isRoot = resolvedId == ROOT_DOCUMENT_ID
        var flags = 0
        if (file.isDirectory) {
            if (file.canWrite()) {
                flags = flags or Document.FLAG_DIR_SUPPORTS_CREATE
            }
        } else if (file.canWrite()) {
            flags = flags or Document.FLAG_SUPPORTS_WRITE
        }
        if (!isRoot && file.parentFile?.canWrite() == true) {
            flags = flags or Document.FLAG_SUPPORTS_DELETE or Document.FLAG_SUPPORTS_RENAME
        }

        val displayName = if (isRoot) "Veinry" else file.name
        val row = cursor.newRow()
        row.add(Document.COLUMN_DOCUMENT_ID, resolvedId)
        row.add(Document.COLUMN_DISPLAY_NAME, displayName)
        row.add(Document.COLUMN_SIZE, if (file.isDirectory) 0L else file.length())
        row.add(Document.COLUMN_MIME_TYPE, mimeTypeForFile(file))
        row.add(Document.COLUMN_LAST_MODIFIED, file.lastModified())
        row.add(Document.COLUMN_FLAGS, flags)
    }

    override fun onCreate(): Boolean = true

    override fun queryRoots(projection: Array<out String>?): Cursor {
        val ctx = appContext()
        val root = rootDir(ctx)
        val result = MatrixCursor(projection ?: DEFAULT_ROOT_PROJECTION)
        val row = result.newRow()
        row.add(Root.COLUMN_ROOT_ID, ROOT_ID)
        row.add(
            Root.COLUMN_FLAGS,
            Root.FLAG_SUPPORTS_CREATE or Root.FLAG_LOCAL_ONLY or Root.FLAG_SUPPORTS_IS_CHILD
        )
        row.add(Root.COLUMN_TITLE, "Veinry")
        row.add(Root.COLUMN_SUMMARY, "Instances & Bedrock data")
        row.add(Root.COLUMN_DOCUMENT_ID, ROOT_DOCUMENT_ID)
        row.add(Root.COLUMN_MIME_TYPES, "*/*")
        row.add(Root.COLUMN_AVAILABLE_BYTES, root.usableSpace)
        row.add(Root.COLUMN_ICON, R.mipmap.ic_launcher)
        return result
    }

    override fun queryDocument(documentId: String?, projection: Array<out String>?): Cursor {
        val result = MatrixCursor(projection ?: DEFAULT_DOCUMENT_PROJECTION)
        includeFile(result, documentId)
        return result
    }

    override fun queryChildDocuments(
        parentDocumentId: String?,
        projection: Array<out String>?,
        sortOrder: String?
    ): Cursor {
        val parent = resolveFile(parentDocumentId)
        val result = MatrixCursor(projection ?: DEFAULT_DOCUMENT_PROJECTION)
        val children = parent.listFiles()?.sortedWith(
            compareBy<File>({ !it.isDirectory }, { it.name.lowercase(Locale.ROOT) })
        ).orEmpty()
        for (child in children) {
            includeFile(result, docIdForFile(child), child)
        }
        return result
    }

    override fun isChildDocument(parentDocumentId: String?, documentId: String?): Boolean {
        return try {
            val parent = resolveFile(parentDocumentId)
            val child = resolveFile(documentId)
            val p = parent.path.trimEnd(File.separatorChar)
            val c = child.path.trimEnd(File.separatorChar)
            c == p || c.startsWith("$p${File.separator}")
        } catch (_: FileNotFoundException) {
            false
        }
    }

    override fun findDocumentPath(
        parentDocumentId: String?,
        childDocumentId: String
    ): DocumentsContract.Path {
        val parent = resolveFile(parentDocumentId)
        val child = resolveFile(childDocumentId)
        val parentPath = parent.path.trimEnd(File.separatorChar)
        val childPath = child.path.trimEnd(File.separatorChar)
        if (childPath != parentPath && !childPath.startsWith("$parentPath${File.separator}")) {
            throw FileNotFoundException("$childDocumentId is not under $parentDocumentId")
        }
        val pathIds = mutableListOf<String>()
        var cursorFile: File? = child
        while (cursorFile != null) {
            pathIds.add(docIdForFile(cursorFile))
            if (cursorFile.path.trimEnd(File.separatorChar) == parentPath) {
                break
            }
            cursorFile = cursorFile.parentFile
        }
        pathIds.reverse()
        val rootId = if (parentDocumentId.isNullOrBlank() || parentDocumentId == ROOT_DOCUMENT_ID) {
            ROOT_ID
        } else {
            null
        }
        return DocumentsContract.Path(rootId, pathIds)
    }

    override fun openDocument(
        documentId: String?,
        mode: String,
        signal: CancellationSignal?
    ): ParcelFileDescriptor {
        val file = resolveFile(documentId)
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.parseMode(mode))
    }

    override fun createDocument(parentDocumentId: String?, mimeType: String, displayName: String): String {
        val parent = resolveFile(parentDocumentId)
        if (!parent.isDirectory) {
            throw FileNotFoundException("Parent is not a directory: $parentDocumentId")
        }
        val safeName = File(displayName).name
        if (safeName.isBlank() || safeName == "." || safeName == "..") {
            throw FileNotFoundException("Invalid name: $displayName")
        }
        var target = File(parent, safeName)
        if (target.exists()) {
            val base = target.nameWithoutExtension
            val ext = target.extension
            var idx = 1
            while (target.exists() && idx < 1000) {
                val candidateName = if (ext.isEmpty()) "$base ($idx)" else "$base ($idx).$ext"
                target = File(parent, candidateName)
                idx++
            }
        }
        val ok = if (mimeType == Document.MIME_TYPE_DIR) {
            target.mkdir()
        } else {
            target.createNewFile()
        }
        if (!ok) {
            throw FileNotFoundException("Failed to create document: ${target.absolutePath}")
        }
        return docIdForFile(target)
    }

    override fun deleteDocument(documentId: String?) {
        val target = resolveFile(documentId)
        if (docIdForFile(target) == ROOT_DOCUMENT_ID) {
            throw FileNotFoundException("Cannot delete root directory")
        }
        if (!target.deleteRecursively()) {
            throw FileNotFoundException("Failed to delete: $documentId")
        }
    }

    override fun removeDocument(documentId: String?, parentDocumentId: String?) {
        deleteDocument(documentId)
    }

    override fun renameDocument(documentId: String?, displayName: String): String {
        val target = resolveFile(documentId)
        if (docIdForFile(target) == ROOT_DOCUMENT_ID) {
            throw FileNotFoundException("Cannot rename root directory")
        }
        val safeName = File(displayName).name
        if (safeName.isBlank() || safeName == "." || safeName == "..") {
            throw FileNotFoundException("Invalid target name: $displayName")
        }
        val dest = File(target.parentFile, safeName)
        if (dest.exists() || !target.renameTo(dest)) {
            throw FileNotFoundException("Failed to rename $documentId to $safeName")
        }
        return docIdForFile(dest)
    }
}
