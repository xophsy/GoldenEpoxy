// Anonymous conversion counts: no cookies, no names, no contact details, no IP addresses.
// Pure helpers only, so `node --test` can check them without Next.js.

export const EVENT_TYPES = [
  "session",
  "cta_click",
  "tel_click",
  "sms_click",
  "email_click",
  "form_start",
  "form_submit",
] as const;

export type SiteEventType = (typeof EVENT_TYPES)[number];

// Bump to "v2" when the remade homepage replaces the current one.
export const SITE_VERSION = "v1";
export const SITE_VERSIONS = ["v1", "v2", "proof"] as const;

const STAFF_PREFIXES = ["/admin", "/tools", "/Tools"];
const BOT_PATTERN = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit/i;

export function isEventType(value: unknown): value is SiteEventType {
  return typeof value === "string" && (EVENT_TYPES as readonly string[]).includes(value);
}

export function isSiteVersion(value: unknown): value is (typeof SITE_VERSIONS)[number] {
  return typeof value === "string" && (SITE_VERSIONS as readonly string[]).includes(value);
}

export function isStaffPath(path: string) {
  return STAFF_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

export function isBotAgent(userAgent: string | null | undefined) {
  return !userAgent || BOT_PATTERN.test(userAgent);
}

/** Keeps only the path, lowercased, safe characters, at most 64 long. */
export function normalizePage(input: unknown) {
  if (typeof input !== "string" || input.length === 0) return "/";
  let path = input;
  try {
    path = decodeURIComponent(new URL(input, "https://goldenepoxy.com").pathname);
  } catch {
    return "/";
  }
  path = path.toLowerCase().replace(/[^a-z0-9/_-]/g, "").replace(/\/{2,}/g, "/");
  if (path.length > 1) path = path.replace(/\/$/, "");
  return (path || "/").slice(0, 64);
}

/** Which conversion action a link stands for, or null for ordinary links. */
export function classifyLink(href: string | null | undefined): SiteEventType | null {
  if (!href) return null;
  const value = href.trim().toLowerCase();
  if (value.startsWith("tel:")) return "tel_click";
  if (value.startsWith("sms:")) return "sms_click";
  if (value.startsWith("mailto:")) return "email_click";
  let path = value;
  try {
    const url = new URL(value, "https://goldenepoxy.com");
    if (url.host !== "goldenepoxy.com" && url.host !== "www.goldenepoxy.com") return null;
    path = `${url.pathname}${url.hash}`;
  } catch {
    return null;
  }
  if (path === "/contact" || path.startsWith("/contact/") || path.startsWith("/contact#")) return "cta_click";
  if (path.includes("#contact") || path.includes("#estimate") || path.includes("#quote")) return "cta_click";
  return null;
}

/** Calendar day in Tampa time, e.g. "2026-11-30". */
export function tampaDay(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function dayKey(day: string) {
  return `ge:events:${day}`;
}

export function eventField(version: string, page: string, type: SiteEventType) {
  return `${version}|${page}|${type}`;
}

export type EventTotals = Record<SiteEventType, number>;

export function emptyTotals(): EventTotals {
  return Object.fromEntries(EVENT_TYPES.map((type) => [type, 0])) as EventTotals;
}

/** Adds one day's Redis hash (field → count) into per-version totals. */
export function addDayCounts(totals: Record<string, EventTotals>, hash: Record<string, string | number>) {
  for (const [field, raw] of Object.entries(hash)) {
    const [version, , type] = field.split("|");
    if (!isSiteVersion(version) || version === "proof" || !isEventType(type)) continue;
    const count = Number(raw);
    if (!Number.isFinite(count)) continue;
    totals[version] ??= emptyTotals();
    totals[version][type] += count;
  }
  return totals;
}

/** Leads per 100 sessions: form submits plus call and text taps. */
export function actionsPer100(totals: EventTotals) {
  if (totals.session === 0) return null;
  return Math.round(((totals.form_submit + totals.tel_click + totals.sms_click) / totals.session) * 1000) / 10;
}

/** Turns Upstash HGETALL's flat [field, value, field, value] array into an object. */
export function pairsToObject(pairs: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!Array.isArray(pairs)) return result;
  for (let i = 0; i + 1 < pairs.length; i += 2) result[String(pairs[i])] = String(pairs[i + 1]);
  return result;
}
