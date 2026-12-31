/* Lecture par chapitre. Seuls le numéro du chapitre et le mode de lecture
   restent dans l’historique. La recherche ne quitte jamais la page. */
window.NPReader = (() => {
  'use strict';
  const levels = [1, 1.125, 1.25, 1.4];
  const storageKey = 'np:reader:scale';
  let level = 0;
  try {
    const saved = Number(localStorage.getItem(storageKey));
    if (Number.isInteger(saved) && levels[saved]) level = saved;
  } catch { /* La lecture reste possible sans stockage. */ }
  const specs = {
    synopsis: ['p-synopsis-c','Histoire du monde'],
    combat: ['p-combat-c','Système de jeu'],
    reglement: ['p-regles-c','Règlement']
  };
  const names = ['Préambule', 'Hors jeu (HRP)', 'Jeu de rôle (RP)', 'Sanctions et modération',
    'Dispositions finales', 'Glossaire', 'Mentions légales', 'Confidentialité'];
  const controllers = new WeakMap();
  const wide = matchMedia('(min-width:1250px)');
  let mounted;
  wide.addEventListener('change',()=>mounted?.layout());
  const fold = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  function chapters(panel,id) {
    if (id !== 'synopsis') return Array.from(panel.querySelectorAll('.rsec'), (section,i)=>{
      const heading = section.querySelector(id==='combat'?'h3':'h2');
      const name = id==='reglement' && names[i] || heading?.textContent.trim().replace(/^[IVX]+\.\s+/,'');
      return {elements:[section],heading,name};
    });
    const list = [];
    for (const paragraph of panel.querySelector('.synopsis-manuscript').children) {
      const heading = paragraph.querySelector('.synopsis-beat');
      if (heading) list.push({elements:[],heading,name:heading.textContent.trim()});
      list.at(-1).elements.push(paragraph);
    }
    list[0].elements.unshift(panel.querySelector('.synopsis-hero'));
    return list;
  }
  function build(id,panel,name) {
    const list = chapters(panel,id);
    if (!list.length || list.some(c=>!c.heading)) return;
    const bar = document.createElement('nav');
    bar.setAttribute('aria-label','Lecture · '+name);
    bar.className = 'np-reader';
    bar.innerHTML =
      '<button class="np-contents-btn" type="button" aria-expanded="false" aria-controls="'+id+'-index">'+
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5"/></svg>Sommaire</button>'+
      '<span class="np-chapter-index" aria-live="polite"></span>'+
      '<div class="np-type-tools" role="group" aria-label="Taille du texte">'+
      '<button type="button" aria-label="Réduire le texte" title="Réduire le texte">A−</button>'+
      '<output aria-label="Taille du texte"></output>'+
      '<button type="button" aria-label="Agrandir le texte" title="Agrandir le texte">A+</button></div><i aria-hidden="true"></i>';
    const [toggle,down,up] = bar.querySelectorAll('button');
    const count = bar.querySelector('.np-chapter-index');
    const index = document.createElement('section');
    index.id=id+'-index';
    index.className='np-contents';
    index.setAttribute('aria-label','Sommaire');
    index.hidden=true;
    index.innerHTML='<h2></h2><input type="search" placeholder="Chercher dans le texte" aria-label="Chercher dans tous les chapitres" autocomplete="off">'+
      '<div class="np-contents-list"></div><p role="status"></p><button class="np-read-all" type="button"></button>';
    const contentsTitle=index.querySelector('h2');
    const bookTitle=document.createElement('span');
    bookTitle.className='np-book-title';
    bookTitle.textContent=name;
    count.before(bookTitle);
    function layout() {
      const wasInIndex=index.contains(document.activeElement);
      const wasOnToggle=document.activeElement===toggle;
      contentsTitle.textContent=wide.matches?'Sommaire':name;
      bookTitle.hidden=!wide.matches;
      toggle.hidden=wide.matches;
      index.hidden=!wide.matches;
      toggle.setAttribute('aria-expanded',String(wide.matches));
      if(!wide.matches && wasInIndex) toggle.focus({preventScroll:true});
      if(wide.matches && wasOnToggle) search.focus({preventScroll:true});
    }
    const search=index.querySelector('input'), links=index.querySelector('.np-contents-list');
    const all=index.querySelector('.np-read-all');
    const footer=document.createElement('nav');
    footer.className='np-turn-page';
    footer.setAttribute('aria-label','Changer de chapitre');
    footer.innerHTML='<button type="button"></button><button type="button"></button>';
    const [prev,next]=footer.children;
    let active=0, full=false;
    list.forEach((c,i)=>{
      c.heading.tabIndex=-1;
      c.key=fold(c.name+' '+c.elements.map(node=>node.textContent).join(' '));
      c.button=document.createElement('button');
      c.button.type='button';
      const n=document.createElement('span');
      n.textContent=String(i+1).padStart(2,'0');
      c.button.append(n,c.name);
      c.button.addEventListener('click',()=>show(i,false));
      links.append(c.button);
    });
    function filter() {
      const words=fold(search.value).split(' ');
      const hits=list.filter(c=>{
        const match=words.every(word=>c.key.includes(word));
        c.button.hidden=!match;
        return match;
      });
      index.querySelector('[role=status]').textContent=hits.length===0?'Aucun chapitre trouvé. Essaie un autre mot.':
        search.value.trim()?hits.length+' chapitre'+(hits.length>1?'s':''):'';
      return hits;
    }
    function openMenu(open) {
      index.hidden=!wide.matches && !open;
      toggle.setAttribute('aria-expanded',String(!index.hidden));
      if(open){
        search.value='';
        filter();
        window.scrollTo({top:0,behavior:'instant'});
        search.focus({preventScroll:true});
      }
    }
    function show(i,continuous,focus=true) {
      active=i;
      full=continuous;
      openMenu(false);
      list.forEach((c,k)=>{
        c.elements.forEach(node=>{node.hidden=!full && k!==i});
        if(!full && i===k) c.button.setAttribute('aria-current','step');
        else c.button.removeAttribute('aria-current');
      });
      all.textContent=full?'Lire chapitre par chapitre':'Tout lire sur une page';
      count.textContent=full?'Intégral':(i+1)+' / '+list.length;
      count.setAttribute('aria-label',full?'Lecture intégrale':'Chapitre '+(i+1)+' sur '+list.length);
      bar.querySelector('i').style.transform='scaleX('+(full?1:(i+1)/list.length)+')';
      prev.hidden=full || !i;
      prev.textContent=i?'← '+list[i-1].name:'';
      next.textContent=full || i===list.length-1?'Retour au sommaire':list[i+1].name+' →';
      if(wide.matches){
        search.value='';
        filter();
        // L’indice du chapitre reste visible même dans une fenêtre peu haute.
        const item=list[i].button;
        if(!focus) index.scrollTop=0;
        if(item.offsetTop<index.scrollTop || item.offsetTop+item.offsetHeight>index.scrollTop+index.clientHeight) {
          index.scrollTop=Math.max(0,item.offsetTop-index.clientHeight/2);
        }
      }
      if(!focus) return;
      if(history.state?.tab===id) history.replaceState({...history.state,reader:{active,full}},'');
      list[i].heading.focus({preventScroll:true});
      if(full && i>0) list[i].heading.scrollIntoView({block:'start',behavior:'instant'});
      else window.scrollTo({top:0,behavior:'instant'});
    }
    prev.addEventListener('click',()=>show(active-1,false));
    next.addEventListener('click',()=>full || active===list.length-1 ? openMenu(true) : show(active+1,false));
    toggle.addEventListener('click',()=>{
      if(index.hidden) openMenu(true);
      else {openMenu(false);toggle.focus({preventScroll:true});}
    });
    all.addEventListener('click',()=>show(active,!full));
    search.addEventListener('input',filter);
    search.addEventListener('keydown',event=>{
      if(event.key!=='Enter' || event.isComposing) return;
      event.preventDefault();
      filter()[0]?.button.click();
    });
    panel.addEventListener('keydown',event=>{
      if(event.key!=='Escape' || index.hidden) return;
      if(wide.matches && !index.contains(event.target)) return;
      event.stopPropagation();
      event.preventDefault();
      if(wide.matches){
        if(search.value) {
          search.value='';
          filter();
          search.focus();
        } else list[active].heading.focus();
      }else {
        openMenu(false);
        toggle.focus({preventScroll:true});
      }
    });
    function scale(delta) {
      level=Math.max(0,Math.min(levels.length-1,level+delta));
      const control=document.activeElement;
      panel.style.setProperty('--np-reader-size',levels[level]+'rem');
      bar.querySelector('output').textContent=Math.round(levels[level]*100)+' %';
      down.disabled=level===0;
      up.disabled=level===levels.length-1;
      if(control===up && up.disabled) down.focus({preventScroll:true});
      if(control===down && down.disabled) up.focus({preventScroll:true});
      if(delta) try{localStorage.setItem(storageKey,String(level));}catch{}
    }
    down.addEventListener('click',()=>scale(-1));
    up.addEventListener('click',()=>scale(1));
    // Depuis le titre, Maj + Tab permet d’éviter de retraverser tout le sommaire.
    const jump=document.createElement('button');
    jump.type='button';
    jump.className='np-reader-jump';
    jump.textContent='Retour au menu principal';
    jump.addEventListener('click',()=>{
      const nav=document.getElementById('main-tabs');
      const target=nav.querySelector('[data-app-tab="fiche"]');
      (target?.getClientRects().length ? target : nav.querySelector('[data-app-tab="accueil"]')).focus({preventScroll:true});
    });
    panel.prepend(bar,index,jump);
    panel.append(footer);
    panel.classList.add('np-book');
    const reader={bar,layout,restore(){
      layout();
      const saved=history.state?.tab===id && history.state.reader;
      const i=Number.isInteger(saved?.active) && list[saved.active]?saved.active:0;
      show(i,saved?.full===true,false);
      scale(0);
    }};
    controllers.set(panel,reader);
    return reader;
  }
  function mount(id) {
    const [target,name]=specs[id];
    const panel=document.getElementById(target);
    if(!panel) return;
    const existing=controllers.get(panel);
    const reader=existing && panel.contains(existing.bar)?existing:build(id,panel,name);
    mounted=reader;
    mounted?.restore();
  }
  return {mount};
})();
