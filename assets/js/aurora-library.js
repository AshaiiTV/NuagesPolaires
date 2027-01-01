/* Bibliothèque Aurore. Bestiaire, tableaux de règles et recherche. */
window.NPLibrary = (function () {
  'use strict';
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
  return {beastCard,labelTables,commandGroup,sort,resetBestiary,updateBestiary};
})();
