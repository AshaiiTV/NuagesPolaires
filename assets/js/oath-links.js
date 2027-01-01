/* Une entrée d'historique pour l'arbre. Explorer les sceaux ne crée pas
   d'étapes supplémentaires. Le brouillon du MJ reste dans son formulaire. */
window.NPOathLinks = (function () {
  'use strict';
  let view=null, leaving=false;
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
    leaving=false;
    previous?.dismiss();
  }
  function exit(){
    if(!view || leaving) return;
    leaving=true;
    if(view.mode==='library'){
      if(history.state?.npDepth>0) historyBack();
      else switchTab('accueil',null,true);
    }else if(history.state?.npPublicTree || history.state?.npOathPicker){
      history.back();
    }else{
      // Lien public ouvert directement, sans page précédente dans le site.
      history.replaceState(history.state,'',location.pathname+location.search);
      dismiss();
    }
  }
  function show(mode,trigger) {
    if(view && view.mode!==mode) dismiss();
    if(!view) view=NPOathTree.launch(mode,trigger,exit);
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
  // Ne pas reconstruire l’onglet du MJ au retour, il contient le brouillon.
  // Seul un indicateur entre dans l’historique, jamais les champs.
  function formNavigation(event) {
    if(view?.mode==='np-c'){
      dismiss();
      return location.hash==='#'+_navCurrent;
    }
    if(!matches(location.hash) || !event.state?.npOathPicker) return false;
    const trigger=document.querySelector('#m-addp.open [data-open-oath-tree="np-c"]');
    if(!trigger) return false;
    view=NPOathTree.launch('np-c',trigger,exit);
    return !!view;
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-open-oath-tree]');
    if(!button || view) return;
    const mode=button.dataset.openOathTree;
    if(mode==='public'){
      if(!matches(location.hash)) history.pushState({...history.state,npPublicTree:true},'','#serments');
      publicRoute(button);
    }else if(mode==='np-c'){
      view=NPOathTree.launch(mode,button,exit);
      if(view) history.pushState({tab:'serments',npDepth:(history.state?.npDepth||0)+1,npOathPicker:true},'','#serments');
    }
  });
  window.addEventListener('popstate',()=>publicRoute());
  return {matches,open,library,publicRoute,formNavigation,dismiss,select,address};
})();
