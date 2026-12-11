import {
  Activity,
  Briefcase,
  Check,
  ExternalLink,
  Linkedin,
  Loader2,
  MapPin,
  Pencil,
  Radar,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { CompanyStatusBadge } from './CompanyStatusBadge.jsx';
import { MonitoringBadge } from './MonitoringBadge.jsx';

export const CompanyCards = ({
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
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
    {companies.map((company) => {
      const isBusy = busyId === company.id;
      const isMonitoringNow = monitoringId === company.id;
      return (
        <article
          key={company.id}
          className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-slate-300 transition"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 truncate">
                  {company.companyName}
                </h3>
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <span className="inline-block px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-medium border border-indigo-100">
                    {company.category}
                  </span>
                  {company.location && (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="w-3 h-3" />
                      {company.location}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => onToggleFavorite(company)}
                aria-label={
                  company.isFavorite
                    ? 'Remove from favourites'
                    : 'Add to favourites'
                }
                className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-amber-50 disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Star
                  className={`w-4 h-4 ${
                    company.isFavorite ? 'fill-amber-400 text-amber-500' : ''
                  }`}
                />
              </button>
            </div>

            {company.notes && (
              <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2 line-clamp-3">
                {company.notes}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {company.website && (
                <a
                  href={company.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition"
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-medium border border-emerald-200 transition"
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-medium border border-sky-200 transition"
                >
                  <Linkedin className="w-3.5 h-3.5" />
                  <span>LinkedIn</span>
                </a>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <MonitoringBadge company={company} />
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={isBusy || isMonitoringNow}
                  onClick={() => onToggleMonitoring(company)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  <Activity className="w-3 h-3" />
                  <span>
                    {company.monitoringEnabled ? 'Pause Auto' : 'Enable Auto'}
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
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="flex flex-col gap-1">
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
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onEdit(company)}
                aria-label={`Edit ${company.companyName}`}
                className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 disabled:opacity-50 transition cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onDelete(company)}
                aria-label={`Delete ${company.companyName}`}
                className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </article>
      );
    })}
  </div>
);
