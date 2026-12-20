import type { ReactNode } from "react";
import { Link } from "@/i18n/routing";

/**
 * Section heading for the redesigned public pages.
 *
 * Deliberately has no eyebrow caption: the design removed every small
 * line-and-label caption above headings. A heading may carry an optional
 * count ("عرض 12 من 94 مشروعًا") and a "view all" link on the far side.
 */
export function SectionHeader({
  title,
  meta,
  action,
  as: Tag = "h2",
  className = "",
}: {
  title: ReactNode;
  /** Small muted text beside the title (counts, filters summary). */
  meta?: ReactNode;
  /** "عرض الكل" style link. */
  action?: { href: string; label: string };
  as?: "h1" | "h2" | "h3";
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 ${className}`}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <Tag className="m-0 text-[26px] font-semibold leading-[1.35] text-site-ink lg:text-site-h2">{title}</Tag>
        {meta ? <span className="text-[15px] text-site-muted">{meta}</span> : null}
      </div>
      {action ? (
        <Link href={action.href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-site-blue hover:text-site-blue-dark">
          {action.label}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:rotate-0 ltr:rotate-180">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </Link>
      ) : null}
    </div>
  );
}

/**
 * Hero / page heading. `highlight` colours one key word (the design uses it for
 * "زكاتك", "رمضان" and the home hero's "لا ينتظر") — keep it to one word.
 */
export function PageTitle({
  before,
  highlight,
  after,
  onDark = false,
  size = "h1",
  className = "",
}: {
  before?: ReactNode;
  highlight?: ReactNode;
  after?: ReactNode;
  onDark?: boolean;
  size?: "display" | "h1";
  className?: string;
}) {
  const sizeClass = size === "display" ? "text-[38px] leading-[1.25] lg:text-site-display" : "text-[32px] leading-[1.35] lg:text-site-h1";
  const ink = onDark ? "text-white" : "text-site-ink";
  const accent = onDark ? "text-site-orange-bright" : "text-site-action";
  return (
    <h1 className={`m-0 font-semibold ${sizeClass} ${ink} ${className}`}>
      {before}
      {before && highlight ? " " : null}
      {highlight ? <span className={accent}>{highlight}</span> : null}
      {after ? <> {after}</> : null}
    </h1>
  );
}
