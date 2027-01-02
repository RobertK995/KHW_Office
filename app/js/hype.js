// KHW Manager – Hype-System (Vorschau-Fakten zu einer Show).
// Die ursprüngliche Card.gs-Logik nutzt jetzt den tatsächlichen KHW-Kalender und Show-Namen.
window.KHW = window.KHW || {};
(function (K) {
  function getShowType_(showNo) {
    const g = (showNo - 1) % 5;
    if (g === 4)            return 'PPV';
    if (g === 1 || g === 3) return 'Lucky7';
    return 'TryOut';
  }

  function showNoToMonthLabel_(showNo) {
    const MONTHS = ['Januar','Februar','März','April','Mai','Juni',
                    'Juli','August','September','Oktober','November','Dezember'];
    const monthIdx = Math.min(Math.ceil(showNo / 10) - 1, 11);
    const pos      = ((showNo - 1) % 10) + 1; // 1–10 innerhalb des Monats
    const prefix   = pos <= 4 ? 'Anfang' : pos <= 7 ? 'Mitte' : 'Ende';
    return `${prefix} ${MONTHS[monthIdx]}`;
  }

  /**
   * Zählt wie viele Shows eines bestimmten Typs es bis einschließlich showNo gibt.
   * TryOut: g=0,2 → 2 pro Zyklus | Lucky7: g=1,3 → 2 pro Zyklus | PPV: g=4 → 1 pro Zyklus
   */
  function countShowsOfType_(upToShowNo, type) {
    if (upToShowNo < 1) return 0;
    const gMap   = { TryOut: [0, 2], Lucky7: [1, 3], PPV: [4] };
    const gs     = gMap[type] || [];
    const cycles = Math.floor((upToShowNo - 1) / 5);
    const rem    = (upToShowNo - 1) % 5;
    return cycles * gs.length + gs.filter(g => g <= rem).length;
  }

  // Show-Key und echte Spielwoche statt fortlaufender Nummer des alten Tabellenrasters.
  const formatOf = show => show.series || show.type;
  const showName = show => K.ui?.showTitle(show) || show.name || (show.typeIndex ? `${show.seriesLabel || show.type} #${show.typeIndex}` : show.seriesLabel || show.type);
  const showRef = (show, current) => `${showName(show)} (${K.weekText(K.weekIdx(show.date), current.date.year)})`;
  const weeksAgo = (show, current) => K.weekIdx(current.date) - K.weekIdx(show.date);
  const weekSpan = n => `${n} ${n === 1 ? 'Woche' : 'Wochen'}`;

  /**
   * Gibt alle Wrestlernamen eines Matches zurück (Gewinner, Verlierer, Weitere).
   * Weitere können kommagetrennt sein.
   */
  function getParticipants_(match) {
    const names = new Set();
    if (match.winner) names.add(match.winner);
    if (match.loser)  names.add(match.loser);
    if (match.additional) {
      match.additional
        .split(/[,;\n]+/)
        .map(n => n.trim())
        .filter(Boolean)
        .forEach(n => names.add(n));
    }
    return [...names];
  }

  function buildWrestlerStats_(history, currentShow, allPPVShows) {
    const map = {};

    history.forEach(match => {
      getParticipants_(match).forEach(name => {
        if (!name) return;
        if (!map[name]) map[name] = {
          matches: [],
          lastByType: Object.create(null),
        };
        map[name].matches.push({
          show:        match.show,
          showType:    match.showType,
          matchNum:    match.matchNum,
          isWin:       match.winner === name,
          isLoss:      match.loser  === name,
          isMainEvent: match.isMainEvent,
          stars:       match.stars,
        });
        map[name].lastByType[match.showType] = match.show;
      });
    });

    Object.values(map).forEach(stats => {
      stats.matches.sort((a, b) => a.show.sortKey - b.show.sortKey || a.matchNum - b.matchNum);

      const decisive = stats.matches.filter(m => m.isWin || m.isLoss);

      // Aktuelle Serien
      let winStreak = 0;
      for (let i = decisive.length - 1; i >= 0; i--) { if (decisive[i].isWin) winStreak++;  else break; }
      let loseStreak = 0;
      for (let i = decisive.length - 1; i >= 0; i--) { if (decisive[i].isLoss) loseStreak++; else break; }

      stats.winStreak   = winStreak;
      stats.loseStreak  = loseStreak;
      stats.lastShow    = stats.matches.at(-1)?.show;
      stats.yearMatches = stats.matches.filter(m => m.show.date.year === currentShow.date.year);
      stats.totalWins   = stats.yearMatches.filter(m => m.isWin).length;
      stats.totalLosses = stats.yearMatches.filter(m => m.isLoss).length;

      // Alle abgeschlossenen Serien (aktuelle laufende Serie wird NICHT gespeichert)
      const allStreaks = [];
      let curType = null, curLen = 0, curStart = null;
      for (const m of decisive) {
        const t = m.isWin ? 'win' : 'loss';
        if (t === curType) {
          curLen++;
        } else {
          if (curType !== null) allStreaks.push({ type: curType, length: curLen, startShow: curStart });
          curType = t; curLen = 1; curStart = m.show;
        }
      }
      // Letztes laufendes Element wird bewusst nicht gepusht — das ist die aktuelle Serie

      const pastWinStreaks  = allStreaks.filter(s => s.type === 'win');
      const pastLossStreaks = allStreaks.filter(s => s.type === 'loss');

      // Zuletzt abgeschlossene Serie (für "zuletzt im März hatte er 5 in Folge")
      stats.lastPastWinStreak  = pastWinStreaks.at(-1)  || null;
      stats.lastPastLossStreak = pastLossStreaks.at(-1) || null;

      // Konsekutive PPV-Teilnahmen (vom Ende rückwärts)
      let consecutivePPVs = 0;
      for (let i = allPPVShows.length - 1; i >= 0; i--) {
        if (stats.matches.some(m => m.show.key === allPPVShows[i].key)) consecutivePPVs++;
        else break;
      }
      stats.consecutivePPVs    = consecutivePPVs;
      stats.ppvAppearances     = stats.matches.filter(m => m.showType === 'PPV').length;

      // Konsekutive PPV Main Events
      let consecutivePPVMainEvents = 0;
      for (let i = allPPVShows.length - 1; i >= 0; i--) {
        if (stats.matches.some(m => m.show.key === allPPVShows[i].key && m.isMainEvent))
          consecutivePPVMainEvents++;
        else break;
      }
      stats.consecutivePPVMainEvents = consecutivePPVMainEvents;
      stats.ppvMainEvents            = stats.matches.filter(m => m.showType === 'PPV' && m.isMainEvent).length;
    });

    return map;
  }

  function buildH2HMap_(history) {
    const h2h = {};

    history.forEach(match => {
      const participants = getParticipants_(match);
      // Alle Paarungen innerhalb des Matches bilden
      for (let i = 0; i < participants.length; i++) {
        for (let j = i + 1; j < participants.length; j++) {
          const key = [participants[i], participants[j]].sort().join('|');
          if (!h2h[key]) h2h[key] = [];
          h2h[key].push({
            show: match.show,
            winner: match.winner,
            loser:  match.loser,
            stars:  match.stars,
          });
        }
      }
    });

    return h2h;
  }

  function computeHypeFacts_(currentMatches, priorShows, wrestlerStats, h2hMap, currentShow, bestMatchOfYear) {
    const facts = [];

    // Roster-Rankings — einmalig berechnet, nicht pro Match
    const allEntries = Object.entries(wrestlerStats);

    const winStreakRanking = allEntries
      .filter(([, s]) => s.winStreak >= 3)
      .sort(([, a], [, b]) => b.winStreak - a.winStreak);

    const totalWinsRanking = allEntries
      .filter(([, s]) => s.totalWins >= 5)
      .sort(([, a], [, b]) => b.totalWins - a.totalWins);

    currentMatches.forEach(match => {
      const { isMainEvent, showType } = match;
      const mainBonus    = isMainEvent ? 4 : 0;
      const participants = getParticipants_(match);

      // ── HEAD-TO-HEAD — alle Paarungen des Matches ─────────────────────────────
      for (let i = 0; i < participants.length; i++) {
        for (let j = i + 1; j < participants.length; j++) {
          const pA       = participants[i];
          const pB       = participants[j];
          const key      = [pA, pB].sort().join('|');
          const meetings = h2hMap[key] || [];
          const count    = meetings.length;

          if (count === 0) {
            facts.push({
              text:      `${pA} und ${pB} treffen in diesem Jahr zum ersten Mal aufeinander.`,
              score:     3 + mainBonus,
              wrestlers: [pA, pB],
            });
          } else {
            const decisive = meetings.filter(
              m => (m.winner === pA || m.winner === pB) &&
                   (m.loser  === pA || m.loser  === pB)
            );
            const winsA     = decisive.filter(m => m.winner === pA).length;
            const winsB     = decisive.filter(m => m.winner === pB).length;
            const last      = meetings.at(-1);
            const imbalance = Math.abs(winsA - winsB);
            const baseScore = count * 1.5 + imbalance * 2.5;

            if (decisive.length > 0) {
              if (imbalance === 0) {
                facts.push({
                  text:      `${pA} und ${pB} treffen heute zum ${ordinalDE_(count + 1)} Mal aufeinander. Die bisherige Serie steht ${winsA}-${winsB}.`,
                  score:     baseScore + mainBonus + 2,
                  wrestlers: [pA, pB],
                });
              } else {
                const leader   = winsA > winsB ? pA : pB;
                const leaderW  = Math.max(winsA, winsB);
                const trailerW = Math.min(winsA, winsB);
                facts.push({
                  text:      `${pA} und ${pB} treffen heute zum ${ordinalDE_(count + 1)} Mal aufeinander. ${leader} führt die Serie mit ${leaderW}-${trailerW}.`,
                  score:     baseScore + mainBonus,
                  wrestlers: [pA, pB],
                });
              }
            } else {
              facts.push({
                text:      `${pA} und ${pB} standen in diesem Jahr bereits ${count}-mal im selben Match.`,
                score:     count * 1.2 + mainBonus,
                wrestlers: [pA, pB],
              });
            }

            if (last.stars >= 4.5) {
              facts.push({
                text:      `Das letzte Aufeinandertreffen zwischen ${pA} und ${pB} bei ${showRef(last.show, currentShow)} wurde mit ${last.stars} Sternen bewertet.`,
                score:     last.stars * 3 + mainBonus,
                wrestlers: [pA, pB],
              });
            }

            if (decisive.length >= 1 && imbalance !== 0) {
              const lastD = decisive.at(-1);
              facts.push({
                text:      `Das letzte direkte Duell zwischen ${pA} und ${pB} bei ${showRef(lastD.show, currentShow)} gewann ${lastD.winner}.`,
                score:     Math.max(1, baseScore * 0.5 + mainBonus - 2),
                wrestlers: [pA, pB],
              });
            }
          }
        }
      }

      // ── AUSSENSEITER-KONTEXT ───────────────────────────────────────────────────
      const withWinStreak  = participants.filter(p => (wrestlerStats[p]?.winStreak  || 0) >= 3);
      const withLoseStreak = participants.filter(p => (wrestlerStats[p]?.loseStreak || 0) >= 3);
      withWinStreak.forEach(wRes => {
        withLoseStreak.forEach(lRes => {
          if (wRes === lRes) return;
          const ws    = wrestlerStats[wRes].winStreak;
          const ls    = wrestlerStats[lRes].loseStreak;
          facts.push({
            text:      `${wRes} kommt mit ${ws} Siegen in Folge — ${lRes} hat die letzten ${ls} Matches verloren.`,
            score:     (ws + ls) * 1.8 + mainBonus,
            wrestlers: [wRes, lRes],
          });
        });
      });

      // ── MATCH DES BISHERIGEN JAHRES ───────────────────────────────────────────
      if (bestMatchOfYear && bestMatchOfYear.stars >= 4.5) {
        const bmParts = getParticipants_(bestMatchOfYear);
        const overlap = participants.filter(p => bmParts.includes(p));
        if (overlap.length >= 2) {
          facts.push({
            text:      `Das bisher bestbewertete Match des Jahres fand bei ${showRef(bestMatchOfYear.show, currentShow)} statt — ${bestMatchOfYear.stars} Sterne. Heute ein mögliches Rematch.`,
            score:     bestMatchOfYear.stars * 3.5 + mainBonus,
            wrestlers: overlap,
          });
        }
      }

      // ── INDIVIDUELLE FAKTEN ───────────────────────────────────────────────────
      participants.forEach(wrestler => {
        if (!wrestler) return;
        const stats = wrestlerStats[wrestler];

        // KHW-Debüt
        if (!stats) {
          facts.push({
            text:      `${wrestler} gibt heute sein KHW-Debüt.`,
            score:     8 + mainBonus,
            wrestlers: [wrestler],
          });
          return;
        }

        // Format-Debüt
        if (!stats.lastByType[showType]) {
          facts.push({
            text:      `${wrestler} gibt heute sein ${currentShow.seriesLabel || showType}-Debüt — bisher nur bei anderen KHW-Formaten aktiv.`,
            score:     6 + mainBonus,
            wrestlers: [wrestler],
          });
          // Weitermachen — ggf. weitere relevante Stats vorhanden
        }

        // Siegesserie
        if (stats.winStreak >= 3) {
          facts.push({
            text:      `${wrestler} hat die letzten ${stats.winStreak} Matches gewonnen.`,
            score:     stats.winStreak * 2.2 + mainBonus,
            wrestlers: [wrestler],
          });

          // Selbstreferenz: Vergleich mit zuletzt abgeschlossener Siegesserie
          if (stats.lastPastWinStreak) {
            const label = showRef(stats.lastPastWinStreak.startShow, currentShow);
            facts.push({
              text:      `${wrestler} hat aktuell ${stats.winStreak} Siege in Folge — zuletzt bei ${label} stand er auf einer ähnlichen Serie (${stats.lastPastWinStreak.length} in Folge).`,
              score:     stats.winStreak * 1.6 + mainBonus - 1,
              wrestlers: [wrestler],
            });
          }

          // Roster-Vergleich: Siegesserie
          const sRank = winStreakRanking.findIndex(([n]) => n === wrestler);
          if (sRank === 0) {
            facts.push({
              text:      `${wrestler} hat aktuell die längste Siegesserie des Rosters: ${stats.winStreak} in Folge.`,
              score:     stats.winStreak * 2.8 + mainBonus,
              wrestlers: [wrestler],
            });
          } else if (sRank === 1) {
            const [ln, ls] = winStreakRanking[0];
            facts.push({
              text:      `${wrestler} hat ${stats.winStreak} Siege in Folge — nur ${ln} liegt mit ${ls.winStreak} noch vor ihm.`,
              score:     stats.winStreak * 2.3 + mainBonus,
              wrestlers: [wrestler],
            });
          }
        }

        // Niederlagenserie
        if (stats.loseStreak >= 3) {
          facts.push({
            text:      `${wrestler} hat die letzten ${stats.loseStreak} Matches verloren.`,
            score:     stats.loseStreak * 2.0 + mainBonus,
            wrestlers: [wrestler],
          });

          // Selbstreferenz
          if (stats.lastPastLossStreak) {
            const label = showRef(stats.lastPastLossStreak.startShow, currentShow);
            facts.push({
              text:      `${wrestler} hat aktuell ${stats.loseStreak} Niederlagen in Folge — zuletzt bei ${label} stand er auf einer ähnlichen Negativserie (${stats.lastPastLossStreak.length} in Folge).`,
              score:     stats.loseStreak * 1.4 + mainBonus - 1,
              wrestlers: [wrestler],
            });
          }
        }

        // Gesamtsiege — Roster-Vergleich
        if (stats.totalWins >= 5) {
          const wRank = totalWinsRanking.findIndex(([n]) => n === wrestler);
          if (wRank === 0) {
            facts.push({
              text:      `${wrestler} hat in diesem Jahr ${stats.totalWins} Matches gewonnen — mehr als jeder andere im Roster.`,
              score:     stats.totalWins * 1.5 + mainBonus,
              wrestlers: [wrestler],
            });
          } else if (wRank === 1) {
            const [ln, ls] = totalWinsRanking[0];
            facts.push({
              text:      `${wrestler} hat in diesem Jahr ${stats.totalWins} Matches gewonnen — nur ${ln} hat mit ${ls.totalWins} mehr.`,
              score:     stats.totalWins * 1.2 + mainBonus,
              wrestlers: [wrestler],
            });
          }
        }

        // Vier Spielwochen (einschließlich der aktuellen, bis unmittelbar vor dieser Show).
        // Die Score-Quote bezieht sich weiterhin auf die tatsächlich gelaufenen Shows im Fenster.
        const WINDOW = 4;
        const windowShows = priorShows.filter(s => weeksAgo(s, currentShow) < WINDOW).length;
        const windowMatches = stats.matches.filter(m => weeksAgo(m.show, currentShow) < WINDOW);
        const meCount = windowMatches.filter(m => m.isMainEvent).length;
        if (meCount >= 3 && windowShows > 0) {
          facts.push({
            text:      `${wrestler} stand in den letzten ${WINDOW} Spielwochen ${meCount}-mal im Main Event.`,
            score:     (meCount / windowShows) * 12 + mainBonus,
            wrestlers: [wrestler],
          });
        }

        // Erstes Main Event des Jahres
        if (isMainEvent && stats.yearMatches.every(m => !m.isMainEvent)) {
          facts.push({
            text:      `${wrestler} steht heute zum ersten Mal in diesem Jahr im Main Event.`,
            score:     5,
            wrestlers: [wrestler],
          });
        }

        // PPV-Präsenz (nur bei PPV-Shows)
        if (showType === 'PPV') {
          if (stats.consecutivePPVs >= 2) {
            facts.push({
              text:      `${wrestler} steht heute zum ${ordinalDE_(stats.consecutivePPVs + 1)} Mal in Folge bei einem PPV im Einsatz.`,
              score:     stats.consecutivePPVs * 2.5 + mainBonus,
              wrestlers: [wrestler],
            });
          }
          if (isMainEvent && stats.consecutivePPVMainEvents >= 2) {
            facts.push({
              text:      `${wrestler} steht heute zum ${ordinalDE_(stats.consecutivePPVMainEvents + 1)} Mal in Folge im PPV Main Event.`,
              score:     stats.consecutivePPVMainEvents * 4.5 + mainBonus,
              wrestlers: [wrestler],
            });
          }
        }

        // ── COMEBACK / DEBÜT ─────────────────────────────────────────────────────
        const lastOfType = stats.lastByType[showType];
        const formatWeeks = lastOfType ? weeksAgo(lastOfType, currentShow) : 0;
        const absentWeeks = weeksAgo(stats.lastShow, currentShow);
        const formSuffix = () => {
          if (stats.winStreak  >= 2) return ` Zuletzt ${stats.winStreak} Siege in Folge.`;
          if (stats.loseStreak >= 2) return ` Zuletzt ${stats.loseStreak} Niederlagen in Folge.`;
          return '';
        };

        // Die alte Mindestdauer (6 Weeklies/PPVs oder 10 Shows) entspricht ungefähr
        // sechs bzw. zwölf Wochen für das Format und vier Wochen ligaweit.
        const minFormatWeeks = currentShow.type === 'PPV' ? 12 : 6;
        if ((currentShow.series || currentShow.type === 'PPV') && lastOfType && formatWeeks >= minFormatWeeks) {
          facts.push({
            text:      `${wrestler} stand zuletzt bei ${showRef(lastOfType, currentShow)} in diesem Format im Einsatz — heute ein Comeback nach ${weekSpan(formatWeeks)}.${formSuffix()}`,
            score:     formatWeeks * (currentShow.type === 'PPV' ? 0.7 : 1.4) + mainBonus,
            wrestlers: [wrestler],
          });
        } else if (absentWeeks >= 4) {
          facts.push({
            text:      `${wrestler} war zuletzt bei ${showRef(stats.lastShow, currentShow)} aktiv — heute ein Comeback nach ${weekSpan(absentWeeks)}.${formSuffix()}`,
            score:     absentWeeks * 3 + mainBonus,
            wrestlers: [wrestler],
          });
        }

        // Hoher Match-Schnitt
        const rated = stats.yearMatches.filter(m => (m.isWin || m.isLoss) && m.stars > 0);
        if (rated.length >= 3) {
          const avg = rated.reduce((s, m) => s + m.stars, 0) / rated.length;
          if (avg >= 4.0) {
            facts.push({
              text:      `${wrestler} kommt in diesem Jahr auf einen Match-Schnitt von ${avg.toFixed(1)} Sternen.`,
              score:     avg * 2.2,
              wrestlers: [wrestler],
            });
          }
        }
      });
    });

    return facts;
  }

  function selectTopFacts_(candidates) {
    candidates.sort((a, b) => b.score - a.score);

    const selected       = [];
    const usedWrestlers  = new Set();

    for (const fact of candidates) {
      if (selected.length >= 3) break;
      if (fact.wrestlers.some(w => usedWrestlers.has(w))) continue;
      selected.push(fact);
      fact.wrestlers.forEach(w => usedWrestlers.add(w));
    }

    return selected;
  }

  function ordinalDE_(n) {
    const words = ['ersten','zweiten','dritten','vierten','fünften',
                   'sechsten','siebten','achten','neunten','zehnten'];
    return n >= 1 && n <= 10 ? words[n - 1] : `${n}.`;
  }

  /**
   * Fakten für eine beliebige Show.
   * @param {Array} shows  Alle Shows aus dem Modell (model.shows)
   * @param {number|string} showKey  Eindeutiger Schlüssel der Show, auch außerhalb des alten Rasters.
   */
  K.hypeFacts = function (shows, showKey) {
    const cur = shows.find(s => String(s.key ?? s.no) === String(showKey));
    if (!cur) return [];
    const toHype = show => show.matches
      .filter(m => !m.promo && Number.isFinite(m.no) && m.no >= 1)
      .map(m => ({
        show, showType: formatOf(show), matchNum: m.no, type: m.type,
        winner: m.winner, loser: m.loser, additional: m.extra, stars: m.stars || 0, isMainEvent: false,
      }));
    const mark = list => {
      if (list.length) { const mx = Math.max(...list.map(m => m.matchNum)); list.forEach(m => { m.isMainEvent = m.matchNum === mx; }); }
      return list;
    };
    // Keine geplanten Cards als tatsächliche Vorgeschichte; Reihenfolge am selben Tag beachten.
    const priorShows = shows.filter(s => s.ended && s.sortKey < cur.sortKey).sort((a, b) => a.sortKey - b.sortKey);
    const history = priorShows.flatMap(s => mark(toHype(s)));
    const current = mark(toHype(cur));
    if (!current.length || !history.length) return [];

    const allPPVShows = priorShows.filter(s => s.type === 'PPV');
    const yearHistory = history.filter(m => m.show.date.year === cur.date.year);
    const rated = yearHistory.filter(m => m.stars > 0);
    const best = rated.length ? rated.reduce((b, m) => m.stars > b.stars ? m : b) : null;
    const stats = buildWrestlerStats_(history, cur, allPPVShows);
    const h2h = buildH2HMap_(yearHistory);
    return selectTopFacts_(computeHypeFacts_(current, priorShows, stats, h2h, cur, best));
  };

  K.showType = getShowType_;
  K.monthLabel = showNoToMonthLabel_;
  K.countShowsOfType = countShowsOfType_;
})(window.KHW);
