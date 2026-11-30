"use client";

import { useEffect, useState } from "react";

type LocationErrorCode = "permission-denied" | "unavailable" | "timeout" | "unsupported" | "insecure-context" | "unknown";
export type GeolocationState = {
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  timestamp: number | null;
  loading: boolean;
  status: "idle" | "loading" | "watching" | "paused" | "error";
  permission: PermissionState | "unknown" | "unsupported";
  error: { code: LocationErrorCode; message: string } | null;
};

const idle: GeolocationState = { latitude: null, longitude: null, accuracy: null, timestamp: null, loading: false, status: "idle", permission: "unknown", error: null };

export function useGeolocation(enabled = false) {
  const [state, setState] = useState<GeolocationState>(idle);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) { setState(idle); return; }
    if (window.isSecureContext === false) {
      setState({ ...idle, status: "error", error: { code: "insecure-context", message: "Location requires HTTPS. Use the secure site or localhost for development." } });
      return;
    }
    const geolocation = navigator.geolocation;
    if (!geolocation) {
      setState({ ...idle, status: "error", permission: "unsupported", error: { code: "unsupported", message: "This browser does not support geolocation." } });
      return;
    }

    let disposed = false;
    let watchId: number | null = null;
    let generation = 0;
    let blocked = false;
    let permissionStatus: PermissionStatus | undefined;
    const visible = () => document.visibilityState === "visible";
    const stop = () => {
      generation++;
      if (watchId !== null) geolocation.clearWatch(watchId);
      watchId = null;
    };
    const denied = () => {
      blocked = true;
      stop();
      setState({ ...idle, status: "error", permission: "denied", error: { code: "permission-denied", message: "Location permission is denied. Allow location in your browser’s site settings, then try again. You can continue your trip without location." } });
    };
    const start = () => {
      if (disposed || blocked || !visible() || watchId !== null) return;
      const current = ++generation;
      setState(previous => ({ ...idle, permission: previous.permission, loading: true, status: "loading" }));
      try {
        const id = geolocation.watchPosition(position => {
          if (disposed || current !== generation) return;
          const { latitude, longitude, accuracy } = position.coords;
          if (![latitude, longitude, accuracy, position.timestamp].every(Number.isFinite) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy < 0) {
            setState(previous => ({ ...idle, permission: previous.permission, status: "error", error: { code: "unavailable", message: "Your location is currently unavailable. Check your device’s location settings or try again." } }));
            return;
          }
          setState({ latitude, longitude, accuracy, timestamp: position.timestamp, loading: false, status: "watching", permission: "granted", error: null });
        }, error => {
          if (disposed || current !== generation) return;
          if (error.code === 1) { denied(); return; }
          const code = error.code === 2 ? "unavailable" : error.code === 3 ? "timeout" : "unknown";
          const message = code === "timeout" ? "Getting your location timed out. Move to a place with better reception or try again." : code === "unavailable" ? "Your location is currently unavailable. Check your device’s location settings or try again." : "We couldn’t get your location. Please try again.";
          setState(previous => ({ ...idle, permission: previous.permission, status: "error", error: { code, message } }));
        }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
        // Also clean up if an implementation reports denial synchronously.
        if (disposed || blocked || current !== generation) geolocation.clearWatch(id);
        else watchId = id;
      } catch {
        stop();
        setState({ ...idle, status: "error", error: { code: "unknown", message: "Location could not be started. Check your browser’s location settings and try again." } });
      }
    };
    const pause = () => {
      stop();
      if (!disposed) setState(previous => ({ ...idle, permission: previous.permission, status: "paused" }));
    };
    const visibilityChanged = () => {
      if (!visible()) pause();
      else if (blocked) denied();
      else start();
    };
    const permissionChanged = () => {
      if (disposed || !permissionStatus) return;
      const permission = permissionStatus.state;
      if (permission === "denied") { denied(); return; }
      setState(previous => ({ ...previous, permission }));
      const wasBlocked = blocked;
      blocked = false;
      if (wasBlocked) start();
    };

    document.addEventListener("visibilitychange", visibilityChanged);
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", visibilityChanged);
    if (visible()) start(); else pause();
    try {
      navigator.permissions?.query?.({ name: "geolocation" }).then(status => {
        if (disposed) return;
        permissionStatus = status;
        status.addEventListener("change", permissionChanged);
        permissionChanged();
      }).catch(() => { /* watchPosition still works without Permissions API support. */ });
    } catch { /* Unsupported permission descriptors must not prevent cleanup. */ }

    return () => {
      disposed = true;
      stop();
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", visibilityChanged);
      permissionStatus?.removeEventListener("change", permissionChanged);
    };
  }, [enabled, attempt]);

  return { ...(enabled ? state : idle), retry: () => { if (enabled) setAttempt(value => value + 1); } };
}
