/* Bibliothèque Aurore. Les motifs ne dépendent ni de l’ordre des cartes ni du réseau. */
window.NPLibrary = (function () {
  'use strict';
  const seals = {
    duelliste: ['#c0f6ee', '#225358', 'Deux courbes en équilibre',
      '<g transform="rotate(30 80 80)"><path d="M80 33C30 76 57 115 97 120Q43 89 80 33ZM80 127C130 84 103 45 63 40Q117 71 80 127Z" fill="currentColor" fill-opacity=".12"/><path d="M80 65L86 80 80 95 74 80Z" fill="currentColor"/></g>'],
    sauvageon: ['#ffdc9e', '#754431', 'Une crête fracturée',
      '<path d="M39 99L55 70 66 83 80 52 92 80 104 70 121 99 80 116Z M48 96L66 91 80 70 94 91 112 96 80 108Z M80 86V108 M67 91L73 104M93 91L87 104"/><path d="M80 35L83 43 90 45 83 47 80 55 77 47 70 45 77 43Z" fill="currentColor"/>'],
    croise: ['#f1e4be', '#5e562c', 'Une voûte protectrice',
      '<path d="M37 97A43 43 0 0 1 123 97M45 97A35 35 0 0 1 115 97M52 97A28 28 0 0 1 108 97M44 97H116M58 104H102M69 111H91M80 44V32M45 49L52 56M107 56L115 48M34 65L41 68M119 68L126 65"/><path d="M80 72L84 83 92 85 84 87 80 96 76 87 68 85 76 83Z" fill="currentColor"/>'],
    rodeur: ['#c3efd4', '#2a503f', 'Deux feuilles en lisière',
      '<path d="M52 49C33 70 35 104 70 119Q41 89 58 67Q82 42 110 61Q97 44 79 42M106 68Q97 98 72 92Q77 77 106 68ZM73 91Q63 98 69 113M57 89Q79 70 73 58Q58 64 57 89Z"/><circle cx="107" cy="99" r="3" fill="currentColor"/><circle cx="92" cy="111" r="2" fill="currentColor"/>'],
    traqueur: ['#d7ecff', '#365670', 'Une piste dans la neige',
      '<g transform="rotate(-25 80 80)"><ellipse cx="70" cy="65" rx="4" ry="12"/><ellipse cx="84" cy="57" rx="4" ry="13"/><ellipse cx="98" cy="65" rx="4" ry="12"/><path d="M84 76Q62 89 64 106Q84 98 104 106Q107 89 84 76Z" fill="currentColor" fill-opacity=".26"/><circle cx="46" cy="84" r="2"/><circle cx="49" cy="95" r="2"/><circle cx="56" cy="106" r="2"/><circle cx="68" cy="115" r="2"/></g>'],
    flecheur: ['#ffdbb0', '#683a30', 'Un envol au crépuscule',
      '<path d="M34 62Q66 59 80 88Q94 59 126 62Q118 73 104 74L115 75Q107 85 96 85L106 87Q97 95 92 96L95 99 80 111 65 99 68 96Q63 95 54 87L64 85Q53 85 45 75L56 74Q42 73 34 62ZM80 90V111M55 71L80 96 105 71"/><path d="M80 37L84 53 95 57 84 60 80 76 76 60 65 57 76 53Z" fill="currentColor"/>'],
    elementaliste: ['#ffcdc3', '#7c3d39', 'Une braise dans une goutte',
      '<path d="M80 36C81 57 42 68 52 96C66 134 118 114 108 80Q98 95 100 70Q100 56 80 36Z M80 115Q116 101 81 72Q84 84 69 91Q68 82 66 86Q58 101 80 115Z"/><path d="M80 82C85 93 98 102 80 112Q61 105 80 82Z" fill="currentColor" fill-opacity=".47"/>'],
    evocateur: ['#a5f2e7', '#216162', 'Trois orbites liées',
      '<g transform="translate(80 80)"><ellipse rx="17" ry="43" transform="rotate(0)"/><ellipse rx="17" ry="43" transform="rotate(60)"/><ellipse rx="17" ry="43" transform="rotate(120)"/><circle r="8" fill="currentColor" fill-opacity=".5"/></g>'],
    conjurateur: ['#ebcfff', '#543876', 'Un nœud de triangles',
      '<path d="M80 37L117 101H43ZM80 123L43 59H117Z"/><circle cx="80" cy="80" r="20"/><path d="M80 63L83 76 96 80 83 83 80 97 77 83 64 80 77 76Z" fill="currentColor"/>'],
    arcaniste: ['#d4e5ff', '#323c78', 'Une constellation ouverte',
      '<path d="M40 89L56 61 85 77 103 47 116 96 77 108 56 61M51 111L85 77 116 96" stroke-width="1.1"/><circle cx="40" cy="89" r="3" fill="#0c1a29"/><circle cx="56" cy="61" r="3" fill="#0c1a29"/><circle cx="85" cy="77" r="3" fill="#0c1a29"/><circle cx="103" cy="47" r="3" fill="#0c1a29"/><circle cx="116" cy="96" r="3" fill="#0c1a29"/><circle cx="77" cy="108" r="3" fill="#0c1a29"/><circle cx="51" cy="111" r="3" fill="#0c1a29"/><path d="M85 62L88 74 99 77 88 80 85 92 82 80 71 77 82 74Z" fill="currentColor"/>']
  };
  // Chaque signe garde sa silhouette en monochrome, même sans le relief du fond.
  const outlines = {
    duelliste: 'M105 20C24 7 3 109 54 133C8 93 43 23 105 20ZM55 140C136 153 157 51 106 27C152 67 117 137 55 140Z',
    sauvageon: 'M11 108L43 49 56 60 80 14 99 53 115 42 149 108 93 136M78 140L25 116M30 90L44 65 51 71M109 59L115 54 136 92',
    croise: 'M19 111V79Q19 37 80 13Q141 37 141 79V111M26 96V79Q26 42 80 21Q134 42 134 79V96M21 117H139M40 124H120M61 131H99',
    rodeur: 'M82 141Q28 135 24 72Q7 89 20 110L27 113M35 126Q13 127 11 109Q25 109 35 126M46 133Q47 107 45 105Q33 115 46 133M60 138Q44 152 33 137Q43 133 60 138M77 141Q135 126 134 63M132 84Q117 76 125 57Q136 69 132 84M135 61Q151 53 136 26Q125 48 135 61M127 102Q148 102 146 78Q130 85 127 102M111 122Q113 111 106 103Q99 119 111 122M117 118Q132 114 143 116Q135 132 117 118M126 43Q104 17 74 28Q101 39 126 43',
    traqueur: 'M112 21C146 34 154 86 122 110Q102 125 72 135L45 144M123 25L131 15M134 39L147 36M136 94L145 100M114 116L121 126M59 139L60 148',
    flecheur: 'M80 123Q33 108 12 50L56 54 30 39 68 47M80 123Q127 108 148 50L104 54 130 39 92 47M24 89L56 119 64 119 80 135 96 119 104 119 136 89',
    elementaliste: 'M82 136C5 113 53 62 35 45Q60 47 66 26L66 11Q109 25 113 67Q123 67 126 53Q151 115 82 136ZM38 94Q44 118 63 121M124 87Q126 109 109 119',
    evocateur: 'M27 107Q2 54 67 13L80 26 93 13Q158 54 133 107L119 108 119 123Q80 142 41 123L41 108ZM54 132L80 145 106 132',
    conjurateur: 'M80 12L103 51H133L117 80 133 109H103L80 148 57 109H27L43 80 27 51H57ZM21 60L32 80 21 100M139 60L128 80 139 100',
    arcaniste: 'M11 105C16 65 97 5 137 25C173 44 105 134 34 134C20 134 9 128 11 115M57 123Q127 104 143 49'
  };
  function oathHeader(name,content) {
    const key = normalizeFilterText(name);
    const mark = Object.hasOwn(seals,key) ? seals[key] : null;
    const symbol = mark ? mark[3] : '<text x="80" y="104" text-anchor="middle" fill="currentColor" stroke="none">'+
      esc((Array.from(name.trim())[0] || '✦').toLocaleUpperCase('fr'))+'</text>';
    const color = mark ? mark[0] : '#b8e4fa';
    const hue = mark ? mark[1] : '#363f65';
    return '<div class="serm-head" style="--seal-color:'+color+';--seal-sky:'+hue+'">'+
      '<svg class="serm-seal" viewBox="0 0 160 160" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+
      '<title>'+ (mark ? mark[2] : 'Monogramme') +'</title>'+
      (mark ? '<path class="serm-outline" opacity=".8" d="'+outlines[key]+'"/>' : '')+
      symbol+'</svg><div class="serm-head-copy">'+content+'</div></div>';
  }

  function story(lore) {
    const text=String(lore||'').trim();
    if(text.length<=180) return '<p class="serm-lore">'+esc(text)+'</p>';
    const start=text.slice(0,175);
    const lead=start.match(/^.*[.!?](?=\s)/)?.[0] || start.replace(/\s+\S*$/,'');
    return '<details class="serm-lore"><summary>'+esc(lead)+
      ' <span>Lire la suite</span><span>Réduire</span></summary><p>'+
      esc(text.slice(lead.length).trim())+'</p></details>';
  }

  function beastCard(b) {
    const raw = b.beh || b.behavior || b.comportement;
    const badge = cBehaviorTag(raw,{fontSize:12,padding:'3px 9px',letterSpacing:'.2px',radius:'8px'});
    const img = _imageAttr(b.img);
    const initial = (Array.from(String(b.nom||'').trim())[0] || '✦').toLocaleUpperCase('fr');
    const media = img ?
      '<img src="'+img+'" alt="" class="bimg" onerror="this.remove()">' :
      '<div class="bimg-ph" aria-hidden="true"><div>'+esc(initial)+'</div></div>';
    // Garder les mots du créateur, sans réénumérer frappe, compétence et butin.
    const text = _cleanBeastText(b.desc);
    const behavior = _beastBehaviorBlurb(raw);
    const intro = text || behavior;
    const start = intro.slice(0,175);
    const lead = intro.length <= 180 ? intro :
      (start.match(/^.*[.!?](?=\s)/)?.[0] || start.replace(/\s+\S*$/,'') || start)+'…';
    const description = [intro===lead ? '' : text, text && text!==behavior ? behavior : '', b.style].filter(Boolean);
    const value = (name,amount) => '<div><dt>'+name+'</dt><dd>'+esc(String(amount))+'</dd></div>';
    return '<article class="bcrd">'+media+'<div class="bbody">'+
      '<div class="bnm">'+esc(b.nom)+'</div><div class="bsub">'+esc(b.sub||'')+'</div>'+
      '<div class="beast-level">'+badge+'<span>Niv. '+esc(String(b.niv||1))+'</span></div>'+
      (lead ? '<p class="bdesc">'+esc(lead)+'</p>' : '')+
      '<details class="np-beast-info"><summary>Caractéristiques et butin</summary>'+
      '<dl class="beast-values">'+value('Points de vie',b.pv??0)+value('Énergie physique',b.ep??0)+value('Frappe',b.frappe||'—')+'</dl>'+
      (b.comp ? '<div class="bcomp"><span class="bclbl">Compétence</span>'+esc(b.comp)+'</div>' : '')+
      '<div class="bdrop"><span>Butin</span>'+esc(b.drops||'—')+'</div>'+
      '<div class="bdrop"><span>Gemme (D100)</span>'+esc(b.gem||'—')+'</div>'+
      '<details class="beast-notes"><summary>Description complète</summary>'+
      '<strong>'+esc(_beastThreatBand(b))+'</strong>'+description.map(line=>'<p>'+esc(line)+'</p>').join('')+
      '</details></details></div></article>';
  }

  function labelTables(root) {
    // Les rôles restent explicites lorsque la grille mobile remplace le rendu tabulaire.
    for (const table of root.querySelectorAll('table.rtbl')) {
      const headings = table.tHead.rows[0].cells;
      table.setAttribute('role','table');
      for (const group of table.children) group.setAttribute('role','rowgroup');
      for (const row of table.rows) {
        row.setAttribute('role','row');
        for (const cell of row.cells) {
          if (cell.tagName==='TH') {
            cell.scope='col';
            cell.setAttribute('role','columnheader');
          } else {
            cell.setAttribute('role','cell');
            if (cell.colSpan > 1) continue;
            const label = document.createElement('span');
            label.className = 'rule-label';
            label.setAttribute('aria-hidden','true');
            label.textContent = headings[cell.cellIndex].textContent;
            cell.prepend(label);
          }
        }
      }
    }
  }

  function commandGroup(id) {
    if (['synopsis','cartes','serments','bestiaire','reglement','combat'].includes(id)) return 'Univers et règles';
    if (['evenements','profil','collection','fiche','journal','inventory'].includes(id)) return 'Mes outils';
    if (['joueurs','apparitions','panel-mj','combat-mj','bestiaire-admin','serments-admin','database'].includes(id)) return 'Équipe';
    if (['serment','branche','creature'].includes(id)) return 'Dans la bibliothèque';
    return 'Accès rapides';
  }

  function sort(value) {
    const [field,order] = value.split('-');
    _beastPvSort = field==='pv' ? order : null;
    _beastNivSort = field==='niv' ? order : null;
    _beastAlpha = field==='name' ? order : null;
    renderBGrid('p-bgrd',false);
  }

  function resetBestiary() {
    ge('beast-search-input').value='';
    _beastSearch='';
    _beastFilter='all';
    sort('name-asc');
    ge('beast-search-input').focus();
  }

  function updateBestiary(total) {
    const bar=ge('beast-filters');
    const behavior=ge('beast-behavior');
    if(!bar || !behavior) return;
    const buttons=bar.querySelectorAll('button[data-beh]');
    if(!behavior.options.length){
      buttons.forEach(button=>behavior.add(new Option(button.textContent,button.dataset.beh)));
    }
    behavior.value=_beastFilter;
    buttons.forEach(button=>{
      const active=button.dataset.beh===_beastFilter;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    });
    const sortKey=_beastPvSort ? 'pv-'+_beastPvSort : _beastNivSort ? 'niv-'+_beastNivSort : 'name-'+(_beastAlpha || 'asc');
    ge('beast-order').value=sortKey;
    ge('beast-count').textContent=total+' créature'+(total>1?'s':'');
    const toggle=ge('bestiaire').querySelector('.np-filter-beasts');
    const selected=Number(_beastFilter!=='all')+Number(sortKey!=='name-asc');
    toggle.textContent=selected?'Filtres ('+selected+')':'Filtres';
    // Le compteur est mis à jour juste avant la reconstruction de la grille.
    if(total===1) queueMicrotask(()=>{
      const only=ge('p-bgrd')?.querySelector('.bcrd:only-child .np-beast-info');
      if(only) only.open=true;
    });
    ge('beast-reset').hidden=!_beastSearch && _beastFilter==='all' && sortKey==='name-asc';
  }
  return {oathHeader,story,beastCard,labelTables,commandGroup,sort,resetBestiary,updateBestiary};
})();
