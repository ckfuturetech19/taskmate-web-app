import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface SeoPage {
  path: string;
  title: string;
  description: string;
  home?: boolean;
  noindex?: boolean;
  structuredData?: Array<{ '@type': string }>;
}

const seo = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts/seo-pages.json'), 'utf8')) as {
  siteUrl: string;
  pages: SeoPage[];
};
const sitemap = readFileSync(resolve(process.cwd(), 'public/sitemap.xml'), 'utf8');
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const urlOf = (p: SeoPage) => `${seo.siteUrl}${p.path}`;

describe('public page SEO data', () => {
  it('gives every page a unique title that fits a search result', () => {
    const titles = seo.pages.map((p) => p.title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const t of titles) expect(t.length).toBeLessThanOrEqual(65);
  });

  it('keeps every indexable description within search-result length', () => {
    for (const p of seo.pages.filter((x) => !x.noindex)) {
      expect(p.description.length, p.path).toBeGreaterThanOrEqual(50);
      expect(p.description.length, p.path).toBeLessThanOrEqual(160);
    }
  });

  it('lists exactly the indexable pages in the sitemap', () => {
    const expected = seo.pages.filter((p) => !p.noindex).map(urlOf).sort();
    expect([...sitemapUrls].sort()).toEqual(expected);
  });

  it('keeps noindex pages out of the sitemap', () => {
    for (const p of seo.pages.filter((x) => x.noindex)) {
      expect(sitemapUrls).not.toContain(urlOf(p));
    }
  });

  it('gives the home page organization, website and app structured data', () => {
    const home = seo.pages.find((p) => p.home);
    const types = (home?.structuredData ?? []).map((s) => s['@type']);
    expect(types).toEqual(expect.arrayContaining(['Organization', 'WebSite', 'SoftwareApplication']));
  });
});
