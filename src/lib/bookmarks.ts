export interface Bookmark {
  url: string;
  slug: string;
}

export const STORAGE_KEY = 'mona-bookmarks';
export const SLUG_PREFIX = 'mona-';
export const SEPARATOR = ' :: ';

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const SLUG_PATTERN = /^mona-[0-9A-Za-z]{1,32}$/;
const SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;

/** Normalises user input to a canonical http(s) URL, or returns null if invalid. */
export function normalizeUrl(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  const candidate = SCHEME_PATTERN.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname;
  if (!host || (host !== 'localhost' && !host.includes('.') && !host.includes(':'))) return null;

  let href = parsed.href;
  if (parsed.pathname === '/' && !parsed.search && !parsed.hash) href = href.replace(/\/$/, '');
  return href;
}

/** Generates a unique `mona-` + 4 character base62 slug. */
export function generateSlug(taken: Iterable<string> = [], random: () => number = Math.random): string {
  const used = new Set(taken);
  for (let length = 4; ; length++) {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < length; i++) code += BASE62[Math.floor(random() * 62) % 62];
      const slug = SLUG_PREFIX + code;
      if (!used.has(slug)) return slug;
    }
  }
}

export function formatBookmark(bookmark: Bookmark): string {
  return `${bookmark.url}${SEPARATOR}${bookmark.slug}`;
}

/**
 * Validates an untrusted stored value. Never throws: anything that is not an
 * array of well-formed {url, slug} objects is dropped, and duplicate slugs are removed.
 */
export function parseStoredBookmarks(raw: unknown): Bookmark[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];

  const seen = new Set<string>();
  const result: Bookmark[] = [];
  for (const item of data) {
    if (typeof item !== 'object' || item === null) continue;
    const { url, slug } = item as Record<string, unknown>;
    if (typeof slug !== 'string' || !SLUG_PATTERN.test(slug) || seen.has(slug)) continue;
    const normalized = normalizeUrl(url);
    if (!normalized) continue;
    seen.add(slug);
    result.push({ url: normalized, slug });
  }
  return result;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function loadBookmarks(storage: StorageLike | null | undefined): Bookmark[] {
  try {
    return parseStoredBookmarks(storage?.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

/** Returns false when the browser refuses the write (quota, private mode, ...). */
export function saveBookmarks(storage: StorageLike | null | undefined, bookmarks: Bookmark[]): boolean {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(bookmarks));
    return !!storage;
  } catch {
    return false;
  }
}

export function clearBookmarks(storage: StorageLike | null | undefined): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // Ignore: storage unavailable.
  }
}
