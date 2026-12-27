// Creates a sample account with an invented family for local development.
// Needs the site running (bash scripts/start.sh). Run: node scripts/seed.mjs
// Every name here is made up. The account exists only in your local database.
const API = 'http://localhost:8080/api';
const MAIL = 'http://localhost:8025/api/v1';
const ACCOUNT = { name: 'Sample Owner', email: 'sample@example.test', password: 'sample family tree' };

const cookies = new Map();
async function call(method, path, body, { allow = [] } = {}) {
  const response = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; '),
      'X-XSRF-TOKEN': cookies.get('XSRF-TOKEN') ?? '',
    },
    body: body && JSON.stringify(body),
  });
  for (const cookie of response.headers.getSetCookie()) {
    const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie);
    cookies.set(name, value);
  }
  const text = await response.text();
  if (!response.ok && !allow.includes(response.status)) throw new Error(`${method} ${path}: ${response.status} ${text}`);
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

async function signIn() {
  await call('GET', '/auth/csrf');
  const login = await call('POST', '/auth/login', ACCOUNT, { allow: [401] });
  if (login.status === 200) return;
  await call('POST', '/auth/register', ACCOUNT);
  for (let attempt = 0; attempt < 20; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    const found = await (await fetch(`${MAIL}/search?query=to:${ACCOUNT.email}`)).json();
    const code = found.messages[0]?.Subject.match(/^\d{6}/)?.[0];
    if (code) {
      await call('POST', '/auth/verify-email', { ...ACCOUNT, code });
      return;
    }
  }
  throw new Error('The confirmation email did not arrive');
}

const year = (value) => ({ year: value, precision: 'YEAR' });
const about = (value) => ({ year: value, precision: 'APPROXIMATE' });
const exact = (y, month, day) => ({ year: y, month, day, precision: 'EXACT' });
const M = 'MALE';
const F = 'FEMALE';

await signIn();
if ((await call('GET', '/trees')).body.length) {
  console.log('The sample account already has a tree. Nothing was changed.');
  process.exit();
}
const districts = (await call('GET', '/districts')).body;
const tree = (await call('POST', '/trees', {
  districtId: districts.find((district) => district.slug === 'madhubani').id,
  village: 'Sonbarsa Tola',
  familyName: 'Kamalpuri',
  ownerRelationship: 'Granddaughter of Harinandan',
})).body.id;

async function add(nameEn, nameHi, gender, birth, death, relation, more = {}) {
  const lifeStatus = more.lifeStatus ?? (death ? 'DECEASED' : 'UNKNOWN');
  const details = { nameEn, nameHi, gender, birth, death, lifeStatus, ...more };
  return (await call('POST', `/trees/${tree}/people`, { details, relation })).body.id;
}
const partner = (toPersonId, partnership) => ({ kind: 'PARTNER', toPersonId, partnership });
const child = (toPersonId, otherPersonId, parentType = 'BIOLOGICAL') => ({ kind: 'CHILD', toPersonId, otherPersonId, parentType });
const LIVING = { lifeStatus: 'LIVING' };

// First generation: little is remembered
const ramdhani = await add('Ramdhani', 'रामधनी', M, about(1880), null, null, { lifeStatus: 'DECEASED', occupation: 'Farmer' });
const sugiya = await add('Sugiya', 'सुगिया', F, null, null, partner(ramdhani), { lifeStatus: 'DECEASED' });

// Second: a man who married again after his first wife died, and a childless couple
const baleshwar = await add('Baleshwar', 'बालेश्वर', M, about(1902), year(1971), child(ramdhani, sugiya), { occupation: 'Farmer' });
const phulmati = await add('Phulmati', 'फूलमती', F, about(1906), year(1929), partner(baleshwar, { start: about(1922), endReason: 'DEATH', end: year(1929) }));
const janaki = await add('Janaki', 'जानकी', F, about(1912), year(1988), partner(baleshwar, { start: year(1931) }));
const jagdish = await add('Jagdish', 'जगदीश', M, about(1908), year(1980), child(ramdhani, sugiya), { occupation: 'Schoolteacher' });
await add('Rampyari', 'रामप्यारी', F, null, year(1985), partner(jagdish, { start: year(1928) }));

// Third: children of both marriages
const harinandan = await add('Harinandan', 'हरिनंदन', M, year(1926), exact(1999, 3, 14), child(baleshwar, phulmati), {
  birthPlace: 'Sonbarsa Tola', occupation: 'Railway clerk',
  biography: 'Left the village at nineteen to work on the railways, and came back every year for Chhath.',
});
const shanti = await add('Shanti', 'शांति', F, year(1931), year(2014), partner(harinandan, { start: year(1949) }));
const deolal = await add('Deolal', 'देवलाल', M, year(1934), year(2001), child(baleshwar, janaki));
const urmila = await add('Urmila', 'उर्मिला', F, year(1940), null, partner(deolal, { start: year(1958) }), LIVING);
await add('Savitri', 'सावित्री', F, year(1937), null, child(baleshwar, janaki));

// Fourth: an adopted daughter
const mohan = await add('Mohan', 'मोहन', M, exact(1953, 8, 2), year(2021), child(harinandan, shanti), { occupation: 'Doctor' });
const kiran = await add('Kiran', 'किरण', F, year(1958), null, partner(mohan, { start: exact(1979, 2, 11) }), LIVING);
await add('Meera', 'मीरा', F, year(1961), null, child(harinandan, shanti, 'ADOPTED'), LIVING);
const suresh = await add('Suresh', 'सुरेश', M, year(1962), null, child(deolal, urmila), LIVING);
const anita = await add('Anita', 'अनीता', F, year(1966), null, partner(suresh), LIVING);

// Fifth: second cousins who married
const nandini = await add('Nandini', 'नंदिनी', F, year(1983), null, child(mohan, kiran), LIVING);
await add('Vikas', 'विकास', M, year(1987), null, child(mohan, kiran), LIVING);
const rakesh = await add('Rakesh', 'राकेश', M, year(1985), null, child(suresh, anita), LIVING);
await call('POST', `/trees/${tree}/partnerships`, { partner1Id: nandini, partner2Id: rakesh, details: { start: year(2010) } });

console.log(`Done: http://localhost:4200/trees/${tree}  (the login is at the top of scripts/seed.mjs)`);
