import type { Workspace } from './workflow';

export interface SyncSettings {
  ok: boolean;
  connectionString: string | null;
  error?: string;
}

export interface ConnectResult {
  ok: boolean;
  error?: string;
  connectionString?: string;
  database?: string;
  version?: string;
}

export interface RemoteWorkspaceRow {
  id: string;
  data: Workspace;
  updatedAt: string;
  updatedBy: string | null;
  version: number;
}

export interface PullResult {
  ok: boolean;
  rows?: RemoteWorkspaceRow[];
  error?: string;
}

export interface PushPayload {
  upserts: Array<{ workspace: Workspace; expectedVersion: number | null }>;
  deletes: Array<{ id: string; expectedVersion: number | null }>;
  updatedBy: string;
}

export interface PushResult {
  ok: boolean;
  pushed?: number;
  deleted?: number;
  /** Writes skipped because the row changed since we pulled it. */
  conflicts?: number;
  error?: string;
}

export interface DesktopApi {
  isDesktop: true;
  platform: string;
  osUserName: string;
  getSettings(): Promise<SyncSettings>;
  connect(connectionString: string): Promise<ConnectResult>;
  disconnect(): Promise<{ ok: boolean; error?: string }>;
  pull(): Promise<PullResult>;
  push(payload: PushPayload): Promise<PushResult>;
}

declare global {
  interface Window {
    workgridDesktop?: DesktopApi;
  }
}
