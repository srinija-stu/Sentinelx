import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const authApi = {
  login: (email, password, remember_me = false) =>
    api.post('/auth/login', { email, password, remember_me }).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
  forgotPassword: (email) =>
    api.post('/auth/forgot-password', { email }).then((r) => r.data),
};

export const usersApi = {
  list: (role) => api.get('/users', { params: role ? { role } : {} }).then((r) => r.data),
  roster: () => api.get('/users/roster').then((r) => r.data),
  create: (payload) => api.post('/users', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/users/${id}`, payload).then((r) => r.data),
  deactivate: (id) => api.delete(`/users/${id}`).then((r) => r.data),
};

export const eventsApi = {
  list: (params = {}) => api.get('/events', { params }).then((r) => r.data),
  create: (payload) => api.post('/events', payload).then((r) => r.data),
  simulate: (payload) => api.post('/events/simulate', payload).then((r) => r.data),
};

export const incidentsApi = {
  list: (params = {}) => api.get('/incidents', { params }).then((r) => r.data),
  get: (id) => api.get(`/incidents/${id}`).then((r) => r.data),
  create: (payload) => api.post('/incidents', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/incidents/${id}`, payload).then((r) => r.data),
  investigate: (id, force = true) =>
    api.post(`/incidents/${id}/investigate`, null, { params: { force } }).then((r) => r.data),
  addNote: (id, note) => api.post(`/incidents/${id}/notes`, { note }).then((r) => r.data),
  confirmOutcome: (id, payload) =>
    api.post(`/incidents/${id}/outcome`, payload).then((r) => r.data),
};

export const memoryApi = {
  list: (params = {}) => api.get('/memory', { params }).then((r) => r.data),
  retain: (payload) => api.post('/memory/retain', payload).then((r) => r.data),
  recall: (payload) => api.post('/memory/recall', payload).then((r) => r.data),
};

export const approvalsApi = {
  list: (decision) =>
    api.get('/approvals', { params: decision ? { decision } : {} }).then((r) => r.data),
  decide: (id, payload) => api.post(`/approvals/${id}/decision`, payload).then((r) => r.data),
};

export const reportsApi = {
  incidents: () => api.get('/reports/incidents').then((r) => r.data),
  audit: () => api.get('/reports/audit').then((r) => r.data),
  compliance: () => api.get('/reports/compliance').then((r) => r.data),
  downloadCsvUrl: (type) => `/api/reports/${type}?format=csv`,
};

export const systemApi = {
  overview: () => api.get('/system/overview').then((r) => r.data),
  agents: () => api.get('/system/agents').then((r) => r.data),
  settings: () => api.get('/system/settings').then((r) => r.data),
  updateSetting: (key, value) => api.put('/system/settings', { key, value }).then((r) => r.data),
  auditLogs: (params = {}) => api.get('/system/audit-logs', { params }).then((r) => r.data),
  threatIntel: () => api.get('/system/threat-intel').then((r) => r.data),
};

export default api;
