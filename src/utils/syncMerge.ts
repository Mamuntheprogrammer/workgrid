import {
  Collaborator,
  WorkItem,
  WorkItemComment,
  Workspace,
} from '../types/workflow';
import type { RemoteWorkspaceRow } from '../types/desktop';

/**
 * Simple three-way merge for offline-first multi-user sync.
 *
 * `base` is the last state both sides agreed on. Per field:
 *  - only one side changed it  -> take that side
 *  - both changed it           -> local wins (deterministic, no ping-pong)
 *
 * Entities (work items, collaborators, comments) are merged by id, so two
 * people editing different items in the same workspace never lose work.
 */

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableStringify(entry)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  // Match JSON semantics: keys with undefined values are not serialized.
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(',')}}`;
}

export function sameJson(a: unknown, b: unknown): boolean {
  return stableStringify(a) === stableStringify(b);
}

function pick<T>(local: T, remote: T, base: T | undefined): T {
  if (sameJson(local, remote)) return local;
  if (base !== undefined && sameJson(local, base)) return remote;
  return local;
}

function latestIso(a: string, b: string): string {
  return a > b ? a : b;
}

function mergeComments(
  local: WorkItemComment[],
  remote: WorkItemComment[]
): WorkItemComment[] {
  const byId = new Map<string, WorkItemComment>();
  for (const comment of remote) byId.set(comment.id, comment);
  for (const comment of local) byId.set(comment.id, comment);
  return Array.from(byId.values()).sort(
    (a, b) =>
      a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
  );
}

function mergeWorkItemFields(
  local: WorkItem,
  remote: WorkItem,
  base?: WorkItem
): WorkItem {
  return {
    id: local.id,
    key: pick(local.key, remote.key, base?.key),
    title: pick(local.title, remote.title, base?.title),
    type: pick(local.type, remote.type, base?.type),
    status: pick(local.status, remote.status, base?.status),
    priority: pick(local.priority, remote.priority, base?.priority),
    assignee: pick(local.assignee, remote.assignee, base?.assignee),
    startDate: pick(local.startDate, remote.startDate, base?.startDate),
    dueDate: pick(local.dueDate, remote.dueDate, base?.dueDate),
    estimateHours: pick(
      local.estimateHours,
      remote.estimateHours,
      base?.estimateHours
    ),
    progress: pick(local.progress, remote.progress, base?.progress),
    notes: pick(local.notes, remote.notes, base?.notes),
    comments: mergeComments(local.comments, remote.comments),
  };
}

function mergeCollaboratorFields(
  local: Collaborator,
  remote: Collaborator,
  base?: Collaborator
): Collaborator {
  return {
    id: local.id,
    name: pick(local.name, remote.name, base?.name),
    role: pick(local.role, remote.role, base?.role),
    email: pick(local.email, remote.email, base?.email),
  };
}

/**
 * Merge two lists by id with deletion awareness:
 *  - present on both sides           -> merge fields
 *  - present on one side only        -> keep if it changed since base
 *  - removed on one side, unchanged  -> treat as a deletion
 */
function mergeEntities<T extends { id: string }>(
  local: T[],
  remote: T[],
  base: T[] | undefined,
  mergeFields: (localItem: T, remoteItem: T, baseItem?: T) => T
): T[] {
  const localMap = new Map(local.map((entry) => [entry.id, entry]));
  const remoteMap = new Map(remote.map((entry) => [entry.id, entry]));
  const baseMap = new Map((base ?? []).map((entry) => [entry.id, entry]));
  const seen = new Set<string>();
  const merged: T[] = [];

  for (const id of [
    ...localMap.keys(),
    ...remoteMap.keys(),
    ...baseMap.keys(),
  ]) {
    if (seen.has(id)) continue;
    seen.add(id);

    const localEntry = localMap.get(id);
    const remoteEntry = remoteMap.get(id);
    const baseEntry = baseMap.get(id);

    if (localEntry && remoteEntry) {
      merged.push(mergeFields(localEntry, remoteEntry, baseEntry));
    } else if (localEntry) {
      if (!baseEntry || !sameJson(localEntry, baseEntry)) {
        merged.push(localEntry);
      }
    } else if (remoteEntry) {
      if (!baseEntry || !sameJson(remoteEntry, baseEntry)) {
        merged.push(remoteEntry);
      }
    }
  }

  return merged;
}

function ensureUniqueItemKeys(workspace: Workspace): Workspace {
  const seen = new Set<string>();
  let next = Math.max(101, workspace.nextNumber || 0);

  for (const item of workspace.items) {
    const match = /-(\d+)$/.exec(item.key || '');
    if (match) next = Math.max(next, Number(match[1]) + 1);
  }

  let changed = false;
  const items = workspace.items.map((item) => {
    if (item.key && !seen.has(item.key)) {
      seen.add(item.key);
      return item;
    }
    changed = true;
    let key = `${workspace.prefix}-${next}`;
    while (seen.has(key)) {
      next += 1;
      key = `${workspace.prefix}-${next}`;
    }
    next += 1;
    seen.add(key);
    return { ...item, key };
  });

  if (!changed && next === workspace.nextNumber) return workspace;
  return { ...workspace, items, nextNumber: next };
}

export function mergeWorkspace(
  local: Workspace,
  remote: Workspace,
  base?: Workspace
): Workspace {
  return ensureUniqueItemKeys({
    id: local.id,
    name: pick(local.name, remote.name, base?.name),
    prefix: pick(local.prefix, remote.prefix, base?.prefix),
    description: pick(local.description, remote.description, base?.description),
    nextNumber: Math.max(
      pick(local.nextNumber, remote.nextNumber, base?.nextNumber) || 101,
      local.nextNumber || 0,
      remote.nextNumber || 0,
      base?.nextNumber || 0
    ),
    updatedAt: latestIso(local.updatedAt, remote.updatedAt),
    collaborators: mergeEntities(
      local.collaborators,
      remote.collaborators,
      base?.collaborators,
      mergeCollaboratorFields
    ),
    items: mergeEntities(local.items, remote.items, base?.items, mergeWorkItemFields),
  });
}

export function sameWorkspaceData(a: Workspace, b: Workspace): boolean {
  const stripTimestamp = (workspace: Workspace) => {
    const { updatedAt: _ignored, ...rest } = workspace;
    return rest;
  };
  return sameJson(stripTimestamp(a), stripTimestamp(b));
}

export interface SyncUpsert {
  workspace: Workspace;
  /** Version we pulled; the write only applies if Postgres still has it. */
  expectedVersion: number | null;
}

export interface SyncDelete {
  id: string;
  /** Version we pulled; the delete only applies if Postgres still has it. */
  expectedVersion: number | null;
}

export interface SyncPlan {
  /** Local state after the merge. */
  merged: Workspace[];
  mergedMap: Record<string, Workspace>;
  /** Workspaces that must be written to Postgres. */
  upserts: SyncUpsert[];
  /** Workspaces that must be removed from Postgres. */
  deletes: SyncDelete[];
  /** True when the merged result differs from local state. */
  changed: boolean;
}

export function planSync(
  localWorkspaces: Workspace[],
  remoteRows: RemoteWorkspaceRow[],
  baseMap: Record<string, Workspace>
): SyncPlan {
  const localMap = new Map(localWorkspaces.map((workspace) => [workspace.id, workspace]));
  const remoteMap = new Map<string, Workspace>();
  const remoteVersions = new Map<string, number>();
  for (const row of remoteRows) {
    if (!row || !row.data || typeof row.data !== 'object') continue;
    const data = row.data as Workspace;
    if (!Array.isArray(data.items)) continue;
    const id = typeof row.id === 'string' && row.id ? row.id : data.id;
    if (!id) continue;
    remoteMap.set(id, {
      ...data,
      id,
      items: data.items
        .filter((item) => item && typeof item === 'object' && typeof item.id === 'string')
        .map((item) => ({
          ...item,
          comments: Array.isArray(item.comments) ? item.comments : [],
        })),
      collaborators: Array.isArray(data.collaborators) ? data.collaborators : [],
    });
    remoteVersions.set(id, Number(row.version) || 1);
  }

  const ids = new Set<string>([
    ...localMap.keys(),
    ...remoteMap.keys(),
    ...Object.keys(baseMap),
  ]);

  const merged: Workspace[] = [];
  const upserts: SyncUpsert[] = [];
  const deletes: SyncDelete[] = [];

  for (const id of ids) {
    const local = localMap.get(id);
    const remote = remoteMap.get(id);
    const base = baseMap[id];

    if (local && remote) {
      const next = mergeWorkspace(local, remote, base);
      merged.push(next);
      if (!sameWorkspaceData(next, remote)) {
        upserts.push({
          workspace: next,
          expectedVersion: remoteVersions.get(id) ?? 1,
        });
      }
      continue;
    }

    if (local) {
      // Missing remotely: new local workspace, or deleted by another user.
      const deletedRemotely = Boolean(base) && sameWorkspaceData(local, base);
      if (!deletedRemotely) {
        const next = ensureUniqueItemKeys(local);
        merged.push(next);
        upserts.push({ workspace: next, expectedVersion: null });
      }
      continue;
    }

    if (remote) {
      // Missing locally: new remote workspace, or deleted on this device.
      const deletedLocally = Boolean(base) && sameWorkspaceData(remote, base);
      if (deletedLocally) {
        deletes.push({ id, expectedVersion: remoteVersions.get(id) ?? 1 });
      } else {
        merged.push(ensureUniqueItemKeys(remote));
      }
    }
    // Missing on both sides: nothing to keep.
  }

  const mergedMap: Record<string, Workspace> = {};
  for (const workspace of merged) mergedMap[workspace.id] = workspace;

  const changed =
    merged.length !== localWorkspaces.length ||
    merged.some((workspace) => {
      const current = localMap.get(workspace.id);
      return !current || !sameWorkspaceData(workspace, current);
    });

  return { merged, mergedMap, upserts, deletes, changed };
}

/** Stable, non-secret fingerprint used to keep sync bases per database. */
export function connectionFingerprint(connectionString: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < connectionString.length; i += 1) {
    hash ^= connectionString.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${hash.toString(16).padStart(8, '0')}-${connectionString.length}`;
}
