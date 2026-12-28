// Temporäres Pflegewerkzeug. Sein Entfernen berührt weder Altersdaten, Bilder noch IDB.
(function(K){
  'use strict';
  const {esc}=K;
  const ic=n=>K.ui.icon(n);
  const missingImage=w=>!String(w?.image || '').trim();
  const missingAge=w=>K.ageValue(w?.age)===null;
  const missingHome=w=>!String(w?.hometown||'').trim();
  const missing=w=>missingAge(w)||missingImage(w)||missingHome(w);
  const url=v=>{
    try{const u=new URL(String(v||'').trim());return u.protocol==='https:' && !u.username && !u.password ? u.href : '';}catch(e){return '';}
  };
  const draft={name:'',query:'',search:'',age:'',hometown:'',homeInfo:'',homeSource:'',homeSuggestion:'',image:'',selected:-1,candidates:[],ageInfo:'',source:'',match:'',warning:'',loading:false,saving:false,baseline:null,request:null};
  const roster=m=>m.roster.slice().sort((a,b)=>a.name.localeCompare(b.name,'de'));
  const pending=m=>roster(m).filter(missing);
  function open(w){
    draft.request?.abort(); draft.request=null;
    Object.assign(draft,{name:w?.name || '',search:w?.name || '',age:w?.age ?? '',hometown:w?.hometown||'',homeInfo:'',homeSource:'',homeSuggestion:'',image:'',selected:-1,candidates:[],ageInfo:'',source:'',match:'',warning:'',loading:false,baseline:w?{age:w.age??null,year:K.model?.curYear,hometown:w.hometown||'',image:w.image || ''}:null});
  }
  function next(m,name){
    const list=pending(m);
    return list.find(w=>w.name.localeCompare(name,'de')>0)||list.find(w=>w.name!==name)||list[0];
  }
  function selected(m){
    const cur=m.byName.get(draft.name);
    if(cur) return cur;
    open(pending(m)[0]);
    return m.byName.get(draft.name);
  }
  // Patch only reviewed fields. Preserve all unrelated wrestler data and reject stale edits.
  function patchFor(current,base,ageText,imageText,candidate,opts={}){
    const patch={};
    const age=K.ageValue(ageText);
    if(String(ageText ?? '').trim()!=='' && age===null) throw Error('Bitte ein ganzzahliges Alter von 1 bis 120 eingeben.');
    if(age!==base.age){
      if((current.age??null)!==base.age) throw Error('Das Alter wurde inzwischen vom Mitspieler geändert. Bitte neu öffnen.');
      if(Number.isInteger(base.year)&&Number.isInteger(opts.year)&&base.year!==opts.year)throw Error('Das Spieljahr hat sich geändert. Bitte den Wrestler neu öffnen.');
      patch.age=age;
      if(Number.isInteger(opts.year))patch.ageYear=age===null?null:opts.year;
    }
    if(String(imageText||'').trim()){
      const image=url(imageText);
      if(!image) throw Error('Bitte eine gültige HTTPS-Bildadresse verwenden.');
      if(base.image || !missingImage(current)) throw Error('Ein Bild ist inzwischen vorhanden. Es wird nicht überschrieben.');
      patch.image=image;
      patch.imageSource=url(candidate?.source);
      patch.imageLicense=String(candidate?.license||'');
      patch.imageLicenseUrl=url(candidate?.licenseUrl);
      patch.imageCredit=String(candidate?.credit||'');
    }
    if(opts.hometownText!==undefined){
      const hometown=String(opts.hometownText||'').trim();
      if(hometown!==(base.hometown||'')){
        if((current.hometown||'')!==(base.hometown||''))throw Error('Der Heimatort wurde inzwischen vom Mitspieler geändert. Bitte neu öffnen.');
        if(hometown.length>150)throw Error('Bitte einen kürzeren Heimatort eingeben.');
        patch.hometown=hometown;
        patch.hometownSource=hometown&&hometown===opts.homeSuggestion?url(opts.homeSource):'';
        patch.hometownInfo=hometown&&hometown===opts.homeSuggestion?String(opts.homeInfo||''):'';
      }
    }
    return patch;
  }
  K.rosterCare={missingImage,missingAge,missingHome,patchFor};

  const action=(act,label,icon='arrow_forward',cls='tonal',disabled=false)=>`<button type="button" class="btn ${cls}" data-rp="${act}" ${disabled?'disabled':''}>${ic(icon)}${esc(label)}</button>`;
  const sourceLink=(v,label)=>url(v)?`<a href="${esc(url(v))}" target="_blank" rel="noreferrer">${esc(label)}</a>`:'';
  function render(m){
    const list=roster(m), queue=list.filter(missing), w=selected(m);
    const images=list.filter(missingImage).length, ages=list.filter(missingAge).length, homes=list.filter(missingHome).length;
    const q=draft.query.toLowerCase(), items=queue.filter(x=>x.name.toLowerCase().includes(q));
    const busy=draft.loading||draft.saving;
    const sidebar=`<aside class="card rp-sidebar"><header class="card-h"><h3>Offene Einträge</h3><span class="chip outline">${queue.length}</span></header>
      <div class="card-b"><input class="field" id="rp-filter" type="search" value="${esc(draft.query)}" placeholder="Wrestler suchen …" aria-label="Offene Wrestler durchsuchen">
      <div class="rp-list">${items.map(x=>`<button type="button" data-rp-person="${esc(x.name)}" class="rp-person ${w?.name===x.name?'on':''}" aria-pressed="${w?.name===x.name}" ${draft.saving?'disabled':''}>
        <b>${esc(x.name)}</b><small>${[missingImage(x)?'Bild':'',missingAge(x)?'Alter':'',missingHome(x)?'Heimatort':''].filter(Boolean).join(' · ')}</small></button>`).join('') || '<p class="empty">Keine passenden offenen Einträge.</p>'}</div></div></aside>`;
    if(!w) return `<div class="toolbar"><a class="btn tonal" href="#roster">${ic('arrow_back')}Datenbank</a></div><p class="notice ok">Alle Bilder, Altersangaben und Heimatorte sind vorhanden.</p>`;
    const wantImage=missingImage(w), wantAge=missingAge(w),wantHome=missingHome(w);
    const canLookup=(wantImage||wantAge||wantHome)&&!busy;
    const candidates=wantImage?draft.candidates.map((c,i)=>`<article class="rp-candidate ${draft.selected===i?'on':''}">
      <button type="button" data-rp-img="${i}" aria-pressed="${draft.selected===i}" title="Bild ${i+1} auswählen" ${busy?'disabled':''}>
        <img src="${esc(url(c.thumb)||url(c.url))}" alt="${esc(w.name)} – Vorschlag ${i+1}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.opacity='.15';this.alt='Bild nicht ladbar'">
        <span>${ic(draft.selected===i?'check_circle':'radio_button_unchecked')}Vorschlag ${i+1}</span></button>
      <small>${sourceLink(c.source,'Quelle')}${c.license?' · '+esc(c.license):''}</small></article>`).join(''):'';
    const ageValue=K.ageValue(draft.age), changedAge=draft.baseline && ageValue!==draft.baseline.age,changedHome=draft.baseline&&draft.hometown.trim()!==draft.baseline.hometown;
    const person=`<section class="card"><header class="card-h"><h3>${esc(w.name)}</h3><span class="chip outline">${esc(w.promotion || 'Ohne Promotion')}</span></header>
      <div class="card-b rp-panel"><p class="hint">Nur auf Klick wird nach diesem Namen öffentlich gesucht. Vorschläge sind keine automatischen Änderungen.</p>
      <div class="rp-search"><label class="ro"><span>Suchname (bei Bedarf Ringname / Realname ändern)</span><input id="rp-search" class="field" value="${esc(draft.search)}" ${busy?'disabled':''}></label>
        ${action('lookup',draft.loading?'Suche läuft …':'Vorschläge suchen','search','primary',!canLookup)}</div>
      ${draft.match?`<p class="hint">Gefundene Person: <b>${esc(draft.match)}</b> ${sourceLink(draft.source,'Quelle ansehen')}</p>`:''}
      ${draft.warning?`<p class="notice">${esc(draft.warning)}</p>`:''}
      <h4>Spielalter</h4><label class="ro"><span>Alter (Jahre)</span><input id="rp-age" class="field" type="number" step="1" min="1" max="120" value="${esc(draft.age)}" placeholder="–" ${draft.saving?'disabled':''}></label>
      <p class="hint" id="rp-age-info">${esc(draft.ageInfo || (wantAge?'Fehlt noch. Vorschlag nach Suche oder manuell eingeben.':'Bereits gespeichert; du kannst es manuell ändern.'))}</p>
      <h4>Heimatort</h4>
      <label class="ro"><span>Heimatort</span><input id="rp-home" class="field" maxlength="150" value="${esc(draft.hometown)}" placeholder="Stadt, Land" ${draft.saving?'disabled':''}></label>
      <p class="hint" id="rp-home-info">${esc(draft.homeInfo || (wantHome?'Fehlt noch. Vorschlag nach Suche oder manuell eingeben.':'Bereits gespeichert; du kannst ihn manuell ändern.'))} ${sourceLink(draft.homeSource,'Quelle')}</p>
      <h4>Bild</h4>
      ${wantImage?`<div class="rp-images">${candidates || '<p class="empty">Noch keine Bildvorschläge. Suche starten oder eigene Adresse eintragen.</p>'}</div>
        <label class="ro"><span>Bild-Adresse (optional, auch manuell)</span><input type="url" id="rp-image" class="field" value="${esc(draft.image)}" placeholder="https://…" ${draft.saving?'disabled':''}></label>`: '<p class="hint">Eine Bild-URL ist bereits vorhanden. Sie wird hier nicht ersetzt.</p>'}
      <div class="actions">${action('save','Speichern & weiter','save','primary',busy||(!changedAge&&!changedHome&&!draft.image))}
        ${action('skip','Überspringen','skip_next','text',draft.saving)}${action('reset','Entwurf verwerfen','refresh','text',draft.saving)}</div>
      <p class="hint">Nur bestätigte Angaben werden im gemeinsamen Spielstand gespeichert. Keine Änderung an Verträgen, Rankings oder anderen Spielregeln.</p></div></section>`;
    return `<div class="toolbar wrap"><a class="btn tonal" href="#roster">${ic('arrow_back')}Datenbank</a><span class="chip outline">${images} fehlende Bilder</span><span class="chip outline">${ages} fehlende Altersangaben</span><span class="chip outline">${homes} fehlende Heimatorte</span><span class="muted">Temporäre Datenpflege · Admin</span></div>
      <div class="rp-layout">${sidebar}${person}</div>`;
  }
  K.views.rosterpflege={title:'Datenpflege',icon:'fact_check',adminOnly:true,render};

  async function lookup(){
    const w=K.model?.byName.get(draft.name), query=draft.search.trim();
    if(!w || draft.loading || draft.saving || !query) return;
    const images=missingImage(w), age=missingAge(w), hometown=missingHome(w);
    if(!images&&!age&&!hometown)return;
    const ctrl=new AbortController(), name=w.name, previousAge=draft.age,previousHome=draft.hometown;
    draft.request?.abort();draft.request=ctrl;
    Object.assign(draft,{loading:true,warning:'',candidates:[],selected:-1,match:'',source:''});
    K.render();
    try{
      const r=await K.rosterLookup.lookup(query,{images,age,hometown,signal:ctrl.signal});
      if(ctrl.signal.aborted || draft.name!==name || draft.request!==ctrl) return;
      draft.candidates=(r.images||[]).filter(c=>url(c.url)&&url(c.thumb||c.url)).slice(0,3);
      if(age && K.ageValue(previousAge)===null && draft.age===previousAge && K.ageValue(r.age)!==null){draft.age=r.age;draft.ageInfo=r.ageInfo||'';}
      if(hometown && !previousHome.trim() && draft.hometown===previousHome){draft.hometown=r.hometown||'';draft.homeSuggestion=draft.hometown;draft.homeInfo=r.hometownInfo||'Keine verlässliche Ortsangabe gefunden. Manuell eingeben.';draft.homeSource=r.hometownSource||'';}
      draft.match=r.match||'';draft.source=r.source||'';draft.warning=r.warning||'';
      if(images && draft.candidates.length===0) draft.warning=[draft.warning,'Keine geeigneten Bildtreffer. Du kannst einen anderen Suchnamen oder eine eigene Adresse verwenden.'].filter(Boolean).join(' ');
    }catch(e){
      if(!ctrl.signal.aborted && draft.request===ctrl) {
        draft.warning='Online-Suche nicht erreichbar. Bild, Alter und Heimatort können manuell eingegeben werden.';
        if(age && K.ageValue(previousAge)===null && draft.age===previousAge){draft.age=21+Math.floor(Math.random()*19);draft.ageInfo='Zufälliges Spielalter (21–39), keine verifizierte Quelle.';}
      }
    }finally{
      if(draft.request===ctrl){draft.loading=false;draft.request=null;if(K.state?.view==='rosterpflege')K.render();}
    }
  }
  async function save(){
    const w=K.model?.byName.get(draft.name), base=draft.baseline;
    if(!w||!base||draft.loading||draft.saving)return;
    const ageInput=document.getElementById('rp-age');
    if(ageInput?.validity.badInput){draft.warning='Bitte ein ganzzahliges Alter eingeben.';K.render();return;}
    const name=w.name, ageText=draft.age, imageText=draft.image,year=K.model.curYear;
    const homeOpts={year,hometownText:draft.hometown,homeSuggestion:draft.homeSuggestion,homeInfo:draft.homeInfo,homeSource:draft.homeSource};
    const chosen=draft.candidates[draft.selected], candidate=chosen&&url(chosen.url)===url(imageText)?chosen:null;
    draft.saving=true;K.render();
    try{
      await K.store.venueTransaction(st=>{
        const saved=st.wrestlers?.[name]||{};
        const current={...w,...saved};
        current.age=Object.prototype.hasOwnProperty.call(saved,'age')?K.ageAtYear(saved.age,saved.ageYear,year):w.age;
        const patch=patchFor(current,base,ageText,imageText,candidate,homeOpts);
        if(Object.prototype.hasOwnProperty.call(patch,'age')&&st.game?.currentShow!=null&&String(st.game.currentShow)!==String(K.model.currentShow))throw Error('Die Spielwoche wurde geändert. Bitte neu öffnen.');
        if(!Object.keys(patch).length) return;
        (st.wrestlers ||= {})[name]={...st.wrestlers[name],...patch};
      },['wrestlers/'+name,'added','renames','game/currentShow']);
      K.rebuild();
      K.toast(name+' gespeichert');
      open(next(K.model,name)); 
    }catch(e){draft.warning=e.message||String(e);}
    finally{draft.saving=false;K.render();}
  }
  document.addEventListener('click',e=>{
    if(K.state?.view!=='rosterpflege'||!K.admin?.on)return;
    const el=e.target.closest('[data-rp-person],[data-rp-img],[data-rp]');
    if(!el||el.disabled||draft.saving)return;
    if(el.dataset.rpPerson!==undefined){open(K.model.byName.get(el.dataset.rpPerson));K.render();return;}
    if(el.dataset.rpImg!==undefined){
      const i=Number(el.dataset.rpImg), c=draft.candidates[i];if(c){draft.selected=i;draft.image=c.url;K.render();}return;
    }
    switch(el.dataset.rp){
      case 'lookup':lookup();break;
      case 'save':save();break;
      case 'skip':open(next(K.model,draft.name));K.render();break;
      case 'reset':open(K.model.byName.get(draft.name));K.render();break;
    }
  });
  document.addEventListener('input',e=>{
    if(K.state?.view!=='rosterpflege'||!K.admin?.on||draft.saving)return;
    const el=e.target;
    const refreshSave=()=>{const b=document.querySelector('[data-rp=save]');if(b)b.disabled=draft.loading||(!draft.image&&K.ageValue(draft.age)===draft.baseline?.age&&draft.hometown.trim()===(draft.baseline?.hometown||''));};
    if(el.id==='rp-home'){draft.hometown=el.value;draft.homeInfo='Manuelle Eingabe';draft.homeSource='';const info=document.getElementById('rp-home-info');if(info)info.textContent=draft.homeInfo;refreshSave();}
    if(el.id==='rp-age'){draft.age=el.value;draft.ageInfo='Manuelle Eingabe';const info=document.getElementById('rp-age-info');if(info)info.textContent=draft.ageInfo;refreshSave();}
    if(el.id==='rp-image'){draft.image=el.value;draft.selected=draft.candidates.findIndex(c=>url(c.url)===url(el.value));document.querySelectorAll('[data-rp-img]').forEach((btn,i)=>{const on=i===draft.selected;btn.setAttribute('aria-pressed',String(on));btn.closest('.rp-candidate')?.classList.toggle('on',on);});refreshSave();}
    if(el.id==='rp-search')draft.search=el.value;
    if(el.id==='rp-filter'){draft.query=el.value;K.render();const f=document.getElementById('rp-filter');if(f){f.focus();f.setSelectionRange(f.value.length,f.value.length);}}
  });
  K.afterRender=K.afterRender||[];
  K.afterRender.push(view=>{if(view!=='rosterpflege'&&draft.request){draft.request.abort();draft.request=null;draft.loading=false;}});
})(window.KHW);
