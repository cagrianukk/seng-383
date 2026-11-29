const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DB_FILE = ':memory:';
process.env.JWT_SECRET = 'test-secret';
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tri39-'));

const request = require('supertest');
const app = require('../src/app');
const db = require('../src/db');
const { seed } = require('../src/seed');

const UPLOAD_DIR = process.env.UPLOAD_DIR;
const MB = 1024 * 1024;

const PASSWORDS = {
  'parent@example.com': 'Parent123!',
  'specialist@example.com': 'Specialist123!',
  'child@example.com': 'Child123!',
  'teacher@example.com': 'Teacher123!',
};

async function tokenFor(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: PASSWORDS[email] });
  return res.body.token;
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const idOf = (email) => db.prepare('SELECT id FROM USER WHERE email = ?').get(email).id;

const pdf = (size = 100) => Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(size - 9, 0x20)]);
const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(50)]);
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(50)]);

const filesOnDisk = () => fs.readdirSync(UPLOAD_DIR).length;

let parent, specialist, child, teacher, childId, siblingId;

beforeAll(async () => {
  seed();
  childId = db.prepare("SELECT id FROM CHILD WHERE name = 'Demo Çocuk'").get().id;
  siblingId = db
    .prepare('INSERT INTO CHILD (name, parent_id) VALUES (?, ?)')
    .run('Kardeş', idOf('parent@example.com')).lastInsertRowid;
  parent = await tokenFor('parent@example.com');
  specialist = await tokenFor('specialist@example.com');
  child = await tokenFor('child@example.com');
  teacher = await tokenFor('teacher@example.com');
});

afterAll(() => {
  fs.rmSync(UPLOAD_DIR, { recursive: true, force: true });
});

const docsUrl = (id = childId) => `/api/children/${id}/documents`;

function upload(token, buffer, filename, contentType, id = childId) {
  return request(app)
    .post(docsUrl(id))
    .set(auth(token))
    .attach('file', buffer, { filename, contentType });
}

describe('POST /api/children/:childId/documents', () => {
  test('veli PDF yükler → 201', async () => {
    const res = await upload(parent, pdf(), 'rapor.pdf', 'application/pdf');
    expect(res.status).toBe(201);
    expect(res.body.document).toMatchObject({
      fileName: 'rapor.pdf',
      fileType: 'application/pdf',
      size: 100,
      uploadedBy: idOf('parent@example.com'),
      uploaderName: 'Demo Veli',
    });
    expect(Object.keys(res.body.document).sort()).toEqual([
      'fileName',
      'fileType',
      'id',
      'size',
      'uploadedAt',
      'uploadedBy',
      'uploaderName',
    ]);
  });

  test('bağlı uzman PNG ve JPEG yükler → 201', async () => {
    const resPng = await upload(specialist, png(), 'cizim.png', 'image/png');
    expect(resPng.status).toBe(201);
    const resJpeg = await upload(specialist, jpeg(), 'foto.jpg', 'image/jpeg');
    expect(resJpeg.status).toBe(201);
    expect(resJpeg.body.document.uploaderName).toBe('Demo Uzman');
  });

  test('Türkçe dosya adı bozulmaz', async () => {
    const res = await upload(parent, pdf(), 'Gelişim raporu ğüşıöç.pdf', 'application/pdf');
    expect(res.status).toBe(201);
    expect(res.body.document.fileName).toBe('Gelişim raporu ğüşıöç.pdf');
  });

  test('tam 5 MB kabul edilir', async () => {
    const res = await upload(parent, pdf(5 * MB), 'buyuk.pdf', 'application/pdf');
    expect(res.status).toBe(201);
  });

  test('5 MB üstü → 413 ve dosya diskte kalmaz', async () => {
    const before = filesOnDisk();
    const res = await upload(parent, pdf(5 * MB + 1), 'cok-buyuk.pdf', 'application/pdf');
    expect(res.status).toBe(413);
    expect(filesOnDisk()).toBe(before);
  });

  test.each([
    ['metin dosyası', Buffer.from('merhaba'), 'not.txt', 'text/plain'],
    ['GIF', Buffer.from('GIF89a......'), 'animasyon.gif', 'image/gif'],
    ['PDF gibi görünen metin', Buffer.from('bu bir pdf değil'), 'sahte.pdf', 'application/pdf'],
    ['PNG gibi görünen PDF', pdf(), 'sahte.png', 'image/png'],
  ])('%s → 400 ve dosya diskte kalmaz', async (_name, buffer, filename, contentType) => {
    const before = filesOnDisk();
    const res = await upload(parent, buffer, filename, contentType);
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
    expect(filesOnDisk()).toBe(before);
  });

  test('dosya yok → 400', async () => {
    const res = await request(app).post(docsUrl()).set(auth(parent)).field('note', 'dosyasız');
    expect(res.status).toBe(400);
  });

  test('yanlış alan adıyla dosya → 400', async () => {
    const res = await request(app)
      .post(docsUrl())
      .set(auth(parent))
      .attach('document', pdf(), { filename: 'rapor.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(400);
  });

  test('çocuk yükleyemez → 403 ve dosya diske yazılmaz', async () => {
    const before = filesOnDisk();
    const res = await upload(child, pdf(), 'rapor.pdf', 'application/pdf');
    expect(res.status).toBe(403);
    expect(filesOnDisk()).toBe(before);
  });

  test('bağlı olmayan uzman → 403', async () => {
    const res = await upload(teacher, pdf(), 'rapor.pdf', 'application/pdf');
    expect(res.status).toBe(403);
  });

  test('token olmadan → 401', async () => {
    const res = await request(app)
      .post(docsUrl())
      .attach('file', pdf(), { filename: 'rapor.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(401);
  });

  test('olmayan çocuk → 404', async () => {
    const res = await upload(parent, pdf(), 'rapor.pdf', 'application/pdf', 9999);
    expect(res.status).toBe(404);
  });
});

describe('GET /api/children/:childId/documents', () => {
  test('liste en yeni dosya üstte gelir', async () => {
    const res = await request(app).get(docsUrl()).set(auth(parent));
    expect(res.status).toBe(200);
    const names = res.body.documents.map((d) => d.fileName);
    expect(names[0]).toBe('buyuk.pdf');
    expect(names[names.length - 1]).toBe('rapor.pdf');
    const times = res.body.documents.map((d) => d.uploadedAt);
    expect(times).toEqual([...times].sort().reverse());
  });

  test('bağlı uzman listeyi görür', async () => {
    const res = await request(app).get(docsUrl()).set(auth(specialist));
    expect(res.status).toBe(200);
    expect(res.body.documents.length).toBeGreaterThan(0);
  });

  test('başka çocuğun listesi boş gelir', async () => {
    const res = await request(app).get(docsUrl(siblingId)).set(auth(parent));
    expect(res.status).toBe(200);
    expect(res.body.documents).toEqual([]);
  });

  test('çocuk → 403', async () => {
    const res = await request(app).get(docsUrl()).set(auth(child));
    expect(res.status).toBe(403);
  });

  test('bağlı olmayan uzman → 403', async () => {
    const res = await request(app).get(docsUrl()).set(auth(teacher));
    expect(res.status).toBe(403);
  });
});

describe('GET /api/children/:childId/documents/:documentId/download', () => {
  let documentId;
  const content = pdf(300);

  beforeAll(async () => {
    const res = await upload(parent, content, 'Gelişim raporu.pdf', 'application/pdf');
    documentId = res.body.document.id;
  });

  const downloadUrl = (id = childId, docId = documentId) => `${docsUrl(id)}/${docId}/download`;

  test('veli indirir: içerik, tür ve dosya adı doğru', async () => {
    const res = await request(app)
      .get(downloadUrl())
      .set(auth(parent))
      .buffer(true)
      .parse((r, cb) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^application\/pdf/);
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.headers['content-disposition']).toContain(encodeURIComponent('Gelişim raporu.pdf'));
    expect(Buffer.compare(res.body, content)).toBe(0);
  });

  test('bağlı uzman indirir', async () => {
    const res = await request(app).get(downloadUrl()).set(auth(specialist));
    expect(res.status).toBe(200);
  });

  test('çocuk → 403', async () => {
    const res = await request(app).get(downloadUrl()).set(auth(child));
    expect(res.status).toBe(403);
  });

  test('bağlı olmayan uzman → 403', async () => {
    const res = await request(app).get(downloadUrl()).set(auth(teacher));
    expect(res.status).toBe(403);
  });

  test('başka çocuğun adresiyle → 404', async () => {
    const res = await request(app).get(downloadUrl(siblingId)).set(auth(parent));
    expect(res.status).toBe(404);
  });

  test('olmayan doküman → 404', async () => {
    const res = await request(app).get(downloadUrl(childId, 9999)).set(auth(parent));
    expect(res.status).toBe(404);
  });

  test('sayı olmayan doküman id → 404', async () => {
    const res = await request(app).get(downloadUrl(childId, 'abc')).set(auth(parent));
    expect(res.status).toBe(404);
  });

  test('dosya diskten silinmişse → 404', async () => {
    const stored = db.prepare('SELECT stored_name FROM DOCUMENT WHERE id = ?').get(documentId).stored_name;
    fs.rmSync(path.join(UPLOAD_DIR, stored));
    const res = await request(app).get(downloadUrl()).set(auth(parent));
    expect(res.status).toBe(404);
  });
});
