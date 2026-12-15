const db = require('../db');
const aiClient = require('./aiClient');
const linkService = require('./linkService');
const { weekRange } = require('./eventService');

const FEEDBACK_VALUES = ['helpful', 'incorrect'];
const EMPTY_WEEK_TEXT = 'Bu hafta için kayıt bulunamadı.';

// FR-M8-05: yapay zekaya sadece isteyen rolün görebildiği kayıt türleri gönderilir.
// Veli ve bağlı uzman çocuğun etkinlik, görev ve notlarının hepsini görür (FR-M5-04);
// çocuk özet isteyemez (route'ta 403). Bir rolün görebildiği türler değişirse sadece burası değişir.
const VISIBLE_RECORD_TYPES = {
  parent: ['event', 'task', 'entry'],
  specialist: ['event', 'task', 'entry'],
};

class SummaryError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Sözleşme (Jira TRI-44): { id, text, readerRole, weekStart, sources: [{ recordType, recordId, title }] }
// Cem'in kartı ve Flow 3 testi bu şekle bağlı; alan eklemeyin, çıkarmayın, adlarını değiştirmeyin.
function toSummary(row) {
  const sources = db
    .prepare('SELECT record_type, record_id, title FROM SUMMARY_SOURCE WHERE summary_id = ? ORDER BY id')
    .all(row.id)
    .map((s) => ({ recordType: s.record_type, recordId: s.record_id, title: s.title }));
  return {
    id: row.id,
    text: row.text,
    readerRole: row.reader_role,
    weekStart: row.week_start,
    sources,
  };
}

// Seçilen haftanın (pazartesi–pazar) kayıtları; kayıt tarihi o haftaya düşenler (FR-M7-01 ile aynı kural).
const RECORD_LOADERS = {
  event(childId, from, to) {
    return db
      .prepare(
        'SELECT id, title, starts_at FROM EVENT WHERE child_id = ? AND starts_at >= ? AND starts_at < ?'
      )
      .all(childId, from, to)
      .map((r) => ({ type: 'event', id: r.id, date: r.starts_at, title: r.title }));
  },
  task(childId, from, to) {
    return db
      .prepare(
        'SELECT id, title, description, area, due_date, status FROM TASK WHERE child_id = ? AND due_date >= ? AND due_date < ?'
      )
      .all(childId, from, to)
      .map((r) => ({
        type: 'task',
        id: r.id,
        date: r.due_date,
        title: r.title,
        text: r.description || undefined,
        area: r.area,
        status: r.status,
      }));
  },
  entry(childId, from, to) {
    return db
      .prepare(
        'SELECT id, entry_date, text FROM ENTRY WHERE child_id = ? AND entry_date >= ? AND entry_date < ?'
      )
      .all(childId, from, to)
      .map((r) => ({
        type: 'entry',
        id: r.id,
        date: r.entry_date,
        title: `Uzman notu: ${aiClient.formatTurkishDate(r.entry_date)}`,
        text: r.text,
      }));
  },
};

function loadRecords(role, childId, from, to) {
  const records = VISIBLE_RECORD_TYPES[role].flatMap((type) => RECORD_LOADERS[type](childId, from, to));
  const order = { event: 0, task: 1, entry: 2 };
  return records.sort((a, b) => a.date.localeCompare(b.date) || order[a.type] - order[b.type] || a.id - b.id);
}

// FR-M8-01: seçilen haftanın özetini üretir ve kaydeder; hafta verilmezse bu hafta.
// Geçersiz hafta weekRange'den EventError (400) olarak gelir; AI hatası AiError (502/503) olarak gelir.
async function createSummary(childId, user, input) {
  const { week } = input || {};
  const { from, to } = weekRange(week);

  const records = loadRecords(user.role, childId, from, to);

  // Kayıt yoksa yapay zekaya gidilmez; boş hafta hata değil (FR-M7-03 ile aynı yaklaşım).
  const text =
    records.length === 0
      ? EMPTY_WEEK_TEXT
      : await aiClient.generateSummary({
          role: user.role,
          weekStart: from,
          // AI'a kimlik numaraları gitmez; sadece özetin ihtiyaç duyduğu alanlar gider.
          records: records.map(({ type, date, title, text: detail, area, status }) => ({
            type,
            date,
            title: type === 'entry' ? 'Uzman notu' : title,
            text: detail,
            area,
            status,
          })),
        });

  const save = db.transaction(() => {
    const info = db
      .prepare(
        'INSERT INTO AI_SUMMARY (child_id, requested_by, reader_role, week_start, text) VALUES (?, ?, ?, ?, ?)'
      )
      .run(childId, user.id, user.role, from, text);
    const insertSource = db.prepare(
      'INSERT INTO SUMMARY_SOURCE (summary_id, record_type, record_id, title) VALUES (?, ?, ?, ?)'
    );
    for (const r of records) {
      insertSource.run(info.lastInsertRowid, r.type, r.id, r.title);
    }
    return info.lastInsertRowid;
  });

  return toSummary(db.prepare('SELECT * FROM AI_SUMMARY WHERE id = ?').get(save()));
}

// FR-M8-08: özeti isteyen kullanıcı "helpful" veya "incorrect" işaretler; sonradan değiştirebilir.
// Özet yoksa veya başkasına aitse 404 (başkasının özetinin var olduğu belli edilmez);
// kullanıcının çocuğa erişimi sonradan kalktıysa 403 (örn. uzman bağı kaldırıldı).
function setFeedback(summaryId, user, feedback) {
  if (!FEEDBACK_VALUES.includes(feedback)) {
    throw new SummaryError(400, 'Geri bildirim "helpful" veya "incorrect" olmalıdır');
  }

  const row = db
    .prepare('SELECT * FROM AI_SUMMARY WHERE id = ? AND requested_by = ?')
    .get(summaryId, user.id);
  if (!row) {
    throw new SummaryError(404, 'Özet bulunamadı');
  }
  const child = linkService.findChild(row.child_id);
  if (!child || !linkService.canAccessChild(user, child)) {
    throw new SummaryError(403, 'Bu çocuğa erişim yetkiniz yok');
  }

  db.prepare('UPDATE AI_SUMMARY SET feedback = ? WHERE id = ?').run(feedback, row.id);
  return { summary: toSummary(row), feedback };
}

module.exports = { FEEDBACK_VALUES, EMPTY_WEEK_TEXT, SummaryError, createSummary, setFeedback };
