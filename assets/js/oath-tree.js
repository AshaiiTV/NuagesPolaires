/* Arbre des Serments. Toute exploration est locale. Seuls les deux formulaires
   staff peuvent reprendre un nom, et ils gardent leur validation habituelle. */
(function () {
  'use strict';
  const {icon:arms,compass,rim,stat:statIcon,constellation} = window.NPOathEmblems;
  const identities = new Map([
    ['Duelliste',    ['#72ecff', 'Impose la distance du duel ou force ton adversaire à se défendre deux fois.']],
    ['Sauvageon',    ['#ff9558', 'Frappe tout ce qui t’entoure ou risque de perdre ta hache pour atteindre une cible lointaine.']],
    ['Croisé',       ['#ffdb7c', 'Encaisse les coups au premier rang et attire les ennemis loin de tes alliés.']],
    ['Rôdeur',       ['#8eed96', 'Accable une cible de coups de dague ou surprends-la à distance.']],
    ['Traqueur',     ['#85bcff', 'Épuise ton adversaire ou tiens-le à la pointe de ta lance.']],
    ['Flécheur',     ['#f9b36b', 'Couvre une zone de flèches ou prends le temps de préparer un tir décisif.']],
    ['Elementaliste',['#ff796f', 'Alterne les éléments au corps à corps pour déclencher leurs effets combinés.']],
    ['Evocateur',    ['#63f3c8', 'Invoque une créature pour intercepter une attaque ou tirer à distance.']],
    ['Conjurateur',  ['#eda0ff', 'Soigne en frappant avec ta chaîne ou consacre tes actions à secourir un allié.']],
    ['Arcaniste',    ['#b2a1ff', 'Déchaîne les étoiles sur une zone entière ou concentre leur énergie sur une cible.']]
  ]);
  const symbols = {
    close:'M5 5L19 19M19 5L5 19', previous:'M15 5L8 12L15 19', next:'M9 5L16 12L9 19',
    help:'M12 7Q8 4 2 5V18Q8 17 12 20Q16 17 22 18V5Q16 4 12 7V20M16 6V12L18 10L20 12V5M5 9L9 10M5 13L9 14',
    copy:'M4 16V4Q4 2 6 2H15M8 19V8Q8 6 10 6H21V16M11 10H17M11 13H14M8 17H5Q5 21 9 21H13M21 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0M17 21L16 23M19 21L20 23',
    link:'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19',
    check:'M4 13L9 18L20 6',
    compare:'M12 2L14 5L12 8L10 5Z M12 8V20M7 21H17M10 5L3 7M14 5L21 7M5 7L1 15H9L5 7M19 7L15 15H23L19 7M1 15Q5 20 9 15M15 15Q19 20 23 15',
    tree:'M12 4L15 7L12 10L9 7ZM5 15L8 18L5 21L2 18ZM19 15L22 18L19 21L16 18ZM12 10V12L5 13V15M12 12L19 13V15'
  };
  const icon = key => `<svg class="ot-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${symbols[key]}"/></svg>`;
  const safe = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const label = n=>n==='Evocateur'?'Évocateur':n==='Elementaliste'?'Élémentaliste':n;
  const skillName = br=>String(br.nom||'Technique').replace(/^Branche\s+\w+\s*[—–-]\s*/i,'');
  const rose = compass(true);
  const pageSize = 10;
  const metrics=[['pvN','PV','Points de vie'],['epN','EP','Énergie physique'],['emN','EM','Énergie magique'],['dmg','Dégâts','Dégâts de l’arme au niveau affiché']];

  function catalogue(library=false){
    const all=getAllSD();
    return Object.keys(all).filter(n=>all[n] && isSermVisibleInLibrary(n,all[n]) &&
      (library || (NPSerments.rankKey(n,all[n])==='basic' && !all[n].evolvesFrom))).map(name=>{
      const s=all[name];
      const branches=getBranches(name,s).filter(Boolean);
      const native=NPSerments.native[name];
      const standard=identities.has(name) && !!native && branches.length===2 && [native.bA,native.bB].every((b,i)=>b.nom===branches[i].nom);
      const desc=standard?identities.get(name)?.[1]:String(s.lore||'').split(/(?<=[.!?])\s/)[0];
      return {name,title:label(name),s,branches,desc,color:identities.get(name)?.[0]||'#75d9e3'};
    });
  }
  function allowed(target){
    if (!target) return false;
    const creating=target.id==='np-c';
    return target.isConnected && target.closest(creating?'#m-addp.open':'#m-changeserm.open') &&
      can(creating?'manage_players':'manage_stats') && !target.disabled;
  }
  function launch(key,trigger,onClose){
    if (document.getElementById('np-oath-tree')) return;
    const target=['np-c','mcs-sel'].includes(key)?document.getElementById(key):null;
    if (key!=='public' && key!=='library' && !allowed(target)) return;
    // Relire la taille à l’ouverture, même après une rotation hors de l’arbre.
    const compact=window.matchMedia('(max-width: 899px)');
    const narrow=window.matchMedia('(max-width: 599px)');
    const list=catalogue(key==='library');
    const dialog=document.createElement('dialog');
    dialog.id='np-oath-tree';
    dialog.dataset.treeMode=key;
    dialog.setAttribute('aria-labelledby','ot-heading');
    const card=name=>list.find(x=>x.name===name);
    let current=card(target?.value)||list[0], arm=0;
    // Un même niveau de prévisualisation est conservé entre les fiches et le comparatif.
    let level=2, previewMax=20;
    let pinned=null, comparing=false, origin=null;
    const $=q=>dialog.querySelector(q);
    const heading=`<header class="ot-bar"><div class="ot-heading"><span>${rose}</span><h2 id="ot-heading">Arbre des Serments</h2></div>
      <button type="button" class="ot-tool ot-back" data-tree-return hidden>${icon('previous')} Arbre</button>
      <div class="ot-browse" hidden><button type="button" class="ot-tool" aria-label="Serment précédent" data-tree-shift="-1">${icon('previous')}</button>
      <button type="button" class="ot-tool" aria-label="Serment suivant" data-tree-shift="1">${icon('next')}</button></div>
      <div class="ot-tools"><button type="button" class="ot-tool ot-help" aria-label="Comment choisir son Serment" aria-expanded="false" aria-controls="ot-rules" data-tree-help>${icon('help')}<span>Comment choisir</span></button>
      <button type="button" class="ot-tool ot-close" aria-label="Fermer l’arbre" data-tree-close>${icon('close')}</button></div></header>`;
    dialog.innerHTML=heading+`<div id="ot-rules" hidden>
      <strong>Du premier choix à la Résonance</strong>
      <p>Choisis une arme pour voir son Serment. Les petits sceaux ouvrent ses techniques, disponibles dès le niveau 2.</p>
      <p>Le grand nombre indique le total au niveau choisi. En dessous, tu vois le gain par niveau. Les réserves sont affichées au maximum, sans équipement ni effet de combat.</p>
      <p>Chaque niveau augmente les dégâts de ton arme et des attaques de ta branche. Le curseur actualise ces valeurs pour les deux Serments comparés. Le bouton + te permet d’aller au-delà du niveau 20.</p>
      <p>Ton personnage commence au niveau 1 sans branche. Le Veilleur suit ensuite tes choix en RP. Le MJ confirme les étapes importantes sur Discord.</p>
      <p>${target?'La sélection préremplit seulement le formulaire.':'Explorer une voie ou copier son nom ne change pas ta fiche.'}</p>
      <button type="button" class="ot-text" data-tree-help>Compris</button></div>`;
    document.body.append(dialog);
    function dispose(){
      compact.removeEventListener('change',layout);
      narrow.removeEventListener('change',layout);
      dialog.remove();
      if(trigger?.isConnected && !document.querySelector('#np-oath-tree[open]')) trigger.focus({preventScroll:true});
    }
    function closed(){
      dispose();
      onClose?.();
    }
    function dismiss(){
      dialog.removeEventListener('close',closed);
      dialog.close();
      dispose();
    }
    dialog.addEventListener('close',closed,{once:true});
    dialog.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.key==='Escape'){
        e.preventDefault();
        if(!$('#ot-rules').hidden) help(false);
        else dialog.close();
      } else if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key) && e.target.matches('.ot-node')){
        e.preventDefault();
        const key=e.key, horizontal=key==='ArrowRight'||key==='ArrowLeft';
        const sign=key==='ArrowRight'||key==='ArrowDown'?1:-1;
        const pos=b=>{const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];};
        const [x,y]=pos(e.target);
        let nearest, distance=Infinity;
        for(const b of dialog.querySelectorAll('.ot-node')){
          const [u,v]=pos(b);
          const along=(horizontal?u-x:v-y)*sign, across=Math.abs(horizontal?v-y:u-x);
          if(along<3) continue;
          const weight=Math.hypot(along,across)+across*1.35;
          if(weight<distance){nearest=b;distance=weight;}
        }
        nearest?.focus();
      }
    });
    function help(show){
      $('#ot-rules').hidden=!show;
      $('.ot-help').setAttribute('aria-expanded',String(show));
      (show?$('#ot-rules button'):$('.ot-help')).focus({preventScroll:true});
    }
    function layout(){
      if(!current) return;
      const reading=dialog.classList.contains('ot-reading');
      dialog.classList.remove('ot-reading');
      $('[data-tree-return]').hidden=true;
      $('.ot-browse').hidden=true;
      drawMap(); renderDetail();
      if(reading && compact.matches) read(true);
    }
    function circlePoint(degrees,rx,ry){
      const a=degrees*Math.PI/180;
      return [500+rx*Math.cos(a),380+ry*Math.sin(a)].map(Math.round);
    }
    function drawMap(){
      const page=Math.floor(list.indexOf(current)/pageSize);
      const group=list.slice(page*pageSize,page*pageSize+pageSize);
      const small=narrow.matches;
      const frame=$('.ot-field');
      let links='', nodes='';
      const rows=Math.ceil(group.length/2),height=small?rows*116:760;
      const line=(from,to,kind)=>{
        const d='M'+from.join(' ')+'L'+to.join(' ');
        return '<path class="'+kind+'" d="'+d+'"/><path class="ot-flare" pathLength="100" d="'+d+'"/>';
      };
      const diamond=([x,y],size)=>`<path class="ot-jewel" d="M${x} ${y-size}l${size} ${size} -${size} ${size} -${size} -${size}Z"/>`;
      const at=([x,y])=>`--x:${x/(small?3.6:10)}%;--y:${y*100/height}%;`;
      const ornament=small?`<path class="ot-stem" d="M180 11V${height-11}"/>${diamond([180,10],5)}${diamond([180,height-10],5)}`:
        `<g class="ot-rings"><ellipse rx="330" ry="206"/><ellipse rx="335" ry="211" stroke-dasharray="1 9"/>
        <ellipse rx="440" ry="320"/><ellipse rx="453" ry="331" stroke-dasharray="2 12"/>
        <circle r="124"/><circle r="120" stroke-dasharray="1 6"/><circle r="86"/>
        ${Array.from({length:60},(_,i)=>`<path transform="rotate(${6*i})" d="M0 -88V-${i%5===0?102:92}"/>`).join('')}</g>`;
      group.forEach((v,i)=>{
        const id=list.indexOf(v), left=i%2===0;
        const theta=-90+360*i/group.length, cy=55+Math.floor(i/2)*116;
        const base=small?[left?114:246,cy-5]:circlePoint(theta,330,206);
        const hub=small?[180,cy-5]:[500,380];
        const tone=`--tone:${v.color};`;
        const action=(point,j)=>{
          const main=j===undefined, caption=main?v.title:skillName(v.branches[j]);
          const attr=main?`data-tree-oath="${safe(v.name)}"`:`data-tree-skill="${safe(v.name)}" data-arm="${j}"`;
          const align=point[0]>810?'right':point[0]<190?'left':'center';
          return `<button type="button" class="ot-node ${main?'ot-root':'ot-bud'}" style="${tone}${at(point)}" data-tree-id="${id}" ${attr}
            aria-label="${safe(main?v.title:v.title+' · '+caption)}" aria-pressed="false">
            <span class="ot-gem">${main?rim:''}${arms(v.name,j)}</span>${main?`<span class="ot-name">${safe(v.title)}</span>`:
              `<span class="ot-tip ot-${align} ${point[1]>height/2?'ot-above':''}" aria-hidden="true">${safe(caption)}</span>`}</button>`;
        };
        nodes+=action(base);
        links+=`<g data-link="${id}" style="${tone}">${line(hub,base,'ot-route')}
          ${diamond(small?[180,cy-5]:circlePoint(theta,214,137),small?4:6)}`;
        v.branches.slice(0,2).forEach((br,j)=>{
          const spread=v.branches.length>1?(j===0?-1:1):0;
          const edge=small?[left?35:325,cy-3+spread*26]:circlePoint(theta+spread*8,440,320);
          links+=`<g data-fork="${j}">${line(base,edge,'ot-branch')}</g>`;
          nodes+=action(edge,j);
        });
        links+='</g>';
      });
      frame.innerHTML=`<svg class="ot-lines" viewBox="0 0 ${small?360:1000} ${height}" preserveAspectRatio="none" aria-hidden="true">${ornament}${links}</svg>
        ${!small?`<div class="ot-core" aria-hidden="true">${compass()}</div>`:''}${nodes}`;
      $('.ot-pages').innerHTML=list.length>pageSize?`<button type="button" data-tree-page="-1" aria-label="Groupe précédent">${icon('previous')}</button>
        ${page+1} / ${Math.ceil(list.length/pageSize)} <button type="button" data-tree-page="1" aria-label="Groupe suivant">${icon('next')}</button>`:'';
      decorate();
    }
    function decorate(){
      const id=list.indexOf(current), other=list.indexOf(pinned);
      dialog.style.setProperty('--tone',current.color);
      dialog.querySelectorAll('[data-tree-id]').forEach(b=>{
        const match=Number(b.dataset.treeId)===id;
        b.classList.toggle('ot-pinned',Number(b.dataset.treeId)===other);
        b.setAttribute('aria-pressed',String(match && (b.dataset.arm===undefined||Number(b.dataset.arm)===arm)));
      });
      dialog.querySelectorAll('[data-link]').forEach(g=>{
        const match=Number(g.dataset.link)===id;
        g.classList.toggle('ot-light',match);
        g.querySelectorAll('[data-fork]').forEach(f=>f.classList.toggle('ot-light',match&&Number(f.dataset.fork)===arm));
      });
      $('.ot-note').textContent=pinned ? (comparing?'Choisis une autre arme pour modifier la comparaison.':'Choisis une autre arme à comparer avec '+pinned.title+'.') :
        'Choisis une arme ou explore ses techniques.';
    }
    function stats(v){
      const values=NPProgression.resourcesAtLevel(v.name,v.s,level);
      values.dmg={value:NPSerments.weaponDamage(v.s,level),gain:1};
      return values;
    }
    function stat(v,key,values){
      const {value,gain}=values[key], index=list.indexOf(v);
      const damage=key==='dmg'?' data-tree-damage="'+index+'"':'';
      return '<span class="ot-total" data-tree-stat="'+key+'" data-tree-index="'+index+'"'+damage+'>'+value+'</span>'+
        '<small class="ot-gain" data-tree-gain="'+key+'">'+(gain>0?'+':'')+gain+' / niv.</small>';
    }
    function levelControl(){
      return `<div class="ot-levels" role="group" aria-label="Niveau de l’aperçu">
        <label for="ot-level">Niveau <span data-tree-value aria-hidden="true">${level}</span></label>
        <button type="button" data-tree-delta="-1" aria-label="Niveau précédent" ${level===1?'disabled':''}>−</button>
        <input id="ot-level" data-tree-level type="range" min="1" max="${previewMax}" step="1" value="${level}" style="--progress:${progress()}%">
        <button type="button" data-tree-delta="1" aria-label="Niveau suivant">+</button>
        </div>`;
    }
    function progress(){return 100*(level-1)/(previewMax-1);}
    function effect(br){
      const abilities=NPSerments.abilitiesAtLevel(br,level);
      const fallback=br.desc||br.flavor||br.descPhys||'Description à venir.';
      if(!abilities.length){
        const range=NPSerments.levelRange(br);
        if(range && level<range[0]) return `<p>Technique disponible au niveau ${safe(range[0])}.</p>`;
        return `<p>${safe(fallback)}</p>`;
      }
      return abilities.map(a=>`${a.nom && (abilities.length>1 || !skillName(br).toLowerCase().includes(String(a.nom).toLowerCase()))?`<strong>${safe(a.nom)}</strong>`:''}
        ${a.cout?`<div class="ot-cost">${safe(a.cout)}</div>`:''}
        <p>${safe(a.desc||fallback)}</p>`).join('');
    }
    function branchEffect(v,j){
      return `<div class="ot-effect" data-tree-effect="${list.indexOf(v)}" data-arm="${j}" aria-live="polite">${effect(v.branches[j])}</div>`;
    }
    function setLevel(next){
      if(!Number.isSafeInteger(next) || next<1 || next===level) return;
      // Garder le contrôle natif en place pendant le glisser et la navigation au clavier.
      level=next;
      if(level>previewMax) previewMax=10*Math.ceil(level/10);
      const slider=$('[data-tree-level]');
      slider.max=previewMax;
      slider.value=level;
      slider.style.setProperty('--progress',progress()+'%');
      $('[data-tree-value]').textContent=level;
      $('[data-tree-delta="-1"]').disabled=level===1;
      const totals=new Map();
      dialog.querySelectorAll('[data-tree-stat]').forEach(el=>{
        const {treeIndex,treeStat}=el.dataset;
        if(!totals.has(treeIndex)) totals.set(treeIndex,stats(list[treeIndex]));
        el.textContent=totals.get(treeIndex)[treeStat].value;
      });
      dialog.querySelectorAll('[data-tree-effect]').forEach(el=>{
        el.innerHTML=effect(list[el.dataset.treeEffect].branches[el.dataset.arm]);
      });
    }
    function basics(v){
      const values=stats(v);
      const category=getSermCatLabel(normalizeSermCat(v.s.cat||SERM_CATS[v.name]));
      const cat=NPSerments.rankKey(v.name,v.s)==='basic'?category:category+' · '+NPSerments.rankLabel(v.name,v.s);
      return `<div class="ot-hero">${constellation}<div class="ot-identity"><span>${safe(cat)}</span><h3>${safe(v.title)}</h3></div></div>
        <div class="ot-main-copy">
        <p class="ot-weapon">${safe(v.s.arme)}</p>
        ${v.desc?`<p class="ot-pitch">${safe(v.desc)}</p>`:''}
        ${levelControl()}
        <dl class="ot-attributes" aria-label="Maximum au niveau choisi et gain par niveau">${metrics.map(([key,title,description])=>`<div title="${description}"><dt>${statIcon(key)}${title}</dt><dd>${stat(v,key,values)}</dd></div>`).join('')}</dl>
        </div>`;
    }
    function story(v,br){
      const paragraphs=[...new Set([v.s.lore,br?.descPhys,br?.flavor||br?.desc].filter(Boolean))];
      if(!paragraphs.length) return '';
      return '<details class="ot-story"><summary>Histoire et style de combat</summary>'+
        paragraphs.map(text=>'<p>'+safe(text)+'</p>').join('')+'</details>';
    }
    function techniques(v){
      const b=v.branches[arm];
      if(!b) return '<p class="ot-empty">Aucune technique renseignée pour ce Serment.</p>'+story(v);
      return `<section class="ot-abilities">
        <div class="ot-tech-head"><h4>Techniques</h4>${target?'':'<button type="button" class="ot-text" data-copy-branch>'+icon('link')+' Copier le lien</button>'}</div>
        <div class="ot-arms">${v.branches.map((br,j)=>`<button type="button" data-tree-arm="${j}" aria-pressed="${arm===j}">
        <span class="ot-mini">${arms(v.name,j)}</span><span>${safe(skillName(br))}</span></button>`).join('')}</div>
        ${branchEffect(v,arm)}${story(v,b)}</section>`;
    }
    function comparison(){
      const pair=[pinned,current], values=pair.map(stats);
      const pairCards=pair.map(v=>`<div class="ot-versus" style="--tone:${v.color}">${constellation}<h4>${safe(v.title)}</h4><p>${safe(v.s.arme)}</p></div>`).join('');
      return `<div class="ot-comparison"><div class="ot-pair">${pairCards}</div>
        ${levelControl()}
        <table><caption>Progression et dégâts</caption><thead><tr><th>Attribut</th>${pair.map(v=>`<th scope="col">${safe(v.title)}</th>`).join('')}</tr></thead>
        <tbody>${metrics.map(([key,title,description])=>`<tr><th scope="row" title="${description}">${title}</th>${pair.map((v,i)=>`<td style="--tone:${v.color}">${stat(v,key,values[i])}</td>`).join('')}</tr>`).join('')}</tbody></table>
        ${pair.map(v=>`<div class="ot-contrast" style="--tone:${v.color}"><h4>${safe(v.title)}</h4>
          <p>${safe(v.desc)}</p>
          ${v.branches.map((br,j)=>`<details><summary>${safe(skillName(br))}</summary>${branchEffect(v,j)}</details>`).join('')}
          <button type="button" class="ot-text" data-keep="${list.indexOf(v)}">Explorer · ${safe(v.title)} ${icon('next')}</button></div>`).join('')}</div>`;
    }
    function renderDetail(){
      const v=current, detail=$('[data-tree-detail]');
      const focus=document.activeElement, remember=detail.contains(focus) && focus.dataset;
      const viewport=$('.ot-scroll');
      const scroll=viewport?.scrollTop||0;
      const primary=target ? `<button type="button" class="ot-cta" data-tree-pick>${icon('check')} Sélectionner · ${safe(v.title)}</button>` :
        `<button type="button" class="ot-cta" data-tree-copy>${icon('copy')} Copier mon choix</button>`;
      detail.innerHTML=`<div class="ot-scroll">${comparing?comparison():basics(v)+techniques(v)}</div>
       <div class="ot-actions">
        <div class="ot-message" role="status"></div>
        ${list.length>1?`<button type="button" class="ot-compare" data-tree-compare aria-pressed="${!!pinned}">${icon('compare')} ${pinned?'Quitter la comparaison':'Comparer'}</button>`:''}
        ${comparing?'':primary}</div>`;
      if(remember && 'treeArm' in remember){
        $('.ot-scroll').scrollTop=scroll;
        $('[data-tree-arm="'+arm+'"]')?.focus({preventScroll:true});
      }
    }
    function read(show){
      const on=compact.matches && show;
      dialog.classList.toggle('ot-reading',on);
      $('[data-tree-return]').hidden=!on;
      $('.ot-browse').hidden=!on || list.length<2 || !!pinned;
      if(on) $('.ot-scroll').scrollTop=0;
      if(compact.matches){
        const back=origin?.isConnected?origin:$('.ot-root[aria-pressed="true"]');
        (on?$('[data-tree-return]'):back)?.focus({preventScroll:true});
        if(!on) back?.scrollIntoView({block:'nearest'});
      }
    }
    function choose(v,j,branch=true){
      const prev=Math.floor(list.indexOf(current)/pageSize);
      current=v;arm=j;
      comparing=!!pinned && pinned!==v;
      if(prev!==Math.floor(list.indexOf(v)/pageSize)) drawMap(); else decorate();
      renderDetail();read(true);
      if(!target) NPOathLinks.select(v.name,branch?v.branches[j]?.nom:null);
    }
    function say(text){$('.ot-message').textContent=text;}
    function reveal(name,branch){
      if(!current) return;
      if(!name && !branch){
        if(compact.matches) read(false);
        return;
      }
      const v=card(name);
      const j=branch ? v?.branches.findIndex(br=>br.nom===branch) : 0;
      if(!v || j<0){
        NPOathLinks.select();
        read(false);
        $('.ot-note').textContent='Ce lien est indisponible. Choisis un Serment dans l’arbre.';
        return;
      }
      pinned=null;
      choose(v,j,!!branch);
      origin=branch?$('.ot-bud[aria-pressed="true"]'):$('.ot-root[aria-pressed="true"]');
      if(!compact.matches) origin?.focus({preventScroll:true});
    }
    async function copy(link=false){
      const branch=current.branches[arm]?.nom;
      if(link) NPOathLinks.select(current.name,branch);
      const text=link?new URL(location.pathname+NPOathLinks.address(current.name,branch),location.href).href:'Mon souhait de Serment · '+current.title+(current.s.arme?' — '+current.s.arme:'');
      const button=$(link?'[data-copy-branch]':'[data-tree-copy]');
      try{
        await navigator.clipboard.writeText(text);
        if(button.isConnected) say(link?'Lien de la technique copié.':'Choix copié. Tu peux le partager sur Discord.');
      }catch{
        if(!button.isConnected) return;
        say(link?'Copie le lien de la technique.':'Copie ce texte pour le partager avec le MJ.');
        const field=document.createElement('textarea');
        field.value=text;field.readOnly=true;
        field.setAttribute('aria-label',link?'Lien à copier':'Choix à copier');
        $('.ot-message').append(field);field.focus();field.select();
      }
    }
    dialog.addEventListener('input',e=>{
      if(e.target.matches('[data-tree-level]')) setLevel(e.target.valueAsNumber);
    });
    dialog.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!$('#ot-rules').hidden){help(false); if(!b?.hasAttribute('data-tree-close'))return;}
      if(!b) return;
      const d=b.dataset;
      if('treeClose' in d){dialog.close();return;}
      if('treeHelp' in d){help(true);return;}
      if('treeReturn' in d){read(false);if(!target) NPOathLinks.select();return;}
      if('treeShift' in d){
        const index=(list.indexOf(current)+Number(d.treeShift)+list.length)%list.length;
        choose(list[index],0,false);
        origin=$('.ot-root[aria-pressed="true"]');
        b.focus({preventScroll:true});
        return;
      }
      if('treeId' in d){origin=b;choose(list[Number(d.treeId)],Number(d.arm||0),'arm' in d);return;}
      if('treePage' in d){
        const pages=Math.ceil(list.length/pageSize);
        const page=(Math.floor(list.indexOf(current)/pageSize)+Number(d.treePage)+pages)%pages;
        current=list[page*pageSize];arm=0;comparing=!!pinned && current!==pinned;
        layout();$('.ot-root').focus();
        if(!target) NPOathLinks.select(current.name);
        return;
      }
      if('treeDelta' in d){setLevel(level+Number(d.treeDelta));return;}
      if('treeArm' in d){
        arm=Number(d.treeArm);
        renderDetail();decorate();
        if(!target) NPOathLinks.select(current.name,current.branches[arm]?.nom);
        return;
      }
      if('treeCompare' in d){
        pinned=pinned?null:current;comparing=false;
        $('.ot-browse').hidden=!!pinned || !compact.matches;
        renderDetail();decorate();
        if(pinned){
          read(false);
          if(!compact.matches) $('.ot-root[aria-pressed="true"]').focus();
        }else $('[data-tree-compare]').focus({preventScroll:true});
        return;
      }
      if('keep' in d){
        pinned=null;choose(list[Number(d.keep)],0,false);
        origin=$('.ot-root[aria-pressed="true"]');
        if(!compact.matches) $('.ot-root[aria-pressed="true"]').focus();
        return;
      }
      if('copyBranch' in d){copy(true);return;}
      if('treeCopy' in d){copy();return;}
      if('treePick' in d){
        const valid=allowed(target) && catalogue().some(n=>n.name===current.name) &&
          Array.from(target.options).some(o=>!o.disabled && o.value===current.name);
        if(!valid){say('Ce choix a changé. Rouvre la liste des Serments.');return;}
        target.value=current.name;
        target.dispatchEvent(new Event('change',{bubbles:true}));
        dialog.close();
      }
    });
    if(!current){
      dialog.insertAdjacentHTML('beforeend','<p class="ot-empty">Aucun Serment disponible pour le moment.</p>');
    } else {
      dialog.insertAdjacentHTML('beforeend',`<div class="ot-body">
        <section class="ot-map" aria-label="Serments disponibles"><div class="ot-sky" aria-hidden="true"></div>
          <div class="ot-board"><div class="ot-field"></div></div>
          <div class="ot-legend"><span class="ot-note" role="status"></span><span class="ot-pages"></span></div>
        </section><section class="ot-detail" aria-label="Détail du Serment" data-tree-detail></section>
        </div>`);
      layout();
      compact.addEventListener('change',layout);
      narrow.addEventListener('change',layout);
    }
    dialog.showModal();
    if(current) $('.ot-root[aria-pressed="true"]').focus({preventScroll:true});
    return {mode:key,dismiss,reveal};
  }
  window.NPOathTree={launch};
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('button[data-open-oath-tree]');
    if(trigger && trigger.dataset.openOathTree!=='public') launch(trigger.dataset.openOathTree,trigger);
  });
})();
