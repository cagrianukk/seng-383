process.env.DB_FILE = ':memory:';
process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const app = require('../src/app');
const db = require('../src/db');
const aiClient = require('../src/services/aiClient');
const { EMPTY_WEEK_TEXT } = require('../src/services/summaryService');
const { seed, dayOfThisWeek, DEMO_EVENTS, DEMO_TASKS, DEMO_ENTRIES } = require('../src/seed');

const PASSWORDS = {
  'parent@example.com': 'Parent123!',
  'specialist@example.com': 'Specialist123!',
  'child@example.com': 'Child123!',
  'teacher@example.com': 'Teacher123!',
};

async function tokenFor(email) {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email, password: PASSWORDS[email] });
  return res.body.token;
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const idOf = (email) => db.prepare('SELECT id FROM USER WHERE email = ?').get(email).id;

let parent, specialist, child, teacher, childId;

beforeAll(async () => {
  seed();
  childId = db.prepare("SELECT id FROM CHILD WHERE name = 'Demo Çocuk'").get().id;
  parent = await tokenFor('parent@example.com');
  specialist = await tokenFor('specialist@example.com');
  child = await tokenFor('child@example.com');
  teacher = await tokenFor('teacher@example.com');
});

afterEach(() => {
  jest.restoreAllMocks();
});

const summariesUrl = (id = childId) => `/api/children/${id}/summaries`;
const feedbackUrl = (id) => `/api/summaries/${id}/feedback`;
const summaryCount = () => db.prepare('SELECT COUNT(*) AS n FROM AI_SUMMARY').get().n;
const TOTAL_SEED_RECORDS = DEMO_EVENTS.length + DEMO_TASKS.length + DEMO_ENTRIES.length;

describe('POST /api/children/:childId/summaries', () => {
  test('veli bu haftanın özetini alır → 201 ve Jira sözleşmesindeki şekil', async () => {
    const res = await request(app).post(summariesUrl()).set(auth(parent)).send({});
    expect(res.status).toBe(201);

    // Sözleşme: { summary: { id, text, readerRole, weekStart, sources: [{ recordType, recordId, title }] } }
    expect(Object.keys(res.body)).toEqual(['summary']);
    const { summary } = res.body;
    expect(Object.keys(summary).sort()).toEqual(['id', 'readerRole', 'sources', 'text', 'weekStart']);
    expect(Number.isInteger(summary.id)).toBe(true);
    expect(typeof summary.text).toBe('string');
    expect(summary.text.length).toBeGreaterThan(0);
    expect(summary.readerRole).toBe('parent');
    expect(summary.weekStart).toBe(dayOfThisWeek(0));
    expect(Array.isArray(summary.sources)).toBe(true);
    expect(summary.weekStart).toMatch(/^\\d{4}-\\d{2}-\\d{2}$/);
    const entrySources = summary.sources.filter((source) => source.recordType === 'entry');
    expect(entrySources).toHaveLength(DEMO_ENTRIES.length);
    for (const source of entrySources) {
      expect(source.title).toMatch(/^Uzman notu: \\d{2}\\.\\d{2}\\.\\d{4}$/);
    }
    for (const source of summary.sources) {
      expect(Object.keys(source).sort()).toEqual(['recordId', 'recordType', 'title']);
      expect(['event', 'task', 'entry']).toContain(source.recordType);
      expect(Number.isInteger(source.recordId)).toBe(true);
      expect(typeof source.title).toBe('string');
    }
  });

  test('gövde hiç gönderilmese de bu hafta özetlenir', async () => {
    const res = await request(app).post(summariesUrl()).set(auth(parent));
    expect(res.status).toBe(201);
    expect(res.body.summary.weekStart).toBe(dayOfThisWeek(0));
  });

  test('kaynaklar haftanın tüm etkinlik, görev ve notlarını listeler (FR-M8-04)', async () => {
    const res = await request(app).post(summariesUrl()).set(auth(parent)).send({});
    const { sources } = res.body.summary;
    expect(sources).toHaveLength(TOTAL_SEED_RECORDS);
    const count = (type) => sources.filter((s) => s.recordType === type).length;
    expect(count('event')).toBe(DEMO_EVENTS.length);
    expect(count('task')).toBe(DEMO_TASKS.length);
    expect(count('entry')).toBe(DEMO_ENTRIES.length);
  });

  test('her kaynak gerçekten bu çocuğun bir kaydına işaret eder', async () => {
    const res = await request(app).post(summariesUrl()).set(auth(parent)).send({});
    const tables = { event: 'EVENT', task: 'TASK', entry: 'ENTRY' };
    for (const s of res.body.summary.sources) {
      const row = db
        .prepare(`SELECT child_id FROM ${tables[s.recordType]} WHERE id = ?`)
        .get(s.recordId);
      expect(row).toBeTruthy();
      expect(row.child_id).toBe(childId);
    }
  });

  test('bağlı uzman özetini alır: readerRole specialist, metin veliden farklı (FR-M8-02)', async () => {
    const parentRes = await request(app).post(summariesUrl()).set(auth(parent)).send({});
    const specialistRes = await request(app).post(summariesUrl()).set(auth(specialist)).send({});
    expect(specialistRes.status).toBe(201);
    expect(specialistRes.body.summary.readerRole).toBe('specialist');
    expect(specialistRes.body.summary.text).not.toBe(parentRes.body.summary.text);
    expect(specialistRes.body.summary.sources).toHaveLength(TOTAL_SEED_RECORDS);
  });

  test('AI modülüne isteyen rol ve haftanın kayıtları gider, kimlik numaraları gitmez (FR-M8-05)', async () => {
    const spy = jest.spyOn(aiClient, 'generateSummary');
    await request(app).post(summariesUrl()).set(auth(parent)).send({});
    await request(app).post(summariesUrl()).set(auth(specialist)).send({});

    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[0][0].role).toBe('parent');
    expect(spy.mock.calls[1][0].role).toBe('specialist');

    const { weekStart, records } = spy.mock.calls[0][0];
    expect(weekStart).toBe(dayOfThisWeek(0));
    expect(records).toHaveLength(TOTAL_SEED_RECORDS);
    for (const record of records) {
      expect(Object.keys(record)).not.toContain('id');
      expect(['event', 'task', 'entry']).toContain(record.type);
    }
    expect(records.filter((r) => r.type === 'entry').map((r) => r.text)).toEqual(
      expect.arrayContaining(DEMO_ENTRIES.map((e) => e[1]))
    );
  });

  test('başka çocuğun kayıtları özete karışmaz', async () => {
    const otherChild = db
      .prepare('INSERT INTO CHILD (name, parent_id) VALUES (?, ?)')
      .run('Başka Çocuk', idOf('parent@example.com')).lastInsertRowid;
    const day = dayOfThisWeek(1);
    db.prepare('INSERT INTO EVENT (child_id, title, starts_at, created_by) VALUES (?, ?, ?, ?)').run(
      otherChild,
      'Başka çocuğun etkinliği',
      `${day}T09:00`,
      idOf('parent@example.com')
    );
    db.prepare(
      'INSERT INTO ENTRY (child_id, specialist_id, entry_date, text) VALUES (?, ?, ?, ?)'
    ).run(otherChild, idOf('specialist@example.com'), day, 'Başka çocuğun gizli notu');

    const spy = jest.spyOn(aiClient, 'generateSummary');
    const res = await request(app).post(summariesUrl()).set(auth(parent)).send({});
    expect(res.body.summary.sources).toHaveLength(TOTAL_SEED_RECORDS);
    expect(JSON.stringify(spy.mock.calls[0][0])).not.toContain('Başka çocuğun');
  });

  test('week verilirse o haftanın pazartesisi weekStart olur; haftanın ortasındaki gün de olur', async () => {
    const res = await request(app).post(summariesUrl()).set(auth(parent)).send({ week: '2030-01-10' });
    expect(res.status).toBe(201);
    expect(res.body.summary.weekStart).toBe('2030-01-07');
  });

  test('sadece seçilen haftanın kayıtları özete girer', async () => {
    const by = idOf('parent@example.com');
    const insertEvent = db.prepare(
      'INSERT INTO EVENT (child_id, title, starts_at, created_by) VALUES (?, ?, ?, ?)'
    );
    insertEvent.run(childId, 'Önceki pazar', '2030-02-03T23:59', by);
    insertEvent.run(childId, 'Pazartesi sabahı', '2030-02-04T00:00', by);
    insertEvent.run(childId, 'Pazar akşamı', '2030-02-10T23:59', by);
    insertEvent.run(childId, 'Sonraki pazartesi', '2030-02-11T00:00', by);

    const res = await request(app).post(summariesUrl()).set(auth(parent)).send({ week: '2030-02-04' });
    expect(res.body.summary.sources.map((s) => s.title)).toEqual(['Pazartesi sabahı', 'Pazar akşamı']);
  });

  test('kayıtsız hafta hata değil: boş kaynak listesi, AI çağrılmaz', async () => {
    const spy = jest.spyOn(aiClient, 'generateSummary');
    const res = await request(app).post(summariesUrl()).set(auth(parent)).send({ week: '2031-06-02' });
    expect(res.status).toBe(201);
    expect(res.body.summary.sources).toEqual([]);
    expect(res.body.summary.text).toBe(EMPTY_WEEK_TEXT);
    expect(spy).not.toHaveBeenCalled();
  });

  test('özet ve kaynakları veritabanına kaydedilir', async () => {
    const before = summaryCount();
    const res = await request(app).post(summariesUrl()).set(auth(specialist)).send({});
    expect(summaryCount()).toBe(before + 1);
    const row = db.prepare('SELECT * FROM AI_SUMMARY WHERE id = ?').get(res.body.summary.id);
    expect(row).toMatchObject({
      child_id: childId,
      requested_by: idOf('specialist@example.com'),
      reader_role: 'specialist',
      week_start: dayOfThisWeek(0),
      feedback: null,
    });
    expect(
      db.prepare('SELECT COUNT(*) AS n FROM SUMMARY_SOURCE WHERE summary_id = ?').get(row.id).n
    ).toBe(TOTAL_SEED_RECORDS);
  });

  test('AI hatasında 502 döner ve özet kaydedilmez', async () => {
    jest
      .spyOn(aiClient, 'generateSummary')
      .mockRejectedValueOnce(new aiClient.AiError(502, 'AI hizmetine ulaşılamadı'));
    const before = summaryCount();
    const res = await request(app).post(summariesUrl()).set(auth(parent)).send({});
    expect(res.status).toBe(502);
    expect(res.body.error).toBe('AI hizmetine ulaşılamadı');
    expect(summaryCount()).toBe(before);
  });

  test('çocuk özet isteyemez → 403', async () => {
    const before = summaryCount();
    const res = await request(app).post(summariesUrl()).set(auth(child)).send({});
    expect(res.status).toBe(403);
    expect(summaryCount()).toBe(before);
  });

  test('bağlı olmayan uzman özet isteyemez → 403', async () => {
    const before = summaryCount();
    const res = await request(app).post(summariesUrl()).set(auth(teacher)).send({});
    expect(res.status).toBe(403);
    expect(summaryCount()).toBe(before);
  });

  test('token olmadan → 401', async () => {
    const res = await request(app).post(summariesUrl()).send({});
    expect(res.status).toBe(401);
  });

  test('olmayan çocuk → 404', async () => {
    const res = await request(app).post(summariesUrl(9999)).set(auth(parent)).send({});
    expect(res.status).toBe(404);
  });

  test.each([
    ['yanlış biçim', { week: '07.01.2030' }],
    ['olmayan gün', { week: '2030-02-30' }],
    ['metin olmayan hafta', { week: 20300107 }],
    ['null hafta', { week: null }],
  ])('geçersiz week (%s) → 400', async (_name, body) => {
    const before = summaryCount();
    const res = await request(app).post(summariesUrl()).set(auth(parent)).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
    expect(summaryCount()).toBe(before);
  });
});

describe('POST /api/summaries/:summaryId/feedback', () => {
  let parentSummaryId, specialistSummaryId;

  beforeEach(async () => {
    parentSummaryId = (await request(app).post(summariesUrl()).set(auth(parent)).send({}))
      .body.summary.id;
    specialistSummaryId = (await request(app).post(summariesUrl()).set(auth(specialist)).send({}))
      .body.summary.id;
  });

  test('özeti isteyen "helpful" işaretler → 200', async () => {
    const res = await request(app)
      .post(feedbackUrl(parentSummaryId))
      .set(auth(parent))
      .send({ feedback: 'helpful' });
    expect(res.status).toBe(200);
    expect(res.body.feedback).toBe('helpful');
    expect(Object.keys(res.body.summary).sort()).toEqual([
      'id',
      'readerRole',
      'sources',
      'text',
      'weekStart',
    ]);
    expect(res.body.summary.id).toBe(parentSummaryId);
    expect(
      db.prepare('SELECT feedback FROM AI_SUMMARY WHERE id = ?').get(parentSummaryId).feedback
    ).toBe('helpful');
  });

  test('uzman da kendi özetini işaretler, sonradan "incorrect" olarak değiştirebilir', async () => {
    await request(app)
      .post(feedbackUrl(specialistSummaryId))
      .set(auth(specialist))
      .send({ feedback: 'helpful' });
    const res = await request(app)
      .post(feedbackUrl(specialistSummaryId))
      .set(auth(specialist))
      .send({ feedback: 'incorrect' });
    expect(res.status).toBe(200);
    expect(res.body.feedback).toBe('incorrect');
    expect(
      db.prepare('SELECT feedback FROM AI_SUMMARY WHERE id = ?').get(specialistSummaryId).feedback
    ).toBe('incorrect');
  });

  test('başkasının özetine geri bildirim verilemez → 404 ve değişmez', async () => {
    const res = await request(app)
      .post(feedbackUrl(parentSummaryId))
      .set(auth(specialist))
      .send({ feedback: 'incorrect' });
    expect(res.status).toBe(404);
    expect(
      db.prepare('SELECT feedback FROM AI_SUMMARY WHERE id = ?').get(parentSummaryId).feedback
    ).toBeNull();
  });

  test.each([
    ['feedback yok', {}],
    ['bilinmeyen değer', { feedback: 'good' }],
    ['metin olmayan değer', { feedback: 1 }],
  ])('%s → 400 ve değişmez', async (_name, body) => {
    const res = await request(app).post(feedbackUrl(parentSummaryId)).set(auth(parent)).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
    expect(
      db.prepare('SELECT feedback FROM AI_SUMMARY WHERE id = ?').get(parentSummaryId).feedback
    ).toBeNull();
  });

  test('gövde hiç yoksa → 400', async () => {
    const res = await request(app).post(feedbackUrl(parentSummaryId)).set(auth(parent));
    expect(res.status).toBe(400);
  });

  test('çocuk geri bildirim veremez → 403', async () => {
    const res = await request(app)
      .post(feedbackUrl(parentSummaryId))
      .set(auth(child))
      .send({ feedback: 'helpful' });
    expect(res.status).toBe(403);
  });

  test('token olmadan → 401', async () => {
    const res = await request(app).post(feedbackUrl(parentSummaryId)).send({ feedback: 'helpful' });
    expect(res.status).toBe(401);
  });

  test('olmayan özet → 404', async () => {
    const res = await request(app)
      .post(feedbackUrl(999999))
      .set(auth(parent))
      .send({ feedback: 'helpful' });
    expect(res.status).toBe(404);
  });

  test('sayı olmayan özet numarası → 404', async () => {
    const res = await request(app)
      .post(feedbackUrl('abc'))
      .set(auth(parent))
      .send({ feedback: 'helpful' });
    expect(res.status).toBe(404);
  });

  test('uzmanın çocukla bağı kalktıysa geri bildirim verilemez → 403', async () => {
    db.prepare('DELETE FROM SPECIALIST_LINK WHERE child_id = ? AND specialist_id = ?').run(
      childId,
      idOf('specialist@example.com')
    );
    try {
      const res = await request(app)
        .post(feedbackUrl(specialistSummaryId))
        .set(auth(specialist))
        .send({ feedback: 'helpful' });
      expect(res.status).toBe(403);
      expect(
        db.prepare('SELECT feedback FROM AI_SUMMARY WHERE id = ?').get(specialistSummaryId).feedback
      ).toBeNull();
    } finally {
      db.prepare(
        'INSERT INTO SPECIALIST_LINK (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)'
      ).run(childId, idOf('specialist@example.com'), 'psychologist');
    }
  });
});
