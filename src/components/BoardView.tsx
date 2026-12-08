import React, { useState } from 'react';
import { MessageSquare, Plus } from 'lucide-react';
import {
  STATUS_ORDER,
  WorkItem,
  WorkItemPriority,
  WorkItemStatus,
} from '../types/workflow';
import { formatShortDate } from '../utils/shareUtils';

interface BoardViewProps {
  items: WorkItem[];
  onUpdateItem: (itemId: string, patch: Partial<WorkItem>) => void;
  onAddItem: (partial?: Partial<Omit<WorkItem, 'id' | 'key'>>) => void;
  onOpenDetail: (itemId: string) => void;
}

const PRIORITY_STYLE: Record<WorkItemPriority, string> = {
  Low: 'text-slate-500',
  Medium: 'text-slate-700',
  High: 'text-amber-700 font-medium',
  Urgent: 'text-red-600 font-semibold',
};

const COLUMN_HEADER_ACCENT: Record<WorkItemStatus, string> = {
  Backlog: 'text-slate-700',
  'In Progress': 'text-blue-700',
  'In Review': 'text-amber-700',
  Done: 'text-emerald-700',
};

export const BoardView: React.FC<BoardViewProps> = ({
  items,
  onUpdateItem,
  onAddItem,
  onOpenDetail,
}) => {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<WorkItemStatus | null>(null);
  const [addingColumn, setAddingColumn] = useState<WorkItemStatus | null>(null);
  const [newTitle, setNewTitle] = useState('');

  const handleColumnAdd = (e: React.FormEvent, status: WorkItemStatus) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAddItem({ title: trimmed, status });
    setNewTitle('');
    setAddingColumn(null);
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
      {STATUS_ORDER.map((status) => {
        const columnItems = items.filter((item) => item.status === status);
        const totalHours = columnItems.reduce(
          (sum, item) => sum + (Number(item.estimateHours) || 0),
          0
        );
        const isOver = dragOverStatus === status;

        return (
          <section
            key={status}
            onDragOver={(e) => {
              e.preventDefault();
              if (dragOverStatus !== status) setDragOverStatus(status);
            }}
            onDragLeave={() => setDragOverStatus(null)}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData('text/plain') || draggedId;
              if (id) {
                onUpdateItem(id, { status });
              }
              setDraggedId(null);
              setDragOverStatus(null);
            }}
            className={`flex flex-col rounded-lg border transition-colors min-h-[420px] ${
              isOver
                ? 'bg-blue-50/60 border-blue-400'
                : 'bg-slate-100/70 border-slate-200'
            }`}
          >
            {/* Column Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-white rounded-t-lg">
              <div className="flex items-center gap-2 min-w-0">
                <h3
                  className={`text-sm font-semibold truncate ${COLUMN_HEADER_ACCENT[status]}`}
                >
                  {status}
                </h3>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  {columnItems.length}
                </span>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
                {totalHours}h
              </span>
            </div>

            {/* Cards List */}
            <div className="p-3 flex flex-col gap-2.5 flex-1">
              {columnItems.length === 0 ? (
                <div className="py-10 px-4 text-center border border-dashed border-slate-300 rounded-md text-xs text-slate-400">
                  Drop items here or create a new card below
                </div>
              ) : (
                columnItems.map((item) => (
                  <article
                    key={item.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggedId(item.id);
                      e.dataTransfer.setData('text/plain', item.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setDragOverStatus(null);
                    }}
                    className={`group bg-white border border-slate-200 rounded-md p-3.5 hover:border-slate-300 transition-colors cursor-grab active:cursor-grabbing ${
                      draggedId === item.id ? 'opacity-50' : ''
                    }`}
                  >
                    {/* Quiet 1-line kicker + priority */}
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums truncate">
                        {item.key} · {item.type}
                      </span>
                      <span className={`shrink-0 ${PRIORITY_STYLE[item.priority]}`}>
                        {item.priority}
                      </span>
                    </div>

                    {/* Primary Card Title */}
                    <button
                      type="button"
                      onClick={() => onOpenDetail(item.id)}
                      className="mt-1.5 text-left text-sm font-medium text-slate-900 hover:text-blue-600 transition-colors line-clamp-2 w-full"
                    >
                      {item.title}
                    </button>

                    {/* Progress bar */}
                    <div className="mt-3 flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-slate-100 rounded-sm overflow-hidden">
                        <div
                          className={`h-full ${
                            item.progress >= 100 ? 'bg-emerald-600' : 'bg-blue-600'
                          }`}
                          style={{
                            width: `${Math.min(100, Math.max(0, item.progress))}%`,
                          }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {item.progress}%
                      </span>
                    </div>

                    {/* Unboxed Metadata & Accessible Status Move */}
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="truncate text-slate-700">{item.assignee}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums whitespace-nowrap">
                          {formatShortDate(item.dueDate)}
                        </span>
                        {item.comments.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <MessageSquare className="w-3 h-3" />
                              {item.comments.length}
                            </span>
                          </>
                        )}
                      </div>

                      <select
                        aria-label={`Change status for ${item.key}`}
                        value={item.status}
                        onChange={(e) =>
                          onUpdateItem(item.id, {
                            status: e.target.value as WorkItemStatus,
                          })
                        }
                        className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 hover:border-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer shrink-0"
                      >
                        {STATUS_ORDER.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </article>
                ))
              )}

              {/* Column Quick Add */}
              {addingColumn === status ? (
                <form
                  onSubmit={(e) => handleColumnAdd(e, status)}
                  className="bg-white border border-blue-300 rounded-md p-2.5 flex flex-col gap-2"
                >
                  <input
                    autoFocus
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Enter work item title..."
                    className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAddingColumn(null);
                        setNewTitle('');
                      }}
                      className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!newTitle.trim()}
                      className="px-3 py-1 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 disabled:opacity-40 transition-colors"
                    >
                      Add
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAddingColumn(status);
                    setNewTitle('');
                  }}
                  className="mt-1 flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add item
                </button>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};
