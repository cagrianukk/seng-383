const { test, expect } = require('@playwright/test');

// M6 – Dokümanlar: veli yükler, bağlı uzman indirir; yanlış tür reddedilir; çocuk erişemez
// (FR-M6-01 … FR-M6-05).

async function login(page, email, password) {
  await page.goto('/');
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(password);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page.getByRole('button', { name: 'Çıkış' })).toBeVisible();
}

// En küçük geçerli PDF: dosya imzası "%PDF-" ile başlar (backend imzaya bakar).
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

test('veli PDF yükler, listede görür; bağlı uzman indirir (FR-M6-01, -03, -04)', async ({ browser }) => {
  const fileName = `gelisim-raporu-${Date.now()}.pdf`;
  const parentPage = await (await browser.newContext()).newPage();
  const specialistPage = await (await browser.newContext()).newPage();

  await login(parentPage, 'parent@example.com', 'Parent123!');
  await parentPage.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Dokümanlar' }).click();
  await parentPage
    .getByLabel('Dosya (PDF, PNG veya JPEG, en fazla 5 MB)')
    .setInputFiles({ name: fileName, mimeType: 'application/pdf', buffer: PDF });
  await parentPage.getByRole('button', { name: 'Yükle' }).click();
  await expect(parentPage.getByRole('status')).toHaveText('Doküman yüklendi.');

  const parentRow = parentPage.getByRole('list', { name: 'Yüklenen dokümanlar' }).getByRole('listitem').filter({ hasText: fileName });
  await expect(parentRow).toContainText('PDF');
  await expect(parentRow).toContainText('Demo Veli');

  // Bağlı uzman aynı dokümanı görür ve indirir
  await login(specialistPage, 'specialist@example.com', 'Specialist123!');
  await specialistPage.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Dokümanlar' }).click();
  const specialistRow = specialistPage.getByRole('listitem').filter({ hasText: fileName });
  const downloadPromise = specialistPage.waitForEvent('download');
  await specialistRow.getByRole('button', { name: 'İndir' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(fileName);
});

test('PDF, PNG veya JPEG olmayan dosya reddedilir (FR-M6-02)', async ({ page }) => {
  await login(page, 'parent@example.com', 'Parent123!');
  await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Dokümanlar' }).click();
  const input = page.getByLabel('Dosya (PDF, PNG veya JPEG, en fazla 5 MB)');

  // Uzantısı yanlış dosya
  await input.setInputFiles({ name: 'notlar.txt', mimeType: 'text/plain', buffer: Buffer.from('merhaba') });
  await page.getByRole('button', { name: 'Yükle' }).click();
  await expect(page.getByRole('alert')).toHaveText('Sadece PDF, PNG veya JPEG dosyası yüklenebilir');

  // PDF gibi görünen ama içeriği PDF olmayan dosya: backend imzaya bakıp reddeder
  await input.setInputFiles({ name: 'sahte.pdf', mimeType: 'application/pdf', buffer: Buffer.from('bu bir pdf degil') });
  await page.getByRole('button', { name: 'Yükle' }).click();
  await expect(page.getByRole('alert')).toHaveText('Sadece PDF, PNG veya JPEG dosyası yüklenebilir');
  await expect(page.getByRole('listitem').filter({ hasText: 'sahte.pdf' })).toHaveCount(0);
});

test('çocuk dokümanlara erişemez (FR-M6-05)', async ({ page, request }) => {
  await login(page, 'child@example.com', 'Child123!');
  await expect(page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Dokümanlar' })).toHaveCount(0);
  await page.goto('/documents');
  await expect(page.getByRole('heading', { name: /Hoş geldin/ })).toBeVisible();

  const res = await request.post('/api/auth/login', { data: { email: 'child@example.com', password: 'Child123!' } });
  const token = (await res.json()).token;
  const children = await (await request.get('/api/children', { headers: { Authorization: `Bearer ${token}` } })).json();
  const list = await request.get(`/api/children/${children.children[0].id}/documents`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(list.status()).toBe(403);
});
