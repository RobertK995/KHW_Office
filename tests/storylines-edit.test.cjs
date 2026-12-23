const assert=require('node:assert/strict');
const fs=require('node:fs');
const {test}=require('node:test');
const vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../app/js/storylines.js','utf8');
function setup(){
  let click,form,answer;
  const reward={skill:12,stars:5,bonus:0,money:800,weeks:2};
  const stories=['active','planned','done'].map(status=>({id:status,title:status,show:'Lucky7',status,start:status==='planned'?null:10,end:status==='done'?12:null,reward:status==='done'?reward:null,steps:[{text:'Punkt 1',done:true},{text:'Punkt 2',done:status==='done'}],participants:['A'],doneCount:1}));
  const state={stories,game:{stars:5,skillPoints:12},bookings:[]};
  const K={esc:String,nl:String,eur:String,fmt:String,admin:{on:false},views:{},khwShows:()=>['Lucky7','TryOut'],weekText:String,ui:{showChip:String,wl:String},storyPeople:()=>[],splitNames:s=>s.split(',').map(x=>x.trim()),model:{storylines:stories,curWeek:13,curYear:1,byName:new Map([['A',{}],['B',{}]])},dialog:{form:o=>{form=o;return Promise.resolve(answer);},confirm:()=>{throw Error('unerlaubter Dialog');}},store:{update:fn=>fn(state)},rebuild:()=>{K.model.storylines=state.stories},toast:()=>{}};
  vm.runInContext(source,vm.createContext({window:{KHW:K},document:{addEventListener:(_,fn)=>click=fn}}));
  return {K,state,form:()=>form,setAnswer:v=>answer=v,click:(act,id)=>click({target:{closest:()=>({dataset:{story:act,id}})}})};
}
test('normal edit visible in all story tabs, admin controls stay hidden',()=>{
  const {K}=setup();
  for(const tab of ['active','planned','done']){
    const html=K.views.stories.render(K.model,{storyTab:tab});
    assert.match(html,/data-story="edit"/);
    if(tab!=='planned')assert.doesNotMatch(html,/data-story="del"/);
    assert.doesNotMatch(html,/data-story="reopen"/);
  }
  K.admin.on=true;
  const html=K.views.stories.render(K.model,{storyTab:'done'});
  assert.match(html,/data-story="reopen"/);
  assert.match(html,/data-story="del"/);
});
test('normal edits persist and cannot change start, status or booked reward',async()=>{
  const {K,state,form,setAnswer,click}=setup();
  const prior=JSON.stringify(state.game),rew=JSON.stringify(state.stories[2].reward);
  setAnswer({title:'Aktualisiert',show:'TryOut',steps:'Punkt 1\nNeuer Punkt',participants:'A,B',status:'planned',start:'99'});
  click('edit','active');await Promise.resolve();
  assert.ok(form().fields.every(x=>!['status','start'].includes(x.id)));
  const a=state.stories[0];assert.equal(a.title,'Aktualisiert');assert.equal(a.show,'TryOut');assert.equal(a.start,10);assert.equal(a.status,'active');
  assert.equal(a.steps[0].done,true);assert.equal(a.steps[1].done,false);
  click('edit','done');await Promise.resolve();
  assert.equal(state.stories[2].status,'done');assert.equal(state.stories[2].end,12);assert.equal(JSON.stringify(state.stories[2].reward),rew);assert.equal(JSON.stringify(state.game),prior);
  click('reopen','done');click('del','active');
  K.admin.on=true;setAnswer(null);click('edit','done');
  assert.ok(form().fields.some(x=>x.id==='status'));assert.ok(form().fields.some(x=>x.id==='start'));
});
