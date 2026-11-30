"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/components/AuthProvider";
import { fetchTrip, type Trip } from "@/lib/supabase/trips";
import { getSetupRouteId } from "@/lib/supabase/routes";

const ActiveTripLocationContext = createContext<{ tripId: string; enabled: boolean; ended: boolean; stop: () => void } | null>(null);

export function useActiveTripLocation() {
  return useContext(ActiveTripLocationContext);
}

export default function TripGuard({ tripId, routeSlug, stage, children }: {
  tripId?: string; routeSlug: string; stage: "active" | "complete" | "preview"; children: ReactNode;
}) {
  const { session, loading, error: authError } = useAuth();
  const userId = session?.user.id;
  const [state, setState] = useState<{ owner?: string; trip?: Trip; error?: boolean }>({});
  const [attempt, setAttempt] = useState(0);
  const [checking, setChecking] = useState(true);
  const [endedTripId, setEndedTripId] = useState<string>();
  const locallyEndedTrip = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!tripId || !userId) return;
    let cancelled = false;
    let controller: AbortController | null = null;
    setState({});
    setChecking(true);
    const load = async (blockLocation = false) => {
      if (cancelled || locallyEndedTrip.current === tripId) return;
      if (blockLocation) setChecking(true);
      if (controller) return;
      controller = new AbortController();
      const timer = setTimeout(() => controller?.abort(), 15000);
      try {
        const trip = await fetchTrip(tripId, controller.signal);
        if (!cancelled) { setState({ owner: userId, trip }); setChecking(document.visibilityState !== "visible"); }
      } catch {
        if (!cancelled) { setState({ owner: userId, error: true }); setChecking(false); }
      } finally {
        clearTimeout(timer);
        controller = null;
      }
    };
    const visibilityChanged = () => {
      if (document.visibilityState !== "visible") setChecking(true);
      else void load(true);
    };
    const pageHidden = () => setChecking(true);
    void load(true);
    const poll = stage === "active" ? setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 30000) : undefined;
    if (stage === "active") {
      document.addEventListener("visibilitychange", visibilityChanged);
      window.addEventListener("pagehide", pageHidden);
      window.addEventListener("pageshow", visibilityChanged);
    }
    return () => {
      cancelled = true;
      controller?.abort();
      if (poll) clearInterval(poll);
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("pagehide", pageHidden);
      window.removeEventListener("pageshow", visibilityChanged);
    };
  }, [tripId, userId, attempt, stage]);

  if (!tripId) return children;
  let content: ReactNode;
  if (loading) content = <p role="status">Checking account…</p>;
  else if (!session || authError) content = <p>Please <Link href="/login" className="font-semibold text-brand underline">log in</Link> to view this trip.</p>;
  else if (state.owner !== userId) content = <p role="status">Loading your trip…</p>;
  else if (state.error || !state.trip?.route) content = <><p role="alert">We couldn’t load your trip. Check your connection and try again.</p><button type="button" onClick={() => setAttempt(value => value + 1)} className="mt-4 rounded-xl bg-brand px-4 py-3 font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">Try again</button></>;
  else {
    const actualSlug = getSetupRouteId(state.trip.route);
    const targetStage = state.trip.status === "completed" ? "complete" : "active";
    if (actualSlug === routeSlug && (stage === "preview" || (stage === "active" && state.trip.status === "active") || (stage === "complete" && state.trip.status === "completed"))) {
      if (stage !== "active") return children;
      const validatedTripId = state.trip.id;
      return <ActiveTripLocationContext.Provider value={{ tripId: validatedTripId, enabled: !checking && endedTripId !== validatedTripId, ended: endedTripId === validatedTripId, stop: () => { locallyEndedTrip.current = validatedTripId; setEndedTripId(validatedTripId); } }}>{children}</ActiveTripLocationContext.Provider>;
    }
    content = <><p>{actualSlug !== routeSlug ? "The saved trip uses a different route." : state.trip.status === "active" ? "This trip is still active." : `This trip is ${state.trip.status}.`}</p>{actualSlug && state.trip.status !== "cancelled" && <Link href={`/trip/${targetStage}?route=${encodeURIComponent(actualSlug)}&trip=${encodeURIComponent(tripId)}`} className="mt-4 inline-block font-semibold text-brand underline">Open the saved trip</Link>}</>;
  }
  return <main className="min-h-screen bg-canvas px-4 py-8 sm:py-16"><section className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-5 text-sm text-slate-700 shadow-sm sm:p-7">{content}<Link href="/" className="mt-5 block font-semibold text-brand underline">Back to Home</Link></section></main>;
}
