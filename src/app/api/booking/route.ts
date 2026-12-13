import { sendBookingEmails } from "@/lib/email";
import { COLLECTIONS, getDb, nextSequenceId } from "@/lib/firestore";
import {
  HONEYPOT_FIELD,
  nightsBetween,
  parseRoomCapacity,
  validateBookingInput,
} from "@/lib/booking-validation";
import { getClientIp, toRateLimitKey } from "@/lib/client-ip";
import { consumeRateLimit } from "@/lib/rate-limit";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const ACTIVE_STATUSES = ["new", "confirmed", "blocked"];

const BOOKING_RATE_LIMIT = {
  windowMs: 60 * 60 * 1000,
  maxAttempts: Number.parseInt(process.env.BOOKING_RATE_LIMIT_PER_HOUR ?? "5", 10) || 5,
};

// Longest the guest waits on email delivery before we answer anyway.
const EMAIL_TIMEOUT_MS = 10_000;

class BookingConflictError extends Error {}
class RoomNotFoundError extends Error {}
class CapacityError extends Error {
  constructor(readonly capacity: number) {
    super("capacity");
  }
}

export async function POST(request: Request) {
  const traceId = crypto.randomUUID();

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, traceId, error: "Invalid request body." },
      { status: 400 },
    );
  }

  const honeypot =
    body && typeof body === "object" ? (body as Record<string, unknown>)[HONEYPOT_FIELD] : undefined;
  if (typeof honeypot === "string" && honeypot.trim().length > 0) {
    return NextResponse.json(
      { ok: false, traceId, error: "Booking could not be submitted." },
      { status: 400 },
    );
  }

  const validation = validateBookingInput(body);
  if (!validation.ok) {
    return NextResponse.json({ ok: false, traceId, error: validation.error }, { status: 400 });
  }
  const payload = validation.value;

  const rateLimit = await consumeRateLimit(
    toRateLimitKey("booking", getClientIp(request)),
    BOOKING_RATE_LIMIT,
  );
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        traceId,
        error: "Too many booking requests. Please try again later or contact us directly.",
      },
      {
        status: 429,
        headers: rateLimit.retryAfterSeconds
          ? { "Retry-After": String(rateLimit.retryAfterSeconds) }
          : undefined,
      },
    );
  }

  const db = getDb();
  const newId = await nextSequenceId("bookings");
  const createdAt = new Date().toISOString();

  let roomName = payload.roomSlug;
  let totalAmount = 0;

  try {
    await db.runTransaction(async (tx) => {
      const roomQuery = db.collection(COLLECTIONS.rooms).where("slug", "==", payload.roomSlug).limit(1);
      const roomSnapshot = await tx.get(roomQuery);

      if (roomSnapshot.empty) {
        throw new RoomNotFoundError();
      }

      const room = roomSnapshot.docs[0]!.data() as {
        name: string;
        price_per_night: number;
        capacity?: unknown;
      };
      roomName = room.name;

      const capacity = parseRoomCapacity(room.capacity);
      if (capacity !== null && payload.guests > capacity) {
        throw new CapacityError(capacity);
      }

      const nights = nightsBetween(payload.checkin, payload.checkout);
      totalAmount = room.price_per_night * nights;

      const overlapQuery = db
        .collection(COLLECTIONS.bookings)
        .where("room_slug", "==", payload.roomSlug)
        .where("status", "in", ACTIVE_STATUSES);
      const overlapSnapshot = await tx.get(overlapQuery);

      const hasOverlap = overlapSnapshot.docs.some((doc) => {
        const booking = doc.data() as { checkin: string; checkout: string };
        return booking.checkin < payload.checkout && booking.checkout > payload.checkin;
      });

      if (hasOverlap) {
        throw new BookingConflictError();
      }

      const bookingRef = db.collection(COLLECTIONS.bookings).doc(String(newId));
      tx.set(bookingRef, {
        id: newId,
        trace_id: traceId,
        checkin: payload.checkin,
        checkout: payload.checkout,
        room_slug: payload.roomSlug,
        room_price: room.price_per_night,
        total_amount: totalAmount,
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        guests: payload.guests,
        requests: payload.requests,
        status: "new",
        created_at: createdAt,
      });
    });
  } catch (error) {
    if (error instanceof RoomNotFoundError) {
      return NextResponse.json(
        { ok: false, traceId, error: "Selected room could not be found." },
        { status: 400 },
      );
    }

    if (error instanceof CapacityError) {
      return NextResponse.json(
        {
          ok: false,
          traceId,
          error: `This room fits up to ${error.capacity} guests.`,
        },
        { status: 400 },
      );
    }

    if (error instanceof BookingConflictError) {
      return NextResponse.json(
        { ok: false, traceId, error: "Selected dates are not available for this room." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        ok: false,
        traceId,
        error: "Booking could not be persisted. Please contact support.",
      },
      { status: 502 },
    );
  }

  // Send the emails before answering. Cloud Run slows a server down once
  // its response is sent, so mail started after the response can be lost.
  // The booking is already saved, so a mail failure is logged, not returned.
  await sendWithTimeout(
    sendBookingEmails({
      traceId,
      guestName: payload.name,
      guestEmail: payload.email,
      guestPhone: payload.phone,
      checkin: payload.checkin,
      checkout: payload.checkout,
      roomName,
      guests: payload.guests,
      totalAmount,
      requests: payload.requests || undefined,
    }),
    EMAIL_TIMEOUT_MS,
    traceId,
  );

  return NextResponse.json({ ok: true, traceId }, { status: 200 });
}

async function sendWithTimeout(send: Promise<void>, timeoutMs: number, traceId: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), timeoutMs);
  });

  try {
    const result = await Promise.race([send.then(() => "sent" as const), timeout]);
    if (result === "timeout") {
      console.error(`[booking ${traceId}] booking emails still sending after ${timeoutMs}ms`);
    }
  } catch (error) {
    console.error(`[booking ${traceId}] booking emails failed`, error);
  } finally {
    clearTimeout(timer);
  }
}
