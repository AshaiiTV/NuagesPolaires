/* L'aperçu utilise son propre document. Aucune scène privée ne rejoint le
 * registre de la carte RP, même à la réouverture ou au changement de compte. */
(()=>{
  'use strict';
  const endpoint='/.netlify/functions/atlas-admin';
  const documentSource='<!doctype html><html lang="fr"><head><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<title>Atlas · vue administrateur</title><link rel="stylesheet" href="/assets/css/cartes.css">'+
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
  function embed(host,authorized,closeDialog){
    let frame,timer,checking;
    if(!closeDialog)host.replaceChildren();
    host.insertAdjacentHTML('beforeend','<p role="status">Ouverture de l’atlas privé…</p>'+
      '<p data-defog-error role="alert" hidden>Atlas privé indisponible. Vérifie ta session administrateur. '+
      '<button type="button" class="btn" data-defog-retry>Réessayer</button></p>');
    const status=host.querySelector('[role=status]');
    const error=host.querySelector('[data-defog-error]');
    function stop(){
      clearTimeout(timer);
      checking?.abort();checking=null;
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
            if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeDialog();}
          },true);
          view.NPCartes.render(view.document.querySelector('main'));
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
  window.NPAtlasInspection={mount,embed};
})();
