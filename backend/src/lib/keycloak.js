import axios from 'axios';
import https from 'node:https';
import { config } from '../config.js';
import { logger } from './logger.js';

// Keycloak client-credentials → the *system* token OpenHIM validates to confirm
// "this is the patient-portal calling." Cached in memory and refreshed shortly
// before expiry, so we don't hit Keycloak on every request.
let cache = { token: null, expiresAt: 0 };

const http = axios.create({
  timeout: 8000,
  httpsAgent: config.OPENHIM_TRUST_SELF_SIGNED ? new https.Agent({ rejectUnauthorized: false }) : undefined,
});

export async function getSystemToken() {
  const now = Date.now();
  if (cache.token && now < cache.expiresAt - 30_000) return cache.token;

  const form = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: config.KEYCLOAK_CLIENT_ID,
    client_secret: config.KEYCLOAK_CLIENT_SECRET,
  });
  const { data } = await http.post(config.KEYCLOAK_TOKEN_URL, form, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  cache = { token: data.access_token, expiresAt: now + (data.expires_in || 60) * 1000 };
  logger.debug('refreshed OpenHIM system token from Keycloak');
  return cache.token;
}
