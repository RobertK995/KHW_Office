// Kader verlassen und Datenbankeintrag entfernen sind getrennte Aktionen.
window.KHW = window.KHW || {};
(function(K){
  'use strict';
  const externalPromotions=m=>[...new Set(m.roster.map(w=>String(w.promotion||'').trim()).filter(p=>p&&p.toLowerCase()!=='khw'&&!K.career?.retirementMarker(p)))].sort((a,b)=>a.localeCompare(b,'de'));
  const isKhw=w=>!!w&&(w.contracted||!!w.show||String(w.promotion||'').toLowerCase()==='khw');
  // „Legende / Ruhestand“ ist im bestehenden Datenbestand eine Status-Kategorie, keine aktive Liga.
  const marketPromotion = p => !!String(p||'').trim() && !['khw','legende / ruhestand'].includes(String(p).trim().toLocaleLowerCase('de'));
  const marketPromotions = m => externalPromotions(m).filter(marketPromotion);
  const marketWrestler = w => !!w && !w.deleted && !isKhw(w) && !w.onceContract && !K.career?.isRetired(w) && marketPromotion(w.promotion);
  const openCards=(m,name)=>m.shows.filter(s=>!s.ended&&s.matches.some(mt=>K.participants(mt).some(n=>n===name||(K.teamMembers(m,n)||[]).includes(name))));
  function recordPromotion(st,m,w,promotion,reason='wechsel'){
    if(!w||!Number.isInteger(m.curWeek)||(!promotion&&reason!=='entlassung')||(reason!=='entlassung'&&String(w.promotion||'')===promotion))return;
    const prior=st.wrestlers[w.name]||{};
    st.wrestlers[w.name]={...prior,promotionHistory:[...(prior.promotionHistory||[]),{week:m.curWeek,from:w.promotion||'',to:promotion,reason}].slice(-50)};
  }
  /** Externe Wechsel: ein unabhängig reproduzierbarer Wurf je Person und Spielwoche.
   *  Nur aus tatsächlich vorhandenen Promotions, keine Verträge, keine Show- oder Elo-Änderung. */
  function simulateTransfers(st,m,wk,chance,randomOf){
    if(!Number.isInteger(wk)||chance<=0)return 0;
    // Änderungen im laufenden Transaktionsentwurf beachten (statt einer veralteten Ansicht).
    const roster=m.roster.map(w=>({...w,...st.wrestlers[w.name], name:w.name})).filter(w=>!w.deleted);
    const pool=marketPromotions({roster});
    if(pool.length<2)return 0;
    let changed=0;
    for(const w of roster){
      const current=String(w.promotion||'').trim();
      // Der KHW-Kader bleibt bis zur ausdrücklichen Entlassung bestehen, auch ohne aktiven Vertrag.
      if(!marketWrestler(w)||randomOf(w.name,wk,'promotion-change')*100>=chance)continue;
      // Mehrfachabwicklung derselben Woche darf auch bei späteren manuellen Änderungen keinen Wechsel erzwingen.
      if((st.wrestlers[w.name]?.promotionHistory||[]).some(e=>e.week===wk&&e.reason==='extern'))continue;
      const candidates=pool.filter(p=>p.toLocaleLowerCase('de')!==current.toLocaleLowerCase('de'));
      if(!candidates.length)continue;
      const next=candidates[Math.floor(randomOf(w.name,wk,'promotion-target')*candidates.length)];
      recordPromotion(st,{curWeek:wk},w,next,'extern');
      st.wrestlers[w.name]={...st.wrestlers[w.name],promotion:next};
      changed++;
    }
    return changed;
  }
  function release(st,m,w,promotion){if(!isKhw(w))return false;
    if(K.career?.isRetired(w))promotion=marketPromotion(w.promotion)?w.promotion:''; else if(!externalPromotions(m).includes(promotion))return false;
    K.momentum?.changeMode(st,w,m.curWeek,'external');
    recordPromotion(st,m,w,promotion,'entlassung');
    st.wrestlers[w.name]={...st.wrestlers[w.name],careerStatus:K.career.base(w),show:'',promotion,contractEnd:'',onceContract:null};
    // Offene Vertragsanfragen sind keine abgeschlossenen Verträge. Alte Verträge/Abrechnungen bleiben unangetastet.
    if(st.offers[w.name]&&!st.offers[w.name].accepted)delete st.offers[w.name];
    return true;
  }
  function deleteEntry(st,m,w){if(!w||openCards(m,w.name).length||w.titles?.length)return false;
    // Aus dem unveränderlichen Tabellenstartstand stammende Namen werden durch eine Löschmarkierung ausgeblendet.
    // Historische Cards behalten deshalb ihren Namen. Keine rückwirkenden Änderungen an anderen Datensätzen.
    st.wrestlers[w.name]={...st.wrestlers[w.name],deleted:true,show:'',contractEnd:'',onceContract:null};
    if(st.offers[w.name]&&!st.offers[w.name].accepted)delete st.offers[w.name];
    return true;
  }
  K.rosterLifecycle={externalPromotions,isKhw,openCards,release,deleteEntry,recordPromotion,simulateTransfers,marketPromotions,marketWrestler};
  const close=()=>{document.getElementById('drawer')?.classList.remove('open');document.getElementById('scrim')?.classList.remove('open');};
  document.addEventListener('click',async e=>{
    const b=e.target.closest('[data-release-w],[data-delete-w]');if(!b)return;
    e.preventDefault();e.stopPropagation();
    const del=b.hasAttribute('data-delete-w'),name=del?b.dataset.deleteW:b.dataset.releaseW,m=K.model,w=m?.byName.get(name);
    if(!w||del&&!K.admin?.on)return;
    const cards=openCards(m,name);
    if(del&&(cards.length||w.titles?.length)){K.toast('Bitte erst offene Cards und aktuelle Titelzuordnungen bereinigen.');return;}
    if(!del&&!isKhw(w))return;
    const candidates=externalPromotions(m);
    if(!del&&!K.career?.isRetired(w)&&!candidates.length){K.toast('Keine externe Promotion in der Datenbank vorhanden.');return;}
    const warning=cards.length?`\n\nHinweis: ${name} ist in ${cards.length} offenen Card(s) eingeplant. Bitte anschließend prüfen.`:'';
    const yes=await K.dialog.confirm({title:del?`${name} löschen?`:`${name} entlassen?`,icon:'person_remove',danger:true,ok:del?'Löschen':'Entlassen',text:del?'Der Eintrag verschwindet aus der Datenbank. Historische Cards, Verträge und Abrechnungen bleiben erhalten.':(K.career?.isRetired(w)?'Vertrag und Show-Zuordnung enden. Der Karriere Status Legende / Ruhestand bleibt erhalten; es wird keine neue Promotion zugelost.':'Vertrag und Show-Zuordnung enden. Eine vorhandene externe Promotion wird zugelost. Elo, Momentum und Historie bleiben erhalten.')+warning});
    if(!yes||del&&!K.admin?.on)return;
    const current=K.model,person=current?.byName.get(name);if(!person)return;
    const pool=externalPromotions(current),promotion=pool.length?K.pick(pool):null;
    let ok=false;
    try{await K.store.venueTransaction(st=>{ok=del?deleteEntry(st,current,person):release(st,current,person,promotion);if(!ok)throw Error('Der Spielstand hat sich geändert. Bitte erneut prüfen.');},['wrestlers/'+name,'game/currentShow']);}
    catch(err){K.toast(err.message);return;}
    close();K.rebuild();K.toast(del?`${name} gelöscht`:K.career?.isRetired(person)?`${name} entlassen · Legende / Ruhestand`:`${name} entlassen · ${promotion}`);
  });
})(window.KHW);
