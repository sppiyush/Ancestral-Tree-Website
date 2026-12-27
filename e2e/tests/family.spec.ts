import { Page, expect, test } from '@playwright/test';
import { expectGoodPage, register } from './helpers';

async function createTree(page: Page) {
  await page.getByRole('link', { name: 'Start a family tree' }).click();
  await page.getByLabel('Search districts').fill('madhu');
  await page.getByRole('radio', { name: 'Madhubani' }).check({ force: true });
  await page.getByLabel('Family name').fill('Kamalpuri');
  await page.getByLabel('Village or town').fill('Sonbarsa');
  await page.getByRole('button', { name: 'Create tree' }).click();
  await expect(page.getByRole('heading', { name: 'Start with yourself' })).toBeVisible();
}

async function fillPerson(page: Page, name: string, year?: string) {
  await page.getByLabel('Name', { exact: true }).fill(name);
  if (year) {
    await page.getByRole('group', { name: 'Date of birth' }).getByLabel('Year', { exact: true }).fill(year);
  }
}

const submit = (page: Page) => page.getByRole('button', { name: 'Add to tree' }).click();
const heading = (page: Page, name: string) => expect(page.getByRole('heading', { name, exact: true })).toBeVisible();

async function addRelative(page: Page, button: string, name: string, year?: string) {
  await page.getByRole('link', { name: button }).click();
  await fillPerson(page, name, year);
  await submit(page);
}

test.beforeEach(async ({ page, request }) => {
  await register(page, request);
  await createTree(page);
});

test('build a family, with a warning, an impossible fact and a cousin marriage', async ({ page }) => {
  await page.getByRole('link', { name: 'Add the first person' }).click();
  await fillPerson(page, 'Ram', '1950');
  await submit(page);
  await heading(page, 'Ram');

  await addRelative(page, 'Add partner', 'Sita', '1955');
  await expect(page.getByRole('link', { name: 'Sita' })).toBeVisible();

  // The only partner is suggested as the other parent
  await addRelative(page, 'Add child', 'Mohan', '1980');
  await page.getByRole('link', { name: 'Mohan' }).click();
  await heading(page, 'Mohan');
  await expect(page.getByRole('link', { name: 'Ram' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sita' })).toBeVisible();

  // Impossible: explained, not saved
  await page.getByRole('link', { name: 'Add child' }).click();
  await fillPerson(page, 'Early', '1970');
  await submit(page);
  await expect(page.getByText('The child was born before the parent. (Mohan, Early)')).toBeVisible();

  // Unlikely: saved after confirming
  await page.getByRole('group', { name: 'Date of birth' }).getByLabel('Year', { exact: true }).fill('1990');
  await submit(page);
  await expect(page.getByText('A parent was under 13 when the child was born.')).toBeVisible();
  await page.getByRole('button', { name: 'It is correct, save it' }).click();
  await heading(page, 'Mohan');
  await expect(page.getByRole('link', { name: 'Early' })).toBeVisible();

  // A brother or sister shares both parents
  await addRelative(page, 'Add sibling', 'Asha', '1983');
  await page.getByRole('link', { name: 'Asha' }).click();
  await heading(page, 'Asha');
  await addRelative(page, 'Add child', 'Nandini', '2005');
  await page.getByRole('link', { name: 'Nandini' }).click();
  await heading(page, 'Nandini');

  // Two people already in the tree
  await page.getByRole('link', { name: 'Connect to someone already in the tree' }).click();
  await page.getByLabel('Who in the tree?').selectOption({ label: 'Early (b. 1990)' });
  await page.getByRole('button', { name: 'Connect' }).click();
  await heading(page, 'Nandini');
  await expect(page.getByRole('link', { name: 'Early' })).toBeVisible();

  await page.getByRole('link', { name: 'List', exact: true }).click();
  await expect(page.getByText('People: 6')).toBeVisible();
  await page.getByLabel('Search by name').fill('nan');
  await expect(page.getByText('People: 1')).toBeVisible();
});

test('unknown details never block, and a parent can be added in stages', async ({ page }) => {
  await page.getByRole('link', { name: 'Add the first person' }).click();
  await submit(page);
  await heading(page, 'Name not known');

  await addRelative(page, 'Add parent', 'Janaki');
  await addRelative(page, 'Add parent', 'Baleshwar');
  await page.getByRole('link', { name: 'Janaki' }).click();
  await heading(page, 'Janaki');
  await expect(page.getByRole('link', { name: 'Baleshwar' })).toBeVisible();

  await page.getByRole('button', { name: 'Change: Baleshwar' }).click();
  await page.getByRole('group', { name: 'Date of marriage' }).getByLabel('Year', { exact: true }).fill('1931');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('married 1931')).toBeVisible();
});

test('edit, then delete with a warning about who is affected', async ({ page }) => {
  await page.getByRole('link', { name: 'Add the first person' }).click();
  await fillPerson(page, 'Ram', '1950');
  await submit(page);
  await addRelative(page, 'Add parent', 'Baldev', '1920');
  await addRelative(page, 'Add child', 'Mohan', '1980');

  await page.getByRole('link', { name: 'Edit details' }).click();
  const birth = page.getByRole('group', { name: 'Date of birth' });
  await birth.getByLabel('How exact?').selectOption('Exact date');
  await birth.getByLabel('Day').fill('30');
  await birth.getByLabel('Month').selectOption('February');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('That date does not exist.')).toBeVisible();
  await birth.getByLabel('Day').fill('3');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('3 February 1950')).toBeVisible();

  await page.getByRole('link', { name: 'Delete' }).click();
  await expect(page.getByText('Baldev (parent)')).toBeVisible();
  await expect(page.getByText('Mohan (child)')).toBeVisible();
  await expect(page.getByText('This person joins two parts of the family.')).toBeVisible();
  await page.getByRole('button', { name: 'Remove details, keep place' }).click();
  await heading(page, 'Name not known');
  await expect(page.getByRole('link', { name: 'Mohan' })).toBeVisible();

  await page.getByRole('link', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete permanently' }).click();
  await expect(page.locator('.card')).toHaveCount(2);
});

test('another account cannot open the tree', async ({ page, browser, request }) => {
  const url = page.url();
  const other = await (await browser.newContext()).newPage();
  await register(other, request);
  await other.goto(url);
  await expect(other.getByRole('heading', { name: 'We could not find that tree' })).toBeVisible();
});

test('pages are accessible and fit the screen in both languages', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const tree = new URL(page.url()).pathname;
  await page.getByRole('link', { name: 'Add the first person' }).click();
  await fillPerson(page, 'Ram', '1950');
  await submit(page);
  await addRelative(page, 'Add child', 'Mohan', '1980');
  await heading(page, 'Ram');
  const ram = `${tree}/people/${new URL(page.url()).searchParams.get('person')}`;
  for (const language of ['en', 'hi']) {
    await page.evaluate((value) => localStorage.setItem('language', value), language);
    for (const path of ['/trees', '/trees/new', tree, `${tree}?person=${ram.split('/').pop()}`, `${tree}?view=list`, `${tree}/edit`, ram, `${ram}/edit`, `${ram}/connect`, `${ram}/delete`,
      ...['parent', 'partner', 'child', 'sibling'].map((kind) => `${tree}/people/new?relation=${kind}&to=${ram.split('/').pop()}`)]) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await expect(page.locator('main h1, main h2').first()).toBeAttached();
      if (path.endsWith('/new') || path === `${tree}/edit`) {
        await expect(page.locator('app-district-picker path')).toHaveCount(38);
      }
      await test.step(`${language} ${path}`, () => expectGoodPage(page));
    }
  }
});
