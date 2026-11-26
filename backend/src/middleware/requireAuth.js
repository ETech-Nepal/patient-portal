import { verifySession } from '../lib/token.js';
import { isRevoked } from '../lib/sessionDenylist.js';

// Gate for /me/* and logout — requires a valid patient session token, rejects
// revoked (logged-out) tokens, and pins the request to exactly one golden UID.
// Downstream code reads req.patient.goldenUid and must never accept a
// patient/golden id from the request body or query.
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'missing bearer token' });
  try {
    const claims = verifySession(token);
    if (await isRevoked(claims.jti)) return res.status(401).json({ error: 'session ended' });
    req.patient = { goldenUid: claims.gid, displayName: claims.name };
    req.session = { jti: claims.jti, exp: claims.exp };
    req.patientToken = token; // forwarded to OpenHIM/mediator for re-verification
    next();
  } catch {
    return res.status(401).json({ error: 'invalid or expired session' });
  }
}
