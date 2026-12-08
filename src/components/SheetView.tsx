import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  PanelRightOpen,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  PRIORITY_ORDER,
  SortConfig,
  SortField,
  STATUS_ORDER,
  TYPE_OPTIONS,
  WorkItem,
  WorkItemPriority,
  WorkItemStatus,
  WorkItemType,
} from '../types/workflow';

interface SheetViewProps {
  items: WorkItem[];
  totalWorkspaceItems: number;
  assignees: string[];
  sortConfig: SortConfig | null;
  onSortChange: (field: SortField) => void;
  onUpdateItem: (itemId: string, patch: Partial<WorkItem>) => void;
  onAddItem: (partial?: Partial<Omit<WorkItem, 'id' | 'key'>>) => void;
  onBatchStatus: (itemIds: string[], status: WorkItemStatus) => void;
  onDeleteItems: (itemIds: string[]) => void;
  onOpenDetail: (itemId: string) => void;
  onClearFilters: () => void;
}

const STATUS_TEXT_CLASS: Record<WorkItemStatus, string> = {
  Backlog: 'text-slate-600',
  'In Progress': 'text-blue-700 font-medium',
  'In Review': 'text-amber-700 font-medium',
  Done: 'text-emerald-700 font-medium',
};

const PRIORITY_TEXT_CLASS: Record<WorkItemPriority, string> = {
  Low: 'text-slate-500',
  Medium: 'text-slate-700',
  High: 'text-amber-700 font-medium',
  Urgent: 'text-red-600 font-semibold',
};

export const SheetView: React.FC<SheetViewProps> = ({
  items,
  totalWorkspaceItems,
  assignees,
  sortConfig,
  onSortChange,
  onUpdateItem,
  onAddItem,
  onBatchStatus,
  onDeleteItems,
  onOpenDetail,
  onClearFilters,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [quickTitle, setQuickTitle] = useState('');
  const [editingCell, setEditingCell] = useState<{
    id: string;
    field: 'title' | 'assignee' | 'estimateHours' | 'progress';
  } | null>(null);
  const [draftValue, setDraftValue] = useState('');

  const allSelected = items.length > 0 && selectedIds.length === items.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((i) => i.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const startEditing = (
    item: WorkItem,
    field: 'title' | 'assignee' | 'estimateHours' | 'progress'
  ) => {
    setEditingCell({ id: item.id, field });
    setDraftValue(String(item[field] ?? ''));
  };

  const commitEdit = (item: WorkItem) => {
    if (!editingCell) return;
    const { field } = editingCell;
    if (field === 'title') {
      const trimmed = draftValue.trim();
      if (trimmed && trimmed !== item.title) {
        onUpdateItem(item.id, { title: trimmed });
      }
    } else if (field === 'assignee') {
      const trimmed = draftValue.trim() || 'Unassigned';
      if (trimmed !== item.assignee) {
        onUpdateItem(item.id, { assignee: trimmed });
      }
    } else if (field === 'estimateHours') {
      const parsed = Math.max(0, Math.min(999, Number(draftValue) || 0));
      if (parsed !== item.estimateHours) {
        onUpdateItem(item.id, { estimateHours: parsed });
      }
    } else if (field === 'progress') {
      const parsed = Math.max(0, Math.min(100, Math.round(Number(draftValue) || 0)));
      if (parsed !== item.progress) {
        onUpdateItem(item.id, { progress: parsed });
      }
    }
    setEditingCell(null);
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    onAddItem({ title: trimmed });
    setQuickTitle('');
  };

  const summary = useMemo(() => {
    const totalHours = items.reduce((acc, i) => acc + (Number(i.estimateHours) || 0), 0);
    const avgProgress =
      items.length > 0
        ? Math.round(items.reduce((acc, i) => acc + (Number(i.progress) || 0), 0) / items.length)
        : 0;
    const doneCount = items.filter((i) => i.status === 'Done').length;
    return { totalHours, avgProgress, doneCount };
  }, [items]);

  const renderSortIcon = (field: SortField) => {
    if (!sortConfig || sortConfig.field !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />;
    }
    return sortConfig.direction === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-600" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-600" />
    );
  };

  const headers: { label: string; field: SortField; width: string; align?: 'right' }[] = [
    { label: 'Key', field: 'key', width: 'w-24' },
    { label: 'Work Item', field: 'title', width: 'min-w-[260px]' },
    { label: 'Type', field: 'type', width: 'w-28' },
    { label: 'Status', field: 'status', width: 'w-32' },
    { label: 'Priority', field: 'priority', width: 'w-28' },
    { label: 'Assignee', field: 'assignee', width: 'w-36' },
    { label: 'Start Date', field: 'startDate', width: 'w-34' },
    { label: 'Due Date', field: 'dueDate', width: 'w-34' },
    { label: 'Hours', field: 'estimateHours', width: 'w-22', align: 'right' },
    { label: 'Progress', field: 'progress', width: 'w-26', align: 'right' },
  ];

  if (items.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
        <h3 className="text-base font-semibold text-slate-900">
          {totalWorkspaceItems === 0 ? 'No work items in this workspace' : 'No matching rows'}
        </h3>
        <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">
          {totalWorkspaceItems === 0
            ? 'Add your first task, milestone, or bug to start tracking progress across sheet, board, and timeline views.'
            : 'No items match your active search or status filter.'}
        </p>
        <div className="mt-5 flex items-center justify-center gap-3">
          {totalWorkspaceItems === 0 ? (
            <button
              type="button"
              onClick={() => onAddItem({ title: 'Initial project kickoff' })}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add First Item
            </button>
          ) : (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Batch selection toolbar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-2.5 bg-blue-50 border-b border-blue-200 text-sm">
          <span className="font-medium text-slate-900 tabular-nums">
            {selectedIds.length} row{selectedIds.length > 1 ? 's' : ''} selected
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600 mr-1">Move to:</span>
            {STATUS_ORDER.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  onBatchStatus(selectedIds, status);
                  setSelectedIds([]);
                }}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:border-blue-400 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                {status}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                onDeleteItems(selectedIds);
                setSelectedIds([]);
              }}
              className="ml-2 inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 bg-white border border-red-200 rounded hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          </div>
        </div>
      )}

      {/* Spreadsheet Grid */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
              <th className="w-10 px-3 py-2.5 border-r border-slate-200 text-center">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  aria-label="Select all rows"
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
              </th>
              <th className="w-10 px-2 py-2.5 border-r border-slate-200 text-center font-mono text-slate-400">
                #
              </th>
              {headers.map((col) => (
                <th
                  key={col.field}
                  className={`${col.width} px-3 py-2.5 border-r border-slate-200 last:border-r-0 select-none`}
                >
                  <button
                    type="button"
                    onClick={() => onSortChange(col.field)}
                    className={`group w-full flex items-center gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap ${
                      col.align === 'right' ? 'justify-end' : 'justify-between'
                    }`}
                  >
                    <span>{col.label}</span>
                    {renderSortIcon(col.field)}
                  </button>
                </th>
              ))}
              <th className="w-12 px-2 py-2.5 text-center">Open</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200">
            {items.map((item, idx) => {
              const isSelected = selectedIds.includes(item.id);
              const isEditingTitle =
                editingCell?.id === item.id && editingCell.field === 'title';
              const isEditingAssignee =
                editingCell?.id === item.id && editingCell.field === 'assignee';
              const isEditingHours =
                editingCell?.id === item.id && editingCell.field === 'estimateHours';
              const isEditingProgress =
                editingCell?.id === item.id && editingCell.field === 'progress';

              return (
                <tr
                  key={item.id}
                  className={`h-10 transition-colors ${
                    isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <td className="px-3 border-r border-slate-200 text-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectOne(item.id)}
                      aria-label={`Select ${item.key}`}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </td>

                  <td className="px-2 border-r border-slate-200 text-center font-mono text-xs text-slate-400 tabular-nums">
                    {idx + 1}
                  </td>

                  <td className="px-3 border-r border-slate-200 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {item.key}
                  </td>

                  {/* Title Cell */}
                  <td
                    className="px-3 border-r border-slate-200 text-slate-900 cursor-text"
                    onClick={() => !isEditingTitle && startEditing(item, 'title')}
                  >
                    {isEditingTitle ? (
                      <input
                        autoFocus
                        type="text"
                        value={draftValue}
                        onChange={(e) => setDraftValue(e.target.value)}
                        onBlur={() => commitEdit(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitEdit(item);
                          if (e.key === 'Escape') setEditingCell(null);
                        }}
                        className="w-full px-1.5 py-1 text-sm bg-white border border-blue-500 rounded focus:outline-none"
                      />
                    ) : (
                      <div className="truncate max-w-[340px]" title={item.title}>
                        {item.title}
                      </div>
                    )}
                  </td>

                  {/* Type Cell */}
                  <td className="px-2 border-r border-slate-200">
                    <select
                      aria-label={`Type for ${item.key}`}
                      value={item.type}
                      onChange={(e) =>
                        onUpdateItem(item.id, { type: e.target.value as WorkItemType })
                      }
                      className="w-full bg-transparent text-xs text-slate-700 py-1 px-1 rounded hover:bg-slate-100 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                    >
                      {TYPE_OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </td>

                  {/* Status Cell */}
                  <td className="px-2 border-r border-slate-200">
                    <select
                      aria-label={`Status for ${item.key}`}
                      value={item.status}
                      onChange={(e) =>
                        onUpdateItem(item.id, { status: e.target.value as WorkItemStatus })
                      }
                      className={`w-full bg-transparent text-xs py-1 px-1 rounded hover:bg-slate-100 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer ${STATUS_TEXT_CLASS[item.status]}`}
                    >
                      {STATUS_ORDER.map((s) => (
                        <option key={s} value={s} className="text-slate-900 font-normal">
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>

                  {/* Priority Cell */}
                  <td className="px-2 border-r border-slate-200">
                    <select
                      aria-label={`Priority for ${item.key}`}
                      value={item.priority}
                      onChange={(e) =>
                        onUpdateItem(item.id, {
                          priority: e.target.value as WorkItemPriority,
                        })
                      }
                      className={`w-full bg-transparent text-xs py-1 px-1 rounded hover:bg-slate-100 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer ${PRIORITY_TEXT_CLASS[item.priority]}`}
                    >
                      {PRIORITY_ORDER.map((p) => (
                        <option key={p} value={p} className="text-slate-900 font-normal">
                          {p}
                        </option>
                      ))}
                    </select>
                  </td>

                  {/* Assignee Cell */}
                  <td
                    className="px-3 border-r border-slate-200 text-slate-700 cursor-text"
                    onClick={() => !isEditingAssignee && startEditing(item, 'assignee')}
                  >
                    {isEditingAssignee ? (
                      <input
                        autoFocus
                        list="workgrid-assignees"
                        type="text"
                        value={draftValue}
                        onChange={(e) => setDraftValue(e.target.value)}
                        onBlur={() => commitEdit(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitEdit(item);
                          if (e.key === 'Escape') setEditingCell(null);
                        }}
                        className="w-full px-1.5 py-1 text-xs bg-white border border-blue-500 rounded focus:outline-none"
                      />
                    ) : (
                      <div className="truncate text-xs">{item.assignee}</div>
                    )}
                  </td>

                  {/* Start Date */}
                  <td className="px-2 border-r border-slate-200">
                    <input
                      type="date"
                      aria-label={`Start date for ${item.key}`}
                      value={item.startDate}
                      onChange={(e) =>
                        onUpdateItem(item.id, { startDate: e.target.value })
                      }
                      className="w-full bg-transparent font-mono text-xs text-slate-600 tabular-nums py-1 px-1 rounded hover:bg-slate-100 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </td>

                  {/* Due Date */}
                  <td className="px-2 border-r border-slate-200">
                    <input
                      type="date"
                      aria-label={`Due date for ${item.key}`}
                      value={item.dueDate}
                      onChange={(e) =>
                        onUpdateItem(item.id, { dueDate: e.target.value })
                      }
                      className="w-full bg-transparent font-mono text-xs text-slate-600 tabular-nums py-1 px-1 rounded hover:bg-slate-100 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </td>

                  {/* Est. Hours */}
                  <td
                    className="px-3 border-r border-slate-200 text-right font-mono text-xs text-slate-700 tabular-nums cursor-text"
                    onClick={() => !isEditingHours && startEditing(item, 'estimateHours')}
                  >
                    {isEditingHours ? (
                      <input
                        autoFocus
                        type="number"
                        min={0}
                        max={999}
                        value={draftValue}
                        onChange={(e) => setDraftValue(e.target.value)}
                        onBlur={() => commitEdit(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitEdit(item);
                          if (e.key === 'Escape') setEditingCell(null);
                        }}
                        className="w-16 px-1.5 py-1 text-right text-xs bg-white border border-blue-500 rounded focus:outline-none"
                      />
                    ) : (
                      <span>{item.estimateHours}h</span>
                    )}
                  </td>

                  {/* Progress % */}
                  <td
                    className="px-3 border-r border-slate-200 text-right font-mono text-xs text-slate-700 tabular-nums cursor-text"
                    onClick={() => !isEditingProgress && startEditing(item, 'progress')}
                  >
                    {isEditingProgress ? (
                      <input
                        autoFocus
                        type="number"
                        min={0}
                        max={100}
                        value={draftValue}
                        onChange={(e) => setDraftValue(e.target.value)}
                        onBlur={() => commitEdit(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitEdit(item);
                          if (e.key === 'Escape') setEditingCell(null);
                        }}
                        className="w-16 px-1.5 py-1 text-right text-xs bg-white border border-blue-500 rounded focus:outline-none"
                      />
                    ) : (
                      <div className="flex items-center justify-end gap-2">
                        <div className="w-10 h-1.5 bg-slate-100 rounded-sm overflow-hidden">
                          <div
                            className={`h-full ${
                              item.progress >= 100 ? 'bg-emerald-600' : 'bg-blue-600'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, item.progress))}%` }}
                          />
                        </div>
                        <span>{item.progress}%</span>
                      </div>
                    )}
                  </td>

                  <td className="px-2 text-center">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(item.id)}
                      title={`Open ${item.key} details`}
                      aria-label={`Open ${item.key} details`}
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                    >
                      <PanelRightOpen className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>

          {/* Summary Row */}
          <tfoot>
            <tr className="bg-slate-50 border-t border-slate-200 text-xs font-medium text-slate-700">
              <td colSpan={2} className="px-3 py-2.5 border-r border-slate-200 text-slate-500">
                Sum
              </td>
              <td className="px-3 py-2.5 border-r border-slate-200 font-mono tabular-nums">
                {items.length} items
              </td>
              <td colSpan={7} className="px-3 py-2.5 border-r border-slate-200 text-slate-500">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  {summary.doneCount} of {items.length} completed
                </span>
              </td>
              <td className="px-3 py-2.5 border-r border-slate-200 text-right font-mono tabular-nums text-slate-900">
                {summary.totalHours}h
              </td>
              <td className="px-3 py-2.5 border-r border-slate-200 text-right font-mono tabular-nums text-slate-900">
                {summary.avgProgress}%
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Datalist for Assignee autocomplete */}
      <datalist id="workgrid-assignees">
        {assignees.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Inline Quick-Add Row (Sheets style) */}
      <form
        onSubmit={handleQuickAdd}
        className="flex items-center gap-3 px-4 py-2.5 bg-white border-t border-slate-200"
      >
        <Plus className="w-4 h-4 text-slate-400 shrink-0" />
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Add a new row — type item title and press Enter..."
          className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
        />
        <button
          type="submit"
          disabled={!quickTitle.trim()}
          className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded hover:bg-blue-100 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
        >
          Add Row
        </button>
      </form>
    </div>
  );
};
