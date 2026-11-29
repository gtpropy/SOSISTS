"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, Sparkles, ArrowRight, ArrowUpRight, CalendarDays, MapPin } from "lucide-react";
import { useSound } from "@/components/SoundProvider";
import { useJourneyMode } from "@/components/JourneyModeProvider";

// Bump this key whenever the promoted event/content changes, so returning
// visitors who dismissed a previous announcement still see the new one.
const SEEN_KEY = "catalyst-announcement-seen";

// CATALYST lives at /catalyst (Cloudflare Pages Functions, outside the
// Next.js app), not in site.json — so its announcement copy is kept here
// rather than forced into the unrelated `roboWorkshop` data shape.
const event = {
  status: "Interschool Hackathon",
  title: "ISTS CATALYST",
  hook: "Teams of up to 4 build for a 14-hour sprint, then show it off at a public showcase with judges and NPR 40,000 in prizes.",
  dates: "Dec 12–13, 2026",
  venue: "SOS HGS School Gandaki, Pokhara",
  registerUrl: "/catalyst/signup",
  detailsUrl: "/catalyst",
};

/** Announces whatever the current event is (currently ISTS CATALYST). Swap
 * the `event` object above when a new event takes over. */
export function EventAnnouncementModal() {
  const [open, setOpen] = useState(false);
  const { play } = useSound();
  const { active: journeyActive } = useJourneyMode();

  const [trackedJourneyActive, setTrackedJourneyActive] = useState(journeyActive);
  if (journeyActive !== trackedJourneyActive) {
    setTrackedJourneyActive(journeyActive);
    if (journeyActive) setOpen(false);
  }

  const journeyActiveRef = useRef(journeyActive);
  useEffect(() => {
    journeyActiveRef.current = journeyActive;
  }, [journeyActive]);

  useEffect(() => {
    if (sessionStorage.getItem(SEEN_KEY)) return;
    const timeout = setTimeout(() => {
      if (journeyActiveRef.current) return;
      sessionStorage.setItem(SEEN_KEY, "true");
      setOpen(true);
      play("open");
    }, 1100);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-foreground/40 p-5 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`${event.title} announcement`}
          onClick={() => setOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 340, damping: 30 }}
            className="card-surface glow-primary relative w-full max-w-md overflow-hidden p-7 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="animate-blob absolute -right-14 -top-14 h-48 w-48 rounded-full bg-gradient-to-br from-cyan/20 to-violet/20 blur-3xl" />

            <button
              aria-label="Close"
              onClick={() => setOpen(false)}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-muted-soft transition-colors hover:bg-background-alt hover:text-foreground cursor-pointer"
            >
              <X size={16} />
            </button>

            <span className="relative inline-flex items-center gap-1.5 rounded-full bg-lime/15 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wide text-lime">
              <Sparkles size={12} /> {event.status}
            </span>

            <h2 className="relative mt-4 font-display text-xl font-bold leading-snug text-foreground sm:text-2xl">
              We&apos;re running {event.title}
            </h2>
            <p className="relative mt-2.5 text-sm leading-relaxed text-muted">{event.hook}</p>

            <div className="relative mt-4 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background-alt px-3 py-1 font-mono text-[11px] text-muted">
                <CalendarDays size={11} /> {event.dates}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background-alt px-3 py-1 font-mono text-[11px] text-muted">
                <MapPin size={11} /> {event.venue}
              </span>
            </div>

            <div className="relative mt-6 flex items-center gap-3">
              <a
                href={event.registerUrl}
                onClick={() => {
                  play("click");
                  setOpen(false);
                }}
                className="group inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-primary/25 transition-all hover:-translate-y-0.5 hover:shadow-lg"
              >
                Register Now
                <ArrowUpRight size={15} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
              <a
                href={event.detailsUrl}
                onClick={() => {
                  play("click");
                  setOpen(false);
                }}
                className="group inline-flex items-center gap-1.5 text-sm font-medium text-muted-soft transition-colors hover:text-foreground"
              >
                Details
                <ArrowRight size={13} className="transition-transform group-hover:translate-x-1" />
              </a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
