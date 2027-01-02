// Hallenmiete, a second tab under Vertrag. Presentation matches the contract editor.
(function (K) {
  'use strict';
  const R = () => K.venueRental, U = () => K.ui;
  const { esc, eur } = K;
  const S = () => K.store.state;
  const icon = name => U().icon(name);
  // Just like the wrestler contract, the form belongs to the shared stand, not K.state.
  // Read a fresh copy from the store on every render; rendering must never write to it.
  const FORM = 'venueRentForm';
  const negKey = d => 'venueRentNeg:' + d.id;
  const fields = (st=S(), m=K.model) => {
    const d=m && R().legacyCurrent(st,m);
    const f={countryId:d?.venue.countryId || 'de', cityId:d?.venue.cityId || 'koeln', hallId:d?.venue.halle || '', mode:'bundle',count:'3',showKey:'', ...st.drafts?.[FORM]};
    const country=K.mapVenues.available(st).find(c=>c.id===f.countryId);
    if (!country) f.countryId='';
    const city=country?.cities.find(c=>c.id===f.cityId);
    if (!city) f.cityId='';
    if (!city || !K.mapVenues.halls(city).some(h=>h.id===f.hallId && h.id!==R().CASINO)) f.hallId='';
    const max=Math.min(100,Math.floor(Number(R().conf().maxBundle)||0));
    if (Number(f.count)<2 || Number(f.count)>max || !Number.isInteger(Number(f.count))) f.count=String(Math.min(3,max));
    if (f.showKey && !m?.shows.some(s=>!s.ended && String(s.key)===String(f.showKey))) f.showKey='';
    return f;
  };
  const draft = (m=K.model,f=fields(S(),m)) => R().offerOf(S(),f.cityId,f.hallId,m);
  const edit = (d,st=S()) => ({open:false,picks:[],proposal:'',price:'',...st.drafts?.[negKey(d)]});
  const saveForm = f => K.store.update(st=>{(st.drafts ||= {})[FORM]=f;});
  const changeEdit = (d,fn) => K.store.update(st=>{
    const n=edit(d,st); fn(n);
    (st.drafts ||= {})[negKey(d)]=n;
  });
  const clearEdit = (d,st) => {if(st.drafts) delete st.drafts[negKey(d)];};
  const sameForm = (a,b) => ['countryId','cityId','hallId','mode','count','showKey'].every(k=>a[k]===b[k]);
  const sameEdit = (a,b) => a.open===b.open && a.proposal===b.proposal && a.price===b.price && JSON.stringify(a.picks)===JSON.stringify(b.picks);
  const confAI = () => Object.assign({aiSentences:3,aiMaxTokens:200},K.conf.get('contract') || {});
  const world = () => Object.assign(K.conf.defaults('inbox'),K.conf.get('inbox') || {}).system;
  const outcome = d => ({
    abbruch:'Verhandlung abgebrochen. Kein Angebot mehr verfügbar.',
    einig:'Einigung erzielt.',
    mitte:'Letztes Gegenangebot der Hallenleitung.',
    nein:'Gegenangebot abgelehnt. Das ursprüngliche Angebot bleibt bestehen.',
  })[d.answer?.outcome] || '';
  const buttonIcons = {quote:'send',accept:'task_alt','open-neg':'handshake',negotiate:'handshake',retry:'refresh'};
  const btn = (label,act,cls='primary',disable=false) => `<button type="button" class="btn ${cls}" data-vrent="${act}" ${disable?'disabled':''}>${buttonIcons[act]?icon(buttonIcons[act]):''}${esc(label)}</button>`;
  const step = (no, title, body) => `<div class="form-step"><h4><b>${no}</b>${esc(title)}</h4>${body}</div>`;
  const select = (name, label, values, active) => `<label class="ro"><span>${esc(label)}</span><select class="field" data-vrent-field="${name}" ${values.length ? '' : 'disabled'}>
    <option value="" disabled hidden ${values.some(([id]) => String(id) === String(active)) ? '' : 'selected'}>Bitte wählen</option>${values.map(([id,text]) => `<option value="${esc(id)}" ${String(id) === String(active) ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
  const terms = d => d.terms.length ? d.terms.flatMap(t => String(t).split(/\s+(?=Ersatztermin:)/i)).map(esc).join('<br>') : '<span class="muted">Keine zusätzlichen Bedingungen</span>';
  const ro = (label,html) => `<label class="ro"><span>${esc(label)}</span><div class="ro-box">${html}</div></label>`;
  const offerDetails = (d,actions='') => `<div class="offer"><div class="offer-h"><small class="sub">Angebot</small>${d.accepted?'<span class="chip accent">angenommen</span>':''}</div>
    <div class="form-row one-two">${ro('Preis pro Show',`<b>${eur(d.price)}</b>`)}${ro('Bedingungen',d.terms.length?terms(d):'Die Hallenleitung verlangt keine Besonderheiten.')}</div>
    <p class="hint">Keine Vorauszahlung. Der Mitarbeiterrabatt kommt erst bei der Showabrechnung dazu.</p>${actions}</div>`;
  const fullDate = d => d ? [R().weekLabel(d), K.WEEKDAYS[d.dow], d.year ? `Jahr ${d.year}` : ''].filter(Boolean).join(' · ') : '–';
  const context = d => d.mode === 'fixed' ? fullDate(d.date) : `${d.count} Shows ohne feste Termine`;
  let busy = false;

  function archive(m) {
    const list = R().dealsOf(S()).sort((a,b) => b.signed - a.signed);
    if (!list.length) return U().empty('Noch kein Mietvertrag abgeschlossen.');
    return `<div class="table-wrap"><table class="table"><thead><tr><th>Stadt</th><th>Veranstaltungsort</th><th>Preis pro Show</th><th>Termin / Nutzungen</th><th>Bedingungen</th></tr></thead>
      <tbody>${list.map(d => {
        const { free, used, reserved } = R().usage(S(), d);
        const show = d.mode === 'fixed' && m.shows.find(s => String(s.key) === d.showKey);
        const sameDate = show && ['year','month','day'].every(k => show.date[k] === d.date[k]);
        const status = used ? 'Abgerechnet' : !sameDate || show.ended ? 'Termin nicht mehr verfügbar' : reserved ? 'Reserviert' : 'Verfügbar';
        const description = d.mode === 'fixed' ? `${esc(fullDate(d.date))}<br><small>${esc(status)}</small>`
          : `${R().freeLabel(d, free)}${used || reserved ? `<br><small>${reserved} reserviert · ${used} abgerechnet</small>` : ''}`;
        return `<tr><td>${esc(d.venue.stadt)}<br><small>${esc(d.venue.land)}</small></td><td>${esc(d.hallName)}</td>
          <td class="num">${eur(d.price)}</td><td>${description}</td><td>${terms(d)}</td></tr>`;
      }).join('')}</tbody></table></div>`;
  }
  function render(m) {
    const f = fields(), config = R().conf();
    const countries = K.mapVenues.available(S());
    const country = countries.find(c => c.id === f.countryId);
    const cities = (country?.cities || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const city = cities.find(c => c.id === f.cityId);
    const hallOpts = city ? K.mapVenues.halls(city).filter(h => h.id !== R().CASINO).map(h => [h.id, `${h.label} · ${K.fmt(h.capacity)} Plätze`]) : [];
    const d=draft(m,f), waiting=R().pending(d), active=R().activeOffer(d);
    const asked = !!f.hallId && R().requestedThisWeek(S(), f.cityId, f.hallId, m);
    // Paketgröße kommt weiterhin aus dem Regelwerk (dort 2–100 Nutzungen).
    const maxBundle = Math.min(100,Math.floor(Number(config.maxBundle)||0));
    const bundleCounts = Array.from({length:Math.max(0,maxBundle-1)},(_,i)=>[String(i+2),String(i+2)]);
    const canQuote = !!f.countryId && !!f.cityId && !!f.hallId && !asked && (f.mode!=='bundle'||bundleCounts.length>0);
    const shows = m.shows.filter(s => !s.ended).map(s => [s.key, `${U().showTitle(s)} · ${fullDate(s.date)}`]);
    const setup = `<div class="form-row">${select('countryId', 'Land', countries.map(c => [c.id, c.name]), f.countryId)}
          ${select('cityId', 'Stadt', cities.map(c => [c.id, c.name]), f.cityId)}
          ${select('hallId', 'Veranstaltungsort', hallOpts, f.hallId)}</div>`;
    const lockedHint = `<p class="hint">Für diese Halle wurde in dieser Spielwoche (${esc(K.rules.contract.weekLabel(m))}) bereits ein Angebot eingeholt. Ein neues gibt es ab der nächsten Woche.</p>`;
    const unavailable=d && !active && !d.accepted;
    const offer = d ? `<div class="form-row two">${ro('Mietvertrag',d.mode==='fixed'?'Einzeltermin':'Flexibles Paket')}${ro(d.mode==='fixed'?'Showtermin':'Nutzungen',esc(context(d)))}</div>${lockedHint}`
      : `<div class="form-row two">${select('mode', 'Mietvertrag', [['fixed','Einzeltermin'], ['bundle','Flexibles Paket']], f.mode)}
        ${f.mode === 'fixed' ? select('showKey', 'Showtermin', shows, f.showKey)
          : select('count','Nutzungen',bundleCounts,f.count)}</div>
        <div class="actions">${btn('Angebot anfragen','quote','primary',busy||!canQuote)}</div>
        ${asked ? lockedHint : '<p class="hint">Pro Veranstaltungsort gibt es ein Angebot je Spielwoche.</p>'}`;
    const actions = !d ? U().empty('Die Bedingungen erscheinen mit dem Angebot.')
      : waiting ? '<p class="hint">Die Antwort wird gerade geschrieben.</p>'
      : d.accepted ? `<div class="notice ok">${icon('task_alt')}<div><b>Mietvertrag abgeschlossen.</b><span>Steht unten im Archiv.</span></div></div>${offerDetails(d)}`
      : d.discarded || d.answer?.outcome==='abbruch' ? `<div class="notice">${icon('event_busy')}<div><b>${d.discarded?'Angebot verworfen.':'Verhandlung abgebrochen.'}</b><span>Ein neues Angebot gibt es ab der nächsten Spielwoche.</span></div></div>`
      : offerDetails(d,`<div class="actions">${btn('Mietvertrag abschließen','accept','primary',busy)}${btn('Angebot verwerfen','discard','text',busy)}</div>`);
    const form=d && edit(d);
    const results=new Map((d?.answer?.results || []).map(r=>[r.name,r.result]));
    const checks=d && `<ul class="checks ${!d.answer && form.open ? 'live' : ''}">${(d.rolls || m.contract.skills).map(r=>{
      const on=(d.answer?d.picks:form.picks || []).includes(r.name);
      return `<li class="${on?'on':''}" ${!d.answer && !d.counter && active && form.open ? 'data-vrent="pick" data-skill="'+esc(r.name)+'"':''}><span class="tick">${on?icon('check'):''}</span><span>${esc(r.name)}</span>${on && !waiting && results.has(r.name)?U().resChip(results.get(r.name)):''}<b title="Stufe">${K.fmt(r.lvl)}</b></li>`;
    }).join('')}</ul>`;
    const mine=d && [d.proposal,d.counterPrice!=null?'Gegenangebot: '+eur(d.counterPrice):''].filter(Boolean).join('\n');
    const talk=d?.answer && U().thread([mine?{who:'me',text:mine}:null,!waiting?{who:'gm',text:d.answer.text}:null].filter(Boolean));
    const negotiate = !d ? U().empty('Frag zuerst ein Angebot an.')
      : d.answer ? checks+talk+(waiting ? '<p class="hint">Die Hallenleitung antwortet gerade …</p>' :
        `<p class="hint">${esc(outcome(d))}</p>${d.answer.placeholder && !d.accepted && !d.discarded ? '<p class="hint">Antwort nach Regel. Die KI kann erneut gefragt werden, ohne neu zu würfeln.</p>'+btn('KI erneut fragen','retry','tonal',busy):''}`)
      : d.counter ? `<p>${d.counter.agreed?'Gegenangebot angenommen.':'Gegenangebot abgelehnt. Das ursprüngliche Angebot bleibt bestehen.'}</p>`
      : !active ? '<p class="hint">Keine Verhandlung.</p>'
      : form.open ? `<p class="hint">Wähle die Fertigkeiten. Die Würfe der Spielleitung bleiben verdeckt.</p>${checks}
        <label class="ro"><span>Unser Vorschlag</span><textarea class="field area" id="venue-proposal" data-vrent-offer="${esc(d.id)}" rows="3" placeholder="Was bieten wir an, worauf bestehen wir?">${esc(form.proposal)}</textarea></label>
        <label class="ro"><span>Gegenangebot (€ pro Show)</span><input type="number" min="0" step="0.01" class="field" id="venue-counter-price" data-vrent-offer="${esc(d.id)}" value="${esc(form.price)}"><small>Leer lassen, um nur Bedingungen zu verhandeln.</small></label>
        <div class="actions">${btn('Verhandlung starten','negotiate','primary',busy)}${btn('Abbrechen','close-neg','text',busy)}</div>`
      : `<p class="hint">Einmal nachverhandeln: Fertigkeitswürfe bestimmen Preis und Ausgang. Bei einem Abbruch entfällt das Angebot.</p>${btn('Nachverhandeln','open-neg','tonal',busy)}`;
    return `<p class="hint">Nur freigeschaltete Hallen. Das HK Casino bleibt in Köln ohne Vertrag zum Festpreis verfügbar.</p>
      <div class="contract-layout"><section class="card form-card"><header class="card-h"><h3>Mietdetails</h3></header>
        ${step('01','Land, Stadt und Veranstaltungsort',setup)}${step('02','Angebot für',offer)}${step('03','Bedingungen',actions)}</section>
      <div class="contract-side"><section class="card"><header class="card-h"><h3>Mietübersicht</h3></header><div class="card-b">
        <dl class="summary"><dt>Veranstaltungsort</dt><dd>${d ? esc(d.venue.stadt + ' · ' + d.hallName) : '–'}</dd>
        <dt>Vertrag</dt><dd>${d ? esc(context(d)) : '–'}</dd><dt>Preis pro Show</dt><dd>${d && !waiting && !unavailable ? eur(d.price) : '–'}</dd>
        <dt>Heute fällig</dt><dd>${eur(0)}</dd><dt>Kontostand</dt><dd>${eur(m.finance.balance)}</dd></dl></div></section>
        <section class="card"><header class="card-h"><h3>Verhandlung</h3></header><div class="card-b">${negotiate}</div></section></div></div>
      ${U().card('Abgeschlossene Mietverträge',archive(m),{icon:'history_edu',cls:'archive'})}`;
  }
  K.renderVenueRental = render;
  document.addEventListener('change', e => {
    const k = e.target.dataset?.vrentField;
    if (!k || busy || (draft() && !['countryId','cityId','hallId'].includes(k))) return;
    if (K.state.view !== 'contract' || K.state.contractTab !== 'venues') return;
    const f=fields();
    f[k] = e.target.value;
    if (k === 'countryId') f.cityId = '';
    if (k === 'countryId' || k === 'cityId') f.hallId = '';
    saveForm(f);
    if (['countryId', 'cityId', 'hallId', 'mode'].includes(k)) K.render();
  });
  document.addEventListener('input', e => {
    if (K.state.view !== 'contract' || K.state.contractTab !== 'venues') return;
    const d=draft();
    if (!R().activeOffer(d) || d.answer || d.counter || !edit(d).open || e.target.dataset?.vrentOffer!==d.id) return;
    if (e.target.id==='venue-proposal') changeEdit(d,n=>{n.proposal=e.target.value;});
    if (e.target.id==='venue-counter-price') changeEdit(d,n=>{n.price=e.target.value;});
  });

  function aiMessages(d) {
    const c=confAI(), a=d.answer;
    const result=a.outcome==='abbruch'?'Die Verhandlung wird abgebrochen, das Angebot entfällt.':
      a.outcome==='nein'?'Das Gegenangebot wird abgelehnt. Ursprünglicher Preis und Bedingungen bleiben.':
      `Einigung oder letztes Angebot: ${eur(d.price)} pro Show.`;
    return [{role:'system',content:`${world()} Du sprichst als Hallenleitung, höchstens ${c.aiSentences} Sätze. Du darfst den festgelegten Ausgang, den Preis, den Termin und die Nutzungszahl nicht ändern.`},
      {role:'user',content:[`Hallenmiete: ${d.hallName}, ${d.venue.stadt}, ${d.venue.land}. ${context(d)}.`,
        `Erstangebot ${eur(d.initialPrice)} pro Show; Bedingungen: ${(d.initialTerms||[]).join('; ') || 'keine'}.`,
        d.proposal?'Vorschlag von KHW: '+d.proposal:'',
        d.counterPrice!=null?'Gegenangebot: '+eur(d.counterPrice):'',
        'Fertigkeitswürfe: '+(a.results||[]).map(r=>r.name+' ('+r.result+')').join(', '),
        'Ausgang steht fest: '+result,
        'Schreibe nur die Antwort der Hallenleitung in wörtlicher Rede.'+(a.outcome==='einig'||a.outcome==='mitte'?' Letzte Zeile: [Bedingungen: vereinbarte Bedingungen knapp, mit ; getrennt, ohne Preis/Termin/Nutzungszahl, oder „keine“]':'')
      ].filter(Boolean).join('\n')}];
  }
  async function answerAI(snap,token) {
    let raw,error;
    try {raw=await K.ai.chat(aiMessages(snap),{maxTokens:confAI().aiMaxTokens});}
    catch(e){error=e.message||String(e);}
    const persist = () => K.store.venueTransaction(st=>{
      const current=st.venueRentals?.offers?.[R().keyOf(snap)];
      if (current?.id!==snap.id) return;
      const next=R().finishAnswer(current,token,raw,error);
      if(next) R().saveOffer(st,next);
    },['venueRentals/offers']);
    try { await persist(); }
    catch(e) {
      // The other player may have edited a different hall while the AI wrote.
      // Retry saving the same response after reconciliation, never call AI again here.
      try { await persist(); }
      catch(err) { K.toast('Antwort konnte nicht gespeichert werden. Bitte nach dem Abgleich erneut versuchen.'); }
    }
    K.onRemoteChange();

  }

  document.addEventListener('click', async e => {
    const el=e.target.closest('[data-vrent]'), act=el?.dataset.vrent;
    if (!act || el.disabled || busy || K.state.view !== 'contract' || K.state.contractTab !== 'venues') return;
    const m=K.model, f={...fields()}, d=draft(m,f);
    if (['open-neg','close-neg','pick'].includes(act)) {
      if (!R().activeOffer(d)||d.answer||d.counter) return;
      changeEdit(d,n=>{
        if(act==='open-neg') n.open=true;
        else if(act==='close-neg') Object.assign(n,{open:false,picks:[],proposal:'',price:''});
        else n.picks=n.picks.includes(el.dataset.skill)?n.picks.filter(x=>x!==el.dataset.skill):n.picks.concat(el.dataset.skill);
      });
      K.render(); return;
    }
    const token=crypto.randomUUID(), edits=d && {...edit(d),picks:[...edit(d).picks]};
    let aiSnap=null;
    busy=true;
    try {
      if (act==='accept' && d && !await K.dialog.confirm({
        title:'Mietvertrag abschließen?',ok:'Abschließen',icon:'contract',
        text:`${d.hallName} · ${context(d)}\n${eur(d.price)} pro Show\n\n${d.mode==='fixed'?'Der Veranstaltungsort wird direkt in die Card dieses Termins übernommen und ersetzt die bisherige Auswahl. Du kannst ihn dort weiterhin ändern.\n\n':''}Bezahlt wird erst beim Showabrechnen.`
      })) return;
      aiSnap=await (act==='quote'?K.idbCommit:K.store.venueTransaction)(st=>{
        R().assertWeek(st,m);
        if (!sameForm(fields(st,m),f)) throw new Error('Die Auswahl wurde inzwischen geändert.');
        if (act==='negotiate' && d && !sameEdit(edit(d,st),edits)) throw new Error('Die Verhandlung wurde inzwischen geändert.');
        const current=R().offerOf(st,f.cityId,f.hallId,m);
        if (JSON.stringify(current||null)!==JSON.stringify(d||null)) throw new Error('Das Angebot wurde inzwischen geändert.');
        R().migrateLegacy(st,m);
        const fresh=R().offerOf(st,f.cityId,f.hallId,m);
        if (act==='quote' && !fresh) {
          const prior=st.venueRentals?.offers?.[R().requestKey(f.cityId,f.hallId)];
          if(prior) clearEdit(prior,st);
          R().quote(st,f,m);return null;
        }
        if (!fresh) throw new Error('Das Angebot ist nicht mehr verfügbar.');
        if (act==='retry') {
          const claimed=R().claimAnswer(fresh,token);
          R().saveOffer(st,claimed);return claimed;
        }
        if (!R().activeOffer(fresh)||R().pending(fresh)) throw new Error('Dieses Angebot ist nicht mehr verfügbar.');
        if (act==='discard') {R().saveOffer(st,{...fresh,discarded:true});clearEdit(fresh,st);}
        else if (act==='accept') {R().sign(st,fresh,m);R().saveOffer(st,{...fresh,accepted:true});clearEdit(fresh,st);}
        else if (act==='negotiate') {
          const negotiated=R().negotiate(fresh,edits,m);
          const claimed=R().claimAnswer(negotiated,token);
          R().saveOffer(st,claimed);clearEdit(fresh,st);return claimed;
        } else throw new Error('Unbekannte Aktion.');
        return null;
      },R().guards.concat(R().requestGuards,['drafts/'+FORM],d?['drafts/'+negKey(d)]:[],act==='accept'&&d?.mode==='fixed'?['shows/'+d.showKey]:[]));
      if(act==='accept') K.toast(d.mode==='fixed'?'Mietvertrag abgeschlossen · in der Card reserviert':'Mietvertrag abgeschlossen · noch nichts abgebucht');
    } catch(err){K.toast(err.message);}
    finally {busy=false;K.rebuild();}
    if(aiSnap) await answerAI(aiSnap,token);
  });
})(window.KHW);
