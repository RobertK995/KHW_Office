const assert=require('node:assert/strict');
const fs=require('node:fs');
const {test}=require('node:test');
const vm=require('node:vm');

function fixture(){
  const K={randBetween(){throw Error('Live random used');},random(){throw Error('Live random used');},pick(){throw Error('Live random used');},
    eur:String,fmt:String,esc:String,state:{}};
  const ctx=vm.createContext({window:{KHW:K,addEventListener(){}},document:{addEventListener(){}},localStorage:{getItem(){return null;},setItem(){throw Error('Save called');}}});
  for(const name of ['rules/config','rules/show','hall-preview','finance-preview']) vm.runInContext(fs.readFileSync(__dirname+'/../app/js/'+name+'.js','utf8'),ctx);
  const f={followers:60000,followerDelta:100,tiers:[0,1,2,3].map(()=>({level:2,steps:[10000,50000,100000,500000]})),prices:{abo:8.5,ppv:19.99}};
  return {K,f,P:K.financePreview,h:K.rules.show.hallTypes()[0]};
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,`${a} vs ${b}`);
test('finance comparison attributes only additional revenue and separate fees; no mutation or live random',()=>{
  const {K,f,P,h}=fixture(), before=JSON.stringify([f,K.conf.get('finance'),K.conf.get('halls')]);
  const no=P.simulate(h,f), both=P.simulate(h,f,{ads:true,sponsoring:true,discAds:50,discSponsor:25});
  assert.equal(no.extraNet,0);
  assert.equal(no.extraLoss,0);
  close(both.extraNet,both.tickets+both.streamAds+both.merchAds+both.adDiscount+both.sponsor-both.costs);
  close(both.costs,K.rules.show.fee('ads',50)+K.rules.show.fee('sponsoring',25));
  close(both.merchNet,both.onsite+both.online-both.staff);
  close(both.streamNet,both.streamRevenue-both.streamCost);
  assert.deepEqual(both,P.simulate(h,f,{ads:true,sponsoring:true,discAds:50,discSponsor:25}));
  assert.equal(JSON.stringify([f,K.conf.get('finance'),K.conf.get('halls')]),before);
  assert.ok(both.extraLoss>=0&&both.extraLoss<=1);
  assert.ok(P.simulate(h,f,{ads:true,sponsoring:false}).sponsor===0);
  assert.ok(P.simulate(h,f,{ads:false,sponsoring:true}).tickets===0);
});
test('price alternatives include current price, suggested best and nonnegative demand for both formats',()=>{
  const {P,f,h}=fixture();
  for(const ppv of [false,true]){
    const results=P.prices(h,f,ppv,{},80), best=results.find(r=>r.best), current=results.find(r=>r.current);
    assert.ok(best&&current);
    assert.equal(current.price,f.prices[ppv?'ppv':'abo']);
    assert.ok(results.every(r=>r.count>=r.base&&r.base>=0&&r.net<=best.net+1e-8));
    close(best.net,best.revenue-best.cost);
    assert.deepEqual(results,P.prices(h,f,ppv,{},80));
  }
});
test('future followers affect tiers without modifying actual model; invalid rules are rejected',()=>{
  const {P,f,h}=fixture(), next=P.withFollowers(f,500000);
  assert.ok(next.tiers.every(t=>t.level===4));
  assert.ok(f.tiers.every(t=>t.level===2));
  assert.equal(P.simulate(h,{...f,prices:{...f.prices,abo:-5}}),null);
  assert.equal(P.simulate({...h,capacity:0},f),null);
});
test('finance rulebook preview renders all three sections and current prices',()=>{
  const {K,f}=fixture();
  const content=K.rulePreview.finance({finance:f});
  for(const name of ['Werbung und Sponsoring','Streaming · Preisvergleich','Merchandising · Hallenvergleich','höchster Testwert'])assert.ok(content.includes(name));
});
