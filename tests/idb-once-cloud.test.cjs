const assert=require('node:assert/strict');
const fs=require('node:fs');
const {test}=require('node:test');
const vm=require('node:vm');
const {randomUUID}=require('node:crypto');
const copy=x=>JSON.parse(JSON.stringify(x));
const canon=x=>x===undefined?'undefined':x===null?'null':Array.isArray(x)?'['+x.map(canon).join(',')+']':typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}':JSON.stringify(x);

// Local transport only: model the installed SQL transaction and the IDB row compare predicates.
function backend(){
  const tables=new Map(),table=name=>{if(!tables.has(name))tables.set(name,new Map());return tables.get(name);};
  const put=(name,key,data)=>table(name).set(key,{schluessel:key,daten:copy(data),geaendert_am:'initial',geaendert_von:'initial'});
  put('khw_basis','meta',{});put('khw_stand','game',{t:'dict'});
  put('khw_idb','lists',{t:'list'});
  put('khw_idb','lists#1',{o:0,v:{id:1,name:'One',entries:[{id:2,text:'Einmaliger Satz',once:true,onceId:'event-uuid'},{id:3,text:'Fallback'}]}});
  put('khw_idb','nextId',{t:'val',v:4});put('khw_idb','cleanup1',{t:'val',v:true});put('khw_idb','seeded',{t:'list'});
  const writes=[],conflicts=[];
  const from=name=>{
    const filters=[];let action='read',patch=null,limits=null;
    const run=()=>{
      let rows=[...table(name).values()].filter(r=>filters.every(fn=>fn(r)));
      if(limits)rows=rows.slice(limits[0],limits[1]+1);
      if(action==='update'){rows.forEach(r=>Object.assign(r,copy(patch)));writes.push({name,action,rows:rows.map(r=>r.schluessel)});}
      if(action==='upsert'){patch.forEach(r=>table(name).set(r.schluessel,copy(r)));rows=patch;}
      if(action==='delete')rows.forEach(r=>table(name).delete(r.schluessel));
      return {data:copy(rows),error:null};
    };
    const q={select(){return q;},order(){return q;},range(a,b){limits=[a,b];return q;},eq(k,v){filters.push(r=>r[k]===v);return q;},is(k,v){filters.push(r=>r[k]===v);return q;},in(k,vs){filters.push(r=>vs.includes(r[k]));return q;},
      update(v){action='update';patch=v;return q;},upsert(v){action='upsert';patch=Array.isArray(v)?v:[v];return q;},delete(){action='delete';return q;},
      then(done,reject){return Promise.resolve(run()).then(done,reject);},async maybeSingle(){const r=run();return {...r,data:r.data[0]||null};}};
    return q;
  };
  const makeClient=()=>({
    from,auth:{getSession:async()=>({data:{session:{user:{email:'fixture@example.test'}}}})},
    channel(){const c={on(){return c;},subscribe(cb){cb('SUBSCRIBED');return c;},track:async()=>{},presenceState:()=>({})};return c;},
    async rpc(name,{p_checks,p_rows,p_tab}){
      assert.equal(name,'khw_commit_venue_stand');const rows=table('khw_stand');
      if(p_checks.some(c=>rows.has(c.k)!==c.present||c.present&&canon(rows.get(c.k).daten)!==canon(c.v))){
        conflicts.push(p_checks.map(c=>c.k));return {data:false,error:null};
      }
      p_rows.forEach(r=>r.present?rows.set(r.k,{schluessel:r.k,daten:copy(r.v),geaendert_am:'commit',geaendert_von:p_tab}):rows.delete(r.k));
      return {data:true,error:null};
    }
  });
  return {table,makeClient,writes,conflicts};
}
async function client(backend){
  const storage=new Map(),K={views:{},NAV:[],state:{},pick:a=>a[0],rand:()=>0,esc:String,afterRender:[]};
  const ctx=vm.createContext({window:{KHW:K,KHW_SUPABASE:{url:'mock',key:'mock'},supabase:{createClient:backend.makeClient},addEventListener(){}},
    document:{addEventListener(){},getElementById(){return null;},querySelectorAll(){return [];}},
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},crypto:{randomUUID},
    setTimeout,clearTimeout,console,navigator:{}});
  for(const name of ['cloud','store','idb'])vm.runInContext(fs.readFileSync(__dirname+'/../app/js/'+name+'.js','utf8'),ctx);
  K.random=()=>0;K.rand=()=>0;K.pick=a=>a[0];await K.cloud.start();return K;
}
test('two actual cloud-module clients cannot both consume an IDB generation; the confirmed result and physical deletion are retained',async()=>{
  const b=backend(),a=await client(b),c=await client(b);
  const generate=(K,id)=>K.idbCommit(st=>{const h=K.idbDraw('One',{});st.inbox=(st.inbox||[]).concat({id,text:h.text});return h.text;});
  // Both clients start on the same row, without simulated realtime, so the guard must prevent duplicate use.
  const results=await Promise.allSettled([generate(a,'a'),generate(c,'b')]);
  const success=results.filter(r=>r.status==='fulfilled');
  assert.equal(success.length,1);assert.equal(success[0].value,'Einmaliger Satz');
  assert.ok(b.conflicts.some(keys=>keys.includes('idbConsumed/event-uuid')));
  assert.equal(b.table('khw_stand').get('idbConsumed/event-uuid').daten,true);
  assert.equal([...b.table('khw_stand').values()].filter(r=>r.daten?.v?.text==='Einmaliger Satz').length,1);
  // Cleanup happens asynchronously after the successful stand commit and never as part of a preview.
  for(let i=0;i<20&&b.table('khw_idb').get('lists#1').daten.v.entries.length>1;i++)await new Promise(r=>setTimeout(r,10));
  assert.equal(b.table('khw_idb').get('lists#1').daten.v.entries.length,1);
  assert.ok(b.writes.some(w=>w.name==='khw_idb'&&w.action==='update'));
  const losing=results[0].status==='rejected'?a:c;
  assert.equal(await generate(losing,'retry'),'Fallback');
});
