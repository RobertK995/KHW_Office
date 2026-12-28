const assert=require('node:assert/strict');
const fs=require('node:fs');
const {test}=require('node:test');
const vm=require('node:vm');
function setup(){
  const K={esc:String,MONTHS:['Januar','Februar'],LOGOS:{KHW:'khw.png',Lucky7:'lucky.png'},NAV:[['Liga',['shows']],['Kader',['weeklies','stories']],['Geschäft',['finance']],['Ablage',['notes']]],views:{},frame:(_id,_opts,inner)=>inner,participants:mt=>mt.names,teamMembers:(_m,n)=>n==='Team'?['B','C']:null};
  vm.runInContext(fs.readFileSync(__dirname+'/../app/js/khw-plus.js','utf8'),vm.createContext({window:{KHW:K},document:{addEventListener(){}}}));
  const s={key:'Lucky7:1-2',series:'Lucky7',seriesLabel:'Lucky7',typeIndex:209,date:{month:1,week:2},matches:[{names:['B','D']},{names:['A','Team']}]};
  const m={dueShow:s,byName:new Map(['A','B','C','D','E'].map(n=>[n,{name:n,image:'https://example.test/'+n+'.png'}]))};
  return {K,s,m,A:K.khwPlus};
}
test('only the next unfinished Lucky7 show is eligible, with actual title and main-event cast',()=>{
  const {K,s,m,A}=setup();
  assert.equal(A.current(m),s);
  assert.equal(A.title(s),'Lucky7 Folge 209 – Februar W2');
  assert.equal(A.cast(m,s).map(x=>x.name).join(','),'A,B,C,D');
  assert.equal(A.current({dueShow:{...s,ended:true}}),null);
  assert.equal(A.current({dueShow:{...s,series:'TryOut'}}),null);
  const html=K.views.khwplus.render(m);
  assert.match(html,/Jetzt startet/);
  assert.match(html,/Lucky7 Folge 209/);
  assert.doesNotMatch(html,/E\.png/);
  assert.match(html,/class="kp-live"><i><\/i> LIVE/);
  const offline=K.views.khwplus.render({dueShow:null});
  assert.doesNotMatch(offline,/data-kp="start"|kp-off-dot|class="kp-live"/);
  assert.match(offline,/Der Stream ist verfügbar/);
  for(const view of [html,offline]) {
    assert.match(view, /class="kp-brand" src="\.\.\/img\/logos\/KHW-Plus-Logo\.png" alt="KHW\+"/);
    assert.doesNotMatch(view,/class="kp-brand" src="khw\.png"/);
    assert.match(view,/class="kp-lucky" src="lucky\.png"/);
  }
  assert.equal(K.LOGOS.KHW,'khw.png');
  assert.ok(fs.existsSync(__dirname+'/../img/logos/KHW-Plus-Logo.png'));
});
test('start marked for current show, ignores previous sessions, old or other videos; calculates synchronized offset',()=>{
  const {s,A}=setup(),t=1000000;
  const e=A.newEvent(s,t,'one');
  assert.equal(e.video,'073b0pk8_78');
  assert.equal(A.getEvent(JSON.stringify(e)).id,'one');
  assert.equal(A.getEvent(JSON.stringify({...e,video:'wrong'})),null);
  assert.equal(A.shouldReceive(e,s,null,t-2000,t+500),true);
  assert.equal(A.shouldReceive(e,s,'one',t-2000,t+500),false);
  assert.equal(A.shouldReceive(e,s,null,t+10000,t+10000),false);
  assert.equal(A.shouldReceive(e,{...s,key:'other'},null,t-2000,t),false);
  assert.equal(A.shouldReceive(e,s,null,t-2000,t+180000),false);
  assert.equal(A.elapsed(e,e.at-100),0);
  assert.equal(A.elapsed(e,e.at+2500),2.5);
  assert.equal(A.later({...e,id:'two'},e),true);
  assert.equal(A.later(e,{...e,at:e.at+1}),false);
});

test('KHW+ directly precedes Notizen and uses plus icon',()=>{const {K}=setup();assert.equal(K.NAV[1][1].join(','),'weeklies,stories');assert.equal(K.NAV[3][1].join(','),'khwplus,notes');assert.equal(K.NAV[0][1].join(','),'shows');assert.equal(K.views.khwplus.icon,'add');});
