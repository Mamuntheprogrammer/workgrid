import React, { useState } from 'react';
import { X } from 'lucide-react';

interface NewWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string, prefix: string, description: string) => void;
}

export const NewWorkspaceModal: React.FC<NewWorkspaceModalProps> = ({
  isOpen,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [prefix, setPrefix] = useState('WF');
  const [description, setDescription] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate(name, prefix, description);
    setName('');
    setPrefix('WF');
    setDescription('');
    onClose();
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
        aria-label="Create new workspace"
        className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">New Workspace</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label htmlFor="ws-name" className="block text-xs font-medium text-slate-600 mb-1">
              Workspace Name
            </label>
            <input
              id="ws-name"
              autoFocus
              type="text"
              required
              value={name}
              onChange={(e) => {
                const val = e.target.value;
                setName(val);
                if (val.trim()) {
                  const autoPrefix = val
                    .trim()
                    .split(/\s+/)
                    .map((w) => w[0])
                    .join('')
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, '')
                    .slice(0, 4);
                  if (autoPrefix) setPrefix(autoPrefix);
                }
              }}
              placeholder="e.g., Mobile App v3"
              className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="ws-prefix" className="block text-xs font-medium text-slate-600 mb-1">
              Issue Key Prefix
            </label>
            <input
              id="ws-prefix"
              type="text"
              maxLength={6}
              value={prefix}
              onChange={(e) =>
                setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
              }
              placeholder="e.g., MOB"
              className="w-32 px-3 py-2 text-sm font-mono uppercase text-slate-900 border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="ws-desc" className="block text-xs font-medium text-slate-600 mb-1">
              Description (optional)
            </label>
            <textarea
              id="ws-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Scope, goals, or team context..."
              className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40 transition-colors"
            >
              Create Workspace
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
