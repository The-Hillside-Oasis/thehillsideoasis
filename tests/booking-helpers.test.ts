import { afterEach, describe, expect, it } from "vitest";
import { getClientIp, toRateLimitKey } from "@/lib/client-ip";
import { escapeHtml } from "@/lib/email";
import { parseRoomCapacity, validateBookingInput } from "@/lib/booking-validation";

function withForwardedFor(value: string): Request {
  return new Request("http://localhost/", { headers: { "x-forwarded-for": value } });
}

describe("getClientIp", () => {
  afterEach(() => {
    delete process.env.TRUSTED_PROXY_HOPS;
  });

  it("uses the last entry, which the client cannot forge", () => {
    expect(getClientIp(withForwardedFor("1.1.1.1, 2.2.2.2, 203.0.113.9"))).toBe("203.0.113.9");
  });

  it("skips extra trusted proxies when configured", () => {
    process.env.TRUSTED_PROXY_HOPS = "1";
    expect(getClientIp(withForwardedFor("1.1.1.1, 203.0.113.9, 35.191.0.1"))).toBe("203.0.113.9");
  });

  it("returns unknown without the header", () => {
    expect(getClientIp(new Request("http://localhost/"))).toBe("unknown");
  });

  it("makes keys safe for Firestore document ids", () => {
    expect(toRateLimitKey("login", "a/b/../c")).toBe("login_a_b_.._c");
  });
});

describe("escapeHtml", () => {
  it("escapes markup so guest text shows as typed", () => {
    expect(escapeHtml(`<a href="x">Hi</a> & 'more'`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Hi&lt;/a&gt; &amp; &#39;more&#39;",
    );
  });
});

describe("parseRoomCapacity", () => {
  it("reads numbers and labels like '2 Guests'", () => {
    expect(parseRoomCapacity(2)).toBe(2);
    expect(parseRoomCapacity("4 Guests")).toBe(4);
    expect(parseRoomCapacity("")).toBeNull();
  });
});

describe("validateBookingInput", () => {
  const now = new Date("2026-12-13T06:00:00Z");
  const base = {
    checkin: "2026-12-20",
    checkout: "2026-12-22",
    roomSlug: "sky-suite",
    name: "Asha",
    email: "Asha@Example.com",
    phone: "+91 98765 43210",
    guests: 2,
  };

  it("accepts a normal booking and tidies the email", () => {
    const result = validateBookingInput(base, now);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.email).toBe("asha@example.com");
  });

  it("allows today's date even when UTC is a day behind", () => {
    expect(validateBookingInput({ ...base, checkin: "2026-12-12", checkout: "2026-12-14" }, now).ok).toBe(true);
  });

  it("rejects bookings too far ahead", () => {
    expect(validateBookingInput({ ...base, checkin: "2029-01-01", checkout: "2029-01-03" }, now).ok).toBe(false);
  });

  it("rejects a guest count that is not a whole number", () => {
    expect(validateBookingInput({ ...base, guests: 1.5 }, now).ok).toBe(false);
    expect(validateBookingInput({ ...base, guests: 0 }, now).ok).toBe(false);
  });

  it("rejects a phone number with letters", () => {
    expect(validateBookingInput({ ...base, phone: "call me maybe" }, now).ok).toBe(false);
  });
});
