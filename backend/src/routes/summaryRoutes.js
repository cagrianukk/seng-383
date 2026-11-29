const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const requireRole = require('../middleware/requireRole');
const requireChildAccess = require('../middleware/requireChildAccess');
const summaryService = require('../services/summaryService');
const { EventError } = require('../services/eventService');
const { AiError } = require('../services/aiClient');

// /api altına bağlanır: iki route'un öneki farklı (/children/... ve /summaries/...).
// authMiddleware her route'ta ayrı verilir ki tanımsız /api yolları 404 dönmeye devam etsin.
const router = express.Router();

function sendError(err, res) {
  if (
    err instanceof summaryService.SummaryError ||
    err instanceof EventError ||
    err instanceof AiError
  ) {
    return res.status(err.status).json({ error: err.message });
  }
  throw err;
}

// POST /api/children/:childId/summaries – haftalık AI özeti üret (FR-M8-01)
// Gövde: { week?: 'YYYY-AA-GG' } (verilmezse bu hafta). Veli ve bağlı uzman; çocuk → 403.
// Cevap sözleşmesi: { summary: { id, text, readerRole, weekStart, sources: [{ recordType, recordId, title }] } }
router.post(
  '/children/:childId/summaries',
  authMiddleware,
  requireRole('parent', 'specialist'),
  requireChildAccess,
  async (req, res) => {
    try {
      const summary = await summaryService.createSummary(req.child.id, req.user, req.body);
      return res.status(201).json({ summary });
    } catch (err) {
      return sendError(err, res);
    }
  }
);

// POST /api/summaries/:summaryId/feedback – özeti "helpful" veya "incorrect" işaretle (FR-M8-08)
// Gövde: { feedback }. Sadece özeti isteyen kullanıcı.
router.post('/summaries/:summaryId/feedback', authMiddleware, requireRole('parent', 'specialist'), (req, res) => {
  const summaryId = Number(req.params.summaryId);
  if (!Number.isInteger(summaryId)) {
    return res.status(404).json({ error: 'Özet bulunamadı' });
  }
  try {
    const { feedback } = req.body || {};
    return res.json(summaryService.setFeedback(summaryId, req.user, feedback));
  } catch (err) {
    return sendError(err, res);
  }
});

module.exports = router;
