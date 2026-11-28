import { Check, Clock, X } from 'lucide-react';
import { RecordStatus } from '../types/attendance';

interface StatusTagProps {
  status: RecordStatus;
}

export function StatusTag({ status }: StatusTagProps) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 whitespace-nowrap">
        <Check className="w-3 h-3 shrink-0" />
        <span>Đã duyệt</span>
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 whitespace-nowrap">
        <X className="w-3 h-3 shrink-0" />
        <span>Từ chối</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-pt-gold/15 text-pt-gold border border-pt-gold/30 whitespace-nowrap">
      <Clock className="w-3 h-3 shrink-0" />
      <span>Chờ duyệt</span>
    </span>
  );
}
