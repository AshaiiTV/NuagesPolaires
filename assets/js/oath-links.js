/* Liens partageables des seules cartes visibles du catalogue. */
window.NPOathLinks = (function () {
  'use strict';
  let owner;
  function address(name,branch) {
    const params=new URLSearchParams({voie:name});
    if(branch) params.set('branche',branch);
    return '#serments?'+params;
  }
  function remember() {
    const snapshot={
      hash:location.hash, y:window.scrollY, panel:ge('serments').scrollTop,
      category:_sermFilter, rank:_sermLevelFilter,
      expanded:ge('serments').querySelector('.serm-toggle')?.getAttribute('aria-expanded')==='true',
      ranksOpen:ge('serments').querySelector('.serm-ranks')?.open
    };
    history.replaceState({...history.state,tab:'serments',oath:snapshot},'',snapshot.hash);
    return snapshot;
  }
  function setHash(hash) {
    if(location.hash!==hash || history.state?.oath) history.replaceState({...history.state,tab:'serments',oath:null},'',hash);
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
    ge('serm-query').value='';
    filter(null,null);
    setHash('#serments');
    const first=ge('serm-filter').firstElementChild;
    (first.getClientRects().length ? first : ge('serments').querySelector('.serm-toggle')).focus({preventScroll:true});
  }
  function restore(snapshot) {
    if(!CU||!ge('serments').classList.contains('active')) return;
    const params=new URLSearchParams(snapshot.hash.split('?')[1]||'');
    const name=params.get('voie'), branch=params.get('branche');
    const card=Array.from(ge('serments-grid').querySelectorAll('[data-oath]')).find(el=>el.dataset.oath===name);
    const detail=card && Array.from(card.querySelectorAll('[data-branch]')).find(el=>el.dataset.branch===branch);
    const target=branch ? detail?.querySelector('summary') : card;
    const saved=Number.isFinite(snapshot.y);
    // Garder les sélections compatibles avec le lien appelé depuis la recherche.
    let category=saved?snapshot.category:_sermFilter;
    let rank=saved?snapshot.rank:_sermLevelFilter;
    if(card && card.dataset.cat!==category) category=null;
    if(card && card.dataset.level!==rank) rank=null;
    if(!saved && (name || branch)) ge('serm-query').value='';
    filter(category || null,rank || null);
    if(saved){
      ge('serments').querySelector('.serm-toggle').setAttribute('aria-expanded',String(!!snapshot.expanded));
      ge('serments').querySelector('.serm-ranks').open=!!snapshot.ranksOpen;
    }
    if((name || branch) && !target) {
      setHash('#serments');
      ge('serm-count').textContent='Ce lien est indisponible. Voici les Serments que tu peux consulter.';
      ge('serm-count').scrollIntoView({block:'center'});
      return;
    }
    if(target) card.querySelector('.np-oath-info').open=true;
    if(detail) detail.open=true;
    history.replaceState({...history.state,tab:'serments',oath:saved?snapshot:null},'',snapshot.hash);
    if(target) target.focus({preventScroll:true});
    if(saved){
      ge('serments').scrollTop=snapshot.panel;
      // L’historique natif et la hauteur des branches se stabilisent après popstate.
      // Ne pas reprendre la main si la personne a commencé à naviguer ailleurs.
      const restoreY=()=>window.scrollTo({top:snapshot.y,behavior:'instant'});
      restoreY();
      requestAnimationFrame(()=>{
        if(_navCurrent==='serments' && location.hash===snapshot.hash && history.state?.oath?.y===snapshot.y) restoreY();
      });
    } else if(target) {
      (detail || target).scrollIntoView({block:'start',behavior:'instant'});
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
    const account=CU && (CU.id || CU.name);
    if(owner!==account){
      owner=account;
      _sermFilter=null;
      _sermLevelFilter=null;
    }
    filter(_sermFilter,_sermLevelFilter);
    const shell=el.querySelector('.serm-shell');
    shell.querySelector('#serm-query').addEventListener('input',()=>{
      applySermentFilters();
      setHash('#serments');
    });
    const toggle=shell.querySelector('.serm-toggle');
    toggle.addEventListener('click',()=>{
      toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
    });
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
      if(detail.open){
        if(location.hash===hash) return;
        setHash(hash);
        const nav=ge('main-tabs').getBoundingClientRect();
        const bottom=nav.width>nav.height ? nav.top : innerHeight;
        const copy=detail.querySelector('[data-copy-branch]').getBoundingClientRect();
        if(copy.bottom>bottom-8) detail.scrollIntoView({block:'start',behavior:'instant'});
      } else if(location.hash===hash) setHash(address(name));
    },true);
  }
  return {mount,open,restore,remember,reset};
})();
