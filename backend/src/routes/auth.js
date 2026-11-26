import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import { resolveIdentity } from '../services/identity.js';
import { generateOtp, createChallenge, verifyChallenge, resendWaitSeconds } from '../lib/otpStore.js';
import { sendOtpSms } from '../lib/sms.js';
import { signSession } from '../lib/token.js';
import { revoke } from '../lib/sessionDenylist.js';
import { requireAuth } from '../middleware/requireAuth.js';

export const authRouter = Router();

const requestSchema = z.object({
  healthId: z.string().trim().min(1).optional(),
  phone: z.string().trim().min(1).optional(),
}).refine(d => d.healthId || d.phone, { message: 'healthId or phone required' });

// POST /auth/request-otp
// Always responds the same way whether or not the person exists — never reveal
// enrollment. On a real match we resolve the golden UID, send an OTP to the
// registered phone, and return an opaque challengeId (never the golden UID).
authRouter.post('/request-otp', async (req, res) => {
  const parsed = requestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'healthId or phone required' });

  const generic = { status: 'sent', message: 'If the details match a record, a code has been sent.' };

  try {
    const identity = await resolveIdentity(parsed.data);
    if (!identity.found) {
      logger.debug('request-otp: no match or no phone on file');
      return res.json(generic); // same shape as success — no enumeration
    }

    const wait = await resendWaitSeconds(identity.goldenUid);
    if (wait > 0) return res.status(429).json({ error: 'please wait before requesting another code', retryAfterSeconds: wait });

    const otp = generateOtp();
    const challengeId = await createChallenge({
      goldenUid: identity.goldenUid,
      displayName: identity.displayName,
      lookup: identity.lookup,
      otp,
    });
    const body = { ...generic, challengeId };
    if (identity.phone) {
      await sendOtpSms(identity.phone, otp);
      body.sentTo = maskPhone(identity.phone);
    }
    // On screen only in local development or the explicit demo mode — never otherwise.
    if (config.DEMO_SHOW_OTP || (config.NODE_ENV === 'development' && config.SMS_PROVIDER === 'console')) body.devOtp = otp;
    return res.json(body);
  } catch (err) {
    logger.error({ err: err.message }, 'request-otp failed');
    return res.json(generic); // fail closed, still generic
  }
});

const verifySchema = z.object({
  challengeId: z.string().trim().min(1),
  otp: z.string().trim().min(4),
});

// POST /auth/verify-otp → { token, expiresIn, patient } on success.
authRouter.post('/verify-otp', async (req, res) => {
  const parsed = verifySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'challengeId and otp required' });

  const result = await verifyChallenge(parsed.data.challengeId, parsed.data.otp);
  if (!result.ok) {
    const map = {
      invalid: [400, 'invalid or expired challenge'],
      expired: [400, 'code expired, please request a new one'],
      locked: [429, 'too many attempts, please request a new code'],
      mismatch: [401, 'incorrect code'],
    };
    const [status, error] = map[result.reason] || [400, 'verification failed'];
    return res.status(status).json({ error, ...(result.remaining != null ? { attemptsRemaining: result.remaining } : {}) });
  }

  const token = signSession({ goldenUid: result.goldenUid, displayName: result.subject.displayName });
  return res.json({
    token,
    expiresIn: config.SESSION_JWT_TTL_SECONDS,
    patient: { name: result.subject.displayName || null },
    // How the patient was found, for the "Request" view. Sent only after the code checks out.
    lookup: result.lookup,
  });
});

// POST /auth/logout — revoke the current session token (Redis denylist until exp).
authRouter.post('/logout', requireAuth, async (req, res) => {
  await revoke(req.session.jti, req.session.exp);
  res.json({ status: 'logged-out' });
});

function maskPhone(phone) {
  const s = String(phone);
  return s.length <= 4 ? '****' : `${'*'.repeat(s.length - 4)}${s.slice(-4)}`;
}
