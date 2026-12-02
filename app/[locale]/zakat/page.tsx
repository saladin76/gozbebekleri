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
  const destinations: ZakatDestination[] = (campaigns as Row[]).map((c) => {
    const ct = pickTranslation(c.translations, locale);
    return { id: c.id, title: ct?.title || c.title, image: ct?.image || c.images[0] || null };
  });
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
