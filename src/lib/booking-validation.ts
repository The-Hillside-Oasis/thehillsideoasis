// Name of a hidden booking form field that people never see or fill in.
// Bots that fill every field give themselves away by setting it.
export const HONEYPOT_FIELD = "hp_extra_info";

export type BookingInput = {
  checkin: string;
  checkout: string;
  roomSlug: string;
  name: string;
  email: string;
  phone: string;
  guests: number;
  requests: string;
};

export const BOOKING_LIMITS = {
  maxNights: 30,
  maxMonthsAhead: 18,
  maxGuests: 20,
  nameMax: 100,
  emailMax: 254,
  phoneMax: 30,
  requestsMax: 1000,
  slugMax: 100,
} as const;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_PATTERN = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const PHONE_PATTERN = /^[0-9+()\-.\s]{6,30}$/;
// Control characters other than tab and newline.
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const MS_PER_DAY = 86_400_000;

function isRealDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function clean(value: unknown): string {
  return typeof value === "string" ? value.replace(CONTROL_CHARS, "").trim() : "";
}

function utcDateString(offsetDays: number, now: Date): string {
  return new Date(now.getTime() + offsetDays * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Number of nights between two YYYY-MM-DD dates. */
export function nightsBetween(checkin: string, checkout: string): number {
  return Math.round(
    (new Date(`${checkout}T00:00:00Z`).getTime() - new Date(`${checkin}T00:00:00Z`).getTime()) /
      MS_PER_DAY,
  );
}

/** Reads the guest limit from a room, which may store it as 2 or "2 Guests". */
export function parseRoomCapacity(capacity: unknown): number | null {
  const parsed = Number.parseInt(String(capacity ?? ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export type ValidationResult =
  | { ok: true; value: BookingInput }
  | { ok: false; error: string };

/**
 * Checks a raw booking request body. Room capacity is checked separately,
 * once the room has been loaded.
 */
export function validateBookingInput(body: unknown, now: Date = new Date()): ValidationResult {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Invalid request body." };
  }

  const raw = body as Record<string, unknown>;
  const value: BookingInput = {
    checkin: clean(raw.checkin),
    checkout: clean(raw.checkout),
    roomSlug: clean(raw.roomSlug),
    name: clean(raw.name),
    email: clean(raw.email).toLowerCase(),
    phone: clean(raw.phone),
    guests: typeof raw.guests === "number" ? raw.guests : Number(clean(String(raw.guests ?? ""))),
    requests: clean(raw.requests),
  };

  const missing = (["checkin", "checkout", "roomSlug", "name", "email", "phone"] as const).filter(
    (field) => value[field].length === 0,
  );
  if (raw.guests === undefined || raw.guests === null || raw.guests === "") {
    missing.push("guests" as never);
  }
  if (missing.length > 0) {
    return { ok: false, error: `Missing required booking fields: ${missing.join(", ")}` };
  }

  if (!isRealDate(value.checkin) || !isRealDate(value.checkout)) {
    return { ok: false, error: "Dates must be valid and in YYYY-MM-DD format." };
  }

  if (value.checkout <= value.checkin) {
    return { ok: false, error: "Check-out date must be after check-in date." };
  }

  // One day of slack so a guest in India booking "today" is never rejected
  // because the server's UTC date is still yesterday.
  if (value.checkin < utcDateString(-1, now)) {
    return { ok: false, error: "Check-in date cannot be in the past." };
  }

  const latest = new Date(now);
  latest.setUTCMonth(latest.getUTCMonth() + BOOKING_LIMITS.maxMonthsAhead);
  if (value.checkin > latest.toISOString().slice(0, 10)) {
    return {
      ok: false,
      error: `Bookings can be made up to ${BOOKING_LIMITS.maxMonthsAhead} months ahead.`,
    };
  }

  if (nightsBetween(value.checkin, value.checkout) > BOOKING_LIMITS.maxNights) {
    return {
      ok: false,
      error: `Stays are limited to ${BOOKING_LIMITS.maxNights} nights online. Please contact us for longer stays.`,
    };
  }

  if (!Number.isInteger(value.guests) || value.guests < 1 || value.guests > BOOKING_LIMITS.maxGuests) {
    return { ok: false, error: "Number of guests is not valid." };
  }

  if (value.roomSlug.length > BOOKING_LIMITS.slugMax) {
    return { ok: false, error: "Selected room could not be found." };
  }

  if (value.name.length > BOOKING_LIMITS.nameMax) {
    return { ok: false, error: `Name must be ${BOOKING_LIMITS.nameMax} characters or fewer.` };
  }

  if (value.email.length > BOOKING_LIMITS.emailMax || !EMAIL_PATTERN.test(value.email)) {
    return { ok: false, error: "Email address is not valid." };
  }

  if (!PHONE_PATTERN.test(value.phone) || (value.phone.match(/\d/g)?.length ?? 0) < 6) {
    return { ok: false, error: "Phone number is not valid." };
  }

  if (value.requests.length > BOOKING_LIMITS.requestsMax) {
    return {
      ok: false,
      error: `Special requests must be ${BOOKING_LIMITS.requestsMax} characters or fewer.`,
    };
  }

  return { ok: true, value };
}
