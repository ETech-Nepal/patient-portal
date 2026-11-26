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
  // It calls the mediator only through OpenHIM's /patient-portal/* channel, as the
  // Keycloak client `patient-portal` (private_key_jwt + DPoP; OpenHIM accepts nothing else).
  OPENHIM_TX_URL: z.string().url(),             // e.g. http://openhim-core:5001 (inside the openhim network)
  OPENHIM_PUBLIC_BASE_URL: z.string().url(),    // PUBLIC_BASE_URL of the stack; DPoP proofs name it
  OPENHIM_TRUST_SELF_SIGNED: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  FHIR_TIMEOUT_MS: z.coerce.number().default(15000),
  KEYCLOAK_TOKEN_URL: z.string().url(),
  KEYCLOAK_ISSUER: z.string().url(),            // exactly as in tokens
  PORTAL_CLIENT_ID: z.string().default('patient-portal'),
  PORTAL_CLIENT_KEY_PATH: z.string().default('/run/secrets/patient-portal.key.pem'),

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
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid env config:', parsed.error.format());
  process.exit(1);
}
export const config = {
  ...parsed.data,
  OTP_PEPPER: parsed.data.OTP_PEPPER || parsed.data.SESSION_JWT_SECRET,
};
