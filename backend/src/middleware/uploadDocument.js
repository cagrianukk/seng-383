const crypto = require('crypto');
const multer = require('multer');
const { UPLOAD_DIR, MAX_SIZE } = require('../services/documentService');

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, crypto.randomUUID()),
  }),
  limits: { fileSize: MAX_SIZE, files: 1 },
}).single('file');

function uploadDocument(req, res, next) {
  upload(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Dosya en fazla 5 MB olabilir' });
    }
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: 'Dosya yüklenemedi' });
    }
    return next(err);
  });
}

module.exports = uploadDocument;
