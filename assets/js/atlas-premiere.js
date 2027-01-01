/* Projeter les découvertes de la campagne sans changer d’écran ni ouvrir une zone. */
(()=>{
  'use strict';
  if(window.NPAtlasLieux?.forestOnly)return;
  const byId=id=>document.getElementById(id);
  const home=byId('s-home'), app=byId('s-app'), dashboard=byId('accueil');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const icons={
    play:'M8 5v14l11-7z', close:'M6 6l12 12M6 18 18 6',
    music:'M3 9h4l5-4v14l-5-4H3ZM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9.2 9.2 0 0 1 0 13',
    quiet:'M3 9h4l5-4v14l-5-4H3ZM16 9l6 6m0-6-6 6',
    map:'m2 6 6-3 8 3 6-3v15l-6 3-8-3-6 3ZM8 3v15m8-12v15',
    replay:'M3 11a9 9 0 1 1 2.6 7.4M3 4v7h7',
    next:'m9 6 6 6-6 6',previous:'m15 6-6 6 6 6',
    star:'M12 1C11 9 9 11 1 12c8 1 10 3 11 11 1-8 3-10 11-11C15 11 13 9 12 1Z'
  };
  const icon=name=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.55" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
  const hall=document.createElement('dialog');
  hall.id='np-atlas-premiere';
  hall.setAttribute('aria-labelledby','np-premiere-title');
  hall.innerHTML='<div class="np-premiere-land" aria-hidden="true"></div>'+
    '<header><span>'+icon('star')+' Nuages Polaires</span>'+
      '<div class="np-at-master"><button type="button" data-premiere="music" aria-label="Activer la musique" aria-pressed="false" hidden>'+icon('quiet')+'</button></div>'+
      '<button type="button" data-premiere="skip" autofocus><span>Passer</span>'+icon('close')+'</button></header>'+
    '<div class="np-premiere-wait" role="status">'+icon('star')+'<span>La brume se lève…</span></div>'+
    '<div class="np-premiere-caption"><div class="np-premiere-sign"></div>'+
      '<h2 id="np-premiere-title" aria-live="polite"></h2><p hidden></p>'+
      '<div class="np-premiere-buttons" hidden>'+
        '<button type="button" data-premiere="replay">'+icon('replay')+'<span>Revoir</span></button>'+
        '<button type="button" data-premiere="visit">'+icon('map')+'Explorer la région</button>'+
        '<button type="button" data-premiere="home">Retour à l’accueil</button>'+
      '</div>'+
      '<div class="np-premiere-steps" hidden>'+
        '<button type="button" data-premiere="previous" aria-label="Découverte précédente">'+icon('previous')+'</button>'+
        '<span></span><button type="button" data-premiere="next" aria-label="Découverte suivante">'+icon('next')+'</button>'+
      '</div></div><div class="np-premiere-line" aria-hidden="true"></div>';
  document.body.append(hall);
  const get=selector=>hall.querySelector(selector);
  const control=key=>get('[data-premiere="'+key+'"]');
  const title=get('h2'), caption=get('.np-premiere-caption'), slide=get('.np-premiere-land');
  const intro=window.NPCartes.discoveryIntro(hall);
  const sign=get('.np-premiere-sign');
  const buttons=get('.np-premiere-buttons'), steps=get('.np-premiere-steps'), wait=get('.np-premiere-wait');
  const musicButton=control('music');
  let music;
  function musicState(state){
    const enabled=state==='playing'||state==='loading';
    musicButton.title=enabled?'Couper la musique':'Activer la musique';
    musicButton.setAttribute('aria-label',musicButton.title);
    musicButton.setAttribute('aria-pressed',String(enabled));
    musicButton.setAttribute('aria-busy',String(state==='loading'));
    musicButton.innerHTML=icon(enabled?'music':'quiet');
  }
  function disposeMusic(){
    music?.dispose();
    music=null;
    musicButton.hidden=true;
  }
  const validZone=zone=>/^(nord|z[1-5])$/.test(zone)||Object.hasOwn(window.NPAtlasLieux.siteParents,zone);
  const keyOf=zone=>'np_atlas_premiere_'+zone;
  const active=el=>el.classList.contains('active');
  const screen=()=>active(home)?home:active(app)&&active(dashboard)?dashboard:null;
  const busy=()=>window.__logoutBusy||window._authEntryPending||byId('db-loader')||document.body.inert;
  const currentUser=()=>window.CU||null;
  const generation=()=>window._dbSessionGeneration;
  const deadline=()=>AbortSignal.timeout?.(10000);
  let account=currentUser(),epoch=generation(),menu=null,request=null,timer,showing=null;
  let scenes=[],offered='',signedIn=false;
  const viewed=new Set(),pending=new Map(),guestViews=new Set();
  const validSession=()=>account===currentUser()&&epoch===generation()&&!window.__logoutBusy;
  const canPlay=()=>validSession()&&screen()===menu&&menu&&!busy()&&!document.hidden&&
    !document.querySelector('dialog[open],.moverlay.open,#cmdk.open,#mobile-drawer:not([inert]),.tab-popup-active');
  function seen(entry){
    if(entry.seen||viewed.has(entry.revision))return true;
    if(signedIn)return false;
    try{return localStorage.getItem(keyOf(entry.zone))===entry.revision;}catch{return false;}
  }
  async function read(signal){
    const data=await window._dbCall({action:'atlas_premieres'},{silent:true,signal});
    if(!data.ok||typeof data.signedIn!=='boolean'||!Array.isArray(data.scenes)||data.scenes.length>6+Object.keys(window.NPAtlasLieux.siteParents).length||
       data.scenes.some(s=>!s||!validZone(s.zone)||!/^[a-f0-9]{32}$/.test(s.revision)||typeof s.seen!=='boolean'))
      throw new Error('Liste des découvertes indisponible');
    return data;
  }
  // Aucun identifiant de compte, personnage ou appareil dans le stockage local.
  // Les reçus connectés ne changent ni la campagne ni la position RP.
  function remember(entry,authenticated){
    if(!validSession()||entry.seen||viewed.has(entry.revision))return;
    viewed.add(entry.revision);
    if(!authenticated){
      try{localStorage.setItem(keyOf(entry.zone),entry.revision);}catch{}
      guestViews.add(entry.revision);
      return;
    }
    pending.set(entry.revision,entry);
    receipt(entry);
  }
  async function receipt(entry){
    const {zone,revision}=entry;
    if(!validSession()||pending.get(revision)!==entry||entry.sending)return;
    entry.sending=true;
    try{
      const data=await window._dbCall({action:'atlas_seen',zone,revision},{silent:true,signal:deadline()});
      if(pending.get(revision)===entry&&(data.ok||data.status===409))pending.delete(revision);
    }catch{ /* Une reconnexion permettra de renvoyer le reçu de cette session. */ }
    finally{entry.sending=false;}
  }
  function stop(){
    showing?.controller.abort();
    music?.stop();
    intro(1);
    showing=null;
    slide.replaceChildren();
  }
  function leave(acknowledge=true){
    if(showing&&acknowledge)remember(showing.entry,signedIn);
    if(showing&&!acknowledge&&!seen(showing.entry))offered='';
    stop();
    if(hall.open)hall.close();
    if(menu)renderButton();
  }
  // Réserver la place des commandes avant le fondu du nom, même sur deux lignes.
  function prepareControls(error=false){
    control('visit').hidden=!account||!signedIn||error;
    control('home').hidden=!control('visit').hidden;
    control('replay').querySelector('span').textContent=error?'Réessayer':'Revoir';
    const index=scenes.indexOf(showing.entry);
    steps.hidden=scenes.length<=1;
    steps.querySelector('span').textContent=(index+1)+' / '+scenes.length;
    buttons.hidden=false;
  }
  function finish(state){
    intro(1);
    hall.dataset.state=state;
    wait.hidden=true;
    caption.style.opacity='1';
    caption.style.setProperty('--arrival',1);
    buttons.inert=steps.inert=false;
    control('skip').querySelector('span').textContent='Fermer';
    if(state!=='error')remember(showing.entry,signedIn);
  }
  async function project(entry,{manual=false,replay=false}={}){
    if(!entry||!scenes.includes(entry)||!menu||!validSession()||(!hall.open&&!canPlay()))return;
    stop();
    const controller=new AbortController(),{signal}=controller;
    const canvas=document.createElement('canvas');
    const still=motion.matches&&!replay;
    const {zone}=entry;
    showing={entry,controller};
    hall.dataset.zone=zone;
    hall.dataset.state='loading';
    slide.replaceChildren(canvas);
    const notice=window.NPCartes.discoveryMessage;
    title.textContent=notice;
    sign.textContent=still?notice:'✦';
    sign.setAttribute('aria-hidden',String(!still));
    let destination='';
    get('p').hidden=true;
    caption.style.opacity='0';
    caption.style.setProperty('--arrival',0);
    hall.style.setProperty('--progress',0);
    buttons.inert=steps.inert=true;
    buttons.hidden=steps.hidden=true;
    wait.hidden=false;
    control('skip').querySelector('span').textContent='Passer';
    if(!hall.open)hall.showModal();
    control('skip').focus({preventScroll:true});
    // Conserver le geste du clic avant les chargements, notamment sur Revoir.
    music??=window.NPAtlasAudio?.createPremiere?.(hall,musicState);
    musicButton.hidden=!music;
    music?.begin(zone,{still,manual});
    try{
      await window.NPCartes.projectDiscovery(canvas,{
        zone,zones:scenes.map(s=>s.zone),signal,still,
        onReady(name){
          if(signal.aborted)return;
          wait.hidden=true;
          destination=name;
          prepareControls();
          if(!still)hall.dataset.state='playing';
        },
        onProgress(fraction,amount){
          if(signal.aborted)return;
          music?.progress(fraction,amount);
          intro(fraction);
          if(fraction>=.56&&title.textContent!==destination)title.textContent=destination;
          hall.style.setProperty('--progress',fraction);
          const reveal=Math.max(0,Math.min(1,(fraction-.56)*5.5));
          const arrival=Math.max(0,Math.min(1,(fraction-.84)/.16));
          caption.style.opacity=reveal*reveal*(3-2*reveal);
          caption.style.setProperty('--arrival',arrival*arrival*(3-2*arrival));
        }
      });
      if(!signal.aborted)finish(still?'still':'ended');
    }catch{
      if(signal.aborted)return;
      music?.stop();
      musicButton.hidden=true;
      title.textContent=window.NPCartes.discoveredName?.(zone)||'Une région a été découverte';
      get('p').textContent='La projection 3D est indisponible pour le moment.';
      get('p').hidden=false;
      prepareControls(true);
      finish('error');
    }
  }
  function adjacent(direction){
    if(!showing||steps.hidden||steps.inert)return;
    const index=scenes.indexOf(showing.entry);
    project(scenes[(index+direction+scenes.length)%scenes.length],{manual:true});
  }
  hall.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||!showing)return;
    const {entry}=showing;
    switch(button.dataset.premiere){
      case 'music':if(validSession())music?.toggle();break;
      case 'replay':project(entry,{manual:true,replay:true});break;
      case 'next':adjacent(1);break;
      case 'previous':adjacent(-1);break;
      case 'visit':{
        leave();
        if(!account||!validSession())break;
        window.switchDropTab('cartes');
        document.querySelector('#cartes.active [data-atlas]')?.dispatchEvent(
          new CustomEvent('np:visit-discovery',{detail:{zone:entry.zone}}));
        break;
      }
      default:leave();
    }
  });
  hall.addEventListener('cancel',e=>{e.preventDefault();leave();});
  hall.addEventListener('close',()=>{if(!hall.open&&showing)leave(false);});
  hall.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();leave();}
    if(e.target.matches('[data-volume]'))return;
    if(e.key==='ArrowRight')adjacent(1);
    if(e.key==='ArrowLeft')adjacent(-1);
  });
  motion.addEventListener('change',()=>{
    if(motion.matches&&showing)project(showing.entry);
  });

  function renderButton(){
    const actions=menu?.querySelector(menu===home?'.np-hero-actions':'.au-actions');
    if(!actions)return;
    let button=actions.querySelector('[data-atlas-premieres]');
    if(!scenes.length){button?.remove();return;}
    if(!button){
      button=document.createElement('button');
      button.type='button';
      button.dataset.atlasPremieres='';
      button.setAttribute('aria-haspopup','dialog');
      button.setAttribute('aria-controls',hall.id);
      button.innerHTML=icon('play')+'<span>Découvertes de l’atlas</span>';
      button.addEventListener('click',()=>project(scenes.at(-1),{manual:true}));
      actions.append(button);
    }
  }
  function offer(){
    if(!scenes.length||!canPlay())return;
    const latest=scenes.at(-1);
    if(offered===latest.revision)return;
    offered=latest.revision;
    if(!seen(latest))project(latest);
  }
  function schedule(ms){
    clearTimeout(timer);
    if(menu&&!document.hidden)timer=setTimeout(refresh,ms);
  }
  async function refresh(){
    if(!menu||request||!validSession()||document.hidden||navigator.onLine===false)return;
    if(busy()){schedule(1500);return;}
    const controller=request=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),10000);
    try{
      const result=await read(controller.signal);
      if(controller!==request||!validSession()||screen()!==menu||controller.signal.aborted)return;
      if(result.signedIn!==!!account)return;
      const previous=scenes;
      scenes=result.scenes;
      signedIn=result.signedIn;
      const available=new Map(scenes.map(entry=>[entry.revision,entry]));
      if(showing){
        const current=available.get(showing.entry.revision);
        if(!current){
          leave(false);
          title.textContent='';
          delete hall.dataset.zone;
        }else{
          // La projection continue sur le même canevas. Seul l’index de
          // navigation doit suivre la nouvelle liste de découvertes.
          showing.entry=current;
          if(!buttons.hidden)prepareControls(hall.dataset.state==='error');
        }
      }
      // Si la dernière découverte a été corrigée, la précédente ne doit
      // pas être annoncée comme une nouveauté.
      const latest=scenes.at(-1);
      if(latest&&!available.has(previous.at(-1)?.revision)&&previous.some(s=>s.revision===latest.revision))
        offered=latest.revision;
      for(const entry of pending.values()){
        if(available.has(entry.revision))receipt(entry);
        else pending.delete(entry.revision);
      }
      // Si un invité poursuit directement vers la connexion, éviter le doublon
      // sur le même trajet. Une nouvelle session aura ses propres reçus.
      if(signedIn&&guestViews.size){
        for(const entry of scenes)if(guestViews.has(entry.revision))remember(entry,true);
        guestViews.clear();
      }
      renderButton();
      offer();
    }catch{ /* La navigation reste utilisable même si le serveur ne répond pas. */ }
    finally{
      clearTimeout(timeout);
      if(request===controller){request=null;schedule(20000);}
    }
  }
  function stopReading(){
    // Changer d’écran annule la lecture, sans masquer le délai de 10 s de refresh().
    if(!request)return;
    request.abort(Object.assign(new Error('Lecture interrompue par la navigation.'),{
      name:'AbortError',code:'NAVIGATION_CANCELLED'
    }));
    request=null;
  }
  function change(){
    const next=screen();
    if(validSession()&&menu===next){
      if(menu)renderButton();
      return;
    }
    clearTimeout(timer);
    stopReading();
    leave(false);
    if(!validSession()){
      disposeMusic();
      if(account)guestViews.clear();
      viewed.clear();pending.clear();
      offered='';
      account=currentUser();epoch=generation();
    }
    scenes=[];signedIn=false;menu=next;
    renderButton();
    if(menu)schedule(100);
  }
  const observer=new MutationObserver(change);
  for(const node of [home,app,dashboard])observer.observe(node,{attributes:true,attributeFilter:['class']});
  observer.observe(document.body,{attributes:true,attributeFilter:['data-np-authenticated']});
  observer.observe(byId('p-accueil-c'),{childList:true});
  // L’onglet Carte possède sa propre projection. Ne pas la rejouer en revenant au menu.
  document.addEventListener('np:discovery-viewed',async e=>{
    const zone=e.detail?.zone;
    if(!validZone(zone)||!account||!validSession())return;
    try{
      const viewer=account,sessionEpoch=epoch;
      const result=await read(deadline());
      if(viewer!==account||sessionEpoch!==epoch)return;
      const entry=result.scenes.find(s=>s.zone===zone);
      if(entry&&result.signedIn&&validSession())remember(entry,true);
    }catch{}
  });
  window.addEventListener('online',refresh);
  window.addEventListener('pagehide',()=>{
    clearTimeout(timer);
    stopReading();
    leave(false);
    disposeMusic();
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)clearTimeout(timer);
    else refresh();
  });
  window.addEventListener('pageshow',()=>{change();schedule(120);});
  change();
})();
