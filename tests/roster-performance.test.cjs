const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
function fixture(){
  const values=new Map(), listeners={}, K={views:{},NAV:[]};
  const ctx=vm.createContext({window:{KHW:K,addEventListener(){}},document:{addEventListener:(type,fn)=>(listeners[type]??=[]).push(fn)},localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}});
  for(const n of ['core','store','rules/config','rules/momentum','rules/contract','rules/show','hype','model','roster-lifecycle','views'])vm.runInContext(fs.readFileSync(__dirname+'/../app/js/'+n+'.js','utf8'),ctx);
  const data=JSON.parse(fs.readFileSync(__dirname+'/../data/snapshot.json','utf8'));
  K.model=K.buildModel(data); K.state={rf:{q:''}}; K.admin={on:true};
  let builds=0,renders=0;
  K.rebuild=()=>{builds++; K.model=K.buildModel(data);};
  K.render=()=>{renders++;K.renderView('roster',K.model,K.state);};
  return {K,data,calls:()=>[builds,renders],change:(key,name,value)=>{const el={dataset:{[key]:name},value,defaultValue:'',validity:{}};for(const fn of listeners.change)fn({target:el});return el;}};
}
test('inline age, hometown and momentum persist without rebuilding the game or table',()=>{
  const {K,data,calls,change}=fixture(), original=K.model, w=original.roster.find(w=>!w.contracted);
  assert.notEqual(w.momentum,65);
  change('wage',w.name,'32');change('whome',w.name,'Köln');change('wmomentum',w.name,'65');
  assert.equal(K.model,original);assert.deepEqual(calls(),[0,0]);assert.equal(w.age,32);assert.equal(w.hometown,'Köln');assert.equal(w.momentum,65);
  const reload=K.buildModel(data).byName.get(w.name);
  for(const k of ['age','ageBase','ageYear','hometown','hometownSource','momentum','momentumTrend'])assert.equal(reload[k],w[k],k);
  assert.deepEqual(reload.momentumHistory,w.momentumHistory);
  assert.equal(K.store.state.wrestlers[w.name].age,32);
});
test('editing the sorted column or a searched hometown refreshes the table only, with validated values',()=>{
  const {K,calls,change}=fixture(), w=K.model.roster[0];
  K.state.rsort='age';change('wage',w.name,'34');assert.deepEqual(calls(),[0,1]);
  K.state.rf.q='Köln';change('whome',w.name,'Köln');assert.deepEqual(calls(),[0,2]);
  K.state.rsort='momentum';change('wmomentum',w.name,'-22');assert.deepEqual(calls(),[0,3]);
  assert.match(K.views.roster.frame.head,/Datenpflege|Wrestler aufnehmen/);
  K.toast=()=>{};change('wmomentum',w.name,'101');assert.equal(w.momentum,-22);assert.deepEqual(calls(),[0,3]);
});
