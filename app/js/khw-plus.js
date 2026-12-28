// KHW+ – fiktives Streamingportal. Nur das Intro wird abgespielt, keine Spielmechanik.
window.KHW = window.KHW || {};
(function(K){
  'use strict';
  const VIEW='khwplus', VIDEO='073b0pk8_78', SIGNAL='khwPlusStart', LEAD_MS=1800, MAX_AGE=120000;
  const esc=K.esc;
  const icon=n=>'<span class="ms" aria-hidden="true">'+n+'</span>';
  const current=m=>{
    const s=m?.dueShow;
    return s&&!s.ended&&(s.series==='Lucky7'||(!s.series&&s.type==='Lucky7'))?s:null;
  };
  const key=s=>s?String(s.key):'';
  const title=s=>(s.seriesLabel||'Lucky7')+(s.typeIndex?' Folge '+s.typeIndex:'')+' – '+K.MONTHS[s.date.month]+' W'+s.date.week;
  const cast=(m,s)=>{
    const seen=new Set(), names=[];
    // Main Event zuerst; Teams werden in tatsächliche Mitglieder aufgelöst.
    for(const mt of [...(s.matches||[])].reverse()){
      for(const name of K.participants(mt)){
        for(const n of K.teamMembers(m,name)||[name]){
          if(!seen.has(n)){seen.add(n);const w=m.byName.get(n);if(w&&/^https?:\/\//i.test(w.image||''))names.push(w);}
        }
      }
    }
    return names.slice(0,6);
  };
  const getEvent=raw=>{
    let e;try{e=typeof raw==='string'?JSON.parse(raw):null;}catch{return null;}
    return e&&typeof e.id==='string'&&e.id.length<90&&e.show&&typeof e.show==='string'&&Number.isFinite(e.at)&&e.video===VIDEO?e:null;
  };
  const now=()=>Date.now();
  function newEvent(show,t=now(),id=crypto.randomUUID()){
    return {id,show:key(show),video:VIDEO,at:t+LEAD_MS};
  }
  function shouldReceive(e,s,seen,entered,t=now()){
    // Nur neue Starts auf der gerade offenen Seite, nie einen alten Spielstand abspielen.
    return !!(e&&s&&e.show===key(s)&&e.id!==seen&&e.at>=entered-5000&&e.at>=t-MAX_AGE&&e.at<=t+30000);
  }
  const elapsed=(e,t=now())=>Math.max(0,(t-e.at)/1000);
  const later=(e,a)=>!a||e.at>a.at||(e.at===a.at&&e.id>a.id);
  const signal=()=>getEvent(K.store?.state?.[SIGNAL]);
  const connected=()=>!K.cloud?.on||K.cloud.test||K.cloud.status==='verbunden';
  const logo=(name,cls)=>'<img class="'+cls+'" src="'+esc(K.LOGOS[name])+'" alt="'+esc(name)+'">';
  const masthead=()=>'<div class="kp-head">'+'<img class="kp-brand" src="../img/logos/KHW-Plus-Logo.png" alt="KHW+">'+'<nav class="kp-menu" aria-label="KHW+ Vorschau"><span class="kp-selected" aria-current="page">Live</span><span aria-disabled="true">Shows</span></nav><div class="kp-search" aria-disabled="true">'+icon('search')+'<span>Suche</span></div></div>';
  function poster(m,s){
    const people=cast(m,s);
    return '<div class="kp-poster"><div class="kp-glow" aria-hidden="true"></div>'+
      '<div class="kp-cast" aria-hidden="true">'+people.map(w=>'<img alt="" src="'+esc(w.image)+'" referrerpolicy="no-referrer" onerror="this.style.visibility=\'hidden\'">').join('')+'</div>'+
      '<div class="kp-shade"></div><div class="kp-feature"><div class="kp-live"><i></i> LIVE</div>'+logo('Lucky7','kp-lucky')+
      '<button class="kp-play" type="button" data-kp="start">'+icon('play_arrow')+' Jetzt startet</button></div></div>';
  }
  function render(m){
    const s=current(m);
    return K.frame(VIEW,{url:'khw.plus/live',cls:'kp-frame'},'<div class="kp-portal" data-kp-show="'+esc(key(s))+'">'+masthead()+
      (s?'<div class="kp-hero">'+poster(m,s)+'</div><div class="kp-meta"><div><h2>'+esc(title(s))+'</h2></div><div class="kp-controls"><span class="kp-status" role="status" aria-live="polite"></span><button class="kp-small" type="button" data-kp="join" hidden>'+icon('volume_up')+' Ton aktivieren</button><button class="kp-small" type="button" data-kp="back" hidden>'+icon('arrow_back')+' Zurück</button></div></div>':
        '<div class="kp-off">'+logo('Lucky7','kp-lucky')+'<h2>Aktuell nicht auf Sendung</h2><p>Der Stream ist verfügbar, sobald Lucky7 als nächste Show ansteht.</p></div>')+'</div>');
  }
  K.views[VIEW]={title:'KHW+',icon:'add',render};
  const group=K.NAV.find(x=>x[1].includes('notes'));
  if(group&&!group[1].includes(VIEW))group[1].splice(group[1].indexOf('notes'),0,VIEW);

  // Eine Startmarke im bestehenden authentifizierten gemeinsamen Spielstand.
  // Nur eine separate Zeile, keine Buchung, kein Spieltag und keine Änderung der Card.
  // Der Spieler empfängt sie nur, wenn er das Portal zur passenden Lucky7 geöffnet hat.
  let session=null, player=null, apiPromise=null, timer=null, retryTimer=null, readyTimer=null, driftTimer=null, generation=0, ready=false, mutedRetry=false, localMute=false, corrected=false;
  const portal=()=>document.querySelector('.kp-portal');
  const status=t=>{const el=portal()?.querySelector('.kp-status');if(el)el.textContent=t;};
  const ctl=(name,visible,label)=>{const el=portal()?.querySelector('[data-kp="'+name+'"]');if(el){el.hidden=!visible;if(label)el.textContent=label;}};
  function clearPlayer(){
    generation++;
    clearTimeout(timer);clearTimeout(retryTimer);clearTimeout(readyTimer);clearTimeout(driftTimer);timer=retryTimer=readyTimer=driftTimer=null;
    try{player?.destroy();}catch{}player=null;ready=false;mutedRetry=false;localMute=false;corrected=false;
  }
  function leave(){clearPlayer();session=null;}
  function finish(){
    clearPlayer();
    if(session)session.active=null;
    K.render();
  }
  function setupAPI(){
    if(window.YT?.Player)return Promise.resolve(window.YT);
    if(apiPromise)return apiPromise;
    apiPromise=new Promise((resolve,reject)=>{
      const previous=window.onYouTubeIframeAPIReady;
      const script=document.createElement('script');
      script.src='https://www.youtube.com/iframe_api';script.async=true;
      const timeout=setTimeout(()=>{script.remove();reject(new Error('YouTube ist nicht erreichbar.'));},15000);
      window.onYouTubeIframeAPIReady=()=>{clearTimeout(timeout);if(typeof previous==='function')previous();resolve(window.YT);};
      script.onerror=()=>{clearTimeout(timeout);script.remove();reject(new Error('YouTube ist nicht erreichbar.'));};
      document.head.appendChild(script);
    }).catch(e=>{apiPromise=null;throw e;});
    return apiPromise;
  }
  const alive=(g,e)=>g===generation&&session?.active?.id===e.id&&K.state?.view===VIEW&&key(current(K.model))===e.show;
  function failed(e,msg){
    if(session?.active?.id!==e.id)return;
    clearPlayer();
    const host=portal()?.querySelector('.kp-hero');
    if(host)host.innerHTML='<div class="kp-error"><h2>Intro kann nicht geladen werden</h2><p>'+esc(msg)+'</p><button class="kp-play" data-kp="retry" type="button">Erneut versuchen</button><a href="https://youtu.be/'+VIDEO+'" target="_blank" rel="noopener noreferrer">Auf YouTube öffnen</a></div>';
    status('');ctl('join',false);ctl('back',true);
  }
  function join(){
    const e=session?.active;if(!e||!ready||!player)return;
    try{
      player.unMute();
      localMute=false;
      if(player.getPlayerState()!==1){player.seekTo(elapsed(e),true);player.playVideo();}
      status('Intro läuft');ctl('join',false);
    }catch{ctl('join',true,'Jetzt synchron einsteigen');}
  }
  function launch(e,g){
    if(!alive(g,e)||!player||!ready)return;
    const wait=e.at-now();
    if(wait>25){timer=setTimeout(()=>launch(e,g),wait);return;}
    status('Intro wird gestartet …');
    try{
      // Falls der Player noch lädt, wird auf die gemeinsame Startzeit aufgeschlossen.
      player.loadVideoById({videoId:VIDEO,startSeconds:elapsed(e)});
      retryTimer=setTimeout(()=>{
        if(alive(g,e)&&player?.getPlayerState()!==1){ctl('join',true,'Jetzt synchron einsteigen');status('Zum gemeinsamen Intro einsteigen');}
      },7000);
    }catch{failed(e,'Bitte versuche es erneut.');}
  }
  async function begin(e){
    if(!session||!later(e,session.active))return;
    session.seen=e.id;session.handled.add(e.id);session.active=e;
    clearPlayer();const g=generation;
    const host=portal()?.querySelector('.kp-hero');
    if(!host)return;
    host.innerHTML='<div class="kp-video"><div id="kp-player"></div></div>';
    status('Gemeinsamer Start …');ctl('join',false);ctl('back',true);
    try{
      const YT=await setupAPI();
      if(!alive(g,e))return;
      readyTimer=setTimeout(()=>{if(alive(g,e)&&!ready)failed(e,'Der YouTube-Player antwortet nicht.');},15000);
      player=new YT.Player('kp-player',{videoId:VIDEO,width:'100%',height:'100%',
        playerVars:{autoplay:0,playsinline:1,rel:0,origin:location.origin},
        events:{
          onReady:ev=>{
            if(!alive(g,e))return;
            clearTimeout(readyTimer);player=ev.target;ready=true;
            const frame=player.getIframe?.();
            if(frame){frame.setAttribute('allow','autoplay; encrypted-media; picture-in-picture; fullscreen');frame.setAttribute('referrerpolicy','strict-origin-when-cross-origin');}
            launch(e,g);
          },
          onAutoplayBlocked:()=>{
            if(!alive(g,e)||!player)return;
            if(!mutedRetry){
              mutedRetry=true;localMute=true;player.mute();player.seekTo(elapsed(e),true);player.playVideo();
              status('Intro startet stumm');ctl('join',true,'Ton aktivieren');
            }else{status('Browser wartet auf einen Klick');ctl('join',true,'Jetzt synchron einsteigen');}
          },
          onStateChange:ev=>{
            if(!alive(g,e))return;
            if(ev.data===1){
              clearTimeout(retryTimer);status(localMute?'Intro läuft stumm':'Intro läuft');ctl('join',localMute,'Ton aktivieren');
              // Einmal die Startverzögerung durch Pufferung korrigieren; danach bleiben die YouTube-Steuerelemente lokal bedienbar.
              if(!corrected){corrected=true;driftTimer=setTimeout(()=>{
                if(!alive(g,e)||player?.getPlayerState()!==1)return;
                const target=elapsed(e), actual=player.getCurrentTime?.(), duration=player.getDuration?.();
                if(Number.isFinite(actual)&&duration>target+1 && Math.abs(actual-target)>1.3)player.seekTo(target,true);
              },500);}
            }
            else if(ev.data===0){finish();}
          },
          onError:ev=>{if(alive(g,e))failed(e,'YouTube-Fehler '+ev.data+'. Bitte prüfe, ob das Einbetten des Intros erlaubt ist.');}
        }});
    }catch(err){if(alive(g,e))failed(e,err.message||'YouTube ist nicht erreichbar.');}
  }
  function after(view){
    if(view!==VIEW){if(session)leave();return;}
    const s=current(K.model),root=portal(),k=key(s);
    if(!root)return;
    if(!session||session.show!==k){
      if(session)leave();
      const previous=signal()?.id||null;
      session={show:k,entered:now(),seen:previous,handled:new Set(previous?[previous]:[]),active:null};
      return;
    }
    const e=signal();
    if(shouldReceive(e,s,session.seen,session.entered)&&!session.handled.has(e.id)) {
      if(later(e,session.active))begin(e);
      else {session.seen=e.id;session.handled.add(e.id);}
    }
  }
  // Ein laufender YouTube-iframe bleibt bei normalen Spielstands-Neurenderings unangetastet.
  function retain(view,m){
    return view===VIEW&&!!session?.active&&session.show===key(current(m))&&portal()?.dataset.kpShow===session.show;
  }
  K.afterRender=K.afterRender||[];K.afterRender.push(after);
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('[data-kp]');if(!b||K.state?.view!==VIEW)return;
    const what=b.dataset.kp,s=current(K.model);
    if(what==='start'&&s&&session&&!session.active){
      if(!connected()){status('Nicht verbunden. Bitte zuerst die Verbindung wiederherstellen.');return;}
      const e=newEvent(s);
      // Erst der ausdrückliche Klick löst die gemeinsame Wiedergabe aus.
      // Testmodus bleibt über die bestehende Store-Logik von den Live-Daten getrennt.
      K.store.update(st=>{st[SIGNAL]=JSON.stringify(e);});
      begin(e);
    }else if(what==='join')join();
    else if(what==='back')finish();
    else if(what==='retry'&&session?.active){
      const e=session.active;session.active=null;begin(e);
    }
  });
  K.khwPlus={current,cast,title,newEvent,getEvent,shouldReceive,elapsed,later,retain,VIEW,VIDEO,SIGNAL};
})(window.KHW);
