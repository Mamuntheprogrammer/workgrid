import { useCallback, useEffect, useRef, useState } from 'react';
import type { Workspace } from '../types/workflow';
import { connectionFingerprint, planSync } from '../utils/syncMerge';

const SYNC_INTERVAL_MS = 5000;
const LOCAL_EDIT_DEBOUNCE_MS = 1200;
const MAX_SYNC_ROUNDS = 4;
const SYNC_STORAGE_PREFIX = 'workgrid_sync_v1::';

export type SyncStatus =
  | 'local-only'
  | 'not-connected'
  | 'syncing'
  | 'synced'
  | 'offline';

interface StoredSyncState {
  base: Record<string, Workspace>;
  lastSyncAt: string | null;
}

export interface ConnectResponse {
  ok: boolean;
  error?: string;
}

export interface SyncController {
  isDesktop: boolean;
  isConnected: boolean;
  connectionString: string;
  status: SyncStatus;
  lastSyncAt: string | null;
  lastError: string | null;
  connectBusy: boolean;
  connect: (connectionString: string) => Promise<ConnectResponse>;
  disconnect: () => Promise<void>;
  syncNow: () => Promise<void>;
}

interface UseSyncArgs {
  workspaces: Workspace[];
  applyWorkspaces: (next: Workspace[]) => void;
  currentUserName: string;
}

function loadStoredSync(fingerprint: string): StoredSyncState {
  if (!fingerprint) return { base: {}, lastSyncAt: null };
  try {
    const raw = localStorage.getItem(`${SYNC_STORAGE_PREFIX}${fingerprint}`);
    if (!raw) return { base: {}, lastSyncAt: null };
    const parsed = JSON.parse(raw) as Partial<StoredSyncState>;
    return {
      base:
        parsed.base && typeof parsed.base === 'object' && !Array.isArray(parsed.base)
          ? (parsed.base as Record<string, Workspace>)
          : {},
      lastSyncAt:
        typeof parsed.lastSyncAt === 'string' ? parsed.lastSyncAt : null,
    };
  } catch {
    return { base: {}, lastSyncAt: null };
  }
}

function storeSync(
  fingerprint: string,
  base: Record<string, Workspace>,
  lastSyncAt: string | null
) {
  if (!fingerprint) return;
  try {
    localStorage.setItem(
      `${SYNC_STORAGE_PREFIX}${fingerprint}`,
      JSON.stringify({ base, lastSyncAt })
    );
  } catch {
    // Sync still works from memory if local storage is full.
  }
}

export function describeSyncStatus(
  status: SyncStatus,
  lastSyncAt: string | null
): string {
  switch (status) {
    case 'local-only':
      return 'Local only';
    case 'not-connected':
      return 'Connect to Supabase';
    case 'syncing':
      return 'Syncing…';
    case 'synced': {
      if (!lastSyncAt) return 'Synced';
      const time = new Date(lastSyncAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      return `Synced · ${time}`;
    }
    case 'offline':
      return 'Offline — saved locally';
    default:
      return 'Local only';
  }
}

export function useSync({
  workspaces,
  applyWorkspaces,
  currentUserName,
}: UseSyncArgs): SyncController {
  const api = typeof window !== 'undefined' ? window.workgridDesktop : undefined;
  const isDesktop = Boolean(api);

  const [isConnected, setIsConnected] = useState(false);
  const [connectionString, setConnectionString] = useState('');
  const [status, setStatus] = useState<SyncStatus>(
    isDesktop ? 'not-connected' : 'local-only'
  );
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [connectBusy, setConnectBusy] = useState(false);

  const connectedRef = useRef(false);
  const inFlightRef = useRef(false);
  const fingerprintRef = useRef('');
  const baseRef = useRef<Record<string, Workspace>>({});

  const workspacesRef = useRef(workspaces);
  useEffect(() => {
    workspacesRef.current = workspaces;
  }, [workspaces]);

  const applyWorkspacesRef = useRef(applyWorkspaces);
  useEffect(() => {
    applyWorkspacesRef.current = applyWorkspaces;
  }, [applyWorkspaces]);

  const userNameRef = useRef(currentUserName);
  useEffect(() => {
    userNameRef.current = currentUserName;
  }, [currentUserName]);

  const loadConnectionState = useCallback((value: string) => {
    const fingerprint = value ? connectionFingerprint(value) : '';
    fingerprintRef.current = fingerprint;
    if (!fingerprint) {
      baseRef.current = {};
      setLastSyncAt(null);
      return;
    }
    const stored = loadStoredSync(fingerprint);
    baseRef.current = stored.base;
    setLastSyncAt(stored.lastSyncAt);
  }, []);

  const runSync = useCallback(async () => {
    if (!api || !connectedRef.current || inFlightRef.current) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('offline');
      setLastError(
        'No internet connection — changes are saved on this device and will sync automatically.'
      );
      return;
    }

    inFlightRef.current = true;
    setStatus('syncing');

    try {
      let converged = false;

      // Normally one round is enough. If another device writes between our
      // pull and push, the version check reports a conflict and we pull the
      // fresh state, merge again, and retry in the same pass.
      for (let round = 0; round < MAX_SYNC_ROUNDS; round += 1) {
        const pulled = await api.pull();
        if (!pulled.ok) {
          throw new Error(pulled.error || 'Could not read the shared workspace.');
        }
        const remoteRows = pulled.rows ?? [];

        const plan = planSync(workspacesRef.current, remoteRows, baseRef.current);

        if (plan.changed) {
          workspacesRef.current = plan.merged;
          applyWorkspacesRef.current(plan.merged);
        }

        if (plan.upserts.length === 0 && plan.deletes.length === 0) {
          baseRef.current = plan.mergedMap;
          converged = true;
          break;
        }

        const pushed = await api.push({
          upserts: plan.upserts,
          deletes: plan.deletes,
          updatedBy: userNameRef.current,
        });
        if (!pushed.ok) {
          throw new Error(pushed.error || 'Could not write to the shared workspace.');
        }

        if ((pushed.conflicts ?? 0) === 0) {
          // Advance the merge base only once Postgres accepted every write.
          baseRef.current = plan.mergedMap;
          converged = true;
          break;
        }
      }

      const syncedAt = new Date().toISOString();
      storeSync(fingerprintRef.current, baseRef.current, syncedAt);
      setLastSyncAt(syncedAt);
      setStatus('synced');
      setLastError(
        converged
          ? null
          : 'A teammate saved at the same moment. Workgrid will merge again automatically.'
      );
    } catch (error) {
      setStatus('offline');
      setLastError(
        error instanceof Error ? error.message : 'Sync failed. Changes are safe locally.'
      );
    } finally {
      inFlightRef.current = false;
    }
  }, [api]);

  // Restore the saved connection on launch.
  useEffect(() => {
    if (!api) return;
    let cancelled = false;

    api
      .getSettings()
      .then((result) => {
        if (cancelled || !result.ok) return;
        if (!result.connectionString) {
          setStatus('not-connected');
          return;
        }
        setConnectionString(result.connectionString);
        loadConnectionState(result.connectionString);
        connectedRef.current = true;
        setIsConnected(true);
        setStatus('syncing');
        void runSync();
      })
      .catch(() => {
        if (!cancelled) setStatus('not-connected');
      });

    return () => {
      cancelled = true;
    };
  }, [api, loadConnectionState, runSync]);

  // Background polling plus instant catch-up after local edits.
  useEffect(() => {
    if (!isDesktop || !isConnected) return;

    const interval = window.setInterval(() => {
      void runSync();
    }, SYNC_INTERVAL_MS);

    const debounce = window.setTimeout(() => {
      void runSync();
    }, LOCAL_EDIT_DEBOUNCE_MS);

    const handleOnline = () => {
      void runSync();
    };
    const handleFocus = () => {
      void runSync();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void runSync();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(debounce);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isDesktop, isConnected, runSync, workspaces]);

  const connect = useCallback(
    async (value: string): Promise<ConnectResponse> => {
      if (!api) {
        return {
          ok: false,
          error: 'Remote sync is only available in the Workgrid desktop app.',
        };
      }

      setConnectBusy(true);
      setLastError(null);

      try {
        const result = await api.connect(value);
        if (!result.ok || !result.connectionString) {
          const message = result.error || 'Could not connect to Supabase.';
          setStatus('not-connected');
          setLastError(message);
          return { ok: false, error: message };
        }

        const fingerprint = connectionFingerprint(result.connectionString);
        if (fingerprint !== fingerprintRef.current) {
          loadConnectionState(result.connectionString);
        }
        setConnectionString(result.connectionString);
        connectedRef.current = true;
        setIsConnected(true);
        setStatus('syncing');
        await runSync();
        return { ok: true };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Could not connect to Supabase.';
        setStatus('not-connected');
        setLastError(message);
        return { ok: false, error: message };
      } finally {
        setConnectBusy(false);
      }
    },
    [api, loadConnectionState, runSync]
  );

  const disconnect = useCallback(async () => {
    if (api) {
      await api.disconnect();
    }
    connectedRef.current = false;
    setIsConnected(false);
    setStatus('not-connected');
    setConnectionString('');
    setLastError(null);
    fingerprintRef.current = '';
    baseRef.current = {};
    setLastSyncAt(null);
  }, [api]);

  const syncNow = useCallback(async () => {
    await runSync();
  }, [runSync]);

  return {
    isDesktop,
    isConnected,
    connectionString,
    status,
    lastSyncAt,
    lastError,
    connectBusy,
    connect,
    disconnect,
    syncNow,
  };
}
