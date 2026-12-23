const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');
function setup(c = {skillCost:100,minCost:10000,maxCost:25000,success:30,surprise:10}) {
  const groups = [
    {id:'g1', name:'G1', startOpen:true, contacts:[['a']]},
    {id:'g2', name:'G2', contacts:[['b'],['c'],['d']]},
    {id:'g3', name:'G3', country:'c2', contacts:[['e'],['f']]},
  ];
  const K = { conf:{defaults:()=>c,get:()=>c}, state:{},
    store:{state:{},update(){throw Error('Must not save');}},
    rand(){throw Error('Must not roll');}, esc:x=>String(x).replaceAll('<','&lt;'),
    fmt:x=>String(x),eur:x=>String(x),
    mapCatalog:{countries:[{id:'de',name:'D'},{id:'c2',name:'C2'}],
      countryGroups:id=>groups.filter(g=>(g.country||'de')===id)},
  };
  const ctx=vm.createContext({window:{KHW:K}});
  for(const name of ['rules/map','map-preview']) vm.runInContext(fs.readFileSync(__dirname+'/../app/js/'+name+'.js','utf8'),ctx);
  return {K,groups,c,P:K.mapPreview};
}
const close = (actual, expected)=>assert.ok(Math.abs(actual-expected)<1e-8, `${actual} ≠ ${expected}`);
test('actual deterministic prices, geometric stopping, final contact guarantee',()=>{
  const {K,groups,c,P}=setup(), a=P.area({},groups[1],c);
  const total=groups[1].contacts.reduce((x,[id])=>x+K.mapRules.quote(groups[1],id,c).cost,0);
  close(a.direct.attempts,1+.7+.49); close(a.withQuest.attempts,1+.6+.36);
  close(a.direct.money,total/3*(1+.7+.49));
  assert.equal(a.direct.maxMoney,total); close(a.direct.skill,219);
  const state={map:{g2:{attempts:[{contact:'b',outcome:'failure'},{contact:'c',outcome:'failure'}]}}};
  const b=P.area(state,groups[1],c); assert.equal(b.next.success,100);
  assert.equal(b.direct.attempts,1);
  assert.equal(b.direct.money,K.mapRules.quote(groups[1],'d',c).cost);
});
test('existing quests cost nothing if fulfilled; locked countries included and open groups cost zero',()=>{
  const {K,groups,c,P}=setup();
  const state={map:{g2:{attempts:[{contact:'b',outcome:'surprise'}]}}};
  const before=JSON.stringify(state); const list=P.forecast(state,K.mapCatalog,c);
  assert.equal(list[0].areas[0].direct.money,0);
  const g2=list[0].areas[1]; assert.equal(g2.pending,true);
  assert.equal(g2.withQuest.money,0); close(g2.direct.attempts,1.7);
  assert.equal(list[1].accessible,false);
  assert.ok(list[1].direct.money>0);
  assert.equal(JSON.stringify(state),before);
  K.store.state=state;
  assert.match(K.rulePreview.map(),/Expansionsvorschau/);
  assert.match(K.rulePreview.map(),/Quest offen/);
  assert.equal(JSON.stringify(state),before);
});
test('100% success or 0% success have bounded correct costs',()=>{
  const {K,groups,P,c}=setup(), g=groups[1];
  const yes=P.area({},g,{...c,success:100,surprise:0});
  assert.equal(yes.direct.attempts,1); assert.equal(yes.direct.maxSkill,100);
  const no=P.area({},g,{...c,success:0,surprise:0});
  assert.equal(no.direct.attempts,3); assert.equal(no.direct.skill,300);
  close(no.direct.money,no.direct.maxMoney);
});
