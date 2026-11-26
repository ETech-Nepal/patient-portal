import axios from 'axios';
import https from 'node:https';
import { config } from '../config.js';
import { createServiceToken } from '../lib/serviceToken.js';

// The BFF talks to the mediator ONLY through OpenHIM's patient-portal channel,
// authenticated as the system client `patient-portal` (private_key_jwt + DPoP).
// The mediator owns all FHIR/JeMPI orchestration; this client just calls its two
// endpoints. For /summary we forward the patient's token so the mediator can
// verify who the request is really for and scope the data to them.
const client = axios.create({
  baseURL: config.OPENHIM_TX_URL,
  timeout: config.FHIR_TIMEOUT_MS,
  headers: { Accept: 'application/json' },
  httpsAgent: config.OPENHIM_TRUST_SELF_SIGNED ? new https.Agent({ rejectUnauthorized: false }) : undefined,
});

const authHeaders = createServiceToken({
  tokenUrl: config.KEYCLOAK_TOKEN_URL,
  audience: config.KEYCLOAK_ISSUER,
  clientId: config.PORTAL_CLIENT_ID,
  keyPath: config.PORTAL_CLIENT_KEY_PATH,
});

// OpenHIM checks the DPoP proof's htu against its public URL, not the internal one used here.
client.interceptors.request.use(async (cfg) => {
  const url = `${config.OPENHIM_PUBLIC_BASE_URL.replace(/\/$/, '')}${cfg.url}`;
  Object.assign(cfg.headers, await authHeaders(cfg.method ?? 'get', url));
  return cfg;
});

/**
 * Pre-auth identity lookup used to send an OTP. Returns
 * { found, goldenUid, phone, displayName }. System-scoped — the golden UID is
 * derived server-side, never supplied by the browser.
 */
export async function resolveIdentity({ healthId, phone }) {
  const { data } = await client.get('/patient-portal/resolve', { params: { healthId, phone } });
  return data;
}

/**
 * Patient-scoped aggregate view. `patientToken` is forwarded so the mediator
 * verifies it, extracts the golden UID, and returns only that patient's records.
 */
export async function fetchSummary(patientToken) {
  const { data } = await client.get('/patient-portal/summary', {
    headers: { 'X-Patient-Token': patientToken },
  });
  return data;
}
