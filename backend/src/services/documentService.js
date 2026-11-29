const fs = require('fs');
const path = require('path');
const db = require('../db');

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads'));
const MAX_SIZE = 5 * 1024 * 1024;

const SIGNATURES = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46],
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/jpeg': [0xff, 0xd8, 0xff],
};

class DocumentError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function toDocument(row) {
  return {
    id: row.id,
    fileName: row.file_name,
    fileType: row.file_type,
    size: row.size,
    uploadedBy: row.uploaded_by,
    uploaderName: row.uploader_name,
    uploadedAt: row.uploaded_at,
  };
}

function startsWith(filePath, signature) {
  const bytes = Buffer.alloc(signature.length);
  const fd = fs.openSync(filePath, 'r');
  try {
    fs.readSync(fd, bytes, 0, signature.length, 0);
  } finally {
    fs.closeSync(fd);
  }
  return signature.every((byte, i) => bytes[i] === byte);
}

const SELECT_DOCUMENT = `
  SELECT DOCUMENT.*, USER.name AS uploader_name
    FROM DOCUMENT
    JOIN USER ON USER.id = DOCUMENT.uploaded_by`;

function listDocuments(childId) {
  return db
    .prepare(`${SELECT_DOCUMENT} WHERE DOCUMENT.child_id = ? ORDER BY DOCUMENT.uploaded_at DESC, DOCUMENT.id DESC`)
    .all(childId)
    .map(toDocument);
}

function saveDocument(childId, uploadedBy, file) {
  if (!file) {
    throw new DocumentError(400, 'Dosya seçilmedi');
  }

  const signature = SIGNATURES[file.mimetype];
  if (!signature || !startsWith(file.path, signature)) {
    fs.rmSync(file.path, { force: true });
    throw new DocumentError(400, 'Sadece PDF, PNG veya JPEG dosyası yüklenebilir');
  }

  const fileName = Buffer.from(file.originalname, 'latin1').toString('utf8');
  const info = db
    .prepare(
      `INSERT INTO DOCUMENT (child_id, file_name, file_type, stored_name, size, uploaded_by, uploaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(childId, fileName, file.mimetype, file.filename, file.size, uploadedBy, new Date().toISOString());

  return toDocument(db.prepare(`${SELECT_DOCUMENT} WHERE DOCUMENT.id = ?`).get(info.lastInsertRowid));
}

function findDocument(childId, documentId) {
  const row = db
    .prepare('SELECT * FROM DOCUMENT WHERE id = ? AND child_id = ?')
    .get(documentId, childId);
  if (!row) return null;
  return {
    fileName: row.file_name,
    fileType: row.file_type,
    filePath: path.join(UPLOAD_DIR, row.stored_name),
  };
}

module.exports = { UPLOAD_DIR, MAX_SIZE, DocumentError, listDocuments, saveDocument, findDocument };
