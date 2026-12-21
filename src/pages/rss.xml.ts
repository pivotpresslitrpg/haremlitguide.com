import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import type { APIContext } from 'astro';
import { platformUrl } from '../lib/api';

export async function GET(context: APIContext) {
  const today = new Date().toISOString().slice(0, 10);
  const posts = (await getCollection('posts'))
    .filter(post => post.data.date <= today)
    .sort((a, b) => b.data.date.localeCompare(a.data.date));

  return rss({
    title: 'HaremLit Guide',
    description: "Harem fantasy rankings — the best harem LitRPG, cultivation novels, and men's romance fiction.",
    site: context.site!,
    xmlns: { atom: 'http://www.w3.org/2005/Atom' },
    items: posts.map(post => ({
      title: post.data.title,
      pubDate: new Date(post.data.date + 'T12:00:00'),
      description: `${post.data.description} — Discover more harem fantasy & men's romance at ${platformUrl('rss')}`,
      link: `/blog/${post.id.replace(/\.md$/, '')}/`,
    })),
    customData: `<language>en-us</language>`,
  });
}
