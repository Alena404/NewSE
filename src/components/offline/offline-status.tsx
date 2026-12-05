import { useIsOnline, usePendingCount } from "@/lib/offline/use-offline-status";

export function OfflineStatus() {
  const isOnline = useIsOnline();
  const pendingCount = usePendingCount();

  return (
    <div
      className="offline-status"
      data-state={isOnline ? "online" : "offline"}
      role="status"
      aria-live="polite"
    >
      <span className="app-online-dot" aria-hidden="true" />
      <span>{isOnline ? "Online" : "Offline"}</span>
      {pendingCount > 0 && (
        <span className="offline-status-detail">
          {pendingCount} {pendingCount === 1 ? "change" : "changes"} waiting to sync
        </span>
      )}
    </div>
  );
}
