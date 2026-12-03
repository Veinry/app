import { AlertCircle } from 'lucide-react';

export function FieldError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-status-err"
    >
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

export function fieldInvalidClass(hasError: boolean): string {
  return hasError ? 'mc-input-error' : '';
}

export function validateUsernameField(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return 'Username is required.';
  if (trimmed.length < 3 || trimmed.length > 32) {
    return 'Username must be between 3 and 32 characters.';
  }
  if (!/^[a-zA-Z0-9_]+$/.test(trimmed)) {
    return 'Username may only contain letters, numbers, and underscores.';
  }
  return null;
}

export function validateEmailField(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return 'Email address is required.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export function validatePasswordField(
  raw: string,
  label = 'Password',
  minLength = 8,
): string | null {
  if (!raw) return `${label} is required.`;
  if (raw.length < minLength) {
    return `${label} must be at least ${minLength} characters.`;
  }
  return null;
}

export function validateSlugField(raw: string, label = 'URL slug'): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return `${label} is required.`;
  if (trimmed.length < 3 || trimmed.length > 64) {
    return `${label} must be between 3 and 64 characters.`;
  }
  if (trimmed.startsWith('-') || trimmed.endsWith('-') || trimmed.includes('--')) {
    return `${label} cannot start, end, or repeat hyphens.`;
  }
  if (!/^[a-z0-9-]+$/.test(trimmed)) {
    return `${label} may only contain lowercase letters, numbers, and hyphens.`;
  }
  return null;
}

export function validateRequiredLength(
  raw: string,
  label: string,
  min: number,
  max: number,
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return `${label} is required.`;
  if (trimmed.length < min) {
    return `${label} must be at least ${min} characters.`;
  }
  if (trimmed.length > max) {
    return `${label} cannot exceed ${max} characters.`;
  }
  return null;
}
