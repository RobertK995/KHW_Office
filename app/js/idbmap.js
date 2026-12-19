// KHW Manager – Listen-Zuordnung (nur Admin-Modus).
window.KHW = window.KHW || {};
(function (K) {
  'use strict';
  const { esc } = K;
  const icon = n => '<span class="ms" aria-hidden="true">' + n + '</span>';
  const api = () => K.idbApi;
  const types = { mail: 'Mails', meet: 'Termine', news: 'News' };
  const norm = x => String(x || '').toLocaleLowerCase('de').normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss');
  const label = l => l.name || 'Ohne Namen';
  const matches = (q, fields) => norm(q).trim().split(/\s+/).every(word => norm(fields.join(' ')).includes(word));

  K.views.idbmap = {
    title: 'Listen-Zuordnung', icon: 'account_tree', adminOnly: true,
    render(m, st) {
      const lists = api().lists(), links = api().links(), combos = api().combos(), slots = K.idbSlots();
      const names = new Map(lists.map(l => [l.id, l]));
      const categoryOf = s => api().slotCategories(s);
      const base = K.IDB_SLOTS;
      const categories = [...new Set(Object.values(types).concat(base.flatMap(categoryOf)))];
      const area = categories.includes(st.idbMapCategory) || st.idbMapCategory === 'all' ? st.idbMapCategory : categories[0];
      const q = st.idbMapQuery || '';
      const linked = s => (links[s.id] || []).map(id => names.get(id)).filter(Boolean);
      const slotSearch = s => [s.label, s.hint, ...categoryOf(s), ...linked(s).map(label)];
      const slotRow = s => {
        const picked = linked(s);
        const chips = picked.map(l => '<span class="chip map-chip">' + esc(label(l)) +
          '<button type="button" data-map-unlink="' + esc(s.id) + '" data-list="' + l.id + '" aria-label="' + esc('Verbindung zu ' + label(l) + ' lösen') + '" title="Verbindung lösen">' + icon('close') + '</button></span>').join('');
        return '<article class="idm-slot"><div><b>' + esc(s.label) + '</b>' +
          (!s.active ? ' <small>· Inaktiv</small>' : '') + (s.hint ? '<small class="idm-hint">' + esc(s.hint) + '</small>' : '') +
          '<div class="map-chips">' + (chips || '<small class="muted">Keine Liste zugeordnet</small>') + '</div></div>' +
          '<button type="button" class="btn tonal sm" data-idm-link="' + esc(s.id) + '"' +
          (lists.length > picked.length ? '' : ' disabled') + '>' + icon('add') + 'Liste zuordnen</button></article>';
      };
      const comboRow = (c, allowed, sum) => {
        const pct = Math.round((Number(c.weight) || 0) / sum * 100);
        return '<article class="idm-combo"><div class="combo-h"><b>' + esc(c.name) + '</b>' +
          '<label>Gewicht <input class="field combo-w" type="number" min="0" step="1" value="' + (Number(c.weight) || 0) + '" data-combo-w="' + esc(c.id) + '"></label>' +
          '<small class="muted">' + pct + ' %</small><button type="button" class="btn icon" data-combo-rename="' + esc(c.id) + '" aria-label="Kombination umbenennen">' + icon('edit') + '</button>' +
          '<button type="button" class="btn icon" data-combo-del="' + esc(c.id) + '" aria-label="Kombination löschen">' + icon('delete') + '</button></div>' +
          allowed.map(slotRow).join('') + '</article>';
      };
      function renderArea(a) {
        const kind = Object.keys(types).find(k => types[k] === a);
        const direct = base.filter(s => categoryOf(s).includes(a)).filter(s => matches(q, slotSearch(s)));
        const allCombos = kind ? combos.filter(c => c.kind === kind) : [];
        const sum = allCombos.reduce((n, c) => n + (Number(c.weight) || 0), 0) || 1;
        const matchingCombos = allCombos.map(c => [c, slots.filter(s => s.combo === c.id)]).filter(([c, ss]) =>
          matches(q, [a, c.name, ...ss.flatMap(slotSearch)]));
        if (q.trim() && !direct.length && !matchingCombos.length) return '';
        if (!direct.length && !kind) return '';
        const config = kind ? K.COMBO[kind] : null;
        return '<section class="card idm-area"><header class="card-h"><h3>' + esc(a) + '</h3></header>' +
          '<div class="card-b">' + direct.map(slotRow).join('') + (kind ?
            '<div class="idm-combo-title"><div><h4>Kombinationen</h4><small>' + esc(config[1] + ' × ' + config[2]) + '</small></div>' +
            '<button type="button" class="btn text sm" data-combo-add="' + kind + '">' + icon('add') + 'Kombination</button></div>' +
            matchingCombos.map(([c, ss]) => comboRow(c, ss, sum)).join('') +
            (!matchingCombos.length && !q.trim() ? '<p class="hint">Noch keine Kombination für diese Kategorie.</p>' : '') : '') + '</div></section>';
      }
      const buttons = [['all', 'Alle'], ...categories.map(a => [a, a])].map(([value, name]) =>
        '<button type="button" class="btn sm ' + (area === value ? 'tonal' : 'text') + '" data-idm-category="' + esc(value) + '" aria-pressed="' +
        (area === value) + '">' + esc(name) + '</button>').join('');
      const visible = (area === 'all' ? categories : [area]).map(renderArea).join('');
      const unused = api().unusedLists(), removed = api().removedLists();
      return '<div id="idb-map-simple"><p class="hint">Wähle einen Bereich. Unter jeder Verwendung siehst du die Listen, aus denen sie zieht. ' +
        'Bei Postfach-Kombinationen bestimmt das Gewicht, wie oft sie verwendet werden.</p>' +
        '<div class="toolbar wrap idm-categories" aria-label="Verwendung filtern">' + buttons + '</div>' +
        '<label class="idm-search"><span>Zuordnungen durchsuchen</span><input type="search" class="field" id="idm-query" placeholder="Verwendung, Kombination oder Listenname" value="' + esc(q) + '"></label>' +
        '<div class="idm-results">' + (visible || '<p class="empty">Keine passenden Zuordnungen.</p>') + '</div>' +
        '<details class="card idm-advanced"' + (st.idbMapAdvanced ? ' open' : '') + '><summary>Listen verwalten</summary><div class="card-b">' +
        '<div class="map-tidy">' + (unused.length ? '<button type="button" class="btn tonal sm" data-map-tidy>' + icon('cleaning_services') + unused.length +
          ' unbenutzte ' + (unused.length === 1 ? 'Liste' : 'Listen') + ' entfernen</button>' : '<small class="muted">Alle Listen werden genutzt.</small>') +
        (removed.length ? '<button type="button" class="btn text sm" data-map-restore>' + icon('restore') + removed.length + ' entfernte wiederherstellen</button>' : '') + '</div>' +
        '<label class="ro"><span>Listenreihenfolge</span><select class="field" id="idm-order">' +
        lists.map(l => '<option value="' + l.id + '"' + (String(l.id) === st.idbMapOrder ? ' selected' : '') + '>' + esc(label(l)) + '</option>').join('') +
        '</select></label><div class="actions"><button type="button" class="btn text sm" data-idm-move="-1">Nach oben</button><button type="button" class="btn text sm" data-idm-move="1">Nach unten</button></div>' +
        '</div></details></div>';
    },
  };
  const group = K.NAV.find(g => g[0] === 'Admin');
  if (group) group[1].push('idbmap'); else K.NAV.push(['Admin', ['idbmap']]);

  const rerender = selector => {
    const active = document.querySelector('#idb-map-simple .idm-advanced');
    if (active) K.state.idbMapAdvanced = active.open;
    K.render();
    if (selector) document.querySelector(selector)?.focus({ preventScroll: true });
  };
  document.addEventListener('input', e => {
    if (e.target.id !== 'idm-query') return;
    K.state.idbMapQuery = e.target.value;
    const host = document.createElement('template');
    host.innerHTML = K.views.idbmap.render(K.model, K.state);
    document.querySelector('#idb-map-simple .idm-results').replaceChildren(...host.content.querySelector('.idm-results').childNodes);
  });

  async function chooseList(slotId) {
    const slot = K.idbSlots().find(s => s.id === slotId);
    if (!slot) return;
    const excluded = api().links()[slotId] || [];
    const available = api().lists().filter(l => !excluded.includes(l.id)).slice().sort((a, b) => label(a).localeCompare(label(b), 'de'));
    if (!available.length) return;
    const pick = await K.dialog.form({ title: 'Liste zuordnen', text: slot.label, icon: 'link', ok: 'Zuordnen',
      fields: [{ id: 'list', label: 'IDB-Liste', type: 'select', value: '', options: [['', 'Liste auswählen …'], ...available.map(l =>
        [l.id, label(l) + ' · ' + l.entries.length + ' Einträge'])] }] });
    const id = Number(pick && pick.list);
    if (!pick || !pick.list || !available.some(l => l.id === id) || !api().lists().some(l => l.id === id) || !K.idbSlots().some(s => s.id === slotId)) return;
    api().setLink(slotId, id, true); rerender(); K.toast('Liste zugeordnet');
  }

  document.addEventListener('click', e => {
    const t = e.target;
    if (!t.closest('#idb-map-simple')) return;
    const category = t.closest('[data-idm-category]');
    if (category) { K.state.idbMapCategory = category.dataset.idmCategory; rerender('#idb-map-simple [aria-pressed=true]'); return; }
    const addList = t.closest('[data-idm-link]');
    if (addList) { chooseList(addList.dataset.idmLink); return; }
    const un = t.closest('[data-map-unlink]');
    if (un) { api().setLink(un.dataset.mapUnlink, Number(un.dataset.list), false); rerender(); K.toast('Verbindung gelöst'); return; }
    const move = t.closest('[data-idm-move]');
    if (move) {
      const select = document.getElementById('idm-order'), lists = api().lists(), id = Number(select.value);
      const index = lists.findIndex(l => l.id === id), direction = Number(move.dataset.idmMove);
      const next = index >= 0 && lists[index + direction];
      if (next) { K.state.idbMapOrder = select.value; api().moveList(id, next.id, direction > 0); rerender(); }
      return;
    }
    const add = t.closest('[data-combo-add]');
    if (add) { api().addCombo(add.dataset.comboAdd); rerender(); return; }
    const ren = t.closest('[data-combo-rename]');
    if (ren) {
      const c = api().combos().find(x => x.id === ren.dataset.comboRename);
      if (!c) return;
      K.dialog.prompt({ title: 'Kombination umbenennen', label: 'Name', value: c.name }).then(v => { if (v && v.trim()) { api().updateCombo(c.id, { name: v.trim() }); rerender(); } });
      return;
    }
    const del = t.closest('[data-combo-del]');
    if (del) {
      const c = api().combos().find(x => x.id === del.dataset.comboDel);
      if (!c) return;
      K.dialog.confirm({ title: c.name + ' löschen?', icon: 'delete', danger: true, ok: 'Löschen', text: 'Die Listen bleiben erhalten, nur diese Verbindung entfällt.' })
        .then(yes => { if (yes) { api().removeCombo(c.id); rerender(); } });
      return;
    }
    if (t.closest('[data-map-tidy]')) {
      const names = api().unusedLists().map(x => x.name);
      K.dialog.confirm({ title: 'Unbenutzte Listen entfernen?', icon: 'cleaning_services', ok: 'Entfernen', text: names.join('\n') + '\n\nSie lassen sich danach wiederherstellen.' })
        .then(yes => { if (yes) { const n = api().removeUnused(); rerender(); K.toast(n + (n === 1 ? ' Liste entfernt' : ' Listen entfernt')); } });
      return;
    }
    if (t.closest('[data-map-restore]')) { const n = api().restoreRemoved(); rerender(); K.toast(n + (n === 1 ? ' Liste wiederhergestellt' : ' Listen wiederhergestellt')); }
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'idm-order') K.state.idbMapOrder = e.target.value;
    const w = e.target.dataset && e.target.dataset.comboW;
    if (w) { api().updateCombo(w, { weight: Math.max(0, Number(e.target.value) || 0) }); setTimeout(() => rerender(), 0); }
  });
})(window.KHW);
