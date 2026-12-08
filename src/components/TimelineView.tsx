import React, { useMemo, useRef } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Diamond } from 'lucide-react';
import { WorkItem } from '../types/workflow';
import { addDaysIso, daysBetween, formatShortDate, todayIso } from '../utils/shareUtils';

interface TimelineViewProps {
  items: WorkItem[];
  onUpdateItem: (itemId: string, patch: Partial<WorkItem>) => void;
  onOpenDetail: (itemId: string) => void;
  onAddItem: () => void;
}

const DAY_WIDTH = 36;

export const TimelineView: React.FC<TimelineViewProps> = ({
  items,
  onUpdateItem,
  onOpenDetail,
  onAddItem,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const today = todayIso();

  const { startIso, days } = useMemo(() => {
    if (items.length === 0) {
      const s = addDaysIso(today, -5);
      const list = Array.from({ length: 28 }, (_, i) => addDaysIso(s, i));
      return { startIso: s, days: list };
    }
    let minDate = items[0].startDate || today;
    let maxDate = items[0].dueDate || today;
    for (const item of items) {
      if (item.startDate && item.startDate < minDate) minDate = item.startDate;
      if (item.dueDate && item.dueDate > maxDate) maxDate = item.dueDate;
    }
    if (today < minDate) minDate = today;
    if (today > maxDate) maxDate = today;

    const paddedStart = addDaysIso(minDate, -4);
    const span = Math.max(24, daysBetween(paddedStart, maxDate) + 6);
    const list = Array.from({ length: span }, (_, i) => addDaysIso(paddedStart, i));
    return { startIso: paddedStart, days: list };
  }, [items, today]);

  const todayOffset = daysBetween(startIso, today);

  const scrollToToday = () => {
    if (!scrollRef.current) return;
    const x = Math.max(0, todayOffset * DAY_WIDTH - 220);
    scrollRef.current.scrollTo({ left: x, behavior: 'smooth' });
  };

  if (items.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
        <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
        <h3 className="mt-3 text-base font-semibold text-slate-900">
          No scheduled items to display
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          Add work items with start and due dates to visualize your project timeline.
        </p>
        <button
          type="button"
          onClick={onAddItem}
          className="mt-5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors"
        >
          Add Work Item
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
      {/* Timeline toolbar */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 bg-slate-50 text-xs">
        <div className="flex items-center gap-4 text-slate-600">
          <span>
            Range:{' '}
            <strong className="font-mono font-medium text-slate-900">
              {formatShortDate(days[0])} — {formatShortDate(days[days.length - 1])}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>Click any bar to edit dates, hours, or notes</span>
        </div>
        <button
          type="button"
          onClick={scrollToToday}
          className="px-2.5 py-1 font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
        >
          Jump to Today
        </button>
      </div>

      {/* Split Gantt Grid */}
      <div className="flex overflow-hidden">
        {/* Left fixed task hierarchy column */}
        <div className="w-72 md:w-80 shrink-0 border-r border-slate-200 bg-white">
          <div className="h-11 px-3 flex items-center justify-between border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
            <span>Work Package</span>
            <span>Schedule</span>
          </div>
          <div className="divide-y divide-slate-200">
            {items.map((item) => (
              <div
                key={item.id}
                className="h-11 px-3 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenDetail(item.id)}
                  className="text-left min-w-0 flex-1 group"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                      {item.key}
                    </span>
                    <span className="text-xs font-medium text-slate-900 group-hover:text-blue-600 truncate">
                      {item.title}
                    </span>
                  </div>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Shift 1 day earlier"
                    aria-label={`Shift ${item.key} 1 day earlier`}
                    onClick={() =>
                      onUpdateItem(item.id, {
                        startDate: addDaysIso(item.startDate, -1),
                        dueDate: addDaysIso(item.dueDate, -1),
                      })
                    }
                    className="p-0.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Shift 1 day later"
                    aria-label={`Shift ${item.key} 1 day later`}
                    onClick={() =>
                      onUpdateItem(item.id, {
                        startDate: addDaysIso(item.startDate, 1),
                        dueDate: addDaysIso(item.dueDate, 1),
                      })
                    }
                    className="p-0.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right scrollable calendar canvas */}
        <div ref={scrollRef} className="flex-1 overflow-x-auto relative">
          <div style={{ width: `${days.length * DAY_WIDTH}px` }} className="relative">
            {/* Calendar Day Header */}
            <div className="h-11 flex border-b border-slate-200 bg-slate-50">
              {days.map((day) => {
                const isToday = day === today;
                const [y, m, d] = day.split('-').map(Number);
                const dt = new Date(Date.UTC(y, m - 1, d));
                const weekday = dt.toLocaleDateString('en-US', {
                  weekday: 'narrow',
                  timeZone: 'UTC',
                });
                const isWeekend = dt.getUTCDay() === 0 || dt.getUTCDay() === 6;
                return (
                  <div
                    key={day}
                    style={{ width: `${DAY_WIDTH}px` }}
                    className={`shrink-0 border-r border-slate-200 flex flex-col items-center justify-center font-mono text-[10px] tabular-nums ${
                      isToday
                        ? 'bg-blue-600 text-white font-semibold'
                        : isWeekend
                          ? 'bg-slate-100/80 text-slate-400'
                          : 'text-slate-500'
                    }`}
                  >
                    <span>{weekday}</span>
                    <span>{d}</span>
                  </div>
                );
              })}
            </div>

            {/* Today vertical indicator */}
            {todayOffset >= 0 && todayOffset < days.length && (
              <div
                style={{ left: `${todayOffset * DAY_WIDTH + DAY_WIDTH / 2}px` }}
                className="absolute top-11 bottom-0 w-px bg-blue-500/70 pointer-events-none z-10"
              />
            )}

            {/* Gantt Rows */}
            <div className="divide-y divide-slate-200">
              {items.map((item) => {
                const startIdx = Math.max(0, daysBetween(startIso, item.startDate));
                const durationDays = Math.max(
                  1,
                  daysBetween(item.startDate, item.dueDate) + 1
                );
                const leftPx = startIdx * DAY_WIDTH;
                const widthPx = Math.max(DAY_WIDTH - 4, durationDays * DAY_WIDTH - 4);
                const isMilestone = item.type === 'Milestone';
                const isDone = item.status === 'Done';

                return (
                  <div
                    key={item.id}
                    className="h-11 relative flex items-center"
                    style={{
                      backgroundImage: `repeating-linear-gradient(to right, transparent, transparent ${DAY_WIDTH - 1}px, #f1f5f9 ${DAY_WIDTH - 1}px, #f1f5f9 ${DAY_WIDTH}px)`,
                    }}
                  >
                    {isMilestone ? (
                      <button
                        type="button"
                        onClick={() => onOpenDetail(item.id)}
                        style={{ left: `${leftPx + DAY_WIDTH / 2 - 10}px` }}
                        title={`${item.key}: ${item.title} (${formatShortDate(item.dueDate)})`}
                        className="absolute z-20 flex items-center gap-2 group"
                      >
                        <Diamond
                          className={`w-5 h-5 ${
                            isDone
                              ? 'fill-emerald-600 text-emerald-700'
                              : 'fill-amber-500 text-amber-600'
                          }`}
                        />
                        <span className="text-xs font-medium text-slate-700 bg-white/95 px-1.5 py-0.5 border border-slate-200 rounded whitespace-nowrap group-hover:border-blue-400">
                          {item.title}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenDetail(item.id)}
                        style={{ left: `${leftPx + 2}px`, width: `${widthPx}px` }}
                        title={`${item.key}: ${item.title} (${formatShortDate(item.startDate)} – ${formatShortDate(item.dueDate)})`}
                        className={`absolute z-20 h-6 rounded border text-left overflow-hidden flex items-center transition-colors ${
                          isDone
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:border-emerald-500'
                            : 'bg-blue-50 border-blue-300 text-slate-900 hover:border-blue-500'
                        }`}
                      >
                        {/* Progress Fill */}
                        <div
                          style={{
                            width: `${Math.min(100, Math.max(0, item.progress))}%`,
                          }}
                          className={`h-full transition-all ${
                            isDone ? 'bg-emerald-500/30' : 'bg-blue-500/25'
                          }`}
                        />
                        <span className="absolute inset-x-2 text-[11px] font-medium truncate">
                          {item.title}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
