import { statuses } from "@/lib/content-editor/contracts";
import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { SITE_URL, LOCALES } from "@/lib/seo";

/**
 * Bound how long the sitemap waits on the database.
 *
 * Each query below is already wrapped in try/catch, but that only covers a
 * query that FAILS. When the database is merely unreachable, Prisma sits in
 * server selection until its own timeout, which is longer than Next's 60s
 * static-generation budget — so the route is killed rather than caught, and
 * the whole production build fails on a sitemap that has a perfectly good
 * static fallback. Racing each query against a short deadline turns an
 * unreachable database into a smaller sitemap instead of a failed deploy.
 */
const DB_DEADLINE_MS = 8_000;

async function withDeadline<T>(work: Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), DB_DEADLINE_MS);
      }),
    ]);
  } catch {
    return fallback;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const STATIC_PATHS = [
  { path: "", changeFreq: "daily" as const, priority: 1.0 },
  { path: "/campaigns", changeFreq: "daily" as const, priority: 0.9 },
  { path: "/about-us", changeFreq: "monthly" as const, priority: 0.7 },
  { path: "/contact-us", changeFreq: "monthly" as const, priority: 0.6 },
  { path: "/bank-transfer", changeFreq: "monthly" as const, priority: 0.75 },
  { path: "/blog", changeFreq: "weekly" as const, priority: 0.8 },
];

function buildStaticAlternates(path: string): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const locale of LOCALES) {
    languages[locale] = `${SITE_URL}/${locale}${path}`;
  }
  languages["x-default"] = `${SITE_URL}/ar${path}`;
  return languages;
}

function pickSlugFor(
  locale: string,
  baseSlug: string | null | undefined,
  translations: { locale: string; slug: string | null }[],
  fallback: string,
): string {
  const t = translations.find((tt) => tt.locale === locale && tt.slug);
  return t?.slug || baseSlug || fallback;
}

function buildLocaleAlternatesForEntity(
  basePath: string,
  baseSlug: string | null | undefined,
  translations: { locale: string; slug: string | null }[],
  fallback: string,
): Record<string, string> {
  const url = (loc: string): string =>
    `${SITE_URL}/${loc}${basePath}/${encodeURIComponent(
      pickSlugFor(loc, baseSlug, translations, fallback),
    )}`;
  const languages: Record<string, string> = {};
  for (const locale of LOCALES) languages[locale] = url(locale);
  languages["x-default"] = url("ar");
  return languages;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];

  for (const { path, changeFreq, priority } of STATIC_PATHS) {
    for (const locale of LOCALES) {
      entries.push({
        url: `${SITE_URL}/${locale}${path}`,
        lastModified: new Date(),
        changeFrequency: changeFreq,
        priority,
        alternates: { languages: buildStaticAlternates(path) },
      });
    }
  }

  try {
    const campaigns = await withDeadline(prisma.campaign.findMany({
      where: { isActive: true },
      select: {
        id: true,
        slug: true,
        updatedAt: true,
        translations: { select: { locale: true, slug: true } },
      },
      orderBy: { updatedAt: "desc" },
    }), []);

    for (const c of campaigns) {
      const languages = buildLocaleAlternatesForEntity(
        "/campaign",
        c.slug,
        c.translations,
        c.id,
      );
      for (const locale of LOCALES) {
        entries.push({
          url: languages[locale],
          lastModified: c.updatedAt,
          changeFrequency: "weekly",
          priority: 0.85,
          alternates: { languages },
        });
      }
    }
  } catch {
  }

  try {
    const categories = await withDeadline(prisma.category.findMany({
      select: {
        id: true,
        slug: true,
        translations: { select: { locale: true, slug: true } },
      },
    }), []);

    for (const cat of categories) {
      const languages = buildLocaleAlternatesForEntity(
        "/category",
        cat.slug,
        cat.translations,
        cat.id,
      );
      for (const locale of LOCALES) {
        entries.push({
          url: languages[locale],
          lastModified: new Date(),
          changeFrequency: "weekly",
          priority: 0.7,
          alternates: { languages },
        });
      }
    }
  } catch {
  }

  try {
    const posts = await withDeadline(prisma.post.findMany({
      where: { published: true },
      select: {
        id: true,
        slug: true,
        updatedAt: true,
        translations: { select: { locale: true, slug: true } },
      },
      orderBy: { updatedAt: "desc" },
    }), []);

    for (const p of posts) {
      const languages = buildLocaleAlternatesForEntity(
        "/blog",
        p.slug,
        p.translations,
        p.id,
      );
      for (const locale of LOCALES) {
        entries.push({
          url: languages[locale],
          lastModified: p.updatedAt,
          changeFrequency: "monthly",
          priority: 0.65,
          alternates: { languages },
        });
      }
    }
  } catch {
  }

  try {
    const programs = await withDeadline(
      prisma.superCategory.findMany({ where: { isActive: true }, include: { translations: true, blocks: { include: { translations: true } } } }),
      [],
    );
    for (const program of programs) {
      const state = statuses("super-categories", program);
      const languages = Object.fromEntries(LOCALES.filter(locale => state[locale]?.complete).map(locale => [locale, `${SITE_URL}/${locale}/programs/${encodeURIComponent(program.slug)}`]));
      for (const locale of LOCALES) if (languages[locale]) entries.push({url: languages[locale], lastModified: program.updatedAt, changeFrequency: "weekly", priority: 0.75, alternates: {languages}});
    }
  } catch { /* New content units may be empty until the index setup runs. */ }
  return entries;
}
