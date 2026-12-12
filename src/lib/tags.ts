// ---------------------------------------------------------------------------
// Tag hubs.
//
// The corpus carries a rich tag vocabulary that previously had no landing
// pages, so topically related posts were only reachable through a dated index.
// Hubs turn that vocabulary into internal links and give each recurring topic
// a rankable page.
//
// MIN_POSTS keeps one-off tags from generating thin pages: a hub with a single
// post is crawl budget spent on nothing. Tags below the threshold still appear
// in frontmatter, they just do not get a page or a chip.
// ---------------------------------------------------------------------------

export const MIN_POSTS = 3;

export interface TagEntry {
  /** Display form, exactly as authored in frontmatter. */
  name: string;
  slug: string;
  count: number;
}

export function tagSlug(tag: string): string {
  return tag
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

interface TaggedPost {
  id: string;
  data: { tags?: string[]; date: string };
}

/** Tags that qualify for a hub page, most-used first. */
export function buildTagIndex<T extends TaggedPost>(posts: T[]): TagEntry[] {
  const bySlug = new Map<string, { name: string; count: number }>();

  for (const post of posts) {
    for (const raw of post.data.tags ?? []) {
      const name = raw.trim().replace(/^Fate’s Enforcer$/, "Fate's Enforcer");
      if (!name) continue;
      const slug = tagSlug(name);
      if (!slug) continue;
      const existing = bySlug.get(slug);
      if (existing) existing.count += 1;
      else bySlug.set(slug, { name, count: 1 });
    }
  }

  return [...bySlug.entries()]
    .filter(([, v]) => v.count >= MIN_POSTS)
    .map(([slug, v]) => ({ slug, name: v.name, count: v.count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}


// A fresh Astro cache can enumerate files in a different order. Preserve the
// published same-day article and ItemList positions, then sort new ties by id.
const reverseDates = new Set([
  '2026-03-28', '2026-03-31', '2026-04-02', '2026-04-07', '2026-06-04', '2026-09-03',
]);
const historicalFirst = [
  '2026-03-26-allure-card-collector-on-harem-litcom-the-genre.md',
  '2026-03-26-king-fae-islands-1-review.md',
  '2026-04-16-harem-lit-looking-for-friends-find-your-reading-crew.md',
  '2026-05-02-adam-lance-newest-releases-fated-enforcer-hex-kittens.md',
  '2026-05-02-the-fateforged-universe-explained-shared-lore-connected-timelines-and-why-it.md',
];

function tieRank(id: string) {
  const index = historicalFirst.indexOf(id);
  return index < 0 ? historicalFirst.length : index;
}

export function newestFirst(a: TaggedPost, b: TaggedPost): number {
  const byDate = b.data.date.localeCompare(a.data.date);
  if (byDate) return byDate;
  const byId = a.id.localeCompare(b.id);
  if (reverseDates.has(a.data.date) && !a.id.startsWith('what-is-') && !b.id.startsWith('what-is-')) {
    return -byId;
  }
  return tieRank(a.id) - tieRank(b.id) || byId;
}

/** Posts carrying a given tag slug, newest first. */
export function postsForTag<T extends TaggedPost>(posts: T[], slug: string): T[] {
  return posts
    .filter((p) => (p.data.tags ?? []).some((t) => tagSlug(t) === slug))
    .sort(newestFirst);
}
