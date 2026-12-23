// Auswertung im Finanz-Regelwerk. Ausschließlich lokale Simulationen, kein Speichern oder Würfeln im Spiel.
(function(K){
  'use strict';
  const SR=()=>K.rules.show;
  const {esc,eur,fmt}=K;
  const N=400;
  const sum=a=>a.reduce((s,n)=>s+n,0);
  const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
  const range=a=>Array.isArray(a)&&a.length===2&&a.every(number)&&a[0]<=a[1];
  function validFinance(f){
    const c=K.conf.get('finance');
    return f&&number(f.followers)&&number(f.prices?.abo)&&number(f.prices?.ppv)&&
      range(c.stream?.production)&&number(c.stream?.internet)&&range(c.staff)&&
      number(c.fees?.ads)&&number(c.fees?.sponsoring)&&number(c.adDiscount)&&c.adDiscount<=100&&
      Array.isArray(f.tiers)&&f.tiers.length===4&&f.tiers.every(t=>t&&Number.isInteger(t.level)&&t.level>=0&&t.level<=4)&&
      Array.isArray(c.merch)&&c.merch.every(m=>m&&range(m.share)&&range(m.online)&&number(m.price)&&[0,1,2].includes(m.cls??0));
  }
  // Same real calculation as show settlement. Each simulated run starts at its own repeatable seed.
  function seeded(i){
    let s=(Math.imul(i+1,0x9e3779b9)^0x2181ff)>>>0;
    return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
  }
  function simulate(h,f,o={},n=N){
    if(!K.hallPreview.validHall(h)||!validFinance(f)||!Number.isSafeInteger(n)||n<=0) return null;
    const c=K.conf.get('finance'), merch=c.merch;
    let out={tickets:0,streamAds:0,merchAds:0,adDiscount:0,sponsor:0,extraNet:0,
      extraLoss:0,streamCount:0,streamBase:0,streamRevenue:0,streamCost:0,streamNet:0,
      onsite:0,online:0,staff:0,merchNet:0,items:merch.map(()=>0)};
    const costs=(o.ads?SR().fee('ads',o.discAds||0):0)+(o.sponsoring?SR().fee('sponsoring',o.discSponsor||0):0);
    for(let i=0;i<n;i++){
      const r=SR().finance({type:o.ppv?'PPV':'Lucky7',venue:{halle:h.id,stadt:''}},f,
        {ads:!!o.ads,sponsoring:!!o.sponsoring,venuePrice:h.rent.base,previewHall:h,previewRandom:seeded(i)});
      // Read the incremental contributions from the actual calculation, not noisy differences
      // between two independently rolled shows. On-site merch is linear in sold + ads + tier tickets.
      const ticketAds=sum(r.tickets.map(t=>t.price*t.byAds));
      const streamAds=r.stream.price*r.stream.byAds;
      const merchAds=sum(merch.map((m,j)=>{
        const t=r.tickets[m.cls||0], sold=t.sold+t.byAds+t.byTier;
        return sold?r.merch[j].onsite*t.byAds/sold:0;
      }));
      const extraNet=ticketAds+streamAds+merchAds+r.adDiscount+r.sponsorRevenue-costs;
      out.tickets+=ticketAds;
      out.streamAds+=streamAds;
      out.merchAds+=merchAds;
      out.adDiscount+=r.adDiscount;
      out.sponsor+=r.sponsorRevenue;
      out.extraNet+=extraNet;
      out.extraLoss+=extraNet<0?1:0;
      out.streamCount+=r.stream.count+r.stream.byAds+r.stream.byTier;
      out.streamBase+=r.stream.count;
      out.streamRevenue+=r.stream.revenue;
      out.streamCost+=r.stream.cost;
      out.streamNet+=r.streamProfit;
      out.onsite+=sum(r.merch.map(m=>m.onsite));
      out.online+=sum(r.merch.map(m=>m.online));
      out.staff+=r.staffCost;
      out.merchNet+=r.merchProfit;
      out.items.forEach((_,j)=>out.items[j]+=r.merch[j].onsite+r.merch[j].online);
    }
    Object.keys(out).filter(k=>k!=='items').forEach(k=>out[k]/=n);
    out.items=out.items.map(x=>x/n);
    out.costs=costs;
    return out;
  }

  // Search a follower-dependent price window plus the existing price. Refine near the best coarse point;
  // this is a comparison of tested alternatives, not a guaranteed global optimum.
  function prices(h,f,ppv,o={},n=240){
    if(!validFinance(f)||!K.hallPreview.validHall(h)) return [];
    const key=ppv?'ppv':'abo', current=f.prices[key];
    // From the live stream count formula, the base count is zero for every draw beyond this bound.
    const upper=f.followers/(2*(ppv?2250:2300));
    const vals=new Map();
    function test(price,exact=false){
      price=Math.max(0,exact?price:Math.round(price*100)/100);
      if(vals.has(price))return;
      const r=simulate(h,{...f,prices:{...f.prices,[key]:price}},{...o,ppv,sponsoring:false},n);
      vals.set(price,{price,count:r.streamCount,base:r.streamBase,revenue:r.streamRevenue,cost:r.streamCost,net:r.streamNet});
    }
    for(let i=0;i<=12;i++) test(upper*i/12);
    test(current,true);
    const max=()=>[...vals.values()].sort((a,b)=>b.net-a.net||a.price-b.price)[0];
    const coarse=max(), step=upper/12;
    for(let i=-4;i<=4;i++)test(Math.min(upper,coarse.price+step*i/4));
    const best=max();
    const sorted=[...vals.values()].sort((a,b)=>a.price-b.price);
    // Keep comparison compact: current, best, closest alternatives and range endpoints.
    const index=sorted.indexOf(best);
    return sorted.filter((r,i)=>Math.abs(i-index)<=3||r.price===current||i===0||i===sorted.length-1)
      .map(r=>({...r,best:r===best,current:r.price===current}));
  }
  function withFollowers(f,followers){
    if(followers===null||followers===undefined)return f;
    return {...f,followers,tiers:f.tiers.map(t=>({...t,level:t.steps?t.steps.filter(x=>followers>=x).length:t.level}))};
  }
  const settings=()=>K.state.financePreview ||= {hall:'',ppv:false,ads:false,discAds:0,discSponsor:0,followers:null};
  const select=(key,label,options,v)=>`<label class="ro"><span>${esc(label)}</span><select class="field" data-fsim="${key}">${options.map(([id,text])=>`<option value="${esc(id)}" ${String(id)===String(v)?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
  const money=n=>eur(n,true);
  const signed=n=>`<b class="${n<0?'neg':'pos'}">${money(n)}</b>`;
  const td=(html)=>`<td class="num">${html}</td>`;
  const section=(title,icon,body)=>`<section class="card rw-card"><header class="card-h"><h3><span class="ms">${icon}</span>${esc(title)}</h3></header><div class="card-b">${body}</div></section>`;
  const table=(headers,rows)=>`<div class="table-wrap"><table class="table rw-table"><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  function render(m=K.model){
    if(!m)return '';
    const o=settings(), f0=m.finance, c=K.conf.get('finance');
    const f=withFollowers(f0,o.followers);
    const halls=SR().hallTypes(), valid=halls.filter(K.hallPreview.validHall);
    if(!valid.length||!validFinance(f))return section('Finanzvorschau','monitoring','<p class="hint neg">Bitte gültige Hallen-, Finanz- und Preisbereiche hinterlegen. Die Simulation ist momentan nicht verfügbar.</p>');
    const h=valid.find(x=>x.id===o.hall)||valid.find(x=>x.id==='HK Casino')||valid[0];
    const discounts=[...new Set([0,...(c.discounts||[]).filter(n=>number(n)&&n<=100),100])].sort((a,b)=>a-b);
    const ds=discounts.map(n=>[n,n+' %']);
    if(!discounts.includes(o.discAds))o.discAds=0;
    if(!discounts.includes(o.discSponsor))o.discSponsor=0;
    const rows=[['Keine Extras',false,false],['Werbung',true,false],['Großes Sponsoring',false,true],['Werbung + Sponsoring',true,true]].map(([label,ads,sponsoring])=>{
      const r=simulate(h,f,{...o,ads,sponsoring});
      const vals=[money(r.tickets),money(r.streamAds),money(r.merchAds),money(r.adDiscount),money(r.sponsor),money(r.costs),signed(r.extraNet),fmt(r.extraLoss*100,1)+' %'];
      return `<tr><td><b>${label}</b></td>${vals.map(td).join('')}</tr>`;
    }).join('');
    const controls=`<div class="grid g-3 tight" data-fsim-controls>
      ${select('hall','Halle für Extras',valid.map(h=>[h.id,h.name+' · '+fmt(h.capacity)+' Plätze']),h.id)}
      ${select('ppv','Showtyp für Extras',[[0,'Normale Show'],[1,'PPV']],+o.ppv)}
      ${select('discAds','Rabatt auf Werbebuchung',ds,o.discAds)}
      ${select('discSponsor','Rabatt auf Sponsoringbuchung',ds,o.discSponsor)}
      <label class="ro"><span>Follower (nur Vorschau)</span><input type="number" step="1" min="0" max="1000000000" class="field" data-fsim="followers" value="${esc(f.followers)}"></label>
      <button class="btn text sm" data-fsim-reset type="button">Aktuellen Followerstand nutzen</button></div>`;
    const extras=section('Finanzvorschau · Werbung und Sponsoring','monitoring',
      `<p class="hint">${N} simulierte Shows je Variante mit den aktuellen Regeln. Stufen werden anhand des Vorschau-Followerstands berechnet. Vergleich des zusätzlichen Ergebnisses gegenüber derselben Show ohne gebuchte Extras. Kein Speichern oder Kosten im Spiel.</p>${controls}`+
      table(['Variante','Ø Tickets zusätzlich','Ø Streams zusätzlich','Ø Merch zusätzlich','Ø Werbekosten-Nachlass','Ø Sponsoring','Buchungsgebühr','Ø Mehrergebnis','Verlustchance der Extras'],rows)+
      '<p class="hint">Der Mehrwert berücksichtigt auch Merch aus zusätzlichen Tickets und den Werbekosten-Nachlass. Die separat gebuchten Gebühren sind abgezogen. Null = keine Extras. Die Verlustchance bezieht sich nur auf die zusätzlichen Buchungen, nicht auf den gesamten Showgewinn. Kleine Unterschiede sind als Schätzung zu verstehen.</p>');
    const toggle=`<label class="check"><input type="checkbox" data-fsim="ads" ${o.ads?'checked':''}> Zusätzliche Tickets und Streams durch Werbung bei Streaming/Merch einrechnen</label>`;
    const streamTables=[false,true].map(ppv=>{
      const rs=prices(h,f,ppv,o);
      const html=rs.map(r=>`<tr><td>${eur(r.price)} ${r.current?'<span class="chip outline">aktuell</span>':''} ${r.best?'<span class="chip outline">höchster Testwert</span>':''}</td>${[fmt(r.base),fmt(r.count),money(r.revenue),money(r.cost),signed(r.net)].map(td).join('')}</tr>`).join('');
      return `<div><h4>${ppv?'PPV · Preis pro Show':'KHW+ · Monatspreis'}</h4>${table(['Preis','Ø Basiskäufe','Ø Streams inkl. Boni','Ø Einnahmen je Show','Ø Kosten je Show','Ø Streaming-Ergebnis'],html)}</div>`;
    }).join('');
    const streams=section('Streaming · Preisvergleich','live_tv',
      '<p class="hint">Verschiedene Preise werden mit eurem Followerstand durchgerechnet. Der höchste Testwert ist ein Richtwert, keine automatische Preisänderung. Bei KHW+ beträgt der Erlös pro Stream den Monatspreis ÷ 8,5 (auf Cent abgerundet).</p>'+toggle+streamTables+
      '<p class="hint">Je Preis 240 simulierte Shows. Streaming-Ergebnis nach Produktions- und Internetkosten; Werbebuchungsgebühr bleibt beim Extra-Vergleich oben, da Werbung auch Tickets und Merch beeinflusst.</p>');
    const merchRows=halls.map(h=>{
      const r=simulate(h,f,{ads:o.ads,ppv:o.ppv});
      return `<tr><td><b>${esc(h.name)}</b><br><small>${fmt(h.capacity)} Plätze</small></td>${r?[...r.items.map(money),money(r.onsite),money(r.online),money(r.staff),signed(r.merchNet)].map(td).join(''):[...c.merch,0,0,0,0].map(()=>td('–')).join('')}</tr>`;
    }).join('');
    const merch=section('Merchandising · Hallenvergleich','checkroom',
      `<p class="hint">Ø Einnahmen und Ergebnis je Hallentyp mit den aktuellen Ticketbereichen, Artikeln und Stufenboni. ${o.ppv?'PPV':'Normale Show'} · ${o.ads?'mit':'ohne'} zusätzliche Werbetickets. Sortiert nach Kapazität.</p>`+
      table(['Halle',...c.merch.map(m=>m.label),'Ø Vor Ort inkl. Bonus','Ø Online inkl. Bonus','Ø Personal','Ø Merch-Ergebnis'],merchRows)+
      '<p class="hint">Artikelspalten zeigen Vor-Ort- und Online-Einnahmen zusammen; die Stufenboni kommen in den Summenspalten dazu. Merch-Ergebnis nach Personalkosten; weitere Beschaffungskosten sind im Spiel hierfür nicht enthalten.</p>');
    return extras+streams+merch;
  }

  document.addEventListener('change',e=>{
    const key=e.target.dataset?.fsim;
    if(!key||!K.admin?.on||K.state.view!=='rules'||K.state.rwTab!=='finance')return;
    if(key==='followers'){
      const v=Number(e.target.value);
      if(!e.target.value.trim()||!Number.isSafeInteger(v)||v<0||v>1000000000){K.toast('Bitte eine gültige Followerzahl eingeben.');K.render();return;}
      settings()[key]=v;
    }else if(key==='ads')settings()[key]=e.target.checked;
    else if(key==='ppv')settings()[key]=e.target.value==='1';
    else if(key==='hall')settings()[key]=e.target.value;
    else settings()[key]=Number(e.target.value);
    K.render();
  });
  document.addEventListener('click',e=>{
    if(!e.target.closest('[data-fsim-reset]')||!K.admin?.on||K.state.view!=='rules'||K.state.rwTab!=='finance')return;
    settings().followers=null;K.render();
  });
  K.rulePreview=K.rulePreview||{};
  K.rulePreview.finance=render;
  K.financePreview={simulate,prices,validFinance,withFollowers};
})(window.KHW);
