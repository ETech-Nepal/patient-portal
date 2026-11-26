import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

// The patient session token. Its subject is the golden UID — the one identity the
// whole portal scopes to — so a stolen token can never widen access beyond one
// person. Kept deliberately small; no PII beyond a display name. Each token
// carries a `jti` so it can be revoked (logout) via the Redis denylist — the
// token itself is still verified statelessly by signature.
export function signSession({ goldenUid, displayName }) {
  return jwt.sign(
    { sub: goldenUid, gid: goldenUid, name: displayName || undefined, typ: 'patient-session' },
    config.SESSION_JWT_SECRET,
    { expiresIn: config.SESSION_JWT_TTL_SECONDS, issuer: config.SESSION_JWT_ISSUER, jwtid: crypto.randomUUID() },
  );
}

export function verifySession(token) {
  const claims = jwt.verify(token, config.SESSION_JWT_SECRET, { issuer: config.SESSION_JWT_ISSUER });
  if (claims.typ !== 'patient-session' || !claims.gid) {
    throw new Error('not a patient session token');
  }
  return claims; // includes jti + exp
}
