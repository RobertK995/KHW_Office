// Run with: node --test tests/map-expansion.test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

function fixture() {
  const state = {};
  const cfg = { skillCost: 100, minCost: 10000, maxCost: 25000, success: 30, surprise: 10 };
  const K = {
    views: {}, ui: {}, conf: { defaults: () => cfg, get: () => cfg },
    store: { state, update: fn => fn(state) }, rand: () => 99, weekText: () => 'Testwoche',
  };
  const ctx = vm.createContext({ window: { KHW: K }, document: { addEventListener() {} } });
  for (const file of ['rules/map', 'map-data', 'map-expansion-data', 'map']) {
    vm.runInContext(fs.readFileSync(new URL('../app/js/' + file + '.js', 'file://' + __filename), 'utf8'), ctx);
  }
  return { K, state, model: { skillPoints: 100, finance: { balance: 25000 } } };
}

test('countries have independent groups, pins and SVGs in expansion order', () => {
  const { K } = fixture();
  const catalog = K.mapCatalog;
  assert.equal(Array.from(catalog.countries, c => c.name).join(' → '),
    'Deutschland → Frankreich → England → Kanada → Mexiko → Japan → Australien → USA');
  const ids = new Set();
  for (const c of catalog.countries.slice(1)) {
    const groups = catalog.countryGroups(c.id);
    assert.equal(groups.length, 3);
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
  assert.equal(ids.size, 147);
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
  japan.forEach(g => { state.map[g.id] = { attempts:[{outcome:'success'}] }; });
  assert.equal(rules.countryOpen(state, 'land-6'), false);
  assert.equal(rules.countryOpen(state, 'land-7'), false);
  for (const [i,c] of countries.entries()) {
    if (!i) continue;
    assert.equal(rules.countryOpen(state, c.id), true);
    for (const g of countryGroups(c.id)) {
      if (c.id !== 'land-6' && countries[i+1]) assert.equal(rules.countryOpen(state, countries[i+1].id), false);
      state.map[g.id] = { attempts:[{outcome:'success'}] };
    }
  }
  assert.ok(countries.every(c => rules.countryOpen(state, c.id)));
});
