import { useRef, useState } from 'react';
import {
  Bold,
  ChevronsUpDown,
  Code,
  FileCode,
  Heading2,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Quote,
  Table,
} from 'lucide-react';
import { FieldError, fieldInvalidClass } from './FormFieldError';
import { MarkdownView } from './MarkdownView';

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
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const applyFormat = (before: string, after: string, fallbackText: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${before}${fallbackText}${after}`);
      return;
    }

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end);
    const inner = selected || fallbackText;
    const next = `${value.slice(0, start)}${before}${inner}${after}${value.slice(end)}`;
    onChange(next);

    const nextStart = start + before.length;
    const nextEnd = nextStart + inner.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextStart, nextEnd);
    });
  };

  const applyLinePrefix = (prefix: string, fallbackText: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value ? `${value}\n` : ''}${prefix}${fallbackText}`);
      return;
    }

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallbackText;
    const formatted = selected
      .split('\n')
      .map((line) => `${prefix}${line}`)
      .join('\n');
    const needsLeadingNewline = start > 0 && value[start - 1] !== '\n';
    const lead = needsLeadingNewline ? '\n' : '';
    const next = `${value.slice(0, start)}${lead}${formatted}${value.slice(end)}`;
    onChange(next);

    const nextPos = start + lead.length + formatted.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextPos, nextPos);
    });
  };

  const toolbarButtons = [
    {
      label: 'Heading',
      icon: Heading2,
      action: () => applyLinePrefix('## ', 'Heading'),
    },
    {
      label: 'Bold',
      icon: Bold,
      action: () => applyFormat('**', '**', 'bold text'),
    },
    {
      label: 'Italic',
      icon: Italic,
      action: () => applyFormat('*', '*', 'italic text'),
    },
    {
      label: 'Inline code',
      icon: Code,
      action: () => applyFormat('`', '`', 'code'),
    },
    {
      label: 'Code block',
      icon: FileCode,
      action: () => applyFormat('\n```\n', '\n```\n', 'code block'),
    },
    {
      label: 'Link',
      icon: LinkIcon,
      action: () => applyFormat('[', '](https://example.com)', 'link text'),
    },
    {
      label: 'Quote',
      icon: Quote,
      action: () => applyLinePrefix('> ', 'Quote'),
    },
    {
      label: 'Bullet list',
      icon: List,
      action: () => applyLinePrefix('- ', 'List item'),
    },
    {
      label: 'Numbered list',
      icon: ListOrdered,
      action: () => applyLinePrefix('1. ', 'List item'),
    },
    {
      label: 'Table',
      icon: Table,
      action: () =>
        applyFormat(
          '\n| Feature | Status |\n| --- | --- |\n| ',
          ' | Supported |\n',
          'Item',
        ),
    },
    {
      label: 'Details',
      icon: ChevronsUpDown,
      action: () =>
        applyFormat(
          '\n<details>\n<summary>More details</summary>\n\n',
          '\n\n</details>\n',
          'Hidden notes here',
        ),
    },
  ];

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
              role="toolbar"
              aria-label={`${label} formatting toolbar`}
              className="mc-slot flex flex-wrap items-center gap-1 p-1.5"
            >
              {toolbarButtons.map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.label}
                    type="button"
                    title={btn.label}
                    aria-label={btn.label}
                    onClick={btn.action}
                    className="cursor-pointer rounded-xs border border-transparent p-1.5 text-muted transition hover:border-border hover:bg-surface hover:text-accent"
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
          <textarea
            ref={textareaRef}
            id={id}
            rows={rows}
            aria-invalid={Boolean(error)}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className={`mc-input w-full px-3 py-2 font-mono text-sm leading-relaxed ${fieldInvalidClass(Boolean(error))}`}
          />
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
