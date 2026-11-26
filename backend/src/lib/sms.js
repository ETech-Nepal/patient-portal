import { config } from '../config.js';
import { logger } from './logger.js';

// Pluggable OTP delivery. The default 'console' provider just logs the code for
// local development. For production, add a provider branch here (Sparrow SMS /
// Twilio / a national SMS gateway) — keep the async (to, message) contract.
export async function sendOtpSms(to, otp) {
  const message = `Your Nepal Health Portal verification code is ${otp}. It expires in ${Math.round(config.OTP_TTL_SECONDS / 60)} minutes.`;
  switch (config.SMS_PROVIDER) {
    case 'console':
    default:
      logger.info({ to }, `[DEV SMS] → ${to}: ${message}`);
      return;
  }
}
