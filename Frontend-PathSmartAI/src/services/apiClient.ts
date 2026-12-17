import axios from 'axios';
import { normalizeResponse } from '../utils/responseHandler';
import axiosRetry from 'axios-retry';
import { API_BASE_URL } from '@/config/env';

/**
 * Centralized API Client using Axios.
 * baseURL comes from VITE_API_BASE_URL and falls back to http://localhost:3000.
 */
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000, // 30 seconds timeout
  headers: {
    'Content-Type': 'application/json',
  },
});

// Configure retry logic
axiosRetry(apiClient, { 
  retries: 3, 
  retryDelay: axiosRetry.exponentialDelay,
  retryCondition: (error) => {
    if (error.config?.url?.includes("/import-preview")) return false;
    // Only retry on network errors or 5xx status codes
    return axiosRetry.isNetworkOrIdempotentRequestError(error) || 
           (error.response?.status ? error.response.status >= 500 : false);
  }
});

// Request interceptor for Auth Token
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("auth_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor for normalization and error handling
apiClient.interceptors.response.use(
  (response) => {
    // Older Knowledge Hub articles contain absolute development URLs in nested HTML and JSON.
    if (response.config.url?.startsWith('/knowledge/') && response.data && typeof response.data === 'object'
        && !(response.data instanceof Blob) && !(response.data instanceof ArrayBuffer)) {
      const replaceLocalMedia = (value: unknown): unknown => {
        if (typeof value === 'string') {
          return value.replace(/https?:\/\/(?:localhost|127\.0\.0\.1):3000(?=\/uploads\/(?:[a-f0-9-]{36}\/){0,2}[a-f0-9-]{36}\.)/gi, () => API_BASE_URL);
        }
        if (value && typeof value === 'object') {
          const fields = value as Record<string, unknown>;
          for (const key of Object.keys(fields)) fields[key] = replaceLocalMedia(fields[key]);
        }
        return value;
      };
      replaceLocalMedia(response.data);
    }
    // Normalize success response
    return normalizeResponse(response.data);
  },
  (error) => {
    // Handle timeout
    if (error.code === 'ECONNABORTED') {
       if (error.config?.url === '/knowledge/articles/import-preview') {
         return Promise.reject(new Error('Import preview timed out after 2 minutes. The server may still be processing your file. Check the article before retrying.'));
       }
       return Promise.reject(new Error('API request timed out. Please try again.'));
    }

    // Handle network errors
    if (!error.response) {
       return Promise.reject(new Error('Network error. Please check your connection.'));
    }

    // Handle specific status codes
    if (error.response.status === 401) {
      localStorage.removeItem("auth_token");
      const loginPath = `${import.meta.env.BASE_URL}auth/login`;
      if (window.location.pathname !== loginPath) {
        window.location.href = loginPath;
      }
    }
    
    // Propagate the error to be handled by handleApiError
    return Promise.reject(error);
  }
);
