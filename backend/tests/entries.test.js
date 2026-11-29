process.env.DB_FILE = ':memory:';
process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const app = require('../src/app');
const db = require('../src/db');
const { seed, dayOfThisWeek, DEMO_ENTRIES } = require('../src/seed');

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

let parent, specialist, child, teacher, childId, otherChildId;

beforeAll(async () => {
  seed();
  childId = db.prepare("SELECT id FROM CHILD WHERE name = 'Demo Çocuk'").get().id;
  parent = await tokenFor('parent@example.com');
  specialist = await tokenFor('specialist@example.com');
  child = await tokenFor('child@example.com');
  teacher = await tokenFor('teacher@example.com');

  // Başka bir çocuk: Demo Uzman ona da bağlı (not başka çocuğa ait olunca 404 testi için).
  otherChildId = db
    .prepare('INSERT INTO CHILD (name, parent_id) VALUES (?, ?)')
    .run('Başka Çocuk', idOf('parent@example.com')).lastInsertRowid;
  db.prepare(
    'INSERT INTO SPECIALIST_LINK (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)'
  ).run(otherChildId, idOf('specialist@example.com'), 'psychologist');
});

const entriesUrl = (id = childId) => `/api/children/${id}/entries`;
const entryCount = () =>
  db.prepare('SELECT COUNT(*) AS n FROM ENTRY WHERE child_id = ?').get(childId).n;
const localToday = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

describe('POST /api/children/:childId/entries', () => {
  const validEntry = { text: 'Bugün derse katılımı iyiydi.', entryDate: '2030-03-04' };

  test('bağlı uzman not ekler → 201 ve sözleşmedeki alanlar', async () => {
    const res = await request(app).post(entriesUrl()).set(auth(specialist)).send(validEntry);
    expect(res.status).toBe(201);
    expect(res.body.entry).toMatchObject({
      text: 'Bugün derse katılımı iyiydi.',
      entryDate: '2030-03-04',
      edited: false,
      specialistId: idOf('specialist@example.com'),
      specialistName: 'Demo Uzman',
    });
    expect(Object.keys(res.body.entry).sort()).toEqual([
      'edited',
      'entryDate',
      'id',
      'specialistId',
      'specialistName',
      'text',
    ]);
  });

  test('tarih verilmezse bugünün tarihi kullanılır', async () => {
    const res = await request(app)
      .post(entriesUrl())
      .set(auth(specialist))
      .send({ text: 'Tarihsiz not' });
    expect(res.status).toBe(201);
    expect(res.body.entry.entryDate).toBe(localToday());
  });

  test('metindeki baştaki ve sondaki boşluklar kırpılır', async () => {
    const res = await request(app)
      .post(entriesUrl())
      .set(auth(specialist))
      .send({ text: '   Kırpılacak not  ', entryDate: '2030-03-04' });
    expect(res.status).toBe(201);
    expect(res.body.entry.text).toBe('Kırpılacak not');
  });

  test('veli not ekleyemez → 403', async () => {
    const before = entryCount();
    const res = await request(app).post(entriesUrl()).set(auth(parent)).send(validEntry);
    expect(res.status).toBe(403);
    expect(entryCount()).toBe(before);
  });

  test('çocuk not ekleyemez → 403', async () => {
    const before = entryCount();
    const res = await request(app).post(entriesUrl()).set(auth(child)).send(validEntry);
    expect(res.status).toBe(403);
    expect(entryCount()).toBe(before);
  });

  test('bağlı olmayan uzman not ekleyemez → 403', async () => {
    const before = entryCount();
    const res = await request(app).post(entriesUrl()).set(auth(teacher)).send(validEntry);
    expect(res.status).toBe(403);
    expect(entryCount()).toBe(before);
  });

  test('token olmadan → 401', async () => {
    const res = await request(app).post(entriesUrl()).send(validEntry);
    expect(res.status).toBe(401);
  });

  test('olmayan çocuk → 404', async () => {
    const res = await request(app).post(entriesUrl(9999)).set(auth(specialist)).send(validEntry);
    expect(res.status).toBe(404);
  });

  test.each([
    ['metin yok', { entryDate: '2030-03-04' }],
    ['metin sadece boşluk', { text: '   ', entryDate: '2030-03-04' }],
    ['metin metin değil', { text: 42, entryDate: '2030-03-04' }],
    ['metin çok uzun', { text: 'a'.repeat(2001), entryDate: '2030-03-04' }],
    ['olmayan gün', { text: 'Not', entryDate: '2030-02-30' }],
    ['yanlış tarih biçimi', { text: 'Not', entryDate: '04.03.2030' }],
    ['saatli tarih', { text: 'Not', entryDate: '2030-03-04T09:30' }],
  ])('%s → 400', async (_name, body) => {
    const before = entryCount();
    const res = await request(app).post(entriesUrl()).set(auth(specialist)).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
    expect(entryCount()).toBe(before);
  });

  test('gövde hiç yoksa → 400', async () => {
    const res = await request(app).post(entriesUrl()).set(auth(specialist));
    expect(res.status).toBe(400);
  });
});

describe('GET /api/children/:childId/entries', () => {
  test('veli tüm notları görür, en yeni tarih önce', async () => {
    const res = await request(app).get(entriesUrl()).set(auth(parent));
    expect(res.status).toBe(200);
    const dates = res.body.entries.map((e) => e.entryDate);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(res.body.entries.length).toBe(entryCount());
    expect(res.body.entries.length).toBeGreaterThanOrEqual(DEMO_ENTRIES.length);
  });

  test('seed notları bu haftanın tarihlerinde gelir', async () => {
    const res = await request(app).get(entriesUrl()).set(auth(parent));
    const thisWeek = res.body.entries.filter(
      (e) => e.entryDate >= dayOfThisWeek(0) && e.entryDate <= dayOfThisWeek(6)
    );
    expect(thisWeek.length).toBeGreaterThanOrEqual(DEMO_ENTRIES.length);
  });

  test('bağlı uzman görür', async () => {
    const res = await request(app).get(entriesUrl()).set(auth(specialist));
    expect(res.status).toBe(200);
    expect(res.body.entries.length).toBe(entryCount());
  });

  test('çocuk hiçbir notu göremez → 403', async () => {
    const res = await request(app).get(entriesUrl()).set(auth(child));
    expect(res.status).toBe(403);
    expect(res.body.entries).toBeUndefined();
  });

  test('bağlı olmayan uzman göremez → 403', async () => {
    const res = await request(app).get(entriesUrl()).set(auth(teacher));
    expect(res.status).toBe(403);
  });

  test('uzman bağlı olmadığı çocuğun notlarını göremez → 403', async () => {
    const strangerChild = db
      .prepare('INSERT INTO CHILD (name, parent_id) VALUES (?, ?)')
      .run('Yabancı Çocuk', idOf('parent@example.com')).lastInsertRowid;
    const res = await request(app).get(entriesUrl(strangerChild)).set(auth(specialist));
    expect(res.status).toBe(403);
  });

  test('token olmadan → 401', async () => {
    const res = await request(app).get(entriesUrl());
    expect(res.status).toBe(401);
  });

  test('olmayan çocuk → 404', async () => {
    const res = await request(app).get(entriesUrl(9999)).set(auth(parent));
    expect(res.status).toBe(404);
  });

  test('başka çocuğun notları listeye karışmaz', async () => {
    db.prepare(
      'INSERT INTO ENTRY (child_id, specialist_id, entry_date, text) VALUES (?, ?, ?, ?)'
    ).run(otherChildId, idOf('specialist@example.com'), '2030-04-01', 'Başka çocuğun notu');
    const res = await request(app).get(entriesUrl()).set(auth(parent));
    expect(res.body.entries.map((e) => e.text)).not.toContain('Başka çocuğun notu');
  });
});

describe('PUT /api/children/:childId/entries/:entryId', () => {
  let entryId;
  const entryUrl = (id = entryId, cid = childId) => `${entriesUrl(cid)}/${id}`;

  beforeEach(async () => {
    const res = await request(app)
      .post(entriesUrl())
      .set(auth(specialist))
      .send({ text: 'İlk hali', entryDate: '2030-05-06' });
    entryId = res.body.entry.id;
  });

  test('yazan uzman düzenler → 200 ve edited true', async () => {
    const res = await request(app)
      .put(entryUrl())
      .set(auth(specialist))
      .send({ text: 'Düzenlenmiş hali', entryDate: '2030-05-07' });
    expect(res.status).toBe(200);
    expect(res.body.entry).toMatchObject({
      id: entryId,
      text: 'Düzenlenmiş hali',
      entryDate: '2030-05-07',
      edited: true,
    });

    const list = await request(app).get(entriesUrl()).set(auth(parent));
    expect(list.body.entries.find((e) => e.id === entryId).edited).toBe(true);
  });

  test('tarih verilmezse mevcut tarih korunur', async () => {
    const res = await request(app).put(entryUrl()).set(auth(specialist)).send({ text: 'Sadece metin' });
    expect(res.status).toBe(200);
    expect(res.body.entry.entryDate).toBe('2030-05-06');
    expect(res.body.entry.edited).toBe(true);
  });

  test('ikinci düzenlemeden sonra da edited true kalır', async () => {
    await request(app).put(entryUrl()).set(auth(specialist)).send({ text: 'Bir' });
    const res = await request(app).put(entryUrl()).set(auth(specialist)).send({ text: 'İki' });
    expect(res.status).toBe(200);
    expect(res.body.entry.edited).toBe(true);
    expect(res.body.entry.text).toBe('İki');
  });

  test('düzenlenmemiş not edited false görünür', async () => {
    const list = await request(app).get(entriesUrl()).set(auth(parent));
    expect(list.body.entries.find((e) => e.id === entryId).edited).toBe(false);
  });

  test('veli düzenleyemez → 403', async () => {
    const res = await request(app).put(entryUrl()).set(auth(parent)).send({ text: 'Veli' });
    expect(res.status).toBe(403);
    expect(db.prepare('SELECT text FROM ENTRY WHERE id = ?').get(entryId).text).toBe('İlk hali');
  });

  test('çocuk düzenleyemez → 403', async () => {
    const res = await request(app).put(entryUrl()).set(auth(child)).send({ text: 'Çocuk' });
    expect(res.status).toBe(403);
    expect(db.prepare('SELECT text FROM ENTRY WHERE id = ?').get(entryId).text).toBe('İlk hali');
  });

  test('bağlı olmayan uzman düzenleyemez → 403', async () => {
    const res = await request(app).put(entryUrl()).set(auth(teacher)).send({ text: 'Yabancı' });
    expect(res.status).toBe(403);
    expect(db.prepare('SELECT text FROM ENTRY WHERE id = ?').get(entryId).text).toBe('İlk hali');
  });

  test('bağlı olan ama notu yazmayan uzman düzenleyemez → 403', async () => {
    db.prepare(
      'INSERT OR IGNORE INTO SPECIALIST_LINK (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)'
    ).run(childId, idOf('teacher@example.com'), 'teacher');
    const res = await request(app).put(entryUrl()).set(auth(teacher)).send({ text: 'Başkasının notu' });
    expect(res.status).toBe(403);
    expect(db.prepare('SELECT text, edited FROM ENTRY WHERE id = ?').get(entryId)).toEqual({
      text: 'İlk hali',
      edited: 0,
    });
    db.prepare('DELETE FROM SPECIALIST_LINK WHERE child_id = ? AND specialist_id = ?').run(
      childId,
      idOf('teacher@example.com')
    );
  });

  test('token olmadan → 401', async () => {
    const res = await request(app).put(entryUrl()).send({ text: 'Anonim' });
    expect(res.status).toBe(401);
  });

  test('olmayan not → 404', async () => {
    const res = await request(app).put(entryUrl(999999)).set(auth(specialist)).send({ text: 'x' });
    expect(res.status).toBe(404);
  });

  test('sayı olmayan not numarası → 404', async () => {
    const res = await request(app).put(entryUrl('abc')).set(auth(specialist)).send({ text: 'x' });
    expect(res.status).toBe(404);
  });

  test('başka çocuğa ait not bu çocuğun adresinden düzenlenemez → 404', async () => {
    const other = db
      .prepare(
        'INSERT INTO ENTRY (child_id, specialist_id, entry_date, text) VALUES (?, ?, ?, ?)'
      )
      .run(otherChildId, idOf('specialist@example.com'), '2030-06-01', 'Diğer çocuğun notu');
    const res = await request(app)
      .put(entryUrl(other.lastInsertRowid))
      .set(auth(specialist))
      .send({ text: 'Karışmış' });
    expect(res.status).toBe(404);
    expect(db.prepare('SELECT text FROM ENTRY WHERE id = ?').get(other.lastInsertRowid).text).toBe(
      'Diğer çocuğun notu'
    );
  });

  test.each([
    ['metin yok', { entryDate: '2030-05-07' }],
    ['metin sadece boşluk', { text: '  ' }],
    ['metin çok uzun', { text: 'a'.repeat(2001) }],
    ['geçersiz tarih', { text: 'Not', entryDate: '2030-13-01' }],
  ])('%s → 400 ve not değişmez', async (_name, body) => {
    const res = await request(app).put(entryUrl()).set(auth(specialist)).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
    expect(db.prepare('SELECT text, edited FROM ENTRY WHERE id = ?').get(entryId)).toEqual({
      text: 'İlk hali',
      edited: 0,
    });
  });
});
