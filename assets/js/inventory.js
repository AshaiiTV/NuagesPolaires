/* Consultation seulement. L’état d’affichage appartient à la fiche ouverte. */
window.NPInventory = (() => {
  'use strict';
  const slots = [
    {key:'helmet', label:'Casque', x:60, y:11},
    {key:'chest', label:'Plastron', x:60, y:31},
    {key:'weapon', label:'Arme', x:78, y:53},
    {key:'legs', label:'Jambières', x:63, y:79}
  ];
  const byId = id => document.getElementById(id);
  const pictures = kind => window.NPInventoryArt.svg(kind);
  const chevron = '<svg class="np-inv-more" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg>';
  const reading = 'type="button" data-inv-read aria-haspopup="dialog" aria-controls="np-inv-detail"';
  const text = value => typeof value === 'string' ? value.trim() : '';
  const norm = value => text(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const states = new WeakMap();
  const current = () => states.get(byId('np-sheet-inventory'));

  const objects = [
    [/\bclef?s?\b/,'key'],
    [/\b(?:lanternes?|lampes?|torches?)\b/,'lantern'],
    [/\b(?:bandages?|bandelettes?|pansements?|compresses?|trousse de soins)\b/,'bandage'],
    [/\b(?:pieces?|monnaie|ecus|deniers?|sous|bourse)\b/,'coins'],
    [/\b(?:journal|carnet|livres?|registre|codex|tome|manuscrit)\b/,'journal'],
    [/\b(?:parchemins?|cartes?|lettres?|recettes?|plans?|rouleaux?|billet|notes?)\b/,'scroll'],
    [/\b(?:herbes?|menthe|feuilles?|baies?|racines?|fleurs?|plantes?|petales?)\b/,'herb'],
    [/\b(?:pains?|viande|poissons?|rations?|repas|nourriture|aliments?|fruits?|vivres|fromage)\b/,'food'],
    [/\b(?:cristal|cristaux|fragments?|pierres?|quartz|minerai|eclats?)\b/,'crystal'],
    [/\b(?:sacs?|besace|sacoche|paquet)\b/,'bag'],
    [/\bconsommables?\b/,'potion']
  ];

  function pictureKind(s) {
    if (/\b(?:gemmes?|rubis|emeraudes?|amethystes?|diamants?)\b/.test(s)) {
      if (/blanc|diamant/.test(s)) return 'gem-white';
      if (/ecarlate|rouge|rubis|cramoisi/.test(s)) return 'gem-crimson';
      if (/incarnate|violet|amethyste/.test(s)) return 'gem-violet';
      return 'gem';
    }
    if (/\b(?:potions?|baumes?|elixirs?|fioles?|remedes?|philtres?|flacons?)\b/.test(s)) {
      return /\b(?:mana|magie|magique|bleue?|azur|ether)\b/.test(s) ? 'mana' : 'potion';
    }
    return objects.find(([pattern]) => pattern.test(s))?.[1];
  }

  function bagArt(item,name,category) {
    const label=norm(name);
    const type=norm(category);
    if (/^gemmes?$/.test(type)) return {kind:pictureKind(type+' '+label)};
    // Distinguer « Arc de cristal » de « Fragment d’arc » et garder la teinte du nom entier.
    const head=label.split(/\s+(?:(?:de|des|du|au|aux|en|a)\s+|d['’])/u,1)[0];
    const slot=NPCharacterSkins.gearSlot(head);
    const kind=pictureKind(label);
    if (!slot && kind) return {kind};
    const gear=slot || NPCharacterSkins.gearSlot([text(item.slot),text(item.kind),text(item.type),category].join(' '));
    return gear ? {kind:gear,gear:NPCharacterSkins.illustration(item,name,gear)} : {kind:pictureKind(type)||'bag'};
  }

  function artwork(item,detail=false) {
    return item.gear ? NPMannequin.icon(item.kind,item.gear,detail) : pictures(item.kind);
  }

  function description(item) {
    return text(item?.desc) || text(item?.description);
  }

  function entryForSlot(slot,player,weapon,worn) {
    const eq=player.equipment || {};
    const isWeapon=slot.key==='weapon';
    const entry=isWeapon && !Object.hasOwn(eq,'weapon') ? (player.arme || weapon) : eq[slot.key];
    const label=text(entry) || text(entry?.name) || text(entry?.nom) || text(entry?.id);
    const name=worn?.name || NPCombatEffects.activeName(label);
    let status='';
    if(!worn && name) {
      status=entry?.broken || (entry?.durability!=null && +entry.durability<=0) ? 'Hors d’usage' : 'Inactif';
    }
    const matches = name ? player.inventory?.filter(i => i?.name === name && i.qty > 0) : [];
    const source = matches?.length === 1 ? matches[0] : null;
    return {
      ...slot, name, status, kind:slot.key, category:slot.label,
      gear:worn || (name ? NPCharacterSkins.illustration(entry,name,slot.key) : null),
      unarmed:isWeapon && !name && (Object.hasOwn(eq,'weapon') || !!label),
      desc:description(entry) || description(source), effect:text(entry?.effect) || text(source?.effect)
    };
  }

  // Une base manquante ne doit jamais réintroduire une tenue pré-équipée.
  function showSkin(root,outfit) {
    const skin=outfit.skin;
    NPMannequin.draw(root.querySelector('.np-inv-outfit'),outfit);
    const old=root.querySelector('.np-inv-figure');
    if(old.dataset.skin===skin.key) return;
    const figure=old.cloneNode(false);
    figure.dataset.skin=skin.key;
    figure.addEventListener('error',()=>{
      if (figure.isConnected && skin.key!=='base-n') figure.src='./assets/images/silhouettes/base-n.webp';
    },{once:true});
    figure.src='./assets/images/silhouettes/'+skin.key+'.webp';
    old.replaceWith(figure);
  }

  function equipment(model) {
    const nodes = [], paths = [], labels = [];
    // Les zones se rejoignent à mi-distance entre les repères, sans se chevaucher.
    let top = 0;
    for (const [index,slot] of model.entries()) {
      const {key,x,y,label,name} = slot;
      const end = 12.5+25*index;
      const caption = slot.status ? slot.status+' · '+name :
        name || (slot.unarmed ? 'Sans arme' : key==='weapon' ? 'Non renseignée' : 'Aucun équipement');
      const empty = name && !slot.status ? '' : ' is-empty';
      const aria = ' aria-label="Voir les détails · '+label+' · '+escAttr(caption)+'"';
      paths.push('<path data-line="'+key+'" class="'+empty+'" d="M'+x+' '+y+' H'+(x+6)+' L91 '+end+' H170"/>');
      const bottom = index+1<model.length ? (y+model[index+1].y)/2 : 100;
      const offset = (y-top)*100/(bottom-top);
      nodes.push('<button '+reading+' data-inv-point="'+key+'" tabindex="-1"'+aria+
        ' class="np-inv-pin'+empty+'" style="top:'+top+'%;height:'+(bottom-top)+'%">'+
        '<span style="left:'+x+'%;top:'+offset+'%"></span></button>');
      top=bottom;
      labels.push('<button '+reading+' data-inv-slot="'+key+'"'+aria+' class="np-inv-slot'+empty+'">'+
        '<span class="np-inv-icon">'+artwork(slot)+'</span><span class="np-inv-label">'+label+'</span>'+
        '<span class="np-inv-value">'+esc(caption)+'</span>'+chevron+'</button>');
    }
    byId('np-inv-points').innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+paths.join('')+'</svg>'+nodes.join('');
    byId('p-equip').innerHTML = labels.join('');
  }

  function renderGems(items) {
    const groups = new Map();
    for (const item of items.filter(i => norm(i.category)==='gemme')) {
      const name = item.name.replace(/^gemme\s+/i,'');
      groups.set(name,{name,kind:item.kind,qty:(groups.get(name)?.qty||0)+item.qty});
    }
    byId('p-gems').innerHTML = groups.size ? Array.from(groups.values(),g =>
      '<span class="np-inv-gem">'+pictures(g.kind)+esc(g.name)+' <strong>×'+g.qty+'</strong></span>').join('') :
      '<span class="np-inv-muted">Aucune gemme</span>';
  }

  function bag(state) {
    const {items,categories} = state;
    const filters = byId('np-inv-filters');
    filters.innerHTML = categories.length>1 ? ['Tout',...categories].map((c,i) =>
      '<button type="button" data-inv-read data-inv-filter="'+i+'" aria-controls="p-inv-c">'+esc(c)+'</button>').join('') : '';
    byId('p-inv-c').innerHTML = items.length ? items.map((item,i) =>
      '<button '+reading+' class="iitm" data-inv-item="'+i+'">'+
      '<span class="np-inv-icon">'+artwork(item)+'</span>'+
      '<span class="iiname">'+esc(item.name)+'</span><span class="iitype">'+esc(item.category)+'</span>'+
      '<span class="iiqty">×'+item.qty+'</span>'+chevron+'</button>').join('') :
      '<div class="np-inv-empty">'+pictures('bag')+'<p>Le sac est vide.</p></div>';
    state.rows = Array.from(byId('p-inv-c').querySelectorAll('[data-inv-item]'));
    filter(state,state.category);
    renderGems(items);
  }

  function filter(state,category) {
    state.category = state.categories.includes(category) ? category : null;
    let count = 0;
    for (const [i,row] of state.rows.entries()) {
      const item = state.items[i];
      row.hidden = !!state.category && item.category !== state.category;
      if (!row.hidden) count += item.qty;
    }
    const selected = state.categories.indexOf(state.category)+1;
    byId('np-inv-filters').querySelectorAll('button').forEach((btn,i) =>
      btn.setAttribute('aria-pressed',String(i===selected)));
    byId('np-inv-total').textContent = count+(count>1 ? ' objets' : ' objet');
  }

  // Dans les anciennes parties, seule la désignation exacte précède la note du MJ.
  function lastMovement(item,history) {
    return history.findLast(entry => {
      if (entry?.type !== 'item') return false;
      if (entry.itemId != null) return item.id!=null && String(entry.itemId)===String(item.id);
      if (item.ambiguous) return false;
      const title = text(entry.text).split(' — ')[0].replace(/^(?:Ajout|Retrait|Consommé)\s*:\s*(?:\d+×\s*)?/i,'').replace(/ reçue?$/i,'');
      return title===item.name || title===esc(item.name);
    });
  }

  function showDetail(state,keepScroll=false) {
    const {list,index} = state.view;
    const item = list[index];
    const movement = !item.key && lastMovement(item,state.history);
    const detail = byId('np-inv-detail-body');
    const scroll = keepScroll ? detail.scrollTop : 0;
    const label = item.key ? item.category : item.category+' · ×'+item.qty;
    const missing = item.unarmed ? 'Sans arme' : item.key==='weapon' ? 'Arme non renseignée' : 'Aucun équipement';
    const art=artwork(item,true);
    detail.innerHTML = '<div class="np-inv-portrait'+(item.key && !item.name ? ' is-empty' : '')+'">'+art+'</div>'+
      '<p class="np-inv-type">'+esc(label)+'</p><h2 id="np-inv-name">'+esc(item.name || missing)+'</h2>'+
      (item.status ? '<p class="np-inv-effect">'+esc(item.status)+' · objet sans effet sur la tenue.</p>' : '')+
      (item.armorPct ? '<p class="np-inv-effect"><strong>Protection</strong> −'+item.armorPct+' % de dégâts reçus en combat.</p>' : '')+
      (item.desc ? '<p class="np-inv-desc">'+esc(item.desc)+'</p>' : '')+
      (item.effect ? '<p class="np-inv-effect"><strong>Effet</strong> '+esc(item.effect)+'</p>' : '')+
      (movement && text(movement.text) ? '<section class="np-inv-origin"><h3>Dernier mouvement</h3><p>'+
        sheetHistoryText(movement.text)+'</p>'+(movement.ts ? '<small>'+esc(fdt(movement.ts))+'</small>' : '')+'</section>' : '');
    detail.scrollTop=scroll;
    byId('np-inv-position').textContent = (index+1)+' / '+list.length;
    state.dialog.querySelector('.np-inv-browse').hidden=list.length<=1;
    if (!state.dialog.open) state.dialog.showModal();
  }

  function browse(state,step) {
    const view=state.view;
    if (!view || view.list.length<2) return;
    view.index=(view.index+step+view.list.length)%view.list.length;
    showDetail(state);
  }

  function close(state,restore) {
    if (!state?.view) return;
    const previous=state.view.previous;
    state.view=null;
    if (state.dialog.open) state.dialog.close();
    state.dialog.querySelector('#np-inv-detail-body').replaceChildren();
    if (restore && previous.isConnected && !previous.hidden) previous.focus({preventScroll:true});
  }

  function bind(root) {
    const state={dialog:byId('np-inv-detail')};
    states.set(root,state);
    const loadout=root.querySelector('.np-inv-loadout');
    function highlight(target) {
      const sel=target?.closest?.('[data-inv-point],[data-inv-slot]');
      const key=sel?.dataset.invPoint||sel?.dataset.invSlot;
      loadout.querySelectorAll('[data-inv-point],[data-inv-slot],[data-line],[data-worn]').forEach(node=>{
        const d=node.dataset;
        node.classList.toggle('is-lit',!!key && key===(d.invPoint||d.invSlot||d.line||d.worn));
      });
    }
    loadout.addEventListener('pointerover',e=>highlight(e.target));
    loadout.addEventListener('pointerleave',()=>highlight(null));
    loadout.addEventListener('focusin',e=>highlight(e.target));
    loadout.addEventListener('focusout',()=>highlight(null));
    root.addEventListener('click',event=>{
      const btn=event.target.closest('button[data-inv-read]');
      if (event.target===state.dialog) return close(state,true);
      if (!btn) return;
      const d=btn.dataset;
      if ('invClose' in d) return close(state,true);
      if ('invBrowse' in d) return browse(state,Number(d.invBrowse));
      if ('invFilter' in d) return filter(state,state.categories[Number(d.invFilter)-1]);
      const slot=d.invSlot || d.invPoint;
      const list=slot ? state.equipment : state.items.filter(i=>!state.category || state.category===i.category);
      const index=slot ? list.findIndex(i=>i.key===slot) : list.indexOf(state.items[Number(d.invItem)]);
      if (index<0) return;
      state.view={list,index,previous:btn};
      showDetail(state);
    });
    // Le défilement d'un récit et le zoom à deux doigts restent natifs.
    const detail=byId('np-inv-detail-body');
    let touch;
    detail.addEventListener('touchstart',e=>{
      touch=e.touches.length===1 ? e.touches[0] : null;
    },{passive:true});
    detail.addEventListener('touchcancel',()=>{touch=null;},{passive:true});
    detail.addEventListener('touchend',e=>{
      if (!touch) return;
      const end=e.changedTouches[0];
      const dx=end.clientX-touch.clientX, dy=end.clientY-touch.clientY;
      touch=null;
      if (Math.abs(dx)>Math.max(52,2*Math.abs(dy))) browse(state,dx<0 ? 1 : -1);
    },{passive:true});
    state.dialog.addEventListener('cancel',e=>{ e.preventDefault(); close(state,true); });
    state.dialog.addEventListener('keydown',e=>{
      e.stopPropagation();
      if (e.key==='Escape') { e.preventDefault(); close(state,true); }
      if (e.key==='ArrowRight' || e.key==='ArrowLeft') {
        e.preventDefault(); browse(state,e.key==='ArrowRight'?1:-1);
      }
    });
    return state;
  }

  function reset() {
    const state=current();
    if (!state) return;
    close(state,false);
    const figure=byId('np-sheet-inventory').querySelector('.np-inv-figure');
    figure.removeAttribute('src');
    delete figure.dataset.skin;
    const outfit=byId('np-sheet-inventory').querySelector('.np-inv-outfit');
    outfit.replaceChildren();
    delete outfit.dataset.outfit;
    for (const key of ['p-equip','np-inv-points','np-inv-armor','np-inv-filters','np-inv-total','p-inv-c','p-gems']) byId(key)?.replaceChildren();
    Object.assign(state,{pid:null,category:null,items:[],history:[],rows:[],equipment:[],categories:[]});
  }

  function sameEntry(a,b) {
    if (a.key || b.key) return a.key===b.key;
    if (a.id!=null || b.id!=null) return a.id===b.id;
    return a.name===b.name && a.category===b.category && !a.ambiguous && !b.ambiguous;
  }

  // Après une actualisation, conserver la lecture de l'objet même s'il a changé de place.
  function restoreReading(state,entry,focus) {
    const target = entry?.key
      ? byId('p-equip').querySelector('[data-inv-slot="'+entry.key+'"]')
      : entry && state.rows[state.items.findIndex(i=>sameEntry(i,entry))];
    if (state.view) {
      const item=state.view.list[state.view.index];
      const list=item.key ? state.equipment : state.items.filter(i=>!state.category || i.category===state.category);
      const index=list.findIndex(i=>sameEntry(i,item));
      if (index!==-1) {
        const previous=target && !target.hidden ? target : item.key ? byId('p-equip').querySelector('[data-inv-slot="'+item.key+'"]') : findItem(list[index]);
        state.view={list,index,previous};
        showDetail(state,true);
        if (state.dialog.querySelector('.np-inv-browse').hidden) state.dialog.querySelector('[data-inv-close]').focus();
        return;
      }
      close(state,false);
      byId('np-sheet-inventory').focus({preventScroll:true});
    } else if (focus?.isConnected===false) {
      const filter=byId('np-inv-filters').querySelector('[aria-pressed=true]');
      (target && !target.hidden ? target : filter || byId('np-sheet-inventory')).focus({preventScroll:true});
    }
  }

  function render(player,weapon) {
    const root=byId('np-sheet-inventory');
    const state=current() || bind(root);
    if (state.pid!==player.id || state.session!==_dbSessionGeneration) reset();
    const outfit=NPCharacterSkins.outfit(player,weapon);
    showSkin(root,outfit);
    const counts=new Map();
    const items=(player.inventory||[]).filter(i=>i && Number.isFinite(+i.qty) && +i.qty>0).map(i=>{
      const name=text(i.name)||'Objet sans nom', category=text(i.category)||'Divers';
      counts.set(name,1+(counts.get(name)||0));
      return {id:i.id,name,category,qty:+i.qty,...bagArt(i,name,category),desc:description(i),effect:text(i.effect)};
    });
    for (const item of items) item.ambiguous=counts.get(item.name)>1;
    const armor=NPCombatEffects.armor(player.equipment);
    const model=slots.map(slot=>({
      ...entryForSlot(slot,player,weapon,outfit[slot.key]),
      armorPct:armor.parts.find(piece=>piece.slot===slot.key)?.pct || 0
    }));
    const history=player.history||[];
    const changedHistory=JSON.stringify(history)!==JSON.stringify(state.history);
    state.history=history;
    if (state.pid===player.id && JSON.stringify([model,items])===JSON.stringify([state.equipment,state.items])) {
      if (changedHistory && state.view) showDetail(state,true);
      return;
    }
    const focus=state.view?.previous || document.activeElement;
    const key=focus?.dataset?.invSlot || focus?.dataset?.invPoint;
    const entry=key ? state.equipment.find(i=>i.key===key) : state.items[focus?.dataset?.invItem];
    const scroll=byId('p-inv-c').scrollTop;
    Object.assign(state,{pid:player.id,session:_dbSessionGeneration,items,equipment:model,categories:Array.from(new Set(items.map(i=>i.category)))});
    equipment(model);
    byId('np-inv-armor').textContent=armor.pct
      ? 'Armure portée · −'+armor.pct+' % de dégâts reçus'
      : 'Aucune protection d’armure active';
    bag(state);
    byId('p-inv-c').scrollTop=scroll;
    restoreReading(state,entry,focus);
  }

  function findItem(item) {
    const state=current();
    if (!state?.items) return;
    const candidate={...item,name:text(item.name),category:text(item.category)||'Divers'};
    const index=state.items.findIndex(i=>sameEntry(i,candidate));
    const row=state.rows[index];
    if (row?.hidden) filter(state,null);
    return row;
  }

  return Object.freeze({render,reset,findItem,dismiss:()=>close(current(),false)});
})();
