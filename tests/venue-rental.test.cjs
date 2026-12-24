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
  vm.runInContext(fs.readFileSync(__dirname+'/../app/js/core.js','utf8'),ctx);
  K.rand=n=>Math.floor(K.random()*n);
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
  return {K,R:K.venueRental, state, a,b,c,m:{shows:[a,b,c],curDate:a.date,currentShow:a.key,contract:{skills:[{name:'Handwerk',lvl:40},{name:'Redekunst',lvl:40}]}},venue,home};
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
  assert.equal(R.settlement(state,b).id,quote.id);
  assert.equal(R.claimOf(state,a.key),undefined);
  assert.equal(R.usage(state,quote).reserved,1);
});

test('contract rent is stable and employee discount applies once in billing; missing venue never falls back', () => {
  const {K,R,state,a,m,venue,home} = fixture();
  const original = R.quote(state,{mode:'bundle',cityId:venue.cityId,hallId:venue.halle,count:3},m);
  const negotiated = R.negotiate(original,{price:'76000',picks:['Handwerk']},m);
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

test('independent weekly offers persist by city and hall and expire without touching signed contracts', () => {
  const {K,R,state,a,b,m,venue}=fixture();
  const form={mode:'bundle',cityId:venue.cityId,hallId:venue.halle,count:2};
  const first=R.quote(state,form,m);
  const other=R.quote(state,{...form,hallId:Object.keys(K.rules.show.HALLS).find(id=>id!==venue.halle&&id!==R.CASINO)},m);
  assert.equal(R.offerOf(state,venue.cityId,venue.halle,m).id,first.id);
  assert.equal(R.offerOf(state,other.venue.cityId,other.venue.halle,m).id,other.id);
  R.saveOffer(state,{...first,discarded:true});
  assert.equal(R.activeOffer(R.offerOf(state,venue.cityId,venue.halle,m)),false);
  assert.throws(()=>R.quote(state,form,m),/bereits ein Angebot/);
  const signed=R.sign(state,other,m);
  const next={...m,curDate:b.date,currentShow:b.key};
  assert.equal(R.offerOf(state,venue.cityId,venue.halle,next),null);
  assert.throws(()=>R.sign(state,first,next),/nicht mehr verfügbar/);
  assert.equal(R.dealsOf(state)[0].id,signed.id);
  assert.ok(R.quote(state,form,next));
});

test('one skill negotiation determines price and abort, with no second offer', () => {
  const {R,state,m,venue}=fixture();
  const first=R.quote(state,{mode:'bundle',cityId:venue.cityId,hallId:venue.halle,count:2},m);
  const good=R.negotiate(first,{price:'76000',picks:['Handwerk'],proposal:'Günstiger Aufbau'},m);
  assert.equal(good.answer.outcome,'einig');
  assert.equal(good.price,76000);
  assert.equal(good.answer.results[0].result,'Voller Erfolg');
  assert.equal(good.initialPrice,first.price);
  assert.throws(()=>R.negotiate(good,{price:'74000',picks:['Handwerk']},m),/bereits nachverhandelt/);
  const bad={...first,rolls:[{name:'A',lvl:0,roll:40},{name:'B',lvl:0,roll:40}]};
  const abort=R.negotiate(bad,{price:'76000',picks:['A','B']},m);
  assert.equal(abort.answer.outcome,'abbruch');
  assert.equal(R.activeOffer(abort),false);
  assert.throws(()=>R.sign(state,abort,m),/nicht mehr verfügbar/);
  const rejected=R.negotiate(bad,{price:'76000',picks:['A']},m);
  assert.equal(rejected.answer.outcome,'nein');
  assert.equal(rejected.price,first.price);
  const middle=R.negotiate(first,{price:'72000',picks:[]},m);
  assert.equal(middle.answer.outcome,'mitte');
  assert.equal(middle.price,76800);
  assert.throws(()=>R.negotiate(first,{price:'70000',picks:[]},m),/höchstens/);
});

test('AI claim, failure, retry and completion never change outcome, price or date', () => {
  const {K,R,state,a,b,m,venue}=fixture();
  K.conf.edit('venueRental', c=>{c.delayChance=100});
  const first=R.quote(state,{mode:'fixed',cityId:venue.cityId,hallId:venue.halle,showKey:a.key},m);
  const d=R.negotiate(first,{price:'',picks:['Handwerk'],proposal:'Bühnenaufbau vorher'},m);
  const claim=R.claimAnswer(d,'one',1000);
  assert.throws(()=>R.claimAnswer(claim,'other',1100),/bereits geschrieben/);
  assert.equal(R.finishAnswer(claim,'other','Falsch'),null);
  const failed=R.finishAnswer(claim,'one',null,'offline');
  assert.equal(failed.answer.placeholder,true);
  const retry=R.claimAnswer(failed,'two',1100);
  assert.equal(R.finishAnswer(retry,'one','late'),null);
  const done=R.finishAnswer(retry,'two','Einverstanden. [Bedingungen: Aufbau vorher]',null);
  assert.equal(done.answer.text,'Einverstanden.');
  assert.equal(done.answer.placeholder,false);
  assert.equal(done.price,d.price);
  assert.equal(done.showKey,b.key);
  assert.equal(done.answer.outcome,d.answer.outcome);
  assert.ok(done.terms.includes('Aufbau vorher'));
  assert.ok(done.terms.some(t=>t.includes('Ersatztermin')));
  assert.equal(R.finishAnswer({...retry,accepted:true},'two','late'),null);
});

test('old shared offer migrates without reroll; already negotiated legacy stays negotiated', () => {
  const {R,state,m,venue}=fixture();
  const old={id:'legacy',venue,mode:'bundle',count:3,price:54321,terms:['Alt'],counter:{price:54321,agreed:true}};
  state.drafts={venueRentOffer:old};
  assert.equal(R.offerOf(state,venue.cityId,venue.halle,m).id,'legacy');
  R.migrateLegacy(state,m);
  assert.equal(state.drafts.venueRentOffer,undefined);
  const saved=R.offerOf(state,venue.cityId,venue.halle,m);
  assert.equal(saved.price,54321);
  assert.throws(()=>R.negotiate(saved,{price:'50000',picks:[]},m),/bereits nachverhandelt/);
  assert.equal(R.sign(state,saved,m).price,54321);
});

test('correct typo in existing concession entries without changing IDs or other text', () => {
  const {K,m}=fixture();
  const seedCtx=vm.createContext({window:{KHW:K}});
  vm.runInContext(fs.readFileSync(__dirname+'/../app/js/seed/idb-vertrag.js','utf8'),seedCtx);
  const initial=K.IDB_SEEDS.find(s=>s.key==='vertrag-v1').lists.find(l=>l.name==='Vertrag: Zugeständnisse');
  assert.equal(initial.entries.filter(e=>e.text==='keine Besonderheiten').length,5);
  const db={links:{'contract.concessions':[2]},lists:[
    {id:1,name:'Vertrag: Zugeständnisse',entries:[{id:11,text:'kiene Besonderheiten'},{id:12,text:'anderer Text'}]},
    {id:2,name:'Eigene Liste',entries:[{id:21,text:'kiene Besonderheiten',todo:true}]},
    {id:3,name:'Unbeteiligte Liste',entries:[{id:31,text:'kiene Besonderheiten'}]}
  ]};
  const patch=K.IDB_SEEDS.find(s=>s.key==='vertrag-v5-zugestaendnisse-typo').patch;
  patch(db);patch(db);
  assert.deepEqual(db.lists.map(l=>l.entries.map(e=>[e.id,e.text])),[[[11,'keine Besonderheiten'],[12,'anderer Text']],[[21,'keine Besonderheiten']],[[31,'kiene Besonderheiten']]]);
  assert.equal(db.lists[1].entries[0].todo,true);
  const C=K.rules.contract;
  const w={name:'Rob Test',status:'Newcomer'};
  const d=C.draft(w.name,3,'Lucky7');
  const o=C.requestOffer(d,w,slot=>slot==='contract.concessions'?{id:1,text:'kiene Besonderheiten'}:null,[],C.week(m));
  assert.equal(o.alt.concession,'keine Besonderheiten');
  assert.equal(C.correctConcession('Rob bietet kiene Besonderheiten'),'Rob bietet keine Besonderheiten');
});

test('signing a fixed rental updates only its accepted card, including a previously untouched show', () => {
  const {R,state,a,b,m,venue,home}=fixture();
  delete state.shows[b.key];
  const before=JSON.stringify(state.shows[a.key]);
  const offer=R.quote(state,{mode:'fixed',cityId:venue.cityId,hallId:venue.halle,showKey:b.key},m);
  assert.equal(state.shows[b.key],undefined);
  const deal=R.sign(state,offer,m);
  assert.equal(JSON.stringify(state.shows[b.key]),JSON.stringify({venue}));
  assert.equal(JSON.stringify(state.shows[a.key]),before);
  assert.equal(R.settlement(state,{...b,venue:state.shows[b.key].venue}).id,deal.id);
  assert.equal(R.usage(state,deal).free,0);
  assert.equal(state.bookings.length,0);
  R.assign(state,b,home);
  assert.equal(R.claimOf(state,b.key),undefined);
  assert.equal(R.usage(state,deal).free,1);
  R.assign(state,b,venue,deal.id);
  assert.equal(R.settlement(state,b).id,deal.id);
});

test('fixed rental replaces previous package reservation but preserves matches, notes and name', () => {
  const {K,R,state,a,b,m,venue}=fixture();
  const offer=R.quote(state,{mode:'bundle',cityId:venue.cityId,hallId:venue.halle,count:2},m);
  const bundle=R.sign(state,offer,m);
  R.assign(state,b,venue);
  const matches=[{type:'Single',winner:'Test',notes:'Keep'}];
  Object.assign(state.shows[b.key],{matches,name:'Original show',info:'Keep me',order:2});
  const other=Object.keys(K.rules.show.HALLS).find(id=>id!==venue.halle&&id!==R.CASINO);
  const deal=R.sign(state,R.quote(state,{mode:'fixed',cityId:venue.cityId,hallId:other,showKey:b.key},m),m);
  assert.equal(state.shows[b.key].venue.halle,other);
  assert.equal(state.shows[b.key].matches,matches);
  assert.equal(state.shows[b.key].name,'Original show');
  assert.equal(state.shows[b.key].info,'Keep me');
  assert.equal(state.shows[b.key].order,2);
  assert.equal(R.usage(state,bundle).free,2);
  assert.equal(R.claimOf(state,b.key).dealId,deal.id);
  assert.equal(R.usage(state,deal).reserved,1);
});

test('deleted or already settled show cannot be changed by signing old rental offer', () => {
  const {R,state,a,m,venue}=fixture();
  const quote=R.quote(state,{mode:'fixed',cityId:venue.cityId,hallId:venue.halle,showKey:a.key},m);
  for(const flag of ['ended','deleted']) {
    state.shows[a.key][flag]=true;
    assert.throws(()=>R.sign(state,quote,m),/Showtermin hat sich geändert/);
    delete state.shows[a.key][flag];
  }
  assert.equal(R.dealsOf(state).length,0);
  assert.equal(R.claimOf(state,a.key),undefined);
});
