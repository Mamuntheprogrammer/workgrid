import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  CloudOff,
  ExternalLink,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { describeSyncStatus, SyncController } from '../hooks/useSync';

interface SyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  sync: SyncController;
}

function statusDotClass(status: SyncController['status']): string {
  switch (status) {
    case 'synced':
      return 'bg-emerald-500';
    case 'syncing':
      return 'bg-blue-500 animate-pulse';
    case 'offline':
      return 'bg-amber-500';
    default:
      return 'bg-slate-400';
  }
}

function statusDetail(sync: SyncController): string {
  switch (sync.status) {
    case 'local-only':
      return 'You are in the browser preview. Install the desktop app to share a Supabase database with your team.';
    case 'not-connected':
      return 'Not connected. Paste your Supabase connection string below to start sharing.';
    case 'syncing':
      return 'Exchanging changes with Supabase…';
    case 'synced':
      return 'Up to date. Changes sync automatically every few seconds.';
    case 'offline':
      return 'Working offline. Every change is saved on this device and will sync when the connection returns.';
    default:
      return '';
  }
}

export const SyncModal: React.FC<SyncModalProps> = ({ isOpen, onClose, sync }) => {
  const [draft, setDraft] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [syncDone, setSyncDone] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(sync.connectionString);
    setShowSecret(false);
    setFormError(null);
    setSyncDone(false);
  }, [isOpen, sync.connectionString]);

  if (!isOpen) return null;

  const handleConnect = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setSyncDone(false);
    const result = await sync.connect(draft.trim());
    if (!result.ok) {
      setFormError(result.error || 'Could not connect. Check the connection string and try again.');
    }
  };

  const handleSyncNow = async () => {
    setFormError(null);
    setSyncDone(false);
    await sync.syncNow();
    setSyncDone(true);
  };

  const handleDisconnect = async () => {
    await sync.disconnect();
    setDraft('');
    setFormError(null);
    setSyncDone(false);
  };

  const error = formError || sync.lastError;
  const isConnectedView = sync.isConnected;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-900/30"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-label="Remote sync settings"
        className="relative z-10 w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="flex items-start justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Cloud className="w-4 h-4 text-blue-600" />
              Remote Sync
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              One Supabase database. Every teammate. Fully offline-capable.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sync settings"
            className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto">
          {/* Live status */}
          <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/60">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass(sync.status)}`}
                />
                <span className="text-sm font-medium text-slate-900 truncate">
                  {describeSyncStatus(sync.status, sync.lastSyncAt)}
                </span>
              </div>
              {isConnectedView && sync.isDesktop && (
                <button
                  type="button"
                  onClick={handleSyncNow}
                  disabled={sync.status === 'syncing'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors shrink-0"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${sync.status === 'syncing' ? 'animate-spin' : ''}`}
                  />
                  Sync now
                </button>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
              {statusDetail(sync)}
            </p>
            {syncDone && sync.status === 'synced' && (
              <p className="mt-2 text-xs font-medium text-emerald-700 inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" />
                Sync complete.
              </p>
            )}
          </div>

          <form onSubmit={handleConnect} className="px-6 py-5 space-y-3">
            <div>
              <label
                htmlFor="supabase-connection"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Supabase connection string
              </label>
              <div className="relative">
                <input
                  id="supabase-connection"
                  type={showSecret ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  value={draft}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    setFormError(null);
                    setSyncDone(false);
                  }}
                  disabled={!sync.isDesktop || sync.connectBusy}
                  placeholder="postgresql://postgres.xxxx:password@aws-0-region.pooler.supabase.com:5432/postgres"
                  className="w-full pl-3 pr-10 py-2 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-blue-500 disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((value) => !value)}
                  aria-label={showSecret ? 'Hide connection string' : 'Show connection string'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 leading-relaxed">
                Supabase Dashboard → <span className="font-medium">Connect</span> → copy the{' '}
                <span className="font-medium">Session pooler</span> connection string (port 5432).
                The sync table is created automatically the first time.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 px-3 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span className="leading-relaxed">{error}</span>
              </div>
            )}

            {!sync.isDesktop && (
              <div className="flex items-start gap-2 px-3 py-2.5 text-xs text-slate-600 bg-slate-100 border border-slate-200 rounded-md">
                <CloudOff className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span className="leading-relaxed">
                  Remote sync is only available in the desktop app. You can keep using the
                  browser version offline on this device.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={!sync.isDesktop || sync.connectBusy || !draft.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  {sync.connectBusy
                    ? 'Connecting…'
                    : sync.isConnected
                      ? 'Save & Sync'
                      : 'Connect & Sync'}
                </button>
                {sync.isConnected && (
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    className="px-3 py-2 text-xs font-medium text-slate-500 hover:text-red-600 transition-colors"
                  >
                    Disconnect
                  </button>
                )}
              </div>
              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                Supabase Dashboard
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </form>

          {/* How it works */}
          <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/40">
            <p className="text-[11px] font-semibold text-slate-600 uppercase tracking-wide mb-2">
              How sharing works
            </p>
            <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
              <li className="flex gap-2">
                <span className="text-blue-600 font-bold">1</span>
                <span>
                  Every teammate pastes the{' '}
                  <span className="font-medium">same connection string</span> in
                  their own Workgrid desktop app.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="text-blue-600 font-bold">2</span>
                <span>
                  Edits save instantly on each device, even with no internet. When
                  online, changes exchange automatically every few seconds.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="text-blue-600 font-bold">3</span>
                <span>
                  Concurrent edits merge per work item, so two people editing
                  different tasks keep both changes.
                </span>
              </li>
            </ul>
          </div>

          {/* Security note */}
          <div className="px-6 py-3.5 border-t border-slate-200 bg-amber-50/60 flex items-start gap-2">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-700 mt-0.5 shrink-0" />
            <p className="text-[11px] text-amber-900 leading-relaxed">
              The connection string grants full access to the database. Share it only with
              trusted teammates. It is stored locally on this device and never committed to
              the project.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
