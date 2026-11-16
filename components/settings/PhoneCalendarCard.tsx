"use client";

import { useEffect, useState } from "react";
import { CalendarPlus, Copy, RefreshCw, Smartphone } from "lucide-react";
import { Button, Card, linkButtonClass } from "../ui";
import { useToast } from "../Toast";

interface Feed {
  enabled: boolean;
  url: string | null;
}

/**
 * Put the student's classes, planned study hours and deadlines into Google Calendar or their phone's calendar.
 * It is a private link the calendar app re-reads by itself; the student can replace it or switch it off any time.
 */
export function PhoneCalendarCard() {
  const toast = useToast();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/calendar/feed")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setFeed)
      .catch(() => setFeed({ enabled: false, url: null }));
  }, []);

  async function call(method: "POST" | "DELETE", done: string) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/calendar/feed", { method });
      if (!res.ok) throw new Error();
      setFeed(await res.json());
      toast.success(done);
    } catch {
      toast.error("Couldn't change calendar sync", "Nothing was changed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!feed?.url) return;
    try {
      await navigator.clipboard.writeText(feed.url);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy", "Press and hold the link to copy it.");
    }
  }

  const webcal = feed?.url?.replace(/^https?:/, "webcal:") ?? "";
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;

  return (
    <Card padding="lg" id="phone-calendar" className="scroll-mt-20 border-[color-mix(in_srgb,var(--accent)_25%,var(--border))]">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent"><Smartphone size={18} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 className="section-title text-h3">Your schedule on your phone</h2>
          <p className="mt-0.5 text-small text-fg-2">
            Add your classes, planned study hours and Nexus deadlines to Google Calendar or your phone&apos;s calendar, with reminders. Optional, and only you get the link.
          </p>

          {feed === null ? (
            <p className="mt-4 text-small text-fg-3">Checking…</p>
          ) : !feed.enabled ? (
            <Button className="mt-4" onClick={() => call("POST", "Calendar link ready")} disabled={busy}>
              <CalendarPlus size={16} aria-hidden /> Connect my calendar
            </Button>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap gap-2">
                <a href={google} target="_blank" rel="noopener noreferrer" className={linkButtonClass("primary")}><CalendarPlus size={16} aria-hidden /> Add to Google Calendar</a>
                <a href={webcal} className={linkButtonClass("secondary")}><CalendarPlus size={16} aria-hidden /> iPhone / Apple Calendar</a>
              </div>

              <div>
                <p className="text-caption font-medium text-fg-2">Your private link (for other calendar apps)</p>
                <div className="mt-1 flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-lg bg-sunken px-3 py-2 text-caption">{feed.url}</code>
                  <Button variant="secondary" onClick={copy} aria-label="Copy calendar link"><Copy size={15} aria-hidden /></Button>
                </div>
              </div>

              <details className="rounded-xl bg-sunken/60 px-4 py-3 text-small text-fg-2">
                <summary className="cursor-pointer font-semibold text-fg">How to get it on an Android phone</summary>
                <ol className="mt-2 list-decimal space-y-1 pl-5">
                  <li>Tap <b>Add to Google Calendar</b> above and confirm with the Google account you use on your phone.</li>
                  <li>Open the Google Calendar app, go to Settings, tap <b>StudyNest</b> and make sure <b>Sync</b> is on.</li>
                  <li>Your schedule appears on your phone. Google refreshes it by itself, usually every few hours.</li>
                </ol>
                <p className="mt-2">On an iPhone, tap <b>iPhone / Apple Calendar</b> and then <b>Subscribe</b>.</p>
              </details>

              <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                <Button variant="ghost" onClick={() => call("POST", "New link made. The old one no longer works.")} disabled={busy}>
                  <RefreshCw size={15} aria-hidden /> Make a new link
                </Button>
                <Button variant="ghost" onClick={() => call("DELETE", "Calendar sync turned off")} disabled={busy}>
                  Turn off
                </Button>
              </div>
              <p className="text-caption text-fg-3">Shared the link by mistake? Make a new link: the old one stops working straight away.</p>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
