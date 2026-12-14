const { test, expect } = require('@playwright/test');

// M1 – Giriş ve roller: hatalı şifre, role göre menü, çıkış ve süresi dolan oturum
// (FR-M1-01, FR-M1-02, FR-M1-03, FR-M1-05, FR-M1-07).

async function login(page, email, password) {
  await page.goto('/');
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(password);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
}

const menuLinks = (page) => page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link');

test('hatalı şifrede hata mesajı gösterilir, giriş yapılmaz', async ({ page }) => {
  await login(page, 'parent@example.com', 'yanlis-sifre');
  await expect(page.getByRole('alert')).toHaveText('E-posta veya şifre hatalı');
  await expect(page.getByRole('button', { name: 'Çıkış' })).toHaveCount(0);
});

test('her rol sadece kendi menüsünü görür (FR-M1-03)', async ({ browser }) => {
  const menus = {
    'parent@example.com': ['Parent123!', ['Ana sayfa', 'Uzmanlar', 'Görevler', 'Notlar', 'Takvim', 'İstatistik', 'Dokümanlar']],
    'specialist@example.com': ['Specialist123!', ['Ana sayfa', 'Çocuklarım', 'Görevler', 'Notlar', 'Takvim', 'İstatistik', 'Dokümanlar']],
    'child@example.com': ['Child123!', ['Ana sayfa', 'Görevlerim', 'Takvim']],
  };

  for (const [email, [password, expected]] of Object.entries(menus)) {
    const page = await (await browser.newContext()).newPage();
    await login(page, email, password);
    await expect(page.getByRole('button', { name: 'Çıkış' })).toBeVisible();
    await expect(menuLinks(page)).toHaveText(expected);
  }
});

test('çıkış token\'ı siler ve sayfa yenilenince giriş ekranı gelir (FR-M1-07)', async ({ page }) => {
  await login(page, 'parent@example.com', 'Parent123!');
  await expect(page.getByRole('heading', { name: /Hoş geldin, Demo Veli/ })).toBeVisible();

  await page.getByRole('button', { name: 'Çıkış' }).click();
  await expect(page.getByRole('button', { name: 'Giriş yap' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Giriş yap' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
});

test('geçersiz token ile istek 401 alınca oturum kapanır ve mesaj gösterilir (FR-M1-05)', async ({ page }) => {
  await login(page, 'parent@example.com', 'Parent123!');
  await expect(page.getByRole('button', { name: 'Çıkış' })).toBeVisible();

  // Süresi dolmuş/bozuk bir token'ı taklit et; sayfa içi gezinme bir API isteği tetikler.
  await page.evaluate(() => localStorage.setItem('token', 'gecersiz-token'));
  await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: 'Uzmanlar' }).click();

  await expect(page.getByRole('status')).toContainText('Oturumunuzun süresi doldu');
  await expect(page.getByRole('button', { name: 'Giriş yap' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
});
