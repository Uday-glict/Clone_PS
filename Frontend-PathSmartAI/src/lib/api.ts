import axios from "axios";
import { API_BASE_URL } from "@/config/env";

export const api = axios.create({
  baseURL: API_BASE_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("auth_token");
  if (token) {
    config.headers = config.headers || {};
    (config.headers as any).Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response && err.response.status === 401) {
      localStorage.removeItem("auth_token");
      window.location.href = `${import.meta.env.BASE_URL}auth/login`;
    }
    return Promise.reject(err);
  },
);

export const getGuide = () => api.get("/guide");
export const getNewTour = () => api.get("/guide/tours/new");
export const getProducts = () => api.get("/products");
export const getProductById = (productId: string) => api.get(`/products/${productId}`);
export const getTours = () => api.get("/tours");
export const getToursByProduct = (productId: string) => api.get(`/tours/product_id/${productId}`);
export const getTourById = (tourId: string) => api.get(`/tours/${tourId}`);
export const getToursByUser = (userId: string) => api.get(`/tours/user_id/${userId}`);
export const deleteTour = (id: string, userId: string) => api.post(`/tours/delete/${id}`, { user_id: userId });

export type CreateTourPayload = {
  product_id: string;
  user_id: string;
  tour_name: string;
  tour_goal: string;
  user_email?: string; // Optional if needed
};

export const createTour = (payload: CreateTourPayload) => api.post("/tours/create", payload);
export const updateTour = (id: string, payload: Partial<CreateTourPayload> & { status?: string; modified_by?: string }) => api.put(`/tours/${id}`, payload);

export const getSteps = (tourId: string) => api.get(`/tour-steps/${tourId}/MANUAL-GUIDE`);
// Alias for getSteps to match imports in other files
export const getTourSteps = (tourId: string) => api.get(`/tour-steps/${tourId}/MANUAL-GUIDE`);
export const getTourStepsPreview = (tourId: string, userId: string) => api.get(`/tour-steps/${tourId}/MANUAL-GUIDE`);

export const createStep = (payload: any) => api.post("/tour-steps", payload);
export const updateStep = (id: string, payload: any) => api.put(`/tour-steps/${id}`, payload);
export const deleteStep = (id: string) => api.delete(`/tour-steps/${id}`);
export const bulkCreateTourSteps = (tourId: string, userId: string, payload: any) =>
  api.post(`/tours/${tourId}/${userId}/steps/bulk`, payload);

export const getOnScreenGuidesByUser = (userId: string) => api.get(`/on-screen/by-user/${userId}`);
export const getOnScreenGuideById = (guideId: string) => api.get(`/on-screen/${guideId}`);
export const createOnScreenGuide = (payload: any) => api.post("/on-screen", payload);
export const updateOnScreenGuide = (id: string, payload: any) => api.put(`/on-screen/${id}`, payload);
export const deleteOnScreenGuide = (id: string) => api.delete(`/on-screen/${id}`);

export const getProductsByUser = (userId: string) => api.get(`/products/lists/${userId}`);
export const createProduct = (payload: any) => api.post("/products/create", payload);
export const updateProduct = (id: string, payload: any) => api.put(`/products/update/${id}`, payload);
export const deleteProduct = (id: string, data: { user_id: string; reason: string }) => api.delete(`/products/delete/${id}`, { data });

export const uploadFile = (formData: FormData) => api.post("/upload", formData, {
  headers: { "Content-Type": "multipart/form-data" },
});

// New export function with dynamic API path
export const generateGuideExport = (
  guideId: string,
  userId: string,
  type: 'MANUAL-GUIDE' | 'ONSCREEN-GUIDE',
  format: 'pdf' | 'docx' | 'html' | 'docs365' | 'docs360'
) =>
  api.get(`/api/tours/${guideId}/${userId}/${type}/${format}/docs`);

export const getIntegrationStatus = (userId: string) => api.get(`/status/${userId}`);
export const loginDocs365 = (userId: string, email: string) => api.post(`/login`, { userId, email }); // Though we use form submit for login to avoid CORS, this might be useful for checks if changed
export const refreshIntegrationToken = (userId: string, email: string) => api.get(`/refresh_token/${userId}/${email}`);

// AI Analysis
export const analyzeGuide = (payload: any) => api.post("/api/admin/guide/analyze", payload);
export const getOnScreenSession = (id: string) => api.get(`/on-screen/session/${id}/review`); // Added based on usage
export const createOnScreenStep = (payload: any) => api.post("/on-screen/session/step", payload);
export const exportTourDocs = (id: string, format: string) => api.get(`/tours/${id}/export/${format}`); // Placeholder if needed, but generateGuideExport covers it
