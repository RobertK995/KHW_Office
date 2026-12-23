// Hallenmiete, a second tab under Vertrag. Presentation matches the contract editor.
(function (K) {
  'use strict';
  const R = () => K.venueRental, U = () => K.ui;
  const { esc, eur } = K;
  const S = () => K.store.state;
  const icon = name => U().icon(name);
  const fields = () => K.state.venueRentForm ||= { countryId: 'de', cityId: 'koeln', hallId: '', mode: 'bundle', count: '3', showKey: '' };
  const draft = () => S().drafts.venueRentOffer;
  const step = (no, title, body) => `<div class="form-step"><h4><b>${no}</b>${esc(title)}</h4>${body}</div>`;
  const select = (name, label, values, active) => `<label class="ro"><span>${esc(label)}</span><select class="field" data-vrent-field="${name}" ${values.length ? '' : 'disabled'}>
    <option value="" disabled hidden ${values.some(([id]) => String(id) === String(active)) ? '' : 'selected'}>Bitte wählen</option>${values.map(([id,text]) => `<option value="${esc(id)}" ${String(id) === String(active) ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
  const terms = d => d.terms.length ? d.terms.map(esc).join('<br>') : '<span class="muted">Keine zusätzlichen Bedingungen</span>';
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
          : `${free} von ${d.count} Nutzungen frei${used || reserved ? `<br><small>${reserved} reserviert · ${used} abgerechnet</small>` : ''}`;
        return `<tr><td>${esc(d.venue.stadt)}<br><small>${esc(d.venue.land)}</small></td><td>${esc(d.hallName)}</td>
          <td class="num">${eur(d.price)}</td><td>${description}</td><td>${terms(d)}</td></tr>`;
      }).join('')}</tbody></table></div>`;
  }
  function render(m) {
    const f = fields(), d = draft(), config = R().conf();
    const countries = K.mapVenues.available(S());
    const country = countries.find(c => c.id === f.countryId);
    if (!country) { f.countryId = ''; f.cityId = ''; f.hallId = ''; }
    const cities = (country?.cities || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const city = cities.find(c => c.id === f.cityId);
    if (!city) { f.cityId = ''; f.hallId = ''; }
    const hallOpts = city ? K.mapVenues.halls(city).filter(h => h.id !== R().CASINO).map(h => [h.id, `${h.label} · ${K.fmt(h.capacity)} Plätze`]) : [];
    if (!hallOpts.some(([id]) => id === f.hallId)) f.hallId = '';
    const asked = !!f.hallId && R().requestedThisWeek(S(), f.cityId, f.hallId, m);
    const canQuote = !!f.countryId && !!f.cityId && !!f.hallId && !asked;
    const shows = m.shows.filter(s => !s.ended).map(s => [s.key, `${U().showTitle(s)} · ${fullDate(s.date)}`]);
    const setup = d ? `<p><b>${esc(d.venue.stadt)} · ${esc(d.hallName)}</b><br><span class="muted">${esc(context(d))}</span></p>`
      : `<div class="form-row">${select('countryId', 'Land', countries.map(c => [c.id, c.name]), f.countryId)}
          ${select('cityId', 'Stadt', cities.map(c => [c.id, c.name]), f.cityId)}
          ${select('hallId', 'Veranstaltungsort', hallOpts, f.hallId)}</div>`;
    const offer = d ? `<p><b>${eur(d.price)} pro Show</b><br><span class="muted">Keine Vorauszahlung. Der Mitarbeiterrabatt kommt erst bei der Showabrechnung dazu.</span></p>`
      : `<div class="form-row">${select('mode', 'Mietvertrag', [['fixed','Einzeltermin'], ['bundle','Flexibles Paket']], f.mode)}
        ${f.mode === 'fixed' ? select('showKey', 'Showtermin', shows, f.showKey)
          : `<label class="ro"><span>Nutzungen</span><input type="number" min="2" max="${config.maxBundle}" step="1" class="field" data-vrent-field="count" value="${esc(f.count)}"></label>`}</div>
        <div class="actions"><button type="button" class="btn primary" data-vrent="quote" ${busy || !canQuote ? 'disabled' : ''}>Angebot anfragen</button></div>
        <p class="hint">${asked ? 'Für diese Halle wurde in dieser Spielwoche (' + esc(K.rules.contract.weekLabel(m)) + ') bereits ein Angebot eingeholt. Ein neues gibt es ab der nächsten Woche.' : 'Pro Veranstaltungsort gibt es ein Angebot je Spielwoche.'}</p>`;
    const actions = d ? `<p>${terms(d)}</p><div class="actions"><button type="button" class="btn primary" data-vrent="accept" ${busy ? 'disabled' : ''}>Mietvertrag abschließen</button>
      <button type="button" class="btn text" data-vrent="discard" ${busy ? 'disabled' : ''}>Angebot verwerfen</button></div>` : U().empty('Die Bedingungen erscheinen mit dem Angebot.');
    const negotiate = !d ? U().empty('Frag zuerst ein Angebot an.') : d.counter
      ? `<p>${d.counter.agreed ? 'Gegenangebot angenommen.' : 'Gegenangebot abgelehnt. Das vorherige Angebot bleibt bestehen.'}</p>`
      : `<p class="hint">Du kannst einmal einen niedrigeren Preis pro Show vorschlagen.</p>
         <label class="ro"><span>Gegenangebot (€ pro Show)</span><input type="number" min="0" step="0.01" class="field" id="venue-counter-price"></label>
         <div class="actions"><button type="button" class="btn tonal" data-vrent="counter" ${busy || !d.price ? 'disabled' : ''}>Gegenangebot machen</button></div>`;
    return `<p class="hint">Nur freigeschaltete Hallen. Das HK Casino bleibt in Köln ohne Vertrag zum Festpreis verfügbar.</p>
      <div class="contract-layout"><section class="card form-card"><header class="card-h"><h3>Mietdetails</h3></header>
        ${step('01','Land, Stadt und Veranstaltungsort',setup)}${step('02','Angebot',offer)}${step('03','Bedingungen',actions)}</section>
      <div class="contract-side"><section class="card"><header class="card-h"><h3>Mietübersicht</h3></header><div class="card-b">
        <dl class="summary"><dt>Veranstaltungsort</dt><dd>${d ? esc(d.venue.stadt + ' · ' + d.hallName) : '–'}</dd>
        <dt>Vertrag</dt><dd>${d ? esc(context(d)) : '–'}</dd><dt>Preis pro Show</dt><dd>${d ? eur(d.price) : '–'}</dd>
        <dt>Heute fällig</dt><dd>${eur(0)}</dd><dt>Kontostand</dt><dd>${eur(m.finance.balance)}</dd></dl></div></section>
        <section class="card"><header class="card-h"><h3>Verhandlung</h3></header><div class="card-b">${negotiate}</div></section></div></div>
      ${U().card('Abgeschlossene Mietverträge',archive(m),{icon:'history_edu',cls:'archive'})}`;
  }
  K.renderVenueRental = render;
  document.addEventListener('change', e => {
    const k = e.target.dataset?.vrentField;
    if (!k || draft() || busy) return;
    fields()[k] = e.target.value;
    if (k === 'countryId') fields().cityId = '';
    if (k === 'countryId' || k === 'cityId') fields().hallId = '';
    if (['countryId', 'cityId', 'hallId', 'mode'].includes(k)) K.render();
  });
  document.addEventListener('input', e => {
    if (e.target.dataset?.vrentField === 'count') fields().count = e.target.value;
  });
  document.addEventListener('click', async e => {
    const act = e.target.closest('[data-vrent]')?.dataset.vrent;
    if (!act || e.target.closest('[data-vrent]').disabled || busy || K.state.view !== 'contract' || K.state.contractTab !== 'venues') return;
    const d = draft();
    const proposed = document.getElementById('venue-counter-price')?.value.trim();
    busy = true;
    try {
      if (act === 'accept' && d && !await K.dialog.confirm({
        title: 'Mietvertrag abschließen?', ok: 'Abschließen', icon: 'contract',
        text: `${d.hallName} · ${context(d)}\n${eur(d.price)} pro Show\n\nBezahlt wird erst beim Showabrechnen.`,
      })) return;
      await K.store.venueTransaction(st => {
        if (st.drafts.venueRentOffer?.id !== d?.id || st.drafts.venueRentOffer?.price !== d?.price ||
          !!st.drafts.venueRentOffer?.counter !== !!d?.counter) throw new Error('Das Angebot wurde inzwischen geändert.');
        if (act === 'quote' && !d) st.drafts.venueRentOffer = R().quote(st, fields(), K.model);
        else if (act === 'discard' && d) { R().rememberRequest(st, d, K.model); delete st.drafts.venueRentOffer; }
        else if (act === 'counter' && d && proposed) st.drafts.venueRentOffer = R().counter(d, proposed);
        else if (act === 'accept' && d) { R().sign(st, d, K.model); delete st.drafts.venueRentOffer; }
        else throw new Error('Bitte ein Gegenangebot eingeben.');
      }, R().guards.concat(R().requestGuards, 'drafts/venueRentOffer'));
      if (act === 'accept') K.toast('Mietvertrag abgeschlossen · noch nichts abgebucht');
    } catch (err) { K.toast(err.message); }
    finally { busy = false; K.rebuild(); }
  });
})(window.KHW);
