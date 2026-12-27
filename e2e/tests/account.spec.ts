import { expect, test } from '@playwright/test';
import { PASSWORD, expectGoodPage, newEmail, newestCode, register } from './helpers';

test('register, confirm, stay logged in, log out, log in', async ({ page, request, context }) => {
  const email = newEmail();
  await register(page, request, email);

  const session = (await context.cookies()).find((cookie) => cookie.name === 'SESSION')!;
  expect(session).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax' });

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Welcome, Asha Devi' })).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();
  await page.goto('/trees');
  await expect(page).toHaveURL(/\/login\?next=/);

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/trees$/);
});

test('reset a forgotten password', async ({ page, request }) => {
  const email = newEmail();
  await register(page, request, email);
  await page.getByRole('button', { name: 'Log out' }).click();

  await page.goto('/login');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.getByLabel('6-digit code').fill(await newestCode(request, email, 2));
  await page.getByLabel('New password').fill('a different password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Your password has been changed')).toBeVisible();

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('a different password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Asha Devi' })).toBeVisible();
});

for (const language of ['en', 'hi']) {
  for (const path of ['/', '/register', '/verify-email', '/login', '/reset-password']) {
    test(`${path} in ${language} is accessible and fits the screen`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('language', value), language);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      if (path === '/') {
        await expect(page.locator('.districts li')).toHaveCount(38);
      }
      await expectGoodPage(page);
    });
  }
}
