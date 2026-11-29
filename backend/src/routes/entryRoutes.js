const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const requireRole = require('../middleware/requireRole');
const requireChildAccess = require('../middleware/requireChildAccess');
const entryService = require('../services/entryService');

const router = express.Router();

router.use(authMiddleware);

function sendEntryError(err, res) {
  if (err instanceof entryService.EntryError) {
    return res.status(err.status).json({ error: err.message });
  }
  throw err;
}

// GET /api/children/:childId/entries – çocuğun notları (FR-M5-03, FR-M5-04)
// Çocuk → 403; veli ve bağlı uzman görür.
router.get('/:childId/entries', requireRole('parent', 'specialist'), requireChildAccess, (req, res) => {
  return res.json({ entries: entryService.listEntries(req.child.id) });
});

// POST /api/children/:childId/entries – not ekle (FR-M5-01)
// Sadece bağlı uzman; veli ve çocuk → 403.
router.post('/:childId/entries', requireRole('specialist'), requireChildAccess, (req, res) => {
  try {
    const entry = entryService.createEntry(req.child.id, req.user.id, req.body);
    return res.status(201).json({ entry });
  } catch (err) {
    return sendEntryError(err, res);
  }
});

// PUT /api/children/:childId/entries/:entryId – notu düzenle, "edited" olur (FR-M5-02)
// Sadece notu yazan bağlı uzman.
router.put(
  '/:childId/entries/:entryId',
  requireRole('specialist'),
  requireChildAccess,
  (req, res) => {
    const entryId = Number(req.params.entryId);
    if (!Number.isInteger(entryId)) {
      return res.status(404).json({ error: 'Not bulunamadı' });
    }
    try {
      const entry = entryService.updateEntry(req.child.id, entryId, req.user.id, req.body);
      return res.json({ entry });
    } catch (err) {
      return sendEntryError(err, res);
    }
  }
);

module.exports = router;
