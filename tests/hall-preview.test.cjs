const assert=require('node:assert/strict');
const fs=require('node:fs');
const {test}=require('node:test');
const vm=require('node:vm');

function fixture(){
  const K={randBetween(){throw Error('Live random used');},random(){throw Error('Live random used');},pick(){throw Error('Live random used');}};
  const ctx=vm.createContext({window:{KHW:K,addEventListener(){}},document:{addEventListener(){}},localStorage:{getItem(){return null;},setItem(){throw Error('Save called');}}});
  for(const name of ['rules/config','rules/show','hall-preview']) vm.runInContext(fs.readFileSync(__dirname+'/../app/js/'+name+'.js','utf8'),ctx);
  const f={followers:50000,followerDelta:100,tiers:[{level:3},{level:2},{level:1},{level:1}],prices:{abo:8.5,ppv:19.99}};
  return {K,f,P:K.hallPreview};
}
test('simulation is repeatable and read-only; includes booked fees and actual rent discount',()=>{
  const {K,f,P}=fixture(), id='Klassische Sportarena', h=K.rules.show.HALLS[id];
  const before=JSON.stringify(K.conf.get('halls'));
  const opts={ads:true,sponsoring:true,discount:25,discAds:50,discSponsoring:75};
  const r=P.preview(id,h,f,opts);
  assert.deepEqual(r,P.preview(id,h,f,opts));
  assert.equal(r.rent,h.rent.base*.75);
  assert.ok(Math.abs(r.local-(r.ticket+r.vip-r.rent-r.insurance))<.0001);
  assert.ok(r.p90>=r.p10);
  assert.ok(r.occupancy<=100&&r.loss>=0&&r.loss<=100);
  assert.ok(r.paidMax>h.capacity);
  assert.equal(JSON.stringify(K.conf.get('halls')),before);
  // Same random stream, same other values: extra fee discount alone changes net.
  const full=P.preview(id,h,f,{...opts,discAds:0,discSponsoring:0});
  assert.ok(Math.abs((r.total-full.total)-(K.rules.show.fee('ads',0)*.5+K.rules.show.fee('sponsoring',0)*.75))<.001);
});
test('allocation keeps capacity, range ordering, class availability and all integer seats',()=>{
  const {K,P}=fixture();
  for(const id of ['HK Casino','Klassische Sportarena','IndoorStadion']){
    const h=K.rules.show.HALLS[id], before=JSON.stringify(h);
    for(const capacity of [1,2,49,490,30000,70750]){
      const source={...h,capacity};
      const next=P.proposeSeats(source,{low:50,high:85,vip:3,ads:10,mix:'standard'});
      const ranges=[...next.sold,...next.vip];
      assert.equal(ranges.reduce((a,r)=>a+r[0],0),Math.floor(capacity*.5));
      assert.equal(ranges.reduce((a,r)=>a+r[1],0),Math.floor(capacity*.85));
      assert.ok([...ranges,...next.ads].every(r=>r.every(Number.isSafeInteger)&&r[0]<=r[1]&&r[0]>=0));
      assert.ok([...ranges,...next.ads].reduce((a,r)=>a+r[1],0)<=capacity);
      if(h.noClass3){assert.equal(next.sold[2][1],0);assert.equal(next.ads[2][1],0);}
      assert.equal(JSON.stringify(h),before);
    }
  }
});
test('invalid hall ranges are reported rather than silently simulated',()=>{
  const {K,P,f}=fixture(),h=K.rules.show.HALLS['HK Casino'];
  const bad={...h,sold:[[500,300],[0,20],[0,0]]};
  assert.equal(P.preview('HK Casino',bad,f),null);
  assert.match(P.warnings(null,bad),/Werte prüfen/);
});
