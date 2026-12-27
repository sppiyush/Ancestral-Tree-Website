import AxeBuilder from '@axe-core/playwright';
import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const PASSWORD = 'a long enough password';
const newEmail = () => `${randomUUID()}@example.test`;

async function newestCode(request: APIRequestContext, email: string, count = 1): Promise<string> {
  let subject = '';
  await expect(async () => {
    const found = await (await request.get(`http://localhost:8025/api/v1/search?query=to:${email}`)).json();
    expect(found.messages.length).toBe(count);
    subject = found.messages[0].Subject;
  }).toPass({ timeout: 10_000 });
  return subject.slice(0, 6);
}

async function register(page: Page, request: APIRequestContext, email: string) {
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Asha Devi');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('6-digit code').fill(await newestCode(request, email));
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Asha Devi' })).toBeVisible();
}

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
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
    });
  }
}
