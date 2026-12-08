import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  Bold,
  ChevronDown,
  ChevronsUpDown,
  Code,
  FileCode,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Info,
  Italic,
  Keyboard,
  Link as LinkIcon,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Strikethrough,
  Superscript,
  Table,
  Undo2,
} from 'lucide-react';
import { FieldError, fieldInvalidClass } from './FormFieldError';
import { MarkdownView } from './MarkdownView';

type ToolbarMenuKind = 'heading' | 'callout' | 'code' | 'table' | null;

const CODE_LANGUAGES = [
  { id: 'json', label: 'JSON', sample: '{\n  "format_version": 2\n}' },
  { id: 'ts', label: 'TypeScript', sample: 'console.warn("Hello Bedrock");' },
  { id: 'mcfunction', label: 'mcfunction', sample: 'say Hello @a' },
  { id: 'bash', label: 'Bash / Shell', sample: 'vein dev' },
  { id: 'yaml', label: 'YAML', sample: 'name: my-pack' },
  { id: '', label: 'Plain text', sample: 'code block' },
] as const;

const CALLOUT_KINDS = [
  { id: 'NOTE', label: 'Note', desc: 'Neutral information' },
  { id: 'TIP', label: 'Tip', desc: 'Helpful advice' },
  { id: 'IMPORTANT', label: 'Important', desc: 'Key requirement' },
  { id: 'WARNING', label: 'Warning', desc: 'Caution notice' },
  { id: 'CAUTION', label: 'Caution', desc: 'Breaking or risky action' },
] as const;

export function MarkdownEditor({
  id,
  label,
  value,
  onChange,
  placeholder,
  rows = 6,
  error,
  showToolbar = true,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  rows?: number;
  error?: string | null;
  showToolbar?: boolean;
}) {
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [openMenu, setOpenMenu] = useState<ToolbarMenuKind>(null);
  const [tableHover, setTableHover] = useState<{ rows: number; cols: number }>({
    rows: 2,
    cols: 3,
  });
  const [undoStack, setUndoStack] = useState<string[]>([]);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const commitChange = (nextValue: string, selectStart?: number, selectEnd?: number) => {
    setUndoStack((prev) => [...prev.slice(-24), value]);
    onChange(nextValue);
    setOpenMenu(null);

    if (selectStart !== undefined && selectEnd !== undefined) {
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(selectStart, selectEnd);
      });
    }
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    onChange(previous);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const applyFormat = (before: string, after: string, fallbackText: string) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const selected = value.slice(start, end);
    const inner = selected || fallbackText;
    const next = `${value.slice(0, start)}${before}${inner}${after}${value.slice(end)}`;
    const nextStart = start + before.length;
    commitChange(next, nextStart, nextStart + inner.length);
  };

  const applyLinePrefix = (prefix: string, fallbackText: string) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallbackText;
    const formatted = selected
      .split('\n')
      .map((line) => `${prefix}${line}`)
      .join('\n');
    const needsLeadingNewline = start > 0 && value[start - 1] !== '\n';
    const lead = needsLeadingNewline ? '\n' : '';
    const next = `${value.slice(0, start)}${lead}${formatted}${value.slice(end)}`;
    const selStart = start + lead.length + prefix.length;
    commitChange(next, selStart, start + lead.length + formatted.length);
  };

  const applyBlockSnippet = (snippet: string, selectTerm?: string) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;

    const beforeText = value.slice(0, start);
    const afterText = value.slice(end);
    const lead =
      beforeText.length === 0
        ? ''
        : beforeText.endsWith('\n\n')
          ? ''
          : beforeText.endsWith('\n')
            ? '\n'
            : '\n\n';
    const trail =
      afterText.length === 0
        ? ''
        : afterText.startsWith('\n\n')
          ? ''
          : afterText.startsWith('\n')
            ? '\n'
            : '\n\n';

    const next = `${beforeText}${lead}${snippet}${trail}${afterText}`;
    if (selectTerm) {
      const idx = snippet.indexOf(selectTerm);
      if (idx >= 0) {
        const s = beforeText.length + lead.length + idx;
        commitChange(next, s, s + selectTerm.length);
        return;
      }
    }
    const cursor = beforeText.length + lead.length + snippet.length;
    commitChange(next, cursor, cursor);
  };

  const insertTable = (dataRows: number, cols: number) => {
    const headers = Array.from({ length: cols }, (_, c) =>
      c === 0 ? 'Column 1' : `Column ${c + 1}`,
    );
    const headerRow = `| ${headers.join(' | ')} |`;
    const sepRow = `| ${Array.from({ length: cols }, () => '---').join(' | ')} |`;
    const bodyRows = Array.from(
      { length: dataRows },
      (_, r) =>
        `| ${Array.from({ length: cols }, (_, c) => `Cell ${r + 1}-${c + 1}`).join(' | ')} |`,
    );
    applyBlockSnippet([headerRow, sepRow, ...bodyRows].join('\n'), 'Column 1');
  };

  const insertCitation = () => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;

    const existingNums = new Set<number>();
    for (const m of value.matchAll(/\[\^(\d+)\]/g)) {
      const n = Number.parseInt(m[1], 10);
      if (!Number.isNaN(n)) existingNums.add(n);
    }
    let nextNum = 1;
    while (existingNums.has(nextNum)) nextNum += 1;

    const marker = `[^${nextNum}]`;
    const withMarker = `${value.slice(0, start)}${marker}${value.slice(end)}`;
    const hasTrailingFootnote = /\[\^\d+\]:[^\n]*\s*$/.test(withMarker);
    const sep = withMarker.trim().length === 0 ? '' : hasTrailingFootnote ? '\n' : '\n\n';
    const defText = 'Citation source';
    const defLine = `[^${nextNum}]: ${defText}`;
    const next = `${withMarker.replace(/\s+$/, '')}${sep}${defLine}`;
    const defStart = next.length - defText.length;
    commitChange(next, defStart, next.length);
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const isMod = e.ctrlKey || e.metaKey;
    if (isMod && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === 'b') {
        e.preventDefault();
        applyFormat('**', '**', 'bold text');
        return;
      }
      if (key === 'i') {
        e.preventDefault();
        applyFormat('*', '*', 'italic text');
        return;
      }
      if (key === 'k') {
        e.preventDefault();
        applyFormat('[', '](https://example.com)', 'link text');
        return;
      }
      if (key === 'e') {
        e.preventDefault();
        applyFormat('`', '`', 'code');
        return;
      }
    }

    if (e.key === 'Tab') {
      const el = textareaRef.current;
      if (!el) return;
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const currentLine = value.slice(lineStart, value.indexOf('\n', start) === -1 ? value.length : value.indexOf('\n', start));
      const isMultiLine = start !== end && value.slice(start, end).includes('\n');
      const isList = /^\s*(?:[-*+] |\d+\. )/.test(currentLine);

      if (isMultiLine || isList) {
        e.preventDefault();
        const blockEndRaw = value.indexOf('\n', end);
        const blockEnd = blockEndRaw === -1 ? value.length : blockEndRaw;
        const selectedBlock = value.slice(lineStart, blockEnd);
        const updatedLines = selectedBlock.split('\n').map((line) => {
          if (e.shiftKey) {
            return line.startsWith('  ') ? line.slice(2) : line.replace(/^\t/, '');
          }
          return `  ${line}`;
        });
        const joined = updatedLines.join('\n');
        const next = `${value.slice(0, lineStart)}${joined}${value.slice(blockEnd)}`;
        commitChange(next, lineStart, lineStart + joined.length);
      }
    }
  };

  const lineCount = value.length === 0 ? 0 : value.split('\n').length;
  const charCount = value.length;

  const toolBtnClass =
    'inline-flex h-7 cursor-pointer items-center justify-center gap-1 rounded-xs border border-transparent px-1.5 text-muted transition hover:border-border hover:bg-surface hover:text-accent';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block font-mono text-sm font-bold text-muted" htmlFor={id}>
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('write')}
            className={`cursor-pointer rounded-xs border-2 px-2.5 py-1 text-xs font-bold transition ${
              tab === 'write'
                ? 'border-accent/60 bg-icon-bg text-accent'
                : 'border-transparent text-muted hover:text-main'
            }`}
          >
            Write
          </button>
          <button
            type="button"
            onClick={() => setTab('preview')}
            className={`cursor-pointer rounded-xs border-2 px-2.5 py-1 text-xs font-bold transition ${
              tab === 'preview'
                ? 'border-accent/60 bg-icon-bg text-accent'
                : 'border-transparent text-muted hover:text-main'
            }`}
          >
            Preview
          </button>
        </div>
      </div>

      {tab === 'write' ? (
        <div className="space-y-1.5">
          {showToolbar && (
            <div
              ref={toolbarRef}
              role="toolbar"
              aria-label={`${label} formatting toolbar`}
              className="mc-slot relative flex flex-wrap items-center gap-0.5 p-1.5"
            >
              {/* Heading Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  title="Heading"
                  aria-label="Heading"
                  aria-expanded={openMenu === 'heading'}
                  aria-haspopup="menu"
                  onClick={() => setOpenMenu((m) => (m === 'heading' ? null : 'heading'))}
                  className={`${toolBtnClass} ${openMenu === 'heading' ? 'border-border bg-surface text-accent' : ''}`}
                >
                  <Heading2 className="h-4 w-4 shrink-0" />
                  <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
                </button>
                {openMenu === 'heading' && (
                  <div
                    role="menu"
                    aria-label="Heading levels"
                    className="mc-panel absolute left-0 top-full z-30 mt-1.5 w-44 space-y-0.5 p-1.5 shadow-xl"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => applyLinePrefix('# ', 'Heading 1')}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-xs px-2.5 py-1.5 text-left text-sm font-black text-main hover:bg-icon-bg hover:text-accent"
                    >
                      <Heading1 className="h-4 w-4 shrink-0 text-accent" />
                      <span>Heading 1</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => applyLinePrefix('## ', 'Heading 2')}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-xs px-2.5 py-1.5 text-left text-sm font-extrabold text-main hover:bg-icon-bg hover:text-accent"
                    >
                      <Heading2 className="h-4 w-4 shrink-0 text-accent" />
                      <span>Heading 2</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => applyLinePrefix('### ', 'Heading 3')}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-xs px-2.5 py-1.5 text-left text-sm font-bold text-main hover:bg-icon-bg hover:text-accent"
                    >
                      <Heading3 className="h-4 w-4 shrink-0 text-accent" />
                      <span>Heading 3</span>
                    </button>
                  </div>
                )}
              </div>

              <span aria-hidden="true" className="mx-1 h-4 w-px bg-border" />

              {/* Inline Text Formatting */}
              <button
                type="button"
                title="Bold (Ctrl+B)"
                aria-label="Bold"
                onClick={() => applyFormat('**', '**', 'bold text')}
                className={toolBtnClass}
              >
                <Bold className="h-4 w-4 shrink-0" />
              </button>
              <button
                type="button"
                title="Italic (Ctrl+I)"
                aria-label="Italic"
                onClick={() => applyFormat('*', '*', 'italic text')}
                className={toolBtnClass}
              >
                <Italic className="h-4 w-4 shrink-0" />
              </button>
              <button
                type="button"
                title="Strikethrough"
                aria-label="Strikethrough"
                onClick={() => applyFormat('~~', '~~', 'strikethrough')}
                className={toolBtnClass}
              >
                <Strikethrough className="h-4 w-4 shrink-0" />
              </button>
              <button
                type="button"
                title="Inline code (Ctrl+E)"
                aria-label="Inline code"
                onClick={() => applyFormat('`', '`', 'code')}
                className={toolBtnClass}
              >
                <Code className="h-4 w-4 shrink-0" />
              </button>
              <button
                type="button"
                title="Keyboard shortcut (<kbd>)"
                aria-label="Keyboard key"
                onClick={() => applyFormat('<kbd>', '</kbd>', 'Ctrl')}
                className={toolBtnClass}
              >
                <Keyboard className="h-4 w-4 shrink-0" />
              </button>

              <span aria-hidden="true" className="mx-1 h-4 w-px bg-border" />

              {/* Links, Media & Citations */}
              <button
                type="button"
                title="Link (Ctrl+K)"
                aria-label="Link"
                onClick={() => applyFormat('[', '](https://example.com)', 'link text')}
                className={toolBtnClass}
              >
                <LinkIcon className="h-4 w-4 shrink-0" />
              </button>
              <button
                type="button"
                title="Image"
                aria-label="Image"
                onClick={() =>
                  applyBlockSnippet('![Image description](https://example.com/image.png)', 'Image description')
                }
                className={toolBtnClass}
              >
                <ImagePlus className="h-4 w-4 shrink-0" />
              </button>
              <button
                type="button"
                title="Citation footnote ([^1])"
                aria-label="Citation"
                onClick={insertCitation}
                className={toolBtnClass}
              >
                <Superscript className="h-4 w-4 shrink-0" />
              </button>

              <span aria-hidden="true" className="mx-1 h-4 w-px bg-border" />

              {/* Lists, Quote, Callouts & Divider */}
              <button
                type="button"
                title="Bullet list"
                aria-label="Bullet list"
                onClick={() => applyLinePrefix('- ', 'List item')}
                className={toolBtnClass}
              >
                <List className="h-4 w-4 shrink-0" />
              </button>
              <button
                type="button"
                title="Numbered list"
                aria-label="Numbered list"
                onClick={() => applyLinePrefix('1. ', 'List item')}
                className={toolBtnClass}
              >
                <ListOrdered className="h-4 w-4 shrink-0" />
              </button>
              <button
                type="button"
                title="Task list"
                aria-label="Task list"
                onClick={() => applyLinePrefix('- [ ] ', 'Task item')}
                className={toolBtnClass}
              >
                <ListChecks className="h-4 w-4 shrink-0" />
              </button>
              <button
                type="button"
                title="Quote"
                aria-label="Quote"
                onClick={() => applyLinePrefix('> ', 'Quote')}
                className={toolBtnClass}
              >
                <Quote className="h-4 w-4 shrink-0" />
              </button>

              {/* Callout Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  title="Callout block"
                  aria-label="Callout"
                  aria-expanded={openMenu === 'callout'}
                  aria-haspopup="menu"
                  onClick={() => setOpenMenu((m) => (m === 'callout' ? null : 'callout'))}
                  className={`${toolBtnClass} ${openMenu === 'callout' ? 'border-border bg-surface text-accent' : ''}`}
                >
                  <Info className="h-4 w-4 shrink-0" />
                  <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
                </button>
                {openMenu === 'callout' && (
                  <div
                    role="menu"
                    aria-label="Callout types"
                    className="mc-panel absolute left-0 top-full z-30 mt-1.5 w-52 space-y-0.5 p-1.5 shadow-xl"
                  >
                    {CALLOUT_KINDS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        onClick={() =>
                          applyBlockSnippet(
                            `> [!${item.id}]\n> ${item.label} details here.`,
                            `${item.label} details here.`,
                          )
                        }
                        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xs px-2.5 py-1.5 text-left text-xs hover:bg-icon-bg"
                      >
                        <span className="font-bold text-main">{item.label}</span>
                        <span className="text-[11px] text-muted">{item.desc}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                title="Horizontal divider"
                aria-label="Horizontal rule"
                onClick={() => applyBlockSnippet('---')}
                className={toolBtnClass}
              >
                <Minus className="h-4 w-4 shrink-0" />
              </button>

              <span aria-hidden="true" className="mx-1 h-4 w-px bg-border" />

              {/* Code Block Language Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  title="Code block"
                  aria-label="Code block"
                  aria-expanded={openMenu === 'code'}
                  aria-haspopup="menu"
                  onClick={() => setOpenMenu((m) => (m === 'code' ? null : 'code'))}
                  className={`${toolBtnClass} ${openMenu === 'code' ? 'border-border bg-surface text-accent' : ''}`}
                >
                  <FileCode className="h-4 w-4 shrink-0" />
                  <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
                </button>
                {openMenu === 'code' && (
                  <div
                    role="menu"
                    aria-label="Code block languages"
                    className="mc-panel absolute left-0 top-full z-30 mt-1.5 w-44 space-y-0.5 p-1.5 shadow-xl"
                  >
                    {CODE_LANGUAGES.map((lang) => (
                      <button
                        key={lang.label}
                        type="button"
                        role="menuitem"
                        onClick={() =>
                          applyBlockSnippet(
                            `\`\`\`${lang.id}\n${lang.sample}\n\`\`\``,
                            lang.sample,
                          )
                        }
                        className="flex w-full cursor-pointer items-center justify-between rounded-xs px-2.5 py-1.5 text-left font-mono text-xs font-bold text-main hover:bg-icon-bg hover:text-accent"
                      >
                        <span>{lang.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Interactive Table Grid Picker */}
              <div className="relative">
                <button
                  type="button"
                  title="Insert table"
                  aria-label="Table"
                  aria-expanded={openMenu === 'table'}
                  aria-haspopup="dialog"
                  onClick={() => setOpenMenu((m) => (m === 'table' ? null : 'table'))}
                  className={`${toolBtnClass} ${openMenu === 'table' ? 'border-border bg-surface text-accent' : ''}`}
                >
                  <Table className="h-4 w-4 shrink-0" />
                  <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
                </button>
                {openMenu === 'table' && (
                  <div
                    role="dialog"
                    aria-label="Table dimensions"
                    className="mc-panel absolute right-0 top-full z-30 mt-1.5 w-44 space-y-2 p-2.5 shadow-xl sm:left-0 sm:right-auto"
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] font-bold text-muted">
                      <span>Insert Table</span>
                      <span className="text-accent">
                        {tableHover.cols} × {tableHover.rows}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {Array.from({ length: 4 }, (_, rIdx) =>
                        Array.from({ length: 5 }, (_, cIdx) => {
                          const r = rIdx + 1;
                          const c = cIdx + 1;
                          const active = r <= tableHover.rows && c <= tableHover.cols;
                          return (
                            <button
                              key={`${r}-${c}`}
                              type="button"
                              aria-label={`Insert ${c} by ${r} table`}
                              onMouseEnter={() => setTableHover({ rows: r, cols: c })}
                              onFocus={() => setTableHover({ rows: r, cols: c })}
                              onClick={() => insertTable(r, c)}
                              className={`h-5 w-full cursor-pointer rounded-xs border transition ${
                                active
                                  ? 'border-accent bg-accent/25'
                                  : 'border-border bg-icon-bg hover:border-accent/60'
                              }`}
                            />
                          );
                        }),
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                title="Collapsible details (<details>)"
                aria-label="Details"
                onClick={() =>
                  applyBlockSnippet(
                    '<details>\n<summary><strong>More details</strong></summary>\n\nHidden notes here\n\n</details>',
                    'Hidden notes here',
                  )
                }
                className={toolBtnClass}
              >
                <ChevronsUpDown className="h-4 w-4 shrink-0" />
              </button>

              {undoStack.length > 0 && (
                <button
                  type="button"
                  title="Undo last toolbar edit"
                  aria-label="Undo formatting"
                  onClick={handleUndo}
                  className={`${toolBtnClass} ml-auto`}
                >
                  <Undo2 className="h-4 w-4 shrink-0" />
                </button>
              )}
            </div>
          )}
          <textarea
            ref={textareaRef}
            id={id}
            rows={rows}
            aria-invalid={Boolean(error)}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleTextareaKeyDown}
            placeholder={placeholder}
            className={`mc-input w-full px-3 py-2 font-mono text-sm leading-relaxed ${fieldInvalidClass(Boolean(error))}`}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 font-mono text-[11px] text-muted/80">
            <span>
              {charCount.toLocaleString()} chars • {lineCount}{' '}
              {lineCount === 1 ? 'line' : 'lines'}
            </span>
            <span className="hidden sm:inline">
              Ctrl+B/I/K • Tables • &lt;details&gt; • [^1] citations
            </span>
          </div>
          <FieldError message={error} />
        </div>
      ) : (
        <div className="mc-slot min-h-[140px] p-4">
          {value.trim().length > 0 ? (
            <MarkdownView content={value} />
          ) : (
            <p className="text-sm text-muted">Nothing to preview yet.</p>
          )}
        </div>
      )}
    </div>
  );
}
