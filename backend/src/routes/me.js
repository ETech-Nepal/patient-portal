import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { getPatientSummary } from '../services/patientSummary.js';
import { logger } from '../lib/logger.js';

export const meRouter = Router();
meRouter.use(requireAuth); // everything below is patient-scoped

// GET /me/summary — the whole aggregated view in one call (what the dashboard uses).
meRouter.get('/summary', async (req, res) => {
  try {
    const summary = await getPatientSummary(req.patientToken);
    res.json(summary);
  } catch (err) {
    logger.error({ err: err.message }, 'summary failed');
    res.status(502).json({ error: 'could not load your records right now' });
  }
});

// Thin slices for clients that want just one section.
meRouter.get('/', async (req, res) => sliced(req, res, s => s.profile));
meRouter.get('/hospitals', async (req, res) => sliced(req, res, s => s.hospitals));
meRouter.get('/encounters', async (req, res) => sliced(req, res, s => s.encounters));
meRouter.get('/reports', async (req, res) => sliced(req, res, s => ({ reports: s.reports, documents: s.documents })));

async function sliced(req, res, pick) {
  try {
    const summary = await getPatientSummary(req.patientToken);
    res.json(pick(summary));
  } catch (err) {
    logger.error({ err: err.message }, 'me slice failed');
    res.status(502).json({ error: 'could not load your records right now' });
  }
}
