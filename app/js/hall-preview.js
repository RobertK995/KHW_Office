// Hallen-Regelwerk: rein lokale Vorschau und freiwillige, stufenweise Ausfüllhilfe.
(function (K) {
  'use strict';
  const SR = () => K.rules.show;
  const { esc, eur, fmt } = K;
  const N = 300;
  const avg = a => a.reduce((x,y)=>x+y,0)/a.length;
  const sum = a => a.reduce((x,y)=>x+y,0);
  const mid = a => (a[0]+a[1])/2;
  const money = n => eur(n,true);
  const round = (n,step) => Math.round(n/step)*step;
  const validNumber = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const validRange = r => Array.isArray(r) && r.length === 2 && r.every(validNumber) && r[0]<=r[1];
  function validHall(h) {
    return h && Number.isSafeInteger(h.capacity) && h.capacity>0 &&
      [h.price,h.vipPrice].every(a=>Array.isArray(a)&&a.length===2&&a.every(validNumber)) &&
      [h.sold,h.ads,h.vip].every((arr,i)=>Array.isArray(arr)&&arr.length===(i===2?2:3)&&arr.every(validRange)) &&
      validRange(h.insurance) && validNumber(h.rent?.base);
  }
  function seed(seed=0x8abc21) {
    let n=seed>>>0;
    return ()=>{ n=(Math.imul(n,1664525)+1013904223)>>>0; return n/4294967296; };
  }
  function preview(id,h,f,o={},n=N) {
    if (!validHall(h)||!f) return null;
    const random=seed(), records=[];
    const fee=(o.ads?SR().fee('ads',o.discAds):0)+(o.sponsoring?SR().fee('sponsoring',o.discSponsoring):0);
    const opts={ads:!!o.ads,sponsoring:!!o.sponsoring,discount:o.discount||0,
      venuePrice:h.rent.base,previewHall:h,previewRandom:random};
    for(let i=0;i<n;i++) {
      const r=SR().finance({type:o.ppv?'PPV':'Lucky7',venue:{halle:id,stadt:''}},f,opts);
      records.push({...r,total:r.income-fee,local:r.ticketProfit+r.vipProfit});
    }
    const totals=records.map(r=>r.total).sort((a,b)=>a-b);
    const mean=k=>avg(records.map(r=>r[k]));
    const normalMax=sum(h.sold.map(x=>x[1]))+sum(h.vip.map(x=>x[1]));
    const paidMax=normalMax+(o.ads?sum(h.ads.map(x=>x[1])):0)+SR().ticketBonusMax(f);
    return { visitors:mean('visitors'), occupancy:avg(records.map(r=>Math.min(100,r.visitors/h.capacity*100))),
      ticket:mean('ticketRevenue'),vip:mean('vipRevenue'),rent:mean('rent'),insurance:mean('insurance'),
      local:mean('local'),total:mean('total'),p10:totals[Math.floor((n-1)*.1)],p90:totals[Math.ceil((n-1)*.9)],
      loss:totals.filter(x=>x<0).length/n*100,normalMax,paidMax,
      class3Warning:h.noClass3 && (h.sold[2][1]>0 || h.ads[2][1]>0) };
  }

  // Largest remainder allocation, retaining the exact total and the class mix.
  function allocate(total,weights) {
    const wsum=sum(weights);
    if(!wsum) return weights.map(()=>0);
    const raw=weights.map(w=>total*w/wsum), out=raw.map(Math.floor);
    const order=raw.map((x,i)=>[i,x-out[i]]).sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
    let left=total-sum(out);
    for(let i=0;i<left;i++) out[order[i][0]]++;
    return out;
  }
  function proposeSeats(h,o) {
    const capacity=h.capacity;
    const presets={standard:[60,30,10],budget:[70,20,10],premium:[50,30,20]};
    let weights=o.mix==='existing'?h.sold.map(r=>Math.max(0,Number(r[1])||0)):(presets[o.mix]||presets.standard).slice();
    if(h.noClass3) weights[2]=0;
    if(!sum(weights)) weights=h.noClass3?[70,30,0]:[60,30,10];
    const max=Math.floor(capacity*o.high/100), min=Math.floor(capacity*o.low/100);
    const vipMax=Math.round(max*o.vip/100), regularMax=max-vipMax;
    const full=[...allocate(regularMax,weights),...allocate(vipMax,[70,30])];
    const low=allocate(min,full);
    const ranges=full.map((n,i)=>[Math.min(n,low[i]),n]);
    const adMax=Math.min(capacity-max,Math.floor(capacity*o.ads/100));
    const ads=allocate(adMax,weights).map(x=>[0,x]);
    return {...h,sold:ranges.slice(0,3),vip:ranges.slice(3),ads};
  }
  function admission(h,ppv) {
    const base=h.price[ppv?0:1],vip=h.vipPrice[ppv?0:1];
    return sum(h.sold.map((r,i)=>mid(r)*base*[1,1.5,h.noClass3?0:2][i]))+
      mid(h.vip[0])*vip+mid(h.vip[1])*vip*(ppv?1.5:1.25);
  }

  const settings=()=>K.state.hallPreview ||= {ppv:false,ads:false,sponsoring:false,discount:0,discAds:0,discSponsoring:0};
  const sel=(key,label,options,v)=>`<label class="ro"><span>${esc(label)}</span><select class="field" data-hsim="${key}">${options.map(([id,text])=>`<option value="${id}" ${String(id)===String(v)?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
  const discounts=()=>[...new Set([0,...K.conf.get('finance').discounts,100])].sort((a,b)=>a-b).map(n=>[n,n+' %']);
  const signed=n=>`<b class="${n<0?'neg':'pos'}">${money(n)}</b>`;
  function warnings(r,h) {
    if(!r) return 'Werte prüfen: Kapazität, Preise und Von-bis-Bereiche';
    const a=[];
    if(r.normalMax>h.capacity) a.push('Regulär/VIP: '+fmt(r.normalMax-h.capacity)+' über Kapazität');
    if(r.paidMax>h.capacity) a.push('Inkl. Boni: bis '+fmt(r.paidMax-h.capacity)+' über Kapazität');
    if(r.class3Warning) a.push('Klasse 3 deaktiviert, aber Tickets vorhanden');
    if(r.loss>=50) a.push('Häufiger Verlust');
    return a.join(' · ') || '–';
  }
  function render(m) {
    if(!m) return '';
    const o=settings(), f=m.finance, ds=discounts();
    const rows=SR().hallTypes().map(h=>{
      const r=preview(h.id,h,f,o);
      const v=r?[fmt(r.visitors)+' / '+fmt(r.occupancy,1)+' %',money(r.ticket),money(r.vip),money(r.rent),money(r.insurance),signed(r.local),signed(r.total),money(r.p10)+' – '+money(r.p90),fmt(r.loss,0)+' %']:Array(9).fill('–');
      return `<tr><td><button class="btn text sm" data-hsim-open="${esc(h.id)}">${esc(h.name)}</button><br><small>${fmt(h.capacity)} Plätze · PK 1 ${eur(h.price[+!o.ppv])}</small></td>
        ${v.map(x=>`<td class="num">${x}</td>`).join('')}<td><small class="${warnings(r,h)==='–'?'muted':'neg'}">${esc(warnings(r,h))}</small></td></tr>`;
    }).join('');
    return `<section class="card rw-card"><header class="card-h"><h3><span class="ms">monitoring</span>Abrechnungsvorschau · Hallenvergleich</h3></header>
      <div class="card-b"><p class="hint">300 simulierte Shows je Hallentyp mit eurem aktuellen Followerstand (${fmt(f.followers)}) und Finanzen-Regelwerk. Gleiche Zufallsfolge für alle Hallen. Keine Buchung, kein KI-Aufruf. Die Miete entspricht hier der Grundmiete vor gewählten Rabatten, nicht einem bereits unterschriebenen Vertrag.</p>
      <div class="grid g-3 tight">${sel('ppv','Showtyp',[[0,'Normale Show'],[1,'PPV']],+o.ppv)}
        ${sel('discount','Mietrabatt',ds,o.discount)}
        <label class="check"><input type="checkbox" data-hsim="ads" ${o.ads?'checked':''}> Werbung buchen</label>
        ${o.ads?sel('discAds','Werberabatt',ds,o.discAds):''}
        <label class="check"><input type="checkbox" data-hsim="sponsoring" ${o.sponsoring?'checked':''}> Großes Sponsoring buchen</label>
        ${o.sponsoring?sel('discSponsoring','Sponsoringrabatt',ds,o.discSponsoring):''}
      </div>
      <div class="table-wrap"><table class="table rw-table"><thead><tr><th>Halle</th><th>Ø Besucher / Auslastung</th><th>Ø Tickets</th><th>Ø VIP</th><th>Ø Miete</th><th>Ø Versicherung</th><th>Ø Hallenergebnis</th><th>Ø Show gesamt</th><th>Typische Spanne (10–90 %)</th><th>Verlustchance</th><th>Hinweise</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="hint">Hallenergebnis = Tickets + VIP − Miete − Versicherung. Show gesamt enthält auch Streaming, Merch, Sponsoring und Werbe-/Extra-Kosten, aber keine Wette. Auslastung wie in der Live-Abrechnung (ohne Bonus-Tickets, auf 100 % begrenzt); Warnungen zeigen mögliche Mehrverkäufe an. Die Spanne enthält die mittleren 80 % der Simulation, keine garantierten Grenzen.</p>
      <p class="hint">Klicke auf eine Halle, um ihre Werte zu bearbeiten, oder nutze dort die Ausfüllhilfe. Keine Werte werden automatisch geändert.</p></div></section>`;
  }

  const field=(id,label,value,hint)=>({id,label,value,type:'number',step:'any',hint});
  const number=v=>v===''?NaN:Number(v);
  const inRange=(v,a,b)=>Number.isFinite(number(v))&&number(v)>=a&&number(v)<=b;
  async function askStep(opts,valid) {
    let fields=opts.fields;
    for(;;) {
      const v=await K.dialog.form({...opts,fields});
      if(!v) return null;
      if(valid(v)) return v;
      K.toast('Bitte gültige Werte innerhalb der angegebenen Bereiche eingeben.');
      fields=fields.map(f=>({...f,value:v[f.id]}));
    }
  }
  function comparisons(id,old,h,f) {
    return ['Normal','PPV'].map((l,i)=>{
      const o={ppv:!!i}, a=preview(id,old,f,o), b=preview(id,h,f,o);
      return `<h5>${l}</h5><p>Ø Show gesamt: ${a?money(a.total):'–'} → ${signed(b.total)}<br>
      Ø Hallenergebnis: ${a?money(a.local):'–'} → ${signed(b.local)}<br>
      Ø Auslastung: ${fmt(b.occupancy,1)} % · Verlustchance: ${fmt(b.loss)} %<br><small>${esc(warnings(b,h))}</small></p>`;
    }).join('');
  }
  let guiding=false;
  async function guide(id) {
    if(guiding||!K.admin?.on) return;
    guiding=true;
    try {
      const original=SR().HALLS[id];
      if(!original||!Number.isSafeInteger(original.capacity)||original.capacity<=0) { K.toast('Bitte zuerst eine positive Kapazität hinterlegen.'); return; }
      const baseline=JSON.stringify(original), name=SR().hallLabel(id);
      // Defaults are editable suggestions, not rules. The upper seat range and ads fit inside the hall.
      const a=await askStep({title:name+' · 1/3 Plätze',ok:'Weiter',text:fmt(original.capacity)+' Plätze. Verteile die regulären und VIP-Tickets gemeinsam. Ein Werbepuffer bleibt frei.',
        fields:[field('low','Minimale Auslastung (%)',50,'0–100'),field('high','Maximale Auslastung (%)',85,'mindestens so hoch wie das Minimum'),
          field('vip','VIP-Anteil an verkauften Tickets (%)',3,'0–100'),field('ads','Werbepuffer (% der Kapazität)',10,'Maximum zusammen mit Auslastung: 100 %'),
          {id:'mix',label:'Verteilung der regulären Preisklassen',type:'select',value:'existing',options:[['existing','Bestehende Verteilung'],['standard','Standard · 60/30/10'],['budget','Preisbewusst · 70/20/10'],['premium','Premium · 50/30/20']]}]},
        v=>['low','high','vip','ads'].every(k=>inRange(v[k],0,100))&&number(v.low)<=number(v.high)&&number(v.high)+number(v.ads)<=100.000000001);
      if(!a) return;
      let h=proposeSeats(original,{...a,low:number(a.low),high:number(a.high),vip:number(a.vip),ads:number(a.ads)});
      const p=await askStep({title:name+' · 2/3 Ticketpreise',ok:'Weiter',text:'Preisklasse 1 festlegen. Die anderen Preise folgen weiterhin automatisch den bestehenden Multiplikatoren.',
        fields:[field('normal','Normal · Ticket Klasse 1 (€)',original.price[1]||15),field('ppv','PPV · Ticket Klasse 1 (€)',original.price[0]||20),
          field('vipNormal','Normal · VIP Klasse 1 (€)',original.vipPrice[1]||100),field('vipPpv','PPV · VIP Klasse 1 (€)',original.vipPrice[0]||150)]},
        v=>Object.values(v).every(x=>inRange(x,0,10000000)));
      if(!p) return;
      h={...h,price:[number(p.ppv),number(p.normal)],vipPrice:[number(p.vipPpv),number(p.vipNormal)]};
      const revenue=admission(h,false), insurance=Math.max(0,round(revenue*.05,10));
      const c=await askStep({title:name+' · 3/3 Miete und Versicherung',ok:'Vorschau',text:'Ø Eintritt (normal, ohne Extras): '+money(revenue)+'. Vorschlag: Miete 65 % davon, Versicherung bis ca. 5 %. Werte kannst du frei verändern.',
        fields:[field('rent','Grundmiete (€)',Math.max(0,round(revenue*.65,10))),field('insMin','Versicherung min. (€)',round(insurance*.6,10)),field('insMax','Versicherung max. (€)',insurance)]},
        v=>Object.values(v).every(x=>inRange(x,0,1e12))&&number(v.insMin)<=number(v.insMax));
      if(!c) return;
      h={...h,rent:{...h.rent,base:number(c.rent)},insurance:[number(c.insMin),number(c.insMax)]};
      const yes=await K.dialog.confirm({title:name+' · Vorschlag prüfen',icon:'monitoring',ok:'Werte übernehmen',
        text:'Vergleich mit euren bisherigen Werten (ohne Werbung, Sponsoring, Rabatte). Nur diese Halle wird geändert. Bereits ausgehandelte Mietverträge bleiben unverändert.',
        html:comparisons(id,original,h,K.model.finance)});
      if(!yes||!K.admin?.on) return;
      if(JSON.stringify(SR().HALLS[id])!==baseline) {K.toast('Die Halle wurde inzwischen geändert. Bitte Ausfüllhilfe erneut starten.');return;}
      K.conf.edit('halls', all=>{
        all[id]={...all[id],sold:h.sold,ads:h.ads,vip:h.vip,price:h.price,vipPrice:h.vipPrice,insurance:h.insurance,rent:{...all[id].rent,base:h.rent.base}};
      });
      K.state.rwHall=id; K.rebuild(); K.toast('Vorschlag für '+name+' übernommen');
    } finally { guiding=false; }
  }
  document.addEventListener('change',e=>{
    const key=e.target.dataset?.hsim;
    if(!key||!K.admin?.on||K.state.view!=='rules'||K.state.rwTab!=='halls') return;
    settings()[key]=['ppv','ads','sponsoring'].includes(key)?(e.target.type==='checkbox'?e.target.checked:e.target.value==='1'):Number(e.target.value);
    K.render();
  });
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-hsim-guide],[data-hsim-open]');
    if(!b||!K.admin?.on||K.state.view!=='rules'||K.state.rwTab!=='halls') return;
    e.preventDefault();
    if(b.dataset.hsimGuide) {guide(b.dataset.hsimGuide).catch(err=>K.toast(err.message));return;}
    K.state.rwHall=b.dataset.hsimOpen;K.render();
    requestAnimationFrame(()=>document.querySelector('[data-rwhall="'+CSS.escape(b.dataset.hsimOpen)+'"]')?.scrollIntoView({block:'start'}));
  });
  K.hallPreview={render,preview,proposeSeats,admission,validHall,warnings};
})(window.KHW);
