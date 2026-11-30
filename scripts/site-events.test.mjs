import { test } from "node:test";
import assert from "node:assert/strict";
import {
  actionsPer100,
  addDayCounts,
  classifyLink,
  isBotAgent,
  isStaffPath,
  normalizePage,
  pairsToObject,
  tampaDay,
} from "../lib/site-events.ts";

test("classifyLink spots quote actions only", () => {
  assert.equal(classifyLink("tel:+18135800323"), "tel_click");
  assert.equal(classifyLink("sms:+18135800323"), "sms_click");
  assert.equal(classifyLink("mailto:carlos@goldenepoxy.com"), "email_click");
  assert.equal(classifyLink("/contact"), "cta_click");
  assert.equal(classifyLink("/contact?finish=metallic"), "cta_click");
  assert.equal(classifyLink("/#estimate"), "cta_click");
  assert.equal(classifyLink("https://goldenepoxy.com/contact"), "cta_click");
  assert.equal(classifyLink("/gallery"), null);
  assert.equal(classifyLink("/contactless"), null);
  assert.equal(classifyLink("https://evil.example/contact"), null);
  assert.equal(classifyLink(""), null);
  assert.equal(classifyLink(null), null);
});

test("normalizePage keeps a short safe path", () => {
  assert.equal(normalizePage("/Gallery/?x=1#top"), "/gallery");
  assert.equal(normalizePage("https://goldenepoxy.com/contact"), "/contact");
  assert.equal(normalizePage(""), "/");
  assert.equal(normalizePage(42), "/");
  assert.equal(normalizePage("/<script>"), "/script");
  assert.equal(normalizePage(`/${"a".repeat(200)}`).length, 64);
});

test("staff pages and bots are skipped", () => {
  assert.ok(isStaffPath("/tools/stats"));
  assert.ok(isStaffPath("/admin"));
  assert.ok(!isStaffPath("/toolshed"));
  assert.ok(isBotAgent("Googlebot/2.1"));
  assert.ok(isBotAgent("Mozilla/5.0 (X11) HeadlessChrome/131"));
  assert.ok(isBotAgent(null));
  assert.ok(!isBotAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1"));
});

test("day totals add up per version and ignore proof and junk", () => {
  const hash = pairsToObject([
    "v1|/|session", "10",
    "v1|/contact|session", "5",
    "v1|/contact|form_submit", "1",
    "v1|/|tel_click", "2",
    "proof|/|session", "99",
    "v9|/|session", "7",
    "v1|/|unknown", "3",
  ]);
  const totals = addDayCounts({}, hash);
  assert.deepEqual(Object.keys(totals), ["v1"]);
  assert.equal(totals.v1.session, 15);
  assert.equal(totals.v1.form_submit, 1);
  assert.equal(actionsPer100(totals.v1), 20);
});

test("actionsPer100 is null with no visits", () => {
  const empty = addDayCounts({}, {});
  assert.equal(empty.v1, undefined);
  assert.equal(actionsPer100({ session: 0, cta_click: 0, tel_click: 1, sms_click: 0, email_click: 0, form_start: 0, form_submit: 0 }), null);
});

test("tampaDay uses Tampa time", () => {
  assert.equal(tampaDay(new Date("2026-12-01T03:00:00Z")), "2026-11-30");
  assert.equal(tampaDay(new Date("2026-12-01T06:00:00Z")), "2026-12-01");
});
