import { redis } from './redis.js';

// Revocation denylist for session JWTs. A JWT is normally valid until it expires;
// to support logout (and killing a stolen session) we record its `jti` here until
// the token would have expired anyway — then Redis drops the key automatically, so
// the list can never grow unbounded. Verification stays stateless; this is only a
// cheap extra check on each authenticated request.
const key = (jti) => `jwt:deny:${jti}`;

// Revoke a token by jti until its own expiry (exp is a unix-seconds claim).
export async function revoke(jti, exp) {
  if (!jti) return;
  const ttl = Math.max(1, (exp || 0) - Math.floor(Date.now() / 1000));
  await redis.set(key(jti), '1', 'EX', ttl);
}

export async function isRevoked(jti) {
  if (!jti) return false;
  return (await redis.exists(key(jti))) === 1;
}
