/* Liens partageables des seules cartes visibles du catalogue. */
window.NPOathLinks = (function () {
  'use strict';
  function address(name,branch) {
    const params=new URLSearchParams({voie:name});
    if(branch) params.set('branche',branch);
    return '#serments?'+params;
  }
  function remember() {
    const snapshot={
      hash:location.hash, y:window.scrollY, panel:ge('serments').scrollTop,
      category:_sermFilter, rank:_sermLevelFilter
    };
    history.replaceState({...history.state,tab:'serments',oath:snapshot},'',snapshot.hash);
    return snapshot;
  }
  function setHash(hash) {
    if(location.hash!==hash) history.replaceState({...history.state,tab:'serments',oath:null},'',hash);
  }
  function filter(category,rank) {
    const selected=(selector,key,value)=>{
      const list=ge(selector);
      return Array.from(list.children).find(button=>button.dataset[key]===value)||list.firstElementChild;
    };
    filterSerments(category,selected('serm-filter','c',category));
    filterSermentLevel(rank,selected('serm-level-filter','level',rank));
  }
  function reset() {
    filter(null,null);
    setHash('#serments');
    ge('serm-filter').firstElementChild.focus({preventScroll:true});
  }
  function restore(snapshot) {
    if(!CU||!ge('serments').classList.contains('active')) return;
    const params=new URLSearchParams(snapshot.hash.split('?')[1]||'');
    const name=params.get('voie'), branch=params.get('branche');
    const card=Array.from(ge('serments-grid').querySelectorAll('[data-oath]')).find(el=>el.dataset.oath===name);
    const detail=card && Array.from(card.querySelectorAll('[data-branch]')).find(el=>el.dataset.branch===branch);
    const target=branch ? detail?.querySelector('summary') : card;
    filter(snapshot.category || null,snapshot.rank || null);
    if((name || branch) && !target) {
      setHash('#serments');
      ge('serm-count').textContent='Ce lien est indisponible. Voici les Serments que tu peux consulter.';
      ge('serm-count').scrollIntoView({block:'center'});
      return;
    }
    if(detail) detail.open=true;
    const saved=Number.isFinite(snapshot.y);
    history.replaceState({...history.state,tab:'serments',oath:saved?snapshot:null},'',snapshot.hash);
    if(target) target.focus({preventScroll:true});
    if(saved){
      ge('serments').scrollTop=snapshot.panel;
      window.scrollTo({top:snapshot.y,behavior:'instant'});
    } else if(target) {
      target.scrollIntoView({block:branch?'center':'start',behavior:'instant'});
    }
  }
  function open(name,branch) {
    if(_navCurrent==='serments') remember();
    switchDropTab('serments');
    restore({hash:address(name,branch)});
  }
  async function copy(detail) {
    const hash=address(detail.closest('[data-oath]').dataset.oath,detail.dataset.branch);
    setHash(hash);
    const url=new URL(location.pathname+hash,location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      notif('Lien de la branche copié.','ok');
    } catch {
      window.prompt('Copie le lien de cette branche',url);
    }
  }
  function mount(el) {
    _sermFilter=null;
    _sermLevelFilter=null;
    applySermentFilters();
    const shell=el.querySelector('.serm-shell');
    shell.addEventListener('click',function(event){
      const button=event.target.closest('button');
      if(!button) return;
      if(button.hasAttribute('data-copy-branch')) copy(button.closest('[data-branch]'));
      if(button.closest('.serm-filter')) setHash('#serments');
    });
    shell.addEventListener('toggle',function(event){
      const detail=event.target;
      if(!detail.hasAttribute('data-branch') || _navCurrent!=='serments') return;
      const name=detail.closest('[data-oath]').dataset.oath;
      const hash=address(name,detail.dataset.branch);
      if(detail.open) setHash(hash);
      else if(location.hash===hash) setHash(address(name));
    },true);
  }
  return {mount,open,restore,remember,reset};
})();
