const { test, expect } = require('@playwright/test');

// M5 – Uzman notları: bağlı uzman ekler ve düzenler, veli okur, çocuk erişemez
// (FR-M5-01 … FR-M5-04).

async function login(page, email, password) {
  await page.goto('/');
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(password);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page.getByRole('button', { name: 'Çıkış' })).toBeVisible();
}

// Ana sayfada aynı isimli bağlantılar olduğu için tıklamalar ana menüyle sınırlandırılır.
function menuLink(page, name) {
  return page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name });
}

function entryRow(page, text) {
  return page.getByRole('list', { name: 'Uzman notları' }).getByRole('listitem').filter({ hasText: text });
}

test('uzman not ekler ve düzenler, veli okur (FR-M5-01, -02, -04)', async ({ browser }) => {
  const stamp = Date.now();
  const text = `E2E gözlem notu ${stamp}`;
  const updatedText = `E2E düzenlenmiş not ${stamp}`;
  const specialistPage = await (await browser.newContext()).newPage();
  const parentPage = await (await browser.newContext()).newPage();

  await login(specialistPage, 'specialist@example.com', 'Specialist123!');
  await menuLink(specialistPage, 'Notlar').click();
  await specialistPage.getByLabel('Not', { exact: true }).fill(text);
  await specialistPage.getByRole('button', { name: 'Notu ekle' }).click();
  await expect(specialistPage.getByRole('status')).toHaveText('Not eklendi.');

  const row = entryRow(specialistPage, text);
  await expect(row).toContainText('Demo Uzman');
  await expect(row.getByText('Düzenlendi', { exact: true })).toHaveCount(0);

  await row.getByRole('button', { name: 'Düzenle' }).click();
  await specialistPage.getByLabel('Notu düzenle').fill(updatedText);
  await specialistPage.getByRole('button', { name: 'Kaydet' }).click();
  await expect(specialistPage.getByRole('status')).toHaveText('Not güncellendi.');

  const updatedRow = entryRow(specialistPage, updatedText);
  await expect(updatedRow.getByText('Düzenlendi', { exact: true })).toBeVisible();
  await expect(entryRow(specialistPage, text)).toHaveCount(0);

  // Veli güncel notu okur ama ekleyemez ve düzenleyemez
  await login(parentPage, 'parent@example.com', 'Parent123!');
  await menuLink(parentPage, 'Notlar').click();
  const parentRow = entryRow(parentPage, updatedText);
  await expect(parentRow).toContainText('Demo Uzman');
  await expect(parentRow.getByText('Düzenlendi', { exact: true })).toBeVisible();
  await expect(parentPage.getByRole('button', { name: 'Düzenle' })).toHaveCount(0);
  await expect(parentPage.getByRole('button', { name: 'Notu ekle' })).toHaveCount(0);
});

test('çocuk notlara erişemez (FR-M5-03)', async ({ page }) => {
  await login(page, 'child@example.com', 'Child123!');
  await expect(menuLink(page, 'Notlar')).toHaveCount(0);
  await page.goto('/entries');
  await expect(page.getByRole('heading', { name: /Hoş geldin/ })).toBeVisible();
  await expect(page).toHaveURL('/');
});
