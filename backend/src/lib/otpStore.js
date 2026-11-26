import crypto from 'node:crypto';
import { config } from '../config.js';
import { redis } from './redis.js';

// Redis-backed OTP + challenge store.
//
// Keyed by an opaque `challengeId` (returned to the client) — NOT by phone or
// golden UID — so the identifier the patient typed never round-trips through the
// browser. OTPs are stored **hashed** (never plaintext), with Redis TTL doing
// expiry. Works across multiple backend instances.
//
//   otp:challenge:<id>  → hash { goldenUid, displayName, lookup, otpHash, attempts }, TTL = OTP_TTL
//   otp:cooldown:<gid>  → "1", TTL = resend cooldown

const challengeKey = (id) => `otp:challenge:${id}`;
const cooldownKey = (gid) => `otp:cooldown:${gid}`;

function hashOtp(otp) {
  return crypto.createHmac('sha256', config.OTP_PEPPER).update(String(otp)).digest('hex');
}

export function generateOtp() {
  const max = 10 ** config.OTP_LENGTH;
  return String(crypto.randomInt(0, max)).padStart(config.OTP_LENGTH, '0');
}

// Seconds the caller must still wait before a new OTP may be sent (0 = ok now).
export async function resendWaitSeconds(goldenUid) {
  const ttl = await redis.ttl(cooldownKey(goldenUid));
  return ttl > 0 ? ttl : 0;
}

// Create a challenge, store the hashed OTP, arm the resend cooldown, return the id.
export async function createChallenge({ goldenUid, displayName, lookup, otp }) {
  const challengeId = crypto.randomBytes(24).toString('hex');
  const key = challengeKey(challengeId);
  await redis
    .multi()
    .hset(key, { goldenUid, displayName: displayName || '', lookup: JSON.stringify(lookup || null), otpHash: hashOtp(otp), attempts: 0 })
    .expire(key, config.OTP_TTL_SECONDS)
    .set(cooldownKey(goldenUid), '1', 'EX', config.OTP_RESEND_COOLDOWN_SECONDS)
    .exec();
  return challengeId;
}

// Verify + consume. Returns { ok:true, goldenUid, subject } or { ok:false, reason, remaining? }.
export async function verifyChallenge(challengeId, otp) {
  const key = challengeKey(challengeId);
  const data = await redis.hgetall(key);
  if (!data || !data.otpHash) return { ok: false, reason: 'invalid' }; // missing = expired/unknown

  const attempts = await redis.hincrby(key, 'attempts', 1);
  if (attempts > config.OTP_MAX_ATTEMPTS) {
    await redis.del(key);
    return { ok: false, reason: 'locked' };
  }

  const supplied = hashOtp(otp);
  const match = supplied.length === data.otpHash.length &&
    crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(data.otpHash));
  if (!match) {
    const remaining = Math.max(0, config.OTP_MAX_ATTEMPTS - attempts);
    if (remaining <= 0) await redis.del(key);
    return { ok: false, reason: 'mismatch', remaining };
  }

  await redis.del(key); // single-use
  return {
    ok: true, goldenUid: data.goldenUid, subject: { displayName: data.displayName || undefined },
    lookup: JSON.parse(data.lookup || 'null'),
  };
}
