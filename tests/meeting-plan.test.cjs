const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

function fixture() {
  const values = new Map();
  const first = { key: 10, state: 'current', ended: false };
  const later = { key: 11, state: 'future', ended: false };
  const meeting = { id: 'm1', kind: 'meet', plan: { showKey: '11', text: 'Start' }, turns: [] };
  const mail = { id: 'mail', kind: 'mail', turns: [] };
  const automatic = { id: 'auto', kind: 'meet', turns: [] };
  const K = { views: {}, NAV: [], store: { state: { inbox: [meeting, mail, automatic] } }, model: { shows: [first, later], dueShow: first } };
  const ctx=vm.createContext({window:{KHW:K}, document:{addEventListener(){}}, localStorage:{ getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v) }});
  for(const name of ['core','inbox']) vm.runInContext(fs.readFileSync(__dirname+'/../app/js/'+name+'.js','utf8'),ctx);
  return {K, meeting, later, first, values};
}

test('future plans do not increase the unread badge; existing mail and appointments still do', () => {
  const { K, meeting } = fixture();
  assert.equal(K.inbox.planStatus(meeting,K.model),'future');
  assert.equal(K.navBadge('meets'),1);
  assert.equal(K.navBadge('mails'),1);
  assert.equal(K.inbox.planStatus(meeting,null),'missing');
});

test('plan becomes active only when its show is due and stays available if missed', () => {
  const { K, meeting, later, first, values } = fixture();
  first.ended=true; first.state='past'; later.state='current'; K.model.dueShow=later;
  assert.equal(K.inbox.planStatus(meeting,K.model),'due');
  assert.equal(K.navBadge('meets'),2);
  later.ended=true; later.state='past'; K.model.dueShow=null;
  assert.equal(K.inbox.planStatus(meeting,K.model),'due');
  assert.equal(K.navBadge('meets'),2);
  delete meeting.plan; values.set('khw.inbox.read',JSON.stringify(['m1']));
  assert.equal(K.inbox.planStatus(meeting,K.model),'');
  assert.equal(K.navBadge('meets'),1);
});

test('a removed show leaves the plan inactive for rescheduling instead of triggering it', () => {
  const { K, meeting, first } = fixture();
  K.model.shows=[first];
  assert.equal(K.inbox.planStatus(meeting,K.model),'missing');
  assert.equal(K.navBadge('meets'),1);
});

test('multi-person meetings include every selected wrestler and all team members, without duplicates', () => {
  const { K } = fixture();
  const names = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'];
  const roster = names.map(name => ({ name, titles: [], status:'Face' }));
  const m = { roster, byName: new Map(roster.map(w=>[w.name,w])), curDate:{month:0,week:2,year:4} };
  K.splitNames = s => String(s).split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);
  K.teamMembers = (_,n) => n === 'Stable' ? ['Bravo','Charlie','Delta','Echo'] : null;
  K.conf = {defaults:()=>({system:'Test',sentences:5,finalAfter:4}),get:()=>({})};
  K.MONTHS=['Januar'];
  const who='Alpha, Stable, Bravo, Freier Kontakt';
  assert.deepEqual(Array.from(K.inbox.meetingPeople(m,who)),names);
  const item={kind:'meet',origin:'own',who,people:names,place:'Büro',turns:[{who:'us',text:'Hallo'}]};
  const prompt=K.inbox.buildMessages(m,item)[1].content;
  for(const name of names) assert.match(prompt,new RegExp(name+':'));
  assert.match(prompt,/Freier Kontakt/);
  assert.match(prompt,/Berücksichtige alle Gesprächspartner/);
  assert.doesNotMatch(prompt,/\[Merken:/);
});
