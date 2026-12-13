/**
 * Real guest reviews shown on the home page. Add only words that guests
 * actually wrote (for example, copied from Google or a guest's message,
 * with their permission). The section stays hidden while this list is empty.
 */
export type GuestReview = {
  quote: string;
  name: string;
  /** Where the review came from, e.g. "Google review, Nov 2026". */
  source: string;
};

export const GUEST_REVIEWS: GuestReview[] = [];

/** Set to the property's Google reviews link to show a "Read our reviews" button. */
export const REVIEWS_URL = "";
