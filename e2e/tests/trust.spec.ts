import { Browser, Page, expect, test } from '@playwright/test';
import { appoint, session } from '../../scripts/dev-client.mjs';
import { PASSWORD, expectGoodPage, newEmail, register, unshareTrees } from './helpers';

test.afterEach(({ page }) => unshareTrees(page));

/** The API as the account signed in on this page. */
async function api(page: Page, method: string, path: string, data?: object) {
  const token = (await page.context().cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')?.value ?? '';
  const response = await page.request.fetch(`/api${path}`, { method, data, headers: { 'X-XSRF-TOKEN': token } });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.text()) ? response.json() : null;
}

/** From setup.ts. */
const adminCookies = (): [string, string][] => JSON.parse(process.env['ADMIN_COOKIES']!);

const year = (value: number) => ({ year: value, precision: 'YEAR' });

/** Ram, who has died, and his living wife Gita. */
async function plant(page: Page) {
  const tree = (await api(page, 'POST', '/trees', { districtId: 3, familyName: 'Verma' })).id as number;
  const ram = (await api(page, 'POST', `/trees/${tree}/people`, { details: { nameEn: 'Ram', birth: year(1920), death: year(1990) } })).id as number;
  await api(page, 'POST', `/trees/${tree}/people`, {
    details: { nameEn: 'Gita', birth: year(1930), lifeStatus: 'LIVING' },
    relation: { kind: 'PARTNER', toPersonId: ram },
  });
  return { tree, ram };
}

async function newPerson(browser: Browser, page: Page) {
  const context = await browser.newContext({ viewport: page.viewportSize() });
  return context.newPage();
}

test('a tree is submitted, sent back, approved and then shared with everyone', async ({ page, browser, request }) => {
  test.setTimeout(90_000);
  await register(page, request);
  const { tree, ram } = await plant(page);

  const moderator = await newPerson(browser, page);
  const email = newEmail();
  await register(moderator, request, email);
  await appoint(session(new Map(adminCookies())), email, [3]);
  await moderator.goto(`/trees/${tree}`);
  await expect(moderator.getByRole('heading', { name: 'We could not find that tree' })).toBeVisible();

  // The owner has to confirm the declaration
  await page.goto(`/trees/${tree}`);
  await page.getByRole('link', { name: 'Sharing and review' }).click();
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByText('Please tick the box to confirm this first.')).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Anyone No account/ })).toBeDisabled();
  await expectGoodPage(page);
  await page.getByRole('checkbox', { name: /true to the best of my knowledge/ }).check();
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByText('Your tree has been sent for review.')).toBeVisible();

  // The moderator asks for a change, which needs a reason
  await moderator.goto('/moderation');
  await expectGoodPage(moderator);
  await moderator.locator(`a[href="/trees/${tree}/review"]`).click();
  await expect(moderator.getByRole('link', { name: /@example.test/ })).toBeVisible();
  await expectGoodPage(moderator);
  await moderator.getByRole('button', { name: 'Ask for changes' }).click();
  await expect(moderator.getByText('Please fill this in.')).toBeVisible();
  await moderator.getByLabel('What needs to change?').fill('Which village was Ram from?');
  await moderator.getByRole('button', { name: 'Ask for changes' }).click();
  await expect(moderator.getByRole('heading', { name: 'Trees to review' })).toBeVisible();

  await page.reload();
  await expect(page.locator('.reason')).toContainText('Which village was Ram from?');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByText('Your tree has been sent for review.')).toBeVisible();

  await moderator.goto(`/trees/${tree}/review`);
  await moderator.getByRole('button', { name: 'Approve the tree' }).click();
  await expect(moderator.getByRole('heading', { name: 'Trees to review' })).toBeVisible();

  await page.reload();
  await page.getByRole('radio', { name: /^Anyone No account/ }).check();
  await page.getByRole('button', { name: 'Save who can see it' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();

  // Someone without an account sees Ram, but his wife only as "Living"
  const visitor = await newPerson(browser, page);
  await visitor.goto(`/trees/${tree}`);
  await expect(visitor.getByRole('button', { name: /^Ram, 1920/ })).toBeVisible();
  await visitor.getByText('Reviewed by a district moderator').click();
  await expect(visitor.getByText('No documents were checked')).toBeVisible();
  await visitor.goto(`/trees/${tree}?person=${ram}`);
  const panel = visitor.locator('aside');
  await expect(panel.getByRole('heading', { name: 'Ram' })).toBeVisible();
  await expect(panel.getByRole('link', { name: 'Living' })).toBeVisible();
  await expect(visitor.getByText('Gita')).toHaveCount(0);
  for (const name of ['Edit details', 'Delete', 'Add child', 'Add a photo', 'Change']) {
    await expect(visitor.getByRole('link', { name }).or(visitor.getByRole('button', { name }))).toHaveCount(0);
  }
  await expectGoodPage(visitor);
  await panel.getByRole('link', { name: 'Living' }).click();
  await expect(panel.getByText('This person is living')).toBeVisible();
  await visitor.goto(`/trees/${tree}/people/${ram}/edit`);
  await expect(visitor.getByRole('heading', { name: 'Log in' })).toBeVisible();

  // Changing a key fact sends Ram back for review
  const { version } = await api(page, 'GET', `/people/${ram}`);
  await api(page, 'PUT', `/people/${ram}`, { version, details: { nameEn: 'Ram', birth: year(1921), death: year(1990) } });
  await visitor.goto(`/trees/${tree}?view=list`);
  await expect(visitor.getByText('People awaiting review: 1')).toBeVisible();
  await expect(visitor.getByText('Changed since the review')).toBeVisible();
  await moderator.goto(`/trees/${tree}/review`);
  await expect(moderator.locator('del')).toContainText('1920');
  await expect(moderator.locator('ins')).toContainText('1921');
  await expectGoodPage(moderator);
  await moderator.getByRole('button', { name: 'Approve this change: Ram' }).click();
  await expect(moderator.getByText('Change approved: Ram')).toBeVisible();
  await expect(moderator.locator('del')).toHaveCount(0);

  // A moderator can look but not edit
  await moderator.goto(`/trees/${tree}/people/${ram}/edit`);
  await expect(moderator.getByRole('heading', { name: 'You cannot open this page for this tree' })).toBeVisible();
});

test('an admin answers a removal request and appoints a moderator', async ({ page, browser, request }) => {
  const visitor = await newPerson(browser, page);
  await visitor.goto('/');
  await visitor.getByRole('link', { name: 'Ask us to remove your details' }).click();
  await visitor.getByRole('button', { name: 'Send request' }).click();
  await expect(visitor.getByText('Please fill this in.')).toHaveCount(2);
  await expectGoodPage(visitor);
  const contact = newEmail();
  await visitor.getByLabel('Your email').fill(contact);
  await visitor.getByLabel('What should we remove?').fill('Please remove my mother.');
  await visitor.getByRole('button', { name: 'Send request' }).click();
  await expect(visitor.getByText('Thank you. We have your request')).toBeVisible();

  const helper = newEmail();
  await register(await newPerson(browser, page), request, helper);

  await page.context().addCookies(adminCookies().map(([name, value]) => ({ name, value, url: 'http://localhost:4200' })));
  await page.goto('/');
  await page.getByRole('link', { name: 'Admin' }).click();
  const row = page.getByRole('listitem').filter({ hasText: contact });
  await expect(row).toContainText('Please remove my mother.');
  await row.getByRole('button', { name: 'Mark as done' }).click();
  await expect(row).toHaveCount(0);

  await page.getByLabel('Search by name or email').fill(helper);
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByRole('listitem').filter({ hasText: helper }).getByRole('button', { name: 'Change: Asha Devi' }).click();
  await page.getByRole('radio', { name: 'Moderator' }).check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Please choose at least one district.')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Madhubani' }).check();
  await expectGoodPage(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('listitem').filter({ hasText: helper })).toContainText('Madhubani');
});

test('an owner downloads their data and deletes the account', async ({ page, request }) => {
  await register(page, request);
  await plant(page);
  await page.getByRole('link', { name: 'Account' }).click();
  await expect(page.getByRole('heading', { name: 'Your account', exact: true })).toBeVisible();
  await expectGoodPage(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download my data' }).click();
  expect((await download).suggestedFilename()).toBe('bihar-family-tree.zip');

  await page.getByRole('button', { name: 'Delete my account…' }).click();
  await page.getByLabel('Enter your password to confirm').fill('not my password');
  await page.getByRole('button', { name: 'Delete everything for good' }).click();
  await expect(page.getByText('That password is not right.')).toBeVisible();
  await page.getByLabel('Enter your password to confirm').fill(PASSWORD);
  await page.getByRole('button', { name: 'Delete everything for good' }).click();
  await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();
  await page.goto('/trees');
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
});

test('the new pages work in Hindi', async ({ page, request }) => {
  await register(page, request);
  const { tree } = await plant(page);
  await page.getByRole('button', { name: 'हिन्दी' }).click();
  for (const path of [`/trees/${tree}/share`, '/account', '/removal-request']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/[\u0900-\u097F]/);
    await expectGoodPage(page);
  }
});
