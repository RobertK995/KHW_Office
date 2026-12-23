const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');

function fixture() {
  const fixtures = new Map(), city = { id: 'koeln', name: 'Köln' }, country = { id: 'de', name: 'Deutschland', cities: [city] };
  const K = { YEAR:4, random: () => 0.5, MONTHS: ['Januar','Februar','März'], pick: a => a[0], randBetween: (a,b) => Math.round((a+b)/2) };
  const ctx = vm.createContext({ window: { KHW: K, addEventListener() {} }, crypto: {randomUUID},
    localStorage: { setItem(k,v) { fixtures.set(k,v); }, getItem: k => fixtures.get(k) } });
  for (const f of ['config','show','contract','venue-rental']) vm.runInContext(fs.readFileSync(__dirname + '/../app/js/rules/' + f + '.js','utf8'),ctx);
  const venue = { countryId:'de', cityId:'koeln', land:'Deutschland', stadt:'Köln', halle:'Klassische Sportarena' };
  const home = { ...venue, halle:'HK Casino' };
  K.mapVenues = {
    available: () => [country], selection: v => v.cityId === 'koeln' || v.stadt === 'Köln' ? { city, country } : {},
    halls: () => Object.keys(K.rules.show.HALLS).map(id => ({id, label: K.rules.show.hallLabel(id)})),
    venueDetails: v => ({ label: K.rules.show.hallLabel(v.halle) }),
  };
  K.conf.edit('venueRental', c => { c.conditionChance=0; c.delayChance=0; });
  const a = { key: 'a', type:'Lucky7', date: {year:4,month:2,week:2,day:9,dow:1}, venue };
  const b = { ...a, key: 'b', date: {...a.date, week:3,day:16} };
  const c = { ...a, key: 'c', date: {...a.date, week:4,day:23} };
  const state = { shows: { a:{venue}, b:{venue}, c:{venue} }, bookings: [], game: {} };
  return {K,R:K.venueRental, state, a,b,c,m:{shows:[a,b,c],curDate:a.date,currentShow:a.key},venue,home};
}

test('packages reserve, release and consume one credit per show without upfront money', () => {
  const {R, state, a,b,c,m,venue,home} = fixture();
  const offer = R.quote(state,{mode:'bundle',cityId:venue.cityId,hallId:venue.halle,count:2},m);
  const deal = R.sign(state,offer,m);
  assert.deepEqual(state.bookings, []);
  assert.equal(R.settlement(state,a),null);
  R.assign(state,a,venue);
  R.assign(state,b,venue);
  assert.equal(R.usage(state,deal).free,0);
  assert.throws(()=>R.assign(state,c,venue), /keine Nutzung/);
  R.assign(state,b,home);
  assert.equal(R.usage(state,deal).free,1);
  assert.equal(R.settlement(state,{...b,venue:home}).home,true);
  R.assign(state,c,venue);
  R.consume(state,a,deal);
  assert.equal(R.usage(state,deal).used,1);
  assert.throws(()=>R.consume(state,a,deal), /geändert/);
  assert.throws(()=>R.assign(state,a,home), /nicht mehr bearbeitbar/);
  assert.equal(R.usage(state,deal).reserved,1);
});

test('fixed agreements follow only the accepted date and show, including alternatives', () => {
  const {K,R,state,a,b,c,m,venue} = fixture();
  K.conf.edit('venueRental', x => { x.delayChance=100; });
  K.idbDrawSlot = () => ({text:'Die Halle ist an dem Tag belegt.'});
  const quote = R.quote(state,{mode:'fixed',cityId:venue.cityId,hallId:venue.halle,showKey:a.key},m);
  assert.equal(quote.showKey,b.key);
  assert.match(quote.terms[0],/Ersatztermin: März, Woche 3/);
  R.sign(state,quote,m);
  assert.equal(R.possible(state,a,venue).length,0);
  assert.equal(R.possible(state,c,venue).length,0);
  assert.equal(R.possible(state,{...b,date:c.date},venue).length,0);
  R.assign(state,b,venue);
  assert.equal(R.settlement(state,b).id,quote.id);
});

test('contract rent is stable and employee discount applies once in billing; missing venue never falls back', () => {
  const {K,R,state,a,m,venue,home} = fixture();
  const original = R.quote(state,{mode:'bundle',cityId:venue.cityId,hallId:venue.halle,count:3},m);
  const negotiated = R.counter(original,'76000');
  const deal = R.sign(state,negotiated,m);
  assert.equal(deal.price,76000);
  K.conf.edit('halls', h => { h[venue.halle].rent.base=115000; });
  R.assign(state,a,venue);
  const lease = R.settlement(state,a);
  const r = K.rules.show.finance(a,{tiers:[],prices:{ppv:10,abo:5},followers:10,followerDelta:8000},{venuePrice:lease.price,venueDeal:lease.id,discount:25});
  assert.equal(r.rentFull,76000);
  assert.equal(r.rent,57000);
  assert.equal(r.rentDiscount,19000);
  assert.equal(R.settlement(state,{...a,venue:home}).price,12500);
  K.conf.edit('halls', h => { delete h[venue.halle]; });
  assert.equal(R.settlement(state,a),null);
  assert.equal(R.settlement(state,{...a,venue:{...home,cityId:'invalid',stadt:'Bremen'}}),null);
});

test('one quote per city and hall per in-game week even after discarding or signing', () => {
  const {K,R,state,a,b,m,venue} = fixture();
  const form = {mode:'bundle',cityId:venue.cityId,hallId:venue.halle,count:2};
  assert.throws(()=>R.quote(state,{...form,count:0},m), /Nutzungen wählen/);
  const offer = R.quote(state,form,m);
  const saved = JSON.parse(JSON.stringify(state));
  assert.equal(R.requestedThisWeek(saved,venue.cityId,venue.halle,m),true);
  assert.throws(()=>R.quote(saved,{...form,count:5},m), /bereits ein Angebot/);
  assert.throws(()=>R.quote(saved,{...form,mode:'fixed',showKey:b.key},m), /bereits ein Angebot/);
  R.sign(saved,offer,m);
  assert.throws(()=>R.quote(saved,form,m), /bereits ein Angebot/);
  const sameWeek = {...m,currentShow:'another-show',curDate:{...a.date,day:10}};
  assert.throws(()=>R.quote(saved,form,sameWeek), /bereits ein Angebot/);
  // Another real hall (not the home exception) may still be requested.
  const otherHall = {...form,hallId:Object.keys(K.rules.show.HALLS).find(id=>id!==form.hallId&&id!==R.CASINO)};
  assert.ok(R.quote(saved,otherHall,m));
  const otherCity = {id:'bonn',name:'Bonn'};
  K.mapVenues.available()[0].cities.push(otherCity);
  assert.ok(R.quote(saved,{...form,cityId:otherCity.id},m));
  const next = {...m,curDate:b.date,currentShow:b.key};
  assert.ok(R.quote(saved,form,next));
});

test('legacy open offers count on discard or sign, without resetting a newer request', () => {
  const {R,state,a,b,m,venue} = fixture();
  const legacy = {venue};
  R.rememberRequest(state,legacy,m);
  assert.equal(R.requestedThisWeek(state,venue.cityId,venue.halle,m),true);
  const later = {...m,curDate:b.date,currentShow:b.key};
  const form = {mode:'bundle',cityId:venue.cityId,hallId:venue.halle,count:2};
  const next = R.quote(state,form,later);
  R.rememberRequest(state,{...legacy,requestWeek:'1-1'},later);
  assert.equal(R.requestedThisWeek(state,venue.cityId,venue.halle,later),true);
  assert.equal(next.requestWeek,'2-3');
  state.game.currentShow=b.key;
  assert.throws(()=>R.quote(state,form,m), /Spielwoche hat sich geändert/);
});
