import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Plus,
} from 'lucide-react';
import {
  deleteCompany,
  downloadCompaniesExcel,
  fetchCompanies,
  runCompanyMonitorNow,
  toggleCompanyFavorite,
  updateCompanyCheck,
  updateCompanyMonitoring,
} from '../api/companyApi.js';
import { useNotifications } from '../context/NotificationContext.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { CompanyFilters } from '../components/CompanyFilters.jsx';
import { CompanyTable } from '../components/CompanyTable.jsx';
import { CompanyCards } from '../components/CompanyCards.jsx';
import { CompanyFormModal } from '../components/CompanyFormModal.jsx';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal.jsx';
import { DEFAULT_CATEGORIES } from '../utils/formatters.js';

const INITIAL_FILTERS = {
  q: '',
  category: '',
  location: '',
  checkStatus: '',
  isFavorite: false,
  sortBy: 'createdAt',
  sortOrder: 'desc',
  page: 1,
  limit: 12,
};

export const DashboardPage = () => {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [debouncedQuery, setDebouncedQuery] = useState({ q: '', location: '' });
  const [viewMode, setViewMode] = useState('table');

  const [companies, setCompanies] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [busyId, setBusyId] = useState('');
  const [monitoringId, setMonitoringId] = useState('');
  const [exporting, setExporting] = useState(false);
  const { refreshUnreadCount } = useNotifications();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery({ q: filters.q.trim(), location: filters.location.trim() });
    }, 280);
    return () => clearTimeout(timer);
  }, [filters.q, filters.location]);

  const buildActiveApiParams = useCallback(
    (includePagination = true) => ({
      q: debouncedQuery.q,
      category: filters.category,
      location: debouncedQuery.location,
      checkStatus: filters.checkStatus,
      isFavorite: filters.isFavorite ? 'true' : '',
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
      ...(includePagination ? { page: filters.page, limit: filters.limit } : {}),
    }),
    [
      debouncedQuery.q,
      debouncedQuery.location,
      filters.category,
      filters.checkStatus,
      filters.isFavorite,
      filters.sortBy,
      filters.sortOrder,
      filters.page,
      filters.limit,
    ]
  );

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchCompanies(buildActiveApiParams(true));
      setCompanies(data.companies || []);
      if (data.pagination) setPagination(data.pagination);
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        setCategories(data.categories);
      }
    } catch (err) {
      setError(err.message || 'Failed to load companies.');
    } finally {
      setLoading(false);
    }
  }, [buildActiveApiParams]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  const showNotice = (message) => {
    setNotice(message);
    setTimeout(() => {
      setNotice((current) => (current === message ? '' : current));
    }, 4000);
  };

  const handleFilterChange = (patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
  };

  const handleToggleFavorite = async (company) => {
    setBusyId(company.id);
    setError('');
    try {
      const res = await toggleCompanyFavorite(company.id);
      setCompanies((prev) =>
        prev.map((item) => (item.id === company.id ? res.company : item))
      );
      if (filters.isFavorite && !res.company.isFavorite) {
        loadCompanies();
      }
    } catch (err) {
      setError(err.message || 'Could not update favourite status.');
    } finally {
      setBusyId('');
    }
  };

  const handleMarkChecked = async (company) => {
    setBusyId(company.id);
    setError('');
    try {
      const res = await updateCompanyCheck(company.id);
      setCompanies((prev) =>
        prev.map((item) => (item.id === company.id ? res.company : item))
      );
      showNotice(`Updated last-checked date for ${company.companyName}.`);
    } catch (err) {
      setError(err.message || 'Could not update check status.');
    } finally {
      setBusyId('');
    }
  };

  const handleResetCheck = async (company) => {
    setBusyId(company.id);
    setError('');
    try {
      const res = await updateCompanyCheck(company.id, null);
      setCompanies((prev) =>
        prev.map((item) => (item.id === company.id ? res.company : item))
      );
      showNotice(`Cleared check status for ${company.companyName}.`);
    } catch (err) {
      setError(err.message || 'Could not clear check status.');
    } finally {
      setBusyId('');
    }
  };

  const handleToggleMonitoring = async (company) => {
    setBusyId(company.id);
    setError('');
    try {
      const res = await updateCompanyMonitoring(company.id, {
        monitoringEnabled: !company.monitoringEnabled,
      });
      setCompanies((prev) =>
        prev.map((item) => (item.id === company.id ? res.company : item))
      );
      showNotice(res.message || 'Updated monitoring setting.');
    } catch (err) {
      setError(err.message || 'Could not update monitoring setting.');
    } finally {
      setBusyId('');
    }
  };

  const handleRunMonitorNow = async (company) => {
    setMonitoringId(company.id);
    setError('');
    try {
      const res = await runCompanyMonitorNow(company.id);
      setCompanies((prev) =>
        prev.map((item) => (item.id === company.id ? res.company : item))
      );
      if (res.newJobs?.length > 0) {
        await refreshUnreadCount();
      }
      showNotice(
        `${company.companyName}: ${res.message} (${res.jobsFound || 0} found, ${res.newJobs?.length || 0} new).`
      );
    } catch (err) {
      setError(err.message || 'Manual job monitoring failed.');
    } finally {
      setMonitoringId('');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await deleteCompany(deleteTarget.id);
      const removedName = deleteTarget.companyName;
      setDeleteTarget(null);
      showNotice(`Removed "${removedName}" from your directory.`);
      loadCompanies();
    } catch (err) {
      setError(err.message || 'Could not delete company.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    setError('');
    try {
      await downloadCompaniesExcel(buildActiveApiParams(false));
      showNotice('Excel export downloaded.');
    } catch (err) {
      setError(err.message || 'Failed to export Excel file.');
    } finally {
      setExporting(false);
    }
  };

  const handleSaved = (savedCompany, mode) => {
    setModalOpen(false);
    setEditingCompany(null);
    showNotice(
      mode === 'created'
        ? `Added "${savedCompany.companyName}" to your directory.`
        : `Updated "${savedCompany.companyName}".`
    );
    loadCompanies();
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Company Directory
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Keep Bangladeshi software &amp; IT company links organized for periodic LinkedIn job checks.
              {!loading && (
                <span className="ml-2 font-semibold text-slate-700">
                  ({pagination.total} {pagination.total === 1 ? 'company' : 'companies'})
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exporting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold shadow-xs disabled:opacity-60 transition cursor-pointer"
            >
              {exporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>{exporting ? 'Exporting...' : 'Export Excel'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingCompany(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Company</span>
            </button>
          </div>
        </div>

        {/* Filters & Controls */}
        <CompanyFilters
          filters={filters}
          categories={categories}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onFilterChange={handleFilterChange}
          onResetFilters={handleResetFilters}
        />

        {/* Feedback Banners */}
        {notice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium">
            {notice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {/* Directory Content */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 flex items-center justify-center gap-3 text-slate-600 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
            <span>Loading companies...</span>
          </div>
        ) : companies.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
              <Building2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              No companies found
            </h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              {filters.q ||
              filters.category ||
              filters.location ||
              filters.checkStatus ||
              filters.isFavorite
                ? 'Try clearing or adjusting your search filters to see saved companies.'
                : 'Start building your personal directory by adding a company website or LinkedIn page URL.'}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditingCompany(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Company</span>
              </button>
            </div>
          </div>
        ) : viewMode === 'table' ? (
          <CompanyTable
            companies={companies}
            busyId={busyId}
            monitoringId={monitoringId}
            onToggleFavorite={handleToggleFavorite}
            onMarkChecked={handleMarkChecked}
            onResetCheck={handleResetCheck}
            onToggleMonitoring={handleToggleMonitoring}
            onRunMonitorNow={handleRunMonitorNow}
            onEdit={(company) => {
              setEditingCompany(company);
              setModalOpen(true);
            }}
            onDelete={(company) => setDeleteTarget(company)}
          />
        ) : (
          <CompanyCards
            companies={companies}
            busyId={busyId}
            monitoringId={monitoringId}
            onToggleFavorite={handleToggleFavorite}
            onMarkChecked={handleMarkChecked}
            onResetCheck={handleResetCheck}
            onToggleMonitoring={handleToggleMonitoring}
            onRunMonitorNow={handleRunMonitorNow}
            onEdit={(company) => {
              setEditingCompany(company);
              setModalOpen(true);
            }}
            onDelete={(company) => setDeleteTarget(company)}
          />
        )}

        {/* Pagination */}
        {!loading && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between bg-white rounded-xl border border-slate-200 px-4 py-3 text-sm">
            <span className="text-slate-600">
              Page <strong className="text-slate-900">{pagination.page}</strong> of{' '}
              <strong className="text-slate-900">{pagination.totalPages}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() =>
                  handleFilterChange({ page: Math.max(1, pagination.page - 1) })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() =>
                  handleFilterChange({
                    page: Math.min(pagination.totalPages, pagination.page + 1),
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </main>

      <CompanyFormModal
        isOpen={modalOpen}
        initialCompany={editingCompany}
        categories={categories}
        onClose={() => {
          setModalOpen(false);
          setEditingCompany(null);
        }}
        onSaved={handleSaved}
      />

      <ConfirmDeleteModal
        company={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
