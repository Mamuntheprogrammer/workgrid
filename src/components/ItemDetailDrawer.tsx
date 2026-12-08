import React, { useEffect, useState } from 'react';
import { Send, Trash2, X } from 'lucide-react';
import {
  PRIORITY_ORDER,
  STATUS_ORDER,
  TYPE_OPTIONS,
  WorkItem,
  WorkItemPriority,
  WorkItemStatus,
  WorkItemType,
} from '../types/workflow';

interface ItemDetailDrawerProps {
  item: WorkItem | null;
  assignees: string[];
  currentUserName: string;
  onClose: () => void;
  onUpdateItem: (itemId: string, patch: Partial<WorkItem>) => void;
  onDeleteItem: (itemId: string) => void;
  onAddComment: (itemId: string, text: string) => void;
}

export const ItemDetailDrawer: React.FC<ItemDetailDrawerProps> = ({
  item,
  assignees,
  currentUserName,
  onClose,
  onUpdateItem,
  onDeleteItem,
  onAddComment,
}) => {
  const [commentDraft, setCommentDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
    setCommentDraft('');
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentDraft.trim()) return;
    onAddComment(item.id, commentDraft);
    setCommentDraft('');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/25 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Panel */}
      <aside
        role="dialog"
        aria-label={`Details for ${item.key}`}
        className="relative z-10 w-full max-w-lg bg-white border-l border-slate-200 h-full flex flex-col shadow-xl"
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
            <span className="font-semibold text-slate-900">{item.key}</span>
            <span aria-hidden="true">/</span>
            <span>{item.type}</span>
          </div>
          <div className="flex items-center gap-2">
            {confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteItem(item.id);
                    onClose();
                  }}
                  className="px-2.5 py-1 text-xs font-medium text-white bg-red-600 rounded hover:bg-red-700 transition-colors"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete work item"
                title="Delete work item"
                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Form & Activity */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Title */}
          <div>
            <label htmlFor="drawer-title" className="block text-xs font-medium text-slate-500 mb-1.5">
              Title
            </label>
            <input
              id="drawer-title"
              type="text"
              value={item.title}
              onChange={(e) => onUpdateItem(item.id, { title: e.target.value })}
              className="w-full px-3 py-2 text-base font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Structured Fields Grid */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="drawer-status" className="block text-xs font-medium text-slate-500 mb-1">
                Status
              </label>
              <select
                id="drawer-status"
                value={item.status}
                onChange={(e) =>
                  onUpdateItem(item.id, { status: e.target.value as WorkItemStatus })
                }
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
              >
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="drawer-priority" className="block text-xs font-medium text-slate-500 mb-1">
                Priority
              </label>
              <select
                id="drawer-priority"
                value={item.priority}
                onChange={(e) =>
                  onUpdateItem(item.id, { priority: e.target.value as WorkItemPriority })
                }
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
              >
                {PRIORITY_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="drawer-type" className="block text-xs font-medium text-slate-500 mb-1">
                Type
              </label>
              <select
                id="drawer-type"
                value={item.type}
                onChange={(e) =>
                  onUpdateItem(item.id, { type: e.target.value as WorkItemType })
                }
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
              >
                {TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="drawer-assignee" className="block text-xs font-medium text-slate-500 mb-1">
                Assignee
              </label>
              <input
                id="drawer-assignee"
                list="drawer-assignee-list"
                type="text"
                value={item.assignee}
                onChange={(e) => onUpdateItem(item.id, { assignee: e.target.value })}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
              />
              <datalist id="drawer-assignee-list">
                {assignees.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="drawer-start" className="block text-xs font-medium text-slate-500 mb-1">
                Start Date
              </label>
              <input
                id="drawer-start"
                type="date"
                value={item.startDate}
                onChange={(e) => onUpdateItem(item.id, { startDate: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="drawer-due" className="block text-xs font-medium text-slate-500 mb-1">
                Due Date
              </label>
              <input
                id="drawer-due"
                type="date"
                value={item.dueDate}
                onChange={(e) => onUpdateItem(item.id, { dueDate: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="drawer-hours" className="block text-xs font-medium text-slate-500 mb-1">
                Estimated Hours
              </label>
              <input
                id="drawer-hours"
                type="number"
                min={0}
                max={999}
                value={item.estimateHours}
                onChange={(e) =>
                  onUpdateItem(item.id, {
                    estimateHours: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-1">
                <label htmlFor="drawer-progress">Progress</label>
                <span className="font-mono text-slate-900 tabular-nums">{item.progress}%</span>
              </div>
              <input
                id="drawer-progress"
                type="range"
                min={0}
                max={100}
                step={5}
                value={item.progress}
                onChange={(e) =>
                  onUpdateItem(item.id, { progress: Number(e.target.value) })
                }
                className="w-full mt-2 accent-blue-600 cursor-pointer"
              />
            </div>
          </div>

          {/* Notes / Description */}
          <div>
            <label htmlFor="drawer-notes" className="block text-xs font-medium text-slate-500 mb-1.5">
              Description & Acceptance Notes
            </label>
            <textarea
              id="drawer-notes"
              rows={4}
              value={item.notes}
              onChange={(e) => onUpdateItem(item.id, { notes: e.target.value })}
              placeholder="Add context, links, or checklist details..."
              className="w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-blue-500 resize-y"
            />
          </div>

          {/* Comments Section */}
          <div className="pt-4 border-t border-slate-200">
            <h4 className="text-xs font-semibold text-slate-700 mb-3">
              Comments ({item.comments.length})
            </h4>

            {item.comments.length === 0 ? (
              <p className="text-xs text-slate-400 mb-4">
                No comments yet. Leave a status update or question for your team.
              </p>
            ) : (
              <div className="space-y-3 mb-4">
                {item.comments.map((cm) => (
                  <div
                    key={cm.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-md text-sm"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                      <span className="font-medium text-slate-900">{cm.author}</span>
                      <span className="font-mono tabular-nums">
                        {new Date(cm.createdAt).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-slate-700 text-sm whitespace-pre-wrap">{cm.text}</p>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleCommentSubmit} className="flex gap-2">
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder={`Comment as ${currentUserName}...`}
                className="flex-1 px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={!commentDraft.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40 transition-colors shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Post
              </button>
            </form>
          </div>
        </div>
      </aside>
    </div>
  );
};
