import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  PORT: z.coerce.number().default(4100),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  // Browser origin allowed to call this API (the frontend dev server / deployed site).
  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  // ── Patient session token (what the frontend holds after OTP login) ──────────
  // This is the *app* session, separate from the system credential used to reach
  // OpenHIM. Swap for Keycloak-issued patient tokens in production if desired.
  SESSION_JWT_SECRET: z.string().min(16, 'set a strong SESSION_JWT_SECRET (>=16 chars)'),
  SESSION_JWT_TTL_SECONDS: z.coerce.number().default(900),   // 15 min
  SESSION_JWT_ISSUER: z.string().default('nepal-patient-portal'),

  // ── OpenHIM (system auth) — the backend is the OpenHIM *client* ──────────────
  // The BFF calls the mediator ONLY through OpenHIM's dedicated patient-portal
  // channel. Point this at that channel base, e.g.
  //   https://openhim-core:5000/patient-portal
  // The mediator exposes /resolve (identity lookup) and /summary (aggregate).
  OPENHIM_PORTAL_URL: z.string().url(),
  OPENHIM_TRUST_SELF_SIGNED: z.coerce.boolean().default(false),
  FHIR_TIMEOUT_MS: z.coerce.number().default(15000),

  // System auth to OpenHIM — prefer Keycloak client-credentials (production).
  // OpenHIM validates the RS256 token and maps its `sub` to the portal client.
  KEYCLOAK_TOKEN_URL: z.string().url().optional(),            // …/realms/<realm>/protocol/openid-connect/token
  KEYCLOAK_CLIENT_ID: z.string().optional(),                  // e.g. patient-portal-bff
  KEYCLOAK_CLIENT_SECRET: z.string().optional(),
  // Fallback for local dev when Keycloak isn't wired yet: OpenHIM Basic auth.
  OPENHIM_CLIENT_ID: z.string().optional(),
  OPENHIM_CLIENT_PASSWORD: z.string().optional(),

  // Redis — backs the OTP/challenge store (TTL + multi-instance safe).
  REDIS_URL: z.string().default('redis://localhost:6379'),

  // ── OTP ─────────────────────────────────────────────────────────────────────
  OTP_LENGTH: z.coerce.number().min(4).max(8).default(6),
  OTP_TTL_SECONDS: z.coerce.number().default(300),           // 5 min
  OTP_MAX_ATTEMPTS: z.coerce.number().default(5),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().default(60),
  // Pepper mixed into the stored OTP hash. Defaults to the session secret.
  OTP_PEPPER: z.string().optional(),
  // 'console' logs the OTP (dev). Plug a real gateway into src/lib/sms.js.
  SMS_PROVIDER: z.enum(['console']).default('console'),
  // DEMO ONLY: show the code on screen, also for records with no phone. Anyone who
  // knows a Health ID can then open that record. Never enable for real service.
  DEMO_SHOW_OTP: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
}).refine(
  (c) => (c.KEYCLOAK_TOKEN_URL && c.KEYCLOAK_CLIENT_ID && c.KEYCLOAK_CLIENT_SECRET) ||
         (c.OPENHIM_CLIENT_ID && c.OPENHIM_CLIENT_PASSWORD),
  { message: 'configure Keycloak client-credentials (KEYCLOAK_*) or OpenHIM Basic auth (OPENHIM_CLIENT_ID/PASSWORD)' },
);

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid env config:', parsed.error.format());
  process.exit(1);
}
const useKeycloak = Boolean(
  parsed.data.KEYCLOAK_TOKEN_URL && parsed.data.KEYCLOAK_CLIENT_ID && parsed.data.KEYCLOAK_CLIENT_SECRET,
);
export const config = {
  ...parsed.data,
  OTP_PEPPER: parsed.data.OTP_PEPPER || parsed.data.SESSION_JWT_SECRET,
  SYSTEM_AUTH_MODE: useKeycloak ? 'keycloak' : 'basic',
};
