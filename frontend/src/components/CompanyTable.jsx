import {
  Activity,
  Briefcase,
  Check,
  ExternalLink,
  Linkedin,
  Loader2,
  Pencil,
  Radar,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { CompanyStatusBadge } from './CompanyStatusBadge.jsx';
import { MonitoringBadge } from './MonitoringBadge.jsx';

export const CompanyTable = ({
  companies,
  busyId,
  monitoringId,
  onToggleFavorite,
  onMarkChecked,
  onResetCheck,
  onToggleMonitoring,
  onRunMonitorNow,
  onEdit,
  onDelete,
}) => (
  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <th className="py-3.5 px-4">Company</th>
            <th className="py-3.5 px-4">Category &amp; Location</th>
            <th className="py-3.5 px-4">Links</th>
            <th className="py-3.5 px-4">Last Checked</th>
            <th className="py-3.5 px-4">Job Monitoring</th>
            <th className="py-3.5 px-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-sm">
          {companies.map((company) => {
            const isBusy = busyId === company.id;
            const isMonitoringNow = monitoringId === company.id;
            return (
              <tr
                key={company.id}
                className="hover:bg-slate-50/70 transition-colors"
              >
                <td className="py-3.5 px-4 align-top">
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onToggleFavorite(company)}
                      title={
                        company.isFavorite
                          ? 'Remove from favourites'
                          : 'Add to favourites'
                      }
                      aria-label={
                        company.isFavorite
                          ? 'Remove from favourites'
                          : 'Add to favourites'
                      }
                      className="mt-0.5 text-slate-400 hover:text-amber-500 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          company.isFavorite
                            ? 'fill-amber-400 text-amber-500'
                            : ''
                        }`}
                      />
                    </button>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">
                        {company.companyName}
                      </p>
                      {company.notes && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2 max-w-xs">
                          {company.notes}
                        </p>
                      )}
                    </div>
                  </div>
                </td>

                <td className="py-3.5 px-4 align-top">
                  <span className="inline-block px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-medium border border-indigo-100">
                    {company.category}
                  </span>
                  {company.location && (
                    <p className="text-xs text-slate-500 mt-1">
                      {company.location}
                    </p>
                  )}
                </td>

                <td className="py-3.5 px-4 align-top">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {company.website && (
                      <a
                        href={company.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Website</span>
                      </a>
                    )}
                    {company.careerPageUrl && (
                      <a
                        href={company.careerPageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-medium border border-emerald-200 transition"
                      >
                        <Briefcase className="w-3.5 h-3.5" />
                        <span>Careers</span>
                      </a>
                    )}
                    {company.linkedinUrl && (
                      <a
                        href={company.linkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-medium border border-sky-200 transition"
                      >
                        <Linkedin className="w-3.5 h-3.5" />
                        <span>LinkedIn</span>
                      </a>
                    )}
                    {!company.website &&
                      !company.careerPageUrl &&
                      !company.linkedinUrl && (
                        <span className="text-xs text-slate-400">No links</span>
                      )}
                  </div>
                </td>

                <td className="py-3.5 px-4 align-top">
                  <div className="flex flex-col items-start gap-1.5">
                    <CompanyStatusBadge lastCheckedAt={company.lastCheckedAt} />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onMarkChecked(company)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {company.isChecked ? 'Update Check' : 'Mark Checked'}
                        </span>
                      </button>
                      {company.isChecked && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onResetCheck(company)}
                          title="Reset check status"
                          className="inline-flex items-center gap-0.5 text-xs text-slate-400 hover:text-slate-600 disabled:opacity-50 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </td>

                <td className="py-3.5 px-4 align-top">
                  <div className="flex flex-col items-start gap-1.5">
                    <MonitoringBadge company={company} />
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={isBusy || isMonitoringNow}
                        onClick={() => onToggleMonitoring(company)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-indigo-700 disabled:opacity-50 cursor-pointer"
                      >
                        <Activity className="w-3 h-3" />
                        <span>
                          {company.monitoringEnabled ? 'Pause' : 'Enable'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || isMonitoringNow}
                        onClick={() => onRunMonitorNow(company)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 disabled:opacity-50 cursor-pointer"
                      >
                        {isMonitoringNow ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Radar className="w-3 h-3" />
                        )}
                        <span>{isMonitoringNow ? 'Checking...' : 'Check Now'}</span>
                      </button>
                    </div>
                  </div>
                </td>

                <td className="py-3.5 px-4 align-top text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onEdit(company)}
                      title="Edit company"
                      aria-label={`Edit ${company.companyName}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 disabled:opacity-50 transition cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onDelete(company)}
                      title="Delete company"
                      aria-label={`Delete ${company.companyName}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </div>
);
