// Run with: node --test tests/map-expansion.test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { test } = require('node:test');
const vm = require('node:vm');

function fixture() {
  const state = {};
  const cfg = { skillCost: 100, minCost: 10000, maxCost: 25000, success: 30, surprise: 10, cityCaps: {} };
  const halls = {
    'HK Casino': { capacity: 490 }, 'Besondere Arena': { capacity: 8000 },
    'Sportarena': { capacity: 1270 }, 'Stadion': { capacity: 20200 }, 'Riesenstadion': { capacity: 70750 },
    'Spezial': { capacity: 90000, mapCityId: 'koeln' },
  };

  const K = {
    views: {}, ui: {}, conf: { defaults: () => cfg, get: key => key === 'halls' ? halls : cfg },
    store: { state, update: fn => fn(state) }, rand: () => 99, weekText: () => 'Testwoche',
  };
  const ctx = vm.createContext({ window: { KHW: K }, document: { addEventListener() {} } });
  for (const file of ['rules/show', 'rules/map', 'map-data', 'map-expansion-data', 'map', 'map-venues']) {
    vm.runInContext(fs.readFileSync(new URL('../app/js/' + file + '.js', pathToFileURL(__filename)), 'utf8'), ctx);
  }
  return { K, state, cfg, model: { skillPoints: 100, finance: { balance: 25000 } } };
}

test('countries have independent groups, pins and SVGs in expansion order', () => {
  const { K } = fixture();
  const catalog = K.mapCatalog;
  assert.equal(Array.from(catalog.countries, c => c.name).join(' → '),
    'Deutschland → Frankreich → England → Kanada → Mexiko → Japan → Australien → USA');
  const ids = new Set();
  assert.deepEqual(Array.from(catalog.countries, c => catalog.countryGroups(c.id).length), [3,3,3,3,4,3,3,5]);
  assert.equal(Array.from(catalog.countries).flatMap(c => Array.from(catalog.countryGroups(c.id))).reduce((n,g) => n + g.cities.length, 0), 108);
  for (const c of catalog.countries.slice(1)) {
    const groups = catalog.countryGroups(c.id);
    for (const g of groups) {
      assert.equal(g.cities.length, 4);
      assert.equal(g.contacts.length, 3);
      assert.match(K.mapExpansion.paths[g.id], /^M/);
      assert.equal(g.startOpen, undefined);
      assert.equal(g.logo, undefined);
      for (const [id] of [...g.cities, ...g.contacts]) {
        assert.ok(!ids.has(id));
        ids.add(id);
        const [x,y] = K.mapExpansion.points[id];
        assert.ok(x > 0 && x < 510 && y > 0 && y < 574);
      }
    }
  }
  assert.equal(ids.size, 168);
});

test('each country requires all previous areas (even when loaded from a partially populated stand)', () => {
  const { K, state, model } = fixture();
  const rules = K.mapRules;
  const { countries, countryGroups } = K.mapCatalog;
  assert.equal(rules.countryOpen(state, 'de'), true);
  assert.equal(rules.countryOpen(state, 'unknown'), false);
  assert.ok(countries.slice(1).every(c => !rules.countryOpen(state, c.id)));
  const france = countryGroups('land-2');
  const id = france[0].contacts[0][0];
  const response = rules.attempt(france[0], id, 'Test', model, rules.quote(france[0], id));
  assert.match(response.error,/Land ist noch gesperrt/);
  assert.equal(rules.attempts(state).length, 0);

  const gwf = countryGroups('de').find(g => g.id === 'gwf');
  for (const [index,[contact]] of gwf.contacts.entries()) {
    const quote = rules.quote(gwf, contact);
    const rec = rules.attempt(gwf, contact, 'Test', model, quote);
    assert.equal(rec.outcome, index === 2 ? 'success' : 'failure');
    assert.equal(rec.cost, quote.cost);
  }
  assert.equal(rules.countryOpen(state, 'land-2'), true);
  assert.equal(rules.countryOpen(state, 'land-3'), false);
  // A stray future-country record cannot unlock further countries.
  const japan = countryGroups('land-6');
  japan.forEach(g => { state.map[g.id] = { attempts:[{outcome:'success', mapLayout:2}] }; });
  assert.equal(rules.countryOpen(state, 'land-6'), false);
  assert.equal(rules.countryOpen(state, 'land-7'), false);
  for (const [i,c] of countries.entries()) {
    if (!i) continue;
    assert.equal(rules.countryOpen(state, c.id), true);
    for (const g of countryGroups(c.id)) {
      if (c.id !== 'land-6' && countries[i+1]) assert.equal(rules.countryOpen(state, countries[i+1].id), false);
      state.map[g.id] = { attempts:[{outcome:'success', mapLayout:3}] };
    }
  }
  assert.ok(countries.every(c => rules.countryOpen(state, c.id)));
});

test('old English unlocks and previously earned country access remain valid', () => {
  const { K, state } = fixture();
  const success = { attempts:[{outcome:'success'}] };
  state.map = {
    gwf: success,
    'land-2-gebiet-1': success, 'land-2-gebiet-2': success, 'land-2-gebiet-3': success,
    'land-3-gebiet-1': success, 'land-3-gebiet-2': success,
    'land-4-gebiet-1': success, 'land-4-gebiet-2': success, 'land-4-gebiet-3': success,
    'land-5-gebiet-1': success, 'land-5-gebiet-2': success, 'land-5-gebiet-3': success,
  };
  assert.ok(K.mapRules.unlocked(state, K.mapCatalog.countryGroups('land-3')[2]));
  assert.ok(K.mapRules.countryOpen(state, 'land-6'));
  assert.ok(!K.mapRules.countryOpen(state, 'land-7'));
  assert.ok(!K.mapRules.unlocked(state, K.mapCatalog.countryGroups('land-5')[3]));
});

test('Card only offers unlocked Map cities and filters halls by city cutoff, with city-bound exceptions', () => {
  const { K, state, cfg } = fixture(), v = K.mapVenues, def = K.rules.show.DEFAULT_VENUE;
  const avail = () => v.available(state);
  assert.deepEqual(Array.from(avail(), c => c.id), ['de']);
  assert.equal(avail()[0].cities.length, 8);
  assert.equal(v.selection(def, avail()).city.id, 'koeln');
  assert.equal(v.change(state, def, 'stadt', 'berlin'), null);
  assert.equal(v.change(state, def, 'land', 'land-2'), null);

  cfg.cityCaps.koeln = 1270;
  let city = v.selection(def, avail()).city;
  assert.deepEqual(Array.from(v.halls(city), h => h.name), ['HK Casino','Sportarena','Spezial']);
  assert.equal(v.change(state, def, 'halle', 'Stadion'), null);
  assert.equal(v.change(state, def, 'halle', 'Spezial').halle, 'Spezial');
  cfg.cityCaps.koeln = 0;
  assert.deepEqual(Array.from(v.halls(city), h => h.name), ['HK Casino','Spezial']);

  state.map = { gwf:{ attempts:[{outcome:'success', mapLayout:2}] } };
  assert.equal(avail()[0].cities.length, 12);
  assert.ok(K.mapRules.countryOpen(state,'land-2'));
  assert.equal(avail().length,1); // Country open, no bookable city yet.
  state.map['land-2-gebiet-3'] = { attempts:[{outcome:'success', mapLayout:2}] };
  assert.equal(avail()[1].cities.length,4);
  const french = v.change(state, def, 'land','land-2');
  assert.equal(french.land,'Frankreich');
  assert.equal(french.stadt,'Paris');
  assert.equal(v.change(state, {...french, halle:'Riesenstadion'}, 'stadt', 'land-2-gebiet-3-stadt-3').halle, 'Sportarena');
  assert.equal(v.change(state, french, 'land','de').stadt, 'Köln');
  assert.equal(v.selection({land:'Deutschland',stadt:'Altstadt',halle:'Riesenstadion'},avail()).city,undefined);
});

test('retired contact history remains recorded without counting toward the last current attempt', () => {
  const { K, state, model } = fixture(), g = K.mapCatalog.countryGroups('land-5')[2];
  const success = { attempts:[{outcome:'success', mapLayout:2}] };
  state.map = { gwf:success };
  for (const id of ['land-2','land-3','land-4']) {
    for (const region of K.mapCatalog.countryGroups(id)) state.map[region.id]=success;
  }
  state.map[g.id] = { attempts:[{ contact:g.id+'-kontakt-1', outcome:'failure', cost:10000, skill:100 }] };
  for (const [i,[id]] of g.contacts.entries()) {
    const r = K.mapRules.attempt(g,id,'Test',model,K.mapRules.quote(g,id));
    assert.equal(r.outcome,i === 2 ? 'success' : 'failure');
  }
  assert.equal(K.mapRules.forGroup(state,g.id).length,4);
});

test('city hall type caps follow the rulebook and labels are separate from booking IDs', () => {
  const { K, state, cfg } = fixture(), v = K.mapVenues;
  const [de] = v.available(state);
  const city = de.cities.find(c => c.id === 'koeln'), bremen = de.cities.find(c => c.id === 'bremen');
  const choices = city => Array.from(v.halls(city), h => h.name);
  cfg.cityCaps.koeln = 1900;
  assert.equal(v.cityCut(city).legacyCap, 1900);
  assert.deepEqual(choices(city), ['HK Casino','Sportarena','Spezial']);
  cfg.cityMaxHall = { koeln: 'Stadion', bremen: 'Sportarena' };
  const key = v.hallKey('Stadion');
  cfg.cityHallDetails = { koeln: { [key]: { name: 'Bank-Stadion', description: 'Direkt am Ring.' } } };
  assert.deepEqual(choices(city), ['HK Casino','Sportarena','Besondere Arena','Stadion','Spezial']);
  assert.deepEqual(choices(bremen), ['Sportarena']);
  assert.equal(v.halls(city).find(h => h.name === 'Stadion').label, 'Bank-Stadion (Stadion)');
  assert.equal(v.halls(city).find(h => h.name === 'Stadion').description, 'Direkt am Ring.');
  assert.equal(v.change(state, K.rules.show.DEFAULT_VENUE, 'halle', 'Stadion').halle, 'Stadion');
  assert.equal(v.change(state, K.rules.show.DEFAULT_VENUE, 'stadt', 'bremen').halle, 'Sportarena');
  K.conf.get('halls').Stadion.capacity = 30000;
  assert.equal(v.cityCut(city).cap, 30000);
  cfg.cityMaxHall.koeln = '';
  assert.equal(v.cityCut(city).cap, 70750);
  assert.equal(v.cityCut(city).legacyCap, null);
  for (const country of K.mapPlacesCatalog()) {
    for (const candidate of country.cities) assert.equal(choices(candidate).includes('HK Casino'), candidate.id === 'koeln');
  }
});

test('new English Midlands unlocks independently; a previously earned Canada remains open', () => {
  const { K, state } = fixture(), g = K.mapCatalog.countryGroups('land-3');
  const ok = version => ({ attempts: [{ outcome: 'success', mapLayout: version }] });
  state.map = { gwf: ok(2), 'land-2-gebiet-1': ok(2), 'land-2-gebiet-2': ok(2), 'land-2-gebiet-3': ok(2),
    'land-3-gebiet-1': ok(2), 'land-3-gebiet-3': ok(2) };
  assert.equal(K.mapRules.unlocked(state, g[1]), false);
  assert.equal(K.mapRules.countryOpen(state, 'land-4'), true);
  state.map['land-3-gebiet-3'] = { attempts: [] };
  state.map['land-3-gebiet-2'] = ok(3);
  assert.equal(K.mapRules.unlocked(state, g[2]), false);
  assert.equal(K.mapRules.countryOpen(state, 'land-4'), false);
});

test('Japan merges the south and moved French contact attempts stay one-time', () => {
  const { K, state } = fixture(), [south, central, north] = K.mapCatalog.countryGroups('land-6');
  assert.match(south.area, /Süden/);
  assert.ok(south.cities.some(([id, name]) => id === 'land-6-gebiet-4-stadt-1' && name === 'Fukuoka'));
  assert.equal(central.id, 'land-6-gebiet-2');
  assert.equal(north.id, 'land-6-gebiet-3');
  const [se, west, ne] = K.mapCatalog.countryGroups('land-2');
  assert.ok(ne.cities.some(([, name]) => name === 'Paris'));
  assert.ok(se.cities.some(([, name]) => name === 'Lyon'));
  const rennes = west.contacts.find(([, place]) => place === 'Rennes')[0];
  const previous = { contact: rennes, outcome: 'failure', mapLayout: 2 };
  state.map = { 'land-2-gebiet-3': { attempts: [previous] }, 'land-6-gebiet-4': { attempts: [{ outcome: 'success' }] } };
  assert.ok(K.mapRules.unlocked(state, south));
  assert.equal(K.mapRules.contactHistory(state, west)[0], previous);
  assert.equal(K.mapRules.attempts(state).length, 2);
});

test('France still offers a guaranteed contact if every new contact was tried under old borders', () => {
  const { K, state, model } = fixture(), [, west] = K.mapCatalog.countryGroups('land-2');
  const moved = west.contacts.find(([, city]) => city === 'Rennes')[0];
  const tried = contact => ({ contact, outcome: 'failure', mapLayout: 2 });
  state.map = {
    gwf: { attempts: [{ outcome: 'success' }] },
    [west.id]: { attempts: west.contacts.filter(([id]) => id !== moved).map(([id]) => tried(id)) },
    'land-2-gebiet-3': { attempts: [tried(moved)] },
  };
  assert.equal(K.mapRules.contactHistory(state, west).length, 2);
  assert.equal(K.mapRules.attempt(west, moved, 'Test', model, K.mapRules.quote(west, moved)).outcome, 'success');
  assert.equal(K.mapRules.attempts(state).filter(a => a.contact === moved).length, 2);
});

test('a surprise keeps the area locked until the players confirm the task for that contact', () => {
  const { K, state, model } = fixture(), rules = K.mapRules;
  const g = K.mapCatalog.countryGroups('de').find(g => g.id === 'gwf');
  const [id, other] = g.contacts.map(([key]) => key);
  K.rand = () => 30;
  K.idbDrawSlot = slot => { assert.equal(slot, 'map.surprise'); return { text: 'Original idea' }; };
  assert.equal(rules.finishQuest(g, id), false);
  const rec = rules.attempt(g, id, 'Andy Test', model, rules.quote(g, id));
  assert.equal(rec.outcome, 'surprise');
  assert.equal(rec.mail.mapIdea, 'Original idea');
  assert.equal(rules.unlocked(state, g), false);
  assert.equal(rules.countryOpen(state, 'land-2'), false);
  assert.equal(rules.questAvailable(state, g, id), true);
  assert.equal(rules.finishQuest(g, other), false);

  const mailBefore = JSON.stringify(rules.notices(state));
  const attemptsBefore = JSON.stringify(rules.attempts(state));
  model.skillPoints = model.finance.balance = 0;
  K.rand = () => { throw Error('A confirmed task must not roll again'); };
  assert.equal(rules.finishQuest(g, id), true);
  assert.equal(rules.finishQuest(g, id), false);
  assert.equal(rules.questAvailable(state, g, id), false);
  assert.equal(rules.unlocked(state, g), true);
  assert.equal(rules.countryOpen(state, 'land-2'), true);
  assert.equal(rules.unlocked(JSON.parse(JSON.stringify(state)), g), true);
  assert.equal(JSON.stringify(rules.notices(state)), mailBefore);
  assert.equal(JSON.stringify(rules.attempts(state)), attemptsBefore);
});

test('players can keep trying after a surprise and the last contact is still guaranteed', () => {
  const { K, state, model } = fixture(), rules = K.mapRules;
  const g = K.mapCatalog.countryGroups('de').find(g => g.id === 'gwf');
  const [id, other, last] = g.contacts.map(([key]) => key);
  K.idbDrawSlot = () => ({ text: 'Original idea' });
  K.rand = () => 30;
  assert.equal(rules.attempt(g, id, 'Andy Test', model, rules.quote(g, id)).outcome, 'surprise');
  K.rand = () => 99;
  assert.equal(rules.attempt(g, other, 'Other', model, rules.quote(g, other)).outcome, 'failure');
  assert.equal(rules.questAvailable(state, g, other), false);
  assert.equal(rules.attempt(g, last, 'Last', model, rules.quote(g, last)).outcome, 'success');
  assert.equal(rules.finishQuest(g, id), false);
  const locked = K.mapCatalog.countryGroups('land-3')[0];
  const stray = locked.contacts[0][0];
  state.map[locked.id] = { attempts:[{outcome:'surprise', contact:stray}] };
  assert.equal(rules.finishQuest(locked, stray), false);
});

test('renamed and newly created master halls keep stable booking and city keys', () => {
  const { K, state, cfg } = fixture(), v = K.mapVenues, sr = K.rules.show;
  const [de] = v.available(state);
  const city = de.cities.find(c => c.id === 'koeln'), bremen = de.cities.find(c => c.id === 'bremen');
  const booking = v.change(state, sr.DEFAULT_VENUE, 'halle', 'Stadion');
  const halls = K.conf.get('halls');
  cfg.cityMaxHall = { koeln: 'Stadion' };
  cfg.cityHallDetails = { koeln: { [v.hallKey('Stadion')]: { name: 'Rheinarena' } } };
  halls.Stadion.label = 'Outdoor-Arena';
  halls['hall-new'] = { label: 'Neue Halle', capacity: 20300, rent: { base: 12345 } };
  halls['HK Casino'].label = 'Club Köln';
  assert.equal(booking.halle, 'Stadion');
  assert.equal(sr.hallOf(booking.halle), 'Stadion');
  assert.equal(v.cityCut(city).maxHall, 'Stadion');
  assert.equal(v.venueDetails(booking).label, 'Rheinarena (Outdoor-Arena)');
  assert.equal(sr.hallTypes().find(h => h.id === 'hall-new').rent.base, 12345);
  assert.ok(!v.halls(city).some(h => h.id === 'hall-new'));
  assert.ok(!v.halls(bremen).some(h => h.id === 'HK Casino'));
  cfg.cityMaxHall.koeln = 'hall-new';
  assert.equal(v.change(state, booking, 'halle', 'hall-new').halle, 'hall-new');
  delete halls['Besondere Arena'];
  assert.ok(!v.halls(city).some(h => h.id === 'Besondere Arena'));
});

test('city-bound halls ignore capacity only in their chosen city and respect unlocks', () => {
  const { K, state, cfg } = fixture(), v = K.mapVenues, sr = K.rules.show;
  const [de] = v.available(state);
  const city = de.cities.find(c => c.id === 'koeln'), bremen = de.cities.find(c => c.id === 'bremen');
  const halls = K.conf.get('halls');
  cfg.cityMaxHall = { koeln: 'Sportarena', bremen: 'Riesenstadion' };
  const names = city => Array.from(v.halls(city), h => h.id);
  assert.ok(names(city).includes('Spezial'));
  assert.ok(!names(bremen).includes('Spezial'));
  assert.ok(!v.regularTypes().some(h => h.id === 'Spezial'));
  const booking = v.change(state, sr.DEFAULT_VENUE, 'halle', 'Spezial');
  assert.equal(booking.halle, 'Spezial');
  halls.Spezial.mapCityId = 'berlin';
  assert.equal(v.matchesCityBinding(booking), false);
  assert.equal(v.change(state, booking, 'stadt', 'berlin'), null);
  assert.ok(!names(city).includes('Spezial'));
  assert.ok(names(v.boundCity('Spezial')).includes('Spezial')); // Map details may show a locked city.
  state.map = { gwf:{ attempts:[{outcome:'success', mapLayout:2}] } };
  const berlin = v.change(state, booking, 'stadt', 'berlin');
  assert.equal(v.matchesCityBinding({ ...berlin, halle: 'Spezial' }), true);
  assert.equal(v.change(state, berlin, 'halle', 'Spezial').halle, 'Spezial');
  halls.Spezial.mapCityId = '';
  halls.Spezial.mapSpecial = true; // a pre-update flag must no longer bypass limits.
  assert.ok(v.regularTypes().some(h => h.id === 'Spezial'));
  assert.ok(!names(city).includes('Spezial'));
  assert.equal(v.boundCity('HK Casino').id, 'koeln');
});
