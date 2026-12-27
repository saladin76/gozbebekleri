import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { pickTranslation } from "@/lib/i18n/translation-fallback";
import { whereByIdOrAnyLocaleSlug } from "@/lib/slug";
import {
  CATEGORY_ACTIVE_OR_UNSET,
  NOT_IMPACT_BACKING,
  NOT_SOFT_DELETED,
} from "@/lib/campaign/soft-delete-filter";
import { buildLocalizedAlternates } from "@/lib/seo";
import type { CampaignCardData } from "@/app/[locale]/_components/CampaignCard";
import RamadanPage, { type RamadanPick } from "./_components/RamadanPage";

export const revalidate = 300;

/**
 * Ramadan's own campaigns, the way the zakat page reads zakat's: one category,
 * edited in the dashboard. Nothing here is hardcoded to a campaign, so the
 * association adds, renames and retires projects without a deploy.
 */
const CATEGORY_KEY = process.env.RAMADAN_CATEGORY_SLUG?.trim() || "ramadan";

/**
 * Two campaigns the page gives a section of their own, found by what they are
 * called in any of the eight languages. A match is a bonus, not a requirement:
 * the section simply does not appear until the campaign exists.
 */
const FITRAH = /فطر|fitr|fitre|fitrah|zakat al-?fitr/i;
const SPONSORSHIP = /كفالة|يتيم|أيتام|orphan|yetim|kefalet|sponsor/i;
const IFTAR = /إفطار|افطار|iftar|sahur|سحور/i;

type Row = {
  id: string;
  slug: string | null;
  title: string;
  description: string;
  images: string[];
  currentAmount: number;
  targetAmount: number;
  goalType: string | null;
  fundraisingMode: string | null;
  sharePriceUSD: number | null;
  suggestedShareCounts: unknown;
  suggestedDonations: unknown;
  suggestedTeamSupport: unknown;
  shareLabels: unknown;
  translations: { locale: string; title: string; description: string | null; image: string | null; slug: string | null }[];
};

async function loadRamadan(locale: string) {
  const category = await prisma.category.findFirst({
    where: { AND: [whereByIdOrAnyLocaleSlug(CATEGORY_KEY), CATEGORY_ACTIVE_OR_UNSET] },
    select: { id: true, name: true, translations: { select: { locale: true, name: true } } },
  });
  if (!category) return null;

  const campaigns = (await prisma.campaign.findMany({
    where: {
      AND: [{ categoryIds: { has: category.id } }, { isActive: true }, NOT_SOFT_DELETED, NOT_IMPACT_BACKING],
    },
    orderBy: [{ priority: "asc" }, { createdAt: "desc" }],
    take: 24,
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      images: true,
      currentAmount: true,
      targetAmount: true,
      goalType: true,
      fundraisingMode: true,
      sharePriceUSD: true,
      suggestedShareCounts: true,
      suggestedDonations: true,
      suggestedTeamSupport: true,
      shareLabels: true,
      translations: { select: { locale: true, title: true, description: true, image: true, slug: true } },
    },
  })) as unknown as Row[];

  const cards: CampaignCardData[] = campaigns.map((c) => {
    const tr = pickTranslation(c.translations, locale);
    return {
      id: c.id,
      slug: tr?.slug || c.slug,
      title: tr?.title || c.title,
      description: tr?.description || c.description,
      images: tr?.image ? [tr.image, ...c.images] : c.images,
      currentAmount: c.currentAmount,
      targetAmount: c.targetAmount,
      goalType: c.goalType ?? undefined,
      fundraisingMode: c.fundraisingMode ?? undefined,
      sharePriceUSD: c.sharePriceUSD,
      suggestedShareCounts: c.suggestedShareCounts as CampaignCardData["suggestedShareCounts"],
      suggestedDonations: c.suggestedDonations as CampaignCardData["suggestedDonations"],
      suggestedTeamSupport: c.suggestedTeamSupport as CampaignCardData["suggestedTeamSupport"],
      shareLabels: c.shareLabels as CampaignCardData["shareLabels"],
    };
  });

  /** Match on every language we hold, so a campaign named in one is found from all. */
  const findBy = (re: RegExp): RamadanPick | null => {
    const hit = campaigns.find((c) => [c.title, ...c.translations.map((t) => t.title)].some((s) => s && re.test(s)));
    if (!hit) return null;
    const tr = pickTranslation(hit.translations, locale);
    return {
      id: hit.id,
      slug: tr?.slug || hit.slug,
      title: tr?.title || hit.title,
      image: tr?.image || hit.images[0] || null,
      // Only a shares campaign carries a per-unit price, which is what a
      // per-person fitrah and a per-month sponsorship both are.
      unitPriceUSD: hit.fundraisingMode === "SHARES" ? hit.sharePriceUSD : null,
      shareLabels: hit.shareLabels as RamadanPick["shareLabels"],
    };
  };

  const tr = pickTranslation(category.translations as { locale: string; name: string }[], locale);
  return {
    categoryName: tr?.name || category.name,
    cards,
    fitrah: findBy(FITRAH),
    sponsorship: findBy(SPONSORSHIP),
    iftar: findBy(IFTAR),
  };
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "RamadanPage" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: buildLocalizedAlternates({ basePath: "", baseSlug: "ramadan", fallback: "ramadan", currentLocale: locale }),
  };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  let data: Awaited<ReturnType<typeof loadRamadan>> = null;
  try {
    data = await loadRamadan(locale);
  } catch (err) {
    // The month's own content — the countdown, the nights — does not depend on
    // the database, so a failed query must not take the page down with it.
    console.error("ramadan page: failed to load category", err);
  }
  return (
    <RamadanPage
      cards={data?.cards ?? []}
      fitrah={data?.fitrah ?? null}
      sponsorship={data?.sponsorship ?? null}
      iftar={data?.iftar ?? null}
    />
  );
}
