import { Page, expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { portrait } from '../../scripts/portraits.mjs';
import { expectGoodPage, register } from './helpers';

async function save(page: Page, button: string) {
  await page.getByRole('button', { name: 'Save or print' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: button }).click();
  const file = await download;
  await expect(page.getByRole('dialog')).toBeHidden();
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

test('save the tree as a picture and as a PDF', async ({ page, request }) => {
  await register(page, request);
  const token = (await page.context().cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')!.value;
  const headers = { 'X-XSRF-TOKEN': token };
  const post = async (path: string, options: object) => {
    const response = await page.request.post(`/api${path}`, { headers, ...options });
    expect(response.ok(), await response.text()).toBe(true);
    return (await response.json()).id as number;
  };
  const tree = await post('/trees', { data: { districtId: 1, familyName: 'Kamalpuri' } });
  const ram = await post(`/trees/${tree}/people`, { data: { details: { nameEn: 'Ram', nameHi: 'राम', birth: { year: 1926, precision: 'YEAR' } } } });
  await post(`/people/${ram}/photos`, {
    multipart: {
      file: { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(portrait({ seed: 1926, female: false, age: 40, year: 1966 })) },
      details: { name: 'details', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ profile: true })) },
    },
  });
  await page.goto(`/trees/${tree}`);
  await page.getByRole('button', { name: 'Save or print' }).click();
  await expect(page.getByText('details of living relatives')).toBeVisible();
  await expectGoodPage(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

  const png = await save(page, 'Save as picture');
  expect(png.name).toBe('Kamalpuri-tree.png');
  expect(png.bytes.subarray(1, 4).toString()).toBe('PNG');
  expect(png.bytes.readUInt32BE(16), 'pixels across').toBeGreaterThan(1000);

  const pdf = await save(page, 'Save as PDF');
  expect(pdf.name).toBe('Kamalpuri-tree.pdf');
  expect(pdf.bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.bytes.includes('/Count 1 ')).toBe(true);

  // A missing photo is a failure, not a tree with a face left out
  await page.route('**/api/photos/*/file*', (route) => route.abort());
  await page.reload();
  await page.getByRole('button', { name: 'Save or print' }).click();
  await page.getByRole('button', { name: 'Save as PDF' }).click();
  await expect(page.getByText('We could not make the file.')).toBeVisible();
});
