// Kleine, unverbindliche Regelwerk-Vorschauen. Keine Würfe, Buchungen oder Speicherzugriffe.
(function (K) {
  'use strict';
  const P = K.rulePreview ||= {};
  const { esc, eur, fmt } = K;
  const cent = n => Math.round(n * 100) / 100;
  const num = n => fmt(n, Number.isInteger(n) ? 0 : 2);
  const money = n => eur(n, Number.isInteger(n));
  const nonnegative = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  const percent = n => nonnegative(n) && n <= 100;
  const validList = a => Array.isArray(a) && a.length && a.every(nonnegative);
  const rngStats = (values, multiplier, bonus = 0) => {
    const numbers = values.map(x => x * multiplier + bonus);
    return { min: Math.min(...numbers), max: Math.max(...numbers), mean: numbers.reduce((a, b) => a + b, 0) / numbers.length };
  };

  function storyEstimate(c, weeks, mainEvents) {
    if (!Number.isSafeInteger(weeks) || weeks < 1 || !Number.isSafeInteger(mainEvents) || mainEvents < 0 ||
        ![c.skill, c.stars, c.money].every(validList) || ![c.skillFactor, c.meBonus].every(nonnegative)) return null;
    const bonus = mainEvents * c.meBonus;
    return {
      skill: rngStats(c.skill, c.skillFactor * weeks),
      stars: rngStats(c.stars, weeks, bonus),
      money: rngStats(c.money, weeks),
      bonus,
    };
  }

  function rentalEstimate(c, base, count) {
    if (!nonnegative(base) || !Number.isSafeInteger(count) || count < 1 || count > c.maxBundle ||
        ![c.swing, c.conditionChance, c.tradeDiscount, c.counterMax].every(percent)) return null;
    // Exactly the cent rounding at each stage of quote() and negotiate().
    const lo = cent(base * (1 - c.swing / 100)), hi = cent(base * (1 + c.swing / 100));
    const conditionLo = cent(lo * (1 - c.tradeDiscount / 100)), conditionHi = cent(hi * (1 - c.tradeDiscount / 100));
    const afterCondition = c.conditionChance > 0 ? conditionLo : lo;
    const best = cent(afterCondition * (1 - Math.min(35,c.counterMax) / 100));
    return { lo, hi, conditionLo, conditionHi, best, totalLo: cent(best * count), totalHi: cent(hi * count) };
  }

  const card = (title, body) => `<section class="card rw-card"><header class="card-h"><h3><span class="ms">monitoring</span>${esc(title)}</h3></header><div class="card-b">${body}</div></section>`;
  const select = (kind, label, value, options) => `<label class="ro"><span>${esc(label)}</span><select class="field" data-small-preview="${kind}">${options.map(([v, s]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>`;
  const range = (lo, hi, f) => lo === hi ? f(lo) : `${f(lo)} – ${f(hi)}`;
  const statCell = (r, f) => `<td class="num"><b>${f(r.mean)}</b><small>${range(r.min, r.max, f)}</small></td>`;

  P.story = () => {
    const c = Object.assign(K.conf.defaults('stories'), K.conf.get('stories') || {});
    const mainEvents = Math.max(0, Math.min(20, Number(K.state?.previewStoryME) || 0));
    const e = storyEstimate(c, 1, mainEvents);
    if (!e) return card('Belohnungsvorschau · Storylines', '<p class="hint">Bitte Faktoren und Multiplikatoren oben prüfen.</p>');
    const rows = [1, 2, 4, 8, 12].map(w => {
      const r = storyEstimate(c, w, mainEvents);
      return `<tr><td>${w} ${w === 1 ? 'Woche' : 'Wochen'}</td>${statCell(r.skill, num)}${statCell(r.stars, num)}${statCell(r.money, money)}</tr>`;
    }).join('');
    return card('Belohnungsvorschau · Storylines',
      `<div class="grid g-2 tight">${select('story', 'Main-Event-Beteiligte (Beispiel)', mainEvents, Array.from({length: 21}, (_, n) => [n, String(n)]))}</div>
      <p class="hint">Durchschnitt und möglicher Von-bis-Bereich beim Abschluss. Bonus: +${num(e.bonus)} Sterne pro Storyline bei ${mainEvents} Main-Event-Beteiligten, unabhängig von der Dauer. Gleichwahrscheinliche Ziehung je Faktor, auch 0; keine Auszahlung durch die Vorschau.</p>
      <div class="table-wrap"><table class="table rw-table"><thead><tr><th>Dauer</th><th>Skillpunkte</th><th>Sterne inkl. Bonus</th><th>Geld</th></tr></thead><tbody>${rows}</tbody></table></div>`);
  };

  P.rent = () => {
    const c = K.venueRental.conf();
    const max = Number.isSafeInteger(c.maxBundle) && c.maxBundle >= 2 && c.maxBundle <= 100 ? c.maxBundle : 1;
    const count = Math.max(1, Math.min(max, Number(K.state?.previewRentCount) || Math.min(3, max)));
    const rows = K.rules.show.hallTypes().map(h => {
      const base = h.rent?.base;
      if (h.id === K.venueRental.CASINO) return `<tr><td><b>${esc(h.name)}</b><small>Immer verfügbar · kein Mietvertrag</small></td><td class="num">${nonnegative(base) ? money(base) : '–'}</td><td>Festpreis</td><td>–</td><td>–</td><td>–</td></tr>`;
      const r = rentalEstimate(c, base, count);
      if (!r) return `<tr><td>${esc(h.name)}</td><td colspan="5"><small>Werte prüfen</small></td></tr>`;
      return `<tr><td>${esc(h.name)}</td><td class="num">${money(base)}</td><td class="num">${range(r.lo, r.hi, money)}</td><td class="num">${c.conditionChance > 0 ? range(r.conditionLo, r.conditionHi, money) : '–'}</td>
        <td class="num">${money(r.best)}</td><td class="num">${range(r.totalLo, r.totalHi, money)}</td></tr>`;
    }).join('');
    return card('Mietvorschau · Verhandlung',
      `<div class="grid g-2 tight">${select('rent', 'Nutzungen im Beispiel', count, Array.from({length: max}, (_, i) => [i+1, i === 0 ? '1 · Einzeltermin' : (i+1) + ' · flexibles Paket']))}</div>
      <p class="hint">Beim Unterschreiben: <b>0 €</b>. Jede Nutzung wird erst beim Showabrechnen mit vereinbartem Preis bezahlt; der dort gewählte Mitarbeiterrabatt ist hier noch nicht eingerechnet. Ein Paket hat keinen eigenen Mengenrabatt.</p>
      <div class="table-wrap"><table class="table rw-table"><thead><tr><th>Hallentyp</th><th>Grundmiete</th><th>Erstangebot<br><small>je Show, vor Auflagen</small></th><th>Mit negativer Bedingung<br><small>je Show</small></th><th>Möglicher Bestpreis<br><small>je Show</small></th><th>${count === 1 ? 'Einzeltermin' : count + ' Nutzungen'}<br><small>gesamter Mietrahmen</small></th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="hint">Bestpreis nur bei günstigstem Zufallsangebot und, sofern möglich, negativer IDB-Bedingung (−${num(c.tradeDiscount)} %) sowie angenommenem maximalem Gegenangebot (bis −${num(Math.min(35,c.counterMax))} % bei passenden Fertigkeitswürfen). Die Chance auf eine negative Bedingung beträgt höchstens ${num(c.conditionChance / 2)} % bei gefüllter Liste. Je nach Würfen kann die Verhandlung auch scheitern oder abgebrochen werden. Kein garantiertes Angebot, keine Änderung bestehender Verträge.</p>`);
  };
  P.storyEstimate = storyEstimate;
  P.rentalEstimate = rentalEstimate;

  document.addEventListener('change', e => {
    const kind = e.target?.dataset?.smallPreview;
    if (kind !== 'story' && kind !== 'rent') return;
    if (!K.admin?.on || K.state?.view !== 'rules' || K.state.rwTab !== (kind === 'story' ? 'stories' : 'venueRental')) return;
    const n = Number(e.target.value);
    const max = kind === 'story' ? 20 : K.venueRental.conf().maxBundle;
    if (!Number.isSafeInteger(n) || n < (kind === 'story' ? 0 : 1) || n > max) return;
    K.state[kind === 'story' ? 'previewStoryME' : 'previewRentCount'] = n;
    K.render();
    document.querySelector(`[data-small-preview="${kind}"]`)?.focus({preventScroll: true});
  });
})(window.KHW);
