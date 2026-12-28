const assert=require('node:assert/strict');
const fs=require('node:fs');
const {test}=require('node:test');
const vm=require('node:vm');
function setup(){
  const K={views:{},ui:{icon:String},afterRender:[]};
  const ctx=vm.createContext({window:{KHW:K},document:{addEventListener(){}},URL});
  for(const name of ['core','rosterpflege'])vm.runInContext(fs.readFileSync(__dirname+'/../app/js/'+name+'.js','utf8'),ctx);
  return K;
}
test('temporary care tool only writes accepted fields and never overwrites existing image URLs',()=>{
  const K=setup(),C=K.rosterCare, w={name:'Test',age:null,image:'',gimmick:'Keep',elo:1000};
  assert.equal(C.missingAge(w),true);assert.equal(C.missingImage(w),true);
  const c={url:'https://example.test/a.jpg',source:'https://example.test/info',license:'CC-BY',credit:'Author',licenseUrl:'https://example.test/license'};
  const patch=C.patchFor(w,{age:null,image:''},'34',c.url,c);
  assert.equal(JSON.stringify(patch),JSON.stringify({age:34,image:c.url,imageSource:c.source,imageLicense:c.license,imageLicenseUrl:c.licenseUrl,imageCredit:c.credit}));
  assert.equal(w.age,null);
  assert.throws(()=>C.patchFor({...w,age:30},{age:null,image:''},'34','',null),/inzwischen/);
  assert.throws(()=>C.patchFor({...w,image:c.url},{age:null,image:''},'34',c.url,c),/nicht überschrieben/);
  assert.throws(()=>C.patchFor(w,{age:null,image:''},'34','javascript:alert(1)',null),/HTTPS/);
  assert.throws(()=>C.patchFor(w,{age:null,image:''},'26.5','',null),/ganzzahliges Alter/);
  assert.equal(JSON.stringify(C.patchFor({...w,age:34,image:c.url},{age:34,image:c.url},'35','',null)),JSON.stringify({age:35}));
  assert.equal(JSON.stringify(C.patchFor({...w,age:34,image:c.url},{age:34,image:c.url},'34','',null)),'{}');
});
test('page displays only open records and refuses a picture change for already populated URLs',()=>{
  const K=setup(),roster=[{name:'A',age:30,hometown:'Köln',image:'https://example.test/keep.jpg'},{name:'B',age:null,image:'https://example.test/keep.jpg'},{name:'C',age:33,image:''}];
  const html=K.views.rosterpflege.render({roster,byName:new Map(roster.map(w=>[w.name,w]))});
  assert.equal(K.views.rosterpflege.adminOnly,true);
  assert.doesNotMatch(html,/data-rp-person="A"/);
  assert.match(html,/data-rp-person="B"/);
  assert.match(html,/data-rp-person="C"/);
  assert.match(html,/Bild-URL ist bereits vorhanden/);
  assert.doesNotMatch(html,/id="rp-image"/);
});

test('yearly age is anchored without writes and hometown changes preserve other fields',()=>{
  const K=setup(),C=K.rosterCare;
  assert.equal(K.ageAtYear(31,4,4),31);
  assert.equal(K.ageAtYear(31,4,5),32);
  assert.equal(K.ageAtYear(31,4,5),32);
  assert.equal(K.ageAtYear(31,4,6),33);
  assert.equal(K.ageAtYear(null,4,5),null);
  assert.equal(K.ageAtYear(36,5,6),37);
  const w={age:31,ageYear:4,hometown:'',image:'https://example.test/keep.jpg'};
  const base={age:31,year:4,hometown:'',image:w.image};
  const patch=C.patchFor(w,base,'32','',null,{year:4,hometownText:'Köln, Deutschland',homeSuggestion:'Köln, Deutschland',homeSource:'https://example.test/source',homeInfo:'Geburtsort'});
  assert.equal(JSON.stringify(patch),JSON.stringify({age:32,ageYear:4,hometown:'Köln, Deutschland',hometownSource:'https://example.test/source',hometownInfo:'Geburtsort'}));
  assert.throws(()=>C.patchFor(w,base,'32','',null,{year:5}),/Spieljahr/);
  assert.throws(()=>C.patchFor({...w,hometown:'Bonn'},base,'31','',null,{year:4,hometownText:'Köln'}),/Heimatort wurde inzwischen/);
  assert.equal(JSON.stringify(C.patchFor(w,base,'31','',null,{year:4,hometownText:'Düsseldorf',homeSuggestion:'Köln',homeSource:'https://example.test/source'})),JSON.stringify({hometown:'Düsseldorf',hometownSource:'',hometownInfo:''}));
});
