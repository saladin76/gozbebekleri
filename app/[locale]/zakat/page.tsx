import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { pickTranslation } from "@/lib/i18n/translation-fallback";
import { buildLocalizedAlternates } from "@/lib/seo";
import ZakatPage, { type ZakatDestination } from "./_components/ZakatPage";

export const revalidate = 300;

/**
 * Finds the zakat category: env override first, then common slugs, then the Arabic name.
 * Its active campaigns become the destinations on the pay card.
 */
async function loadZakat(locale: string) {
  const key = process.env.ZAKAT_CATEGORY_SLUG?.trim();
  const slugs = [key, "zakat", "zekat", "الزكاة"].filter(Boolean) as string[];
  const category = await prisma.category.findFirst({
    where: {
      isActive: { not: false },
      OR: [
        { slug: { in: slugs } },
        { translations: { some: { slug: { in: slugs } } } },
        { name: { contains: "زكا" } },
      ],
    },
    select: {
      id: true,
      name: true,
      image: true,
      translations: { select: { locale: true, name: true } },
      campaigns: {
        where: { isActive: true, isDeleted: { not: true } },
        orderBy: [{ priority: "asc" }, { createdAt: "desc" }],
        take: 8,
        select: {
          id: true,
          title: true,
          images: true,
          translations: { select: { locale: true, title: true, image: true } },
        },
      },
    },
  });
  if (!category) return null;
  type Row = { id: string; title: string; images: string[]; translations: { locale: string; title: string; image: string | null }[] };
  const tr = pickTranslation(category.translations as { locale: string; name: string }[], locale);
  const destinations: ZakatDestination[] = (category.campaigns as Row[]).map((c) => {
    const ct = pickTranslation(c.translations, locale);
    return { id: c.id, title: ct?.title || c.title, image: ct?.image || c.images[0] || null };
  });
  return { id: category.id, name: tr?.name || category.name, image: category.image, destinations };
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
