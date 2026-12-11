import { apiRequest } from './client.js';

export const registerUser = (payload) =>
  apiRequest('/api/auth/register', {
    method: 'POST',
    body: payload,
  });

export const loginUser = (payload) =>
  apiRequest('/api/auth/login', {
    method: 'POST',
    body: payload,
  });

export const logoutUser = () =>
  apiRequest('/api/auth/logout', {
    method: 'POST',
  });

export const fetchCurrentUser = () =>
  apiRequest('/api/auth/me', {
    method: 'GET',
  });
