const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

/** Arifa works from Dubai. Times show in the browser's own time zone. */
const LOCALE = "en-AE";

const countFormat = new Intl.NumberFormat(LOCALE);

/** Money arrives as a decimal string ("12500.00"); it is only turned into a number for display. */
export function formatMoney(amount: string | number, currency = "AED"): string {
  try {
    return new Intl.NumberFormat(LOCALE, { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(amount));
  } catch {
    // An unknown currency code must not break the page.
    return `${currency} ${countFormat.format(Number(amount))}`;
  }
}

export const formatCount = (count: string | number) => countFormat.format(Number(count));

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(LOCALE, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export const formatHour = (ms: number) => new Date(ms).toLocaleTimeString(LOCALE, { hour: "numeric" });


/** "in 2h", "3d ago", "now", relative to `now`. */
export function formatRelative(iso: string, now: number): string {
  const difference = new Date(iso).getTime() - now;
  const distance = Math.abs(difference);
  if (distance < MS_PER_MINUTE) return "now";
  // Rounded first, so 59.6 minutes reads "1h" (not "60m") and 23.6 hours reads "1d".
  const minutes = Math.round(distance / MS_PER_MINUTE);
  const hours = Math.round(distance / MS_PER_HOUR);
  const amount = minutes < 60 ? `${minutes}m` : hours < 24 ? `${hours}h` : `${Math.round(distance / MS_PER_DAY)}d`;
  return difference > 0 ? `in ${amount}` : `${amount} ago`;
}

/**
 * A person's name as people write it: every word starts with a capital ("riss kumar" → "Riss Kumar"). Real data has
 * names typed in lowercase (usability review, 18 Dec); the rest of each word is kept as typed ("McDonald" stays).
 */
export function personName(name: string): string {
  return name.replace(/(^|[\s-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
}

/** "pending_approval" → "Pending approval", for backend codes shown as text. */
export function humanize(code: string): string {
  const words = code.replace(/[_-]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const CHANNEL_LABEL: Record<string, string> = { whatsapp: "WhatsApp", email: "Email", phone: "Phone", web: "Website" };

/** A channel code as people write it ("whatsapp" → "WhatsApp"). */
export const channelLabel = (channel: string) => CHANNEL_LABEL[channel] ?? humanize(channel);

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

/** "en" → "English"; an unknown code is shown as it is. */
export function languageName(code: string): string {
  try {
    return languageNames.of(code) ?? code;
  } catch {
    return code;
  }
}

/** "IN" → "India"; an unknown code is shown as it is. */
export function countryName(code: string): string {
  try {
    return countryNames.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

/** "ALUMINIUM CONTAINER" (as the ERP file writes it) → "Aluminium container"; other text stays as written. */
export const tidyCategory = (category: string) => (category === category.toUpperCase() ? category.charAt(0) + category.slice(1).toLowerCase() : category);
