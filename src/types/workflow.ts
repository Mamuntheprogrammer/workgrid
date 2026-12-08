export type WorkItemStatus = 'Backlog' | 'In Progress' | 'In Review' | 'Done';

export type WorkItemPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type WorkItemType = 'Task' | 'Feature' | 'Bug' | 'Milestone';

export type ViewMode = 'sheet' | 'board' | 'timeline';

export interface WorkItemComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface WorkItem {
  id: string;
  key: string;
  title: string;
  type: WorkItemType;
  status: WorkItemStatus;
  priority: WorkItemPriority;
  assignee: string;
  startDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  estimateHours: number;
  progress: number; // 0 to 100
  notes: string;
  comments: WorkItemComment[];
}

export interface Collaborator {
  id: string;
  name: string;
  role: 'Owner' | 'Editor' | 'Viewer';
  email?: string;
}

export interface Workspace {
  id: string;
  name: string;
  prefix: string;
  description: string;
  nextNumber: number;
  updatedAt: string;
  collaborators: Collaborator[];
  items: WorkItem[];
}

export type SortField =
  | 'key'
  | 'title'
  | 'type'
  | 'status'
  | 'priority'
  | 'assignee'
  | 'startDate'
  | 'dueDate'
  | 'estimateHours'
  | 'progress';

export interface SortConfig {
  field: SortField;
  direction: 'asc' | 'desc';
}

export const STATUS_ORDER: WorkItemStatus[] = [
  'Backlog',
  'In Progress',
  'In Review',
  'Done',
];

export const PRIORITY_ORDER: WorkItemPriority[] = [
  'Low',
  'Medium',
  'High',
  'Urgent',
];

export const TYPE_OPTIONS: WorkItemType[] = [
  'Task',
  'Feature',
  'Bug',
  'Milestone',
];
