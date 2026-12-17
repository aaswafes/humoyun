import type { Book } from "@/lib/types";

export type Facet = "genre" | "topic" | "series" | "author";

/**
 * Every value already used for a facet, so the inputs suggest what the library
 * calls things instead of letting "Sirah", "sirah" and "Seerah" become three
 * shelves.
 */
export function facetValues(books: Book[], facet: Facet): string[] {
  const seen = new Map<string, string>();
  for (const book of books) {
    const raw = book[facet];
    if (!raw) continue;
    const value = raw.trim();
    if (!value) continue;
    // First spelling wins, so suggestions stay stable as the library grows.
    const key = value.toLowerCase();
    if (!seen.has(key)) seen.set(key, value);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}
