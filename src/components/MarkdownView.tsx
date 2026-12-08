import { Fragment, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Copy,
  FileCode2,
  Info,
  Lightbulb,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* Inline Markdown Renderer                                                   */
/* -------------------------------------------------------------------------- */

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern =
    /(!\[([^\]]*)\]\(([^)]+)\)|\[([^\]]+)\]\(([^)]+)\)|<(https?:\/\/[^>]+)>|<kbd>([^<]+)<\/kbd>|<br\s*\/?>|``([^`]+)``|`([^`]+)`|\*\*\*([^*]+)\*\*\*|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|\*([^*]+)\*|_([^_]+)_)/gi;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push(text.slice(lastIdx, match.index));
    }

    if (match[2] !== undefined && match[3] !== undefined) {
      // Inline image ![alt](url)
      const alt = match[2];
      const src = match[3].trim();
      if (isSafeHttpUrl(src)) {
        tokens.push(
          <img
            key={`${keyPrefix}-img-${idx++}`}
            src={src}
            alt={alt}
            loading="lazy"
            className="my-2 inline-block max-h-96 max-w-full rounded-xs border-2 border-border bg-icon-bg object-contain"
          />,
        );
      } else {
        tokens.push(alt);
      }
    } else if (match[4] !== undefined && match[5] !== undefined) {
      // Link [label](url)
      const label = match[4];
      const href = match[5].trim();
      if (isSafeHttpUrl(href)) {
        tokens.push(
          <a
            key={`${keyPrefix}-a-${idx++}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-accent underline decoration-accent/50 underline-offset-2 transition hover:text-accent/80 hover:decoration-accent"
          >
            {label}
          </a>,
        );
      } else {
        tokens.push(label);
      }
    } else if (match[6] !== undefined) {
      // Autolink <https://...>
      const href = match[6].trim();
      if (isSafeHttpUrl(href)) {
        tokens.push(
          <a
            key={`${keyPrefix}-auto-${idx++}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-accent underline decoration-accent/50 underline-offset-2 transition hover:text-accent/80 hover:decoration-accent"
          >
            {href}
          </a>,
        );
      } else {
        tokens.push(href);
      }
    } else if (match[7] !== undefined) {
      // <kbd>key</kbd>
      tokens.push(
        <kbd
          key={`${keyPrefix}-kbd-${idx++}`}
          className="mc-slot mx-0.5 inline-flex items-center px-1.5 py-0.5 font-mono text-[11px] font-bold text-main"
        >
          {match[7]}
        </kbd>,
      );
    } else if (match[0].toLowerCase().startsWith('<br')) {
      tokens.push(<br key={`${keyPrefix}-br-${idx++}`} />);
    } else if (match[8] !== undefined || match[9] !== undefined) {
      // Inline code ``...`` or `...`
      const codeText = match[8] ?? match[9];
      tokens.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="rounded-xs border border-border bg-icon-bg px-1.5 py-0.5 font-mono text-[0.85em] font-semibold text-accent"
        >
          {codeText}
        </code>,
      );
    } else if (match[10] !== undefined) {
      // ***bold italic***
      tokens.push(
        <strong key={`${keyPrefix}-bi-${idx++}`} className="font-bold italic text-main">
          {match[10]}
        </strong>,
      );
    } else if (match[11] !== undefined || match[12] !== undefined) {
      // **bold** or __bold__
      tokens.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-bold text-main">
          {match[11] ?? match[12]}
        </strong>,
      );
    } else if (match[13] !== undefined) {
      // ~~strikethrough~~
      tokens.push(
        <del key={`${keyPrefix}-s-${idx++}`} className="text-muted/75 line-through">
          {match[13]}
        </del>,
      );
    } else if (match[14] !== undefined || match[15] !== undefined) {
      // *italic* or _italic_
      tokens.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic text-main/90">
          {match[14] ?? match[15]}
        </em>,
      );
    }

    lastIdx = pattern.lastIndex;
  }

  if (lastIdx < text.length) {
    tokens.push(text.slice(lastIdx));
  }

  return tokens;
}

/* -------------------------------------------------------------------------- */
/* Enhanced Code Block with Language Header, Copy Button & Token Highlighting */
/* -------------------------------------------------------------------------- */

const CODE_TOKEN_RE =
  /(\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:const|let|var|function|return|import|export|from|type|interface|async|await|if|else|for|while|switch|case|break|default|true|false|null|undefined|fn|pub|struct|enum|impl|use|mod|match|trait|crate|execute|run|scoreboard|tellraw|gamerule|give|tp|summon|setblock|fill)\b|@[apse]\b|\b\d+(?:\.\d+)?\b)/g;

const KEYWORDS = new Set([
  'const',
  'let',
  'var',
  'function',
  'return',
  'import',
  'export',
  'from',
  'type',
  'interface',
  'async',
  'await',
  'if',
  'else',
  'for',
  'while',
  'switch',
  'case',
  'break',
  'default',
  'fn',
  'pub',
  'struct',
  'enum',
  'impl',
  'use',
  'mod',
  'match',
  'trait',
  'crate',
  'execute',
  'run',
  'scoreboard',
  'tellraw',
  'gamerule',
  'give',
  'tp',
  'summon',
  'setblock',
  'fill',
]);

const LITERALS = new Set(['true', 'false', 'null', 'undefined']);

function highlightCodeLine(line: string, lineKey: string): ReactNode {
  if (line.length === 0) return ' ';
  const nodes: ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;
  CODE_TOKEN_RE.lastIndex = 0;

  while ((match = CODE_TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(line.slice(lastIdx, match.index));
    }
    const tok = match[0];
    let cls = 'text-main';
    if (tok.startsWith('//') || tok.startsWith('#')) {
      cls = 'text-muted/75 italic';
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      const rest = line.slice(match.index + tok.length);
      cls = tok.startsWith('"') && /^\s*:/.test(rest) ? 'text-accent' : 'text-status-ok';
    } else if (tok.startsWith('@')) {
      cls = 'text-status-exp font-semibold';
    } else if (LITERALS.has(tok)) {
      cls = 'text-status-exp';
    } else if (KEYWORDS.has(tok)) {
      cls = 'text-accent font-semibold';
    } else if (/^\d/.test(tok)) {
      cls = 'text-logo-secondary';
    }
    nodes.push(
      <span key={`${lineKey}-${tokenIdx++}`} className={cls}>
        {tok}
      </span>,
    );
    lastIdx = CODE_TOKEN_RE.lastIndex;
  }

  if (lastIdx < line.length) {
    nodes.push(line.slice(lastIdx));
  }
  return nodes;
}

function MarkdownCodeBlock({
  code,
  language,
}: {
  code: string;
  language: string;
}) {
  const [copied, setCopied] = useState(false);
  const lines = code.split('\n');
  const displayLang = language ? language.toUpperCase() : 'TEXT';

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mc-slot overflow-hidden bg-[#090d13]">
      <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-sidebar/90 px-3.5 py-1.5">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-extrabold uppercase tracking-wider text-logo-secondary">
          <FileCode2 className="h-3.5 w-3.5 text-accent" />
          <span>{displayLang}</span>
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy code block"
          className="inline-flex cursor-pointer items-center gap-1 rounded-xs border border-border/80 bg-surface/60 px-2 py-0.5 font-mono text-[11px] font-bold text-muted transition hover:border-accent/60 hover:text-accent"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-status-ok" />
              <span className="text-status-ok">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto px-3.5 py-3 font-mono text-xs leading-6 text-main">
        <code>
          {lines.map((line, idx) => (
            <div key={idx} className="table-row">
              {lines.length > 1 && (
                <span
                  aria-hidden="true"
                  className="table-cell select-none pr-4 text-right text-[11px] text-muted/45"
                >
                  {idx + 1}
                </span>
              )}
              <span className="table-cell whitespace-pre">
                {highlightCodeLine(line, `cl-${idx}`)}
              </span>
            </div>
          ))}
        </code>
      </pre>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* GFM Pipe Table Parser                                                      */
/* -------------------------------------------------------------------------- */

type TableAlign = 'left' | 'center' | 'right';

function splitTableRow(raw: string): string[] {
  let trimmed = raw.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) {
    trimmed = trimmed.slice(0, -1);
  }
  const cells: string[] = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      current += '|';
      i += 1;
    } else if (trimmed[i] === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += trimmed[i];
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseTableAlignments(separatorLine: string): TableAlign[] | null {
  if (!separatorLine.includes('|') && !/^\s*:?-{3,}:?\s*$/.test(separatorLine)) {
    return null;
  }
  const cells = splitTableRow(separatorLine);
  if (cells.length === 0) return null;
  const aligns: TableAlign[] = [];
  for (const cell of cells) {
    if (!/^:?-{3,}:?$/.test(cell)) return null;
    if (cell.startsWith(':') && cell.endsWith(':')) {
      aligns.push('center');
    } else if (cell.endsWith(':')) {
      aligns.push('right');
    } else {
      aligns.push('left');
    }
  }
  return aligns;
}

function alignClass(align: TableAlign): string {
  if (align === 'center') return 'text-center';
  if (align === 'right') return 'text-right';
  return 'text-left';
}

/* -------------------------------------------------------------------------- */
/* Callouts & Lists                                                           */
/* -------------------------------------------------------------------------- */

type CalloutKind = 'note' | 'tip' | 'important' | 'warning' | 'caution';

const CALLOUT_STYLES: Record<
  CalloutKind,
  { label: string; borderClass: string; textClass: string; Icon: typeof Info }
> = {
  note: {
    label: 'Note',
    borderClass: 'border-accent/60 bg-accent/8',
    textClass: 'text-accent',
    Icon: Info,
  },
  tip: {
    label: 'Tip',
    borderClass: 'border-status-ok/60 bg-status-ok/8',
    textClass: 'text-status-ok',
    Icon: Lightbulb,
  },
  important: {
    label: 'Important',
    borderClass: 'border-logo-secondary/60 bg-logo-secondary/8',
    textClass: 'text-logo-secondary',
    Icon: Sparkles,
  },
  warning: {
    label: 'Warning',
    borderClass: 'border-status-exp/60 bg-status-exp/8',
    textClass: 'text-status-exp',
    Icon: AlertTriangle,
  },
  caution: {
    label: 'Caution',
    borderClass: 'border-status-err/60 bg-status-err/8',
    textClass: 'text-status-err',
    Icon: ShieldAlert,
  },
};

function isFenceStart(line: string): string | null {
  const m = line.match(/^\s*(```|~~~)(.*)$/);
  return m ? m[1] : null;
}

function isListLine(line: string): boolean {
  return /^\s*(?:[-*+] |\d+\. )/.test(line);
}

function isHorizontalRule(line: string): boolean {
  return /^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line);
}

function isDetailsOpenLine(line: string): { open: boolean } | null {
  const m = line.match(/^\s*<details(\s+open(?:\s*=\s*(?:"[^"]*"|'[^']*'|true))?)?\s*>\s*$/i);
  if (!m) return null;
  return { open: Boolean(m[1]) };
}

function renderListBlock(
  lines: string[],
  startIndex: number,
  keyPrefix: string,
  depth: number,
): { node: ReactNode; nextIndex: number } {
  const firstMatch = lines[startIndex].match(/^(\s*)([-*+] |\d+\. )(.*)$/);
  const baseIndent = firstMatch ? firstMatch[1].length : 0;
  const isOrdered = firstMatch ? /^\d+\. /.test(firstMatch[2]) : false;

  const items: Array<{ text: string; taskChecked: boolean | null; subNodes: ReactNode[] }> = [];
  let i = startIndex;

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') {
      if (i + 1 < lines.length && isListLine(lines[i + 1])) {
        i += 1;
        continue;
      }
      break;
    }
    const m = line.match(/^(\s*)([-*+] |\d+\. )(.*)$/);
    if (!m) break;
    const indent = m[1].length;
    const itemOrdered = /^\d+\. /.test(m[2]);

    if (indent < baseIndent) break;
    if (indent > baseIndent) {
      if (items.length > 0 && depth < 4) {
        const sub = renderListBlock(lines, i, `${keyPrefix}-sub-${i}`, depth + 1);
        items[items.length - 1].subNodes.push(sub.node);
        i = sub.nextIndex;
        continue;
      }
      break;
    }
    if (itemOrdered !== isOrdered) break;

    let rawText = m[3];
    let taskChecked: boolean | null = null;
    const taskMatch = rawText.match(/^\[( |x|X)\]\s+(.*)$/);
    if (taskMatch) {
      taskChecked = taskMatch[1].toLowerCase() === 'x';
      rawText = taskMatch[2];
    }

    items.push({ text: rawText, taskChecked, subNodes: [] });
    i += 1;
  }

  const ListTag = isOrdered ? 'ol' : 'ul';
  const hasTasks = items.some((it) => it.taskChecked !== null);
  const listClass = hasTasks
    ? 'space-y-1.5 pl-1 text-base text-muted'
    : isOrdered
      ? 'list-decimal space-y-1.5 pl-6 text-base text-muted marker:font-mono marker:font-bold marker:text-accent'
      : 'list-disc space-y-1.5 pl-6 text-base text-muted marker:text-accent';

  return {
    node: (
      <ListTag key={keyPrefix} className={listClass}>
        {items.map((item, idx) => (
          <li key={idx} className={item.taskChecked !== null ? 'list-none' : undefined}>
            {item.taskChecked !== null ? (
              <div className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className={`mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-xs border ${
                    item.taskChecked
                      ? 'border-accent bg-accent/20 text-accent'
                      : 'border-border bg-icon-bg text-transparent'
                  }`}
                >
                  {item.taskChecked && <Check className="h-3 w-3" />}
                </span>
                <span className={item.taskChecked ? 'text-muted/80 line-through' : 'text-main/90'}>
                  {renderInline(item.text, `${keyPrefix}-t-${idx}`)}
                </span>
              </div>
            ) : (
              <span>{renderInline(item.text, `${keyPrefix}-li-${idx}`)}</span>
            )}
            {item.subNodes.length > 0 && <div className="mt-1.5 space-y-1">{item.subNodes}</div>}
          </li>
        ))}
      </ListTag>
    ),
    nextIndex: i,
  };
}

/* -------------------------------------------------------------------------- */
/* Block Markdown Parser                                                      */
/* -------------------------------------------------------------------------- */

function renderMarkdownBlocks(
  lines: string[],
  keyPrefix: string,
  depth = 0,
): ReactNode[] {
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') {
      i += 1;
      continue;
    }

    // Fenced code blocks (``` or ~~~)
    const fence = isFenceStart(line);
    if (fence) {
      const lang = line.trim().slice(fence.length).trim().split(/\s+/)[0] ?? '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith(fence)) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith(fence)) {
        i += 1;
      }
      blocks.push(
        <MarkdownCodeBlock
          key={`${keyPrefix}-code-${blockKey++}`}
          code={codeLines.join('\n')}
          language={lang}
        />,
      );
      continue;
    }

    // <details> collapsible blocks
    const detailsOpen = isDetailsOpenLine(line);
    if (detailsOpen && depth < 4) {
      const innerLines: string[] = [];
      let nested = 1;
      i += 1;
      while (i < lines.length) {
        const cur = lines[i];
        if (isDetailsOpenLine(cur)) {
          nested += 1;
        } else if (/^\s*<\/details>\s*$/i.test(cur)) {
          nested -= 1;
          if (nested === 0) {
            i += 1;
            break;
          }
        }
        innerLines.push(cur);
        i += 1;
      }

      let summaryText = 'Details';
      const bodyLines: string[] = [];
      let inSummary = false;
      let summaryCaptured = false;
      const summaryBuf: string[] = [];

      for (const inner of innerLines) {
        if (!summaryCaptured) {
          const singleLineSummary = inner.match(/^\s*<summary>(.*?)<\/summary>\s*$/i);
          if (singleLineSummary) {
            summaryText = singleLineSummary[1].trim() || 'Details';
            summaryCaptured = true;
            continue;
          }
          if (/^\s*<summary>\s*$/i.test(inner)) {
            inSummary = true;
            continue;
          }
          if (inSummary) {
            if (/^\s*<\/summary>\s*$/i.test(inner)) {
              summaryText = summaryBuf.join(' ').trim() || 'Details';
              inSummary = false;
              summaryCaptured = true;
            } else {
              summaryBuf.push(inner.trim());
            }
            continue;
          }
        }
        bodyLines.push(inner);
      }

      const dKey = `${keyPrefix}-det-${blockKey++}`;
      blocks.push(
        <details
          key={dKey}
          open={detailsOpen.open}
          className="group mc-panel-muted overflow-hidden"
        >
          <summary className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-2.5 text-sm font-extrabold text-main transition select-none hover:bg-surface/65 [&::-webkit-details-marker]:hidden">
            <ChevronRight className="h-4 w-4 shrink-0 text-accent transition-transform duration-150 group-open:rotate-90" />
            <span>{renderInline(summaryText, `${dKey}-sum`)}</span>
          </summary>
          <div className="space-y-3 border-t border-border/80 bg-canvas/35 px-4 py-3">
            {renderMarkdownBlocks(bodyLines, dKey, depth + 1)}
          </div>
        </details>,
      );
      continue;
    }

    // Horizontal rule
    if (isHorizontalRule(line)) {
      blocks.push(
        <hr key={`${keyPrefix}-hr-${blockKey++}`} className="my-2 border-t-2 border-border/80" />,
      );
      i += 1;
      continue;
    }

    // Standalone image block ![alt](url)
    const standaloneImg = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (standaloneImg && isSafeHttpUrl(standaloneImg[2].trim())) {
      const alt = standaloneImg[1].trim();
      const src = standaloneImg[2].trim();
      blocks.push(
        <figure key={`${keyPrefix}-fig-${blockKey++}`} className="mc-slot inline-block max-w-full p-2">
          <img
            src={src}
            alt={alt}
            loading="lazy"
            className="max-h-[420px] max-w-full rounded-xs object-contain"
          />
          {alt && (
            <figcaption className="mt-1.5 text-center font-mono text-xs text-muted">
              {alt}
            </figcaption>
          )}
        </figure>,
      );
      i += 1;
      continue;
    }

    // GFM Pipe Table
    if (line.includes('|') && i + 1 < lines.length) {
      const alignments = parseTableAlignments(lines[i + 1]);
      if (alignments) {
        const headers = splitTableRow(line);
        i += 2;
        const bodyRows: string[][] = [];
        while (
          i < lines.length &&
          lines[i].trim() !== '' &&
          lines[i].includes('|') &&
          !isFenceStart(lines[i])
        ) {
          bodyRows.push(splitTableRow(lines[i]));
          i += 1;
        }
        const tKey = `${keyPrefix}-tbl-${blockKey++}`;
        blocks.push(
          <div key={tKey} className="mc-slot overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-border bg-sidebar/95">
                  {alignments.map((align, colIdx) => (
                    <th
                      key={colIdx}
                      className={`px-3.5 py-2.5 font-mono text-xs font-extrabold uppercase tracking-wider text-main ${alignClass(align)}`}
                    >
                      {renderInline(headers[colIdx] ?? '', `${tKey}-th-${colIdx}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {bodyRows.map((row, rowIdx) => (
                  <tr
                    key={rowIdx}
                    className="transition-colors even:bg-surface/25 hover:bg-surface/65"
                  >
                    {alignments.map((align, colIdx) => (
                      <td
                        key={colIdx}
                        className={`px-3.5 py-2.5 text-muted ${alignClass(align)}`}
                      >
                        {renderInline(row[colIdx] ?? '', `${tKey}-td-${rowIdx}-${colIdx}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        continue;
      }
    }

    // Headings # .. ######
    const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const hKey = `${keyPrefix}-h-${blockKey++}`;
      if (level === 1) {
        blocks.push(
          <h1 key={hKey} className="border-b-2 border-border pb-2 pt-2 text-2xl font-black text-main">
            {renderInline(text, hKey)}
          </h1>,
        );
      } else if (level === 2) {
        blocks.push(
          <h2 key={hKey} className="border-b border-border pb-1.5 pt-2.5 text-xl font-black text-main">
            {renderInline(text, hKey)}
          </h2>,
        );
      } else if (level === 3) {
        blocks.push(
          <h3 key={hKey} className="pt-2 text-lg font-extrabold text-main">
            {renderInline(text, hKey)}
          </h3>,
        );
      } else if (level === 4) {
        blocks.push(
          <h4 key={hKey} className="pt-1.5 text-base font-extrabold text-main">
            {renderInline(text, hKey)}
          </h4>,
        );
      } else {
        blocks.push(
          <h5 key={hKey} className="pt-1 font-mono text-sm font-extrabold uppercase tracking-wide text-accent">
            {renderInline(text, hKey)}
          </h5>,
        );
      }
      i += 1;
      continue;
    }

    // Blockquotes & GitHub-style Callouts (> [!NOTE], > [!TIP], ...)
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      const qKey = `${keyPrefix}-bq-${blockKey++}`;
      const calloutMatch = quoteLines[0]?.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i);
      if (calloutMatch && depth < 4) {
        const kind = calloutMatch[1].toLowerCase() as CalloutKind;
        const meta = CALLOUT_STYLES[kind];
        const Icon = meta.Icon;
        const bodyLines = [calloutMatch[2], ...quoteLines.slice(1)].filter(
          (l, idx) => idx > 0 || l.trim().length > 0,
        );
        blocks.push(
          <aside
            key={qKey}
            className={`rounded-xs border-2 border-l-4 px-4 py-3 ${meta.borderClass}`}
          >
            <div className={`flex items-center gap-2 font-mono text-xs font-extrabold uppercase tracking-wider ${meta.textClass}`}>
              <Icon className="h-4 w-4 shrink-0" />
              <span>{meta.label}</span>
            </div>
            {bodyLines.length > 0 && (
              <div className="mt-2 space-y-2 text-sm">
                {renderMarkdownBlocks(bodyLines, qKey, depth + 1)}
              </div>
            )}
          </aside>,
        );
      } else {
        blocks.push(
          <blockquote
            key={qKey}
            className="space-y-2 rounded-r-xs border-l-4 border-accent bg-icon-bg/55 px-4 py-2.5 text-base text-muted"
          >
            {depth < 4 ? (
              renderMarkdownBlocks(quoteLines, qKey, depth + 1)
            ) : (
              quoteLines.map((q, qi) => (
                <Fragment key={qi}>
                  {qi > 0 && <br />}
                  {renderInline(q, `${qKey}-${qi}`)}
                </Fragment>
              ))
            )}
          </blockquote>,
        );
      }
      continue;
    }

    // Ordered / Unordered / Task Lists
    if (isListLine(line)) {
      const listRes = renderListBlock(lines, i, `${keyPrefix}-list-${blockKey++}`, depth);
      blocks.push(listRes.node);
      i = listRes.nextIndex;
      continue;
    }

    // Paragraph (stop at any block starter)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^#{1,6}\s+/.test(lines[i]) &&
      !isFenceStart(lines[i]) &&
      !isDetailsOpenLine(lines[i]) &&
      !isHorizontalRule(lines[i]) &&
      !/^\s*>\s?/.test(lines[i]) &&
      !isListLine(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && parseTableAlignments(lines[i + 1]))
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }

    if (paraLines.length > 0) {
      blocks.push(
        <p key={`${keyPrefix}-p-${blockKey++}`} className="text-base leading-relaxed text-muted">
          {renderInline(paraLines.join(' '), `${keyPrefix}-p-${blockKey}`)}
        </p>,
      );
    } else {
      // Safety fallback to ensure forward progress
      i += 1;
    }
  }

  return blocks;
}

export function MarkdownView({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  return <div className="space-y-3.5 break-words">{renderMarkdownBlocks(lines, 'md', 0)}</div>;
}
