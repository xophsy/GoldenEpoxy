import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hasAdminSession } from "@/lib/admin-auth";
import { redisCredentials, redisPipeline } from "@/lib/redis";
import { actionsPer100, addDayCounts, dayKey, emptyTotals, pairsToObject, tampaDay, type EventTotals } from "@/lib/site-events";

export const metadata: Metadata = {
  title: "Site Stats",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const days = 28;
const columns: { key: keyof EventTotals; label: string }[] = [
  { key: "session", label: "Visits" },
  { key: "cta_click", label: "Estimate taps" },
  { key: "form_start", label: "Form starts" },
  { key: "form_submit", label: "Form sent" },
  { key: "tel_click", label: "Call taps" },
  { key: "sms_click", label: "Text taps" },
];

function lastDays(count: number) {
  const list: string[] = [];
  for (let i = 0; i < count; i += 1) list.push(tampaDay(new Date(Date.now() - i * 86_400_000)));
  return [...new Set(list)];
}

export default async function StatsPage() {
  if (!(await hasAdminSession())) redirect("/admin");

  const credentials = redisCredentials();
  const dayList = lastDays(days);
  let rows: { day: string; totals: Record<string, EventTotals> }[] = [];
  let error = "";

  if (!credentials) {
    error = "The event store isn't set up yet, so nothing is being counted.";
  } else {
    try {
      const results = await redisPipeline(credentials, dayList.map((day) => ["HGETALL", dayKey(day)]));
      rows = dayList.map((day, i) => ({ day, totals: addDayCounts({}, pairsToObject(results[i])) }));
    } catch {
      error = "Couldn't reach the event store. Try again in a minute.";
    }
  }

  const byVersion: Record<string, EventTotals> = {};
  for (const row of rows) {
    for (const [version, totals] of Object.entries(row.totals)) {
      byVersion[version] ??= emptyTotals();
      for (const { key } of columns) byVersion[version][key] += totals[key];
    }
  }
  const counted = rows.filter((row) => Object.keys(row.totals).length > 0);

  return (
    <main className="min-h-screen px-5 py-10 sm:py-16">
      <div className="mx-auto max-w-5xl">
        <Link href="/tools" className="text-xs font-semibold uppercase tracking-[0.24em] text-gold-300">← Tools</Link>
        <h1 className="mt-8 text-4xl font-semibold tracking-tight text-white sm:text-5xl">Site stats</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-white/65">
          Anonymous counts from the last {days} days (Tampa time). Leads per 100 visits = forms sent + call taps + text taps, divided by visits.
        </p>

        {error ? <p className="mt-8 rounded-2xl border border-gold-300/30 bg-gold-400/10 p-5 text-white">{error}</p> : null}

        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          {Object.entries(byVersion).map(([version, totals]) => (
            <div key={version} className="rounded-[2rem] border border-white/10 bg-white/[0.05] p-7">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-gold-300">Site {version}</p>
              <p className="mt-4 text-5xl font-semibold text-white">{actionsPer100(totals) ?? "–"}</p>
              <p className="mt-1 text-sm text-white/60">leads per 100 visits</p>
              <dl className="mt-6 grid grid-cols-2 gap-3 text-sm">
                {columns.map(({ key, label }) => (
                  <div key={key} className="flex justify-between gap-3 border-t border-white/10 pt-2">
                    <dt className="text-white/60">{label}</dt>
                    <dd className="font-semibold text-white">{totals[key]}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>

        {counted.length > 0 ? (
          <div className="mt-10 overflow-x-auto rounded-2xl border border-white/10" tabIndex={0} role="region" aria-label="Counts by day">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="text-white/60">
                <tr>
                  <th className="px-4 py-3 font-semibold">Day</th>
                  <th className="px-4 py-3 font-semibold">Site</th>
                  {columns.map(({ key, label }) => <th key={key} className="px-4 py-3 font-semibold">{label}</th>)}
                </tr>
              </thead>
              <tbody>
                {counted.flatMap((row) =>
                  Object.entries(row.totals).map(([version, totals]) => (
                    <tr key={`${row.day}-${version}`} className="border-t border-white/10 text-white">
                      <td className="px-4 py-3">{row.day}</td>
                      <td className="px-4 py-3">{version}</td>
                      {columns.map(({ key }) => <td key={key} className="px-4 py-3">{totals[key]}</td>)}
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        ) : !error ? (
          <p className="mt-10 text-white/60">No visits counted yet.</p>
        ) : null}
      </div>
    </main>
  );
}
