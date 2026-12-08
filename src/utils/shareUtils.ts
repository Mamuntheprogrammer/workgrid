import {
  WorkItem,
  WorkItemPriority,
  WorkItemStatus,
  WorkItemType,
  Workspace,
  PRIORITY_ORDER,
  STATUS_ORDER,
  TYPE_OPTIONS,
} from '../types/workflow';

function utf8ToBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64url: string): string {
  let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) {
    b64 += '=';
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function buildShareUrl(workspace: Workspace): string {
  const payload = JSON.stringify(workspace);
  const encoded = utf8ToBase64Url(payload);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#share=${encoded}`;
}

export function decodeShareHash(hash: string): Workspace | null {
  if (!hash || !hash.startsWith('#share=')) return null;
  try {
    const encoded = hash.slice('#share='.length);
    if (!encoded) return null;
    const json = base64UrlToUtf8(encoded);
    const parsed = JSON.parse(json) as Partial<Workspace>;
    if (!parsed || typeof parsed.name !== 'string' || !Array.isArray(parsed.items)) {
      return null;
    }
    return {
      id: typeof parsed.id === 'string' ? parsed.id : `shared-${Date.now()}`,
      name: parsed.name,
      prefix: typeof parsed.prefix === 'string' ? parsed.prefix : 'WF',
      description: typeof parsed.description === 'string' ? parsed.description : '',
      nextNumber: typeof parsed.nextNumber === 'number' ? parsed.nextNumber : parsed.items.length + 101,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      collaborators: Array.isArray(parsed.collaborators) ? parsed.collaborators : [],
      items: parsed.items.map((item, idx) => ({
        id: item.id || `shared-item-${idx}`,
        key: item.key || `WF-${101 + idx}`,
        title: item.title || 'Untitled item',
        type: TYPE_OPTIONS.includes(item.type) ? item.type : 'Task',
        status: STATUS_ORDER.includes(item.status) ? item.status : 'Backlog',
        priority: PRIORITY_ORDER.includes(item.priority) ? item.priority : 'Medium',
        assignee: item.assignee || 'Unassigned',
        startDate: item.startDate || todayIso(),
        dueDate: item.dueDate || todayIso(),
        estimateHours: typeof item.estimateHours === 'number' ? item.estimateHours : 0,
        progress: typeof item.progress === 'number' ? item.progress : 0,
        notes: item.notes || '',
        comments: Array.isArray(item.comments) ? item.comments : [],
      })),
    };
  } catch {
    return null;
  }
}

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function daysBetween(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const s = Date.UTC(sy, sm - 1, sd);
  const e = Date.UTC(ey, em - 1, ed);
  return Math.round((e - s) / 86400000);
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function escapeCsvCell(value: string | number): string {
  let str = String(value ?? '');
  // Neutralize spreadsheet formula injection when exporting
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function workspaceToCsv(workspace: Workspace): string {
  const headers = [
    'Key',
    'Title',
    'Type',
    'Status',
    'Priority',
    'Assignee',
    'Start Date',
    'Due Date',
    'Est. Hours',
    'Progress %',
    'Notes',
  ];
  const rows = workspace.items.map((item) =>
    [
      item.key,
      item.title,
      item.type,
      item.status,
      item.priority,
      item.assignee,
      item.startDate,
      item.dueDate,
      item.estimateHours,
      item.progress,
      item.notes,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

export function workspaceToTsv(workspace: Workspace): string {
  const headers = [
    'Key',
    'Title',
    'Type',
    'Status',
    'Priority',
    'Assignee',
    'Start Date',
    'Due Date',
    'Est. Hours',
    'Progress %',
  ];
  const cleanTab = (v: string | number) =>
    String(v ?? '').replace(/[\t\r\n]+/g, ' ');
  const rows = workspace.items.map((item) =>
    [
      item.key,
      item.title,
      item.type,
      item.status,
      item.priority,
      item.assignee,
      item.startDate,
      item.dueDate,
      item.estimateHours,
      item.progress,
    ]
      .map(cleanTab)
      .join('\t')
  );
  return [headers.join('\t'), ...rows].join('\n');
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseImportedRows(
  rawText: string,
  prefix: string,
  startingNumber: number
): WorkItem[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const isTsv = lines[0].includes('\t');
  const parseLine = (line: string) =>
    isTsv ? line.split('\t').map((c) => c.trim()) : splitCsvLine(line);

  const firstCells = parseLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCells.includes('title') ||
    firstCells.includes('status') ||
    firstCells.includes('key') ||
    firstCells.includes('task');

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const baseDate = todayIso();

  return dataLines.map((line, index) => {
    const cols = parseLine(line);
    // Support either full 10-col format (Key, Title, Type, Status, Priority, Assignee, Start, Due, Hours, Progress)
    // or simple 1-4 col sheet paste (Title, Status, Assignee, DueDate)
    const looksLikeKeyed =
      cols.length >= 5 && /^[A-Z0-9]{1,8}-\d+$/i.test(cols[0]);

    let title = '';
    let type: WorkItemType = 'Task';
    let status: WorkItemStatus = 'Backlog';
    let priority: WorkItemPriority = 'Medium';
    let assignee = 'Unassigned';
    let startDate = baseDate;
    let dueDate = addDaysIso(baseDate, 5);
    let estimateHours = 8;
    let progress = 0;
    let notes = '';

    if (looksLikeKeyed) {
      title = cols[1] || 'Imported item';
      type = TYPE_OPTIONS.find((t) => t.toLowerCase() === cols[2]?.toLowerCase()) || 'Task';
      status = STATUS_ORDER.find((s) => s.toLowerCase() === cols[3]?.toLowerCase()) || 'Backlog';
      priority =
        PRIORITY_ORDER.find((p) => p.toLowerCase() === cols[4]?.toLowerCase()) || 'Medium';
      assignee = cols[5] || 'Unassigned';
      startDate = /^\d{4}-\d{2}-\d{2}$/.test(cols[6] || '') ? cols[6] : baseDate;
      dueDate = /^\d{4}-\d{2}-\d{2}$/.test(cols[7] || '') ? cols[7] : addDaysIso(startDate, 4);
      estimateHours = Number(cols[8]) || 8;
      progress = Math.min(100, Math.max(0, Number(cols[9]) || (status === 'Done' ? 100 : 0)));
      notes = cols[10] || '';
    } else {
      title = cols[0] || `Imported item ${index + 1}`;
      status =
        STATUS_ORDER.find((s) => s.toLowerCase() === cols[1]?.toLowerCase()) || 'Backlog';
      assignee = cols[2] || 'Unassigned';
      if (cols[3] && /^\d{4}-\d{2}-\d{2}$/.test(cols[3])) {
        dueDate = cols[3];
      }
      if (cols[4] && !Number.isNaN(Number(cols[4]))) {
        estimateHours = Number(cols[4]);
      }
      progress = status === 'Done' ? 100 : 0;
    }

    const num = startingNumber + index;
    return {
      id: `imp-${Date.now()}-${index}`,
      key: `${prefix}-${num}`,
      title,
      type,
      status,
      priority,
      assignee,
      startDate,
      dueDate,
      estimateHours,
      progress,
      notes,
      comments: [],
    };
  });
}
