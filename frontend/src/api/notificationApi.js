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

export const fetchNotifications = (params = {}) =>
  apiRequest(`/api/notifications${buildQueryString(params)}`, {
    method: 'GET',
  });

export const fetchUnreadNotificationCount = () =>
  apiRequest('/api/notifications/unread-count', {
    method: 'GET',
  });

export const markNotificationRead = (id) =>
  apiRequest(`/api/notifications/${id}/read`, {
    method: 'PATCH',
  });

export const markAllNotificationsRead = () =>
  apiRequest('/api/notifications/read-all', {
    method: 'PATCH',
  });
