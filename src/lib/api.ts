const API_BASE = 'https://api.harem-lit.com';
const API_KEY = import.meta.env.BLOG_FEED_API_KEY;

// ---------------------------------------------------------------------------
// Reverse-harem filter
// "Reverse harem" (F→multi-M) is off-brand for this site — strip entirely.
// ---------------------------------------------------------------------------

function filterReverseHarem(books: Book[]): Book[] {
  return books
    .filter(b => !b.genres.some(g => g.toLowerCase() === 'reverse harem'))
    .map(b => ({
      ...b,
      genres: b.genres.filter(g => g.toLowerCase() !== 'reverse harem'),
    }));
}

// ---------------------------------------------------------------------------
// Per-author cap
// Prevents any single author from dominating a list.
// Applied before slicing so the final list is not dominated by one catalog.
// ---------------------------------------------------------------------------

function capPerAuthor(books: Book[], max = 2): Book[] {
  const seen = new Map<string, number>();
  return books.filter(book => {
    const key = book.authors.map(a => a.toLowerCase()).sort().join('|');
    const count = seen.get(key) ?? 0;
    if (count >= max) return false;
    seen.set(key, count + 1);
    return true;
  });
}

/** A visibly editorial, mixed-publisher author spotlight. It never changes rankings. */
export const FEATURED_AUTHORS: string[] = [
  'Bruce Sentar',
  'Adam Lance',
  'Deacon Frost',
  'Annabelle Hawthorne',
  'K.D. Robertson',
  'Leon West',
  'Cebelius',
  'Michael Dalton',
];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface Book {
  id: string;
  title: string;
  slug: string;
  authors: string[];
  // {author_name: username} for authors with a claimed/verified harem-lit
  // account; absent until the backend enhancement deploys, so treat as optional.
  author_usernames?: Record<string, string>;
  cover_image_url: string | null;
  amazon_url: string | null;
  genres: string[];
  average_rating: number | null;
  review_count: number;
  series_name: string | null;
  series_position: number | null;
  description: string | null;
  published_date: string | null;
  created_at: string;
}

export interface Genre {
  name: string;
  book_count: number;
}

// ---------------------------------------------------------------------------
// Fetch helpers
// harem-lit.com returns: { "items": [...], "total": N }
// genres endpoint returns: { "genres": [{ "name": ..., "book_count": ... }] }
// ---------------------------------------------------------------------------

async function feedFetch(path: string): Promise<Response | null> {
  if (!API_KEY) { console.warn('[blog-feed] BLOG_FEED_API_KEY missing at build'); return null; }
  const res = await fetch(`${API_BASE}${path}`, { headers: { 'X-Blog-Feed-Key': API_KEY, 'User-Agent': 'PivotPressBlogBuild/1.0 (+https://haremlitguide.com)', Accept: 'application/json' } });
  // Build-log breadcrumb: an empty site with a 200 probe was invisible before (2026-12-12).
  if (!res.ok) console.warn(`[blog-feed] ${path} -> HTTP ${res.status} ${(await res.clone().text()).slice(0, 160).replace(/\s+/g, ' ')} keylen=${API_KEY.length}`);
  return res;
}

function unwrapItems(json: unknown): Book[] {
  if (!json || typeof json !== 'object') return [];
  if (Array.isArray(json)) return json as Book[];
  const items = (json as any).items;
  return Array.isArray(items) ? (items as Book[]) : [];
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function getBooks(options: {
  genre?: string;
  limit?: number;
  offset?: number;
  sort?: 'top_rated' | 'recent' | 'featured';
} = {}): Promise<Book[]> {
  try {
    const requestedLimit = options.limit ?? 50;
    // Fetch a large pool so we have enough candidates after per-author capping
    const fetchLimit = 200;
    const params = new URLSearchParams();
    if (options.genre) params.set('genre', options.genre);
    params.set('limit', String(fetchLimit));
    if (options.offset) params.set('offset', String(options.offset));
    if (options.sort) params.set('sort', options.sort);
    const res = await feedFetch(`/api/blog-feed/books?${params}`);
    if (!res?.ok) return [];
    const all = capPerAuthor(filterReverseHarem(unwrapItems(await res.json())));
    return all.slice(0, requestedLimit);
  } catch { return []; }
}

export async function getRecentBooks(days = 30, limit = 50): Promise<Book[]> {
  try {
    const res = await feedFetch(`/api/blog-feed/books/recent?days=${days}&limit=${limit}`);
    if (!res?.ok) return [];
    return filterReverseHarem(unwrapItems(await res.json()));
  } catch { return []; }
}

export async function getGenres(): Promise<Genre[]> {
  try {
    const res = await feedFetch('/api/blog-feed/genres');
    if (!res?.ok) return [];
    const json = await res.json() as any;
    return Array.isArray(json?.genres) ? json.genres : [];
  } catch { return []; }
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

export function starRating(rating: number | null): string {
  if (!rating) return '';
  const full = Math.floor(rating);
  const half = rating % 1 >= 0.5 ? 1 : 0;
  return '★'.repeat(full) + (half ? '½' : '') + '☆'.repeat(5 - full - half);
}

export function formatAuthors(authors: string[]): string {
  if (authors.length === 0) return 'Unknown';
  if (authors.length === 1) return authors[0];
  if (authors.length === 2) return authors.join(' & ');
  return authors.slice(0, -1).join(', ') + ' & ' + authors[authors.length - 1];
}

// ---------------------------------------------------------------------------
// Platform funnel links — route blog traffic to the goal platform.
// Detail pages live on harem-lit.com (the API is a separate api. subdomain).
// Author pages exist only for claimed/verified accounts, so authorPlatformUrl
// returns null for authors without a public profile (plain-text fallback).
// ---------------------------------------------------------------------------

export const PLATFORM_BASE = 'https://harem-lit.com';
export const PLATFORM_NAME = 'Harem-Lit';

// UTM attribution so platform analytics can see which blog surface drove each
// visit. utm_content names the surface (book-card, nav, post-cta, rss, ...).
const UTM_SOURCE = 'haremlitguide';

/** Append funnel attribution params to a platform URL. */
export function withUtm(url: string, content: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}utm_source=${UTM_SOURCE}&utm_medium=referral&utm_campaign=blog-funnel&utm_content=${content}`;
}

/** Platform landing link with attribution (for nav/CTA surfaces). */
export function platformUrl(content: string): string {
  return withUtm(PLATFORM_BASE, content);
}

/** Canonical platform book page WITHOUT tracking params (schema.org markup). */
export function bookPlatformPage(book: Book): string {
  return `${PLATFORM_BASE}/books/${book.id}`;
}

/** Platform book page link. Uses the feed id (real DB id), never the slug. */
export function bookPlatformUrl(book: Book, content = 'book-card'): string {
  return withUtm(bookPlatformPage(book), content);
}

/** Platform author page for a given author name, or null if no public account. */
export function authorPlatformUrl(book: Book, authorName: string, content = 'author-link'): string | null {
  const username = book.author_usernames?.[authorName]
    ?? book.author_usernames?.[authorName.trim()];
  return username ? withUtm(`${PLATFORM_BASE}/authors/${username}`, content) : null;
}

/** First author-page URL found for authorName across a pool of books, else null. */
export function findAuthorUrlInBooks(books: Book[], authorName: string, content = 'author-link'): string | null {
  for (const b of books) {
    const url = authorPlatformUrl(b, authorName, content);
    if (url) return url;
  }
  return null;
}
