/**
 * Admin user timeline: each source (part progress, payments, vocabulary, …)
 * is fetched newest-first with the same `before` cursor and limit, then
 * merged here. Pure so it can be tested without a DB.
 */

export type AdminTimelineKind =
  | "part_completed"
  | "part_attempted"
  | "payment"
  | "subscription"
  | "word_added"
  | "flashcard_created"
  | "level_change"
  | "bug_report";

export type AdminTimelineItem = {
  kind: AdminTimelineKind;
  /** ISO timestamp. */
  at: string;
  title: string;
  detail: string | null;
  /** Stable key for React lists and de-duplication. */
  key: string;
};

export const TIMELINE_PAGE_SIZE = 100;

export type AdminTimelinePage = {
  items: AdminTimelineItem[];
  /** Pass as `before=` to load the next page; null when there is no more. */
  nextBefore: string | null;
};

/**
 * Merge already-sorted (or unsorted) source lists newest-first, drop
 * duplicates and anything not strictly before the cursor, and cut to `limit`.
 *
 * `nextBefore` is the timestamp of the last returned item. Items that share
 * that exact millisecond and fall past the cut are skipped by the next page;
 * acceptable for an admin view (the sources store ms precision).
 */
export function mergeTimeline(
  sources: AdminTimelineItem[][],
  options: { before?: string | null; limit?: number } = {},
): AdminTimelinePage {
  const limit = Math.max(1, options.limit ?? TIMELINE_PAGE_SIZE);
  const beforeMs = options.before ? Date.parse(options.before) : NaN;

  const seen = new Set<string>();
  const all: AdminTimelineItem[] = [];
  for (const list of sources) {
    for (const item of list) {
      const ms = Date.parse(item.at);
      if (!Number.isFinite(ms)) continue;
      if (Number.isFinite(beforeMs) && ms >= beforeMs) continue;
      if (seen.has(item.key)) continue;
      seen.add(item.key);
      all.push(item);
    }
  }

  all.sort((a, b) => {
    const diff = Date.parse(b.at) - Date.parse(a.at);
    return diff !== 0 ? diff : a.key.localeCompare(b.key);
  });

  const items = all.slice(0, limit);
  const hasMore = all.length > limit;
  return {
    items,
    nextBefore: hasMore && items.length > 0 ? items[items.length - 1]!.at : null,
  };
}

/** Parse a `before=` query value; invalid input means "from the newest". */
export function parseTimelineCursor(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? new Date(ms) : null;
}
