import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:5000/api";

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Attach the saved authentication token to every API request.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("ecomvista_token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

// Clear an expired or invalid session.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("ecomvista_token");
      window.dispatchEvent(new Event("ecomvista:unauthorized"));
    }

    return Promise.reject(error);
  }
);

export const authApi = {
  register: (payload) => api.post("/auth/register", payload),
  login: (payload) => api.post("/auth/login", payload),
  me: () => api.get("/auth/me"),
  acceptInvitation: (payload) =>
  api.post("/auth/accept-invitation", payload),
  getInvitationPreview: (token) =>
  api.get(`/auth/invitation-preview/${encodeURIComponent(token)}`),

  // Password recovery
  requestPasswordReset: (payload) =>
    api.post("/auth/forgot-password", payload),

  verifyPasswordResetOtp: (payload) =>
    api.post("/auth/verify-reset-otp", payload),

  resetPassword: (payload) =>
    api.post("/auth/reset-password", payload),
};

export const businessApi = {
  // Employee Management
  employees: (businessId) =>
    api.get(`/businesses/${businessId}/employees`),

  employeeInvitations: (businessId) =>
    api.get(`/businesses/${businessId}/employees/invitations`),

  createEmployeeInvitation: (businessId, payload) =>
    api.post(
      `/businesses/${businessId}/employees/invitations`,
      payload
    ),

  revokeEmployeeInvitation: (businessId, invitationId) =>
    api.patch(
      `/businesses/${businessId}/employees/invitations/${invitationId}/revoke`
    ),

  updateEmployeeRoles: (businessId, membershipId, roles) =>
    api.patch(
      `/businesses/${businessId}/employees/${membershipId}/roles`,
      { roles }
    ),

  updateEmployeeStatus: (businessId, membershipId, isActive) =>
    api.patch(
      `/businesses/${businessId}/employees/${membershipId}/status`,
      { isActive }
    ),
  products: (businessId, params = {}) =>
    api.get(`/businesses/${businessId}/products`, { params }),

  inventorySummary: (businessId) =>
    api.get(`/businesses/${businessId}/inventory/summary`),

  lowStock: (businessId) =>
    api.get(`/businesses/${businessId}/inventory/low-stock`),


  orders: (businessId, params = {}) =>
    api.get(`/businesses/${businessId}/orders`, { params }),

  salesAnalytics: (businessId, params = {}) =>
    api.get(`/businesses/${businessId}/analytics/sales`, { params }),

  profitAnalytics: (businessId, params = {}) =>
    api.get(`/businesses/${businessId}/analytics/profit`, { params }),

  forecast: (businessId, params = {}) =>
    api.get(`/businesses/${businessId}/analytics/forecast`, { params }),

  recommendations: (businessId, params = {}) =>
    api.get(`/businesses/${businessId}/analytics/recommendations`, { params }),

  decisions: (businessId, params = {}) =>
    api.get(`/businesses/${businessId}/decisions`, { params }),

  datasets: (businessId, params = {}) =>
    api.get(`/businesses/${businessId}/datasets`, { params }),

  uploadDataset: (businessId, formData) =>
    api.post(
      `/businesses/${businessId}/datasets/upload`,
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      }
    ),

  importProductsDataset: (businessId, datasetId) =>
    api.post(
      `/businesses/${businessId}/datasets/${datasetId}/import`
    ),

  importSalesDataset: (businessId, datasetId) =>
    api.post(
      `/businesses/${businessId}/datasets/${datasetId}/import-sales`
    ),
      // Product management
  createProduct: (businessId, payload) =>
    api.post(`/businesses/${businessId}/products`, payload),

  updateProduct: (businessId, productId, payload) =>
    api.patch(`/businesses/${businessId}/products/${productId}`, payload),

  deleteProduct: (businessId, productId) =>
    api.delete(`/businesses/${businessId}/products/${productId}`),

  // Inventory
  inventoryHistory: (businessId, params = {}) =>
    api.get(`/businesses/${businessId}/inventory/history`, { params }),

  stockIn: (businessId, payload) =>
    api.post(`/businesses/${businessId}/inventory/stock-in`, payload),

  stockOut: (businessId, payload) =>
    api.post(`/businesses/${businessId}/inventory/stock-out`, payload),

  adjustStock: (businessId, payload) =>
    api.post(`/businesses/${businessId}/inventory/adjust`, payload),

  // Dataset inventory import
  importInventoryDataset: (businessId, datasetId) =>
    api.post(
      `/businesses/${businessId}/datasets/${datasetId}/import-inventory`
    ),

  // Decision Tracker
  createDecisionFromRecommendation: (businessId, recommendationId) =>
    api.post(
      `/businesses/${businessId}/decisions/from-recommendation`,
      { recommendationId }
    ),

  updateDecisionStatus: (businessId, decisionId, status) =>
    api.patch(
      `/businesses/${businessId}/decisions/${decisionId}/status`,
      { status }
    ),

  recordActualImpact: (businessId, decisionId, actualImpact) =>
    api.patch(
      `/businesses/${businessId}/decisions/${decisionId}/actual-impact`,
      { actualImpact }
    ),

  // Simulations
  simulatePricing: (businessId, payload) =>
    api.post(`/businesses/${businessId}/simulations/pricing`, payload),

  simulateDiscount: (businessId, payload) =>
    api.post(`/businesses/${businessId}/simulations/discount`, payload),
    saveSimulationScenario: (businessId, payload) =>
    api.post(`/businesses/${businessId}/simulations/scenarios`, payload),

  simulationScenarios: (businessId, params = {}) =>
    api.get(`/businesses/${businessId}/simulations/scenarios`, { params }),

  deleteSimulationScenario: (businessId, scenarioId) =>
    api.delete(
      `/businesses/${businessId}/simulations/scenarios/${scenarioId}`
    ),
};

export function getApiErrorMessage(error) {
  return (
    error.response?.data?.message ||
    error.message ||
    "Something went wrong. Please try again."
  );
}
