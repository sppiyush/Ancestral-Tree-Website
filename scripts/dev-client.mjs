// Talks to the local API as an invented account, creating the account the first time.
// Used by the sample family and the browser tests. Works only against localhost.
import { readFileSync } from 'node:fs';

const API = 'http://localhost:8080/api';
const MAIL = 'http://localhost:8025/api/v1';
const PASSWORD = 'sample family tree';

export const OWNER = { name: 'Sample Owner', email: 'sample@example.test', password: PASSWORD };
export const MODERATOR = { name: 'Sample Moderator', email: 'moderator@example.test', password: PASSWORD };
/** Must match ADMIN_EMAIL in .env, or this account is an ordinary member. */
export const ADMIN = { name: 'Sample Admin', email: 'admin@example.test', password: PASSWORD };

/** A function that calls the API with these cookies, and keeps them up to date. */
export function session(cookies) {
  return async function call(method, path, body, { allow = [] } = {}) {
    const upload = body instanceof FormData;
    const response = await fetch(API + path, {
      method,
      headers: {
        ...(upload ? {} : { 'Content-Type': 'application/json' }),
        Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; '),
        'X-XSRF-TOKEN': cookies.get('XSRF-TOKEN') ?? '',
      },
      body: upload ? body : body && JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie);
      cookies.set(name, value);
    }
    const text = await response.text();
    if (!response.ok && !allow.includes(response.status)) throw new Error(`${method} ${path}: ${response.status} ${text}`);
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
}

/** Tests and samples read their codes from Mailpit, so they cannot work while emails go out through Gmail. */
export function needMailpit(envFile) {
  const setting = process.env.GMAIL ?? /^GMAIL=\s*(\w*)/m.exec(readFileSync(envFile, 'utf8'))?.[1];
  if (setting === 'on') throw new Error('Real emails are on. Set GMAIL=off in .env and restart the site first.');
}

/** Logs in and returns a function that calls the API as that account. */
export async function signIn(account, cookies = new Map()) {
  const call = session(cookies);
  await call('GET', '/auth/csrf');
  const login = await call('POST', '/auth/login', account, { allow: [401] });
  if (login.status === 200) return call;
  await call('POST', '/auth/register', account);
  for (let attempt = 0; attempt < 20; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    const found = await (await fetch(`${MAIL}/search?query=to:${account.email}`)).json();
    const code = found.messages[0]?.Subject.match(/^\d{6}/)?.[0];
    if (code) {
      await call('POST', '/auth/verify-email', { ...account, code });
      return call;
    }
  }
  throw new Error('The confirmation email did not arrive');
}

/** Makes someone a moderator. The admin account must exist and match ADMIN_EMAIL. */
export async function appoint(admin, email, districtIds) {
  const { users } = (await admin('GET', `/admin/users?query=${encodeURIComponent(email)}`)).body;
  await admin('PUT', `/admin/users/${users[0].id}`, { role: 'MODERATOR', districtIds });
}
