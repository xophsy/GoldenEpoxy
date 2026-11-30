import { NextResponse } from "next/server";
import { recordSiteEvent } from "@/lib/redis";
import { isBotAgent, isEventType, isSiteVersion, isStaffPath, normalizePage } from "@/lib/site-events";

export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403, headers: noStore });
  }

  const text = await request.text();
  if (text.length > 1_000) return NextResponse.json({ error: "Too large" }, { status: 413, headers: noStore });

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400, headers: noStore });
  }

  const type = body.t;
  const version = body.v;
  // Form submits are counted by /api/leads after the email is sent, so a page can't fake one.
  if (!isEventType(type) || type === "form_submit" || !isSiteVersion(version)) {
    return NextResponse.json({ error: "Invalid event" }, { status: 400, headers: noStore });
  }

  const page = normalizePage(body.p);
  if (isStaffPath(page) || (version !== "proof" && isBotAgent(request.headers.get("user-agent")))) {
    return NextResponse.json({ stored: false, skipped: true }, { headers: noStore });
  }

  const stored = await recordSiteEvent(type, page, version);
  return NextResponse.json({ stored }, { headers: noStore });
}
