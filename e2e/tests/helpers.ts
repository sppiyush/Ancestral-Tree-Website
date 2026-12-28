import AxeBuilder from '@axe-core/playwright';
import { APIRequestContext, Page, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

export const PASSWORD = 'a long enough password';
export const newEmail = () => `${randomUUID()}@example.test`;

export async function newestCode(request: APIRequestContext, email: string, count = 1): Promise<string> {
  let subject = '';
  await expect(async () => {
    const found = await (await request.get(`http://localhost:8025/api/v1/search?query=to:${email}`)).json();
    expect(found.messages.length).toBe(count);
    subject = found.messages[0].Subject;
  }).toPass({ timeout: 10_000 });
  return subject.slice(0, 6);
}

export async function register(page: Page, request: APIRequestContext, email = newEmail()) {
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Asha Devi');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('6-digit code').fill(await newestCode(request, email));
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Asha Devi' })).toBeVisible();
}

export async function expectGoodPage(page: Page) {
  // The words are drawn a moment after the page. Buttons that stay empty still fail here.
  await expect(page.locator('h1').first()).not.toBeEmpty();
  await expect(page.locator('button:empty:not([aria-label])')).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow, 'page is wider than the screen').toBeLessThanOrEqual(0);
  // Text that is still fading in has too little contrast for a moment
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((animation) => animation.finished)));
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

/** Takes this account's trees off the public "Find families" page, so test families do not fill the local site. */
export async function unshareTrees(page: Page) {
  const mine = await page.request.get('/api/trees');
  if (!mine.ok()) return; // logged out, or the account was deleted
  const token = (await page.context().cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')?.value ?? '';
  for (const tree of (await mine.json()) as { id: number; visibility: string }[]) {
    if (tree.visibility === 'PRIVATE') continue;
    const response = await page.request.put(`/api/trees/${tree.id}/visibility`, { data: { visibility: 'PRIVATE' }, headers: { 'X-XSRF-TOKEN': token } });
    expect(response.ok()).toBe(true);
  }
}
