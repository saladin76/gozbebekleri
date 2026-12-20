/**
 * Class recipes for the redesigned public site. Kept as plain strings so both
 * server and client components can use them without a runtime dependency.
 * Values map to the `site-*` Tailwind tokens (lib/design/site-tokens.ts).
 */

export type SiteButtonVariant = "action" | "primary" | "outline" | "outline-light" | "ghost";
export type SiteButtonSize = "sm" | "md" | "lg";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-site-btn font-semibold transition-colors " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-site-blue focus-visible:ring-offset-2 " +
  "disabled:pointer-events-none disabled:opacity-50";

const VARIANT: Record<SiteButtonVariant, string> = {
  /** Donate / checkout — the only orange on the page. */
  action: "bg-site-action text-white hover:bg-site-action-hover",
  /** Secondary donate on cards ("تبرع الآن" next to "أضف إلى السلة"). */
  primary: "bg-site-blue text-white hover:bg-site-blue-dark",
  outline: "border-[1.5px] border-site-line-strong bg-white text-site-blue hover:border-site-blue",
  /** Outline on photo / navy grounds. */
  "outline-light": "border-[1.5px] border-white/55 text-white hover:bg-white/10",
  ghost: "text-site-blue hover:bg-site-tint",
};

const SIZE: Record<SiteButtonSize, string> = {
  sm: "h-10 px-4 text-sm",
  md: "h-12 px-6 text-base",
  lg: "h-14 px-8 text-lg",
};

export function siteButton(variant: SiteButtonVariant = "action", size: SiteButtonSize = "md", extra = ""): string {
  return [BASE, VARIANT[variant], SIZE[size], extra].filter(Boolean).join(" ");
}

/** Page container used by every redesigned section. */
export const siteContainer = "mx-auto w-full max-w-site px-4 sm:px-6 lg:px-10";

/** Vertical rhythm between sections. */
export const siteSection = "py-site-section-sm lg:py-site-section";

/** Card shell: white, hairline outline, 14px corners. */
export const siteCard = "overflow-hidden rounded-site-card bg-white shadow-site-card";

/** Badge sitting on a photo ("غزة", "مشروع عاجل"). */
export const siteBadge = "inline-flex items-center rounded-site-badge bg-white px-3 py-1 text-xs font-semibold text-site-blue";
export const siteBadgeUrgent = "inline-flex items-center rounded-site-badge bg-site-action px-3 py-1 text-xs font-semibold text-white";
