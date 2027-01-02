// KHW Manager – Grundfunktionen: Zugriff auf die Blattdaten und Formatierung.
window.KHW = window.KHW || {};
(function (K) {
  'use strict';

  K.colToNum = s => { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n; };
  K.numToCol = n => { let s = ''; while (n) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = (n - 1 - r) / 26; } return s; };

  /** Deutsche Zahl ("1.234,5 €") oder Zahl → Number; sonst null. */
  K.num = x => {
    if (typeof x === 'number') return Number.isFinite(x) ? x : null;
    if (typeof x !== 'string') return null;
    const t = x.replace(/[€%\s]/g, '').replace(/\./g, '').replace(',', '.');
    if (t === '' || !/^-?\d+(\.\d+)?$/.test(t)) return null;
    return parseFloat(t);
  };

  // Karriere ist unabhängig von der momentanen Einsatzfähigkeit und vom Kadervertrag.
  const RETIRED = 'Legende / Ruhestand', ACTIVE = 'Aktiv';
  const retirementMarker = v => /^legende\s*\/\s*ruhestand$/i.test(String(v||'').trim()) || /^karriere\s+beendet(?:\b|$)/i.test(String(v||'').trim());
  const careerBase = w => w?.careerStatus === RETIRED || w?.careerStatus === ACTIVE ? w.careerStatus :
    w?.legacyRetired || retirementMarker(w?.promotion) || retirementMarker(w?.unavailable) || retirementMarker(w?.injury) ? RETIRED : ACTIVE;
  const careerLabel = w => [careerBase(w), w?.injury ? 'Verletzt' : '', w?.unavailable ? 'Nicht verfügbar' : ''].filter(Boolean).join(' · ');
  K.career = {
    ACTIVE, RETIRED, retirementMarker, base: careerBase, label: careerLabel,
    isRetired: w => careerBase(w) === RETIRED,
    filters: [ACTIVE, RETIRED, 'Verletzt', 'Nicht verfügbar'],
    matches(w, filter) {
      if(!filter) return true;
      if(!w) return false;
      const f=String(filter).toLocaleLowerCase('de');
      if(f==='verletzt') return !!w.injury;
      if(f==='nicht verfügbar'||f==='inaktiv') return !!w.unavailable;
      return careerBase(w).toLocaleLowerCase('de')===f;
    },
    // Historische IDB-Listen mit der alten Schein-Promotion funktionieren weiterhin.
    legacyPromotion: w => w?.promotion&&!retirementMarker(w.promotion) ? w.promotion : careerBase(w)===RETIRED ? RETIRED : '',
    matchesPromotion(w, filter) {return !filter || !!w && (retirementMarker(filter) ? careerBase(w)===RETIRED : String(w.promotion||'').toLocaleLowerCase('de')===String(filter).toLocaleLowerCase('de')); },
    normalize(w) { w.careerStatus=careerBase(w); if(retirementMarker(w.promotion))w.promotion=''; return w; },
  };

  // Geschlecht ausschließlich aus der Datenbank, niemals aus Namen oder Rollen ableiten.
  K.genderLabel = w => w?.gender === 'w' ? 'weiblich' : w?.gender === 'm' ? 'männlich' : 'unbekannt';
  K.genderRule = 'Verwende für genannte Wrestler ausschließlich das angegebene Datenbank-Geschlecht und passende Pronomen. Bei unbekanntem Geschlecht oder nicht eindeutig zugeordneten Personen neutral formulieren (Name/Rolle); bei Gruppen Plural. Nicht aus Namen oder Rollen schließen.';
  K.genderContext = (m, ...parts) => {
    const text=parts.flat(Infinity).filter(Boolean).join(' ');
    const names=new Set();
    const hasName=n=>n && new RegExp('(^|[^\\p{L}\\p{N}_])'+n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'($|[^\\p{L}\\p{N}_])','u').test(text);
    for(const w of m.roster||[]) if(hasName(w.name))names.add(w.name);
    for(const t of m.teams||[])if(hasName(t.name))for(const n of t.members||[])if(m.byName.has(n))names.add(n);
    return names.size ? 'Datenbank-Geschlecht: '+[...names].map(n=>n+' = '+K.genderLabel(m.byName.get(n))).join('; ')+'.' : '';
  };

  /** Spielalter: ganze Jahre; unbekannt bleibt null. */
  K.ageValue = value => {
    const t=String(value ?? '').trim();
    if (!/^\d+$/.test(t)) return null;
    const age=Number(t);
    return Number.isInteger(age) && age>=1 && age<=120 ? age : null;
  };
  // Ein Alterswert wird im Jahr der Eingabe verankert. Der Jahreswechsel ist rein abgeleitet:
  // auch zwei gleichzeitige Clients oder beliebig viele Neuladungen können ihn nicht doppelt zählen.
  K.ageAtYear = (age, anchor, current) => {
    const base=K.ageValue(age);
    if(base===null)return null;
    if(!Number.isInteger(anchor)||!Number.isInteger(current))return base;
    return Math.max(1,base+current-anchor);
  };
  K.ageMatches = (w, min, max) => {
    const hasMin=String(min ?? '').trim()!=='', hasMax=String(max ?? '').trim()!=='';
    if (!hasMin && !hasMax) return true;
    const age=Number.isSafeInteger(w?.age)&&w.age>0?w.age:null, lo=K.ageValue(min), hi=K.ageValue(max);
    return age!==null && (!hasMin || lo!==null && age>=lo) && (!hasMax || hi!==null && age<=hi);
  };

  /** Ein Blatt aus dem API-Abzug. Zelle = [zeile, spalte, wert, anzeige, formel, notiz, hintergrund]. */
  K.Sheet = class {
    constructor(name, raw) {
      this.name = name;
      this.rows = raw.rows || 0;
      this.cols = raw.cols || 0;
      this.merges = raw.merges || [];
      this.map = new Map();
      (raw.cells || []).forEach(c => this.map.set(c[0] * 1000 + c[1], c));
    }
    rc(r, c) { return this.map.get(r * 1000 + c); }
    a1(a) { const m = /^([A-Z]+)(\d+)$/.exec(a); return this.rc(Number(m[2]), K.colToNum(m[1])); }
    _get(a, c, i) { const cell = c === undefined ? this.a1(a) : this.rc(a, c); return cell ? cell[i] : ''; }
    /** Rohwert */      v(a, c) { return this._get(a, c, 2); }
    /** Anzeigetext */  d(a, c) { const x = this._get(a, c, 3); return x == null ? '' : String(x); }
    /** Formel */       f(a, c) { return this._get(a, c, 4); }
    /** Notiz */        note(a, c) { return this._get(a, c, 5); }
    /** Hintergrund */  bg(a, c) { return this._get(a, c, 6); }
    /** Zahl */         n(a, c) { const x = K.num(this.v(a, c)); return x === null ? K.num(this.d(a, c)) : x; }
    /** Checkbox */     b(a, c) { const x = this.v(a, c); return x === true || x === 'TRUE'; }
  };

  const money = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
  const money0 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  K.eur = (x, short) => (x === null || x === undefined || Number.isNaN(x)) ? '–' : (short ? money0 : money).format(x);
  K.fmt = (x, digits = 0) => (x === null || x === undefined || Number.isNaN(x)) ? '–'
    : new Intl.NumberFormat('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x);
  K.elo = x => (x === null || x === undefined) ? '–' : K.fmt(x, 1);

  K.esc = s => String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  /** Text mit Zeilenumbrüchen als HTML */
  K.nl = s => K.esc(s).replace(/\r?\n/g, '<br>');

  K.splitNames = s => String(s || '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);

  /** Fertigkeitsprobe: Stufe gegen Wurf der Spielleitung (aus den Tabellenformeln übernommen). */
  K.skillResult = (lvl, roll) => {
    if (lvl === null || roll === null) return '';
    if (lvl > roll) return lvl - roll >= 3 ? 'Voller Erfolg' : 'Erfolg';
    if (roll > lvl) return roll - lvl >= 3 ? 'Fehlschlag' : 'Gleichstand';
    return 'absoluter Gleichstand';
  };

  /** Beliebtheit / Bindung als Wort (aus den Tabellenformeln übernommen). */
  K.popularityLabel = x => x === null ? '' : x >= 80 ? 'sehr beliebt' : x >= 60 ? 'beliebt' : x >= 40 ? 'neutral' : x >= 0 ? 'unbeliebt' : '';
  K.bondLabel = x => x === null ? '' : x >= 80 ? 'sehr zufrieden / loyal' : x >= 60 ? 'zufrieden / vertrauensvoll' : x >= 40 ? 'neutral' : x >= 0 ? 'verbittert / feindselig' : '';

  /** Liest das Zieldatum aus einer Countdown-Formel: DATE(J;M;T)+TIME(h;m;s). */
  K.countdownTarget = formula => {
    const m = /DATE\((\d+);(\d+);(\d+)\)\+TIME\((\d+);(\d+);(\d+)\)/.exec(formula || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
  };
  K.duration = ms => {
    const s = Math.max(0, Math.floor(ms / 1000));
    const p = n => String(n).padStart(2, '0');
    return `${Math.floor(s / 3600)}:${p(Math.floor(s % 3600 / 60))}:${p(s % 60)}`;
  };
})(window.KHW);
