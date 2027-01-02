// Momentum: eigener, mit der Showabrechnung synchronisierter Formwert. Keine alten Elo-Daten nachträglich auswerten.
window.KHW = window.KHW || {};
(function (K) {
  'use strict';
  const defaults = { weeks: 8, decay: 10, sensitivity: 100, absence: 3, comebackWeeks: 3, comebackMax: 20 };
  const externalDefaults = { externalSwing: 8, externalSpikeChance: 10, externalSpike: 22, externalMeanPull: 4, legendMomentumFactor: 25, promotionChangeChance: 0.5 };
  const clamp = (n, lo=-100, hi=100) => Math.min(hi, Math.max(lo, n));
  const finite = (n, fallback) => typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  const config = raw => {
    const c = { ...defaults, ...(raw || (K.conf && K.conf.get('momentum')) || {}) };
    return { weeks: Math.round(clamp(finite(c.weeks,8),1,24)), decay: clamp(finite(c.decay,10),0,100), sensitivity: clamp(finite(c.sensitivity,100),1,10000),
      absence: clamp(finite(c.absence,3),0,100), comebackWeeks: Math.round(clamp(finite(c.comebackWeeks,3),1,24)), comebackMax: clamp(finite(c.comebackMax,20),0,100) };
  };
  const externalConfig = raw => {
    const c = { ...externalDefaults, ...(raw || K.conf?.get('externalSimulation') || {}) };
    return Object.fromEntries(Object.keys(externalDefaults).map(k => [k, clamp(finite(c[k],externalDefaults[k]),0,100)]));
  };
  const round = n => Math.round(clamp(n));
  const signed = n => `${n > 0 ? '+' : ''}${n}`;
  const label = n => n >= 60 ? 'Aktuell im Hype' : n >= 20 ? 'Eher beliebt bei den Fans' : n <= -60 ? 'In Vergessenheit geraten' : n <= -20 ? 'Faninteresse lässt nach' : 'Neutral';
  const weight = (age, c) => age < 0 || age >= c.weeks ? 0 : Math.max(0, 1-age*c.decay/100);
  function value(r, c=config()) {
    if (!r) return 0;
    if (r.mode === 'external') return round(finite(r.external,0));
    const now=r.week;
    return round(finite(r.anchor,0)*weight(now-r.anchorWeek,c) + (r.events || []).reduce((v,e)=>v+weight(now-e.week,c)*(e.elo*100/c.sensitivity+e.adjust),0) - Math.min(100,(r.absence||0)*c.absence));
  }
  const internal = w => !!w.contracted;
  function fresh(w,wk) { return { mode:internal(w)?'khw':'external', week:wk, anchor:0, anchorWeek:wk, external:0, events:[], history:[], absence:0, peak:0, seenWeek:null, finalWeek:null, recent:[], comebackPending:null }; }
  function history(r,c) {
    const p=[r.week,value(r,c)];
    r.history=(r.history||[]).filter(h=>h[0]!==p[0]).concat([p]).slice(-48);
  }
  function transition(r, mode, wk,c) {
    if (r.mode===mode) return;
    const v=value(r,c);
    Object.assign(r,{mode,week:wk,anchor:v,anchorWeek:wk,external:v,events:[],absence:0,peak:0,seenWeek:null,finalWeek:null,comebackPending:null});
    history(r,c);
  }
  // Reproduzierbar je Person und Spielwoche, nicht durch Neuladen oder erneute Anfragen veränderbar.
  function randomOf(name,wk,salt) {
    let h=2166136261;
    for (const ch of `${name}|${wk}|${salt}`) {h ^= ch.charCodeAt(0); h=Math.imul(h,16777619);}
    h ^= h>>>16; h=Math.imul(h,0x7feb352d); h^=h>>>15; h=Math.imul(h,0x846ca68b); h^=h>>>16;
    return (h>>>0)/4294967296;
  }
  function marketView(r,name,market,retired=false){
    let v=round(r?.external||0), hist=(r?.history||[]).slice(), recent=(r?.recent||[]).slice();
    for(const e of (market||[]).slice(r?.marketIndex||0)){
      const old=v,spike=randomOf(name,e.week,'spike')*100<e.chance,span=spike?e.spike:e.swing;
      const factor=retired?clamp(finite(e.legendFactor,100),0,100)/100:1;
      v=round(v+factor*((randomOf(name,e.week,'direction')*2-1)*span-v*finite(e.pull,4)/100));
      hist.push([e.week,v]);recent.push({week:e.week,text:`Externer Markt: ${signed(v-old)}`});
    }
    return {value:v,history:hist.slice(-48),recent:recent.slice(-12)};
  }
  function syncExternal(r,w,market){const v=marketView(r,w.name,market,K.career?.isRetired(w));r.external=v.value;r.history=v.history;r.recent=v.recent;r.marketIndex=(market||[]).length;}
  function entry(r,wk) {
    let e=r.events.find(e=>e.week===wk);
    if(!e){e={week:wk,elo:0,adjust:0};r.events.push(e);}
    return e;
  }
  const people=(m,n)=>m.byName.has(n)?[n]:(K.teamMembers(m,n)||[]);
  function facts(m,s) {
    const out=new Map();
    const get=n=>{if(!out.has(n))out.set(n,{appeared:true,win:false,loss:false,promo:false,details:[]});return out.get(n);};
    for(const mt of s.matches){
      const members=ns=>new Set(ns.flatMap(n=>people(m,n)));
      const all=members(K.participants(mt)), win=members(K.winners(mt)), loss=members(K.losers(mt));
      for(const n of all){const f=get(n);f.promo||=!!mt.promo; if(!mt.promo){f.match=true;f.win||=win.has(n);f.loss||=loss.has(n);}
        const other=[...all].filter(x=>x!==n).slice(0,4).join(', ');
        f.details.push(mt.promo?'Segment':`${win.has(n)?'Sieg':loss.has(n)?'Niederlage':'Match'}${other?' mit '+other:''}${mt.stars!=null?' ('+mt.stars+' Sterne)':''}`);
      }
    }
    return out;
  }
  function persist(st,w,r,c){r.events=r.events.filter(e=>r.week-e.week<24);r.recent=(r.recent||[]).slice(-12);history(r,c); st.wrestlers[w.name]=Object.assign({},st.wrestlers[w.name],{momentumState:r});}
  // Einmal pro tatsächlichem Showabschluss. Inaktivität und externe Simulation erst am Ende der Spielwoche.
  function settle(st,m,s,elo,closeWeek) {
    const c=config(),wk=K.weekIdx(s.date), key=String(s.key);
    const game=st.game; const done=game.momentumShows||[];
    if(done.includes(key)) return;
    const delta=new Map(elo.map(x=>[x.name,x.to-x.from])), f=facts(m,s),market=game.momentumMarket||[];
    const priorAppearance=new Set(m.shows?.filter(x=>x.ended&&K.weekIdx(x.date)===wk).flatMap(x=>[...facts(m,x).keys()])||[]);
    // Keine rückwirkenden Marktereignisse nach einem Admin-Sprung in eine ältere Woche.
    const alreadyClosed=market.some(e=>e.week>=wk);
    for(const w of m.roster){
      const mode=internal(w)?'khw':'external', prev=st.wrestlers[w.name]?.momentumState;
      if(mode==='external'&&(!prev||prev.mode==='external'))continue; // external market is one shared weekly event
      if(!prev&&!closeWeek&&!f.has(w.name)&&!delta.has(w.name)) continue;
      if(prev&&prev.mode===mode&&!closeWeek&&!f.has(w.name)&&!delta.has(w.name)) continue;
      const r=prev?JSON.parse(JSON.stringify(prev)):fresh(w,wk);
      if(r.mode==='external')syncExternal(r,w,market);
      if(r.mode!==mode){transition(r,mode,wk,c);r.marketIndex=market.length;}
      if(!prev&&priorAppearance.has(w.name))r.seenWeek=wk;
      if(wk<r.week) continue; // keine alten Shows rückwirkend in die Formkurve schreiben
      const before=value(r,c);
      r.week=wk;
      if(mode==='khw') {
        const info=f.get(w.name);
        if(info){
          const e=entry(r,wk);e.elo+=delta.get(w.name)||0;
          if(r.finalWeek===wk&&r.seenWeek!==wk&&r.absence)r.absence--; // nachträgliche Show derselben Woche
          if(r.absence){
            // Den bereits erlittenen Abzug nicht beim ersten Auftritt einfach löschen.
            const debt=Math.min(100,r.absence*c.absence);
            e.adjust-=debt;
            if(r.absence>=c.comebackWeeks)r.comebackPending={peak:r.peak};
            r.absence=0;r.peak=0;
          }
          if(info.match && r.comebackPending){
            const boost=info.win?Math.min(c.comebackMax,Math.max(0,r.comebackPending.peak-value(r,c))):0;
            e.adjust+=boost; if(boost>0)r.recent.push({week:wk,text:`Erfolgreiches Comeback (+${round(boost)})`});
            r.comebackPending=null;
          }
          r.seenWeek=wk;
          r.recent.push({week:wk,text:info.details.slice(0,3).join('; ')});
        } else if(delta.has(w.name)) entry(r,wk).elo+=delta.get(w.name);
        if(closeWeek && r.finalWeek!==wk && !alreadyClosed){
          if(r.seenWeek!==wk){
            if(!r.absence)r.peak=Math.max(0,before);
            r.absence++;
            r.recent.push({week:wk,text:w.injury?'Kein Auftritt (Verletzung)':w.unavailable?'Kein Auftritt (nicht verfügbar)':'Kein Auftritt (nicht gebookt)'});
          }
          r.finalWeek=wk;
        }
      }
      persist(st,w,r,c);
    }
    game.momentumShows=done.concat(key).slice(-80);
    if(closeWeek&&!alreadyClosed){
      const ext=externalConfig();
      game.momentumClosedWeek=wk;
      game.momentumMarket=market.concat({week:wk,swing:ext.externalSwing,chance:ext.externalSpikeChance,spike:ext.externalSpike,pull:ext.externalMeanPull,legendFactor:ext.legendMomentumFactor});
      // Nur tatsächliche Wechsel schreiben. Dieselbe atomare Abrechnung schützt Marktwoche und Historie gemeinsam.
      K.rosterLifecycle?.simulateTransfers(st,m,wk,ext.promotionChangeChance,randomOf);
    }
  }
  // Admin-Korrektur ist neuer Ausgangspunkt, keine rückwirkende Änderung von Verträgen oder Elo.
  function setValue(st,w,wk,n){const c=config(),r=st.wrestlers[w.name]?.momentumState||fresh(w,wk),v=round(n);if(r.mode==='external')syncExternal(r,w,st.game.momentumMarket||[]);Object.assign(r,{mode:internal(w)?'khw':'external',week:wk,anchor:v,anchorWeek:wk,external:v,marketIndex:(st.game.momentumMarket||[]).length,events:[],recent:[{week:wk,text:'Momentum im Admin angepasst'}],absence:0,peak:0,comebackPending:null});persist(st,w,r,c);}
  function changeMode(st,w,wk,mode){
    const r=st.wrestlers[w.name]?.momentumState||fresh(w,wk),market=st.game.momentumMarket||[];
    if(r.mode==='external')syncExternal(r,w,market);
    transition(r,mode,wk,config());r.marketIndex=market.length;persist(st,w,r,config());
  }
  // Beim Karrierewechsel die bis dahin unter dem alten Status berechnete Marktform einfrieren.
  // Sonst würden zurückliegende Wochen beim Wechsel von Legende zu Aktiv neu bewertet.
  function syncCareer(st,w,wk){
    const r=st.wrestlers[w.name]?.momentumState||fresh(w,wk);
    if(r.mode!=='external')return;
    syncExternal(r,w,st.game.momentumMarket||[]);
    r.week=wk;
    persist(st,w,r,config());
  }
  function applyOne(w,c=config(),market=K.store?.state.game.momentumMarket||[]){
    const r=w.momentumState,external=r?.mode==='external'||(!r&&!internal(w));
    const v=external?marketView(r,w.name,market,K.career?.isRetired(w)):null;
    w.momentum=v?v.value:value(r,c);
    w.momentumHistory=(v?v.history:r?.history||[]).slice(-c.weeks);
    w.momentumRecent=v?v.recent:r?.recent||[];
    w.momentumTrend=w.momentumHistory.length>1?w.momentum-w.momentumHistory[0][1]:0;
  }
  function apply(m){const c=config(),market=K.store?.state.game.momentumMarket||[];m.roster.forEach(w=>applyOne(w,c,market));}
  function priceFactor(w,c){const p=clamp(finite(c?.momentumPercent,50),0,100);return 1+round(finite(w?.momentum,0))*p/10000;}
  function context(m,w){if(!w?.name)return '';const v=round(finite(w.momentum,0)),r=w.momentumState,rec=(w.momentumRecent||r?.recent||[]).filter(x=>m.curWeek==null||m.curWeek-x.week<config().weeks).slice(-5).map(x=>`${K.weekText?K.weekText(x.week,m.curYear):'Woche '+x.week}: ${x.text}`).join('; ');const mood=label(v);return `${w.name}: Momentum ${signed(v)}/100 (${mood}), Entwicklung ${signed(w.momentumTrend||0)}. ${w.contracted?'KHW-Vertrag: Hype beeinflusst auch Zufriedenheit mit der Liga; Verletzung/Abwesenheit nicht als Absicht der Leitung deuten.':'Extern/ohne Vertrag: ausschließlich Faninteresse und Marktwert, keine Aussage über Loyalität zu KHW.'}${K.career?.isRetired(w)?' Karriere Status: Legende / Ruhestand; einzelne Auftritte bleiben möglich.':''}${rec?' Jüngste belegte Entwicklung: '+rec+'.':' Noch keine erfasste Entwicklung seit Einführung.'}`;}
  const promptRule='Momentum gehört ausschließlich zu den ausdrücklich genannten Wrestlern, nicht zu anderen Personen oder Organisationen. Bei einem Wrestler als Gesprächspartner hat sein eigenes Momentum Vorrang vor zufälliger Tonality bei der Haltung zur Liga; Tonality bestimmt nur die Ausdrucksweise, nicht die Zufriedenheit. Hohes internes Momentum bedeutet Wertschätzung und Zufriedenheit, niedriges kann nachvollziehbare Kritik erzeugen. Bei hohem internem Momentum keine Austrittsdrohung allein wegen frecher Tonality. Externes Momentum sagt nichts über die Bindung an KHW. Keine realen Kündigungen, Verträge, Boni oder Spielwerte erfinden; Entscheidungen und konkrete Würfelergebnisse bleiben verbindlich. Fanreaktionen sind aus der Form abgeleitete Einschätzungen, keine erfundenen Fakten. Begründe Reaktionen mit dem gegebenen Kontext, bleibe knapp.';
  const observerRule='Momentum-Angaben betreffen ausschließlich die namentlich genannten Wrestler als Gesprächsthema oder Gegenstand der Berichterstattung. Der Absender ist kein Wrestler: Keinen Momentum-Wert, Fanbeliebtheit oder Liga-Bindung auf ihn übertragen oder für ihn erfinden. Seine Haltung und Ausdrucksweise ergeben sich wie bisher aus seiner Rolle, seinem Anlass und seiner Tonality. Momentum anderer Wrestler nur als Hintergrund nutzen.';
  function preview(deltas,c=config()){let r={mode:'khw',week:deltas.length-1,anchor:0,anchorWeek:0,events:deltas.map((elo,week)=>({week,elo,adjust:0}))};return value(r,c);}
  K.momentum={defaults,config,externalDefaults,externalConfig,clamp,round,signed,label,weight,value,settle,apply,applyOne,setValue,changeMode,syncCareer,priceFactor,context,promptRule,observerRule,preview,marketView};
})(window.KHW);
