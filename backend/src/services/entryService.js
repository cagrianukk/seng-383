const db = require('../db');

const TEXT_MAX = 2000;

class EntryError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Dışarı verilen biçim: camelCase, sadece sözleşmedeki alanlar.
function toEntry(row) {
  return {
    id: row.id,
    entryDate: row.entry_date,
    text: row.text,
    edited: row.edited === 1,
    specialistId: row.specialist_id,
    specialistName: row.specialist_name,
  };
}

const SELECT_ENTRY = `
  SELECT e.*, u.name AS specialist_name
    FROM ENTRY e JOIN USER u ON u.id = e.specialist_id`;

// 'YYYY-MM-DD' biçiminde ve takvimde gerçekten var olan bir gün mü? (örn. 2026-02-30 geçersiz)
function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

// Tarih verilmezse notun tarihi bugündür (yerel saat).
function localToday() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function validateText(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new EntryError(400, 'Not metni zorunludur');
  }
  if (text.trim().length > TEXT_MAX) {
    throw new EntryError(400, `Not en fazla ${TEXT_MAX} karakter olabilir`);
  }
}

function validateDate(entryDate) {
  if (!isValidDate(entryDate)) {
    throw new EntryError(400, 'Tarih YYYY-AA-GG biçiminde geçerli bir tarih olmalıdır');
  }
}

// FR-M5-04: veli ve bağlı uzmanlar çocuğun tüm notlarını görür; en yeni tarih önce.
function listEntries(childId) {
  return db
    .prepare(`${SELECT_ENTRY} WHERE e.child_id = ? ORDER BY e.entry_date DESC, e.id DESC`)
    .all(childId)
    .map(toEntry);
}

// FR-M5-01: bağlı uzman tarihli gözlem notu ekler; tarih verilmezse bugün.
function createEntry(childId, specialistId, input) {
  const { text, entryDate } = input || {};

  validateText(text);
  if (entryDate !== undefined) validateDate(entryDate);

  const info = db
    .prepare('INSERT INTO ENTRY (child_id, specialist_id, entry_date, text) VALUES (?, ?, ?, ?)')
    .run(childId, specialistId, entryDate === undefined ? localToday() : entryDate, text.trim());

  return toEntry(db.prepare(`${SELECT_ENTRY} WHERE e.id = ?`).get(info.lastInsertRowid));
}

// FR-M5-02: başarılı her düzenleme notu "edited" yapar.
// Not bu çocuğa ait değilse (veya yoksa) 404; notu başka bir uzman yazdıysa 403.
// Tarih verilmezse mevcut tarih korunur.
function updateEntry(childId, entryId, specialistId, input) {
  const row = db.prepare('SELECT * FROM ENTRY WHERE id = ? AND child_id = ?').get(entryId, childId);
  if (!row) {
    throw new EntryError(404, 'Not bulunamadı');
  }
  if (row.specialist_id !== specialistId) {
    throw new EntryError(403, 'Sadece notu yazan uzman düzenleyebilir');
  }

  const { text, entryDate } = input || {};
  validateText(text);
  if (entryDate !== undefined) validateDate(entryDate);

  db.prepare('UPDATE ENTRY SET text = ?, entry_date = ?, edited = 1 WHERE id = ?').run(
    text.trim(),
    entryDate === undefined ? row.entry_date : entryDate,
    row.id
  );

  return toEntry(db.prepare(`${SELECT_ENTRY} WHERE e.id = ?`).get(row.id));
}

module.exports = { TEXT_MAX, EntryError, listEntries, createEntry, updateEntry };
