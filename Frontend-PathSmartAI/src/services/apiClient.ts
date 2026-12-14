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
    // Normalize success response
    return normalizeResponse(response.data);
  },
  (error) => {
    // Handle timeout
    if (error.code === 'ECONNABORTED') {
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
