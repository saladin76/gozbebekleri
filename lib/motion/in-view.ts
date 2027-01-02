/**
 * One IntersectionObserver shared by every element that waits to be seen. A page
 * of campaigns has dozens of progress bars; one observer each would be waste.
 */
const waiting = new WeakMap<Element, () => void>();
let observer: IntersectionObserver | null = null;

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Calls `onSeen` once, the first time the element comes into view. */
export function whenSeen(el: Element, onSeen: () => void): () => void {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer?.unobserve(entry.target);
        waiting.get(entry.target)?.();
        waiting.delete(entry.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px" },
  );
  waiting.set(el, onSeen);
  observer.observe(el);
  return () => {
    observer?.unobserve(el);
    waiting.delete(el);
  };
}

/**
 * Whether an element may still be hidden and then brought in. Only when it is
 * below the fold: the server already painted it, so hiding something the visitor
 * can see would be a flicker, and would count against the page's first paint.
 */
export function canAnimateIn(el: Element): boolean {
  return (
    "IntersectionObserver" in window && !prefersReducedMotion() && el.getBoundingClientRect().top > window.innerHeight
  );
}
