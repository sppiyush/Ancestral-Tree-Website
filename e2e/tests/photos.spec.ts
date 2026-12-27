import { Page, expect, test } from '@playwright/test';
import { portrait } from '../../scripts/portraits.mjs';
import { expectGoodPage, register } from './helpers';

const picture = (year: number) => ({
  name: `${year}.png`,
  mimeType: 'image/png',
  buffer: portrait({ seed: 1926, female: false, age: year - 1926, year }),
});

/** A tree with one person, opened in the drawing. */
async function startTree(page: Page) {
  const token = (await page.context().cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')!.value;
  const post = async (path: string, data: object) => {
    const response = await page.request.post(`/api${path}`, { data, headers: { 'X-XSRF-TOKEN': token } });
    expect(response.ok(), await response.text()).toBe(true);
    return (await response.json()).id as number;
  };
  const tree = await post('/trees', { districtId: 1, familyName: 'Kamalpuri' });
  const year = (value: number) => ({ year: value, precision: 'YEAR' });
  const person = await post(`/trees/${tree}/people`, { details: { nameEn: 'Ram', birth: year(1926), death: year(1999) } });
  await page.goto(`/trees/${tree}?person=${person}`);
  return { tree, person };
}

async function addPhoto(page: Page, year: number | null, caption: string) {
  await page.getByRole('link', { name: 'Add a photo' }).click();
  await page.getByLabel('Choose a photo').setInputFiles(picture(year ?? 1950));
  await expect(page.getByAltText('The photo you chose')).toBeVisible();
  if (year) {
    await page.getByLabel('Year', { exact: true }).fill(String(year));
  }
  await page.getByLabel('Caption').fill(caption);
  await page.getByRole('button', { name: 'Add photo' }).click();
  await expect(page.getByRole('button', { name: `Ram, ${caption}` })).toBeVisible();
}

/** The pictures really arrived, rather than showing as broken. */
const loaded = (page: Page, selector: string) =>
  expect.poll(() => page.locator(selector).evaluateAll((images) => images.every((image) => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);

test.beforeEach(async ({ page, request }) => register(page, request));

test('a life in photos runs from birth to death, and the card shows the main photo', async ({ page }) => {
  await startTree(page);
  await expect(page.getByText('No photos yet.')).toBeVisible();
  await expect(page.locator('.card image')).toHaveCount(0);
  await addPhoto(page, 1970, 'At the station');
  await expect(page.locator('.card image')).toHaveCount(1);
  await addPhoto(page, 1934, 'At school');
  await addPhoto(page, null, 'In an old trunk');

  const life = page.locator('app-life-photos');
  await expect(life.locator('ol > li')).toHaveText([/Born 1926/, /1934.*At school/, /1970.*At the station/, /Died 1999/]);
  await expect(life.locator('ul > li')).toHaveText([/In an old trunk/]);
  await loaded(page, 'app-person-page img');
  await expectGoodPage(page);

  await page.getByRole('button', { name: 'Ram, At school, 1934' }).click();
  const viewer = page.getByRole('dialog', { name: 'Photos of Ram' });
  await expect(viewer.getByText('1 of 3')).toBeVisible();
  await loaded(page, 'dialog img');
  await expectGoodPage(page);
  await viewer.getByRole('button', { name: 'Next' }).click();
  await expect(viewer.getByText('At the station')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(viewer.getByText('3 of 3')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
});

test('change a photo, make it the main one, and delete it', async ({ page }) => {
  await startTree(page);
  await addPhoto(page, 1970, 'First');
  await addPhoto(page, 1980, 'Second');
  const shown = () => page.locator('.card image').getAttribute('href');
  const before = await shown();

  await page.getByRole('button', { name: 'Ram, Second, 1980' }).click();
  await page.getByRole('link', { name: 'Edit photo' }).click();
  await expect(page.getByRole('heading', { name: 'Edit photo of Ram' })).toBeVisible();
  await page.getByLabel('Caption').fill('At home');
  await page.getByRole('radio', { name: 'Adult' }).check();
  await page.getByLabel('Show this photo on their card in the tree').check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Ram, At home, 1980' })).toBeVisible();
  expect(await shown()).not.toBe(before);

  await page.getByRole('button', { name: 'Ram, At home, 1980' }).click();
  await page.getByRole('link', { name: 'Edit photo' }).click();
  await page.getByRole('button', { name: 'Delete this photo' }).click();
  await page.getByRole('button', { name: 'Delete permanently' }).click();
  await expect(page.getByRole('button', { name: 'Ram, First, 1970' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ram, At home, 1980' })).toHaveCount(0);
});

test('mistakes are explained', async ({ page }) => {
  await startTree(page);
  await page.getByRole('link', { name: 'Add a photo' }).click();
  await page.getByRole('button', { name: 'Add photo' }).click();
  await expect(page.getByText('Please choose a photo first.')).toBeVisible();
  await expect(page.getByLabel('Choose a photo')).toBeFocused();
  await expectGoodPage(page);

  await page.getByLabel('Choose a photo').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await expect(page.getByText('Please choose a JPEG or PNG photo.')).toBeVisible();
  await page.getByLabel('Choose a photo').setInputFiles({ name: 'big.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await expect(page.getByText('Photos can be up to 5 MB.', { exact: false })).toBeVisible();

  await page.getByLabel('Choose a photo').setInputFiles({ name: 'fake.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a picture') });
  await page.getByRole('button', { name: 'Add photo' }).click();
  await expect(page.getByRole('alert').getByText('Please choose a JPEG or PNG photo.')).toBeVisible();

  await page.getByLabel(/Choose a/).setInputFiles(picture(1970));
  await page.getByLabel('Year', { exact: true }).fill('1910');
  await page.getByRole('button', { name: 'Add photo' }).click();
  await expect(page.getByText('A photo cannot be from before the person was born.', { exact: false })).toBeVisible();
});
