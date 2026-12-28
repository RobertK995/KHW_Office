const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const src=fs.readFileSync(path.join(__dirname,'../app/js/roster-lookup.js'),'utf8');
const item=id=>({id});
const time=(year,month=1,day=1,precision=11)=>({time:`+${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}T00:00:00Z`,precision,calendarmodel:'http://www.wikidata.org/entity/Q1985727'});
const snak=value=>({rank:'normal',mainsnak:{snaktype:'value',datavalue:{value}}});
function entity(id='Q100',extra={}) {
  const values={P31:[item('Q5')],P106:[item('Q13474373')],P569:[time(1980,12,30)],P18:['Demo.jpg'],...extra};
  return {id,labels:{en:{value:'Demo Wrestler'}},descriptions:{en:{value:'Canadian professional wrestler'}},claims:Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v.map(snak)]))};
}
const page=(title='Demo Wrestler',extract='Demo Wrestler (born December 30, 1980) is a Canadian professional wrestler.',id='Q100')=>({title,pageprops:{wikibase_item:id,'wikibase-shortdesc':'Canadian professional wrestler'},extract});
const photo=(name,ext={})=>({title:'File:'+name,index:1,imageinfo:[{mime:'image/jpeg',width:600,height:900,url:'https://upload.wikimedia.org/wikipedia/commons/'+encodeURIComponent(name),thumburl:'https://thumb.wikimedia.org/wikipedia/commons/thumb/'+encodeURIComponent(name)+'?utm_source=commons',descriptionurl:'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(name),extmetadata:{LicenseShortName:{value:'CC BY-SA 4.0'},LicenseUrl:{value:'http://creativecommons.org/licenses/by-sa/4.0'},Artist:{value:'<a href="https://invalid.test">Photographer &amp; Friend</a>'}},...ext}]});
function moduleFor(handler,now='2026-12-28T12:00:00Z',rnd=.5) {
  const K={},calls=[];
  const FixtureDate=class extends Date { constructor(...args){super(...(args.length?args:[now]));} };
  const fetch=async(url,opt)=>{
    const u=new URL(url);calls.push({u,opt});
    assert.equal(u.searchParams.get('origin'),'*');
    assert.equal(opt.credentials,'omit');
    const data=await handler(u,opt);
    return {ok:data.status!==403,status:data.status||200,json:async()=>data};
  };
  vm.runInNewContext(src,{window:{KHW:K},fetch,URL,URLSearchParams,AbortController,setTimeout,clearTimeout,Date:FixtureDate,Math:Object.assign(Object.create(Math),{random:()=>rnd})});
  return {lookup:K.rosterLookup.lookup,calculate:K.rosterLookup.calculateAge,calls};
}
const mock=(p,e,files=[])=>u=>{
  if(u.hostname==='en.wikipedia.org')return {query:{pages:[p]}};
  if(u.hostname==='www.wikidata.org')return {entities:{[e.id]:e}};
  if(u.hostname==='commons.wikimedia.org')return {query:{pages:u.searchParams.has('titles')?[files[0]].filter(Boolean):files}};
  throw Error('unexpected endpoint');
};
test('active age ±4 uses birthday and inclusive random bounds; no lookup when nothing missing',async()=>{
  const {lookup,calculate,calls}=moduleFor(()=>{throw Error('should not fetch')});
  const birth={year:1980,month:12,day:30},now=new Date('2026-12-28T12:00:00Z');
  assert.equal(calculate({birth,status:'active'},now,()=>0).age,41);
  assert.equal(calculate({birth,status:'active'},now,()=>.9999).age,49);
  assert.equal(calculate({},now,()=>0).age,21);
  assert.equal(calculate({},now,()=>.9999).age,39);
  const empty=await lookup('Demo Wrestler',{images:false,age:false});
  assert.equal(empty.age,null);assert.equal(empty.images.length,0);assert.equal(calls.length,0);
});
test('age-only lookup avoids Commons; active age precise even when retired from another sport',async()=>{
  const {lookup,calls}=moduleFor(mock(page('Demo Wrestler','Demo Wrestler (born December 30, 1980) is a retired mixed martial artist and professional wrestler.'),entity()));
  const r=await lookup('Demo Wrestler',{age:true,images:false});
  assert.equal(r.age,45);assert.match(r.ageInfo,/^Aktiv/);assert.equal(r.images.length,0);
  assert.equal(calls.some(x=>x.u.hostname==='commons.wikimedia.org'),false);
});
test('retired nationalities and deceased career peak distinguish real age from estimate',async()=>{
  for(const bio of ['is a retired Canadian professional wrestler.','is an American retired professional wrestler.','is a former German professional wrestler.']){
    const {lookup}=moduleFor(mock(page('Demo Wrestler','Demo Wrestler (born December 30, 1980) '+bio),entity('Q100',{P2031:[time(2000,1,1,9)],P2032:[time(2020,1,1,9)]})));
    const r=await lookup('Demo Wrestler',{age:true});assert.equal(r.age,30);assert.match(r.ageInfo,/^Prime-Schätzung/);
  }
  const {lookup}=moduleFor(mock(page('Demo Wrestler','Demo Wrestler (December 30, 1980 – December 31, 2019) was a Canadian professional wrestler.\nHe was at the peak of his career as a face during 2015–2017.'),entity('Q100',{P570:[time(2019,12,31)],P2031:[time(1998,1,1,9)]})));
  const r=await lookup('Demo Wrestler',{age:true});assert.equal(r.age,36);assert.match(r.ageInfo,/verstorben.*Karrierehoch 2015–2017/);
});
test('Wikidata unavailability can use exact birth/death dates from confirmed English article',async()=>{
  const {lookup}=moduleFor(u=>u.hostname==='en.wikipedia.org'?{query:{pages:[page('Demo Wrestler','Demo Wrestler (December 30, 1980 – December 31, 2006) was a Canadian professional wrestler.')]}}:{status:403});
  const r=await lookup('Demo Wrestler',{age:true});assert.equal(r.age,26);assert.match(r.ageInfo,/verstorben/);assert.match(r.warning,/Wikidata/);
});
test('unknown, fuzzy, ambiguous and network failure do not attach someone else’s portrait',async()=>{
  const {lookup,calls}=moduleFor(u=>{
    if(u.hostname==='en.wikipedia.org')return {query:{pages:[]}};
    if(u.searchParams.get('action')==='wbsearchentities')return {search:[{id:'Q100',label:'Demo Wrestler',description:'Canadian professional wrestler',match:{text:'Demo Wrestler'}}]};
    throw Error('unexpected person was requested');
  });
  const a=await lookup('Unrelated Name',{age:true,images:true});assert.equal(a.age,30);assert.equal(a.match,null);assert.equal(a.images.length,0);assert.match(a.warning,/Kein eindeutiger/);
  assert.equal(calls.length,2);
  const b=moduleFor(()=>({status:403}));
  const failed=await b.lookup('Private Name',{age:true,images:true});assert.equal(failed.age,30);assert.match(failed.warning,/nicht erreichbar/);assert.equal(failed.images.length,0);
  const e=entity(),e2=entity('Q101');
  const multi=moduleFor(u=>u.hostname==='en.wikipedia.org'?{query:{pages:[page(),page('Demo Wrestler (wrestler)',undefined,'Q101')]}}:{entities:{Q100:e,Q101:e2}});
  const r=await multi.lookup('Demo Wrestler',{images:true,age:true});assert.equal(r.match,null);assert.equal(r.images.length,0);assert.match(r.warning,/Mehrere Wrestler/);
});
test('image candidates include source, direct lightweight HTTPS thumbnail, author and free licence only',async()=>{
  const files=[
    photo('Demo.jpg'),photo('Demo.jpg'),photo('Demo logo.jpg'),photo('Demo 2.jpg',{extmetadata:{LicenseShortName:{value:'CC BY-NC 4.0'}}}),
    photo('Demo unsafe.jpg',{url:'javascript:alert(1)'}),photo('Demo Wrestler 3.jpg'),photo('Demo Wrestler 4.jpg'),photo('Demo Wrestler 5.jpg')];
  const {lookup}=moduleFor(mock(page(),entity(),files));
  const r=await lookup('Demo Wrestler',{images:true,age:false});
  assert.equal(r.age,null);assert.equal(r.images.length,3);assert.equal(new Set(r.images.map(x=>x.source)).size,3);
  assert.match(r.images[0].url,/^https:\/\/thumb.wikimedia.org\//);assert.doesNotMatch(r.images[0].url,/utm_/);
  assert.equal(r.images[0].licenseUrl,'https://creativecommons.org/licenses/by-sa/4.0');
  assert.equal(r.images[0].credit,'Photographer & Friend');assert.equal(r.images.some(x=>/unsafe|logo|Demo 2/.test(x.title)),false);
});
test('cancellation stops before issuing requests',async()=>{
  const {lookup,calls}=moduleFor(()=>{throw Error('unexpected fetch')});
  const controller=new AbortController();controller.abort();
  await assert.rejects(lookup('Demo Wrestler',{age:true,images:true,signal:controller.signal}),{name:'AbortError'});
  assert.equal(calls.length,0);
});
test('hometown-only looks up one billed-from entry, decodes spaces/references, never fetches photos',async()=>{
  const {lookup,calls}=moduleFor(u=>{
    if(u.hostname==='en.wikipedia.org'){
      if(u.searchParams.get('action')==='parse')return {parse:{text:'<table><tr><th>Professional wrestling career</th></tr><tr><th scope="row">Billed&#160;from</th><td><a>Pensacola</a>, Florida<sup class="reference">&#91;4&#93;</sup></td></tr></table><img src="https://invalid.test/img.jpg">' }};
      return {query:{pages:[page()]}};
    }
    if(u.hostname==='www.wikidata.org')return {entities:{Q100:entity()}};
    throw Error('unrequested photo fetch');
  });
  const r=await lookup('Demo Wrestler',{hometown:true});
  assert.equal(r.hometown,'Pensacola, Florida');assert.match(r.hometownInfo,/Billed from/);
  assert.match(r.hometownSource,/en.wikipedia.org/);assert.equal(r.age,null);assert.equal(r.images.length,0);
  assert.equal(calls.length,3);assert.equal(calls.some(x=>x.u.hostname==='commons.wikimedia.org'),false);
});
test('ambiguous wrestling hometown falls back to one explicitly labelled Wikidata birthplace; no fake missing place',async()=>{
  const make=extras=>moduleFor(u=>{
    if(u.hostname==='en.wikipedia.org'){
      if(u.searchParams.get('action')==='parse')return {parse:{text:'<tr><th>Billed&#xA0;from</th><td>Berlin<br>Madrid</td></tr>'}};
      return {query:{pages:[page()]}};
    }
    if(u.hostname==='www.wikidata.org'){
      if(u.searchParams.get('ids')==='Q201')return {entities:{Q201:{labels:{de:{value:'Köln'},en:{value:'Cologne'}}}}};
      return {entities:{Q100:entity('Q100',extras)}};
    }
    throw Error('unrequested image fetch');
  });
  const single=make({P19:[item('Q201')]});
  const found=await single.lookup('Demo Wrestler',{hometown:true});
  assert.equal(found.hometown,'Köln');assert.match(found.hometownInfo,/^Geburtsort/);assert.match(found.hometownSource,/wikidata.org\/wiki\/Q100$/);
  for(const extras of [{},{P19:[item('Q201'),item('Q202')]}]){
    const x=make(extras);const r=await x.lookup('Demo Wrestler',{hometown:true});
    assert.equal(r.hometown,null);assert.match(r.hometownInfo,/manuell/);assert.equal(x.calls.length,3);
  }
  const ageOnly=make({P19:[item('Q201')]});
  const a=await ageOnly.lookup('Demo Wrestler',{age:true});assert.equal(a.hometown,null);
  assert.equal(ageOnly.calls.some(x=>x.u.searchParams.get('action')==='parse'),false);
});
