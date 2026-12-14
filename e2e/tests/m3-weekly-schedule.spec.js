const { test, expect } = require('@playwright/test');

async function login(page, email, password) {
  await page.goto('/');
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(password);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page.getByRole('button', { name: 'Çıkış' })).toBeVisible();
}

async function openSchedule(page) {
  await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Takvim' }).click();
  await expect(page.getByRole('heading', { name: 'Takvim' })).toBeVisible();
}

const pad = (n) => String(n).padStart(2, '0');

function mondayOfThisWeek() {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date;
}

function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

const toIso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toTr = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
const weekLabel = (monday) => `${toTr(monday)} – ${toTr(addDays(monday, 6))}`;

async function addEvent(page, title, date, time) {
  await page.getByLabel('Başlık').fill(title);
  await page.getByLabel('Tarih').fill(toIso(date));
  await page.getByLabel('Saat').fill(time);
  await page.getByRole('button', { name: 'Etkinliği ekle' }).click();
  await expect(page.getByRole('status')).toHaveText('Etkinlik eklendi.');
}

test('veli bu haftaya etkinlik ekler, etkinlik doğru günde saatiyle görünür (FR-M3-01, FR-M3-02)', async ({ page }) => {
  const title = `Doktor kontrolü ${Date.now()}`;
  const monday = mondayOfThisWeek();

  await login(page, 'parent@example.com', 'Parent123!');
  await openSchedule(page);
  await expect(page.getByText(weekLabel(monday))).toBeVisible();

  await addEvent(page, title, addDays(monday, 2), '14:30');

  const wednesday = page.getByRole('list', { name: 'Çarşamba' }).getByRole('listitem').filter({ hasText: title });
  await expect(wednesday).toContainText('14:30');
  await expect(page.getByRole('list', { name: 'Salı' }).getByText(title)).toHaveCount(0);
});

test('önceki ve sonraki hafta butonları haftayı değiştirir (FR-M3-02)', async ({ page }) => {
  const title = `Yüzme yarışı ${Date.now()}`;
  const monday = mondayOfThisWeek();

  await login(page, 'parent@example.com', 'Parent123!');
  await openSchedule(page);
  await addEvent(page, title, addDays(monday, 4), '10:00');
  await expect(page.getByText(title)).toBeVisible();

  await page.getByRole('button', { name: /Sonraki hafta/ }).click();
  await expect(page.getByText(weekLabel(addDays(monday, 7)))).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);

  await page.getByRole('button', { name: /Önceki hafta/ }).click();
  await page.getByRole('button', { name: /Önceki hafta/ }).click();
  await expect(page.getByText(weekLabel(addDays(monday, -7)))).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);

  await page.getByRole('button', { name: /Sonraki hafta/ }).click();
  await expect(page.getByText(weekLabel(monday))).toBeVisible();
  await expect(page.getByRole('list', { name: 'Cuma' }).getByText(title)).toBeVisible();
});

test('başka haftaya eklenen etkinlikten sonra sayfa o haftaya geçer', async ({ page }) => {
  const title = `Okul gezisi ${Date.now()}`;
  const nextMonday = addDays(mondayOfThisWeek(), 7);

  await login(page, 'specialist@example.com', 'Specialist123!');
  await openSchedule(page);
  await addEvent(page, title, addDays(nextMonday, 1), '09:15');

  await expect(page.getByText(weekLabel(nextMonday))).toBeVisible();
  await expect(page.getByRole('list', { name: 'Salı' }).getByRole('listitem').filter({ hasText: title })).toContainText(
    '09:15'
  );
});

test('çocuk velinin eklediği etkinliği görür ama formu görmez (FR-M3-03, FR-M3-05)', async ({ browser, request }) => {
  const title = `Diş hekimi ${Date.now()}`;
  const monday = mondayOfThisWeek();
  const parentPage = await (await browser.newContext()).newPage();
  const childPage = await (await browser.newContext()).newPage();

  await login(parentPage, 'parent@example.com', 'Parent123!');
  await openSchedule(parentPage);
  await addEvent(parentPage, title, addDays(monday, 3), '16:45');

  await login(childPage, 'child@example.com', 'Child123!');
  await openSchedule(childPage);
  const thursday = childPage.getByRole('list', { name: 'Perşembe' }).getByRole('listitem').filter({ hasText: title });
  await expect(thursday).toContainText('16:45');
  await expect(childPage.getByRole('list', { name: 'Pazartesi' })).toContainText('Psikolog seansı');

  await expect(childPage.getByRole('heading', { name: 'Etkinlik ekle' })).toHaveCount(0);
  await expect(childPage.getByLabel('Başlık')).toHaveCount(0);
  await expect(childPage.getByRole('button', { name: 'Etkinliği ekle' })).toHaveCount(0);

  const res = await request.post('/api/auth/login', { data: { email: 'child@example.com', password: 'Child123!' } });
  const token = (await res.json()).token;
  const headers = { Authorization: `Bearer ${token}` };
  const children = await (await request.get('/api/children', { headers })).json();
  const created = await request.post(`/api/children/${children.children[0].id}/events`, {
    headers,
    data: { title: 'Çocuğun eklediği', startsAt: `${toIso(monday)}T10:00` },
  });
  expect(created.status()).toBe(403);
});
