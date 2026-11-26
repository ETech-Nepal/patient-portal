import { resolveIdentity as resolveViaMediator } from '../clients/openhimClient.js';
import { config } from '../config.js';

// Resolve the person a login attempt refers to, by Health ID or phone.
// The mediator does the actual FHIR lookup (behind OpenHIM) and returns
// { found, goldenUid, phone, displayName } — phone is where the OTP goes, and the
// golden UID is derived server-side (never trusted from the client).
export async function resolveIdentity({ healthId, phone }) {
  const result = await resolveViaMediator({ healthId, phone });
  // A record with no phone cannot receive a code, except in the on-screen demo mode.
  if (!result?.found || !result.goldenUid || (!result.phone && !config.DEMO_SHOW_OTP)) return { found: false };
  return {
    found: true,
    goldenUid: result.goldenUid,
    displayName: result.displayName || '',
    phone: result.phone || null,
    lookup: result.lookup,
  };
}
