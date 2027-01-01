/* L'aperçu utilise son propre document. Aucune scène privée ne rejoint le
 * registre de la carte RP, même à la réouverture ou au changement de compte. */
(()=>{
  'use strict';
  const endpoint='/.netlify/functions/atlas-admin';
  const documentSource='<!doctype html><html lang="fr"><head><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<title>Atlas · vue administrateur</title><link rel="stylesheet" href="/assets/css/cartes.css">'+
    '<link rel="stylesheet" href="/assets/css/atlas-panels.css"><link rel="stylesheet" href="/assets/css/atlas-interface.css">'+
    '<style>@font-face{font-family:Manrope;font-weight:400 700;src:url(/assets/fonts/manrope-latin.woff2)}'+
    '@font-face{font-family:"Cormorant Garamond";font-weight:400 600;src:url(/assets/fonts/cormorant-garamond-latin.woff2)}'+
    'html,body{background:#07141f;color:#fff9e9;margin:0}main [data-atlas]:not([data-wide=true]) .np-at-scene{height:100dvh;border-radius:0}'+
    '</style></head><body><main></main>'+
    '<script src="/assets/js/atlas-lieux.js"></script><script src="/assets/js/atlas-itineraires.js"></script>'+
    '<script src="/assets/js/cartes.js"></script>'+
    '<script crossorigin="use-credentials" src="'+endpoint+'"></script></body></html>';

  function mount(atlas,authorized){
    const bar=document.createElement('div');
    bar.className='np-at-admin-bar';
    const trigger=document.createElement('button');
    trigger.type='button';
    trigger.dataset.atlasDefog='';
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">'+
      '<path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3.5"/></svg>Sans brume';
    trigger.title='Consulter tous les lieux en privé';
    bar.append(trigger);
    atlas.append(bar);
    let dialog,dispose;
    function cleanup(){
      dispose?.();dispose=null;
      dialog?.close();dialog?.remove();dialog=null;
    }
    function open(){
      if(dialog||!authorized()||document.hidden)return;
      dialog=document.createElement('dialog');
      dialog.dataset.defogDialog='';
      dialog.setAttribute('aria-labelledby','np-defog-title');
      dialog.innerHTML='<header><div><span id="np-defog-title">Atlas sans brume</span>'+
        '<small>Admin · '+Object.keys(window.NPAtlasLieux.siteParents).length+' lieux · Lecture seule</small></div>'+
        '<button type="button" autofocus data-defog-close>Retour à la carte <span aria-hidden="true">×</span></button></header>';
      document.body.append(dialog);
      dialog.querySelector('[data-defog-close]').addEventListener('click',cleanup);
      dialog.addEventListener('cancel',e=>{e.preventDefault();cleanup();});
      dialog.showModal();
      dispose=embed(dialog,authorized,cleanup);
    }
    trigger.addEventListener('click',open);
    return {bar,dispose(){cleanup();bar.remove();}};
  }

  // Le raccourci de la carte RP et l’onglet Administration partagent les mêmes
  // contrôles. Seul l’onglet intégré peut se rouvrir au retour sur la page.
  function embed(host,authorized,closeDialog,campaign){
    let frame,timer,checking,controls;
    if(!closeDialog)host.replaceChildren();
    host.insertAdjacentHTML('beforeend','<p role="status">Ouverture de l’atlas privé…</p>'+
      '<p data-defog-error role="alert" hidden>Atlas privé indisponible. Vérifie ta session administrateur. '+
      '<button type="button" class="btn" data-defog-retry>Réessayer</button></p>');
    const status=host.querySelector('[role=status]');
    const error=host.querySelector('[data-defog-error]');
    function stop(){
      clearTimeout(timer);
      checking?.abort();checking=null;
      controls?.dispose();controls=null;
      frame?.remove();frame=null;
    }
    function hide(){if(closeDialog)closeDialog();else stop();}
    function visibility(){if(document.hidden)hide();else open();}
    function refuse(){
      stop();
      status.hidden=true;
      error.hidden=false;
    }
    async function verify(){
      const current=frame;
      if(!current)return;
      if(!authorized()){refuse();return;}
      const controller=checking=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),8000);
      try{
        const result=await fetch(endpoint,{method:'HEAD',credentials:'same-origin',cache:'no-store',signal:controller.signal});
        if(current!==frame)return;
        if(result.status!==204||!authorized())return refuse();
        controls?.refresh();
        timer=setTimeout(verify,30000);
      }catch{if(current===frame)refuse();}
      finally{clearTimeout(timeout);}
    }
    function open(){
      if(frame||document.hidden)return;
      if(!authorized())return refuse();
      status.hidden=false;
      error.hidden=true;
      const current=frame=document.createElement('iframe');
      current.allowFullscreen=true;
      current.title='Vue administrateur de tous les lieux';
      current.dataset.defogFrame='';
      current.addEventListener('load',()=>{
        if(frame!==current)return;
        if(!authorized())return refuse();
        const view=current.contentWindow;
        if(!view?.NPAtlasAdminReady||!view.NPCartes)return refuse();
        try{
          if(closeDialog)view.document.addEventListener('keydown',e=>{
            if(e.key!=='Escape'||view.document.querySelector('[data-wide=true],.np-at-mast [aria-expanded=true],.np-at-dock [aria-expanded=true],[data-cinematic]'))return;
            e.preventDefault();e.stopPropagation();closeDialog();
          },true);
          view.NPCartes.render(view.document.querySelector('main'));
          if(campaign)controls=bindCampaign(view,campaign,()=>frame===current&&authorized(),refuse);
          status.hidden=true;
          clearTimeout(timer);
          timer=setTimeout(verify,30000);
        }catch{refuse();}
      },{once:true});
      timer=setTimeout(refuse,30000);
      current.srcdoc=documentSource;
      host.append(current);
    }
    const retry=error.querySelector('[data-defog-retry]');
    retry.addEventListener('click',open);
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('pagehide',hide);
    window.addEventListener('pageshow',open);
    open();
    return function dispose(){
      stop();
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('pagehide',hide);
      window.removeEventListener('pageshow',open);
      retry.removeEventListener('click',open);
      status.remove();error.remove();
    };
  }
  function bindCampaign(view,campaign,authorized,refuse){
    const doc=view.document,root=doc.querySelector('[data-atlas]');
    const {siteParents,regions}=view.NPAtlasLieux;
    const zoneOf=key=>key==='north'?'nord':key;
    const name=key=>view.NPCartes.discoveredName(key);
    const selected=()=>zoneOf(root.dataset.activeRegion);
    const panel=doc.createElement('div');
    panel.dataset.rpStatus='';
    panel.setAttribute('aria-live','polite');
    panel.innerHTML='<span></span><button type="button" data-rp-reveal>Révéler en RP</button>'+
      '<button type="button" data-rp-conceal>Remettre la brume</button>'+
      '<button type="button" data-rp-parent></button><button type="button" data-rp-refresh>Actualiser</button>';
    const prompt=doc.createElement('dialog');
    prompt.dataset.rpPrompt='';
    prompt.setAttribute('aria-labelledby','np-rp-name');
    prompt.setAttribute('aria-describedby','np-rp-impact np-rp-children');
    prompt.innerHTML='<small></small><h2 id="np-rp-name"></h2>'+
      '<p id="np-rp-impact"></p><p id="np-rp-children" data-rp-children></p>'+
      '<div><button type="button" data-rp-cancel autofocus>Annuler</button>'+
      '<button type="button" data-rp-confirm></button></div>';
    root.querySelector('.np-at-context').append(panel);
    root.querySelector('.np-at-scene').append(prompt);
    const reveal=panel.querySelector('[data-rp-reveal]'),parent=panel.querySelector('[data-rp-parent]');
    const conceal=panel.querySelector('[data-rp-conceal]'),confirm=prompt.querySelector('[data-rp-confirm]');
    for(const button of [reveal,conceal])button.setAttribute('aria-haspopup','dialog');
    const retry=panel.querySelector('[data-rp-refresh]'),label=panel.querySelector('span');
    const legend=doc.createElement('div');
    legend.className='np-rp-legend';
    legend.innerHTML='<span>Sous la brume</span><span>Visible en RP</span>';
    root.querySelector('.np-at-list').before(legend);
    let visible,request,decision,failed=false,writing=false;
    function required(zone){
      const owner=siteParents[zone];
      if((zone==='z5'||owner==='z5')&&!visible.has('nord'))return 'nord';
      if(owner&&!regions[owner]&&!visible.has(owner))return owner;
    }
    function state(zone){
      if(failed)return 'error';
      if(!visible)return 'loading';
      return visible.has(zone)?'open':required(zone)?'locked':'hidden';
    }
    function applicable(change){
      return change?.zone===selected()&&!!name(change.zone)&&
        state(change.zone)===(change.action==='atlas_conceal'?'open':'hidden');
    }
    function render(){
      const zone=selected(),now=state(zone);
      if(prompt.open&&!applicable(decision))prompt.close();
      panel.hidden=!name(zone);
      if(panel.hidden)return;
      panel.dataset.state=now;
      reveal.hidden=now!=='hidden'||writing;
      conceal.hidden=now!=='open'||writing;
      parent.hidden=now!=='locked'||writing;
      retry.hidden=now!=='error'||writing;
      if(!parent.hidden){
        parent.textContent='D’abord '+name(required(zone));
        parent.title='Découvre d’abord '+name(required(zone));
      }
      label.textContent=writing?'Enregistrement…':now==='open'?'Visible en RP':now==='error'?'État inconnu':now==='loading'?'Vérification…':'';
      label.hidden=!label.textContent;
    }
    function paint(){
      for(const pin of root.querySelectorAll('[data-visit],[data-world-place],[data-site-pin]')){
        const key=zoneOf(pin.dataset.visit||pin.dataset.worldPlace||pin.dataset.sitePin);
        if(!name(key))continue;
        const status=state(key);
        pin.dataset.rpState=status;
        const hint=({open:'Visible en RP',locked:'Région à découvrir',hidden:'Sous la brume'})[status];
        const title=hint?name(key)+' · '+hint:name(key);
        pin.title=title;
        if(pin.hasAttribute('data-site-pin'))pin.setAttribute('aria-label',title);
      }
      render();
    }
    async function sync(change=null){
      if(!authorized()||document.hidden||writing||(request&&!change))return;
      if(change&&!applicable(change))return;
      request?.abort();
      const controller=request=new AbortController(),signal=controller.signal;
      const timeout=setTimeout(()=>controller.abort(),12000);
      writing=!!change;
      failed=false;
      render();
      try{
        if(writing){
          const access=await fetch(endpoint,{method:'HEAD',credentials:'same-origin',cache:'no-store',signal});
          if(request!==controller||!authorized())return;
          if(access.status!==204)return refuse();
        }
        const result=await campaign(change,signal);
        if(request===controller&&authorized())visible=new Set(result);
      }catch{
        if(request===controller){failed=true;visible=null;}
      }finally{
        clearTimeout(timeout);
        if(request===controller){request=null;writing=false;paint();}
      }
    }
    function ask(action){
      const zone=selected();
      if(!authorized()||writing||prompt.open||!applicable({zone,action}))return;
      decision={zone,action};
      const hide=action==='atlas_conceal',site=!!siteParents[zone];
      prompt.dataset.change=action;
      prompt.querySelector('small').textContent=hide?'Correction RP':'Découverte RP';
      prompt.querySelector('h2').textContent=name(zone);
      prompt.querySelector('#np-rp-impact').textContent=(hide?'Remettre':'Lever')+' la brume sur '+
        (site?'ce lieu':'cette région')+' pour tous les joueurs ?';
      const note=prompt.querySelector('[data-rp-children]');
      if(site)note.textContent=hide?'La région et les autres lieux resteront inchangés.':'';
      else if(hide){
        const nested=zone==='nord'&&visible.has('z5');
        note.textContent=(nested?'La brume recouvrira aussi « '+name('z5')+' » et les lieux des deux régions. ':
          'Les lieux de cette région seront aussi masqués. ')+
          'Les découvertes déjà validées réapparaîtront à la réouverture.';
      }else note.textContent='Seules les découvertes déjà validées réapparaîtront avec la région.';
      note.hidden=!note.textContent;
      confirm.textContent=hide?'Remettre la brume':'Lever la brume';
      prompt.showModal();
    }
    reveal.onclick=()=>ask('atlas_reveal');
    conceal.onclick=()=>ask('atlas_conceal');
    prompt.querySelector('[data-rp-cancel]').onclick=()=>prompt.close();
    confirm.onclick=()=>{
      if(!prompt.open||!decision)return;
      const change=decision;
      prompt.close();decision=null;
      sync(change);
      root.querySelector('.np-at-view').focus({preventScroll:true});
    };
    prompt.addEventListener('keydown',e=>e.stopPropagation());
    parent.onclick=()=>{
      if(state(selected())!=='locked')return;
      root.dispatchEvent(new view.CustomEvent('np:visit-discovery',{detail:{zone:required(selected())}}));
    };
    retry.onclick=()=>sync();
    root.addEventListener('np:atlas-selection',render);
    root.addEventListener('np:atlas-directory',paint);
    sync();
    return {refresh:()=>sync(),dispose(){request?.abort();request=null;}};
  }
  window.NPAtlasInspection={mount,embed};
})();
