import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Reveal } from "@/components/motion/Reveal";

/**
 * The section header used across the homepage.
 *
 * Follows the approved mock-up: a short blue eyebrow introduced by a rule,
 * a heavy navy heading under it, and the "view all" link pulled to the far
 * side of the same row so the eye crosses the whole section width.
 *
 * The eyebrow was orange before. Orange is the donate colour here; spending
 * it on a label that is not a control weakened the one thing it should mark.
 */
export default function SectionHeading({
  eyebrow,
  title,
  intro,
  href,
  linkLabel,
}: {
  eyebrow: string;
  title: string;
  intro?: string | null;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <Reveal className="flex items-end justify-between gap-4 mb-7 sm:mb-9">
      <div className="min-w-0">
        <span className="flex items-center gap-2.5 text-[13px] font-semibold text-brand-600">
          <span aria-hidden="true" className="h-px w-7 bg-brand-600/60" />
          {eyebrow}
        </span>
        <h2 className="mt-2 text-[26px] sm:text-[34px] font-extrabold leading-[1.25] tracking-tight text-brand-900 text-balance">
          {title}
        </h2>
        {intro && <p className="mt-1.5 hidden text-sm text-slate-500 sm:block">{intro}</p>}
      </div>

      {href && linkLabel && (
        <Link
          href={href}
          className="group/link flex flex-none items-center gap-1.5 mb-1.5 text-sm font-semibold text-brand-600 hover:text-brand-800 transition-colors"
        >
          {linkLabel}
          <ArrowLeft className="w-4 h-4 rtl:rotate-0 ltr:rotate-180 transition-transform duration-site-fast ease-site-out rtl:group-hover/link:-translate-x-1 ltr:group-hover/link:translate-x-1" />
        </Link>
      )}
    </Reveal>
  );
}
