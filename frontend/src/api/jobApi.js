import { apiRequest } from './client.js';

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

export const fetchJobs = (params = {}) =>
  apiRequest(`/api/jobs${buildQueryString(params)}`, {
    method: 'GET',
  });

export const fetchJobById = (id) =>
  apiRequest(`/api/jobs/${id}`, {
    method: 'GET',
  });

export const updateJobStatus = (id, status) =>
  apiRequest(`/api/jobs/${id}`, {
    method: 'PATCH',
    body: { status },
  });

export const deleteJob = (id) =>
  apiRequest(`/api/jobs/${id}`, {
    method: 'DELETE',
  });
