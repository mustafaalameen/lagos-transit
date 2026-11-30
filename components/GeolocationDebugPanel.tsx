"use client";

import { useGeolocation } from "@/hooks/useGeolocation";
import { useActiveTripLocation } from "@/components/TripGuard";

export default function GeolocationDebugPanel() {
  const trip = useActiveTripLocation();
  const location = useGeolocation(trip?.enabled ?? false);
  if (!trip) return null;

  const status = trip.ended ? "Location capture stopped: this trip has ended." : !trip.enabled ? "Location capture paused while your trip is checked." : location.loading ? "Waiting for location permission or a position…" : location.status === "paused" ? "Location capture is paused while this page is hidden." : location.status === "watching" ? "Receiving location updates." : location.error?.message ?? "Location capture is idle.";

  return (
    <section aria-labelledby="location-debug-title" className="mt-5 rounded-xl border border-stone-200 bg-stone-50 p-4">
      <h2 id="location-debug-title" className="text-sm font-semibold text-slate-900">Passenger location · Development panel</h2>
      <p role="status" className="mt-2 text-xs leading-relaxed text-slate-600">{status}</p>
      <p className="mt-2 text-xs text-slate-500">Permission: {location.permission}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <div><dt className="text-slate-500">Latitude</dt><dd className="mt-1 break-words font-medium text-slate-900">{location.latitude === null ? "Not available" : location.latitude.toFixed(6)}</dd></div>
        <div><dt className="text-slate-500">Longitude</dt><dd className="mt-1 break-words font-medium text-slate-900">{location.longitude === null ? "Not available" : location.longitude.toFixed(6)}</dd></div>
        <div><dt className="text-slate-500">Accuracy</dt><dd className="mt-1 font-medium text-slate-900">{location.accuracy === null ? "Not available" : `±${location.accuracy.toFixed(1)} m`}</dd></div>
        <div><dt className="text-slate-500">Last updated</dt><dd className="mt-1 font-medium text-slate-900">{location.timestamp === null ? "Not available" : <time dateTime={new Date(location.timestamp).toISOString()}>{new Date(location.timestamp).toLocaleTimeString()}</time>}</dd></div>
      </dl>
      {trip.enabled && location.error && location.error.code !== "unsupported" && location.error.code !== "insecure-context" && <button type="button" onClick={location.retry} className="mt-3 rounded-lg border border-brand px-3 py-2 text-xs font-semibold text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">Try location again</button>}
      <p className="mt-3 text-xs text-slate-500">Temporary debug display. This app does not save or share these coordinates.</p>
    </section>
  );
}
