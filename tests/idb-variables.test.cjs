const assert=require('node:assert/strict');
const fs=require('node:fs');
const {test}=require('node:test');
const vm=require('node:vm');
const {randomUUID}=require('node:crypto');

function fixture(){
  const storage=new Map(), state={game:{},drafts:{},shows:{},venueRentals:{deals:{},claims:{}}};
  const K={YEAR:4,MONTHS:['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'],
    STATUS:['Newcomer','Midcard'],khwShows:()=>['Lucky7','TryOut'],random:()=>0,rand:()=>0,pick:a=>a[0],randBetween:(a,b)=>a,
    store:{state,update:fn=>fn(state)},views:{},NAV:[],ui:{},weekText:()=> 'Januar, Woche 1'};
  const ctx=vm.createContext({window:{KHW:K,addEventListener(){}},document:{addEventListener(){}},crypto:{randomUUID},
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}});
  for(const name of ['core','rules/config','rules/contract','rules/show','rules/map','map-data','map-expansion-data','map','map-venues','rules/venue-rental','idb'])
    vm.runInContext(fs.readFileSync(__dirname+'/../app/js/'+name+'.js','utf8'),ctx);
  const roster=[
    {name:'Last',contractEndAbs:4*12+11,contractEnd:'Dezember',show:'Lucky7',titles:[],elo:1234},
    {name:'Next',contractEndAbs:5*12,contractEnd:'Januar Jahr 5',show:'Lucky7',titles:[]},
    {name:'Long',contractEndAbs:5*12+1,contractEnd:'Februar Jahr 5',show:'TryOut',titles:[]},
    {name:'Expired',contractEndAbs:4*12+10,show:'Lucky7',titles:[]},
    {name:'Once',contractEndAbs:null,onceContract:{show:'Lucky7'},show:'Lucky7',titles:[]},
    {name:'None',contractEndAbs:null,show:'',titles:[]},
  ];
  const byName=new Map(roster.map(w=>[w.name,w]));
  const venue={countryId:'de',cityId:'koeln',land:'Deutschland',stadt:'Köln',halle:'Klassische Sportarena'};
  const show={key:'a',ended:false,type:'Lucky7',date:{year:4,month:11,week:2,day:9,dow:1},venue};
  const later={...show,key:'b',date:{...show.date,week:3,day:16}};
  const last={...show,key:'last',ended:true,hasContent:true,name:'Vergangene Show',stars:4,result:{total:42},matches:[{winner:'Last',loser:'Next',stars:4}]};
  const m={roster,byName,curAbs:4*12+11,curDate:show.date,currentShow:'a',curYear:4,curWeek:47,shows:[last,show,later],show:k=>[last,show,later].find(s=>s.key===k),
    stories:[{name:'Aktive Fehde',show:'Lucky7'}],storylines:[{title:'Aktive Fehde',status:'active',show:'Lucky7',participants:['Last','Next'],steps:[{text:'Offener Punkt',done:false},{text:'Erledigt',done:true}]},{title:'Idee',status:'planned',show:'Lucky7',participants:['Long'],steps:[]}],
    finance:{balance:999999,followers:500},skillPoints:1000,staff:{stars:20},titles:[{name:'Titel',holder:'Last'}],contract:{skills:[]}};
  K.model=m;
  return {K,state,m,storage,roster,show,later,venue};
}

test('last and penultimate contract month, combined filter, rollover and alias output',()=>{
  const {K,m,roster}=fixture();
  const r=(text,opts)=>K.idbResolve(text,m,opts);
  assert.equal(r('{a=wrestler:vertragsstatus=letzter Monat} ({a.restmonate}, {a.vertragsende})'),'Last (1, Dezember)');
  assert.equal(r('{b=wrestler:vertragsstatus=vorletzter Monat} ({b.restmonate})'),'Next (2)');
  assert.equal(r('{a=wrestler:vertragsstatus=letzte zwei Monate} / {b=wrestler:vertragsstatus=letzte zwei Monate}'),'Last / Next');
  assert.equal(r('{wrestler:vertragsstatus=abgelaufen}'),'Expired');
  assert.equal(r('{wrestler:vertragsstatus=einmalig}'),'Once');
  assert.equal(r('{wrestler:vertragsstatus=kein Vertrag}'),'None');
  assert.equal(r('{person:feld=restmonate}',{person:roster[1]}),'2');
  m.curAbs++;
  assert.equal(r('{wrestler:vertragsstatus=letzter Monat}'),'Next');
  assert.equal(r('{wrestler:vertragsstatus=vorletzter Monat}'),'Long');
});

test('missing new filters skip invalid entries rather than producing a fictional name',()=>{
  const {K,m,storage,roster}=fixture();
  const db={cleanup1:true,nextId:5,seeded:[],lists:[{id:1,name:'Test',entries:[
    {id:2,text:'{wrestler:vertragsstatus=letzter Monat;show=TryOut}'},{id:3,text:'{nurwenn:vertragsstatus=vorletzter Monat}Nur vorletzter Monat'},{id:4,text:'Fallback'}]}]};
  storage.set('khw.idb',JSON.stringify(db));
  assert.equal(K.idbDraw('Test',m,{person:roster[0]}).text,'Fallback');
  assert.equal(K.idbDraw('Test',m,{person:roster[1]}).text,'Nur vorletzter Monat');
  assert.equal(K.idbDraw('Test',m).text,'Fallback');
});

test('Map-place aliases refer to same city and valid hall, with explicit locked regions',()=>{
  const {K,m,state}=fixture();
  const r=text=>K.idbResolve(text,m);
  const [city,land,region,hall,capacity]=r('{o=mapOrt} | {o.land} | {o.gebiet} | {o.halle} | {o.kapazitaet}').split(' | ');
  assert.equal(land,'Deutschland');assert.equal(region,'KHW');
  const actualCity=K.mapVenues.available(state).flatMap(c=>c.cities).find(c=>c.name===city);
  assert.ok(actualCity);
  const actualHall=K.mapVenues.halls(actualCity).find(h=>(h.customName||h.name)===hall);
  assert.equal(capacity,K.fmt(actualHall.capacity));
  assert.equal(r('{mapOrt:land=land-2}'),'[kein passender Map-Ort]');
  assert.equal(r('{mapOrt:land=land-2;status=gesperrt;feld=land}'),'Frankreich');
  K.conf.edit('map',c=>{c.names={...(c.names||{}),koeln:'Köln KHW'};c.cityHallDetails={...(c.cityHallDetails||{}),koeln:{'hall:HK Casino':{name:'KHW Palace'}}}});
  assert.equal(r('{o=mapOrt:land=de} | {o.halle}'),'Köln KHW | KHW Palace');
});

test('real Map attempt supplies contact context and Hallenmiete draw supplies booked venue and requested date',()=>{
  const {K,m,state,venue,show}=fixture();
  K.conf.edit('map',c=>{c.success=0;c.surprise=100;});
  let mapCtx,rentCtx,delayCtx;
  K.idbDrawSlot=(slot,mm,opts)=>{
    if(slot==='map.surprise'){mapCtx=opts;return {text:K.idbResolve('{mapKontakt} in {mapKontakt:feld=land} – {mapKontakt:feld=rolle}',mm,opts)}}
    if(slot==='venueRental.delay'){delayCtx=opts;return {text:K.idbResolve('{mietvertrag:feld=termin} → {mietvertrag:feld=ersatztermin}',mm,opts)}}
    rentCtx=opts;return {text:K.idbResolve('{mietvertrag:feld=halle}, {mietvertrag:feld=stadt} für {mietvertrag:feld=nutzungen}',mm,opts)};
  };
  const group=K.mapCatalog.countryGroups('de').find(g=>g.id==='gwf'), id=group.contacts[0][0];
  const rec=K.mapRules.attempt(group,id,'Fiktiver Kontakt',m,K.mapRules.quote(group,id),'GWF');
  assert.equal(rec.outcome,'surprise');assert.match(rec.mail.mapIdea,/Fiktiver Kontakt in Deutschland/);
  assert.equal(mapCtx.mapContact.gebiet,'GWF');
  assert.equal(K.idbResolve('{mapOrt:status=kontakt;feld=gebiet}',m,mapCtx),'GWF');
  assert.equal(K.idbResolve('{mapKontakt:feld=kosten}',m,mapCtx),K.eur(rec.cost));
  K.conf.edit('venueRental',c=>{c.delayChance=100;c.conditionChance=100;});
  const fixed=K.venueRental.quote(state,{mode:'fixed',cityId:venue.cityId,hallId:venue.halle,showKey:show.key},m);
  assert.equal(fixed.showKey,'b');assert.match(delayCtx.rental.termin,/Woche 2/);assert.match(delayCtx.rental.ersatztermin,/Woche 3/);
  assert.ok(fixed.terms.some(x=>x.includes('Köln für 1')));
  const other=K.mapVenues.halls(K.mapVenues.available(state)[0].cities[0]).find(h=>h.id!==venue.halle&&h.id!=='HK Casino');
  const bundle=K.venueRental.quote(state,{mode:'bundle',cityId:venue.cityId,hallId:other.id,count:3},m);
  assert.equal(rentCtx.rental.nutzungen,'3');assert.equal(rentCtx.rental.termin,'');
  assert.equal(bundle.count,3);
});

test('show and Storyline additions coexist with previous variable syntax',()=>{
  const {K,m}=fixture();
  const r=text=>K.idbResolve(text,m);
  assert.equal(r('{letzteShow:feld=sieger}'),'Last');
  assert.equal(r('{letzteShow:feld=stadt}'),'Köln');
  assert.equal(r('{letzteShow:feld=gewinn}'),K.eur(42));
  assert.equal(r('{naechsteShow:feld=stadt}'),'Köln');
  assert.equal(r('{storyline}'),'Aktive Fehde');
  assert.equal(r('{storyline:status=planned}'),'Idee');
  assert.equal(r('{storyline:feld=beteiligte}'),'Last, Next');
  assert.equal(r('{storyline:feld=offenerpunkt}'),'Offener Punkt');
  assert.equal(r('{storyline:feld=fortschritt}'),'1 von 2');
  assert.equal(r('{titel:name=Titel}'),'Last');
  assert.equal(r('{a=wrestler} {a.name} {zahl:von=5;bis=10} {wahl:aus=x|y}'),'Last Last 5 x');
});

test('Spielalter als Ausgabe, Wiederverwendung und inklusive Altersgrenzen; unbekannt bleibt unbekannt',()=>{
  const {K,m,roster,storage}=fixture();
  roster[0].age=21;roster[1].age=30;roster[2].age=39;roster[3].age=null;
  assert.equal(K.idbResolve('{wrestler:altermin=30;altermax=39}',m),'Next');
  assert.equal(K.idbResolve('{a=wrestler:altermin=39;altermax=39}: {a.alter}',m),'Long: 39');
  assert.equal(K.idbResolve('{wrestler:altermax=21;feld=alter}',m),'21');
  assert.equal(K.idbResolve('{person:feld=alter}',m,{person:roster[2]}),'39');
  assert.equal(K.idbResolve('{person:feld=alter}',m,{person:roster[3]}),'–');
  assert.equal(K.ageMatches(roster[3],21,39),false);
  assert.equal(K.ageMatches(roster[3],'',''),true);
  assert.equal(K.ageMatches(roster[0],'bad',''),false);
  assert.equal(K.ageValue(''),null);
  assert.equal(K.ageValue('3.5'),null);
  assert.equal(K.ageValue('32'),32);
  storage.set('khw.idb',JSON.stringify({cleanup1:true,nextId:5,seeded:[],lists:[{id:1,name:'Age',entries:[
    {id:2,text:'{nurwenn:altermin=30;altermax=39}Passend'},{id:3,text:'Fallback'}]}]}));
  assert.equal(K.idbDraw('Age',m,{person:roster[0]}).text,'Fallback');
  assert.equal(K.idbDraw('Age',m,{person:roster[1]}).text,'Passend');
  assert.equal(K.idbDraw('Age',m,{person:roster[3]}).text,'Fallback');
  assert.equal(K.idbDraw('Age',m).text,'Fallback');
});

test('Heimatort can be used as field, alias, wrestler filter and conditional filter',()=>{
  const {K,m,roster,storage}=fixture();
  roster[0].hometown='Köln, Deutschland';roster[1].hometown='Toronto, Kanada';roster[2].hometown='Calgary, Kanada';
  assert.equal(K.idbResolve('{a=wrestler:heimatort=kanada} aus {a.heimatort}',m),'Next aus Toronto, Kanada');
  assert.equal(K.idbResolve('{person:feld=heimatort}',m,{person:roster[0]}),'Köln, Deutschland');
  storage.set('khw.idb',JSON.stringify({cleanup1:true,nextId:5,seeded:[],lists:[{id:1,name:'Heimat',entries:[{id:2,text:'{nurwenn:heimatort=kanada}Passend'},{id:3,text:'Fallback'}]}]}));
  assert.equal(K.idbDraw('Heimat',m,{person:roster[0]}).text,'Fallback');
  assert.equal(K.idbDraw('Heimat',m,{person:roster[1]}).text,'Passend');
  assert.equal(K.idbDraw('Heimat',m).text,'Fallback');
});
