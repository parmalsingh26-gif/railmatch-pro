import React, { useMemo, useState } from 'react';
import {
  Search,
  Star,
  Trash2,
  Download,
  Loader2,
  Inbox,
  Send,
  AlertTriangle,
  FileText,
  Lock,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch } from '../../lib/api';
import { cn } from '../../lib/cn';

interface DakLetter {
  _id: string;
  folder: 'GEN' | 'IW' | 'OW';
  docType: string;
  letterNo: string;
  letterDate: string;
  fileNo?: string;
  senderName: string;
  receiverName: string;
  subject: string;
  priority?: 'Normal' | 'Immediate' | 'Most Immediate' | 'Time-Bound' | 'Confidential';
  dueDate?: string;
  dispatchStatus?: 'Pending' | 'Dispatched' | 'Replied' | 'Closed';
  dispatchMode?: 'eOffice' | 'Email' | 'Post' | 'Speed Post' | 'By Hand';
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

interface DakRegisterPanelProps {
  isLoggedIn: boolean;
  loading: boolean;
  letters: DakLetter[];
  onRequireAuth: () => void;
  onOpenLetter: (letter: any) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteLetter: (id: string) => void;
  onTrackingUpdated: (id: string, patch: Partial<DakLetter>) => void;
}

const PRIORITY_STYLES: Record<string, string> = {
  Normal: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300',
  Immediate: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  'Most Immediate': 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  'Time-Bound': 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300',
  Confidential: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300',
};

function isOverdue(dueDate?: string, status?: string): boolean {
  if (!dueDate || status === 'Replied' || status === 'Closed') return false;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return due.getTime() < today.getTime();
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export const DakRegisterPanel: React.FC<DakRegisterPanelProps> = ({
  isLoggedIn,
  loading,
  letters,
  onRequireAuth,
  onOpenLetter,
  onToggleFavorite,
  onDeleteLetter,
  onTrackingUpdated,
}) => {
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<'ALL' | 'IW' | 'OW' | 'GEN'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [favOnly, setFavOnly] = useState(false);

  const kpis = useMemo(() => {
    let iw = 0;
    let ow = 0;
    let pending = 0;
    let overdue = 0;
    for (const l of letters) {
      if (l.folder === 'IW') iw++;
      if (l.folder === 'OW') ow++;
      const st = l.dispatchStatus || 'Pending';
      if (st === 'Pending') pending++;
      if (isOverdue(l.dueDate, st)) overdue++;
    }
    return { total: letters.length, iw, ow, pending, overdue };
  }, [letters]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return letters.filter((l) => {
      if (folderFilter !== 'ALL' && l.folder !== folderFilter) return false;
      if (statusFilter !== 'ALL' && (l.dispatchStatus || 'Pending') !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && (l.priority || 'Normal') !== priorityFilter) return false;
      if (favOnly && !l.isFavorite) return false;
      if (q) {
        const hay = `${l.letterNo} ${l.fileNo || ''} ${l.subject} ${l.senderName} ${l.receiverName} ${l.docType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [letters, search, folderFilter, statusFilter, priorityFilter, favOnly]);

  const handleTrackingChange = async (id: string, patch: Partial<DakLetter>) => {
    onTrackingUpdated(id, patch);
    const { ok, data } = await apiFetch(`/api/office-letters/history/${id}/tracking`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (!ok) {
      toast.error(data?.message || 'Could not update tracking status.');
    } else {
      toast.success('Dak Register updated.');
    }
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast.error('No records to export.');
      return;
    }
    const headers = [
      'Folder',
      'File No',
      'Letter No',
      'Date',
      'Doc Type',
      'Subject',
      'Sender',
      'Receiver',
      'Priority',
      'Due Date',
      'Dispatch Mode',
      'Status',
    ];
    const rows = filtered.map((l) =>
      [
        l.folder,
        l.fileNo || '',
        l.letterNo || '',
        l.letterDate || '',
        l.docType || '',
        l.subject || '',
        l.senderName || '',
        l.receiverName || '',
        l.priority || 'Normal',
        l.dueDate || '',
        l.dispatchMode || 'eOffice',
        l.dispatchStatus || 'Pending',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    const csv = `\uFEFF${headers.map(escapeCsvCell).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `IRMutual_Dak_Register_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filtered.length} Dak records to CSV (Excel compatible).`);
  };

  if (!isLoggedIn) {
    return (
      <div className="glass-layer-1 rounded-3xl p-10 text-center space-y-3">
        <Lock size={28} className="mx-auto text-[#1E3A5F] dark:text-sky-300" />
        <h3 className="font-display text-lg font-semibold text-[#0A2E2E] dark:text-white">
          Sign In to Access Your IW/OW Dak Register
        </h3>
        <p className="text-xs text-[#5C625F] max-w-md mx-auto">
          Track Inward/Outward letters, priority tags, overdue reply alerts, dispatch modes, and export monthly Excel/CSV Dak Registers.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2 rounded-xl bg-[#1E3A5F] text-white text-xs font-bold cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Dak Records', value: kpis.total, icon: FileText, tone: 'text-[#1E3A5F] dark:text-sky-200' },
          { label: 'Inward (IW)', value: kpis.iw, icon: Inbox, tone: 'text-emerald-700 dark:text-emerald-300' },
          { label: 'Outward (OW)', value: kpis.ow, icon: Send, tone: 'text-[#C85A26] dark:text-amber-300' },
          { label: 'Pending / Overdue', value: `${kpis.pending} (${kpis.overdue} late)`, icon: AlertTriangle, tone: kpis.overdue > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-300' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="glass-layer-1 rounded-2xl p-4 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#5C625F]">
                <span>{item.label}</span>
                <Icon size={14} className={item.tone} />
              </div>
              <div className={cn('font-mono text-xl font-extrabold', item.tone)}>{item.value}</div>
            </div>
          );
        })}
      </div>

      {/* Filters & Export */}
      <div className="glass-layer-1 rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1 min-w-[180px] max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Letter No., subject, office..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#0A2E2E]/12 bg-white dark:bg-black/25 text-xs outline-none"
              />
            </div>

            <select
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value as any)}
              className="px-2.5 py-2 rounded-xl border border-[#0A2E2E]/12 bg-white dark:bg-black/25 text-xs font-semibold outline-none"
            >
              <option value="ALL">All Folders</option>
              <option value="IW">Inward (IW)</option>
              <option value="OW">Outward (OW)</option>
              <option value="GEN">General (GEN)</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-2 rounded-xl border border-[#0A2E2E]/12 bg-white dark:bg-black/25 text-xs font-semibold outline-none"
            >
              <option value="ALL">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Dispatched">Dispatched</option>
              <option value="Replied">Replied</option>
              <option value="Closed">Closed</option>
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="px-2.5 py-2 rounded-xl border border-[#0A2E2E]/12 bg-white dark:bg-black/25 text-xs font-semibold outline-none"
            >
              <option value="ALL">All Priority</option>
              <option value="Normal">Normal</option>
              <option value="Immediate">Immediate</option>
              <option value="Most Immediate">Most Immediate</option>
              <option value="Time-Bound">Time-Bound</option>
              <option value="Confidential">Confidential</option>
            </select>

            <button
              type="button"
              onClick={() => setFavOnly((v) => !v)}
              className={cn(
                'px-2.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1 cursor-pointer',
                favOnly
                  ? 'bg-amber-50 border-amber-300 text-amber-700'
                  : 'bg-white dark:bg-black/25 border-[#0A2E2E]/12 text-[#5C625F]'
              )}
            >
              <Star size={12} className={favOnly ? 'fill-amber-400 text-amber-500' : ''} /> Starred
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={13} /> Export CSV ({filtered.length})
          </button>
        </div>

        {/* Records */}
        {loading ? (
          <div className="py-10 text-center text-xs text-[#5C625F]">
            <Loader2 size={20} className="animate-spin mx-auto mb-2" /> Loading Dak Register…
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#5C625F]">
            No Dak records match the selected filters.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((l) => {
              const pr = l.priority || 'Normal';
              const st = l.dispatchStatus || 'Pending';
              const late = isOverdue(l.dueDate, st);
              return (
                <div
                  key={l._id}
                  className={cn(
                    'p-4 rounded-2xl bg-white dark:bg-white/[0.04] border flex flex-col lg:flex-row lg:items-center justify-between gap-3',
                    late ? 'border-rose-300 dark:border-rose-800/70' : 'border-[#0A2E2E]/10 dark:border-white/10'
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full font-mono text-[10px] font-extrabold',
                          l.folder === 'IW'
                            ? 'bg-emerald-100 text-emerald-800'
                            : l.folder === 'OW'
                              ? 'bg-[#FAEBE2] text-[#9A3F16]'
                              : 'bg-slate-100 text-slate-700'
                        )}
                      >
                        {l.folder}
                      </span>
                      <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-bold', PRIORITY_STYLES[pr] || PRIORITY_STYLES.Normal)}>
                        {pr}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#E6EEF7] text-[#1E3A5F] text-[10px] font-bold">
                        {l.docType}
                      </span>
                      {l.letterNo && (
                        <span className="font-mono text-[10.5px] font-bold text-[#5C625F]">{l.letterNo}</span>
                      )}
                      {late && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-extrabold">
                          <AlertTriangle size={10} /> Overdue ({l.dueDate})
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-sm text-[#0A2E2E] dark:text-white truncate">{l.subject}</div>
                    <div className="text-[11px] text-[#5C625F]">
                      {l.letterDate || new Date(l.createdAt).toLocaleDateString('en-IN')}
                      {l.receiverName ? ` • To: ${l.receiverName}` : ''}
                      {l.dueDate && !late ? ` • Due: ${l.dueDate}` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={st}
                      onChange={(e) => handleTrackingChange(l._id, { dispatchStatus: e.target.value as any })}
                      className="px-2.5 py-1.5 rounded-lg border border-[#0A2E2E]/15 bg-[#F7F3EC] dark:bg-black/30 text-[11px] font-bold outline-none"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Dispatched">Dispatched</option>
                      <option value="Replied">Replied</option>
                      <option value="Closed">Closed</option>
                    </select>
                    <select
                      value={l.dispatchMode || 'eOffice'}
                      onChange={(e) => handleTrackingChange(l._id, { dispatchMode: e.target.value as any })}
                      className="px-2 py-1.5 rounded-lg border border-[#0A2E2E]/15 bg-white dark:bg-black/30 text-[11px] font-semibold outline-none"
                    >
                      <option value="eOffice">eOffice</option>
                      <option value="Email">Email</option>
                      <option value="Post">Post</option>
                      <option value="Speed Post">Speed Post</option>
                      <option value="By Hand">By Hand</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => onOpenLetter(l)}
                      className="px-3 py-1.5 rounded-lg bg-[#1E3A5F] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(l._id)}
                      className="p-1.5 rounded-lg hover:bg-amber-50 cursor-pointer"
                      aria-label="Toggle star"
                    >
                      <Star size={14} className={l.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-slate-400'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLetter(l._id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
