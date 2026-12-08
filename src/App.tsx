import React, { useMemo, useState } from 'react';
import {
  CalendarRange,
  Check,
  Cloud,
  Copy,
  Kanban,
  Menu,
  Plus,
  Search,
  Share2,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { BoardView } from './components/BoardView';
import { ItemDetailDrawer } from './components/ItemDetailDrawer';
import { NewWorkspaceModal } from './components/NewWorkspaceModal';
import { ShareExportModal } from './components/ShareExportModal';
import { SheetView } from './components/SheetView';
import { SyncModal } from './components/SyncModal';
import { TimelineView } from './components/TimelineView';
import { describeSyncStatus, useSync } from './hooks/useSync';
import { useWorkspaces } from './hooks/useWorkspaces';
import {
  PRIORITY_ORDER,
  SortConfig,
  SortField,
  STATUS_ORDER,
  ViewMode,
  WorkItemPriority,
  WorkItemStatus,
  Workspace,
} from './types/workflow';
import { workspaceToTsv } from './utils/shareUtils';

/** Render-only placeholder so hooks stay safe before the first workspace exists. */
const EMPTY_WORKSPACE: Workspace = {
  id: '__empty__',
  name: 'No workspace yet',
  prefix: 'WG',
  description: '',
  nextNumber: 101,
  updatedAt: '',
  collaborators: [],
  items: [],
};

export default function App() {
  const {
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
    addWorkItem,
    updateWorkItem,
    batchUpdateStatus,
    deleteWorkItems,
    appendItems,
    addComment,
    addCollaborator,
    removeCollaborator,
  } = useWorkspaces();

  const sync = useSync({
    workspaces,
    applyWorkspaces: applySyncedWorkspaces,
    currentUserName,
  });

  const [viewMode, setViewMode] = useState<ViewMode>('sheet');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | WorkItemStatus>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | WorkItemPriority>('ALL');
  const [sortConfig, setSortConfig] = useState<SortConfig | null>(null);

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const [isNewWsOpen, setIsNewWsOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [copiedSheetsToast, setCopiedSheetsToast] = useState(false);

  const workspaceView = activeWorkspace ?? EMPTY_WORKSPACE;

  const handleSortChange = (field: SortField) => {
    setSortConfig((prev) => {
      if (!prev || prev.field !== field) {
        return { field, direction: 'asc' };
      }
      if (prev.direction === 'asc') {
        return { field, direction: 'desc' };
      }
      return null;
    });
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = workspaceView.items.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && item.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        item.key.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.assignee.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
      );
    });

    if (sortConfig) {
      const { field, direction } = sortConfig;
      const mult = direction === 'asc' ? 1 : -1;
      list = [...list].sort((a, b) => {
        if (field === 'estimateHours' || field === 'progress') {
          return (a[field] - b[field]) * mult;
        }
        if (field === 'status') {
          return (STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)) * mult;
        }
        if (field === 'priority') {
          return (PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority)) * mult;
        }
        return String(a[field]).localeCompare(String(b[field])) * mult;
      });
    }

    return list;
  }, [workspaceView.items, priorityFilter, searchQuery, sortConfig, statusFilter]);

  const assigneeSuggestions = useMemo(() => {
    const set = new Set<string>();
    workspaceView.collaborators.forEach((c) => set.add(c.name));
    workspaceView.items.forEach((i) => {
      if (i.assignee && i.assignee !== 'Unassigned') set.add(i.assignee);
    });
    return Array.from(set);
  }, [workspaceView]);

  const metrics = useMemo(() => {
    const total = workspaceView.items.length;
    const inProgress = workspaceView.items.filter(
      (i) => i.status === 'In Progress' || i.status === 'In Review'
    ).length;
    const done = workspaceView.items.filter((i) => i.status === 'Done').length;
    const hours = workspaceView.items.reduce(
      (sum, i) => sum + (Number(i.estimateHours) || 0),
      0
    );
    return { total, inProgress, done, hours };
  }, [workspaceView.items]);

  const selectedItem =
    workspaceView.items.find((i) => i.id === selectedItemId) || null;

  const handleQuickCopySheets = async () => {
    try {
      await navigator.clipboard.writeText(workspaceToTsv(workspaceView));
      setCopiedSheetsToast(true);
      setTimeout(() => setCopiedSheetsToast(false), 2000);
    } catch {
      setIsShareOpen(true);
    }
  };

  const handleCreateItemAndOpen = () => {
    const id = addWorkItem({ title: 'Untitled work item' });
    if (id) setSelectedItemId(id);
  };

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setPriorityFilter('ALL');
  };

  const syncDotClass =
    sync.status === 'synced'
      ? 'bg-emerald-500'
      : sync.status === 'syncing'
        ? 'bg-blue-500 animate-pulse'
        : sync.status === 'offline'
          ? 'bg-amber-500'
          : 'bg-slate-400';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-60 shrink-0">
      {/* Brand Zone */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
        <span className="text-base font-bold tracking-tight text-slate-900 font-[family-name:var(--font-display)] whitespace-nowrap shrink-0">
          Workgrid
        </span>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1 text-slate-400 hover:text-slate-900"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Workspaces List */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className="flex items-center justify-between px-2 mb-2">
          <span className="text-xs font-semibold text-slate-500">Workspaces</span>
          <button
            type="button"
            onClick={() => setIsNewWsOpen(true)}
            title="Create workspace"
            aria-label="Create workspace"
            className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <nav className="space-y-1" aria-label="Workspaces">
          {workspaces.map((ws) => {
            const isActive = !isViewingShared && ws.id === workspaceView.id;
            return (
              <div
                key={ws.id}
                className={`group flex items-center justify-between rounded-md transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-blue-700 font-medium'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    selectWorkspace(ws.id);
                    setMobileSidebarOpen(false);
                  }}
                  className="flex-1 flex items-center justify-between px-2.5 py-2 text-left text-sm min-w-0"
                >
                  <span className="truncate">{ws.name}</span>
                  <span className="ml-2 font-mono text-xs text-slate-400 tabular-nums shrink-0">
                    {ws.items.length}
                  </span>
                </button>
                {workspaces.length > 1 && (
                  <button
                    type="button"
                    onClick={() => deleteWorkspace(ws.id)}
                    aria-label={`Delete ${ws.name}`}
                    className="mr-1.5 p-1 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-red-600 rounded transition-opacity"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setIsNewWsOpen(true)}
          className="mt-3 w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          New Workspace
        </button>
      </div>

      {/* Remote Sync Status */}
      <div className="px-3 py-2 border-t border-slate-200">
        <button
          type="button"
          onClick={() => setIsSyncOpen(true)}
          title="Remote sync settings"
          className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
        >
          <Cloud className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${syncDotClass}`} />
          <span className="truncate text-left">
            {describeSyncStatus(sync.status, sync.lastSyncAt)}
          </span>
        </button>
      </div>

      {/* Active User Identity */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/60">
        <label htmlFor="active-user-input" className="block text-[11px] font-medium text-slate-500 mb-1">
          Working as
        </label>
        <input
          id="active-user-input"
          type="text"
          value={currentUserName}
          onChange={(e) => setCurrentUserName(e.target.value)}
          className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-500"
        />
      </div>
    </div>
  );

  if (!activeWorkspace) {
    return (
      <div className="min-h-screen flex bg-slate-50 text-slate-900">
        <aside className="hidden lg:block shrink-0">{sidebarContent}</aside>

        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 px-4 sm:px-6 bg-white border-b border-slate-200 flex items-center lg:hidden">
            <span className="text-sm font-semibold text-slate-900">
              Workgrid
            </span>
          </header>

          <main className="flex-1 grid place-items-center p-6">
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-8 text-center">
              <div className="mx-auto w-12 h-12 rounded-lg bg-blue-50 text-blue-600 grid place-items-center mb-4">
                <Table2 className="w-6 h-6" />
              </div>
              <h1 className="text-lg font-semibold text-slate-900 font-[family-name:var(--font-display)]">
                Your workspace library is empty
              </h1>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                No sample data — start with a blank workspace and add your own
                items, or connect your team&apos;s Supabase database to pull
                shared workspaces.
              </p>
              <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewWsOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  New Workspace
                </button>
                <button
                  type="button"
                  onClick={() => setIsSyncOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <Cloud className="w-4 h-4 text-slate-500" />
                  {sync.isConnected
                    ? describeSyncStatus(sync.status, sync.lastSyncAt)
                    : 'Connect Supabase'}
                </button>
              </div>
              <p className="mt-4 text-[11px] text-slate-400">
                Everything is saved on this device first. Remote sync is optional
                and works offline.
              </p>
            </div>
          </main>
        </div>

        <NewWorkspaceModal
          isOpen={isNewWsOpen}
          onClose={() => setIsNewWsOpen(false)}
          onCreate={createWorkspace}
        />
        <SyncModal
          isOpen={isSyncOpen}
          onClose={() => setIsSyncOpen(false)}
          sync={sync}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0">{sidebarContent}</aside>

      {/* Mobile Sidebar Overlay */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileSidebarOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (Breadcrumbs + Primary Actions) */}
        <header className="h-14 px-4 sm:px-6 bg-white border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open workspace list"
              className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                Workspaces
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-semibold text-slate-900 truncate">
                {activeWorkspace.name}
              </h1>
              <span className="font-mono text-xs text-slate-400 hidden md:inline shrink-0">
                {activeWorkspace.prefix}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsShareOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share
            </button>
            <button
              type="button"
              onClick={handleCreateItemAndOpen}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Item
            </button>
          </div>
        </header>

        {/* Shared Snapshot Banner */}
        {isViewingShared && (
          <div className="px-4 sm:px-6 py-2.5 bg-blue-50 border-b border-blue-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-blue-900 font-medium">
              Viewing shared workspace snapshot — save a copy to persist edits to your workspace library.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={saveSharedCopyToLibrary}
                className="px-3 py-1.5 font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                Save Copy to My Workspaces
              </button>
              <button
                type="button"
                onClick={dismissSharedPreview}
                className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Exit Shared View
              </button>
            </div>
          </div>
        )}

        {/* Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6 space-y-5 max-w-[1600px] w-full mx-auto">
          {/* Workspace Overview & 4-Column Unboxed Metrics */}
          <div className="bg-white border border-slate-200 rounded-lg px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="min-w-0 max-w-2xl">
              <p className="text-sm text-slate-600">
                {activeWorkspace.description ||
                  'Track tasks, sprints, and milestones across spreadsheet, board, and timeline views.'}
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 lg:gap-8 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
              <div>
                <div className="text-xs text-slate-500">Total Items</div>
                <div className="text-lg font-semibold font-mono text-slate-900 tabular-nums">
                  {metrics.total}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Active</div>
                <div className="text-lg font-semibold font-mono text-blue-700 tabular-nums">
                  {metrics.inProgress}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Completed</div>
                <div className="text-lg font-semibold font-mono text-emerald-700 tabular-nums">
                  {metrics.done}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Est. Effort</div>
                <div className="text-lg font-semibold font-mono text-slate-900 tabular-nums">
                  {metrics.hours}h
                </div>
              </div>
            </div>
          </div>

          {/* Workspace Toolbar: View Switcher + Search + Filters + Sheets Copy */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Segmented View Switcher */}
            <div
              role="tablist"
              aria-label="Workflow views"
              className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'sheet'}
                onClick={() => setViewMode('sheet')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'sheet'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                Sheet
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'board'}
                onClick={() => setViewMode('board')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'board'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Kanban className="w-3.5 h-3.5" />
                Board
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'timeline'}
                onClick={() => setViewMode('timeline')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'timeline'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                Timeline
              </button>
            </div>

            {/* Filters & Quick Sheets Copy */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search key, title, assignee..."
                  className="w-full sm:w-56 pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
                />
              </div>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'ALL' | WorkItemStatus)
                }
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-500"
              >
                <option value="ALL">All Statuses</option>
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) =>
                  setPriorityFilter(e.target.value as 'ALL' | WorkItemPriority)
                }
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-500"
              >
                <option value="ALL">All Priorities</option>
                {PRIORITY_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleQuickCopySheets}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedSheetsToast ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied for Sheets
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    Copy for Sheets
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Active Workflow View */}
          {viewMode === 'sheet' && (
            <SheetView
              items={filteredItems}
              totalWorkspaceItems={activeWorkspace.items.length}
              assignees={assigneeSuggestions}
              sortConfig={sortConfig}
              onSortChange={handleSortChange}
              onUpdateItem={updateWorkItem}
              onAddItem={addWorkItem}
              onBatchStatus={batchUpdateStatus}
              onDeleteItems={deleteWorkItems}
              onOpenDetail={(id) => setSelectedItemId(id)}
              onClearFilters={clearFilters}
            />
          )}

          {viewMode === 'board' && (
            <BoardView
              items={filteredItems}
              onUpdateItem={updateWorkItem}
              onAddItem={addWorkItem}
              onOpenDetail={(id) => setSelectedItemId(id)}
            />
          )}

          {viewMode === 'timeline' && (
            <TimelineView
              items={filteredItems}
              onUpdateItem={updateWorkItem}
              onOpenDetail={(id) => setSelectedItemId(id)}
              onAddItem={handleCreateItemAndOpen}
            />
          )}
        </main>
      </div>

      {/* Item Detail Slide-Over Drawer */}
      <ItemDetailDrawer
        item={selectedItem}
        assignees={assigneeSuggestions}
        currentUserName={currentUserName}
        onClose={() => setSelectedItemId(null)}
        onUpdateItem={updateWorkItem}
        onDeleteItem={(id) => deleteWorkItems([id])}
        onAddComment={addComment}
      />

      {/* Share & Sheets/CSV Modal */}
      <ShareExportModal
        isOpen={isShareOpen}
        workspace={activeWorkspace}
        onClose={() => setIsShareOpen(false)}
        onAddCollaborator={addCollaborator}
        onRemoveCollaborator={removeCollaborator}
        onImportItems={appendItems}
      />

      {/* New Workspace Modal */}
      <NewWorkspaceModal
        isOpen={isNewWsOpen}
        onClose={() => setIsNewWsOpen(false)}
        onCreate={createWorkspace}
      />

      {/* Remote Sync Modal */}
      <SyncModal
        isOpen={isSyncOpen}
        onClose={() => setIsSyncOpen(false)}
        sync={sync}
      />
    </div>
  );
}
