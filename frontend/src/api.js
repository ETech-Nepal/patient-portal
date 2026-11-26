// Thin API client for the patient-portal backend.
// The session token is passed in by callers (from AuthContext) — this module
// keeps no global state.
const BASE = import.meta.env.VITE_API_BASE || 'http://localhost:4100';

async function request(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const err = new Error(data?.error || `request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  requestOtp: (payload) => request('/auth/request-otp', { method: 'POST', body: payload }),
  verifyOtp: (payload) => request('/auth/verify-otp', { method: 'POST', body: payload }),
  logout: (token) => request('/auth/logout', { method: 'POST', token }),
  // Adds the browser's own request to the trace the backend sends, for the "Request" view.
  summary: async (token) => {
    const data = await request('/me/summary', { token });
    const browser = { method: 'GET', url: `${BASE}/me/summary`, headers: { Authorization: 'Bearer <patient session, hidden>' } };
    return { ...data, trace: { browser, ...data.trace } };
  },
};
