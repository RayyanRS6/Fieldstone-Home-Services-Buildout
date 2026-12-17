import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

const getSnapshot = (): boolean => navigator.onLine;

/** Before the browser has told us anything, assume a connection: an "offline" notice must never flash on load. */
const getServerSnapshot = (): boolean => true;

/**
 * Whether the device has a network connection, kept current with the
 * browser's `online` / `offline` events. The technician app uses it to say
 * that changes are saved on the phone and sync once the signal is back.
 *
 * @example
 * const online = useOnlineStatus();
 * {!online && <p>Offline — changes will sync when you're back</p>}
 */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
