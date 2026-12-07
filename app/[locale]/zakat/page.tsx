import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { pickTranslation } from "@/lib/i18n/translation-fallback";
import { whereByIdOrAnyLocaleSlug } from "@/lib/slug";
import { CATEGORY_ACTIVE_OR_UNSET, NOT_IMPACT_BACKING, NOT_SOFT_DELETED } from "@/lib/campaign/soft-delete-filter";
import { buildLocalizedAlternates } from "@/lib/seo";
import ZakatPage, { type ZakatDestination } from "./_components/ZakatPage";

export const revalidate = 300;

/**
 * Short destination labels: zakat campaigns are matched to their region by title.
 * The Arabic alternatives are the bare stem, without the "ال" article: a title that
 * reads "ادفع زكاتك للقدس" has no "القدس" in it, because "لـ" + "ال" assimilates to
 * "لل". Matching "قدس" catches both "القدس" and "للقدس".
 * Order here is the order the buttons appear in.
 */
const REGIONS: { key: string; match: RegExp; name: Record<string, string> }[] = [
  { key: "gaza", match: /غزة|gaza|gazze/i, name: { ar: "غزة", en: "Gaza", tr: "Gazze", fr: "Gaza", id: "Gaza", pt: "Gaza", es: "Gaza", de: "Gaza" } },
  { key: "quds", match: /قدس|quds|qods|jerusalem|kud(ü|u)s/i, name: { ar: "القدس", en: "Al-Quds", tr: "Kudüs", fr: "Al-Qods", id: "Al-Quds", pt: "Al-Quds", es: "Al-Quds", de: "Al-Quds" } },
  { key: "sudan", match: /سودان|sudan|soudan|sud(ã|á)n/i, name: { ar: "السودان", en: "Sudan", tr: "Sudan", fr: "Soudan", id: "Sudan", pt: "Sudão", es: "Sudán", de: "Sudan" } },
  { key: "syria", match: /سوري|syria|suriye|syrie|s(í|i)ria|syrien/i, name: { ar: "سوريا", en: "Syria", tr: "Suriye", fr: "Syrie", id: "Suriah", pt: "Síria", es: "Siria", de: "Syrien" } },
  { key: "yemen", match: /يمن|yemen|y(é|e)men|i(ê|e)men|jemen/i, name: { ar: "اليمن", en: "Yemen", tr: "Yemen", fr: "Yémen", id: "Yaman", pt: "Iêmen", es: "Yemen", de: "Jemen" } },
  { key: "africa", match: /فريقيا|africa|afrika|afrique|(á|a)frica/i, name: { ar: "أفريقيا", en: "Africa", tr: "Afrika", fr: "Afrique", id: "Afrika", pt: "África", es: "África", de: "Afrika" } },
];

/**
 * Loads the zakat category (slug "zakat", or ZAKAT_CATEGORY_SLUG) and its active campaigns,
 * which become the destinations on the pay card.
 */
async function loadZakat(locale: string) {
  // Same filters the rest of the site uses: Prisma+MongoDB drops legacy rows with `not`.
  const key = process.env.ZAKAT_CATEGORY_SLUG?.trim() || "zakat";
  const category = await prisma.category.findFirst({
    where: { AND: [whereByIdOrAnyLocaleSlug(key), CATEGORY_ACTIVE_OR_UNSET] },
    select: { id: true, name: true, image: true, translations: { select: { locale: true, name: true } } },
  });
  if (!category) return null;
  const campaigns = await prisma.campaign.findMany({
    where: { AND: [{ categoryIds: { has: category.id } }, { isActive: true }, NOT_SOFT_DELETED, NOT_IMPACT_BACKING] },
    orderBy: { createdAt: "desc" },
    take: 8,
    select: { id: true, title: true, images: true, translations: { select: { locale: true, title: true, image: true } } },
  });
  type Row = { id: string; title: string; images: string[]; translations: { locale: string; title: string; image: string | null }[] };
  const tr = pickTranslation(category.translations as { locale: string; name: string }[], locale);
  const destinations: (ZakatDestination & { order: number })[] = (campaigns as Row[]).map((c) => {
    const ct = pickTranslation(c.translations, locale);
    const full = ct?.title || c.title;
    // Match on every language we have: a campaign named for its region in any one
    // of them gets the short label in all of them.
    const texts = [c.title, ...c.translations.map((x) => x.title)].filter(Boolean);
    const i = REGIONS.findIndex((r) => texts.some((s) => r.match.test(s)));
    const short = i >= 0 ? REGIONS[i].name[locale] || REGIONS[i].name.en : full;
    return { id: c.id, title: short, image: ct?.image || c.images[0] || null, order: i >= 0 ? i : 99 };
  });
  destinations.sort((a, b) => a.order - b.order);
  return { id: category.id, name: tr?.name || category.name, image: category.image || null, destinations };
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "ZakatPage" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: buildLocalizedAlternates({ basePath: "", baseSlug: "zakat", fallback: "zakat", currentLocale: locale }),
  };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  let data: Awaited<ReturnType<typeof loadZakat>> = null;
  try {
    data = await loadZakat(locale);
  } catch (err) {
    console.error("zakat page: failed to load category", err);
  }
  const t = await getTranslations({ locale, namespace: "ZakatPage" });
  return (
    <ZakatPage
      categoryId={data?.id ?? null}
      categoryName={data?.name ?? t("payTitle")}
      categoryImage={data?.image}
      destinations={data?.destinations ?? []}
    />
  );
}
