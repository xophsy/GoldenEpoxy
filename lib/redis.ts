import { dayKey, eventField, normalizePage, SITE_VERSION, tampaDay, type SiteEventType } from "@/lib/site-events";

type Credentials = { url: string; token: string };

export function redisCredentials(): Credentials | null {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

/** Runs several Redis commands in one Upstash REST call. */
export async function redisPipeline(credentials: Credentials, commands: string[][]) {
  const response = await fetch(`${credentials.url}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${credentials.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Event store returned ${response.status}`);
  const data = (await response.json()) as { result?: unknown; error?: string }[];
  return data.map((entry) => entry.result);
}

const keepSeconds = String(60 * 60 * 24 * 400);

/** Adds 1 to today's count. Returns false when no store is configured. Never throws. */
export async function recordSiteEvent(type: SiteEventType, page: string, version: string = SITE_VERSION) {
  const credentials = redisCredentials();
  if (!credentials) return false;
  const key = dayKey(tampaDay(new Date()));
  try {
    await redisPipeline(credentials, [
      ["HINCRBY", key, eventField(version, normalizePage(page), type), "1"],
      ["EXPIRE", key, keepSeconds],
    ]);
    return true;
  } catch (error) {
    console.error("Site event not recorded", error);
    return false;
  }
}
