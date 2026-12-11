import { Activity, AlertCircle, CheckCircle2, Clock, PauseCircle } from 'lucide-react';
import { formatDateTime } from '../utils/formatters.js';

const STATUS_STYLES = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  unavailable: 'bg-slate-100 text-slate-600 border-slate-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  idle: 'bg-slate-100 text-slate-600 border-slate-200',
};

const SOURCE_LABELS = {
  website: 'Web',
  linkedin: 'LI',
};

export const MonitoringBadge = ({ company }) => {
  const status = company.lastMonitoringStatus || 'idle';
  const badgeStyle = STATUS_STYLES[status] || STATUS_STYLES.idle;
  const sourceStatuses = company.sourceStatuses || {};
  const sourceEntries = ['website', 'linkedin']
    .map((key) => ({ key, ...(sourceStatuses[key] || { status: 'idle', message: '' }) }))
    .filter((entry) => entry.status && entry.status !== 'idle');

  return (
    <div className="inline-flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
            company.monitoringEnabled
              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
              : 'bg-slate-100 text-slate-500 border-slate-200'
          }`}
        >
          {company.monitoringEnabled ? (
            <Activity className="w-3 h-3" />
          ) : (
            <PauseCircle className="w-3 h-3" />
          )}
          <span>{company.monitoringEnabled ? '24h Auto' : 'Paused'}</span>
        </span>

        {status !== 'idle' && (
          <span
            title={company.lastMonitoringError || ''}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border capitalize ${badgeStyle}`}
          >
            {status === 'success' ? (
              <CheckCircle2 className="w-3 h-3" />
            ) : status === 'failed' || status === 'partial' ? (
              <AlertCircle className="w-3 h-3" />
            ) : null}
            <span>{status}</span>
          </span>
        )}
      </div>

      {sourceEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {sourceEntries.map((entry) => (
            <span
              key={entry.key}
              title={entry.message || `${SOURCE_LABELS[entry.key]}: ${entry.status}`}
              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border capitalize ${
                STATUS_STYLES[entry.status] || STATUS_STYLES.idle
              }`}
            >
              {SOURCE_LABELS[entry.key]}: {entry.status}
            </span>
          ))}
        </div>
      )}

      {company.lastMonitoredAt && (
        <span className="text-[11px] text-slate-500">
          Last run: {formatDateTime(company.lastMonitoredAt)}
        </span>
      )}

      {company.monitoringEnabled && company.nextMonitoringAt && (
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
          <Clock className="w-3 h-3 text-slate-400" />
          <span>Next: {formatDateTime(company.nextMonitoringAt)}</span>
        </span>
      )}
    </div>
  );
};
