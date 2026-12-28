import { Page, expect, test } from '@playwright/test';
import { appoint, session } from '../../scripts/dev-client.mjs';
import { expectGoodPage, newEmail, register } from './helpers';

/** English that belongs in Hindi text: file types, the Enter key, map credits and the other language. */
const ALLOWED = /\b(English|JPEG|PNG|PDF|ZIP|MB|A4|Enter|geoBoundaries|ODbL)\b|\S+@\S+|https?:\S+/g;

/** Anything a person can see or hear that is still in English, or is a missing translation. */
const englishLeft = (page: Page) =>
  page.evaluate((allowed) => {
    const found: string[] = [document.title];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (!walker.currentNode.parentElement!.closest('script, style, textarea')) found.push(walker.currentNode.textContent!);
    }
    for (const element of document.querySelectorAll('[aria-label], [placeholder], [alt], [title]')) {
      for (const name of ['aria-label', 'placeholder', 'alt', 'title']) found.push(element.getAttribute(name) ?? '');
    }
    return found.map((text) => text.replace(new RegExp(allowed, 'g'), '').trim()).filter((text) => /[A-Za-z]{2}/.test(text));
  }, ALLOWED.source);

for (const language of ['en', 'hi'] as const) {
  test(`every page is accessible and complete in ${language}`, async ({ page, browser, request }) => {
    test.setTimeout(150_000);
    const problems: string[] = [];
    const check = async (at: Page, path: string) => {
      await at.goto(path);
      await expect(at.getByRole('heading', { level: 1 }).first(), path).toBeAttached();
      await expect(at.getByText(/^(Loading…|लोड हो रहा है…)$/), path).toHaveCount(0);
      await expectGoodPage(at).catch((error: Error) => problems.push(`${path}: ${error.message.slice(0, 700)}`));
      if (language === 'hi') {
        const left = await englishLeft(at);
        if (left.length) problems.push(`${path}: still in English: ${[...new Set(left)].join(' | ')}`);
      }
      // Zooming a small laptop to 400% leaves 320 pixels
      const size = at.viewportSize()!;
      await at.setViewportSize({ width: 320, height: 640 });
      const overflow = await at.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (overflow > 0) problems.push(`${path}: ${overflow}px too wide at 320px`);
      await at.setViewportSize(size);
    };
    const open = async () => {
      const context = await browser.newContext({ viewport: page.viewportSize() });
      await context.addInitScript((value) => localStorage.setItem('language', value), language);
      return context.newPage();
    };

    const visitor = await open();
    for (const path of ['/', '/register', '/login', '/reset-password', '/removal-request', '/no-such-page']) {
      await check(visitor, path);
    }

    await visitor.route('**/api/shared-trees?*', (route) =>
      route.fulfill({
        json: {
          trees: [{ id: 1, familyName: 'कमलपुरी', districtId: 5, block: 'बेनीपट्टी', village: 'सोनबरसा', people: 3 }],
          total: 31, districts: [{ id: 5, trees: 31 }], blocks: [{ name: 'बेनीपट्टी', trees: 31 }], villages: [{ name: 'सोनबरसा', trees: 31 }],
        },
      }),
    );
    for (const path of ['/families', '/families?district=5&block=बेनीपट्टी&village=सोनबरसा']) {
      await check(visitor, path);
    }

    const email = newEmail();
    await register(page, request, email);
    await page.addInitScript((value) => localStorage.setItem('language', value), language);
    const token = (await page.context().cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')!.value;
    const send = async (method: string, path: string, data: object) => {
      const response = await page.request.fetch(`/api${path}`, { method, data, headers: { 'X-XSRF-TOKEN': token } });
      expect(response.ok(), await response.text()).toBe(true);
      const text = await response.text();
      return text ? (JSON.parse(text).id as number) : 0;
    };
    const year = (value: number) => ({ year: value, precision: 'YEAR' });
    // The account's own name was typed in English, so it is left out of the check
    await page.route('**/api/auth/me', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      if (body.user) body.user.name = 'आशा';
      await route.fulfill({ response, json: body });
    });
    const tree = await send('POST', '/trees', { districtId: 5, familyName: 'कमलपुरी', village: 'सोनबरसा' });
    await check(page, `/trees/${tree}`); // nobody added yet
    const ram = await send('POST', `/trees/${tree}/people`, {
      details: { nameHi: 'राम', gender: 'MALE', birth: year(1920), death: year(1990), biography: 'गाँव के शिक्षक।', gotra: 'कश्यप' },
    });
    await send('POST', `/trees/${tree}/people`, { details: { nameHi: 'सीता', birth: { year: 1925, precision: 'APPROXIMATE' } }, relation: { kind: 'PARTNER', toPersonId: ram, partnership: { start: year(1940), endReason: 'DEATH' } } });
    await send('POST', `/trees/${tree}/people`, { details: { birth: year(1950), lifeStatus: 'LIVING' }, relation: { kind: 'CHILD', toPersonId: ram, parentType: 'ADOPTED' } });
    for (const path of [
      '/trees', '/trees/new', `/trees/${tree}`, `/trees/${tree}?view=list`, `/trees/${tree}?person=${ram}`, `/trees/${tree}/edit`,
      `/trees/${tree}/share`, `/trees/${tree}/people/new`, `/trees/${tree}/people/new?relation=child&to=${ram}`, `/trees/${tree}/people/${ram}`,
      `/trees/${tree}/people/${ram}/edit`, `/trees/${tree}/people/${ram}/connect`, `/trees/${tree}/people/${ram}/delete`,
      `/trees/${tree}/people/${ram}/photos/new`, '/account',
    ]) {
      await check(page, path);
    }

    await send('POST', `/trees/${tree}/submit`, { declaration: true });
    const cookies: [string, string][] = JSON.parse(process.env['ADMIN_COOKIES']!);
    const helper = newEmail();
    const moderator = await open();
    await moderator.context().addInitScript(() => undefined);
    const other = await browser.newContext();
    await register(await other.newPage(), request, helper);
    await appoint(session(new Map(cookies)), helper, [5]);
    await moderator.context().addCookies(await other.cookies());
    await moderator.route('**/api/moderation/**', async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      await route.fulfill({ response, body: body.replaceAll('Asha Devi', 'आशा') });
    });
    await moderator.route('**/api/moderation/queue', (route) =>
      route.fulfill({ json: [{ id: tree, districtId: 5, familyName: 'कमलपुरी', village: 'सोनबरसा', status: 'SUBMITTED', people: 3, waiting: 0 }] }),
    );
    for (const path of ['/moderation', `/trees/${tree}/review`]) {
      await check(moderator, path);
    }

    const admin = await open();
    await admin.context().addCookies(cookies.map(([name, value]) => ({ name, value, url: 'http://localhost:4200' })));
    await admin.route('**/api/admin/users?*', (route) =>
      route.fulfill({ json: { total: 1, users: [{ id: 1, name: 'आशा', email, confirmed: false, role: 'MODERATOR', districtIds: [5] }] } }),
    );
    await admin.route('**/api/admin/removal-requests', (route) =>
      route.fulfill({ json: [{ id: 1, contactEmail: email, details: 'कृपया हटाएँ', createdAt: '2026-12-01T00:00:00Z', treeId: tree, familyName: 'कमलपुरी', ownerName: 'आशा', ownerEmail: email }] }),
    );
    await check(admin, '/admin');
    expect(problems).toEqual([]);
  });
}
