// Creates sample accounts and an invented family for local development.
// Needs the site running (bash scripts/start.sh). Run: node scripts/seed.mjs
// Every name here is made up. The accounts exist only in your local database.
// Logins: sample@example.test (owner), moderator@example.test and admin@example.test.
// The password for all three is: sample family tree
import { ADMIN, MODERATOR, OWNER, appoint, needMailpit, signIn } from './dev-client.mjs';
import { portrait } from './portraits.mjs';

const year = (value) => ({ year: value, precision: 'YEAR' });
const about = (value) => ({ year: value, precision: 'APPROXIMATE' });
const exact = (y, month, day) => ({ year: y, month, day, precision: 'EXACT' });
const M = 'MALE';
const F = 'FEMALE';

needMailpit(new URL('../.env', import.meta.url));
const call = await signIn(OWNER);
const existing = (await call('GET', '/trees')).body.find(({ familyName }) => familyName === 'Kamalpuri');
const tree = existing?.id ?? (await plantTree());
await addPortraits(tree);

// A moderator for the family's district, with the tree waiting in their queue
const { districtId, status } = (await call('GET', `/trees/${tree}`)).body;
const districts = (await call('GET', '/districts')).body;
const district = (slug) => districts.find((candidate) => candidate.slug === slug).id;
const moderate = await signIn(MODERATOR);
await appoint(await signIn(ADMIN), MODERATOR.email, [...new Set([districtId, district('madhubani'), district('darbhanga'), district('patna')])]);
if (status === 'DRAFT') await call('POST', `/trees/${tree}/submit`, { declaration: true });
await shareFamilies();

console.log(`Done: http://localhost:4200/trees/${tree}  (the logins are at the top of scripts/seed.mjs)`);

/** Small families that everyone can see, to try the filters on the "Find families" page. */
async function shareFamilies() {
  const mine = (await call('GET', '/trees')).body;
  for (const [familyName, slug, block, village, first, wife, born] of [
    ['Phulwari', 'madhubani', 'Benipatti', 'Navtol', 'Lakhan', 'Tara', 1895],
    ['Diyari', 'madhubani', 'Benipatti', 'Amratol', 'Girdhari', 'Kaushalya', 1910],
    ['Sarovar', 'madhubani', 'Rahika', 'Kamalpatti', 'Bisheshwar', 'Rajmati', 1888],
    ['Machhrangi', 'darbhanga', 'Bahadurpur', 'Pokhartol', 'Sitaram', 'Champa', 1902],
    ['Gangatiri', 'patna', 'Danapur', 'Ghat Tola', 'Raghunath', 'Savitri', 1899],
  ]) {
    if (mine.some((tree) => tree.familyName === familyName)) continue;
    const id = (await call('POST', '/trees', { districtId: district(slug), block, village, familyName })).body.id;
    const add = async (nameEn, gender, birth, relation) =>
      (await call('POST', `/trees/${id}/people`, { details: { nameEn, gender, birth: about(birth), death: about(birth + 68), lifeStatus: 'DECEASED' }, relation })).body.id;
    const father = await add(first, M, born);
    const mother = await add(wife, F, born + 4, { kind: 'PARTNER', toPersonId: father });
    await add('Mahadev', M, born + 24, { kind: 'CHILD', toPersonId: father, otherPersonId: mother, parentType: 'BIOLOGICAL' });
    await call('POST', `/trees/${id}/submit`, { declaration: true });
    const { revision } = (await moderate('GET', `/moderation/trees/${id}`)).body;
    await moderate('POST', `/moderation/trees/${id}/verify`, { revision });
    await call('PUT', `/trees/${id}/visibility`, { visibility: 'PUBLIC' });
  }
}

async function plantTree() {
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

  return tree;
}

/** Gives most people a generated portrait. A few have none, as in a real family. */
async function addPortraits(treeId) {
  const { people } = (await call('GET', `/trees/${treeId}/graph`)).body;
  const pictures = {
    Baleshwar: [[1948, 'Outside the old house', true]],
    Janaki: [[1960, null, true]],
    Jagdish: [[1955, 'The year he became headmaster', true]],
    Harinandan: [
      [1934, 'At the village school'],
      [1946, 'His first month on the railways'],
      [1968, null, true],
      [1995, 'Retired, and home for Chhath'],
      [null, 'Found in an old trunk', false, 'YOUTH', 1950],
    ],
    Shanti: [[1950, 'Soon after the wedding'], [1998, null, true]],
    Deolal: [[1975, null, true]],
    Urmila: [[1990, null, true]],
    Mohan: [[1961, 'First day at school'], [1982, null, true], [2016, 'His last year at the clinic']],
    Kiran: [[2005, null, true]],
    Meera: [[1996, null, true]],
    Suresh: [[2001, null, true]],
    Anita: [[2004, null, true]],
    Nandini: [[1990, 'Holi'], [2012, null, true]],
    Vikas: [[2014, null, true]],
    Rakesh: [[2011, null, true]],
  };
  for (const person of people) {
    if ((await call('GET', `/people/${person.id}/photos`)).body.length) continue;
    for (const [taken, caption, profile = false, lifeStage = null, guess = taken] of pictures[person.details.nameEn] ?? []) {
      const age = guess - person.details.birth.year;
      const female = person.details.gender === F;
      const picture = portrait({ seed: person.details.birth.year, female, age, year: guess, married: female && age > 17 && guess < 2000 });
      const form = new FormData();
      form.append('file', new Blob([picture], { type: 'image/png' }), 'portrait.png');
      const details = { caption, profile, lifeStage, taken: taken ? year(taken) : { precision: 'UNKNOWN' } };
      form.append('details', new Blob([JSON.stringify(details)], { type: 'application/json' }));
      await call('POST', `/people/${person.id}/photos`, form);
    }
  }
}
