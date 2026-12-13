import type { Metadata } from "next";
import Link from "next/link";
import { getCachedSiteSettings } from "@/lib/site-settings";

export const metadata: Metadata = {
  title: "Stay Policies | The HillSide Oasis",
  description:
    "Check-in and check-out times, cancellation terms and house rules for your stay at The HillSide Oasis in Pollachi.",
  alternates: {
    canonical: "/policies",
  },
};

export const dynamic = "force-dynamic";

const sections: { title: string; items: string[] }[] = [
  {
    title: "Check-in and check-out",
    items: [
      "Check-in is from 2:00 PM and check-out is by 11:00 AM.",
      "Early check-in and late check-out depend on availability. Ask us ahead and we'll do our best; a half-day charge may apply after 2:00 PM.",
      "Every adult guest needs a valid government photo ID at check-in. Guests from outside India need their passport and visa.",
    ],
  },
  {
    title: "Booking and payment",
    items: [
      "Booking online sends us a request. Your stay is confirmed once our team contacts you, usually within 24 hours.",
      "We may ask for an advance to hold your dates. The balance is due at check-in.",
      "Rates are per room per night and include breakfast unless the room description says otherwise.",
    ],
  },
  {
    title: "Cancellations and changes",
    items: [
      "Cancel 7 or more days before check-in for a full refund of any advance paid.",
      "Cancel 3 to 6 days before check-in for a 50% refund of any advance paid.",
      "Cancellations within 72 hours of check-in and no-shows are not refunded.",
      "Date changes are free when made 7 or more days ahead, subject to availability.",
      "If weather or local conditions make travel unsafe, we'll move your stay to new dates at no charge.",
    ],
  },
  {
    title: "Guests and children",
    items: [
      "Each room has a maximum number of guests, shown on its listing.",
      "Children under 5 stay free when sharing existing bedding. An extra bed can be arranged for a fee.",
      "Visitors who are not staying overnight are welcome in common areas until 8:00 PM.",
    ],
  },
  {
    title: "House rules",
    items: [
      "Quiet hours are from 10:00 PM to 7:00 AM, out of respect for other guests and the farm.",
      "Smoking is not allowed indoors. Please use the outdoor areas we point out.",
      "Pets are welcome only with our approval before arrival.",
      "Outside events, loud music and fireworks need our approval in advance.",
      "Guests are responsible for any damage to the property during their stay.",
    ],
  },
  {
    title: "Safety on the estate",
    items: [
      "Please stay on marked paths, especially after dark, and keep children supervised near water and farm areas.",
      "Treks and outings follow our team's guidance on weather and wildlife.",
    ],
  },
];

export default async function PoliciesPage() {
  const settings = await getCachedSiteSettings();

  return (
    <main id="main-content" role="main" className="luxury-bg px-5 pb-16 pt-24 text-foreground sm:px-6">
      <section className="section-shell">
        <p className="eyebrow text-[#6b5638]">Plan your stay</p>
        <h1 className="font-display mt-3 max-w-4xl text-4xl leading-tight text-[#241d16] sm:text-5xl">Stay Policies</h1>
        <p className="mt-4 max-w-2xl text-[1.02rem] leading-8 text-[#5f5245]">
          Everything you need to know before you arrive. If anything here doesn&apos;t fit your plans, talk to us and
          we&apos;ll try to help.
        </p>
      </section>

      <section className="section-shell mt-10 grid gap-6 lg:grid-cols-2">
        {sections.map((section) => (
          <article key={section.title} className="luxury-card rounded-3xl p-7">
            <h2 className="section-title text-[#241d16]">{section.title}</h2>
            <ul className="mt-4 grid list-disc gap-2 pl-5 text-sm leading-7 text-[#5f5245]">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </article>
        ))}
      </section>

      <section className="section-shell mt-10">
        <p className="text-sm leading-7 text-[#5f5245]">
          Questions about these policies? Call{" "}
          <a href={settings.contactPhoneHref} className="font-semibold underline">
            {settings.contactPhoneDisplay}
          </a>{" "}
          or email{" "}
          <a href={settings.contactEmailHref} className="font-semibold underline">
            {settings.contactEmailDisplay}
          </a>
          . Ready to book?{" "}
          <Link href="/booking" className="font-semibold underline">
            Check availability
          </Link>
          .
        </p>
      </section>
    </main>
  );
}
