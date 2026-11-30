"use client";

import { useEffect } from "react";
import { classifyLink, isStaffPath, normalizePage, SITE_VERSION, type SiteEventType } from "@/lib/site-events";

type LoggedEvent = { type: SiteEventType; page: string; t: number };

declare global {
  interface Window {
    __geEvents?: LoggedEvent[];
  }
}

function send(type: SiteEventType) {
  const page = normalizePage(window.location.pathname);
  const log = (window.__geEvents ??= []);
  log.push({ type, page, t: Date.now() });
  if (log.length > 50) log.shift();

  // Automated browsers (tests, crawlers) are logged above but never counted.
  if (navigator.webdriver || isStaffPath(page)) return;

  const body = JSON.stringify({ t: type, p: page, v: SITE_VERSION });
  try {
    if (navigator.sendBeacon?.("/api/events", new Blob([body], { type: "text/plain" }))) return;
  } catch {
    // Fall through to fetch.
  }
  fetch("/api/events", { method: "POST", body, keepalive: true }).catch(() => {});
}

/** Counts visits and quote actions anonymously. Renders nothing. */
export default function SiteEvents() {
  useEffect(() => {
    let firstVisit = true;
    try {
      firstVisit = !window.sessionStorage.getItem("ge_session");
      window.sessionStorage.setItem("ge_session", "1");
    } catch {
      // Storage blocked: count this page load as the visit.
    }
    if (firstVisit) send("session");

    let formStarted = false;
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const link = target?.closest("a[href]");
      const type = link ? classifyLink(link.getAttribute("href")) : null;
      if (type) send(type);
    };
    const onFormTouch = (event: Event) => {
      if (formStarted) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest("[data-ge-form]")) return;
      formStarted = true;
      send("form_start");
    };

    document.addEventListener("click", onClick, true);
    document.addEventListener("pointerdown", onFormTouch, true);
    document.addEventListener("focusin", onFormTouch, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("pointerdown", onFormTouch, true);
      document.removeEventListener("focusin", onFormTouch, true);
    };
  }, []);

  return null;
}
