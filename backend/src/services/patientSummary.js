import { fetchSummary } from '../clients/openhimClient.js';

// The aggregate view is built by the mediator (JeMPI golden-UID resolve + HAPI
// fan-out across all linked Patient records). The BFF forwards the patient's
// token and passes the shaped result straight through to the frontend.
export async function getPatientSummary(patientToken) {
  return fetchSummary(patientToken);
}
