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

## Run it (Docker, all three services)
```bash
cp backend/.env.example backend/.env       # fill in secrets; set CORS_ORIGIN=http://localhost:8080
export REDIS_PASSWORD=$(openssl rand -hex 16)   # also put this in backend/.env REDIS_URL
docker compose up --build
# frontend → http://localhost:8080   backend → http://localhost:4100
```
The backend joins your OpenHIE stack's network — set the `openhie` external
network name in `docker-compose.yml` to match (`docker network ls`).

## Run it (dev)

**Backend**
```bash
cd backend
cp .env.example .env      # then fill SESSION_JWT_SECRET, OPENHIM_* , REDIS_URL
npm install
npm run dev               # http://localhost:4100  (needs Redis running)
```
Redis quick start: `docker run -p 6379:6379 redis:7-alpine` (dev), or use the compose file.

**Frontend**
```bash
cd frontend
cp .env.example .env      # VITE_API_BASE=http://localhost:4100
npm install
npm run dev               # http://localhost:5173
```

In development with `SMS_PROVIDER=console`, the OTP is logged by the backend **and**
returned as `devOtp` so you can test without a real SMS gateway.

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
