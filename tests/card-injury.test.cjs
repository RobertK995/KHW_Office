const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {test} = require('node:test');

function fixture() {
  const values = new Map(), K = {views:{}, NAV:[]};
  const ctx=vm.createContext({window:{KHW:K,addEventListener(){}},document:{addEventListener(){}},localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}});
  for(const name of ['core','store','rules/config','rules/show','hype','model','injuries']) vm.runInContext(fs.readFileSync(__dirname+'/../app/js/'+name+'.js','utf8'),ctx);
  const data = JSON.parse(fs.readFileSync(__dirname+'/../data/snapshot.json','utf8'));
  return {K,data};
}

test('current and future cards ignore imported and saved marks; old history remains unchanged',()=>{
  const {K,data}=fixture();
  let m=K.buildModel(data);
  const old=m.shows.find(s=>s.ended), due=m.dueShow, future=m.shows.find(s=>!s.ended&&s.key!==due.key);
  assert.ok(due.matches.some(mt=>K.participants(mt).includes('Bones')));
  assert.ok(due.matches.every(mt=>Object.keys(mt.marks).length===0));
  const row=()=>({type:'Promo',extra:'Bones',stars:3,marks:{extra:'#ff0000'}});
  K.store.update(st=>{st.shows[old.key]={matches:[row()],ended:true};st.shows[due.key]={matches:[row()]};st.shows[future.key]={matches:[row()]};st.wrestlers.Bones={unavailable:'',injury:''};});
  m=K.buildModel(data);
  assert.equal(m.show(old.key).matches[0].marks.extra,'#ff0000');
  for(const s of [m.show(due.key),m.show(future.key)]) {
    assert.equal(Object.keys(s.matches[0].marks).length,0);
    assert.equal(Object.keys(K.cardInjuryMarks(m,s.matches[0])).length,0);
    assert.equal(K.store.state.shows[s.key].matches[0].marks.extra,'#ff0000');
  }
});

test('real injury marks follow current wrestlers and teams, not unavailable status or cell colors',()=>{
  const {K,data}=fixture();
  K.store.update(st=>{st.wrestlers.Bones={injury:'',unavailable:'Tournee'};st.wrestlers['Hanibal Haas']={injury:'Prellung'};});
  let m=K.buildModel(data);
  const match={winner:'Bones',loser:'Hanibal Haas',extra:'Bones, Hanibal Haas',marks:{winner:'#ff0000'}};
  let marks=K.cardInjuryMarks(m,match);
  assert.equal(marks.winner,undefined); assert.equal(marks.loser,true); assert.equal(marks.extra,true);
  assert.equal(K.cardInjuryMarks(m,{extra:'Bones'}).extra,undefined);
  K.teamMembers=(_,n)=>n==='Fixture Team'?['Bones','Hanibal Haas']:[];
  assert.equal(K.cardInjuryMarks(m,{extra:'Fixture Team'}).extra,true);
  K.store.update(st=>{st.wrestlers['Hanibal Haas'].injury='';});
  m=K.buildModel(data);
  assert.equal(Object.keys(K.cardInjuryMarks(m,match)).length,0);
});
