/**
 * Browser TypeScript mirror of com.finance.tracker.util.InputHygiene.
 * Strips ASCII/Unicode control (Cc) and format (Cf) characters, collapses whitespace,
 * clamps lengths safely, checks finite monetary bounds, and rejects path traversal.
 */

// Matches Unicode Control (Cc) and Format (Cf) code points, including zero-width & BiDi overrides.
const CONTROL_AND_FORMAT_REGEX = /[\u0000-\u001F\u007F-\u009F\u00AD\u061C\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]+/g;
const WHITESPACE_RUNS = /\s+/g;
const DISALLOWED_CATEGORY_CHARS = /[^A-Z0-9_-]+/g;

export function clampLength(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }
  let end = maxLength;
  // Avoid splitting a UTF-16 surrogate pair
  if (end > 0) {
    const code = value.charCodeAt(end - 1);
    if (code >= 0xd800 && code <= 0xdbff) {
      end -= 1;
    }
  }
  return value.slice(0, end);
}

export function sanitizeText(raw: string | null | undefined, maxLength: number, fallback = ''): string {
  if (maxLength <= 0) {
    throw new Error(`maxLength must be positive, got: ${maxLength}`);
  }
  if (!raw) {
    return clampLength(fallback, maxLength);
  }
  const cleaned = raw
    .replace(CONTROL_AND_FORMAT_REGEX, ' ')
    .replace(WHITESPACE_RUNS, ' ')
    .trim();
  if (!cleaned) {
    return clampLength(fallback, maxLength);
  }
  return clampLength(cleaned, maxLength);
}

export function sanitizeQuery(raw: string | null | undefined, maxQueryLength: number): string {
  return sanitizeText(raw, maxQueryLength, '');
}

export function sanitizeCategory(raw: string | null | undefined, maxLength: number): string {
  const text = sanitizeText(raw, maxLength, 'GENERAL').toUpperCase();
  const normalized = text
    .replace(DISALLOWED_CATEGORY_CHARS, '_')
    .replace(/^_+|_+$/g, '');
  if (!normalized) {
    return 'GENERAL';
  }
  return clampLength(normalized, maxLength);
}

export function requireFiniteAmount(value: number, min: number, max: number, fieldName: string): number {
  if (!Number.isFinite(value)) {
    throw new Error(`${fieldName} must be finite, got: ${String(value)}`);
  }
  if (value < min || value > max) {
    throw new Error(`${fieldName} must be between ${min.toFixed(2)} and ${max.toFixed(2)}, got: ${value.toFixed(4)}`);
  }
  return value;
}

export function clampFiniteAmount(value: number, min: number, max: number, fieldName: string): number {
  if (!Number.isFinite(value)) {
    throw new Error(`${fieldName} must be finite, got: ${String(value)}`);
  }
  return Math.min(max, Math.max(min, value));
}

export function roundCurrency(amount: number): number {
  if (!Number.isFinite(amount)) {
    return 0;
  }
  return Math.round(amount * 100) / 100;
}

export interface PathCheckResult {
  allowed: boolean;
  resolved: string;
  reason: string;
}

export function checkSafeRelativePath(baseDir: string, rawPath: string): PathCheckResult {
  if (!rawPath || !rawPath.trim()) {
    return { allowed: false, resolved: '', reason: 'Path must not be null or blank.' };
  }
  if (rawPath.includes('\0') || CONTROL_AND_FORMAT_REGEX.test(rawPath)) {
    CONTROL_AND_FORMAT_REGEX.lastIndex = 0;
    return { allowed: false, resolved: '', reason: 'Rejected: forbidden control or null character detected.' };
  }
  CONTROL_AND_FORMAT_REGEX.lastIndex = 0;

  const trimmed = rawPath.trim().replace(/\\/g, '/');
  if (trimmed.startsWith('/') || /^[A-Za-z]:/.test(trimmed)) {
    const normalizedBase = normalizePosix(baseDir);
    const normalizedAbs = normalizePosix(trimmed);
    if (!normalizedAbs.startsWith(normalizedBase + '/') && normalizedAbs !== normalizedBase) {
      return { allowed: false, resolved: normalizedAbs, reason: 'SecurityException: path escapes workspace root.' };
    }
    return { allowed: true, resolved: normalizedAbs, reason: 'Safe path contained within workspace root.' };
  }

  const normalizedBase = normalizePosix(baseDir);
  const resolved = normalizePosix(`${normalizedBase}/${trimmed}`);
  if (!resolved.startsWith(normalizedBase + '/') && resolved !== normalizedBase) {
    return { allowed: false, resolved, reason: 'SecurityException: path traversal rejected (.. escape).' };
  }
  return { allowed: true, resolved, reason: 'Safe path contained within workspace root.' };
}

function normalizePosix(path: string): string {
  const parts = path.split('/');
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return '/' + stack.join('/');
}

export function visualizeControlChars(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code === 0x00) out += '\\0';
    else if (code === 0x07) out += '\\a';
    else if (code === 0x09) out += '\\t';
    else if (code === 0x0a) out += '\\n';
    else if (code === 0x0d) out += '\\r';
    else if (code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x200b || code === 0x202e || code === 0xfeff) {
      out += `\\u${code.toString(16).toUpperCase().padStart(4, '0')}`;
    } else {
      out += raw[i];
    }
  }
  return out;
}

export function countStrippedControlChars(raw: string): number {
  const matches = raw.match(CONTROL_AND_FORMAT_REGEX);
  CONTROL_AND_FORMAT_REGEX.lastIndex = 0;
  if (!matches) return 0;
  return matches.reduce((sum, seg) => sum + seg.length, 0);
}
