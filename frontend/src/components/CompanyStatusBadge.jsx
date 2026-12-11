import { CheckCircle2, Clock } from 'lucide-react';
import { formatDisplayDate, formatRelativeDays } from '../utils/formatters.js';

export const CompanyStatusBadge = ({ lastCheckedAt }) => {
  if (!lastCheckedAt) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
        <Clock className="w-3.5 h-3.5 text-slate-400" />
        <span>Not Checked</span>
      </span>
    );
  }

  const relative = formatRelativeDays(lastCheckedAt);

  return (
    <div className="inline-flex flex-col gap-0.5">
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 w-fit">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
        <span>Checked • {formatDisplayDate(lastCheckedAt)}</span>
      </span>
      {relative && (
        <span className="text-[11px] text-slate-500 pl-1">{relative}</span>
      )}
    </div>
  );
};
