import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Link2,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { Collaborator, WorkItem, Workspace } from '../types/workflow';
import {
  buildShareUrl,
  parseImportedRows,
  workspaceToCsv,
  workspaceToTsv,
} from '../utils/shareUtils';

interface ShareExportModalProps {
  isOpen: boolean;
  workspace: Workspace;
  onClose: () => void;
  onAddCollaborator: (name: string, role: Collaborator['role'], email?: string) => void;
  onRemoveCollaborator: (id: string) => void;
  onImportItems: (items: WorkItem[]) => void;
}

type ModalTab = 'link' | 'team' | 'sheets';

export const ShareExportModal: React.FC<ShareExportModalProps> = ({
  isOpen,
  workspace,
  onClose,
  onAddCollaborator,
  onRemoveCollaborator,
  onImportItems,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('link');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedTsv, setCopiedTsv] = useState(false);

  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<Collaborator['role']>('Editor');

  const [importText, setImportText] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const isDesktop = Boolean(window.workgridDesktop);

  const shareUrl = useMemo(() => {
    if (!isOpen) return '';
    return buildShareUrl(workspace);
  }, [isOpen, workspace]);

  if (!isOpen) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Fallback handled by input selection
    }
  };

  const handleCopyTsv = async () => {
    try {
      const tsv = workspaceToTsv(workspace);
      await navigator.clipboard.writeText(tsv);
      setCopiedTsv(true);
      setTimeout(() => setCopiedTsv(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadCsv = () => {
    const csv = workspaceToCsv(workspace);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workspace.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim()) return;
    onAddCollaborator(memberName, memberRole, memberEmail);
    setMemberName('');
    setMemberEmail('');
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseImportedRows(
      importText,
      workspace.prefix,
      workspace.nextNumber
    );
    if (parsed.length === 0) {
      setImportNotice('Paste at least one row with a title.');
      return;
    }
    onImportItems(parsed);
    setImportText('');
    setImportNotice(`Added ${parsed.length} row${parsed.length > 1 ? 's' : ''} to ${workspace.name}.`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-900/30"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-label="Share and export workspace"
        className="relative z-10 w-full max-w-xl bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Share & Sync — {workspace.name}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Share a live snapshot link, manage collaborators, or export to Google Sheets.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-6 gap-6 text-sm">
          <button
            type="button"
            onClick={() => setActiveTab('link')}
            className={`py-3 inline-flex items-center gap-2 border-b-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === 'link'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Link2 className="w-4 h-4" />
            Share Link
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('team')}
            className={`py-3 inline-flex items-center gap-2 border-b-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === 'team'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4" />
            Collaborators ({workspace.collaborators.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sheets')}
            className={`py-3 inline-flex items-center gap-2 border-b-2 font-medium transition-colors whitespace-nowrap ${
              activeTab === 'sheets'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Sheets & CSV
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {activeTab === 'link' && (
            <div className="space-y-4">
              {isDesktop ? (
                <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs text-blue-900 leading-relaxed">
                  <span className="font-medium">Live team collaboration uses Remote Sync.</span>{' '}
                  Snapshot links below only open on this computer. Use them for local
                  backup or browser testing, or open Remote Sync from the sidebar to
                  share this workspace with your team.
                </div>
              ) : (
                <p className="text-sm text-slate-600 leading-relaxed">
                  This URL encodes your entire workspace—all {workspace.items.length} work items, dates, progress, and comments. Anyone you send it to can open it immediately across Sheet, Board, and Timeline views and save an editable copy.
                </p>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Shareable workspace link"
                  className="flex-1 px-3 py-2 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-4 h-4" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copy Link
                    </>
                  )}
                </button>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Need to edit in Google Sheets directly?</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('sheets')}
                  className="text-blue-600 hover:text-blue-700 font-medium"
                >
                  Open Sheets & CSV tools
                </button>
              </div>
            </div>
          )}

          {activeTab === 'team' && (
            <div className="space-y-5">
              <form onSubmit={handleAddMember} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder="Collaborator name"
                  className="sm:col-span-4 px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
                />
                <input
                  type="email"
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="sm:col-span-4 px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
                />
                <select
                  aria-label="Collaborator role"
                  value={memberRole}
                  onChange={(e) => setMemberRole(e.target.value as Collaborator['role'])}
                  className="sm:col-span-2 px-2 py-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-500"
                >
                  <option value="Owner">Owner</option>
                  <option value="Editor">Editor</option>
                  <option value="Viewer">Viewer</option>
                </select>
                <button
                  type="submit"
                  disabled={!memberName.trim()}
                  className="sm:col-span-2 px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40 transition-colors"
                >
                  Add
                </button>
              </form>

              <div className="border border-slate-200 rounded-md divide-y divide-slate-200 max-h-60 overflow-y-auto">
                {workspace.collaborators.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between px-4 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">
                        {member.name}
                      </div>
                      {member.email && (
                        <div className="text-xs text-slate-500 truncate">{member.email}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-slate-600">{member.role}</span>
                      {workspace.collaborators.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemoveCollaborator(member.id)}
                          aria-label={`Remove ${member.name}`}
                          className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'sheets' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleCopyTsv}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors"
                >
                  {copiedTsv ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      Copied Table for Sheets
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-slate-600" />
                      Copy for Google Sheets
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors"
                >
                  <Download className="w-4 h-4 text-slate-600" />
                  Download CSV
                </button>
              </div>

              <form onSubmit={handleImportSubmit} className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="import-rows-text"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Import from Google Sheets or CSV
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Load .csv file
                    <input
                      type="file"
                      accept=".csv,.tsv,.txt"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <textarea
                  id="import-rows-text"
                  rows={4}
                  value={importText}
                  onChange={(e) => {
                    setImportText(e.target.value);
                    setImportNotice('');
                  }}
                  placeholder={'Paste rows copied from Google Sheets or CSV:\nDesign review, In Progress, Maya Lin, 2026-12-12\nQA regression pass, Backlog, Liam Patel, 2026-12-16'}
                  className="w-full px-3 py-2 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-blue-500"
                />

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500">
                    {importNotice || 'Supports tab-separated Sheets paste or CSV columns.'}
                  </span>
                  <button
                    type="submit"
                    disabled={!importText.trim()}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                  >
                    Append Rows
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
