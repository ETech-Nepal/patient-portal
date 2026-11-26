import axios from 'axios';
import https from 'node:https';
import { config } from '../config.js';
import { getSystemToken } from '../lib/keycloak.js';

// The BFF talks to the mediator ONLY through OpenHIM's patient-portal channel,
// authenticated as a *system* client:
//   - Keycloak mode  → Bearer <client-credentials token>  (production)
//   - Basic mode     → OpenHIM client id/password         (local dev fallback)
// The mediator owns all FHIR/JeMPI orchestration; this client just calls its two
// endpoints. For /summary we forward the patient's token so the mediator can
// verify who the request is really for and scope the data to them.
const client = axios.create({
  baseURL: config.OPENHIM_PORTAL_URL,
  timeout: config.FHIR_TIMEOUT_MS,
  headers: { Accept: 'application/json' },
  httpsAgent: config.OPENHIM_TRUST_SELF_SIGNED ? new https.Agent({ rejectUnauthorized: false }) : undefined,
});

// Attach system auth on every request.
client.interceptors.request.use(async (cfg) => {
  if (config.SYSTEM_AUTH_MODE === 'keycloak') {
    cfg.headers.Authorization = `Bearer ${await getSystemToken()}`;
  } else {
    cfg.auth = { username: config.OPENHIM_CLIENT_ID, password: config.OPENHIM_CLIENT_PASSWORD };
  }
  return cfg;
});

/**
 * Pre-auth identity lookup used to send an OTP. Returns
 * { found, goldenUid, phone, displayName }. System-scoped — the golden UID is
 * derived server-side, never supplied by the browser.
 */
export async function resolveIdentity({ healthId, phone }) {
  const { data } = await client.get('/resolve', { params: { healthId, phone } });
  return data;
}

/**
 * Patient-scoped aggregate view. `patientToken` is forwarded so the mediator
 * verifies it, extracts the golden UID, and returns only that patient's records.
 */
export async function fetchSummary(patientToken) {
  const { data } = await client.get('/summary', {
    headers: { 'X-Patient-Token': patientToken },
  });
  return data;
}
