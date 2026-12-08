import { useCallback, useEffect, useState } from 'react';
import {
  Collaborator,
  WorkItem,
  WorkItemStatus,
  Workspace,
} from '../types/workflow';
import { addDaysIso, decodeShareHash, todayIso } from '../utils/shareUtils';

const STORAGE_WORKSPACES_KEY = 'workgrid_workspaces_v1';
const STORAGE_ACTIVE_ID_KEY = 'workgrid_active_workspace_v1';
const STORAGE_USER_NAME_KEY = 'workgrid_user_name_v1';

function loadStoredWorkspaces(): Workspace[] {
  try {
    const raw = localStorage.getItem(STORAGE_WORKSPACES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useWorkspaces() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>(loadStoredWorkspaces);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_ACTIVE_ID_KEY) || '';
    } catch {
      return '';
    }
  });

  const [sharedPreview, setSharedPreview] = useState<Workspace | null>(() =>
    decodeShareHash(window.location.hash)
  );

  const [currentUserName, setCurrentUserName] = useState<string>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_USER_NAME_KEY);
      if (stored) return stored;
    } catch {
      // ignore
    }
    const osName = window.workgridDesktop?.osUserName || '';
    if (osName) {
      return osName.charAt(0).toUpperCase() + osName.slice(1);
    }
    return 'Me';
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_WORKSPACES_KEY, JSON.stringify(workspaces));
    } catch {
      // ignore quota issues
    }
  }, [workspaces]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_ID_KEY, activeWorkspaceId);
    } catch {
      // ignore
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_USER_NAME_KEY, currentUserName);
    } catch {
      // ignore
    }
  }, [currentUserName]);

  useEffect(() => {
    const onHashChange = () => {
      const decoded = decodeShareHash(window.location.hash);
      setSharedPreview(decoded);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const activeWorkspace: Workspace | null =
    sharedPreview ||
    workspaces.find((w) => w.id === activeWorkspaceId) ||
    workspaces[0] ||
    null;

  const isViewingShared = Boolean(sharedPreview);

  const updateActiveWorkspace = useCallback(
    (updater: (ws: Workspace) => Workspace) => {
      if (sharedPreview) {
        setSharedPreview((prev) =>
          prev ? { ...updater(prev), updatedAt: new Date().toISOString() } : null
        );
        return;
      }
      if (!activeWorkspace) return;
      setWorkspaces((prev) =>
        prev.map((ws) =>
          ws.id === activeWorkspace.id
            ? { ...updater(ws), updatedAt: new Date().toISOString() }
            : ws
        )
      );
    },
    [activeWorkspace?.id, sharedPreview]
  );

  const selectWorkspace = useCallback((id: string) => {
    if (window.location.hash.startsWith('#share=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      setSharedPreview(null);
    }
    setActiveWorkspaceId(id);
  }, []);

  /**
   * Replaces the whole workspace library with a merged state coming from
   * remote sync. Keeps the active workspace selected when possible and makes
   * sure the app always has at least one workspace to render.
   */
  const applySyncedWorkspaces = useCallback(
    (next: Workspace[]) => {
      if (!Array.isArray(next)) return;

      if (next.length === 0) {
        const fallback: Workspace = {
          id: `ws-${Date.now()}`,
          name: 'My Workspace',
          prefix: 'WG',
          description: '',
          nextNumber: 101,
          updatedAt: new Date().toISOString(),
          collaborators: [{ id: `c-${Date.now()}`, name: currentUserName, role: 'Owner' }],
          items: [],
        };
        setWorkspaces([fallback]);
        setActiveWorkspaceId(fallback.id);
        return;
      }

      setWorkspaces(next);
      setActiveWorkspaceId((prev) =>
        next.some((workspace) => workspace.id === prev) ? prev : next[0].id
      );
    },
    [currentUserName]
  );

  const saveSharedCopyToLibrary = useCallback(() => {
    if (!sharedPreview) return;
    const copyId = `ws-${Date.now()}`;
    const copied: Workspace = {
      ...sharedPreview,
      id: copyId,
      name: `${sharedPreview.name} (Copy)`,
      updatedAt: new Date().toISOString(),
    };
    setWorkspaces((prev) => [copied, ...prev]);
    setActiveWorkspaceId(copyId);
    setSharedPreview(null);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }, [sharedPreview]);

  const dismissSharedPreview = useCallback(() => {
    setSharedPreview(null);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }, []);

  const createWorkspace = useCallback((name: string, prefix: string, description: string) => {
    const cleanPrefix = (prefix || 'WF')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6) || 'WF';
    const newWs: Workspace = {
      id: `ws-${Date.now()}`,
      name: name.trim() || 'Untitled Workspace',
      prefix: cleanPrefix,
      description: description.trim(),
      nextNumber: 101,
      updatedAt: new Date().toISOString(),
      collaborators: [{ id: `c-${Date.now()}`, name: currentUserName, role: 'Owner' }],
      items: [],
    };
    setWorkspaces((prev) => [...prev, newWs]);
    setActiveWorkspaceId(newWs.id);
  }, [currentUserName]);

  const deleteWorkspace = useCallback(
    (id: string) => {
      setWorkspaces((prev) => {
        if (prev.length <= 1) return prev;
        const remaining = prev.filter((w) => w.id !== id);
        if (activeWorkspaceId === id && remaining[0]) {
          setActiveWorkspaceId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeWorkspaceId]
  );

  const addWorkItem = useCallback(
    (partial?: Partial<Omit<WorkItem, 'id' | 'key'>>) => {
      const start = partial?.startDate || todayIso();
      const due = partial?.dueDate || addDaysIso(start, 5);
      const status: WorkItemStatus = partial?.status || 'Backlog';
      let createdId = '';

      updateActiveWorkspace((ws) => {
        const num = ws.nextNumber || 101;
        createdId = `item-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const newItem: WorkItem = {
          id: createdId,
          key: `${ws.prefix}-${num}`,
          title: partial?.title?.trim() || 'New work item',
          type: partial?.type || 'Task',
          status,
          priority: partial?.priority || 'Medium',
          assignee: partial?.assignee || currentUserName,
          startDate: start,
          dueDate: due,
          estimateHours: partial?.estimateHours ?? 8,
          progress: partial?.progress ?? (status === 'Done' ? 100 : 0),
          notes: partial?.notes || '',
          comments: [],
        };
        return {
          ...ws,
          nextNumber: num + 1,
          items: [...ws.items, newItem],
        };
      });

      return createdId;
    },
    [currentUserName, updateActiveWorkspace]
  );

  const updateWorkItem = useCallback(
    (itemId: string, patch: Partial<WorkItem>) => {
      updateActiveWorkspace((ws) => ({
        ...ws,
        items: ws.items.map((item) => {
          if (item.id !== itemId) return item;
          const next = { ...item, ...patch };
          // Keep startDate <= dueDate sanity
          if (patch.startDate && next.dueDate < patch.startDate) {
            next.dueDate = patch.startDate;
          }
          if (patch.dueDate && patch.dueDate < next.startDate) {
            next.startDate = patch.dueDate;
          }
          if (patch.status === 'Done' && patch.progress === undefined && item.progress < 100) {
            next.progress = 100;
          }
          return next;
        }),
      }));
    },
    [updateActiveWorkspace]
  );

  const batchUpdateStatus = useCallback(
    (itemIds: string[], status: WorkItemStatus) => {
      const set = new Set(itemIds);
      updateActiveWorkspace((ws) => ({
        ...ws,
        items: ws.items.map((item) =>
          set.has(item.id)
            ? {
                ...item,
                status,
                progress: status === 'Done' ? 100 : item.progress,
              }
            : item
        ),
      }));
    },
    [updateActiveWorkspace]
  );

  const deleteWorkItems = useCallback(
    (itemIds: string[]) => {
      const set = new Set(itemIds);
      updateActiveWorkspace((ws) => ({
        ...ws,
        items: ws.items.filter((item) => !set.has(item.id)),
      }));
    },
    [updateActiveWorkspace]
  );

  const appendItems = useCallback(
    (items: WorkItem[]) => {
      if (items.length === 0) return;
      updateActiveWorkspace((ws) => ({
        ...ws,
        nextNumber: ws.nextNumber + items.length,
        items: [...ws.items, ...items],
      }));
    },
    [updateActiveWorkspace]
  );

  const addComment = useCallback(
    (itemId: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      updateActiveWorkspace((ws) => ({
        ...ws,
        items: ws.items.map((item) =>
          item.id === itemId
            ? {
                ...item,
                comments: [
                  ...item.comments,
                  {
                    id: `cm-${Date.now()}`,
                    author: currentUserName,
                    text: trimmed,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }
            : item
        ),
      }));
    },
    [currentUserName, updateActiveWorkspace]
  );

  const addCollaborator = useCallback(
    (name: string, role: Collaborator['role'], email?: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      updateActiveWorkspace((ws) => ({
        ...ws,
        collaborators: [
          ...ws.collaborators,
          {
            id: `c-${Date.now()}`,
            name: trimmed,
            role,
            email: email?.trim() || undefined,
          },
        ],
      }));
    },
    [updateActiveWorkspace]
  );

  const removeCollaborator = useCallback(
    (collaboratorId: string) => {
      updateActiveWorkspace((ws) => ({
        ...ws,
        collaborators: ws.collaborators.filter((c) => c.id !== collaboratorId),
      }));
    },
    [updateActiveWorkspace]
  );

  return {
    workspaces,
    activeWorkspace,
    isViewingShared,
    currentUserName,
    setCurrentUserName,
    selectWorkspace,
    applySyncedWorkspaces,
    saveSharedCopyToLibrary,
    dismissSharedPreview,
    createWorkspace,
    deleteWorkspace,
    updateActiveWorkspace,
    addWorkItem,
    updateWorkItem,
    batchUpdateStatus,
    deleteWorkItems,
    appendItems,
    addComment,
    addCollaborator,
    removeCollaborator,
  };
}
