import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Archive,
  Briefcase,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Loader2,
  MapPin,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteJob,
  fetchJobById,
  fetchJobs,
  updateJobStatus,
} from '../api/jobApi.js';
import { fetchCompanies } from '../api/companyApi.js';
import { Navbar } from '../components/Navbar.jsx';
import { formatDisplayDate, isSafeHttpUrl } from '../utils/formatters.js';

export const JobsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCompanyId = searchParams.get('companyId') || '';
  const selectedJobId = searchParams.get('jobId') || '';

  const [jobs, setJobs] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  });

  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [companyId, setCompanyId] = useState(initialCompanyId);
  const [source, setSource] = useState('');
  const [status, setStatus] = useState('active');
  const [page, setPage] = useState(1);

  const [selectedJob, setSelectedJob] = useState(null);
  const [loadingSelectedJob, setLoadingSelectedJob] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(q.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    fetchCompanies({ page: 1, limit: 100, sortBy: 'companyName', sortOrder: 'asc' })
      .then((data) => setCompanies(data.companies || []))
      .catch(() => {});
  }, []);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchJobs({
        q: debouncedQ,
        companyId,
        source,
        status,
        page,
        limit: 15,
      });
      setJobs(data.jobs || []);
      if (data.pagination) setPagination(data.pagination);
    } catch (err) {
      setError(err.message || 'Failed to load detected jobs.');
    } finally {
      setLoading(false);
    }
  }, [debouncedQ, companyId, source, status, page]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    const paramCompanyId = searchParams.get('companyId') || '';
    if (paramCompanyId !== companyId) {
      setCompanyId(paramCompanyId);
      setPage(1);
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedJobId) {
      setSelectedJob(null);
      return;
    }

    const fromList = jobs.find((item) => item.id === selectedJobId);
    if (fromList) {
      setSelectedJob(fromList);
      return;
    }

    let cancelled = false;
    setLoadingSelectedJob(true);
    fetchJobById(selectedJobId)
      .then((data) => {
        if (!cancelled && data?.job) {
          setSelectedJob(data.job);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || 'Could not load job details.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSelectedJob(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedJobId, jobs]);

  const openJobDetails = (job) => {
    setSelectedJob(job);
    const next = new URLSearchParams(searchParams);
    next.set('jobId', job.id);
    setSearchParams(next);
  };

  const closeJobDetails = () => {
    setSelectedJob(null);
    const next = new URLSearchParams(searchParams);
    next.delete('jobId');
    setSearchParams(next);
  };

  const handleToggleArchive = async (job) => {
    setBusyId(job.id);
    setError('');
    try {
      const nextStatus = job.status === 'active' ? 'archived' : 'active';
      const res = await updateJobStatus(job.id, nextStatus);
      if (selectedJob?.id === job.id && res?.job) {
        setSelectedJob({ ...res.job, companyName: job.companyName || res.job.companyName });
      }
      loadJobs();
    } catch (err) {
      setError(err.message || 'Could not update job status.');
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (job) => {
    setBusyId(job.id);
    setError('');
    try {
      await deleteJob(job.id);
      if (selectedJob?.id === job.id) {
        closeJobDetails();
      }
      loadJobs();
    } catch (err) {
      setError(err.message || 'Could not delete job.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Detected Job Opportunities
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Jobs discovered across your monitored Bangladeshi software companies.
            {!loading && (
              <span className="ml-2 font-semibold text-slate-700">
                ({pagination.total} {pagination.total === 1 ? 'job' : 'jobs'})
              </span>
            )}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search job title or location..."
              className="w-full pl-10 pr-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={companyId}
              onChange={(e) => {
                setCompanyId(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by company"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All Companies</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by source"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All Sources</option>
              <option value="website">Website</option>
              <option value="linkedin">LinkedIn</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by status"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="active">Active Jobs</option>
              <option value="archived">Archived Jobs</option>
              <option value="">All Statuses</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 flex items-center justify-center gap-3 text-slate-600 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
            <span>Loading jobs...</span>
          </div>
        ) : jobs.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
              <Briefcase className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              No jobs detected yet
            </h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Add a company&apos;s public Career Page URL and run a check or enable 24-hour monitoring in the Directory.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {jobs.map((job) => {
              const isBusy = busyId === job.id;
              return (
                <article
                  key={job.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openJobDetails(job)}
                        className="text-left text-base font-bold text-slate-900 hover:text-indigo-700 transition cursor-pointer"
                      >
                        {job.jobTitle}
                      </button>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border uppercase ${
                          job.source === 'linkedin'
                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {job.source}
                      </span>
                      {job.employmentType && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
                          {job.employmentType}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      {job.companyName && (
                        <span className="font-semibold text-indigo-700">
                          {job.companyName}
                        </span>
                      )}
                      {job.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          {job.location}
                        </span>
                      )}
                      <span>
                        Detected: {formatDisplayDate(job.firstDetectedAt)}
                      </span>
                      {job.publishedAt && (
                        <span>
                          Published: {formatDisplayDate(job.publishedAt)}
                        </span>
                      )}
                    </div>

                    {job.description && (
                      <p className="text-xs text-slate-500 line-clamp-2 pt-1 max-w-3xl">
                        {job.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openJobDetails(job)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Details</span>
                    </button>
                    {isSafeHttpUrl(job.jobUrl) && (
                      <a
                        href={job.jobUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition"
                      >
                        <span>View Job</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleArchive(job)}
                      title={job.status === 'active' ? 'Archive job' : 'Restore job'}
                      className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    >
                      {job.status === 'active' ? (
                        <Archive className="w-4 h-4" />
                      ) : (
                        <RotateCcw className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(job)}
                      title="Delete job"
                      className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              );
            })}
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

      {(selectedJob || loadingSelectedJob) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeJobDetails();
          }}
        >
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-slate-900">
                  {selectedJob?.jobTitle || 'Loading job details...'}
                </h3>
                {selectedJob?.companyName && (
                  <p className="text-sm font-medium text-indigo-700 mt-0.5">
                    {selectedJob.companyName}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeJobDetails}
                aria-label="Close job details"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingSelectedJob && !selectedJob ? (
              <div className="p-10 flex items-center justify-center gap-3 text-sm text-slate-600">
                <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
                <span>Loading job details...</span>
              </div>
            ) : (
              selectedJob && (
                <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border uppercase ${
                        selectedJob.source === 'linkedin'
                          ? 'bg-sky-50 text-sky-700 border-sky-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      Source: {selectedJob.source}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-medium capitalize">
                      Status: {selectedJob.status}
                    </span>
                    {selectedJob.employmentType && (
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-medium">
                        {selectedJob.employmentType}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 bg-slate-50 rounded-xl p-3.5 border border-slate-200">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>
                        <strong>Location:</strong> {selectedJob.location || 'Not specified'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>
                        <strong>First Detected:</strong>{' '}
                        {formatDisplayDate(selectedJob.firstDetectedAt)}
                      </span>
                    </div>
                    {selectedJob.publishedAt && (
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>
                          <strong>Published:</strong>{' '}
                          {formatDisplayDate(selectedJob.publishedAt)}
                        </span>
                      </div>
                    )}
                    {selectedJob.sourceJobId && (
                      <div className="truncate">
                        <strong>Source Job ID:</strong> {selectedJob.sourceJobId}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Job Description
                    </h4>
                    <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                      {selectedJob.description ||
                        'No description was provided by the public job listing.'}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === selectedJob.id}
                        onClick={() => handleToggleArchive(selectedJob)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        {selectedJob.status === 'active' ? (
                          <>
                            <Archive className="w-3.5 h-3.5" />
                            <span>Archive</span>
                          </>
                        ) : (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restore</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === selectedJob.id}
                        onClick={() => handleDelete(selectedJob)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>

                    {isSafeHttpUrl(selectedJob.jobUrl) && (
                      <a
                        href={selectedJob.jobUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition"
                      >
                        <span>Open Original Job Posting</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};
