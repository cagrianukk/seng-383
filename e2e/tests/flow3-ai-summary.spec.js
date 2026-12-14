const { test, expect } = require('@playwright/test');

// SRS Flow 3: Veli seçilen haftanın AI özetini ister (CI'da AI_MODE=mock).
// Özet "AI-generated" etiketli ve öneri olarak gösterilir, kaynak kayıtlarını listeler;
// özeti görmeye yetkisi olmayanlar (çocuk, bağlı olmayan uzman) alamaz (FR-M8-01, -03, -04, -05, -08).

async function login(page, email, password) {
  await page.goto('/');
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(password);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page.getByRole('button', { name: 'Çıkış' })).toBeVisible();
}

async function apiToken(request, email, password) {
  const res = await request.post('/api/auth/login', { data: { email, password } });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).token;
}

test('veli haftalık AI özetini ister; etiketli, kaynaklı ve geri bildirim alıyor', async ({ page }) => {
  await login(page, 'parent@example.com', 'Parent123!');
  await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'İstatistik' }).click();

  await page.getByRole('button', { name: 'Özet oluştur' }).click();

  const card = page.getByRole('region', { name: 'Haftalık AI özeti' });
  await expect(card.getByText('AI-generated')).toBeVisible();
  await expect(card.getByText(/yapay zekâ tarafından üretilmiş bir öneridir/)).toBeVisible();
  await expect(card).toContainText(/\\d{2}\\.\\d{2}\\.\\d{4} haftasında/);
  await expect(card).not.toContainText(/\\d{4}-\\d{2}-\\d{2}/);

  // Kaynaklar: seed bu haftaya etkinlik, görev ve uzman notu ekler; üç tür de listelenir.
  const sources = card.getByRole('list', { name: 'Kaynak kayıtlar' }).getByRole('listitem');
  await expect(sources.first()).toBeVisible();
  await expect(sources.filter({ hasText: 'Etkinlik' }).first()).toBeVisible();
  await expect(sources.filter({ hasText: 'Görev' }).first()).toBeVisible();
  await expect(sources.filter({ hasText: 'Uzman notu' }).first()).toBeVisible();
  await expect(sources.filter({ hasText: /Uzman notu: \\d{2}\\.\\d{2}\\.\\d{4}/ }).first()).toBeVisible();

  // Geri bildirim (FR-M8-08)
  await card.getByRole('button', { name: 'Faydalı' }).click();
  await expect(card.getByRole('status')).toHaveText('Geri bildiriminiz kaydedildi.');
  await expect(card.getByRole('button', { name: 'Faydalı' })).toHaveAttribute('aria-pressed', 'true');
});

test('çocuk ve bağlı olmayan uzman özet alamaz (FR-M8-05)', async ({ page, request }) => {
  // Çocuğun menüsünde özet sayfası yok
  await login(page, 'child@example.com', 'Child123!');
  await expect(page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'İstatistik' })).toHaveCount(0);

  // API düzeyinde: çocuk ve bağlı olmayan öğretmen 403 alır
  const parent = await apiToken(request, 'parent@example.com', 'Parent123!');
  const children = await (
    await request.get('/api/children', { headers: { Authorization: `Bearer ${parent}` } })
  ).json();
  const childId = children.children[0].id;

  for (const [email, password] of [
    ['child@example.com', 'Child123!'],
    ['teacher@example.com', 'Teacher123!'],
  ]) {
    const token = await apiToken(request, email, password);
    const res = await request.post(`/api/children/${childId}/summaries`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {},
    });
    expect(res.status(), email).toBe(403);
  }
});
