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
  for(const name of ['core','rules/config','rules/momentum','rules/contract','rules/show','rules/map','map-data','map-expansion-data','map','map-venues','rules/venue-rental','idb','inbox'])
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

test('momentum filter, signed value, label, ranges and aliases coexist with existing variables',()=>{
  const {K,m,roster,storage}=fixture();
  // No momentum module needed to resolve old expressions. New selection uses fixed bands.
  roster[0].momentum=60;roster[1].momentum=19;roster[2].momentum=-20;roster[3].momentum=-60;roster[4].momentum=20;
  K.momentum={signed:v=>v>0?'+'+v:String(v),label:v=>v>=60?'Aktuell im Hype':v<=-60?'In Vergessenheit geraten':'Neutral'};
  assert.equal(K.idbResolve('{a=wrestler:momentum=hype} ({a.momentum}, {a.momentumstufe})',m),'Last (+60, Aktuell im Hype)');
  assert.equal(K.idbResolve('{wrestler:momentum=vergessen}',m),'Expired');
  assert.equal(K.idbResolve('{wrestler:momentum=neutral}',m),'Next');
  assert.equal(K.idbResolve('{wrestler:momentum=abkuehlend}',m),'Long');
  assert.equal(K.idbResolve('{wrestler:momentummin=20;momentummax=59}',m),'Once');
  assert.equal(K.idbResolve('{wrestler:momentummax=-60}',m),'Expired');
  assert.equal(K.idbResolve('{person:feld=momentum}',m,{person:roster[4]}),'+20');
  assert.equal(K.idbResolve('{wrestler:vertragsstatus=letzter Monat}',m),'Last');
  storage.set('khw.idb',JSON.stringify({cleanup1:true,nextId:5,seeded:[],lists:[{id:1,name:'Momentum',entries:[{id:2,text:'{nurwenn:momentum=hype}Heiß'},{id:3,text:'{wrestler:momentum=vergessen;show=TryOut}'},{id:4,text:'Fallback'}]}]}));
  assert.equal(K.idbDraw('Momentum',m,{person:roster[0]}).text,'Heiß');
  assert.equal(K.idbDraw('Momentum',m,{person:roster[1]}).text,'Fallback');
  assert.equal(K.idbDraw('Momentum',m).text,'Fallback');
});

test('kader events really signed, promotion history and release can be filtered by recent game weeks and reused safely',()=>{
  const {K,m,state,storage}=fixture();
  state.contracts=[{person:'Last',duration:3,show:'Lucky7',price:10000,signedWeek:47,extended:false,endMonth:'März',promotionFrom:'Indie',promotionTo:'KHW'},
    {person:'Next',duration:2,show:'TryOut',price:20000,signedWeek:46,extended:true,endMonth:'Februar'},
    {person:'Once',duration:'Einmalig',show:'Lucky7',price:500,signedWeek:45},
    {person:'None',duration:1,show:'TryOut',price:300,signedWeek:30},
    {person:'Unknown',duration:3,show:'Lucky7',price:200,signedWeek:47}];
  state.wrestlers={Expired:{promotionHistory:[{week:47,from:'KHW',to:'Indie',reason:'entlassung'}]},Long:{promotionHistory:[{week:46,from:'Indie',to:'AEW',reason:'wechsel'}]}};
  assert.equal(K.idbResolve('{e=kaderEreignis:art=neuvertrag;wochen=1} unterschreibt bei {e.promotion} für {e.gehalt}',m),`Last unterschreibt bei KHW für ${K.eur(10000)}`);
  assert.equal(K.idbResolve('{kaderEreignis:art=verlaengerung;wochen=2}',m),'Next');
  assert.equal(K.idbResolve('{kaderEreignis:art=einmalig;wochen=4}',m),'Once');
  assert.equal(K.idbResolve('{e=kaderEreignis:art=entlassung} wechselt von {e.promotionvorher} zu {e.promotion}',m),'Expired wechselt von KHW zu Indie');
  assert.equal(K.idbResolve('{kaderEreignis:art=promotionwechsel;wochen=1;feld=promotion}',m),'Indie');
  assert.equal(K.idbResolve('{kaderEreignis:art=verlaengerung;wochen=1}',m),'[kein passendes Kaderereignis]');
  storage.set('khw.idb',JSON.stringify({cleanup1:true,nextId:4,seeded:[],lists:[{id:1,name:'Ereignis',entries:[{id:2,text:'{e=kaderEreignis:art=entlassung} {e.gehalt}'},{id:3,text:'Fallback'}]}]}));
  assert.equal(K.idbDraw('Ereignis',m).text,'Fallback');
  assert.equal(K.idbResolve('{vertrag:feld=gehalt}',m,{contract:{price:100}}),'100');
});

function linkedInbox(storage,sources,topics,kind='mail'){
  storage.set('khw.idb',JSON.stringify({cleanup1:true,nextId:100,seeded:[],combos:[{id:'x',kind,name:'Test',weight:1}],links:{'inbox.combo.x.a':[1],'inbox.combo.x.b':[2]},lists:[{id:1,name:'Absender',entries:sources.map((text,i)=>({id:10+i,text}))},{id:2,name:'Themen',entries:topics.map((text,i)=>({id:40+i,text}))}]}));
}
function plan(m,who='Last, Sponsor Müller'){
  m.curWeek=(m.curDate.year*12+m.curDate.month)*4+m.curDate.week-1;
  return {id:'plan',kind:'meet',origin:'own',status:'open',who,title:'Geplantes Gespräch',people:['Last'],place:'Büro',plan:{showKey:'b',text:'Über eine neue Story sprechen'},turns:[]};
}
function packageDeal(state,venue,id='d',extra={}){state.venueRentals.deals[id]={id,mode:'bundle',venue,hallName:'Rheinring',count:3,price:200,...extra};}

test('empty Hallenbestand skips, free/reserved/used stay distinct and aliases refer to the same signed package',()=>{
  const {K,m,state,storage,venue}=fixture();
  storage.set('khw.idb',JSON.stringify({cleanup1:true,nextId:10,seeded:[],lists:[{id:1,name:'Paket',entries:[{id:2,text:'{h=hallenbestand} · {h.frei}'},{id:3,text:'Fallback'}]}]}));
  assert.equal(K.idbDraw('Paket',m).text,'Fallback');
  packageDeal(state,venue);state.shows.a={};state.venueRentals.claims.a={dealId:'d',used:false};
  assert.equal(K.idbResolve('{h=hallenbestand} · {h.frei}/{h.nutzungen} · {h.reserviert}',m),'Rheinring · 2/3 · 1');
  state.shows.b={};state.shows.c={};state.venueRentals.claims.b={dealId:'d',used:true};state.venueRentals.claims.c={dealId:'d',used:true};
  assert.equal(K.idbDraw('Paket',m).text,'Fallback');
  assert.equal(K.idbResolve('{hallenbestand:status=belegt;feld=reserviert}',m),'1');
  assert.equal(K.idbResolve('{hallenbestand:status=aufgebraucht}',m),'[kein passendes Hallenpaket]');
  state.venueRentals.claims.a.used=true;
  assert.equal(K.idbResolve('{e=hallenbestand:status=aufgebraucht} in {e.stadt} · {e.frei} frei, {e.verbraucht} genutzt',m),'Rheinring in Köln · 0 frei, 3 genutzt');
  const sender=K.idbSenderContext(m,'Rheinring (Leitung)','mail');
  assert.equal(K.idbResolve('{absenderHallenbestand:status=aufgebraucht;feld=halle}',m,{sender}),'Rheinring');
  packageDeal(state,{...venue,cityId:'other',stadt:'Berlin'},'second');
  assert.equal(K.idbResolve('{absenderHallenbestand:status=alle}',m,{sender}),'[kein Hallenpaket des Absenders]');
  assert.equal(K.idbResolve('{absenderHallenbestand:status=alle;feld=stadt}',m,{sender:K.idbSenderContext(m,'Berlin · Rheinring','mail')}),'Berlin');
});

test('appointments use only actual own future, due, and completed entries, without starting or creating anything',()=>{
  const {K,m,state,storage}=fixture();
  const p=plan(m);state.inbox=[{...p,id:'missing',plan:{...p.plan,showKey:'deleted'}},{...p,id:'auto',origin:'auto'}];
  storage.set('khw.idb',JSON.stringify({cleanup1:true,nextId:5,seeded:[],lists:[{id:1,name:'Termine',entries:[{id:2,text:'{termin}'},{id:3,text:'Fallback'}]}]}));
  assert.equal(K.idbDraw('Termine',m).text,'Fallback');
  state.inbox.push(p);const before=JSON.stringify(state);
  assert.equal(K.idbResolve('{t=termin} · {t.teilnehmer} · {t.ort}',m),'Geplantes Gespräch · Last, Sponsor Müller · Büro');
  assert.match(K.idbResolve('{termin:feld=datum}',m),/Dezember.*Woche 3/);
  assert.equal(K.idbResolve('{absenderTermin:feld=thema}',m,{sender:K.idbSenderContext(m,'Sponsor Müller','mail')}),'Über eine neue Story sprechen');
  assert.equal(K.idbResolve('{absenderTermin}',m,{sender:K.idbSenderContext(m,'Next','mail')}),'[kein Termin mit dem Absender]');
  assert.equal(JSON.stringify(state),before);
  state.inbox.push({id:'done',kind:'meet',origin:'own',status:'done',who:'Next',title:'Früheres Gespräch',place:'Backstage',created:m.curWeek-1,turns:[{who:'us',text:'Anlass'},{who:'ki',text:'Antwort'}]});
  state.inbox.push({id:'unstarted',kind:'meet',origin:'own',status:'done',who:'Next',title:'Nicht begonnen',created:m.curWeek-1,turns:[]});
  assert.equal(K.idbResolve('{t=termin:status=abgeschlossen} · {t.ergebnis}',m),'Früheres Gespräch · Antwort');
  m.shows=m.shows.filter(s=>s.key!=='b');m.show=k=>m.shows.find(s=>s.key===k);
  assert.equal(K.idbDraw('Termine',m).text,'Fallback');
});

test('open threads use active concrete contracts, last available hall credits and upcoming own meetings; no data means skip',()=>{
  const {K,m,state,venue,roster,storage}=fixture();state.inbox=[plan(m)];packageDeal(state,venue);state.venueRentals.claims.a={dealId:'d',used:true};state.venueRentals.claims.b={dealId:'d',used:true};
  assert.equal(K.idbResolve('{f=offeneFaeden:art=vertrag} · {f.restmonate}',m),'Last · 1');
  assert.equal(K.idbResolve('{f=offeneFaeden:art=halle} · {f.frei}',m),'Rheinring · 1');
  assert.equal(K.idbResolve('{offeneFaeden:art=termin;feld=teilnehmer}',m),'Last, Sponsor Müller');
  assert.equal(K.idbResolve('{absenderOffeneFaeden:art=vertrag;feld=person}',m,{sender:K.idbSenderContext(m,'Next','mail')}),'Next');
  assert.equal(K.idbResolve('{absenderOffeneFaeden:art=vertrag}',m,{sender:K.idbSenderContext(m,'Sponsor Müller','mail')}),'[kein offener Faden des Absenders]');
  state.inbox=[];state.venueRentals.deals={};roster.forEach(w=>w.contractEndAbs=null);
  storage.set('khw.idb',JSON.stringify({cleanup1:true,nextId:5,seeded:[],lists:[{id:1,name:'Fäden',entries:[{id:2,text:'{offeneFaeden}'},{id:3,text:'Fallback'}]}]}));
  assert.equal(K.idbDraw('Fäden',m).text,'Fallback');
});

test('optional sender coupling preserves generic draws, retries incompatible senders and never borrows a wrestler role',()=>{
  const {K,m,roster,storage}=fixture();roster[0].momentum=65;roster[0].promotion='KHW';
  linkedInbox(storage,['Sponsor Müller','Last (Hallo)'],['{nurwennAbsender:momentum=hype}{absender:feld=name} ist {absender:feld=momentum}']);
  const res=K.inbox.drawCombo('mail',m);assert.equal(res.a,'Last (Hallo)');assert.equal(res.b,'Last ist +65');
  assert.equal(K.inbox.drawCombo('news',m),null);
  assert.equal(K.idbResolve('{absender:feld=momentum}',m,{sender:K.idbSenderContext(m,'Last Fanclub','mail')}),'[keine passende Absenderangabe]');
  assert.equal(K.idbResolve('{absender:feld=name}',m,{sender:K.idbSenderContext(m,'Sponsor Müller','mail')}),'Sponsor Müller');
  assert.equal(K.idbResolve('{wrestler:vertragsstatus=letzter Monat}',m,{sender:K.idbSenderContext(m,'Last','mail')}),'Last');
});

test('generic themes still work with non-wrestlers; all incompatible combinations return no item',()=>{
  const a=fixture();linkedInbox(a.storage,['Journalist'],['Generisches Thema']);assert.equal(a.K.inbox.drawCombo('mail',a.m).b,'Generisches Thema');
  const b=fixture();linkedInbox(b.storage,['Journalist'],['{absender:feld=momentum}','{hallenbestand}','{termin}']);assert.equal(b.K.inbox.drawCombo('mail',b.m),null);
  const c=fixture();linkedInbox(c.storage,['Journalist'],['{absender:feld=name} fragt nach der Show'],'news');assert.equal(c.K.inbox.drawCombo('news',c.m).b,'Journalist fragt nach der Show');
});

test('three editor tabs separate variable contexts; five momentum tiers only, old numeric bounds still resolve',()=>{
  const {K,m,storage,roster}=fixture();roster[0].momentum=65;
  storage.set('khw.idb',JSON.stringify({cleanup1:true,nextId:5,seeded:[],lists:[{id:1,name:'Test',entries:[{id:2,text:'{wrestler}'}]}]}));
  K.state={idbList:1,idbEntry:2,idbVarTab:'allgemein',idbFunc:'wrestler'};
  const render=()=>K.views.idb.render(m,K.state);
  const general=render();assert.match(general,/Allgemein/);assert.match(general,/Bezug auf Absender/);assert.match(general,/Hallenbestand/);assert.doesNotMatch(general,/data-idb="func" data-id="absender"/);assert.doesNotMatch(general,/data-p="momentummin"/);assert.match(general,/data-p="momentum"/);assert.doesNotMatch(general,/value="wie Person"/);
  K.state.idbVarTab='vertrag';K.state.idbFunc='wrestler';const contract=render();assert.match(contract,/data-id="person"/);assert.match(contract,/value="wie Person"/);
  K.state.idbVarTab='absender';K.state.idbFunc='absender';K.state.idbPreviewSender='Last';const sender=render();assert.match(sender,/data-idb="func" data-id="absender"/);assert.match(sender,/data-id="nurwennAbsender"/);assert.match(sender,/id="idb-preview-sender"/);assert.doesNotMatch(sender,/data-id="person"/);
  assert.equal(K.idbResolve('{wrestler:momentummin=60;momentummax=70}',m),'Last');
});

test('sender-specific event, age and appointment conditions remain tied to the exact person or explicit meeting group',()=>{
  const {K,m,state,roster,storage}=fixture();const p=plan(m);state.inbox=[p];
  state.contracts=[{person:'Last',duration:3,show:'Lucky7',price:100,signedWeek:m.curWeek},{person:'Next',duration:2,show:'TryOut',price:250,signedWeek:m.curWeek}];roster[0].age=30;roster[1].age=42;
  const last=K.idbSenderContext(m,'Last','mail'),next=K.idbSenderContext(m,'Next','mail');
  assert.equal(K.idbResolve('{e=absenderKaderereignis:art=neuvertrag} · {e.show}',m,{sender:next}),'Next · TryOut');
  assert.equal(K.idbResolve('{absenderTermin:feld=teilnehmer}',m,{sender:last}),'Last, Sponsor Müller');
  const group=K.idbSenderContext(m,'Last, Next','meet');assert.equal(K.idbResolve('{absender:feld=typ}',m,{sender:group}),'Mehrere Gesprächspartner');
  assert.equal(K.idbResolve('{absender:feld=momentum}',m,{sender:group}),'[keine passende Absenderangabe]');
  assert.equal(K.idbResolve('{absenderTermin:feld=ort}',m,{sender:group}),'Büro');
  storage.set('khw.idb',JSON.stringify({cleanup1:true,nextId:5,seeded:[],lists:[{id:1,name:'Alter',entries:[{id:2,text:'{nurwennAbsender:altermin=40}Älter'},{id:3,text:'Fallback'}]}]}));
  assert.equal(K.idbDraw('Alter',m,{sender:last}).text,'Fallback');assert.equal(K.idbDraw('Alter',m,{sender:next}).text,'Älter');
});

test('IDB preview finds a matching real sender and a non-persisted contract example from the rulebook',()=>{
  const {K,m,state,storage,roster}=fixture();
  roster[0].momentum=70;roster[0].gender='m';roster[0].status='Midcard';
  roster[1].momentum=-25;
  linkedInbox(storage,['Next','Last'],['{nurwennAbsender:momentum=hype}{absender:feld=name}']);
  const list=K.idbApi.lists().find(l=>l.name==='Themen');
  const before=JSON.stringify(state);
  const a=K.idbPreview('{nurwennAbsender:momentum=hype}{absender:feld=name} / {absender:feld=momentum}',m,{},list);
  assert.equal(a.skip,false);assert.equal(a.sender.name,'Last');assert.match(a.html,/Last/);assert.match(a.who,/Absender aus zugeordneter Liste: Last/);
  const wrong=K.idbPreview('{nurwennAbsender:momentum=hype}{absender}',m,{idbPreviewSender:'Next'},list);
  assert.equal(wrong.skip,true);
  const contract=K.idbPreview('{nurwenn:status=Midcard;show=TryOut}{person} {vertrag:feld=alternative}',m,{},list);
  assert.equal(contract.skip,false);assert.equal(contract.person.name,'Last');assert.equal(contract.show,'TryOut');
  assert.ok(contract.contract.altPrice>contract.contract.price);assert.match(contract.who,/Beispielvertrag/);
  assert.equal(JSON.stringify(state),before);
  state.offers={Last:{week:K.rules.contract.week(m),person:'Last',duration:3,show:'Lucky7',price:500,alt:{price:750}}};
  const real=K.idbPreview('{person} bekommt {vertrag:feld=alternative}',m,{idbPreviewPerson:'Last'},list);
  assert.equal(real.contract.altPrice,750);assert.match(real.who,/Aktuelles Angebot/);
  const noHall=K.idbPreview('{absenderHallenbestand}',m,{},list);
  assert.equal(noHall.skip,true);assert.match(noHall.html,/kein Hallenpaket/);
});

function oneTimeFixture(){
  const f=fixture(),{storage}=f;
  storage.set('khw.idb',JSON.stringify({cleanup1:true,nextId:50,seeded:[],combos:[],links:{test:[1]},lists:[
    {id:1,name:'Test',entries:[{id:2,text:'{h=hallenbestand} fehlt',once:true,onceId:'missing'},{id:3,text:'Einmaliger Satz mit {liste:name=Inner}',once:true,onceId:'outer'},{id:4,text:'Fallback'}]},
    {id:9,name:'Inner',entries:[{id:10,text:'innerer Eintrag',once:true,onceId:'inner'}]}
  ]}));
  return f;
}
function fakeLive(K,state,{fail=false}={}){
  K.cloud={on:true,ready:true,status:'verbunden',testMode:false,key:k=>k,changed:()=>{}};
  K.store.venueTransaction=async fn=>{
    const draft=JSON.parse(JSON.stringify(state)),result=fn(draft);
    if(fail)throw new Error('conflicting transaction');
    Object.assign(state,draft);return result;
  };
}
test('once-only draws are consumed atomically only on a connected successful persisted action; previews/offline/test do not consume',async()=>{
  const {K,state,m}=oneTimeFixture();
  assert.match(K.idbDraw('Test',m).text,/innerer Eintrag/);
  assert.equal(state.idbConsumed,undefined);
  K.idbCommit(st=>{st.saved=K.idbDrawSlot('test',m).text;});
  assert.equal(state.idbConsumed,undefined);
  fakeLive(K,state);K.cloud.testMode=true;K.cloud.status='test';
  K.idbCommit(st=>{st.test=K.idbDrawSlot('test',m).text;});
  assert.equal(state.idbConsumed,undefined);
  K.cloud.status='verbunden';K.cloud.testMode=false;
  assert.match(K.idbPreview('{liste:name=Test}',m).html,/Einmaliger Satz/);
  assert.equal(state.idbConsumed,undefined);
  fakeLive(K,state,{fail:true});
  await assert.rejects(K.idbCommit(st=>{st.saved=K.idbDrawSlot('test',m).text;}),/conflicting/);
  assert.equal(state.idbConsumed,undefined);
  fakeLive(K,state);
  await K.idbCommit(st=>{st.saved=K.idbDrawSlot('test',m).text;});
  assert.match(state.saved,/innerer Eintrag/);
  assert.deepEqual(Object.keys(state.idbConsumed).sort(),['inner','outer']);
  assert.equal(K.idbDrawSlot('test',m).text,'Fallback');
  assert.equal(K.idbDraw('Inner',m),null);
  assert.equal(K.idbApi.lists().find(l=>l.name==='Test').entries.length,2);
  assert.equal(state.idbConsumed.missing,undefined);
});

test('one-time nested candidate rollback, combination retry, and distinct generation IDs',async()=>{
  const {K,m,state,storage}=fixture();
  storage.set('khw.idb',JSON.stringify({cleanup1:true,nextId:60,seeded:[],combos:[{id:'x',kind:'mail',weight:1,name:'Test'}],links:{'inbox.combo.x.a':[1],'inbox.combo.x.b':[2]},lists:[
    {id:1,name:'Absender',entries:[{id:10,text:'Next',once:true,onceId:'rejected'},{id:11,text:'Last',once:true,onceId:'chosen'}]},
    {id:2,name:'Themen',entries:[{id:20,text:'{liste:name=Inner}{nurwennAbsender:name=Last}Bezug {absender}',once:true,onceId:'topic'}]},
    {id:3,name:'Inner',entries:[{id:30,text:'Thema: ',once:true,onceId:'nested'}]}
  ]}));
  fakeLive(K,state);
  await K.idbCommit(st=>{st.item=K.inbox.drawCombo('mail',m);});
  assert.equal(state.item.a,'Last');assert.match(state.item.b,/Bezug Last/);
  assert.deepEqual(Object.keys(state.idbConsumed).sort(),['chosen','nested','topic']);
  assert.equal(K.idbDraw('Absender',m).text,'Next');
  // A new one-time entry reusing the numeric ID is a different generation, not a consumed old entry.
  K.idbApi.reload();
  const data=JSON.parse(storage.get('khw.idb'));data.lists[0].entries=[{id:11,text:'Last',once:true,onceId:'fresh'}];
  storage.set('khw.idb',JSON.stringify(data));
  assert.equal(K.idbDraw('Absender',m).text,'Last');
});
