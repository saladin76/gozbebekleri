"use client";
import React, { useState, useEffect, useCallback } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { Link } from "@/i18n/routing";
import { prefersReducedMotion } from "@/lib/motion/in-view";

export interface SlideItem {
  id: string;
  title: string;
  description: string;
  image: string | null;
  showButton: boolean;
  buttonText: string;
  buttonLink: string;
  order: number;
}

/** How long a slide is read for. The indicator's bar (`site-dwell` in tailwind.config.ts) fills over the same 8s. */
const DWELL_MS = 8000;

interface HeroSliderProps {
  /**
   * Slides fetched server-side. When provided, the component renders the first slide
   * synchronously into the SSR HTML — that <img> is the LCP element, so eliminating
   * the previous on-mount /api/slides re-fetch removes a 1–2 s window where Lighthouse
   * was measuring LCP at the *swapped* image, not the SSR-painted one.
   */
  initialSlides?: SlideItem[];
  /** Fallback image (typically a Cloudinary URL) when initialSlides is empty. */
  initialFirstImage?: string | null;
}

function buildHeroSrc(src: string, width: number): string {
  if (!src.includes("res.cloudinary.com")) return src;
  return src.replace(
    /\/upload\//,
    `/upload/f_auto,q_auto:eco,w_${width},c_limit/`
  );
}

function buildHeroSrcSet(src: string): string {
  return [640, 1024, 1536]
    .map((w) => `${buildHeroSrc(src, w)} ${w}w`)
    .join(", ");
}

const HeroSlider: React.FC<HeroSliderProps> = ({ initialSlides = [], initialFirstImage }) => {
  const t = useTranslations("HeroSlider");
  // The association's name is only carried in the QuickDonate namespace, and it is
  // already translated for all eight locales there — reused rather than duplicated.
  const tQuick = useTranslations("QuickDonate");
  const locale = useLocale() as "ar" | "en" | "fr";
  const isRTL = locale === "ar";
  const [slides, setSlides] = useState<SlideItem[]>(initialSlides);
  const [current, setCurrent] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  // Starts false so the server and the browser agree, and stays false for a visitor
  // who asked for less motion: their slides change only when they say so.
  const [autoplay, setAutoplay] = useState(false);
  useEffect(() => setAutoplay(!prefersReducedMotion()), []);

  // Only re-fetch from /api/slides if the server didn't provide them (or if the
  // locale changed after hydration via the language switcher). When SSR didn't
  // populate slides — fetch immediately so the user never sees a blank hero.
  useEffect(() => {
    if (initialSlides.length > 0) return;
    let cancelled = false;
    fetch(`/api/slides?locale=${locale}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const items = data?.items ?? [];
        setSlides(Array.isArray(items) ? items : []);
        setCurrent(0);
      })
      .catch(() => {
        if (!cancelled) setSlides([]);
      });
    return () => {
      cancelled = true;
    };
  }, [locale, initialSlides.length]);

  const nextSlide = useCallback(() => {
    setCurrent((prev) => (slides.length ? (prev + 1) % slides.length : 0));
  }, [slides.length]);

  const prevSlide = useCallback(() => {
    setCurrent((prev) => (slides.length ? (prev - 1 + slides.length) % slides.length : 0));
  }, [slides.length]);

  // Auto-rotation. Hold the first slide for an extra-long time so the LCP image stays
  // stable through the measurement window.
  useEffect(() => {
    if (!isPlaying || !autoplay || slides.length <= 1) return;
    const slideInterval = setInterval(() => {
      nextSlide();
    }, DWELL_MS);
    return () => clearInterval(slideInterval);
    // `current` restarts the clock, so a slide chosen by hand gets its full time.
  }, [isPlaying, autoplay, nextSlide, slides.length, current]);

  // Hard fallback: if neither initialSlides nor initialFirstImage is provided we still
  // need *some* element above the fold so Lighthouse can mark it as LCP and so the
  // page never looks empty.
  if (slides.length === 0) {
    const fallback = initialFirstImage;
    if (!fallback) {
      // Reached when neither SSR nor /api/slides returned anything. It still has to
      // be a painted block above the fold for LCP, but an empty 550px gradient reads
      // as a broken page, so it carries the association's name and a way forward.
      return (
        <div className="relative w-full h-[350px] sm:h-[400px] md:h-[450px] lg:h-[500px] xl:h-[550px] bg-gradient-to-br from-[#025EB8] to-[#0f172a] flex items-center justify-center">
          <div className="text-center text-white px-6 max-w-xl">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold leading-snug">
              {tQuick("associationName")}
            </h1>
            <span className="mx-auto mt-4 block h-1 w-12 rounded-full bg-[#FA5D17]" />
            <Link
              href="/campaigns"
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#FA5D17] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#e04d0f]"
            >
              {t("quickDonate")}
            </Link>
          </div>
        </div>
      );
    }
    return (
      <div className="relative w-full h-[350px] sm:h-[400px] md:h-[450px] lg:h-[500px] xl:h-[550px] overflow-hidden">
        <div className="absolute inset-0 bg-[#0f172a]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={buildHeroSrc(fallback, 1024)}
            srcSet={buildHeroSrcSet(fallback)}
            sizes="100vw"
            alt=""
            decoding="async"
            fetchPriority="high"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-black/30 to-black/50 z-10" />
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-[350px] sm:h-[400px] md:h-[450px] lg:h-[500px] xl:h-[550px] overflow-hidden"
      onMouseEnter={() => setIsPlaying(false)}
      onMouseLeave={() => setIsPlaying(true)}
    >
      <div className="relative w-full h-full">
        {slides.map((slide, index) => (
          <div
            key={slide.id}
            className={`absolute inset-0 transition-opacity duration-700 ease-site-in-out ${
              current === index ? "opacity-100 z-10" : "opacity-0 z-0"
            }`}
          >
            <div className="absolute inset-0 bg-[#0f172a]">
                {slide.image && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={buildHeroSrc(slide.image, 1024)}
                    srcSet={buildHeroSrcSet(slide.image)}
                    sizes="100vw"
                    alt=""
                    decoding="async"
                    loading={index === 0 ? "eager" : "lazy"}
                    fetchPriority={index === 0 ? "high" : "auto"}
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-br from-black/30 to-black/50 z-10"></div>
            </div>

            <div className="relative h-full z-20 flex flex-col justify-center items-center text-center px-4 sm:px-6 md:px-8 lg:px-12">
              {/* Only the first slide is the page's h1; the rest are h2. */}
              <SlideHeading
                level={index === 0 ? 1 : 2}
                className={`text-4xl sm:text-4xl md:text-4xl lg:text-5xl xl:text-6xl font-bold text-white mb-3 sm:mb-4 md:mb-6 max-w-xs sm:max-w-md md:max-w-2xl lg:max-w-4xl leading-tight transition-[opacity,transform] duration-700 ease-site-out ${
                  current === index ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
                }`}
                style={{ transitionDelay: current === index ? "120ms" : "0ms" }}
              >
                {slide.title}
              </SlideHeading>

              {slide.description && (
                <p
                  className={`text-sm sm:text-base md:text-lg lg:text-xl text-stone-100 mb-4 sm:mb-6 md:mb-8 max-w-xs sm:max-w-md md:max-w-xl lg:max-w-2xl leading-relaxed transition-[opacity,transform] duration-700 ease-site-out ${
                    current === index ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
                  }`}
                  style={{ transitionDelay: current === index ? "200ms" : "0ms" }}
                >
                  {slide.description}
                </p>
              )}

              {slide.showButton && (
                <Link
                  href={`/${slide.buttonLink || "#quick_donate"}`}
                  className={`bg-[#FA5D17] border-2 border-[#FA5D17] text-white font-bold py-2 px-6 sm:py-3 sm:px-8 md:py-3 md:px-10 rounded-lg hover:bg-[#ee5712] transition-[opacity,transform,background-color] duration-site-slow ease-site-out hover:scale-[1.02] active:scale-[0.98] text-sm sm:text-base md:text-lg ${
                    current === index ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
                  }`}
                >
                  {slide.buttonText || t("quickDonate")}
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Navigation Arrows - Hidden on mobile. Each button keeps the chevron that
          matches its physical side, so in RTL the left one advances instead. */}
      <button
        onClick={isRTL ? nextSlide : prevSlide}
        className="hidden md:flex absolute left-4 lg:left-6 top-1/2 transform -translate-y-1/2 bg-white/20 hover:bg-white/40 text-white p-2 lg:p-3 rounded-full z-30 backdrop-blur-sm transition-[background-color,transform] duration-site-fast ease-site-out hover:scale-105 active:scale-95"
        aria-label={isRTL ? "Next slide" : "Previous slide"}
      >
        <ChevronLeft className="w-5 h-5 lg:w-6 lg:h-6" />
      </button>

      <button
        onClick={isRTL ? prevSlide : nextSlide}
        className="hidden md:flex absolute right-4 lg:right-6 top-1/2 transform -translate-y-1/2 bg-white/20 hover:bg-white/40 text-white p-2 lg:p-3 rounded-full z-30 backdrop-blur-sm transition-[background-color,transform] duration-site-fast ease-site-out hover:scale-105 active:scale-95"
        aria-label={isRTL ? "Previous slide" : "Next slide"}
      >
        <ChevronRight className="w-5 h-5 lg:w-6 lg:h-6" />
      </button>

      {/* Slide Indicators */}
      <div className="absolute bottom-4 sm:bottom-6 left-1/2 transform -translate-x-1/2 flex gap-2 z-30">
        {slides.map((_, index) => (
          <button
            key={index}
            onClick={() => setCurrent(index)}
            className={`relative overflow-hidden h-2 sm:h-2.5 md:h-3 rounded-full transition-[width,background-color] duration-site-slow ease-site-out ${
              current === index
                ? "bg-white/50 w-8 sm:w-10 md:w-12"
                : "bg-white/50 hover:bg-white/75 w-2 sm:w-2.5 md:w-3"
            }`}
            aria-label={`Go to slide ${index + 1}`}
            aria-current={current === index ? "true" : undefined}
          >
            {current === index && (
              <span
                aria-hidden="true"
                className={`absolute inset-0 rounded-full bg-white ltr:origin-left rtl:origin-right ${
                  autoplay && isPlaying && slides.length > 1 ? "animate-site-dwell" : ""
                }`}
              />
            )}
          </button>
        ))}
      </div>
    </div>
  );
};

export default HeroSlider;

function SlideHeading({ level, ...rest }: { level: 1 | 2 } & React.HTMLAttributes<HTMLHeadingElement>) {
  return level === 1 ? <h1 {...rest} /> : <h2 {...rest} />;
}
