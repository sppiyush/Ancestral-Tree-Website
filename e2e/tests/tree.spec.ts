import { Page, expect, test } from '@playwright/test';
import { register } from './helpers';

const UNKNOWN = { year: null, precision: 'UNKNOWN' };
const year = (value: number) => ({ year: value, precision: 'YEAR' });

/** Adds a family through the API, so that each test is about the drawing only. */
async function family(page: Page) {
  const token = async () => (await page.context().cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')!.value;
  const post = async (path: string, data: object) => {
    const response = await page.request.post(`/api${path}`, { data, headers: { 'X-XSRF-TOKEN': await token() } });
    expect(response.ok(), await response.text()).toBe(true);
    return (await response.json()).id as number;
  };
  const tree = await post('/trees', { districtId: 1, familyName: 'Kamalpuri' });
  const add = (nameEn: string, birth: number, relation?: object) =>
    post(`/trees/${tree}/people`, {
      details: { nameEn, gender: 'UNKNOWN', birth: year(birth), death: UNKNOWN, lifeStatus: 'UNKNOWN' },
      relation,
    });
  const ram = await add('Ram', 1920);
  const sita = await add('Sita', 1925, { kind: 'PARTNER', toPersonId: ram });
  const child = (parent: number, other?: number, parentType = 'BIOLOGICAL') => ({ kind: 'CHILD', toPersonId: parent, otherPersonId: other, parentType });
  const mohan = await add('Mohan', 1950, child(ram, sita));
  await add('Meera', 1955, child(ram, sita, 'ADOPTED'));
  await add('Kiran', 1980, child(mohan));
  await page.goto(`/trees/${tree}`);
  await expect(page.locator('.card')).toHaveCount(5);
  return { tree, post, add };
}

const card = (page: Page, name: string) => page.locator('.card').filter({ hasText: name });
const panel = (page: Page, name: string) => page.getByRole('complementary', { name });

test.beforeEach(async ({ page, request }) => register(page, request));

test('open a person, add a child from the tree, and close', async ({ page }) => {
  await family(page);
  await expect(page.getByText('adopted')).toBeVisible();
  await card(page, 'Mohan').click();
  await expect(panel(page, 'Mohan')).toBeFocused();
  await panel(page, 'Mohan').getByRole('link', { name: 'Add child' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Asha');
  await page.getByRole('button', { name: 'Add to tree' }).click();
  await expect(card(page, 'Asha')).toBeVisible();
  await expect(panel(page, 'Mohan')).toBeVisible();

  await panel(page, 'Mohan').getByRole('link', { name: 'Ram' }).click();
  await expect(panel(page, 'Ram')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('complementary')).toHaveCount(0);
  await expect(card(page, 'Ram')).toBeFocused();
});

test('hide and show a branch, and find someone inside it', async ({ page }) => {
  await family(page);
  await card(page, 'Ram').click();
  await panel(page, 'Ram').getByRole('button', { name: 'Hide descendants' }).click();
  await expect(page.locator('.card')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Show 3 hidden relatives of Ram' }).click();
  await expect(page.locator('.card')).toHaveCount(5);

  await card(page, 'Ram').click();
  await panel(page, 'Ram').getByRole('button', { name: 'Hide descendants' }).click();
  await page.getByRole('searchbox', { name: 'Find a person' }).fill('kir');
  await page.keyboard.press('Enter');
  await expect(panel(page, 'Kiran')).toBeVisible();
  await expect(card(page, 'Kiran')).toBeInViewport();
});

test('move around with the keyboard only', async ({ page }) => {
  await family(page);
  await card(page, 'Ram').focus();
  await page.keyboard.press('ArrowRight');
  await expect(card(page, 'Sita')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowLeft');
  await expect(card(page, 'Mohan')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panel(page, 'Mohan')).toBeFocused();
});

test('zoom, drag and fit', async ({ page }) => {
  await family(page);
  const position = async () => (await card(page, 'Ram').boundingBox())!;
  const start = await position();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(async () => (await position()).width).toBeGreaterThan(start.width * 1.3);

  await page.waitForTimeout(400); // the zoom has finished moving
  const before = await position();
  const drawing = (await page.locator('app-tree-canvas').boundingBox())!;
  const from = { x: drawing.x + 12, y: drawing.y + 12 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 40, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await position()).x - before.x)).toBe(60);

  await page.getByRole('button', { name: 'Show the whole tree' }).click();
  await expect.poll(async () => Math.round((await position()).width)).toBe(Math.round(start.width));
});

test('stays smooth with 500 people', async ({ page }) => {
  const { tree } = await family(page);
  // A large family, given to the page in place of the small one
  const people: object[] = [];
  const partnerships: object[] = [];
  const parentLinks: object[] = [];
  const person = (birth: number) => {
    const id = people.length + 1;
    const details = { nameEn: `Person ${id}`, nameHi: null, gender: 'UNKNOWN', birth: year(birth), death: UNKNOWN, lifeStatus: 'UNKNOWN' };
    people.push({ id, version: 0, details });
    return id;
  };
  const queue: { id: number; birth: number }[] = [{ id: person(1700), birth: 1700 }];
  for (const { id, birth } of queue) {
    if (people.length >= 499) break;
    const partner = person(birth + 3);
    const partnershipId = partnerships.length + 1;
    partnerships.push({ id: partnershipId, version: 0, partner1Id: id, partner2Id: partner, details: { start: UNKNOWN, end: UNKNOWN, endReason: null } });
    for (let i = 0; i < 3 && people.length < 500; i++) {
      const child = person(birth + 25 + i);
      [id, partner].forEach((parentId) => parentLinks.push({ id: parentLinks.length + 1, parentId, childId: child, type: 'BIOLOGICAL', partnershipId }));
      queue.push({ id: child, birth: birth + 25 + i });
    }
  }
  await page.route(`**/api/trees/${tree}/graph`, (route) => route.fulfill({ json: { people, partnerships, parentLinks } }));
  await page.reload();
  await expect(page.locator('.card').first()).toBeVisible();
  expect(await page.locator('.card').count(), 'only nearby cards are drawn').toBeLessThan(120);

  const measure = () =>
    page.evaluate(async () => {
      const svg = document.querySelector('app-tree-canvas svg')!;
      const area = svg.getBoundingClientRect();
      const times: number[] = [];
      let last = performance.now();
      for (let i = 0; i < 60; i++) {
        svg.dispatchEvent(new WheelEvent('wheel', { deltaY: i % 20 < 10 ? 40 : -40, clientX: area.x + 100 + i * 2, clientY: area.y + 100, bubbles: true, cancelable: true }));
        await new Promise(requestAnimationFrame);
        times.push(performance.now() - last);
        last = performance.now();
      }
      return times.sort((a, b) => a - b)[30];
    });
  const near = await measure();
  await page.getByRole('button', { name: 'Show the whole tree' }).click();
  await expect(page.locator('.card')).toHaveCount(people.length);
  const whole = await measure();
  console.log(`typical frame with ${people.length} people: ${near.toFixed(1)} ms close up, ${whole.toFixed(1)} ms showing everyone`);
  expect(near).toBeLessThan(34);
  expect(whole).toBeLessThan(50);
});
