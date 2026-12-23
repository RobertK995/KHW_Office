const assert=require('node:assert/strict');
const fs=require('node:fs');
const {test}=require('node:test');
const vm=require('node:vm');
function fixture(){
  const K={rn:x=>x};
  const ctx=vm.createContext({window:{KHW:K}});
  for(const name of ['rivalen-daten','story-assistant'])vm.runInContext(fs.readFileSync(__dirname+'/../app/js/'+name+'.js','utf8'),ctx);
  const roster=[
    {name:'Anna',show:'Lucky7',contracted:true,gender:'w',titles:['Champion'],alignment:'Face'},
    {name:'Bea',show:'Lucky7',contracted:true,gender:'w',alignment:'Heel'},
    {name:'Clara',show:'Lucky7',contracted:true,gender:'w',injury:'Verletzt'},
    {name:'Dora',show:'TryOut',contracted:true,gender:'w'},
    {name:'Eva',show:'Lucky7',contracted:false,gender:'w'},
    {name:'Fiona',show:'Lucky7',contracted:true,gender:'w',onceContract:{}}];
  const s={id:'s1',title:'Die Fehde',show:'Lucky7',status:'active',start:47,end:null,reward:null,participants:['Anna','Bea'],steps:[{text:'Erster Auftritt',done:true},{text:'Match',done:false},{text:'Promo gehalten',done:true}]};
  const m={roster,shows:[{ended:true,matches:[{winner:'Anna',loser:'Bea'}]}]};
  return {K,m,s,A:K.storyAssistant};
}
test('candidate context includes named but marked unavailable; real catalogue is locally ranked and capped',()=>{
  const {m,s,A}=fixture(),c=A.context(m,s,'Lucky7','Clara und Dora, Champion Überfall nach dem Match');
  assert.equal(c.people.find(p=>p.name==='Clara').eligible,false);
  assert.equal(c.people.find(p=>p.name==='Dora').eligible,false);
  assert.ok(c.people.find(p=>p.name==='Anna').titles);
  assert.ok(c.people.find(p=>p.name==='Fiona').once);
  assert.ok(c.actions.length<=32);
  assert.ok(c.actions.some(a=>a.name==='Überfall nach dem Match'));
  const msg=A.messages(s,'Lucky7','Verrat','',c);
  assert.equal(msg.length,2);
  assert.match(msg[1].content,/Erster Auftritt/);assert.match(msg[1].content,/Anna/);
  assert.ok(msg[1].content.length<15000);
});
test('parsed proposal includes exact action and condition and rejects invented IDs and unavailable roster',()=>{
  const {m,s,A}=fixture(),c=A.context(m,s,'Lucky7','Clara Titel Überfall nach dem Match');
  const p=c.people.find(x=>x.name==='Anna'),b=c.people.find(x=>x.name==='Bea'),cl=c.people.find(x=>x.name==='Clara');
  const action=c.actions.find(a=>a.name==='Überfall nach dem Match');
  const data={title:'Anderer Titel',people:[p.id,b.id],steps:[['Anna greift Bea an',action.id]],why:'Kurz.'};
  const v=A.parse(JSON.stringify(data),c,s,'');
  assert.equal(v.title,s.title);assert.ok(v.lines[0].includes(action.name));assert.ok(v.lines[0].includes(action.condition));
  assert.throws(()=>A.parse(JSON.stringify({...data,steps:[['Test',9999]]}),c,s,''),/nicht verfügbare Rivalenaktion/);
  assert.throws(()=>A.parse(JSON.stringify({...data,people:[cl.id]}),c,s,''),/nicht verfügbare Beteiligte/);
  assert.throws(()=>A.parse(JSON.stringify({...data,steps:[['Erster Auftritt',null]]}),c,s,''),/erledigter/);
  assert.throws(()=>A.parse('kein JSON',c,s,''),/vollständigen Vorschlag/);
});
test('apply preserves completed points and status, no reward, no stale overwrite',()=>{
  const {s,A}=fixture(),st={stories:[s],game:{stars:44}},source=[s];
  const before=JSON.stringify(st);
  assert.throws(()=>A.apply({stories:[{...s,title:'Geändert'}]},source,s,{},['Neu'],['Anna'],'Lucky7','n'),/inzwischen geändert/);
  assert.equal(JSON.stringify(st),before);
  A.apply(st,source,s,{},['Neu','Finale'],['Anna','Bea'],'Lucky7','n');
  const result=st.stories[0];assert.equal(result.status,'active');assert.equal(result.start,47);assert.equal(result.reward,null);
  assert.equal(result.steps.map(x=>x.text).join('|'),'Erster Auftritt|Neu|Promo gehalten|Finale');
  assert.equal(result.steps.filter(x=>x.done).length,2);assert.equal(st.game.stars,44);
  A.apply(st,[],null,{title:'Neu'},['A'],['Anna'],'Lucky7','new');
  assert.equal(st.stories[1].status,'planned');assert.equal(st.stories[1].start,null);
});
test('simulation is valid and does not mutate story',()=>{
  const {m,s,A}=fixture(),c=A.context(m,s,'Lucky7','Verrat'),before=JSON.stringify(s);
  const p=A.parse(A.simulation(c,s,''),c,s,'');
  assert.match(p.why,/Simulation/);assert.equal(JSON.stringify(s),before);
});
