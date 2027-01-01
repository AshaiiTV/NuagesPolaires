function togglePasswordVisibility(inputId, btn){
  var input=document.getElementById(inputId);
  if(!input) return;
  var show=input.type==="password";
  input.type=show?"text":"password";
  if(btn){
    btn.classList.toggle("is-visible", show);
    btn.setAttribute("aria-label", show ? "Masquer le mot de passe" : "Afficher le mot de passe");
    btn.setAttribute("title", show ? "Masquer le mot de passe" : "Afficher le mot de passe");
  }
}

// Les vues publiques fonctionnent avant la fin du chargement du tableau de bord.
// Aucune donnée de formulaire dans l'URL, l'historique ou le stockage navigateur.
window.NPPortal=(function(){
  'use strict';
  const byId=id=>document.getElementById(id);
  const screens={
    's-home':'Accueil public',
    's-search':'Recherche',
    's-first-steps':'Premiers pas',
    's-hrp':'Règlement',
    's-register':'Inscription',
    's-login':'Connexion'
  };
  const owns=id=>Object.hasOwn(screens,id);
  const current=()=>document.querySelector('.screen.active');
  const help=byId('np-access-help');
  const focusHistory=new Map(), locations=new Map();
  let active=history.state?.npPortal?.index || 0;
  let queued=null, used=false, booted=false, pressed=null;
  const snapshot=()=>({
    id:current()?.id,
    index:active,
    y:window.scrollY,
    panel:byId('hrp-content').scrollTop
  });
  const guest=()=>!window.CU && !window.__logoutBusy && !window._resetAccountId;
  const busy=()=>window._authEntryPending || !byId('login-recovery').hidden || !byId('reg-loading').hidden;

  function canRestore(){
    if(!guest() || busy() || queued || document.querySelector('dialog[open], #np-oath-tree')) return false;
    const id=current()?.id;
    // Une session restaurée tardivement ne doit pas interrompre une visite du site.
    return (id==='s-home' && !used) || (id==='s-login' && !byId('login-id').value && !byId('login-pass').value);
  }

  function unlock(){
    const wait=queued;
    if(!wait) return;
    queued=null;
    wait.form.removeAttribute('aria-busy');
    wait.button.disabled=false;
    wait.caption.textContent=wait.text;
    return wait.form;
  }

  function incomplete(){
    if(help.open) help.close();
    const warning=byId('np-opening');
    warning.hidden=false;
    warning.innerHTML='Chargement incomplet. <a href="">Recharger la page</a>';
    document.body.appendChild(warning);
    warning.querySelector('a').focus();
  }
  if(!byId('help-form').onsubmit){
    document.addEventListener('click',event=>{
      if(event.target.closest('[data-np-help]')){
        unlock();
        incomplete();
      }
    });
  }

  // Un formulaire peut être rempli avant que ses fonctions serveur soient disponibles.
  // Une navigation ou la fermeture de la boîte de dialogue annule la demande en attente.
  function queueSubmission(event){
    const form=event.target;
    if(booted || !['login-form','reg-form','help-form'].includes(form.id)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(queued) return;
    const button=form.querySelector('button[type="submit"]');
    const caption=button.querySelector('span') || button;
    queued={form,button,caption,text:caption.textContent};
    form.setAttribute('aria-busy','true');
    button.disabled=true;
    caption.textContent='Ouverture en cours…';
  }
  document.addEventListener('submit',queueSubmission,true);
  // Retour, Suivant puis Échap peuvent livrer deux événements close avant le premier popstate.
  let helpBackPending=false;
  help.addEventListener('close',()=>{
    if(help.open) return;
    if(queued?.form.id==='help-form') unlock();
    if(!helpBackPending && guest() && history.state?.npPortal?.help){
      helpBackPending=true;
      history.back();
    }
  });
  document.addEventListener('input',event=>{if(queued?.form.contains(event.target)) unlock();});
  document.addEventListener('DOMContentLoaded',()=>{
    document.removeEventListener('submit',queueSubmission,true);
    const form=unlock();
    booted=typeof window.loginUnified==='function' && typeof window.register==='function';
    if(!booted){
      incomplete();
      document.addEventListener('submit',event=>{
        event.preventDefault();
        event.stopImmediatePropagation();
        incomplete();
      },true);
      return;
    }
    if(form && form.getClientRects().length && guest() && (form.id==='help-form')===help.open) form.requestSubmit();
  },{once:true});

  function clearPassword(field){
    field.value='';
    if(field.type==='text') togglePasswordVisibility(field.id,field.parentElement.querySelector('.password-eye'));
  }
  function push(next,button){
    active=history.state?.npPortal?.index || 0;
    history.replaceState({...history.state,npPortal:snapshot()},'');
    focusHistory.set(active,button || document.activeElement);
    active++;
    locations.delete(active);
    focusHistory.delete(active);
    history.pushState({npPortal:{...next,index:active}},'');
  }
  // Retour ferme d'abord le dialogue. Suivant le rouvre sans conserver le contact.
  function openingHelp(trigger){
    helpBackPending=false;
    unlock();
    if(guest() && owns(current()?.id) && !history.state?.npPortal?.help){
      push({...snapshot(),help:trigger.dataset.npHelp},trigger);
    }
    pressed=null;
  }
  function show(id,restore){
    if(!owns(id)) return;
    const previous=current(), screen=byId(id);
    if(previous!==screen && guest() && owns(previous?.id) && !restore){
      push({id,y:0},pressed);
    }
    if(restore) active=restore.index;
    pressed=null;
    if(previous!==screen){
      unlock();
      if(previous?.id==='s-login'){
        clearPassword(byId('login-pass'));
        byId('err-login').textContent='';
      }
      if(id!=='s-register' && id!=='s-hrp'){
        clearPassword(byId('reg-pass'));
        clearPassword(byId('reg-pass2'));
      }
    }
    document.querySelectorAll('.screen.active').forEach(el=>el.classList.remove('active','screen-enter'));
    screen.classList.add('active');
    document.title=screens[id]+' — Nuages Polaires';
    if(id==='s-hrp'){
      const source=focusHistory.get(active-1)?.closest('.screen')?.id;
      screen.querySelector('.hrp-actions .btn-out').textContent=source==='s-first-steps'
        ? '← Retour au guide' : source==='s-home' || !active ? '← Retour à l’accueil' : '← Retour';
      const panel=byId('hrp-content');
      if(!panel.querySelector('.rsec')){
        renderRegles('hrp-content');
        initRulesNavigation(panel);
      }
      if(restore && Number.isFinite(restore.panel)) panel.scrollTop=restore.panel;
    }else if(id==='s-login'){
      try { byId('login-remember').checked=localStorage.getItem('np_session_flag')==='1'; }catch{}
    }else if(id==='s-search'){
      window.clearSearch?.();
    }else if(id==='s-first-steps' && restore && !byId('public-first-steps-c').firstElementChild){
      window.renderFirstSteps('public-first-steps-c');
    }else if(id==='s-home' && window.initHomePage){
      window.initHomePage();
    }
    // Focus synchronisé avec le geste pour ouvrir le clavier mobile si nécessaire.
    const back=restore && focusHistory.get(active);
    const target=back?.isConnected && screen.contains(back) ? back :
      id==='s-search' ? byId('cmdk-input') : id==='s-login' ? byId('login-id') : id==='s-register' ? byId('reg-pseudo') :
      screen.querySelector('h1') || screen;
    if(target.tabIndex<0) target.tabIndex=-1;
    target.focus({preventScroll:true});
    if(id==='s-login' && !restore?.help) document.dispatchEvent(new Event('np:login-visible'));
    const y=restore?.y || 0;
    window.scrollTo({top:y,behavior:'instant'});
    requestAnimationFrame(()=>{
      if(current()!==screen) return;
      if(restore) window.scrollTo({top:y,behavior:'instant'});
      requestAnimationFrame(()=>{if(current()===screen)screen.classList.add('screen-enter');});
    });
  }

  function back(fallback){
    if(!guest() || busy()) return;
    unlock();
    if(history.state?.npPortal?.index>0) history.back();
    else window.showScreen(fallback);
  }
  function home(){
    if(!guest() || busy()) return;
    unlock();
    const distance=history.state?.npPortal?.index;
    if(distance>0) history.go(-distance);
    else window.showScreen('s-home');
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('.screen.active button, .screen.active a');
    if(!button || !owns(current()?.id)) return;
    used=true;
    pressed=button;
  },true);
  // Le navigateur peut restaurer seul le défilement d’un compte lors de F5.
  // Ne différer sa session que si la personne utilise effectivement le portail.
  function browsing(){
    const screen=current();
    if(screen?.id==='s-home' && !screen.inert) used=true;
  }
  window.addEventListener('wheel',browsing,{passive:true});
  window.addEventListener('touchmove',browsing,{passive:true});
  document.addEventListener('pointerdown',event=>{
    if(event.target===document.documentElement && event.clientX>=document.documentElement.clientWidth) browsing();
  });
  function restore(destination){
    if(!guest() || !destination || !owns(destination.id)) return;
    if(busy()){
      // Pendant l'envoi, revenir à l'entrée de départ sans écraser celle du règlement ou de l'accueil.
      if(active!==destination.index) history.go(active-destination.index);
      return;
    }
    if(help.open) help.close();
    else if(active!==destination.index) locations.set(active,snapshot());
    const saved=locations.get(destination.index);
    if(current()?.id===destination.id){
      // Le formulaire sous le dialogue reste exactement à sa place.
      active=destination.index;
      pressed=null;
    }else{
      show(destination.id,saved?.id===destination.id?saved:destination);
    }
    if(destination.help){
      const opener=focusHistory.get(active-1);
      const trigger=opener && current().contains(opener) ? opener : current().querySelector('[data-np-help]');
      trigger?.click();
    }
  }
  window.addEventListener('popstate',event=>{
    const destination=event.state?.npPortal;
    if(destination?.index!==active || current()?.id!==destination?.id) restore(destination);
  });
  document.addEventListener('keydown',event=>{
    if(['Tab','PageUp','PageDown','ArrowUp','ArrowDown','Home','End',' '].includes(event.key)) browsing();
    if(event.key!=='Escape' || event.defaultPrevented || event.isComposing || event.target.tagName==='SELECT' || window.CU || document.querySelector('dialog[open],.moverlay.open,#np-oath-tree')) return;
    if(!owns(current()?.id) || current().id==='s-home' || !byId('login-recovery').hidden || !byId('reg-loading').hidden) return;
    event.preventDefault();
    back(current().id==='s-register'?'s-hrp':'s-home');
  });
  if(!window.showScreen) window.showScreen=id=>show(id);
  document.addEventListener('np:portal-ready',()=>{
    const destination=history.state?.npPortal;
    if(destination && (destination.help || destination.id!==current()?.id)) restore(destination);
  },{once:true});
  return {show,back,home,owns,openingHelp,canRestore,get used(){return used;}};
})();
document.dispatchEvent(new Event('np:portal-ready'));
