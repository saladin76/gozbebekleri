"use client";

import { useCallback, useState, type ReactNode } from "react";

/** Cloudinary fill crop at the requested size; other hosts pass through. */
function fill(src: string, w: number, h: number): string {
  if (!src.includes("res.cloudinary.com")) return src;
  return src.replace(/\/upload\//, `/upload/f_auto,q_auto:eco,w_${w},h_${h},c_fill,g_auto/`);
}

const VISIBLE_THUMBS = 5;

/**
 * Project page gallery: the main photo with arrows and a "1 / 8" counter, and a
 * strip of thumbnails under it. Fed by `Campaign.images` (already an array), so
 * a project with several field photos shows them all instead of only the first.
 *
 * `overlay` is drawn on the main photo (badge + title), as on the live page.
 */
export function ProjectGallery({
  images,
  alt,
  overlay,
  labels,
}: {
  images: string[];
  alt: string;
  overlay?: ReactNode;
  /** Localised aria labels. */
  labels: { previous: string; next: string; showPhoto: (n: number) => string };
}) {
  const photos = images.filter(Boolean);
  const [index, setIndex] = useState(0);
  const count = photos.length;
  const go = useCallback((delta: number) => setIndex((i) => (count ? (i + delta + count) % count : 0)), [count]);

  if (!count) return null;
  const extra = count - VISIBLE_THUMBS;

  return (
    <div className="flex flex-col gap-3">
      <div
        className="relative aspect-video overflow-hidden rounded-site-panel bg-site-panel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-site-blue"
        role="region"
        aria-roledescription="carousel"
        aria-label={alt}
        tabIndex={count > 1 ? 0 : undefined}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") go(1);
          if (e.key === "ArrowRight") go(-1);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={fill(photos[index], 1280, 720)} alt={alt} className="absolute inset-0 h-full w-full object-cover" fetchPriority={index === 0 ? "high" : "auto"} />
        {overlay ? (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[rgba(7,30,70,.88)] to-transparent px-6 pb-6 pt-24 lg:px-8">{overlay}</div>
        ) : null}
        {count > 1 ? (
          <div className="absolute top-5 flex items-center gap-2 ltr:right-5 rtl:left-5">
            <button type="button" onClick={() => go(-1)} aria-label={labels.previous} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-site-ink hover:bg-white">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:rotate-180"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <button type="button" onClick={() => go(1)} aria-label={labels.next} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-site-ink hover:bg-white">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:rotate-180"><path d="M9 6l6 6-6 6" /></svg>
            </button>
            <span className="rounded-site-badge bg-[rgba(7,30,70,.6)] px-3 py-1.5 text-[13px] text-white" aria-live="polite">
              {index + 1} / {count}
            </span>
          </div>
        ) : null}
      </div>

      {count > 1 ? (
        <div className="grid grid-cols-5 gap-3">
          {photos.slice(0, VISIBLE_THUMBS).map((src, i) => {
            const isLastWithMore = i === VISIBLE_THUMBS - 1 && extra > 0;
            const on = i === index;
            return (
              <button
                key={`${src}-${i}`}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={labels.showPhoto(i + 1)}
                aria-current={on}
                className={`relative aspect-[4/3] overflow-hidden rounded-site-btn transition ${on ? "outline outline-[2.5px] outline-offset-2 outline-site-blue" : "opacity-85 hover:opacity-100"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fill(src, 320, 240)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                {isLastWithMore ? (
                  <span className="absolute inset-0 flex items-center justify-center bg-[rgba(7,30,70,.6)] text-lg font-semibold text-white">+{extra}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
