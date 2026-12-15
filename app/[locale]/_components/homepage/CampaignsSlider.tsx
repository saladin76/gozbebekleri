"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useLocale, useTranslations } from "next-intl";
import axios from "axios";
import CampaignCard from "@/app/[locale]/_components/CampaignCard";
import type { CampaignCardData } from "@/app/[locale]/_components/CampaignCard";
import { Loader2 } from "lucide-react";

const INITIAL_LIMIT = 5;
const PAGE_LIMIT = 36;

interface CampaignsSliderProps {
  listView?: boolean;
  /**
   * Server-fetched campaigns. When provided, the slider renders them in the SSR HTML
   * with no loading state — eliminating the empty→skeleton→content swap that previously
   * caused CLS=0.92 on the homepage.
   */
  initialCampaigns?: CampaignCardData[];
  initialNextCursor?: string | null;
  initialHasMore?: boolean;
}

const CampaignsSlider: React.FC<CampaignsSliderProps> = ({
  listView = false,
  initialCampaigns = [],
  initialNextCursor = null,
  initialHasMore = false,
}) => {
  const t = useTranslations("CampaignsSlider");
  const locale = useLocale();
  const [campaigns, setCampaigns] = useState<CampaignCardData[]>(initialCampaigns);
  const [cursor, setCursor] = useState<string | null>(initialNextCursor);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [loading, setLoading] = useState<boolean>(initialCampaigns.length === 0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const apply = () => setIsDesktop(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  // Client-side fallback: if SSR couldn't populate campaigns (e.g. internal API hung,
  // base-URL resolution failed, etc.), fetch them from the browser so the section is
  // never empty for the user.
  useEffect(() => {
    if (initialCampaigns.length > 0) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await axios.get("/api/campaigns", {
          params: { limit: INITIAL_LIMIT, sortBy: "priority", locale },
        });
        if (cancelled) return;
        const items: CampaignCardData[] = response.data?.items ?? [];
        setCampaigns(items);
        setCursor(response.data?.nextCursor ?? null);
        setHasMore(Boolean(response.data?.hasMore));
      } catch {
        if (!cancelled) setError(t("loadError"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  const loadMore = useCallback(async () => {
    const cursorParam = cursor ?? campaigns[campaigns.length - 1]?.id;
    if (!cursorParam || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const response = await axios.get("/api/campaigns", {
        params: {
          limit: PAGE_LIMIT,
          sortBy: "priority",
          locale,
          cursor: cursorParam,
        },
      });
      const nextItems: CampaignCardData[] = response.data?.items ?? [];
      setCampaigns((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        const merged = [...prev];
        for (const c of nextItems) {
          if (!seen.has(c.id)) {
            seen.add(c.id);
            merged.push(c);
          }
        }
        return merged;
      });
      setCursor(response.data?.nextCursor ?? null);
      setHasMore(Boolean(response.data?.hasMore));
    } catch {
      setError(t("loadError"));
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, campaigns, loadingMore, locale, t, hasMore]);

  if (error && campaigns.length === 0) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-gray-600">{error}</p>
      </div>
    );
  }

  // While the client-side fallback fetch is in flight, show a skeleton that matches
  // the real layout so the section doesn't collapse and shift content below it.
  if (loading) {
    return (
      <div className="w-full space-y-4" aria-busy="true">
        <div className="lg:hidden flex overflow-x-hidden gap-3 pb-3 px-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="flex-shrink-0 w-[78vw] max-w-[320px] aspect-[4/3] bg-gray-200 rounded-2xl animate-pulse"
            />
          ))}
        </div>
        {/* Mirrors the real grid below: three columns, featured 2x2. */}
        <div className="hidden lg:grid grid-cols-3 auto-rows-fr gap-4">
          <div className="col-span-2 row-span-2 aspect-[2/1.5] bg-gray-200 rounded-2xl animate-pulse" />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="aspect-[4/3] bg-gray-200 rounded-2xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (campaigns.length === 0) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-gray-600">{t("noCampaigns")}</p>
      </div>
    );
  }

  const featured = campaigns[0];
  const others = campaigns.slice(1);

  return (
    <div className="w-full space-y-4">
      {!isDesktop ? (
        <div className="flex overflow-x-auto gap-3 pb-3 px-4 snap-x snap-mandatory scrollbar-hide">
          <div className="flex-shrink-0 w-[78vw] max-w-[320px] snap-start">
            <CampaignCard campaign={featured} />
          </div>
          {others.map((c) => (
            <div key={c.id} className="flex-shrink-0 w-[78vw] max-w-[320px] snap-start">
              <CampaignCard campaign={c} listView={listView} />
            </div>
          ))}
        </div>
      ) : (
        /* One grid, three columns, every secondary card the same size.
           The old layout ran a 4-column bento (featured 2x2 + four `compact`
           cards) and then a SECOND 4-column grid underneath, so the page showed
           three different card sizes in three different rhythms. The compact
           cards were half-height, which squeezed the image and pushed the title
           onto the amount line. The approved mock-up has one uniform grid with
           a single wide featured tile, so that is what this builds. */
        <div className="grid grid-cols-3 auto-rows-fr gap-4">
          <div className="col-span-2 row-span-2">
            <CampaignCard campaign={featured} isFeatured className="h-full" />
          </div>
          {others.map((c) => (
            <CampaignCard key={c.id} campaign={c} />
          ))}
        </div>
      )}

      {(hasMore || loadingMore) && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore || !hasMore}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#025EB8]/30 bg-white px-6 py-3 text-sm font-semibold text-[#025EB8] shadow-sm transition hover:bg-[#025EB8]/5 disabled:opacity-60"
          >
            {loadingMore ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("loadingMore")}
              </>
            ) : (
              t("showMore")
            )}
          </button>
        </div>
      )}
    </div>
  );
};

export default CampaignsSlider;
