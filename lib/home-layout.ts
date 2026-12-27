/**
 * The homepage's arrangement, as the dashboard configures it: which sections show, and in what
 * order.
 *
 * Not content. Every project, category and article is still written on its own dashboard page;
 * this document only picks and orders. Stored as one JSON document on `GlobalSettings.homeLayout`;
 * null means "the defaults below", and the defaults reproduce the homepage exactly as it was
 * before the setting existed.
 *
 * Ported in spirit from minberiaksa's `lib/minbar/home-layout.ts`, with this site's own sections:
 * theirs lists events, reels, courses, travel, waqf and twenty-two others this homepage does not
 * have. Carrying their list across would have put switches in the dashboard for sections that do
 * not exist — a lie to whoever flipped one.
 *
 * Pure — no Prisma, no React — so the same parse runs on the server (page render, API) and in the
 * browser (the dashboard form). Two strictnesses, deliberately:
 *
 *   · `parseHomeLayout` is TOLERANT. An unknown section is dropped, a section added to the code
 *     after the row was saved is slotted in at its default place, a malformed entry falls back to
 *     its default. **A bad row must never blank the homepage.**
 *   · `validateHomeLayoutBody` is STRICT. The dashboard's PUT is refused with a message when it
 *     would save something the page cannot honour.
 */

/* ── Sections ─────────────────────────────────────────────────────────────── */

/**
 * The movable sections, in the order the homepage renders them today.
 *
 * `hero` is not here: it is the first thing every visitor sees, and `page.tsx` preloads its first
 * image from the server to keep the largest paint fast. Moving it below the fold would make that
 * preload a waste and the page slower, so it stays pinned and is shown as a locked row.
 */
export const HOME_SECTION_IDS = ["campaigns", "impact", "quickDonate", "stats", "categories", "posts"] as const;
export type HomeSectionId = (typeof HOME_SECTION_IDS)[number];

export const isHomeSectionId = (value: unknown): value is HomeSectionId =>
  typeof value === "string" && (HOME_SECTION_IDS as readonly string[]).includes(value);

/**
 * Sections that can be switched off but not moved. The ticker is `position: fixed` — it floats
 * over the page rather than sitting in the flow, so "where" is meaningless for it.
 */
export const HOME_TOGGLE_ONLY_IDS = ["ticker"] as const;
export type HomeToggleOnlyId = (typeof HOME_TOGGLE_ONLY_IDS)[number];

export const isHomeToggleOnlyId = (value: unknown): value is HomeToggleOnlyId =>
  typeof value === "string" && (HOME_TOGGLE_ONLY_IDS as readonly string[]).includes(value);

export type HomeSectionState = { id: HomeSectionId; enabled: boolean };

export type HomeLayout = {
  /** Every movable section exactly once, in render order. */
  sections: HomeSectionState[];
  /** The toggle-only sections, by id. */
  toggles: Record<HomeToggleOnlyId, boolean>;
};

export function defaultHomeLayout(): HomeLayout {
  return {
    sections: HOME_SECTION_IDS.map((id) => ({ id, enabled: true })),
    toggles: Object.fromEntries(HOME_TOGGLE_ONLY_IDS.map((id) => [id, true])) as Record<HomeToggleOnlyId, boolean>,
  };
}

/* ── Reading a stored row ─────────────────────────────────────────────────── */

/**
 * A stored document into a layout. Tolerant by design:
 *
 *   · an id the code no longer has is dropped;
 *   · an id the code has gained since the row was saved is appended at its default position, so
 *     shipping a new section does not require every site to re-save its layout;
 *   · a duplicate is kept once;
 *   · anything that is not an explicit `false` reads as enabled, so a half-written document
 *     cannot hide a section by accident. **Hiding is a decision, not a failure mode.**
 */
export function parseHomeLayout(raw: unknown): HomeLayout {
  const fallback = defaultHomeLayout();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fallback;
  const row = raw as { sections?: unknown; toggles?: unknown };

  const seen = new Set<HomeSectionId>();
  const sections: HomeSectionState[] = [];
  if (Array.isArray(row.sections)) {
    for (const entry of row.sections) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
      const id = (entry as { id?: unknown }).id;
      if (!isHomeSectionId(id) || seen.has(id)) continue;
      seen.add(id);
      sections.push({ id, enabled: (entry as { enabled?: unknown }).enabled !== false });
    }
  }
  // Anything the code has and the row does not: appended in its default order, enabled.
  for (const id of HOME_SECTION_IDS) {
    if (!seen.has(id)) sections.push({ id, enabled: true });
  }

  const toggles = { ...fallback.toggles };
  if (row.toggles && typeof row.toggles === "object" && !Array.isArray(row.toggles)) {
    for (const id of HOME_TOGGLE_ONLY_IDS) {
      toggles[id] = (row.toggles as Record<string, unknown>)[id] !== false;
    }
  }

  return { sections, toggles };
}

/** The order a renderer should walk, with the hidden ones already removed. */
export function visibleHomeSections(layout: HomeLayout): HomeSectionId[] {
  return layout.sections.filter((section) => section.enabled).map((section) => section.id);
}

export function isHomeSectionVisible(layout: HomeLayout, id: HomeSectionId): boolean {
  return layout.sections.some((section) => section.id === id && section.enabled);
}

/* ── Writing one ──────────────────────────────────────────────────────────── */

export type HomeLayoutValidation = { ok: true; value: HomeLayout } | { ok: false; error: string };

/**
 * Strict: what the dashboard's PUT is allowed to save.
 *
 * Refuses rather than repairs, because a silently repaired save is a dashboard that shows the
 * admin something other than what they pressed Save on.
 */
export function validateHomeLayoutBody(raw: unknown): HomeLayoutValidation {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "INVALID_BODY" };
  const row = raw as { sections?: unknown; toggles?: unknown };

  if (!Array.isArray(row.sections)) return { ok: false, error: "SECTIONS_REQUIRED" };
  if (row.sections.length !== HOME_SECTION_IDS.length) return { ok: false, error: "SECTION_COUNT_MISMATCH" };

  const seen = new Set<HomeSectionId>();
  const sections: HomeSectionState[] = [];
  for (const entry of row.sections) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return { ok: false, error: "INVALID_SECTION" };
    const id = (entry as { id?: unknown }).id;
    const enabled = (entry as { enabled?: unknown }).enabled;
    if (!isHomeSectionId(id)) return { ok: false, error: "UNKNOWN_SECTION" };
    if (seen.has(id)) return { ok: false, error: "DUPLICATE_SECTION" };
    if (typeof enabled !== "boolean") return { ok: false, error: "INVALID_ENABLED" };
    seen.add(id);
    sections.push({ id, enabled });
  }

  const toggles = {} as Record<HomeToggleOnlyId, boolean>;
  const rawToggles = row.toggles && typeof row.toggles === "object" && !Array.isArray(row.toggles)
    ? (row.toggles as Record<string, unknown>)
    : {};
  for (const id of HOME_TOGGLE_ONLY_IDS) {
    const value = rawToggles[id];
    if (value !== undefined && typeof value !== "boolean") return { ok: false, error: "INVALID_TOGGLE" };
    toggles[id] = value !== false;
  }

  // At least one section has to be visible. A homepage with nothing but the hero is almost
  // certainly a mis-click, and it is the association's front door.
  if (!sections.some((section) => section.enabled)) return { ok: false, error: "ALL_SECTIONS_HIDDEN" };

  return { ok: true, value: { sections, toggles } };
}

/** What each refusal means, for the dashboard. */
export const HOME_LAYOUT_ERRORS: Record<string, string> = {
  INVALID_BODY: "الطلب غير صالح.",
  SECTIONS_REQUIRED: "قائمة الأقسام مفقودة.",
  SECTION_COUNT_MISMATCH: "عدد الأقسام لا يطابق أقسام الصفحة.",
  INVALID_SECTION: "أحد الأقسام غير صالح.",
  UNKNOWN_SECTION: "قسم غير معروف.",
  DUPLICATE_SECTION: "قسم مكرَّر.",
  INVALID_ENABLED: "حالة الإظهار غير صالحة.",
  INVALID_TOGGLE: "حالة أحد المفاتيح غير صالحة.",
  ALL_SECTIONS_HIDDEN: "لا يمكن إخفاء كل الأقسام — الصفحة الرئيسية واجهة الجمعية.",
};
