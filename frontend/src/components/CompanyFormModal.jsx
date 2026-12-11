import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Globe,
  Linkedin,
  Loader2,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import {
  createCompany,
  extractCompanyFromUrl,
  updateCompany,
} from '../api/companyApi.js';
import { DEFAULT_CATEGORIES, toDateInputValue } from '../utils/formatters.js';

const EMPTY_FORM = {
  companyName: '',
  website: '',
  careerPageUrl: '',
  linkedinUrl: '',
  category: 'Software Development',
  location: '',
  lastCheckedDate: '',
  notes: '',
  isFavorite: false,
  monitoringEnabled: false,
  monitoringSources: ['website', 'linkedin'],
};

export const CompanyFormModal = ({
  isOpen,
  initialCompany = null,
  categories = DEFAULT_CATEGORIES,
  onClose,
  onSaved,
}) => {
  const isEditing = Boolean(initialCompany);

  const [sourceUrl, setSourceUrl] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractMeta, setExtractMeta] = useState(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    if (initialCompany) {
      setForm({
        companyName: initialCompany.companyName || '',
        website: initialCompany.website || '',
        careerPageUrl: initialCompany.careerPageUrl || '',
        linkedinUrl: initialCompany.linkedinUrl || '',
        category: initialCompany.category || 'Software Development',
        location: initialCompany.location || '',
        lastCheckedDate: toDateInputValue(initialCompany.lastCheckedAt),
        notes: initialCompany.notes || '',
        isFavorite: Boolean(initialCompany.isFavorite),
        monitoringEnabled: Boolean(initialCompany.monitoringEnabled),
        monitoringSources: Array.isArray(initialCompany.monitoringSources)
          ? initialCompany.monitoringSources
          : ['website', 'linkedin'],
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setSourceUrl('');
    setExtractMeta(null);
    setError('');
  }, [isOpen, initialCompany]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleExtract = async () => {
    setError('');
    setExtractMeta(null);

    if (!sourceUrl.trim()) {
      setError('Paste a company website URL or LinkedIn company URL first.');
      return;
    }

    setExtracting(true);
    try {
      const result = await extractCompanyFromUrl(sourceUrl.trim());
      setExtractMeta(result);

      const extracted = result.extracted || {};
      setForm((prev) => ({
        ...prev,
        companyName: extracted.companyName || prev.companyName,
        website: extracted.website || prev.website,
        careerPageUrl: extracted.careerPageUrl || prev.careerPageUrl,
        linkedinUrl: extracted.linkedinUrl || prev.linkedinUrl,
        category: extracted.category || prev.category,
      }));
    } catch (err) {
      setError(err.message || 'Could not extract information from that URL.');
    } finally {
      setExtracting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.companyName.trim()) {
      setError('Company name is required.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        companyName: form.companyName.trim(),
        website: form.website.trim(),
        careerPageUrl: form.careerPageUrl.trim(),
        linkedinUrl: form.linkedinUrl.trim(),
        category: form.category,
        location: form.location.trim(),
        lastCheckedAt: form.lastCheckedDate
          ? new Date(`${form.lastCheckedDate}T12:00:00`).toISOString()
          : null,
        notes: form.notes.trim(),
        isFavorite: Boolean(form.isFavorite),
        monitoringEnabled: Boolean(form.monitoringEnabled),
        monitoringSources: form.monitoringSources,
      };

      const res = isEditing
        ? await updateCompany(initialCompany.id, payload)
        : await createCompany(payload);

      onSaved(res.company, isEditing ? 'updated' : 'created');
    } catch (err) {
      setError(err.message || 'Failed to save company.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden my-8">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isEditing ? 'Edit Company' : 'Add Company'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEditing
                ? 'Update company links, category, or notes'
                : 'Paste a website or LinkedIn company URL to auto-fill, or enter details manually'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Step 1: URL Extraction (shown in Add mode) */}
          {!isEditing && (
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2.5">
              <label
                htmlFor="extract-url"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Quick Extract from URL
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="extract-url"
                  type="text"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleExtract();
                    }
                  }}
                  placeholder="https://company.com or linkedin.com/company/..."
                  className="flex-1 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleExtract}
                  disabled={extracting}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium disabled:opacity-60 transition cursor-pointer shrink-0"
                >
                  {extracting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>{extracting ? 'Extracting...' : 'Extract Info'}</span>
                </button>
              </div>

              {extractMeta && (
                <div className="space-y-2 pt-1">
                  {extractMeta.existingDuplicate && (
                    <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Duplicate detected: <strong>{extractMeta.existingDuplicate.companyName}</strong> is already saved in your directory (matched {extractMeta.existingDuplicate.matchedField}).
                      </span>
                    </div>
                  )}

                  {extractMeta.extractionStatus === 'success' && (
                    <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Metadata extracted. Please review and adjust the fields below before saving.
                      </span>
                    </div>
                  )}

                  {extractMeta.warnings?.map((warning, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{warning}</span>
                    </div>
                  ))}

                  {extractMeta.extracted?.description && (
                    <p className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-2">
                      <span className="font-semibold text-slate-700">Site meta description:</span>{' '}
                      {extractMeta.extracted.description}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {/* Step 2: Editable Review & Save Form */}
          <form id="company-form" onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="companyName"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Company Name <span className="text-red-500">*</span>
              </label>
              <input
                id="companyName"
                type="text"
                required
                value={form.companyName}
                onChange={(e) => updateField('companyName', e.target.value)}
                placeholder="e.g. Brain Station 23"
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="website"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Official Website
                </label>
                <div className="relative">
                  <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="website"
                    type="text"
                    value={form.website}
                    onChange={(e) => updateField('website', e.target.value)}
                    placeholder="https://example.com"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="linkedinUrl"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  LinkedIn Company Page
                </label>
                <div className="relative">
                  <Linkedin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="linkedinUrl"
                    type="text"
                    value={form.linkedinUrl}
                    onChange={(e) => updateField('linkedinUrl', e.target.value)}
                    placeholder="https://linkedin.com/company/..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="careerPageUrl"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Public Career Page URL
              </label>
              <div className="relative">
                <Briefcase className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="careerPageUrl"
                  type="text"
                  value={form.careerPageUrl}
                  onChange={(e) => updateField('careerPageUrl', e.target.value)}
                  placeholder="https://example.com/careers (used for 24h job monitoring)"
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="category"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Category
                </label>
                <select
                  id="category"
                  value={form.category}
                  onChange={(e) => updateField('category', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="location"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Location
                </label>
                <input
                  id="location"
                  type="text"
                  value={form.location}
                  onChange={(e) => updateField('location', e.target.value)}
                  placeholder="Dhaka, Bangladesh"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="lastCheckedDate"
                  className="block text-sm font-medium text-slate-700"
                >
                  Last Checked Date
                </label>
                {form.lastCheckedDate && (
                  <button
                    type="button"
                    onClick={() => updateField('lastCheckedDate', '')}
                    className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    Clear date
                  </button>
                )}
              </div>
              <input
                id="lastCheckedDate"
                type="date"
                value={form.lastCheckedDate}
                onChange={(e) => updateField('lastCheckedDate', e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="notes"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Notes
              </label>
              <textarea
                id="notes"
                rows={3}
                value={form.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                placeholder="Tech stack, hiring focus, or reminders..."
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.monitoringEnabled}
                    onChange={(e) =>
                      updateField('monitoringEnabled', e.target.checked)
                    }
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <Activity className="w-4 h-4 text-indigo-600" />
                  <span>Enable 24-hour Automated Job Monitoring</span>
                </label>
              </div>

              {form.monitoringEnabled && (
                <div className="flex flex-wrap items-center gap-4 pl-6 text-xs text-slate-600">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.monitoringSources.includes('website')}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...new Set([...form.monitoringSources, 'website'])]
                          : form.monitoringSources.filter((s) => s !== 'website');
                        updateField('monitoringSources', next);
                      }}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    <span>Public Career / Website</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.monitoringSources.includes('linkedin')}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...new Set([...form.monitoringSources, 'linkedin'])]
                          : form.monitoringSources.filter((s) => s !== 'linkedin');
                        updateField('monitoringSources', next);
                      }}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    <span>LinkedIn (Authorized Integration)</span>
                  </label>
                </div>
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.isFavorite}
                onChange={(e) => updateField('isFavorite', e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <Star
                className={`w-4 h-4 ${
                  form.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-slate-400'
                }`}
              />
              <span>Mark as favourite</span>
            </label>
          </form>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="company-form"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 transition cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {submitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Save Company'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
