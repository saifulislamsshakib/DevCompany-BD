import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
} from 'lucide-react';
import {
  fetchCompanies,
  fetchMonitoringConfig,
  fetchMonitoringLogs,
} from '../api/companyApi.js';
import { Navbar } from '../components/Navbar.jsx';
import { formatDisplayDate } from '../utils/formatters.js';

const STATUS_BADGE = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  unavailable: 'bg-slate-100 text-slate-600 border-slate-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
};

export const MonitoringLogsPage = () => {
  const [logs, setLogs] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [config, setConfig] = useState(null);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  const [companyId, setCompanyId] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchMonitoringConfig().then(setConfig).catch(() => {});
    fetchCompanies({ page: 1, limit: 100, sortBy: 'companyName', sortOrder: 'asc' })
      .then((data) => setCompanies(data.companies || []))
      .catch(() => {});
  }, []);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchMonitoringLogs({
        companyId,
        status,
        page,
        limit: 20,
      });
      setLogs(data.logs || []);
      if (data.pagination) setPagination(data.pagination);
    } catch (err) {
      setError(err.message || 'Failed to load monitoring logs.');
    } finally {
      setLoading(false);
    }
  }, [companyId, status, page]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Monitoring Status &amp; Execution History
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              24-hour automated job check logs across public career pages and authorized LinkedIn sources.
            </p>
          </div>

          {config && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-700 font-medium">
                <Clock className="w-3.5 h-3.5 text-indigo-600" />
                <span>
                  Schedule: {config.cron} ({config.timezone})
                  {config.schedulerMode === 'vercel-cron' ? ' • Vercel Cron' : ''}
                </span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-medium ${
                  config.linkedinConfigured
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                <span>
                  LinkedIn Source:{' '}
                  {config.linkedinConfigured
                    ? 'Authorized Feed Active'
                    : 'Not Configured (Website Only)'}
                </span>
              </span>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center gap-3">
          <select
            value={companyId}
            onChange={(e) => {
              setCompanyId(e.target.value);
              setPage(1);
            }}
            aria-label="Filter logs by company"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="">All Companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.companyName}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            aria-label="Filter logs by status"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="">All Outcomes</option>
            <option value="success">Success</option>
            <option value="partial">Partial</option>
            <option value="unavailable">Unavailable</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 flex items-center justify-center gap-3 text-slate-600 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
            <span>Loading monitoring logs...</span>
          </div>
        ) : logs.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
              <Activity className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              No monitoring runs recorded yet
            </h3>
            <p className="text-sm text-slate-500">
              Click &ldquo;Check Now&rdquo; on any company in the Directory or enable 24-hour monitoring.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 px-4">Company &amp; Time</th>
                    <th className="py-3.5 px-4">Trigger</th>
                    <th className="py-3.5 px-4">Outcome</th>
                    <th className="py-3.5 px-4">Jobs</th>
                    <th className="py-3.5 px-4">Source Breakdown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 align-top">
                        <p className="font-semibold text-slate-900">
                          {log.companyName || 'Company'}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {formatDisplayDate(log.startedAt)} •{' '}
                          {new Date(log.startedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                        {log.completedAt && (
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Duration:{' '}
                            {Math.max(
                              0,
                              Math.round(
                                (new Date(log.completedAt) - new Date(log.startedAt)) / 1000
                              )
                            )}
                            s
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium capitalize">
                          {log.triggeredBy}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${
                            STATUS_BADGE[log.status] || STATUS_BADGE.unavailable
                          }`}
                        >
                          {log.status}
                        </span>
                        {log.errorMessage && (
                          <p className="text-xs text-red-600 mt-1 max-w-xs">
                            {log.errorMessage}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-xs">
                        <p className="text-slate-700">
                          Found: <strong>{log.jobsFound}</strong>
                        </p>
                        <p className="text-emerald-700 font-semibold">
                          New: {log.newJobs}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-1.5">
                          {log.sourceResults.map((sr, idx) => (
                            <div key={idx} className="text-xs">
                              <span className="font-semibold capitalize text-slate-800">
                                {sr.source}:
                              </span>{' '}
                              <span
                                className={`px-1.5 py-0.5 rounded text-[11px] font-medium border capitalize ${
                                  STATUS_BADGE[sr.status] ||
                                  STATUS_BADGE.unavailable
                                }`}
                              >
                                {sr.status}
                              </span>
                              {sr.message && (
                                <span className="text-slate-500 ml-1.5">
                                  {sr.message}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!loading && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between bg-white rounded-xl border border-slate-200 px-4 py-3 text-sm">
            <span className="text-slate-600">
              Page <strong>{pagination.page}</strong> of{' '}
              <strong>{pagination.totalPages}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-50 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() =>
                  setPage((p) => Math.min(pagination.totalPages, p + 1))
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-50 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
