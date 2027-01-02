"use client";

import React, { Fragment, Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import axios from "axios";
import {
  Globe,
  MoreHorizontal,
  Baby,
  Home,
  Map,
  ArrowRight,
} from "lucide-react";
import CategoryIcon from "@/components/CategoryIcon";

import HeroSlider, { type SlideItem } from "./HeroSlider";
import CampaignsSlider from "./CampaignsSlider";
import SectionHeading from "./SectionHeading";
import QuickDonate from "./QuickDonate";
import { Reveal } from "@/components/motion/Reveal";
import BlogCard from "../BlogCard";
import { useTranslations, useLocale } from "next-intl";
import { Link } from "@/i18n/routing";
import type { CampaignCardData } from "../CampaignCard";
import ImpactBuilder, {
  ImpactTexture,
} from "../../impact/_components/ImpactBuilder";
import { impactCampaignPath } from "@/lib/impact/routing";
import type { ImpactNeed, ImpactRegion } from "@/lib/impact/config";
import { parseHomeLayout, visibleHomeSections, type HomeSectionId } from "@/lib/home-layout";

// LiveDonationsTicker is a non-critical floating widget — keep it client-only
// and below-the-fold so it doesn't pull its chunk into the LCP critical path.
const LiveDonationsTicker = dynamic(
  () => import("@/components/LiveDonationsTicker"),
  {
    loading: () => null,
    ssr: false,
  },
);

/** Category tiles are small, so pull a correspondingly small Cloudinary render. */
function buildTileSrc(src: string, width: number): string {
  if (!src.includes("res.cloudinary.com")) return src;
  return src.replace(
    /\/upload\//,
    `/upload/f_auto,q_auto:eco,w_${width},c_fill,g_auto/`,
  );
}

interface CategoryItem {
  id: string;
  slug?: string | null;
  name: string;
  image?: string | null;
  icon?: string | null;
  order?: number;
}

interface PostItem {
  id: string;
  slug?: string | null;
  title: string;
  description: string | null;
  image: string | null;
  published: boolean;
  createdAt: string;
}

interface FeaturedImpact {
  slug: string;
  impactCampaignId: string;
  campaignId: string;
  title: string;
  intro: string;
  regions: ImpactRegion[];
  needs: ImpactNeed[];
  allowMonthly: boolean;
}

interface HomePageContentProps {
  firstHeroImage?: string | null;
  initialSlides?: SlideItem[];
  initialCampaigns: CampaignCardData[];
  initialNextCursor: string | null;
  initialHasMore: boolean;
  initialCategories: CategoryItem[];
  initialPosts: PostItem[];
  featuredImpact?: FeaturedImpact | null;
  /** The dashboard's arrangement. Absent means the defaults, i.e. the page as it always was. */
  homeLayout?: unknown;
}

const STATS = [
  {
    icon: Home,
    valueKey: "stat1Value",
    labelKey: "stat1Label",
    value: "100K+",
  },
  {
    icon: Baby,
    valueKey: "stat2Value",
    labelKey: "stat2Label",
    value: "500K+",
  },
  { icon: Globe, valueKey: "stat3Value", labelKey: "stat3Label", value: "20" },
  { icon: Map, valueKey: "stat4Value", labelKey: "stat4Label", value: "4" },
];

const HomePage: React.FC<HomePageContentProps> = ({
  firstHeroImage,
  initialSlides = [],
  initialCampaigns,
  initialNextCursor,
  initialHasMore,
  initialCategories,
  initialPosts,
  featuredImpact,
  homeLayout,
}) => {
  const t = useTranslations("HomePage");
  const locale = useLocale();
  // Tolerant on purpose: a malformed stored row falls back to the default order rather than
  // blanking the association's front page. See lib/home-layout.ts.
  const layout = parseHomeLayout(homeLayout);

  // Mirror SSR-provided data into local state. If SSR's internal fetches failed
  // (e.g. base-URL resolution mismatch, internal API timeout), we'll populate them
  // from the browser as a fallback so the homepage is never blank.
  const [categories, setCategories] =
    useState<CategoryItem[]>(initialCategories);
  const [posts, setPosts] = useState<PostItem[]>(initialPosts);

  useEffect(() => {
    if (categories.length > 0) return;
    let cancelled = false;
    fetch(
      `/api/categories?locale=${locale}&limit=12&sortBy=order&navigation=true`,
    )
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data) => {
        if (cancelled) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setCategories(items as CategoryItem[]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  useEffect(() => {
    if (posts.length > 0) return;
    let cancelled = false;
    axios
      .get("/api/posts", { params: { locale, limit: 3 } })
      .then((r) => {
        if (cancelled) return;
        const items = Array.isArray(r.data?.items) ? r.data.items : [];
        setPosts(items as PostItem[]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  /**
   * Each section, keyed by the id the dashboard orders them with. The map is built first and
   * rendered second, so moving a section in the dashboard moves it here and nowhere else — the
   * markup inside each entry is exactly what this file always had.
   *
   * The hero is not in the map. It is pinned to the top: `page.tsx` preloads its first image to
   * keep the largest paint fast, and that preload is wasted the moment the hero moves below the
   * fold. The dashboard shows it as a locked row for the same reason.
   */
  const sectionNodes: Record<HomeSectionId, React.ReactNode> = {
    campaigns: (
      <>
        {/* ── Featured Campaigns Slider — fully SSR'd from server-fetched data, so the
                cards render in the initial HTML and there's nothing to shift in. */}
        <section className="bg-gray-50 pt-14 sm:pt-20 pb-6 sm:pb-8">
          <div className="max-w-7xl mx-auto px-4">
            <SectionHeading
              eyebrow={t("featuredProjects") || "ÖNE ÇIKAN PROJELER"}
              title={t("currentProjects") || "Güncel Projeler"}
              href="/campaigns"
              linkLabel={t("viewAll") || "Tümünü Gör"}
            />
            {/* Suspense boundary required because CampaignCard descendants call useSearchParams. */}
            <Suspense fallback={null}>
              <CampaignsSlider
                initialCampaigns={initialCampaigns}
                initialNextCursor={initialNextCursor}
                initialHasMore={initialHasMore}
              />
            </Suspense>
          </div>
        </section>
      </>
    ),
    impact: (
      <>
        {/* ── Make an impact for a child — compact builder; picks carry over to the full page. */}
        {featuredImpact && (
          <section className="relative isolate bg-gray-50 pb-10 pt-6 sm:pb-14 sm:pt-8">
            <ImpactTexture />
            <div className="max-w-7xl mx-auto px-4">
              <SectionHeading
                eyebrow={t("impactEyebrow")}
                title={featuredImpact.title}
                intro={featuredImpact.intro}
                href={impactCampaignPath(locale, featuredImpact.slug).slice(
                  locale.length + 1,
                )}
                linkLabel={t("impactFullPage")}
              />
              <ImpactBuilder
                variant="compact"
                impactCampaignId={featuredImpact.impactCampaignId}
                campaignId={featuredImpact.campaignId}
                title={featuredImpact.title}
                intro={featuredImpact.intro}
                regions={featuredImpact.regions}
                needs={featuredImpact.needs}
                allowMonthly={featuredImpact.allowMonthly}
              />
            </div>
          </section>
        )}
      </>
    ),
    quickDonate: (
      <>

        {/* ── Quick Donate — also SSR'd with the categories the server already fetched. */}
        <section className="relative py-12 sm:py-16 overflow-hidden bg-gray-50">
          <div className="relative z-10 max-w-7xl mx-auto">
            <Suspense fallback={null}>
              <QuickDonate initialCategories={categories} />
            </Suspense>
          </div>
        </section>
      </>
    ),
    stats: (
      <>

        {/* ── Statistics Banner ──
            Was a full-bleed `#ff6a25` band with repeating confetti doodles.

            Contrast: white on that orange measured 2.86:1, failing WCAG AA even at
            the 3.0 threshold for large text, and the labels sat at `text-white/80`
            on top of it. Brand-700 figures on white are 8.8:1 and the labels are
            darker still.

            Tone: a saturated orange wall with doodles reads as a template. Orange
            now appears only on the icon and the rule, which makes it an accent
            again. The ground is white rather than another dark band because the
            footer immediately below is already navy (#0A2D6E) — two dark bands in
            a row merge into one slab with a seam through it. White here gives the
            page a light-to-dark close instead.

            `#ff6a25` was also a fourth orange — neither `brand-orange` (#FA5D17)
            nor any step of its scale. It appeared exactly once, here. */}
        <section className="bg-white py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4">
            {/* One tinted panel with hairline dividers between the figures, per the
                approved mock-up: the four numbers read as a single claim about the
                association rather than four loose tiles. */}
            <div className="rounded-2xl bg-brand-50 px-4 py-8 sm:px-8 sm:py-10">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-8 divide-y-0 lg:divide-x lg:rtl:divide-x-reverse lg:divide-brand-200/70">
                {STATS.map((stat, i) => (
                  <Reveal key={i} index={i} className="flex flex-col items-center text-center px-2 sm:px-4">
                    {/* tabular-nums keeps the four figures on a common width so the
                        row reads as a set instead of four unrelated numbers. */}
                    <span className="text-[34px] sm:text-[42px] font-extrabold tabular-nums leading-none tracking-tight text-brand-700">
                      {stat.value}
                    </span>
                    <span className="text-[13px] sm:text-sm text-slate-600 mt-2.5 font-medium">
                      {t(stat.labelKey as Parameters<typeof t>[0]) || stat.labelKey}
                    </span>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </section>
      </>
    ),
    categories: (
      <>
        {/* ── Donation Categories ── */}
        {categories.length > 0 && (
          <section
            className="bg-gray-50 py-5 sm:py-6 border-y border-gray-100"
            style={{
              backgroundImage: "url('/bg.webp')",
              backgroundRepeat: "repeat",
              backgroundSize: "200px",
              backgroundBlendMode: "multiply",
            }}
          >
            <div className="max-w-7xl mx-auto px-4">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <span className="text-[11px] font-bold text-[#FA5D17] uppercase tracking-widest">
                    {t("weHelp") || "WE HELP"}
                  </span>
                  <h2 className="text-lg sm:text-xl font-extrabold text-gray-900">
                    {t("donationCategories") || "Donation Categories"}
                  </h2>
                </div>
                <Link
                  href="/campaigns"
                  className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-[#025EB8] hover:text-[#FA5D17] transition-colors"
                >
                  {t("viewAll") || "View all"}{" "}
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-3 lg:grid-cols-6 gap-2">
                {categories.slice(0, 6).map((cat, i) => (
                  <Reveal key={cat.id} index={i}>
                  <Link
                    href={`/category/${cat.slug || cat.id}`}
                    className="group relative block aspect-[4/5] sm:aspect-[3/4] overflow-hidden rounded-xl bg-[#0b3f74] shadow-sm ring-1 ring-black/5 transition-[box-shadow,transform] duration-site-base ease-site-out hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[#025EB8]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FA5D17]"
                  >
                    {cat.image ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={buildTileSrc(cat.image, 400)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-site-out group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="absolute inset-0 bg-gradient-to-br from-[#025EB8] to-[#0b3f74]" />
                    )}

                    {/* Legibility scrim — dark at the bottom where the name sits. */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/5 transition-opacity duration-300 group-hover:from-[#025EB8]/90 group-hover:via-black/45" />

                    <div className="absolute inset-0 flex flex-col justify-between p-2 sm:p-2.5">
                      <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center self-start rounded-lg bg-white/20 backdrop-blur-sm ring-1 ring-white/25 transition-colors group-hover:bg-[#FA5D17] group-hover:ring-[#FA5D17]">
                        <CategoryIcon
                          name={cat.icon}
                          className="h-4 w-4 sm:h-[18px] sm:w-[18px] text-white"
                        />
                      </span>
                      <span className="text-[12px] sm:text-[13px] font-bold leading-tight text-white line-clamp-2 drop-shadow-sm">
                        {cat.name}
                      </span>
                    </div>
                  </Link>
                  </Reveal>
                ))}
              </div>

              <div className="sm:hidden text-center mt-3">
                <Link
                  href="/campaigns"
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#025EB8]"
                >
                  {t("viewAll") || "View all"}{" "}
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </Link>
              </div>
            </div>
          </section>
        )}
      </>
    ),
    posts: (
      <>
        {/* ── News / Blog ── */}
        {posts.length > 0 && (
          <section className="bg-white py-10 sm:py-14">
            <div className="max-w-7xl mx-auto px-4">
              <SectionHeading
                eyebrow={t("latestNews") || "SON HABERLER"}
                title={t("news") || "Haberler"}
                href="/blog"
                linkLabel={t("viewAll") || "Tümünü Gör"}
              />
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {posts.map((post, i) => (
                  <Reveal key={post.id} index={i}>
                  <BlogCard
                    title={post.title}
                    image={
                      post.image ||
                      "https://i.ibb.co/N2zVsqfg/calisma-alanlarimiz-egitim-sektoru.jpg"
                    }
                    link={`/blog/${post.slug || post.id}`}
                  />
                  </Reveal>
                ))}
              </div>
              <div className="mt-6 text-center sm:hidden">
                <Link
                  href="/blog"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#025EB8]"
                >
                  {t("viewAll") || "Tümünü Gör"}{" "}
                  <MoreHorizontal className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </section>
        )}
      </>
    ),
  };

  return (
    <div className="bg-white">
      {/* ── Hero Slider — pinned, never reordered (see sectionNodes above). ── */}
      <HeroSlider
        initialSlides={initialSlides}
        initialFirstImage={firstHeroImage ?? null}
      />

      {visibleHomeSections(layout).map((id) => (
        <Fragment key={id}>{sectionNodes[id]}</Fragment>
      ))}

      {layout.toggles.ticker && <LiveDonationsTicker />}
    </div>
  );
};

export default HomePage;
