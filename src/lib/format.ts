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
  const date = new Date(iso);
  // An item from another year says so ("3 Mar 2025, 14:05"); this year's stay short (team review, 18 Dec).
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  return date.toLocaleString(LOCALE, { day: "numeric", month: "short", year, hour: "numeric", minute: "2-digit" });
}

/** "2026-12-18" for the browser's own day, not UTC's, so a date field is right near midnight too. */
export function localIsoDate(ms: number = Date.now()): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** A spec or field value as readable text: lists joined, nested details as "Key: value", never "[object Object]". */
export function valueText(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (Array.isArray(value)) return value.map(valueText).join(", ");
  if (typeof value === "object") return Object.entries(value).map(([key, inner]) => `${humanize(key)}: ${valueText(inner)}`).join(" · ");
  return String(value);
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

/**
 * An ERP unit as people say it (team review, 18 Dec): "1*500 PCS" → "Pack of 500 pcs", "4*250 PCS" → "4 × 250 pcs",
 * "KG" → "kg". Anything else is shown as sent.
 */
export function unitLabel(unit: string): string {
  const pack = unit.trim().match(/^(\d+)\s*[*x×]\s*(\d+)\s*([a-z]+)$/i);
  if (pack) return pack[1] === "1" ? `Pack of ${countFormat.format(Number(pack[2]))} ${pack[3].toLowerCase()}` : `${pack[1]} × ${countFormat.format(Number(pack[2]))} ${pack[3].toLowerCase()}`;
  return /^[A-Z]{1,4}$/.test(unit.trim()) ? unit.trim().toLowerCase() : unit;
}

/** "Riyadh (GMT+3)" for "Asia/Riyadh", "UTC (GMT)" for UTC: a place and its offset, never the raw zone code. */
export function timeZoneName(zone: string): string {
  const place = zone.includes("/") ? zone.split("/").at(-1)!.replace(/_/g, " ") : zone;
  try {
    const offset = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(new Date()).find((part) => part.type === "timeZoneName")?.value;
    return offset ? `${place} (${offset})` : place;
  } catch {
    return place;
  }
}

const PAUSE_REASON: Record<string, string> = { exception: "Something unusual", takeover: "A person took over", manual: "A person took over", opt_out: "The buyer asked to stop", opted_out: "The buyer asked to stop" };
/** Why the AI is paused, in words (team review, 18 Dec). */
export const pauseReasonLabel = (reason: string) => PAUSE_REASON[reason] ?? humanize(reason);

const FIELD_LABEL: Record<string, string> = {
  product_id: "Product", product_text: "Product", product: "Product", quantity: "Quantity", qty: "Quantity", unit: "Unit", unit_price: "Unit price",
  delivery_city: "Delivery city", delivery_country: "Delivery country", delivery_place: "Delivery place", delivery_time_text: "Delivery time", needed_by: "Needed by",
  incoterm: "Incoterm", valid_until: "Valid until", currency: "Currency", full_name: "Name", phone_e164: "Phone", whatsapp_e164: "WhatsApp", email: "Email",
  telegram_chat_id: "Telegram", company_id: "Company", contact_id: "Buyer", owner_user_id: "Salesperson", stage: "Stage", lost_reason: "Lost reason",
  needed_by_date: "Needed-by date", min_qty: "From", max_qty: "To", list_price: "Maximum", min_price: "Minimum", moq: "MOQ", category_code: "Category", erp_category: "Category", sku: "SKU",
  spec: "Product details", preferred_channel: "Contact via", timezone: "Time zone", country: "Country", countries: "Countries", languages: "Languages", language: "Language",
};
/** A backend field name in words ("delivery_city" → "Delivery city", "product_id" → "Product"), never a code name (team review, 18 Dec). */
export const fieldLabel = (key: string) => FIELD_LABEL[key] ?? humanize(key.replace(/_(id|ids|e164|code)$/, ""));

/** A backend field the user has no use for: ids, links to other records and version counters. */
export const isInternalField = (key: string) => key === "id" || key === "version" || /_(id|ids|key|hash|json)$/.test(key);

const PHONE_STATUS: Record<string, string> = { invalid: "Wrong number", unreachable: "Can't be reached", no_whatsapp: "No WhatsApp on this number", landline: "Landline (no WhatsApp)", changed: "The number changed", disconnected: "Number not in use" };
/** The phone check in words (team review, 18 Dec); null when the number is fine or not checked yet. */
export const phoneStatusLabel = (status: string | null | undefined) => (!status || status === "valid" || status === "unknown" ? null : (PHONE_STATUS[status] ?? `${humanize(status)} number`));

const CONTACT_SOURCE: Record<string, string> = { website_chat: "Website chat", website: "Website", email: "Email", whatsapp: "WhatsApp", phone: "Phone call", call: "Phone call", telegram: "Telegram", manual: "Added by the team", staff: "Added by the team", import: "Imported", erp: "From the ERP" };
/** Where a contact came from, in words (team review, 18 Dec). */
export const contactSourceLabel = (source: string) => CONTACT_SOURCE[source] ?? humanize(source);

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

/**
 * A category as a title, every word capitalised (usability review, 18 Dec): "ALUMINIUM CONTAINER" (the ERP file) and
 * "plastic_container" (a category code) both read "Aluminium Container" / "Plastic Container".
 */
export function tidyCategory(category: string): string {
  const words = category.replace(/[_-]+/g, " ").trim();
  const text = words === words.toUpperCase() ? words.toLowerCase() : words;
  return text.replace(/(^|\s)(\S)/g, (_, space: string, letter: string) => space + letter.toUpperCase());
}

/** The first letter in capitals ("pricing needed" → "Pricing needed"), whatever the backend sends (team review, 19 Dec). */
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Team review (19 Dec): the backend sends what was typed ("fresh box meals"), so text from it is shown with every word
 * starting with a capital ("Fresh Box Meals"). Emails, links and words that start with a number ("450ml", "+91…") stay
 * as they are.
 */
export const titleCase = (text: string) =>
  text.replace(/\S+/g, (word) => (/[@/]|^[\d+]/.test(word) ? word : word.replace(/^([^\p{L}]*)(\p{L})/u, (_, before: string, letter: string) => before + letter.toUpperCase())));
