# Nepal Patient Portal

A patient-facing portal that lets a person log in with their **Health ID or phone
+ OTP** and view **their own** records — profile, hospitals visited, encounters,
lab/diagnostic reports and documents — aggregated across every facility they've
been seen at.

It reads the **same HAPI FHIR store** the clinical stack writes to, but **never
touches HAPI directly**: all data flows through **OpenHIM**, and every query is
scoped to the logged-in patient's **JeMPI golden UID**.

```
Patient browser ──► frontend (React)
                        │  Bearer <patient session JWT>
                        ▼
                    backend / BFF ──► OpenHIM ──► mediator ──► HAPI FHIR
                        │                                  └─► JeMPI (identity)
                        └─► Redis (OTP challenges + JWT revocation)
```

## Why this shape
- **OpenHIM authenticates the *portal* (a system client); the patient is
  authenticated at the BFF (OTP → session JWT); the BFF enforces "only my data."**
  The patient is never an OpenHIM client. (See the design discussion / vault notes.)
- **One person → one golden UID → many Patient records.** The BFF fans out across
  all linked records so the patient sees a single, unified history.

## Layout
```
backend/    Express BFF — OTP auth, patient-scoped session JWTs, FHIR aggregation
frontend/   Vite + React — login + dashboard
docker-compose.yml   Redis + backend + frontend
```

## Host it (etech-vm1)

1. `openhim_single`: `./scripts/onboard-client.sh patient-portal "Patient Portal BFF" patient-portal`
   (writes `keys/patient-portal.key.pem`). The patient-portal mediator must be running, with
   `PORTAL_PATIENT_SHARED_SECRET` in `env/patient-portal-mediator.env`.
2. `cp backend/.env.example backend/.env`. Set `SESSION_JWT_SECRET` to the mediator's
   `PORTAL_PATIENT_SHARED_SECRET`, `CORS_ORIGIN` to the UI's https URL, the OpenHIM and Keycloak
   URLs, `NODE_ENV=production`, and `DEMO_SHOW_OTP`.
3. `.env` next to `docker-compose.yml`: `REDIS_PASSWORD=<openssl rand -hex 16>` and
   `VITE_API_BASE=<the API's https URL>` (baked into the UI build).
4. `docker compose up -d --build`. The backend runs as uid 1000 and must be able to read the key.
5. `caddy_vps`: join the `patient-portal-internal` network and route the UI hostname to
   `patient-portal-frontend:80` and the API hostname to `patient-portal-backend:4100`.

There is no SMS gateway. With `DEMO_SHOW_OTP=true` the code is shown on screen, also for records
with no phone, so **anyone who knows a Health ID can open that record**. Demo only: restrict who
can reach the hostnames and take it down afterwards.

## Run it (dev)

The backend needs Redis, OpenHIM and Keycloak (an OpenHIE stack) and the `patient-portal` key.

```bash
cd backend  && cp .env.example .env && npm install && npm run dev   # http://localhost:4100
cd frontend && cp .env.example .env && npm install && npm run dev   # http://localhost:5173
```

## API (backend)
| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/request-otp` | — | `{ healthId }` or `{ phone }` → sends OTP, returns opaque `challengeId` |
| POST | `/auth/verify-otp` | — | `{ challengeId, otp }` → `{ token, expiresIn, patient }` |
| POST | `/auth/logout` | Bearer | revoke the session token (Redis denylist) |
| GET | `/me/summary` | Bearer | full aggregated view (dashboard uses this) |
| GET | `/me`, `/me/hospitals`, `/me/encounters`, `/me/reports` | Bearer | individual sections |

## Security posture (this is PHI — read before deploying)
Built in here: patient-scoped queries only, short-lived session JWTs with **Redis
revocation** on logout, OTPs **hashed + single-use + rate-limited + generic
responses** (no enrollment enumeration), `helmet` headers, strict CORS allowlist,
log redaction, non-root container, secrets kept out of git.

**Still required before real patient data:**
- **TLS on every hop** (browser↔BFF↔OpenHIM↔HAPI↔Redis) — no plaintext, even internal.
- **Encryption at rest** for the HAPI/Postgres volume, Redis volume, and backups.
- **Network isolation** — HAPI/JeMPI/Redis on a private network, never public.
- **Redis password + TLS** (`rediss://`), least-privilege OpenHIM client (read-only).
- **Audit logging** retained per policy; **consent**, retention/deletion, breach plan.
- Move patient auth to **Keycloak** (MFA, password/session policy) for production.

> The staff Patient Record System (PRS) is a separate project: `../prs`.
