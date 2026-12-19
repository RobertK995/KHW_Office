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
    'Spezial': { capacity: 90000, mapSpecial: true },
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
  assert.deepEqual(Array.from(catalog.countries, c => catalog.countryGroups(c.id).length), [3,3,2,3,4,4,3,5]);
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
      state.map[g.id] = { attempts:[{outcome:'success', mapLayout:2}] };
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
  assert.ok(K.mapRules.unlocked(state, K.mapCatalog.countryGroups('land-3')[1]));
  assert.ok(K.mapRules.countryOpen(state, 'land-6'));
  assert.ok(!K.mapRules.countryOpen(state, 'land-7'));
  assert.ok(!K.mapRules.unlocked(state, K.mapCatalog.countryGroups('land-5')[3]));
});

test('Card only offers unlocked Map cities and filters halls by city cutoff, except specials', () => {
  const { K, state, cfg } = fixture(), v = K.mapVenues, def = K.rules.show.DEFAULT_VENUE;
  const avail = () => v.available(state);
  assert.deepEqual(Array.from(avail(), c => c.id), ['de']);
  assert.equal(avail()[0].cities.length, 8);
  assert.equal(v.selection(def, avail()).city.id, 'koeln');
  assert.equal(v.change(state, def, 'stadt', 'berlin'), null);
  assert.equal(v.change(state, def, 'land', 'land-2'), null);

  cfg.cityCaps.koeln = 1270;
  let city = v.selection(def, avail()).city;
  assert.deepEqual(Array.from(v.halls(city), h => h.name), ['HK Casino','Sportarena','Besondere Arena','Spezial']);
  assert.equal(v.change(state, def, 'halle', 'Stadion'), null);
  assert.equal(v.change(state, def, 'halle', 'Spezial').halle, 'Spezial');
  cfg.cityCaps.koeln = 0;
  assert.deepEqual(Array.from(v.halls(city), h => h.name), ['HK Casino','Besondere Arena','Spezial']);

  state.map = { gwf:{ attempts:[{outcome:'success', mapLayout:2}] } };
  assert.equal(avail()[0].cities.length, 12);
  assert.ok(K.mapRules.countryOpen(state,'land-2'));
  assert.equal(avail().length,1); // Country open, no bookable city yet.
  state.map['land-2-gebiet-3'] = { attempts:[{outcome:'success', mapLayout:2}] };
  assert.equal(avail()[1].cities.length,4);
  const french = v.change(state, def, 'land','land-2');
  assert.equal(french.land,'Frankreich');
  assert.equal(french.stadt,'Paris');
  assert.equal(v.change(state, {...french, halle:'Riesenstadion'}, 'stadt', 'land-2-gebiet-3-stadt-4').halle, 'HK Casino');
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
