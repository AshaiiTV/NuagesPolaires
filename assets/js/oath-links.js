/* Une entrée d'historique pour l'arbre. Explorer les sceaux ne crée pas
   d'étapes supplémentaires. Les formulaires du MJ gardent leur propre dialogue. */
window.NPOathLinks = (function () {
  'use strict';
  let view=null;
  const matches=hash=>hash==='#np-serments'||hash==='#serments'||hash.startsWith('#serments?');
  function address(name,branch) {
    if(!name) return '#serments';
    const params=new URLSearchParams({voie:name});
    if(branch) params.set('branche',branch);
    return '#serments?'+params;
  }
  function select(name,branch) {
    const hash=address(name,branch);
    if(hash!==location.hash) history.replaceState(history.state,'',hash);
  }
  function dismiss() {
    const previous=view;
    view=null;
    previous?.dismiss();
  }
  function closed(mode) {
    view=null;
    if(mode==='library'){
      if(history.state?.npDepth>0) historyBack();
      else switchTab('accueil',null,true);
    }else if(history.state?.npPublicTree){
      history.back();
    }else if(matches(location.hash)){
      history.replaceState(history.state,'',location.pathname+location.search);
    }
  }
  function show(mode,trigger) {
    if(view && view.mode!==mode) dismiss();
    if(!view) view=NPOathTree.launch(mode,trigger,()=>closed(mode));
    const hash=location.hash;
    if(!view || !matches(hash)) return;
    const params=new URLSearchParams(hash.split('?')[1]||'');
    view.reveal(params.get('voie'),params.get('branche'));
  }
  function library() {
    show('library');
  }
  function open(name,branch) {
    if(!CU) return;
    if(_navCurrent!=='serments') switchDropTab('serments');
    view?.reveal(name,branch);
  }
  function publicRoute(trigger) {
    // Le portail peut déjà recevoir Retour pendant le chargement du moteur.
    if(!document.querySelector('#s-home.active, #s-first-steps.active') || typeof getAllSD!=='function' || !window.NPOathTree) return;
    if(matches(location.hash)){
      show('public',trigger || document.querySelector('.screen.active [data-open-oath-tree="public"]'));
    }else if(view?.mode==='public'){
      dismiss();
    }
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-open-oath-tree="public"]');
    if(!button || view) return;
    if(!matches(location.hash)) history.pushState({...history.state,npPublicTree:true},'','#serments');
    publicRoute(button);
  });
  window.addEventListener('popstate',()=>publicRoute());
  return {matches,open,library,publicRoute,dismiss,select,address};
})();
