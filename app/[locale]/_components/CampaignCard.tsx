"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { appendCurrencyQuery, getCurrencyCodeForLinks } from "@/lib/currency-link";
import { useSearchParams } from "next/navigation";
import { ProgressFill } from "@/components/motion/ProgressFill";
import { FALLBACK_CAMPAIGN_IMAGE as FALLBACK_IMG } from "@/lib/campaign/fallback-image";
import { formatNumber } from "@/hooks/formatNumber";
import { useCurrency } from "@/context/CurrencyContext";
import { useTranslations } from "next-intl";

const DonationDialog = dynamic(() => import("@/components/DonationDialog"), { ssr: false });
import CategoryIcon from "@/components/CategoryIcon";
import { Heart, ShoppingCart, Zap } from "lucide-react";
import type { SuggestedDonationsConfig } from "@/lib/campaign/suggested-donations";
import type { SuggestedTeamSupportConfig } from "@/lib/campaign/suggested-team-support";
import { resolveSharePlural, type ShareLabelsConfig } from "@/lib/campaign/share-labels";
import { useLocale } from "next-intl";
import { TRANSLATION_UNAVAILABLE } from "@/lib/campaign/localized-title";
import { isValidLocale } from "@/lib/locales";

const RESUME_KEY = "campaignDonateResume";

// 4:3 crop — matches the aspect-[4/3] container used everywhere.
// q_auto:eco is ~30% smaller than q_auto:good with no perceptible quality loss for thumbnails;
// f_auto serves AVIF/WebP automatically based on the Accept header.
function buildImgSrc(src: string, width = 640, height = 480): string {
  if (!src.includes("res.cloudinary.com")) return src;
  return src.replace(
    /\/upload\//,
    `/upload/f_auto,q_auto:eco,w_${width},h_${height},c_fill,g_auto/`
  );
}

export interface CampaignCardData {
  titleLocale?: string;
  translationMissing?: boolean;
  id: string;
  slug?: string | null;
  images: string[];
  title: string;
  description: string;
  currentAmount: number;
  targetAmount: number;
  progress?: number;
  showProgress?: boolean;
  fundraisingMode?: string;
  goalType?: string;
  sharePriceUSD?: number | null;
  suggestedShareCounts?: { counts: number[]; priceByCurrency?: Record<string, number> } | null;
  suggestedDonations?: SuggestedDonationsConfig | null;
  suggestedTeamSupport?: SuggestedTeamSupportConfig | null;
  /** Per-campaign custom unit names ("sheep" / "meal" / etc.) keyed by locale. */
  shareLabels?: ShareLabelsConfig | null;
  category?: { id?: string; slug?: string | null; name?: string; icon?: string | null } | null;
}

type DonationDialogCampaignContext = {
  goalType?: string;
  fundraisingMode?: string;
  sharePriceUSD?: number | null;
  suggestedShareCounts?: { counts: number[]; priceByCurrency?: Record<string, number> } | null;
  suggestedDonations?: SuggestedDonationsConfig | null;
  suggestedTeamSupport?: SuggestedTeamSupportConfig | null;
  shareLabels?: ShareLabelsConfig | null;
};

interface CampaignCardProps {
  campaign: CampaignCardData;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
  /**
   * Load this card's photo eagerly, at high priority.
   *
   * Only featured cards used to get it, and a listing page has no featured card — so on
   * /campaigns every photo was lazy, including the one filling the top of a phone screen. The
   * browser cannot start the largest paint until it has parsed its way down to that image, which
   * is why the measured LCP sat at six and a half seconds. The listing passes this for the cards
   * that open above the fold; everything below stays lazy.
   */
  priority?: boolean;
  isFeatured?: boolean;
  compact?: boolean;
  listView?: boolean;
}

export function CampaignCard({ campaign, className, onClick, isFeatured = false, compact = false, listView = false, priority = false }: CampaignCardProps) {
  const t = useTranslations("CampaignsPage");
  const locale = useLocale();
  const { convertToCurrency, currencySymbol: symbol } = useCurrency();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [donationOpen, setDonationOpen] = useState(false);
  const [donationDialogMounted, setDonationDialogMounted] = useState(false);
  const [donationContext, setDonationContext] = useState<DonationDialogCampaignContext | null>(null);
  const [addToCartMode, setAddToCartMode] = useState(false);

  const snapshotDonationContext = (): DonationDialogCampaignContext => ({
    goalType: campaign.goalType,
    fundraisingMode: campaign.fundraisingMode,
    sharePriceUSD: campaign.sharePriceUSD ?? null,
    suggestedShareCounts: campaign.suggestedShareCounts ?? null,
    shareLabels: campaign.shareLabels ?? null,
    suggestedDonations: campaign.suggestedDonations ?? null,
    suggestedTeamSupport: campaign.suggestedTeamSupport ?? null,
  });

  const progress = Math.min(Number(campaign.progress ?? 0), 100);
  const raised = convertToCurrency(Math.round(campaign.currentAmount)).convertedValue ?? 0;
  const target = convertToCurrency(Math.round(campaign.targetAmount)).convertedValue ?? 0;
  const isOpenGoal = String(campaign.goalType ?? "").toLowerCase() === "open";
  const hasTargetAmount = Number(campaign.targetAmount) > 0;
  const hideBottomStats = isOpenGoal && !hasTargetAmount;

  useEffect(() => {
    if (searchParams.get("openCampaignDonation") !== "1") return;
    try {
      const stored = typeof window !== "undefined" ? sessionStorage.getItem(RESUME_KEY) : null;
      if (!stored) return;
      const data = JSON.parse(stored) as { campaignId?: string } & DonationDialogCampaignContext;
      if (data.campaignId !== campaign.id) return;
      sessionStorage.removeItem(RESUME_KEY);
      setDonationContext({
        goalType: data.goalType ?? campaign.goalType,
        fundraisingMode: data.fundraisingMode ?? campaign.fundraisingMode,
        sharePriceUSD: data.sharePriceUSD ?? campaign.sharePriceUSD ?? null,
        suggestedShareCounts: data.suggestedShareCounts ?? campaign.suggestedShareCounts ?? null,
        suggestedDonations: data.suggestedDonations ?? campaign.suggestedDonations ?? null,
        suggestedTeamSupport: data.suggestedTeamSupport ?? campaign.suggestedTeamSupport ?? null,
        shareLabels: data.shareLabels ?? campaign.shareLabels ?? null,
      });
      setDonationDialogMounted(true);
      setDonationOpen(true);
    } catch { /* ignore */ }
    router.replace(appendCurrencyQuery(pathname, getCurrencyCodeForLinks()));
  }, [
    searchParams,
    campaign.id,
    campaign.goalType,
    campaign.fundraisingMode,
    campaign.sharePriceUSD,
    campaign.suggestedShareCounts,
    campaign.suggestedDonations,
    pathname,
    router,
  ]);

  const handleDonateClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setAddToCartMode(false);
    setDonationContext(snapshotDonationContext());
    setDonationDialogMounted(true);
    setDonationOpen(true);
  };

  const handleAddToCartClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setAddToCartMode(true);
    setDonationContext(snapshotDonationContext());
    setDonationDialogMounted(true);
    setDonationOpen(true);
  };

  const storeDonationResume = () => {
    if (typeof window === "undefined") return;
    sessionStorage.setItem(
      RESUME_KEY,
      JSON.stringify({
        campaignId: campaign.id,
        ...snapshotDonationContext(),
      })
    );
  };

  const rawImgSrc = campaign.images?.[0] || FALLBACK_IMG;
  const imgSrc = buildImgSrc(rawImgSrc);

  return (
    <>
      {/* ── Mobile horizontal list row (listView only, hidden on sm+) ── */}
      {listView && !isFeatured && (
        <div className="sm:hidden flex flex-row bg-white rounded-xl overflow-hidden border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
          <Link href={`/campaign/${campaign.slug || campaign.id}`} onClick={onClick} className="relative flex-shrink-0 w-28 aspect-square">
            <Image src={buildImgSrc(rawImgSrc, 320, 320)} alt={campaign.title} fill sizes="112px" className="object-cover" draggable={false} />
          </Link>
          <div className="flex flex-col justify-between flex-1 min-w-0 px-3 py-2.5">
            {campaign.category?.name && (
              <p className="text-[10px] text-gray-400 font-medium truncate mb-0.5">{campaign.category.name}</p>
            )}
            <Link href={`/campaign/${campaign.slug || campaign.id}`} onClick={onClick}>
              <h3 lang={campaign.titleLocale} dir={campaign.titleLocale === "ar" ? "rtl" : "ltr"} className="text-[13px] font-bold text-gray-900 line-clamp-2 leading-snug">{campaign.title}</h3>
              {campaign.translationMissing && <p className="text-xs text-gray-600">{TRANSLATION_UNAVAILABLE[isValidLocale(locale) ? locale : "ar"]}</p>}
            </Link>
            <div className="mt-1.5">
              <div className="w-full bg-gray-100 rounded-full h-[3px] mb-1">
                <ProgressFill percent={progress} className="bg-gradient-to-r from-[#FA5D17] to-[#ff8c55] h-[3px] rounded-full" />
              </div>
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-black text-gray-800">{symbol}{formatNumber(raised)} <span className="font-normal text-gray-400">{t("raised") || "جُمع"}</span></p>
                <button onClick={handleDonateClick} className="text-[10px] font-bold text-white bg-[#025EB8] hover:bg-[#014fa0] px-2.5 py-1 rounded-full transition-colors flex-shrink-0">
                  {t("donateNow") || "تبرع"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Card view (always on sm+, always when not listView) ── */}
      <div
        className={`${listView && !isFeatured ? "hidden sm:flex" : "flex"} group/card relative bg-white rounded-2xl overflow-hidden border shadow-sm hover:shadow-xl hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 transition-[box-shadow,transform,border-color] duration-site-base ease-site-out flex-col ${isFeatured ? "border-[#FA5D17]/40 hover:shadow-[#FA5D17]/15 ring-1 ring-[#FA5D17]/20" : "border-gray-100 hover:shadow-[#025EB8]/12"} ${className ?? ""}`}
      >
        {/* Full image with everything overlaid */}
        <Link href={`/campaign/${campaign.slug || campaign.id}`} prefetch={true} onClick={onClick} className="relative flex-1 block">
          <div className={`relative w-full overflow-hidden ${isFeatured ? "h-full" : "aspect-[4/3]"}`}>
            <Image
              src={isFeatured ? buildImgSrc(rawImgSrc, 960, 720) : imgSrc}
              alt={campaign.title}
              fill
              sizes={isFeatured ? "(max-width: 640px) 90vw, 50vw" : "(max-width: 640px) 70vw, (max-width: 1024px) 300px, 25vw"}
              className="object-cover group-hover/card:scale-[1.04] transition-transform duration-700 ease-site-out"
              draggable={false}
              priority={isFeatured || priority}
              fetchPriority={isFeatured || priority ? "high" : undefined}
              quality={70}
            />

            {/* Scrim */}
            {/* Deeper, higher-reaching scrim: the title and the raised/goal figures sit
                on it, and at the larger type size they were landing on the lit part of
                photos. The old stop ran out before the text did. */}
            {/* Weighted to the bottom: dense where the text sits, clearing quickly so the
                photo stays visible. A first attempt used via-black/40 at the midpoint and
                buried the lower half of every image — on a charity page the photograph is
                the point, so the scrim has to pay for itself in legibility only. */}
            <div className={`absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 via-30% to-transparent`} />

            {/* Featured badge — top end */}
            {isFeatured && (
              <div className="absolute top-3 end-3">
                <span className="inline-flex items-center gap-1.5 bg-[#FA5D17] text-white text-[11px] font-black px-3 py-1.5 rounded-full shadow-lg shadow-[#FA5D17]/40">
                  <Zap className="w-3 h-3 fill-white" />
                  {t("featuredBadge")}
                </span>
              </div>
            )}

            {/* Category badge — featured only */}
            {isFeatured && campaign.category?.name && (
              <div className="absolute top-3 start-3 max-w-[45%]">
                <span className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-md text-white text-[11px] font-bold px-2.5 py-1 rounded-full border border-white/30 shadow-sm">
                  <CategoryIcon name={campaign.category.icon} className="w-3 h-3 flex-shrink-0" />
                  <span className="truncate">{campaign.category.name}</span>
                </span>
              </div>
            )}

            {/* Title + stats — overlaid at bottom */}
            <div className={`absolute bottom-0 inset-x-0 ${isFeatured ? "px-5 pb-5" : compact ? "px-2 pb-2" : "px-3 pb-2.5 sm:px-4 sm:pb-3.5"}`}>
              <h3 lang={campaign.titleLocale} dir={campaign.titleLocale === "ar" ? "rtl" : "ltr"} className={`text-white font-bold leading-snug drop-shadow-md mb-1.5 ${isFeatured ? "text-lg lg:text-2xl xl:text-3xl line-clamp-2" : compact ? "text-[13px] sm:text-[15px] line-clamp-2" : "text-[13px] sm:text-[15px] line-clamp-2"}`}>
                {campaign.title}
              </h3>
              {campaign.translationMissing && <p className="mb-1 text-xs text-white">{TRANSLATION_UNAVAILABLE[isValidLocale(locale) ? locale : "ar"]}</p>}

              {!hideBottomStats && (campaign.showProgress !== false ? (
                <>
                  {/* On the featured tile there is room for two labelled columns.
                      On the small cards there is not: the old layout pushed two
                      unlabelled figures to opposite edges, so the card read as
                      "$0 ... $0" with nothing saying which was which. One line
                      carries the same two numbers and says what they are. */}
                  {isFeatured ? (
                    <div className="flex items-end justify-between mb-2">
                      <div>
                        <p className="text-white/50 text-[9px] font-semibold uppercase tracking-widest mb-0.5">{t("raised") || "جُمع"}</p>
                        <p className="text-white font-black leading-none text-lg">
                          {symbol}{formatNumber(raised)}
                        </p>
                      </div>
                      <div className="text-end">
                        <p className="text-white/50 text-[9px] font-semibold uppercase tracking-widest mb-0.5">{t("goal") || "الهدف"}</p>
                        <p className="text-white/65 font-semibold leading-none text-base">
                          {symbol}{formatNumber(target)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className={`flex items-baseline gap-1.5 mb-1.5 ${compact ? "text-[11px]" : "text-[11px] sm:text-xs"}`}>
                      <span className="text-white font-black leading-none">
                        {symbol}{formatNumber(raised)}
                      </span>
                      <span className="text-white/60 font-medium leading-none">
                        {t("ofGoal", { goal: `${symbol}${formatNumber(target)}` })}
                      </span>
                    </div>
                  )}
                  <div className={`w-full bg-white/20 rounded-full ${isFeatured ? "h-1.5" : "h-[3px]"}`}>
                    <ProgressFill
                      percent={progress}
                      className={`bg-gradient-to-r from-[#FA5D17] to-[#ff8c55] rounded-full ${isFeatured ? "h-1.5" : "h-[3px]"}`}
                    />
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between">
                  <span className={`text-white font-black ${isFeatured ? "text-lg" : compact ? "text-[11px]" : "text-[11px] sm:text-sm"}`}>{symbol}{formatNumber(raised)}</span>
                  <span className="text-white/60 text-[9px] sm:text-[10px]">
                    {campaign.fundraisingMode === "SHARES"
                      ? resolveSharePlural(campaign.shareLabels ?? null, locale) ?? t("sharesCampaignLabel")
                      : t("openGoalLabel")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Link>

        {/* Action strip — follows the approved mock-up: two labelled buttons of
            equal weight, the solid blue donate beside an outlined add-to-cart.
            Both carry their label, so neither depends on an icon being read
            correctly, and the pair sits on white padding rather than welded to
            the card's bottom edge. */}
        <div className={`flex items-stretch gap-2 bg-white ${isFeatured ? "p-3" : compact ? "p-2" : "p-2.5"}`}>
          <button
            onClick={handleDonateClick}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg text-white bg-brand-600 hover:bg-brand-700 font-bold transition-[background-color,transform] duration-site-press ease-site-out active:scale-[0.98] group/btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1 ${isFeatured ? "text-sm py-3" : compact ? "text-[11px] py-2" : "text-xs py-2.5"}`}
          >
            <Heart className={`fill-white/30 group-hover/btn:fill-white/60 transition-all ${isFeatured ? "w-4 h-4" : "w-3 h-3"}`} />
            {t("donateNow") || "تبرع الآن"}
          </button>
          <button
            onClick={handleAddToCartClick}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-brand-700 hover:border-brand-600 hover:bg-brand-50 font-semibold transition-[background-color,border-color,transform] duration-site-press ease-site-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1 ${isFeatured ? "text-sm py-3" : compact ? "text-[11px] py-2" : "text-xs py-2.5"}`}
          >
            <ShoppingCart className={`${isFeatured ? "w-4 h-4" : "w-3 h-3"}`} />
            {t("addToCart") || "أضف إلى السلة"}
          </button>
        </div>
      </div>

      {donationDialogMounted && (
      <DonationDialog
        isOpen={donationOpen}
        onClose={() => {
          setDonationOpen(false);
          setDonationContext(null);
          setAddToCartMode(false);
        }}
        oneTimeOnly={addToCartMode}
        campaignId={campaign.id}
        campaignTitle={campaign.title}
        campaignImage={rawImgSrc}
        fundraisingMode={donationContext?.fundraisingMode ?? campaign.fundraisingMode}
        targetAmount={campaign.targetAmount}
        amountRaised={campaign.currentAmount}
        goalType={donationContext?.goalType ?? campaign.goalType}
        sharePriceUSD={donationContext?.sharePriceUSD ?? campaign.sharePriceUSD ?? null}
        suggestedShareCounts={donationContext?.suggestedShareCounts ?? campaign.suggestedShareCounts ?? null}
        shareLabels={donationContext?.shareLabels ?? campaign.shareLabels ?? null}
        suggestedDonations={donationContext?.suggestedDonations ?? campaign.suggestedDonations ?? null}
        suggestedTeamSupport={donationContext?.suggestedTeamSupport ?? campaign.suggestedTeamSupport ?? null}
        authCallbackUrl={
          typeof window !== "undefined"
            ? appendCurrencyQuery(
                `${pathname}?openCampaignDonation=1`,
                getCurrencyCodeForLinks()
              )
            : undefined
        }
        onAuthCheckpoint={storeDonationResume}
      />
      )}
    </>
  );
}

export default CampaignCard;
