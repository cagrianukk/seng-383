const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const requireRole = require('../middleware/requireRole');
const requireChildAccess = require('../middleware/requireChildAccess');
const uploadDocument = require('../middleware/uploadDocument');
const documentService = require('../services/documentService');

const router = express.Router();

router.use(authMiddleware);

const parentOrSpecialist = requireRole('parent', 'specialist');

router.get('/:childId/documents', parentOrSpecialist, requireChildAccess, (req, res) => {
  res.json({ documents: documentService.listDocuments(req.child.id) });
});

router.post(
  '/:childId/documents',
  parentOrSpecialist,
  requireChildAccess,
  uploadDocument,
  (req, res) => {
    try {
      const document = documentService.saveDocument(req.child.id, req.user.id, req.file);
      return res.status(201).json({ document });
    } catch (err) {
      if (err instanceof documentService.DocumentError) {
        return res.status(err.status).json({ error: err.message });
      }
      throw err;
    }
  }
);

router.get(
  '/:childId/documents/:documentId/download',
  parentOrSpecialist,
  requireChildAccess,
  (req, res) => {
    const document = documentService.findDocument(req.child.id, Number(req.params.documentId));
    if (!document) {
      return res.status(404).json({ error: 'Doküman bulunamadı' });
    }
    res.type(document.fileType);
    return res.download(document.filePath, document.fileName, (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ error: 'Doküman bulunamadı' });
      }
    });
  }
);

module.exports = router;
