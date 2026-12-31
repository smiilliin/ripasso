import type { Card } from "../types/card";
import type { CardData } from "../types/deck";
import type { ReviewDocument } from "../types/review";

/** Only existing review records that are due; never unlock or add new cards. */
export function dueReviewRecords(reviews: ReviewDocument[], now = Date.now()): ReviewDocument[] {
  const byId = new Map<string, ReviewDocument>();
  for (const record of reviews) {
    if (!record.cardId || !Number.isFinite(record.review.due) || record.review.due > now) continue;
    if (!byId.has(record.cardId)) byId.set(record.cardId, record);
  }
  return [...byId.values()].sort((a,b) => a.review.due - b.review.due || a.cardId.localeCompare(b.cardId));
}

/** Fetch in bounded groups, but do not impose a session-level card limit. */
export async function collectDueCards(
  reviews: ReviewDocument[],
  fetchCards: (ids: string[]) => Promise<CardData[]>,
  now = Date.now(),
): Promise<Card[]> {
  const records = dueReviewRecords(reviews, now);
  const cards = new Map<string, CardData>();
  for (let i = 0; i < records.length; i += 50) {
    const batch = records.slice(i, i + 50);
    for (const card of await fetchCards(batch.map(r => r.cardId))) cards.set(card.id, card);
  }
  return records.flatMap(record => {
    const card = cards.get(record.cardId);
    return card ? [{ ...card, review: record.review }] : [];
  });
}

/** Failed recalls return in the next round; successful recalls leave the queue. */
export function advanceReview(
  cards: Card[],
  index: number,
  retry: Card[],
  reviewed: Card,
  isCorrect: boolean,
): { cards: Card[]; index: number; retry: Card[]; complete: boolean } {
  const nextRetry = isCorrect ? retry : [...retry, reviewed];
  if (index + 1 < cards.length) return { cards, index: index + 1, retry: nextRetry, complete: false };
  if (nextRetry.length) return { cards: nextRetry, index: 0, retry: [], complete: false };
  return { cards: [], index: 0, retry: [], complete: true };
}
