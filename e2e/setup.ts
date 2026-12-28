import { join } from 'node:path';
import { ADMIN, needMailpit, signIn } from '../scripts/dev-client.mjs';

/** Logs the admin in once for all tests. Logging in for each would reach the limit on attempts. */
export default async function setup() {
  needMailpit(join(__dirname, '../.env'));
  const cookies = new Map<string, string>();
  await signIn(ADMIN, cookies);
  process.env['ADMIN_COOKIES'] = JSON.stringify([...cookies]);
}
