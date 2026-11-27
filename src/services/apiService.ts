// [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
// import axios from 'axios';
//
// const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
//
// const api = axios.create({
//   baseURL: API_BASE_URL,
//   timeout: 15000, // 15 seconds timeout
//   headers: {
//     'Content-Type': 'application/json',
//   },
// });
//
// // Add a request interceptor to add the auth token to every request
// api.interceptors.request.use(
//   (config) => {
//     const token = localStorage.getItem('token');
//     if (token) {
//       config.headers.Authorization = `Bearer ${token}`;
//     }
//
//     const workspaceId = localStorage.getItem('taskmate_current_workspace');
//     if (workspaceId) {
//       config.headers['x-workspace-id'] = workspaceId;
//     }
//
//     console.log(`[API Request] ${config.method?.toUpperCase()} ${config.url}`);
//     return config;
//   },
//   (error) => {
//     console.error('[API Request Error]', error);
//     return Promise.reject(error);
//   }
// );
//
// // Add a response interceptor to handle token expiration and common errors
// api.interceptors.response.use(
//   (response) => {
//     return response;
//   },
//   (error) => {
//     if (error.code === 'ECONNABORTED') {
//       console.error('[API Timeout] The request took too long.');
//     } else if (!error.response) {
//       console.error('[API Network Error] Please check your internet connection.');
//     } else {
//       const status = error.response.status;
//       const message = error.response.data?.error || error.response.data?.message || 'An unexpected error occurred';
//
//       console.error(`[API Error ${status}]`, message);
//
//       if (status === 401) {
//         localStorage.removeItem('token');
//         localStorage.removeItem('user');
//         if (window.location.pathname !== '/auth') {
//           window.location.href = '/auth';
//         }
//       }
//     }
//     return Promise.reject(error);
//   }
// );

type ApiStubResponse<T = any> = Promise<{ data: T }>;

const disabledRequest = <T = any>(method: string, url: string): ApiStubResponse<T> => {
  if (import.meta.env.DEV) {
    console.warn(`[Legacy API Disabled] Skipped ${method.toUpperCase()} ${url}`);
  }
  return Promise.resolve({ data: null as T });
};

const api = {
  get: <T = any>(url: string, _config?: any): ApiStubResponse<T> => disabledRequest<T>('GET', url),
  post: <T = any>(url: string, _data?: any, _config?: any): ApiStubResponse<T> => disabledRequest<T>('POST', url),
  put: <T = any>(url: string, _data?: any, _config?: any): ApiStubResponse<T> => disabledRequest<T>('PUT', url),
  patch: <T = any>(url: string, _data?: any, _config?: any): ApiStubResponse<T> => disabledRequest<T>('PATCH', url),
  delete: <T = any>(url: string, _config?: any): ApiStubResponse<T> => disabledRequest<T>('DELETE', url),
};

export default api;
