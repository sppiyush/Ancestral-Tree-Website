import { ADMIN, signIn } from '../scripts/dev-client.mjs';

/** Logs the admin in once for all tests. Logging in for each would reach the limit on attempts. */
export default async function setup() {
  const cookies = new Map<string, string>();
  await signIn(ADMIN, cookies);
  process.env['ADMIN_COOKIES'] = JSON.stringify([...cookies]);
}
