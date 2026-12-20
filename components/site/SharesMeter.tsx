import type { ShareProgress } from "@/lib/campaign/share-progress";

/**
 * Share blocks: one block per share of a fixed unit (a tent = 10 × $100).
 * Taken shares are orange, open ones are faint. Use `computeShareProgress`
 * to get `progress`; render nothing when it returns null.
 *
 * `tone="dark"` for blocks drawn over a photo gradient (project cards),
 * `tone="light"` inside white widgets.
 */
export function SharesMeter({
  progress,
  tone = "light",
  caption,
  className = "",
}: {
  progress: ShareProgress;
  tone?: "light" | "dark";
  /** Text under the blocks, already localised, e.g. "تم حجز 6 من 10 أسهم". */
  caption?: string;
  className?: string;
}) {
  const off = tone === "dark" ? "bg-white/30" : "bg-[#E3E9F1]";
  const captionColor = tone === "dark" ? "text-[#DCE6F2]" : "text-site-muted";
  return (
    <div className={className}>
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={progress.booked}
        aria-label={caption}
        className="flex gap-1"
      >
        {Array.from({ length: progress.total }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-[3px] ${i < progress.booked ? "bg-site-progress" : off}`} />
        ))}
      </div>
      {caption ? <p className={`mt-1.5 text-xs ${captionColor}`}>{caption}</p> : null}
    </div>
  );
}
