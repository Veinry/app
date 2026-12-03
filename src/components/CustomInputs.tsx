import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Check, ChevronDown, Search, Tag, X } from 'lucide-react';
import { FieldError, fieldInvalidClass } from './FormFieldError';

export function AvatarChip({
  name,
  avatarUrl,
  size = 24,
}: {
  name: string;
  avatarUrl?: string | null;
  size?: number;
}) {
  const initials = (name.trim() || '?').slice(0, 2).toUpperCase();
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-icon-bg"
      style={{ width: size, height: size }}
    >
      {avatarUrl ? (
        <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
      ) : (
        <span aria-hidden="true" className="text-[10px] font-bold text-accent select-none">
          {initials}
        </span>
      )}
    </span>
  );
}

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  icon?: ReactNode;
  avatarUrl?: string | null;
  avatarName?: string;
}

export function SelectInput<T extends string = string>({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  onSearchChange,
  selectedOption = null,
  searchable = false,
  searchPlaceholder = 'Search options...',
  placeholder = 'Select an option',
  disabled = false,
  hasError = false,
  className = '',
}: {
  id?: string;
  ariaLabel?: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  onSearchChange?: (query: string) => void;
  selectedOption?: SelectOption<T> | null;
  searchable?: boolean;
  searchPlaceholder?: string;
  placeholder?: string;
  disabled?: boolean;
  hasError?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((opt) => opt.value === value) ?? selectedOption ?? null,
    [options, selectedOption, value],
  );

  const filteredOptions = useMemo(() => {
    if (onSearchChange) return options;
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.description && opt.description.toLowerCase().includes(q)),
    );
  }, [onSearchChange, options, query]);

  useEffect(() => {
    if (!open) return;
    if (searchable) {
      searchInputRef.current?.focus();
    }
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, searchable]);

  const handleToggle = () => {
    if (disabled) return;
    setQuery('');
    onSearchChange?.('');
    setOpen((prev) => !prev);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-invalid={hasError}
        onClick={handleToggle}
        className={`mc-input flex w-full cursor-pointer items-center justify-between gap-2.5 px-3 py-2 text-left text-base disabled:cursor-not-allowed disabled:opacity-60 ${fieldInvalidClass(hasError)}`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {selected?.avatarName && (
            <AvatarChip name={selected.avatarName} avatarUrl={selected.avatarUrl} size={22} />
          )}
          {selected?.icon && <span className="shrink-0 text-accent">{selected.icon}</span>}
          <span className={`truncate ${selected ? 'text-main font-medium' : 'text-muted'}`}>
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 ${
            open ? 'rotate-180 text-accent' : ''
          }`}
        />
      </button>

      <div
        role="listbox"
        aria-label={ariaLabel ?? 'Options'}
        aria-hidden={!open}
        className={`mc-panel absolute left-0 right-0 top-full z-50 mt-1.5 min-w-[220px] p-1.5 origin-top transition-all duration-150 ease-out ${
          open
            ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none -translate-y-1.5 scale-95 opacity-0'
        }`}
      >
        {searchable && (
          <div className="mb-1.5 flex items-center gap-2 rounded-xs border-2 border-border bg-icon-bg px-2.5 py-1.5">
            <Search className="h-4 w-4 shrink-0 text-muted" />
            <input
              ref={searchInputRef}
              type="text"
              tabIndex={open ? 0 : -1}
              value={query}
              onChange={(e) => {
                const q = e.target.value;
                setQuery(q);
                onSearchChange?.(q);
              }}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-sm text-main placeholder:text-muted/60 focus:outline-none"
            />
          </div>
        )}

        <div className="max-h-60 overflow-y-auto space-y-0.5">
          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2 text-sm text-muted">No matching options.</div>
          ) : (
            filteredOptions.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={open ? 0 : -1}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xs border-2 px-2.5 py-2 text-left transition ${
                    isSelected
                      ? 'border-accent/60 bg-icon-bg text-accent'
                      : 'border-transparent text-main hover:border-border hover:bg-icon-bg'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {opt.avatarName && (
                      <AvatarChip name={opt.avatarName} avatarUrl={opt.avatarUrl} size={24} />
                    )}
                    {opt.icon && <span className="shrink-0 text-accent">{opt.icon}</span>}
                    <span className="min-w-0">
                      <span className="block truncate text-base font-bold">{opt.label}</span>
                      {opt.description && (
                        <span className="block truncate text-xs text-muted">
                          {opt.description}
                        </span>
                      )}
                    </span>
                  </span>
                  {isSelected && <Check className="h-4 w-4 shrink-0 text-accent" />}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export function PrefixTextInput({
  id,
  prefix,
  value,
  onChange,
  placeholder,
  disabled = false,
  hasError = false,
}: {
  id: string;
  prefix: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  hasError?: boolean;
}) {
  return (
    <div
      className={`mc-input flex items-stretch overflow-hidden focus-within:border-accent ${fieldInvalidClass(hasError)} ${
        disabled ? 'opacity-60' : ''
      }`}
    >
      <span className="flex shrink-0 items-center border-r-2 border-border bg-sidebar px-3 py-2 font-mono text-sm text-muted select-none">
        {prefix}
      </span>
      <input
        id={id}
        type="text"
        disabled={disabled}
        aria-invalid={hasError}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-base text-main placeholder:text-muted/60 focus:outline-none disabled:cursor-not-allowed"
      />
    </div>
  );
}

export function TagInput({
  id,
  tags,
  onChange,
  maxTags = 8,
  placeholder = 'Add tag and press Enter',
}: {
  id: string;
  tags: string[];
  onChange: (next: string[]) => void;
  maxTags?: number;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState('');
  const [tagError, setTagError] = useState<string | null>(null);

  const commitTag = (raw: string) => {
    const clean = raw
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-');
    if (!clean) {
      setDraft('');
      return;
    }
    if (clean.length < 2 || clean.length > 24) {
      setTagError('Each tag must be between 2 and 24 characters.');
      return;
    }
    if (!/^[a-z0-9-]+$/.test(clean)) {
      setTagError('Tags may only contain lowercase letters, numbers, and hyphens.');
      return;
    }
    if (tags.includes(clean)) {
      setTagError(null);
      setDraft('');
      return;
    }
    if (tags.length >= maxTags) {
      setTagError(`You can add at most ${maxTags} tags.`);
      return;
    }
    setTagError(null);
    onChange([...tags, clean]);
    setDraft('');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commitTag(draft);
    } else if (e.key === 'Backspace' && !draft && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  };

  return (
    <div>
      <div
        className={`mc-input flex flex-wrap items-center gap-1.5 px-2.5 py-2 focus-within:border-accent ${fieldInvalidClass(Boolean(tagError))}`}
      >
        <Tag className="h-4 w-4 shrink-0 text-muted mr-1" />
        {tags.map((tag) => (
          <span
            key={tag}
            className="mc-slot inline-flex items-center gap-1.5 px-2 py-0.5 font-mono text-xs font-bold text-accent"
          >
            <span>{tag}</span>
            <button
              type="button"
              aria-label={`Remove tag ${tag}`}
              onClick={() => onChange(tags.filter((t) => t !== tag))}
              className="cursor-pointer text-muted hover:text-status-err"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setTagError(null);
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (draft.trim()) commitTag(draft);
          }}
          placeholder={tags.length >= maxTags ? `Max ${maxTags} tags reached` : placeholder}
          disabled={tags.length >= maxTags}
          className="min-w-[140px] flex-1 bg-transparent px-1 py-0.5 font-mono text-sm text-main placeholder:text-muted/60 focus:outline-none disabled:cursor-not-allowed"
        />
      </div>
      <div className="mt-1 flex items-center justify-between text-xs text-muted">
        <span>Press Enter or comma to add tags</span>
        <span className="font-mono">
          {tags.length} / {maxTags}
        </span>
      </div>
      <FieldError message={tagError} />
    </div>
  );
}

export function CheckboxInput({
  id,
  checked,
  onChange,
  label,
  disabled = false,
}: {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label
      htmlFor={id}
      className={`inline-flex items-center gap-2.5 text-base select-none ${
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
      }`}
    >
      <input
        id={id}
        type="checkbox"
        disabled={disabled}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-xs border-2 transition peer-focus-visible:border-accent ${
          checked
            ? 'border-accent bg-accent/20 text-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
            : 'border-border bg-input text-transparent hover:border-border-light'
        }`}
      >
        <Check className="h-3.5 w-3.5 stroke-[3]" />
      </span>
      <span className="text-main">{label}</span>
    </label>
  );
}

export function MultiSelectInput({
  id,
  ariaLabel,
  values,
  options,
  onChange,
  searchPlaceholder = 'Search versions...',
  placeholder = 'Select options',
  hasError = false,
}: {
  id?: string;
  ariaLabel?: string;
  values: string[];
  options: readonly SelectOption<string>[];
  onChange: (next: string[]) => void;
  searchPlaceholder?: string;
  placeholder?: string;
  hasError?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.description && opt.description.toLowerCase().includes(q)),
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    searchInputRef.current?.focus();
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggleValue = (val: string) => {
    if (values.includes(val)) {
      onChange(values.filter((v) => v !== val));
    } else {
      onChange([...values, val]);
    }
  };

  return (
    <div ref={containerRef} className="relative space-y-2">
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-invalid={hasError}
        onClick={() => {
          setQuery('');
          setOpen((prev) => !prev);
        }}
        className={`mc-input flex w-full cursor-pointer items-center justify-between gap-2.5 px-3 py-2 text-left text-base ${fieldInvalidClass(hasError)}`}
      >
        <span className={`truncate ${values.length > 0 ? 'text-main font-medium' : 'text-muted'}`}>
          {values.length > 0 ? `${values.length} selected` : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 ${
            open ? 'rotate-180 text-accent' : ''
          }`}
        />
      </button>

      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((val) => {
            const label = options.find((o) => o.value === val)?.label ?? val;
            return (
              <span
                key={val}
                className="mc-slot inline-flex items-center gap-1.5 px-2 py-0.5 font-mono text-xs font-bold text-accent"
              >
                <span>{label}</span>
                <button
                  type="button"
                  aria-label={`Remove ${label}`}
                  onClick={() => toggleValue(val)}
                  className="cursor-pointer text-muted hover:text-status-err"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <div
        role="listbox"
        aria-multiselectable="true"
        aria-label={ariaLabel ?? 'Multi-select options'}
        aria-hidden={!open}
        className={`mc-panel absolute left-0 right-0 top-[44px] z-50 min-w-[220px] p-1.5 origin-top transition-all duration-150 ease-out ${
          open
            ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none -translate-y-1.5 scale-95 opacity-0'
        }`}
      >
        <div className="mb-1.5 flex items-center gap-2 rounded-xs border-2 border-border bg-icon-bg px-2.5 py-1.5">
          <Search className="h-4 w-4 shrink-0 text-muted" />
          <input
            ref={searchInputRef}
            type="text"
            tabIndex={open ? 0 : -1}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full bg-transparent text-sm text-main placeholder:text-muted/60 focus:outline-none"
          />
        </div>

        <div className="max-h-60 overflow-y-auto space-y-0.5">
          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2 text-sm text-muted">No matching options.</div>
          ) : (
            filteredOptions.map((opt) => {
              const isSelected = values.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={open ? 0 : -1}
                  onClick={() => toggleValue(opt.value)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xs border-2 px-2.5 py-2 text-left transition ${
                    isSelected
                      ? 'border-accent/60 bg-icon-bg text-accent'
                      : 'border-transparent text-main hover:border-border hover:bg-icon-bg'
                  }`}
                >
                  <span className="truncate font-mono text-sm font-bold">{opt.label}</span>
                  {isSelected && <Check className="h-4 w-4 shrink-0 text-accent" />}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
