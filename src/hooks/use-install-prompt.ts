import { useSyncExternalStore } from "react";

/** Chromium's install event. It is not part of lib.dom, so it is described here. */
interface BeforeInstallPromptEvent extends Event {
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt: () => Promise<void>;
}

/** What happened when `install()` was called. "unavailable" = the browser has not offered a prompt. */
export type InstallOutcome = "accepted" | "dismissed" | "unavailable";

export interface InstallPrompt {
  /** The browser offered an install prompt and `install()` will show it (Chrome, Edge, Samsung Internet). */
  canInstall: boolean;
  /** Show the browser's install dialog. Resolves with the user's answer. */
  install: () => Promise<InstallOutcome>;
  /** Already running as an installed app (home-screen icon, no browser chrome). */
  isStandalone: boolean;
  /** iPhone / iPad: no prompt API — installing goes through Share → Add to Home Screen. */
  isIos: boolean;
}

interface Snapshot {
  canInstall: boolean;
  isStandalone: boolean;
}

const STANDALONE_QUERY = "(display-mode: standalone)";
const SERVER_SNAPSHOT: Snapshot = { canInstall: false, isStandalone: false };

/** The prompt is offered once per page load, usually before any install UI has mounted — so it is held here. */
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let snapshot: Snapshot = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();

function readStandalone(): boolean {
  // `navigator.standalone` is Safari's own flag for a home-screen web app.
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || window.matchMedia(STANDALONE_QUERY).matches;
}

function detectIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const { userAgent, maxTouchPoints } = navigator;
  // iPadOS reports itself as a Mac; the touch screen gives it away.
  return /iphone|ipad|ipod/i.test(userAgent) || (userAgent.includes("Macintosh") && maxTouchPoints > 1);
}

const IS_IOS = detectIos();

function publish(): void {
  const next: Snapshot = { canInstall: deferredPrompt !== null, isStandalone: readStandalone() };
  if (next.canInstall === snapshot.canInstall && next.isStandalone === snapshot.isStandalone) return;
  snapshot = next;
  for (const listener of listeners) listener();
}

if (typeof window !== "undefined") {
  snapshot = { canInstall: false, isStandalone: readStandalone() };
  window.addEventListener("beforeinstallprompt", (event) => {
    // Keep the browser's own mini-infobar away: the app offers the install itself.
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    publish();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    publish();
  });
  window.matchMedia(STANDALONE_QUERY).addEventListener("change", publish);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function install(): Promise<InstallOutcome> {
  const prompt = deferredPrompt;
  if (!prompt) return "unavailable";
  // A prompt can be shown once; the browser sends a new event if it is willing to ask again.
  deferredPrompt = null;
  publish();
  await prompt.prompt();
  const { outcome } = await prompt.userChoice;
  return outcome;
}

/**
 * Install state of the PWA, shared by everything that offers "Install app".
 * The module listens for `beforeinstallprompt` as soon as it is loaded, so the
 * prompt is not lost when the event fires before a component mounts.
 *
 * @example
 * const { canInstall, install, isStandalone, isIos } = useInstallPrompt();
 * if (isStandalone) return null;                       // already installed
 * if (canInstall) return <Button onClick={install}>Install</Button>;
 * if (isIos) return <p>Tap Share, then “Add to Home Screen”.</p>;
 */
export function useInstallPrompt(): InstallPrompt {
  const { canInstall, isStandalone } = useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => SERVER_SNAPSHOT,
  );
  return { canInstall, install, isStandalone, isIos: IS_IOS };
}
