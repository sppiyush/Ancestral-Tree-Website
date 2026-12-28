import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { appoint, session } from '../../scripts/dev-client.mjs';
import { expectGoodPage, newEmail, register, unshareTrees } from './helpers';

test.afterEach(({ page }) => unshareTrees(page));

async function api(page: Page, method: string, path: string, data?: object) {
  const token = (await page.context().cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')?.value ?? '';
  const response = await page.request.fetch(`/api${path}`, { method, data, headers: { 'X-XSRF-TOKEN': token } });
  expect(response.ok(), await response.text()).toBe(true);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

/** An owner, and a moderator for the given districts, each in their own browser. */
async function people(page: Page, other: Page, request: APIRequestContext, districtIds: number[]) {
  await register(page, request);
  const email = newEmail();
  await register(other, request, email);
  await appoint(session(new Map(JSON.parse(process.env['ADMIN_COOKIES']!))), email, districtIds);
}

test('a visitor finds shared families by district, sub-district and village', async ({ page, browser, request }) => {
  test.setTimeout(60_000);
  const open = async () => (await browser.newContext({ viewport: page.viewportSize() })).newPage();
  const moderator = await open();
  await people(page, moderator, request, [9, 10]);
  // Every run uses its own places, because the local database keeps earlier ones
  const run = randomUUID().slice(0, 8);
  const plant = async (familyName: string, districtId: number, block: string, village: string, visibility = 'PUBLIC') => {
    const tree = (await api(page, 'POST', '/trees', { districtId, block, village, familyName: `${familyName}${run}` })).id;
    await api(page, 'POST', `/trees/${tree}/people`, { details: { nameEn: 'Ram', birth: { year: 1920, precision: 'YEAR' }, lifeStatus: 'DECEASED' } });
    await api(page, 'POST', `/trees/${tree}/submit`, { declaration: true });
    const { revision } = await api(moderator, 'GET', `/moderation/trees/${tree}`);
    await api(moderator, 'POST', `/moderation/trees/${tree}/verify`, { revision });
    await api(page, 'PUT', `/trees/${tree}/visibility`, { visibility });
  };
  await plant('Asha', 9, `North ${run}`, `Rampur ${run}`);
  await plant('Bela', 9, `North ${run}`, `Sitapur ${run}`);
  await plant('Chand', 9, `South ${run}`, `Rampur ${run}`);
  await plant('Hidden', 9, `North ${run}`, `Rampur ${run}`, 'MEMBERS');

  const visitor = await open();
  await visitor.goto('/');
  await visitor.getByRole('contentinfo').getByText('All rights reserved').waitFor();
  await visitor.getByRole('banner').getByRole('link', { name: 'Find families' }).click();
  const district = visitor.getByLabel('District', { exact: true });
  const block = visitor.getByLabel('Sub-district (block)');
  const village = visitor.getByLabel('Village or town');
  const family = (name: string) => visitor.getByRole('link', { name: `${name}${run} family` });
  await expect(block).toBeDisabled();
  await expect(village).toBeDisabled();

  await district.selectOption('9');
  await block.selectOption(`North ${run}`);
  await expect(visitor.getByRole('status')).toHaveText('Families: 2');
  await expect(family('Asha')).toBeVisible();
  await expect(family('Bela')).toBeVisible();
  await expect(village.locator('option')).toHaveCount(3);
  await village.selectOption(`Rampur ${run}`);
  await expect(visitor.getByRole('status')).toHaveText('Families: 1');
  await expect(visitor.getByRole('listitem')).toContainText(`Rampur ${run}, North ${run}`);
  await expectGoodPage(visitor);

  // The address holds the search, so it survives a reload and going back from a tree
  await visitor.reload();
  await expect(village).toHaveValue(`Rampur ${run}`);
  await family('Asha').click();
  await expect(visitor.getByRole('heading', { name: `Asha${run} family` })).toBeVisible();
  await visitor.goBack();
  await expect(visitor.getByRole('status')).toHaveText('Families: 1');

  // A different block clears the village. A different district clears both.
  await block.selectOption(`South ${run}`);
  await expect(village).toHaveValue('');
  await expect(family('Chand')).toBeVisible();
  await district.selectOption('10');
  await expect(block).toHaveValue('');
  await expect(family('Chand')).toHaveCount(0);
  await visitor.getByRole('button', { name: 'Clear filters' }).click();
  await expect(district).toHaveValue('');
  await expect(district).toBeFocused();
  await expect(block).toBeDisabled();
});
