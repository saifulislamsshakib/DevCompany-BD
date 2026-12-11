import { ApiError, apiRequest, buildApiUrl } from './client.js';

const buildQueryString = (params = {}) => {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
};

export const fetchCompanies = (params = {}) =>
  apiRequest(`/api/companies${buildQueryString(params)}`, {
    method: 'GET',
  });

export const extractCompanyFromUrl = (url) =>
  apiRequest('/api/companies/extract', {
    method: 'POST',
    body: { url },
  });

export const createCompany = (payload) =>
  apiRequest('/api/companies', {
    method: 'POST',
    body: payload,
  });

export const updateCompany = (id, payload) =>
  apiRequest(`/api/companies/${id}`, {
    method: 'PATCH',
    body: payload,
  });

export const toggleCompanyFavorite = (id, isFavorite = undefined) =>
  apiRequest(`/api/companies/${id}/favorite`, {
    method: 'PATCH',
    body: isFavorite === undefined ? {} : { isFavorite },
  });

export const updateCompanyCheck = (id, lastCheckedAt = undefined) =>
  apiRequest(`/api/companies/${id}/check`, {
    method: 'PATCH',
    body: lastCheckedAt === undefined ? {} : { lastCheckedAt },
  });

export const deleteCompany = (id) =>
  apiRequest(`/api/companies/${id}`, {
    method: 'DELETE',
  });

export const updateCompanyMonitoring = (id, payload = {}) =>
  apiRequest(`/api/companies/${id}/monitoring`, {
    method: 'PATCH',
    body: payload,
  });

export const runCompanyMonitorNow = (id) =>
  apiRequest(`/api/companies/${id}/monitor`, {
    method: 'POST',
  });

export const fetchMonitoringLogs = (params = {}) =>
  apiRequest(`/api/monitoring/logs${buildQueryString(params)}`, {
    method: 'GET',
  });

export const fetchMonitoringConfig = () =>
  apiRequest('/api/monitoring/config', {
    method: 'GET',
  });

export const downloadCompaniesExcel = async (params = {}) => {
  const response = await fetch(buildApiUrl(`/api/companies/export${buildQueryString(params)}`), {
    method: 'GET',
    credentials: 'include',
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new ApiError(
      response.status,
      payload?.error || 'Failed to export companies to Excel.'
    );
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/i);
  const filename = match ? match[1] : 'devcompany-bd-companies.xlsx';

  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(blobUrl);
};
