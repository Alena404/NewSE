import { useSyncExternalStore } from "react";

import { getPendingOperations, subscribeToOutbox } from "./outbox";

function subscribeToConnection(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function readOnlineState(): boolean {
  return navigator.onLine;
}

export function useIsOnline(): boolean {
  return useSyncExternalStore(subscribeToConnection, readOnlineState, () => true);
}

export function usePendingCount(): number {
  return useSyncExternalStore(
    subscribeToOutbox,
    () => getPendingOperations().length,
    () => 0,
  );
}
