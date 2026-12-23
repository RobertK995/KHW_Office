const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

function fixture(){
  const K={state:{}, esc:s=>String(s), eur:n=>String(n), fmt:n=>String(n),
    random(){throw Error('Live random used');}, pick(){throw Error('Live pick used');}};
  const ctx=vm.createContext({window:{KHW:K,addEventListener(){}},document:{addEventListener(){}},
    localStorage:{getItem(){return null;},setItem(){throw Error('Save called');}}});
  for(const name of ['rules/config','rules/show','rules/venue-rental','small-previews'])
    vm.runInContext(fs.readFileSync(__dirname+'/../app/js/'+name+'.js','utf8'),ctx);
  return {K,P:K.rulePreview};
}

test('Storyline ranges include zero, duplicate factors, duration multiplier and Main Event bonus',()=>{
  const {P}=fixture();
  const c={skill:[0,4,4],skillFactor:2.5,stars:[0,6],money:[0,500,1000],meBonus:25};
  const r=P.storyEstimate(c,4,2);
  assert.equal(r.skill.min,0);
  assert.equal(r.skill.max,40);
  assert.equal(r.skill.mean,80/3);
  assert.equal(r.stars.min,50);
  assert.equal(r.stars.max,74);
  assert.equal(r.stars.mean,62);
  assert.equal(r.money.max,4000);
  assert.equal(r.money.mean,2000);
  assert.equal(P.storyEstimate({...c,skill:[]},4,2),null);
});

test('Rent estimate follows cents at each stage, conditional discounts and package utilization',()=>{
  const {K,P}=fixture(), c=K.venueRental.conf();
  const r=P.rentalEstimate(c,40000,3);
  assert.equal(r.lo,38000); assert.equal(r.hi,42000);
  assert.equal(r.conditionLo,36100); assert.equal(r.conditionHi,39900);
  assert.equal(r.best,32490);
  assert.equal(r.totalLo,97470); assert.equal(r.totalHi,126000);
  const none=P.rentalEstimate({...c,conditionChance:0,counterChance:0},40000,1);
  assert.equal(none.best,38000);
  assert.equal(P.rentalEstimate(c,40000,c.maxBundle+1),null);
  const round=P.rentalEstimate(c,1234.56,2);
  assert.equal(round.best,1002.77);
  assert.equal(round.totalLo,2005.54);
});

test('Rendering both previews is read-only and uses configured hall order and exclusions',()=>{
  const {K,P}=fixture();
  const before=JSON.stringify(['stories','venueRental','halls'].map(k=>K.conf.get(k)));
  const story=P.story(), rent=P.rent();
  assert.match(story,/Belohnungsvorschau · Storylines/);
  assert.match(story,/12 Wochen/);
  assert.match(rent,/Mietvorschau · Verhandlung/);
  assert.match(rent,/Beim Unterschreiben: <b>0 €/);
  assert.match(rent,/HK Casino.*kein Mietvertrag/);
  assert.match(rent,/3 Nutzungen/);
  const names=K.rules.show.hallTypes().map(h=>h.name);
  assert.ok(names.every((name,i)=>i===0||rent.indexOf(name)>rent.indexOf(names[i-1])));
  assert.equal(JSON.stringify(['stories','venueRental','halls'].map(k=>K.conf.get(k))),before);
});
