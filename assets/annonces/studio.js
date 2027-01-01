'use strict';
(async () => {
  const $ = id => document.getElementById(id);
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  function button(text, fn, cls) {
    const b = el('button', text, cls);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }
  const icon = window.horiIcon;
  const models = window.HORI_MODELES;
  const art = {
    nord:['Passage du Nord','../images/passage-nord.svg'],
    horizon:['Gorges de cristal','../images/nuages-polaires-horizon.jpg?v=cristal'],
    aurore:['Aurore boréale','../images/aurore.jpg?v=lune']
  };
  const names = ['Annonce','Session','Rumeur RP','Chronique','Compagnon','Maintenance','Libre'];
  const palette = {'#70DFCC':'Aurore','#8BBEFF':'Glacier','#C3ABFA':'Brume','#F2C582':'Ambre','#F19595':'Corail'};
  const textFields = ['title','description','footer'];
  const local = location.hostname === '127.0.0.1' && !location.pathname.startsWith('/assets/');
  const dialog = $('dialog');
  const content = $('content');
  const cache = new Map();
  let db, draft, delivery, toastTimer, pendingSave = 0, pendingRead = 0;
  let live = false;
  const unsaved = new Set();

  function notify(message) {
    clearTimeout(toastTimer);
    $('toast').textContent = message;
    $('toast').hidden = false;
    toastTimer = setTimeout(() => $('toast').hidden = true, 3300);
  }
  function error(message = '') {
    $('problem').textContent = message;
    $('problem').hidden = !message;
  }
  function modal(title, ...buttons) {
    $('toast').hidden = true;
    $('dialogTitle').textContent = title;
    content.replaceChildren();
    $('buttons').replaceChildren(...buttons);
    error();
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    $('close').focus({preventScroll:true});
  }
  const close = () => dialog.close();
  $('close').onclick = close;
  const cancel = () => button('Annuler', close);
  const primary = (label,fn) => button(label,fn,'primary');
  function confirmChange(title, reason, action, fn) {
    modal(title,cancel(),primary(action,() => { close(); fn(); }));
    content.append(el('p',reason));
  }
  function failGate(message) {
    $('gate').replaceChildren(el('p',message));
    if (!local) {
      const link = el('a','Revenir au Compagnon');
      link.href = '/#panel-mj';
      $('gate').append(link);
    }
    $('gate').hidden = false;
    document.querySelector('main').hidden = $('tools').hidden = true;
  }
  async function api(body) {
    let response, data;
    try {
      response = await fetch('/.netlify/functions/horibot', {
        method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',
        body:JSON.stringify(body),signal:AbortSignal.timeout(25000)
      });
      data = await response.json();
    } catch {
      throw new Error(body.action === 'publish' ? 'Envoi non confirmé. Vérifie le salon avant toute nouvelle tentative.' : 'Connexion au studio indisponible.');
    }
    if (!response.ok || !data?.ok) {
      const failure = new Error(data?.error || 'Le studio ne peut pas traiter la demande.');
      if (response.status === 429 && Number.isSafeInteger(data?.retryMs)) failure.retryMs = data.retryMs;
      throw failure;
    }
    return data;
  }

  // La liste des lieux et l’avancement sont fournis par le serveur à chaque ouverture.
  function openForums() {
    const launch = $('forums');
    const status = el('p','Vérification des forums privés…');
    status.setAttribute('role','status');
    const progress = el('progress');
    progress.setAttribute('aria-label','Publication des fiches et ajout des sorties');
    const summary = el('div',null,'forum-progress');
    summary.append(status,progress);
    const places = el('div',null,'forum-places');
    places.hidden = true;
    const note = el('p','Cette vérification ne publie rien sur Discord.');
    const check = button('Vérifier à nouveau',() => run(false));
    const sync = primary('Synchroniser avec NP',() => run(true));
    modal('Forums RP',check,sync);
    content.append(summary,note,places);
    const active = () => dialog.open && content.contains(summary);
    let busy = false;

    function render(state) {
      const {forums,places:rows,total,created,linked,done} = state;
      if (!Array.isArray(forums) || !Array.isArray(rows) || !Number.isInteger(total) || total < 1 ||
          rows.length !== total || !Number.isInteger(created) || !Number.isInteger(linked) ||
          linked < 0 || linked > created || created > total || typeof done !== 'boolean') {
        throw new Error('État des forums incomplet. Vérifie à nouveau les fiches avant de continuer.');
      }
      progress.max = 2 * total;
      progress.value = created + linked;
      status.textContent = done ? 'Les ' + total + ' fiches et leurs sorties sont à jour.'
        : created + ' / ' + total + ' fiches publiées · ' + linked + ' / ' + total + ' reliées';
      places.hidden = false;
      places.replaceChildren(...forums.map(({name,count},index) => {
        const group = el('details');
        group.open = !!places.children[index]?.open;
        const label = el('summary',name);
        label.append(el('span',count === 1 ? '1 lieu' : count + ' lieux'));
        const list = el('ul');
        for (const place of rows.filter(row => row.forum === name)) {
          const item = el('li');
          const valid = /^https:\/\/discord\.com\/channels\/\d+\/\d+(?:\/\d+)?$/.test(place.url);
          const title = el(valid ? 'a' : 'span',place.name);
          if (valid) {
            title.href = place.url;
            title.target = '_blank';
            title.rel = 'noopener noreferrer';
          }
          item.append(title,el('small',place.linked ? 'Reliée' : place.url ? 'Publiée' : 'À publier'));
          list.append(item);
        }
        group.append(label,list);
        return group;
      }));
      note.textContent = done ? 'Ouvre une région pour consulter ses lieux sur Discord.'
        : 'NP publiera les fiches manquantes dans ces forums privés et ajoutera les boutons de sortie. Les publications des joueurs resteront intactes.';
      sync.textContent = created ? 'Reprendre avec NP' : 'Synchroniser avec NP';
      sync.hidden = done;
    }

    async function run(publish) {
      if (busy || !active()) return;
      busy = launch.disabled = true;
      check.hidden = sync.hidden = true;
      progress.hidden = false;
      error();
      try {
        if (!publish) {
          status.textContent = 'Vérification des forums privés…';
          note.textContent = 'Cette vérification ne publie rien sur Discord.';
          places.hidden = true;
          progress.removeAttribute('value');
          const state = await api({action:'forums-status'});
          if (active()) render(state);
          return;
        }
        for (let step = 0; step < 45 && active(); step++) {
          let state;
          try { state = await api({action:'forums-step'}); }
          catch (e) {
            if (!active()) return;
            if (!e.retryMs || e.retryMs < 1000 || e.retryMs > 600000) throw e;
            note.textContent = 'Pause Discord. Reprise automatique dans ' + Math.ceil(e.retryMs/1000) + ' s si cette fenêtre reste ouverte.';
            await new Promise(resolve => setTimeout(resolve,e.retryMs));
            continue;
          }
          if (!active()) return;
          render(state);
          sync.hidden = true;
          if (state.done) return;
          note.textContent = 'NP met à jour les lieux. Fermer cette fenêtre arrête la synchronisation après l’étape en cours.';
          if (state.delayMs > 4000) note.textContent = 'Pause Discord. Reprise automatique dans ' + Math.ceil(state.delayMs/1000) + ' s si cette fenêtre reste ouverte.';
          if (step < 44 && state.delayMs > 0) await new Promise(resolve => setTimeout(resolve,state.delayMs));
        }
        if (active()) throw new Error('Synchronisation en pause. Vérifie les fiches avant de reprendre.');
      } catch (e) {
        if (!active()) return;
        sync.hidden = true;
        status.textContent = publish ? 'Synchronisation interrompue' : 'Vérification impossible';
        note.textContent = 'Vérifie à nouveau les forums pour connaître l’état des fiches avant de reprendre.';
        progress.hidden = true;
        places.hidden = true;
        error(e.message);
      } finally {
        busy = launch.disabled = false;
        check.hidden = false;
      }
    }
    run(false);
  }

  // Les brouillons locaux restent sur cet ordinateur. Le Compagnon n’écrit
  // aucun message dans un stockage partagé entre les comptes du navigateur.
  function openDatabase() {
    return new Promise((resolve,reject) => {
      const req = indexedDB.open('horibot-nuages-polaires',1);
      req.onupgradeneeded = () => req.result.createObjectStore('drafts',{keyPath:'id'});
      req.onsuccess = () => resolve(req.result);
      req.onerror = req.onblocked = () => reject(new Error('Stockage local indisponible.'));
    });
  }
  function restore() {
    return new Promise((resolve,reject) => {
      const req = db.transaction('drafts').objectStore('drafts').getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = reject;
    });
  }
  function saveState(text, sign = 'check') {
    $('saveState').replaceChildren(icon(sign),text);
  }
  function save() {
    draft.updated = Date.now();
    cache.set(draft.id,draft);
    const id = draft.id;
    unsaved.add(id);
    if (!db) return saveState('Dans cet onglet','folder');
    const serial = ++pendingSave;
    saveState('Sauvegarde…','folder');
    function failed() {
      if (serial !== pendingSave) return;
      saveState('Export conseillé','folder');
      notify('Enregistrement impossible. Exporte ton brouillon pour le conserver.');
    }
    try {
      const tx = db.transaction('drafts','readwrite');
      tx.objectStore('drafts').put(draft);
      tx.oncomplete = () => {
        unsaved.delete(id);
        if (serial === pendingSave) {
          saveState('Enregistré ici');
        }
      };
      tx.onabort = failed;
    } catch { failed(); }
  }
  const model = id => models.find(item => item.id === id);
  const pictureType = src => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.exec(src)?.[1];
  function safeLink(raw) {
    try {
      const url = new URL(raw);
      return /^https:\/\/[^\s\\]+$/i.test(raw) && !url.username && !url.password && url.href.length <= 2048;
    } catch { return false; }
  }
  function clean(raw) {
    if (!raw || typeof raw.id !== 'string' || !model(raw.id) ||
        !textFields.every(k => typeof raw[k] === 'string' && raw[k].length <= $(k).maxLength) ||
        typeof raw.color !== 'string' || !/^#[a-f0-9]{6}$/i.test(raw.color) ||
        ![...Object.keys(art),'none','file','url'].includes(raw.art)) throw new Error('Brouillon NP · Annonces invalide.');
    const d = {...model(raw.id), title:raw.title, description:raw.description, footer:raw.footer, color:raw.color.toUpperCase(), art:raw.art};
    if (raw.art === 'file') {
      if (typeof raw.picture !== 'string' || raw.picture.length > 4194330 || !pictureType(raw.picture)) throw new Error('Fichier image incorrect.');
      d.picture = raw.picture;
    }
    if (raw.art === 'url') {
      if (typeof raw.url !== 'string' || !safeLink(raw.url)) throw new Error('Lien HTTPS incorrect.');
      d.url = raw.url;
    }
    if (Number.isSafeInteger(raw.updated) && raw.updated > 0) d.updated = raw.updated;
    return d;
  }
  const viewSrc = () => draft.art === 'file' ? draft.picture : art[draft.art]?.[1];
  function invalid() {
    if (pendingRead) return 'Lecture de l’image en cours…';
    if (!draft.title.trim() && !draft.description.trim()) return 'Ajoute un titre ou une description.';
    const count = textFields.reduce((total,k) => total + draft[k].length,0);
    if (count > 6000) return 'Retire au moins ' + (count - 6000) + ' caractères pour respecter le maximum de 6 000.';
    if (draft.description.includes('[date et horaires]')) return 'Complète la date et les horaires avant l’envoi.';
    return '';
  }
  function render() {
    for (const k of textFields) $('n'+k).textContent = draft[k].length + ' / ' + $(k).maxLength;
    $('viewTitle').textContent = draft.title.trim();
    window.HoriFormat.render($('viewDescription'),draft.description.trim());
    $('viewFooter').textContent = draft.footer.trim();
    $('colorText').textContent = draft.color;
    document.querySelector('article').style.borderColor = draft.color;
    for (const b of $('swatches').children) b.setAttribute('aria-pressed', b.dataset.color === draft.color);
    for (const b of $('arts').children) b.setAttribute('aria-pressed',b.dataset.art === draft.art);
    const src = viewSrc();
    if (src && $('viewImage').getAttribute('src') !== src) $('viewImage').src = src;
    if (!src) $('viewImage').removeAttribute('src');
    $('viewImage').hidden = !src;
    $('remote').hidden = draft.art !== 'url';
    $('remote').textContent = draft.url ? 'Image externe · ' + new URL(draft.url).hostname : '';
    $('imageInfo').textContent = draft.art === 'url' ? 'Lien HTTPS joint. L’image sera chargée par Discord.' : 'Image importée sur cet appareil.';
    $('imageInfo').hidden = !['file','url'].includes(draft.art);
    $('validation').textContent = invalid();
    $('validation').hidden = !invalid();
    $('review').disabled = !!invalid();
    $('copy').disabled = !draft.title.trim() && !draft.description.trim();
    $('sent').hidden = true;
  }
  const change = () => { render(); save(); };
  function selectDraft(d, persist = false) {
    draft = d;
    pendingRead = 0;
    delivery?.resetTarget();
    for (const b of $('templates').children) b.setAttribute('aria-pressed', b.dataset.model === d.id);
    for (const k of [...textFields,'color']) $(k).value = d[k];
    $('kind').textContent = d.type;
    $('kind').classList.toggle('rp', d.type === 'RP');
    if (db) try { localStorage.setItem('horiNP:model',d.id); } catch {}
    render();
    if (persist) save();
  }
  function select(id) {
    selectDraft(cache.get(id) || {...model(id)});
    const b = $('templates').querySelector('[aria-pressed=true]');
    const nav = $('templates');
    const rect = b.getBoundingClientRect(), zone = nav.getBoundingClientRect();
    if (rect.left < zone.left || rect.right > zone.right) nav.scrollLeft += rect.left - zone.left - 16;
  }
  models.forEach((m,index) => {
    const b = button(names[index],() => select(m.id));
    b.title = m.label + ' · ' + m.type;
    b.dataset.model = m.id;
    b.prepend(icon(m.id));
    $('templates').append(b);
  });
  for (const [color,name] of Object.entries(palette)) {
    const b = button('',() => { $('color').value = color; draft.color = color; change(); });
    b.title = name;
    b.setAttribute('aria-label',name);
    b.dataset.color = b.style.backgroundColor = color;
    b.append(icon('check'));
    $('swatches').append(b);
  }
  for (const k of [...textFields,'color']) $(k).oninput = () => {
    draft[k] = k === 'color' ? $(k).value.toUpperCase() : $(k).value;
    change();
  };
  $('reset').onclick = () => confirmChange('Rétablir le modèle ?', 'Le texte et l’illustration de cet onglet retrouveront leur version d’origine. Les autres brouillons seront conservés.', 'Réinitialiser', () => selectDraft({...model(draft.id)},true));

  function field(label, value, placeholder = '') {
    const wrap = el('label',label);
    const input = el('input');
    input.type = 'text';
    input.value = value;
    input.placeholder = placeholder;
    input.maxLength = 2048;
    wrap.append(input);
    content.append(wrap);
    return input;
  }
  function format(mark) {
    const area = $('description');
    const a = area.selectionStart, b = area.selectionEnd, part = area.value.slice(a,b);
    function replace(value, start, end) {
      if (area.value.length - (b-a) + value.length > area.maxLength) return notify('La description dépasse 4 096 caractères.');
      area.setRangeText(value,a,b);
      area.focus();
      area.setSelectionRange(a + start,a + end);
      area.oninput();
    }
    if (mark === 'link') {
      modal('Insérer un lien',cancel(),primary('Insérer',() => {
        if (!safeLink(url.value.trim()) || /[()]/.test(url.value)) return error('Saisis un lien HTTPS sans parenthèses.');
        if (!title.value.trim() || /[[\]]/.test(title.value)) return error('Donne un nom au lien, sans crochets.');
        const value = '[' + title.value.trim() + '](' + url.value.trim() + ')';
        close();
        replace(value,value.length,value.length);
      }));
      const title = field('Texte',part || 'Le Compagnon');
      title.maxLength = 256;
      const url = field('Adresse HTTPS','https://nuages-polaires.netlify.app/');
      return;
    }
    if (mark === 'quote') {
      const value = (a && area.value[a-1] !== '\n' ? '\n' : '') + '> ' + (part || 'Citation').replaceAll('\n','\n> ');
      return replace(value,value.length-(part?0:8),value.length);
    }
    if (mark === 'code') mark = '`';
    const value = part || 'Texte';
    replace(mark + value + mark,mark.length,mark.length + value.length);
  }
  for (const b of document.querySelectorAll('[data-format]')) b.onclick = () => format(b.dataset.format);
  $('description').onkeydown = event => {
    if ((!event.ctrlKey && !event.metaKey) || event.altKey) return;
    const mark = {b:'**',i:'*',u:'__'}[event.key.toLowerCase()];
    if (mark) { event.preventDefault(); format(mark); }
  };

  function swapImage(id, fields = {}) {
    pendingRead = 0;
    delete draft.picture;
    delete draft.url;
    Object.assign(draft,{art:id},fields);
    change();
  }
  for (const [id,[name,src]] of Object.entries(art)) {
    const b = button('',() => swapImage(id));
    b.title = name;
    b.dataset.art = id;
    const image = new Image();
    image.src = src;
    image.alt = name;
    b.append(image);
    $('arts').insertBefore(b,$('upload'));
  }
  $('none').onclick = () => swapImage('none');
  $('upload').dataset.art = 'file';
  $('upload').onclick = () => $('file').click();
  const readData = file => new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  async function checkPicture(src) {
    const image = new Image();
    image.src = src;
    await image.decode();
    if (image.naturalWidth * image.naturalHeight > 24000000) throw new Error('Résolution supérieure à 24 mégapixels.');
  }
  $('file').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 3145728 || !['image/png','image/jpeg','image/webp'].includes(file.type))
      return notify('Choisis un JPEG, PNG ou WebP de 3 Mio maximum.');
    const current = pendingRead = Symbol();
    render();
    try {
      const picture = await readData(file);
      await checkPicture(picture);
      if (current === pendingRead) swapImage('file',{picture});
    } catch {
      if (current !== pendingRead) return;
      pendingRead = 0;
      render();
      notify('Image illisible ou supérieure à 24 mégapixels.');
    }
  };
  $('urlButton').onclick = () => {
    modal('Illustration par lien',cancel(),primary('Utiliser le lien',() => {
      const url = input.value.trim();
      if (!safeLink(url)) return error('Utilise une adresse HTTPS valide sans identifiants.');
      swapImage('url',{url});
      close();
    }));
    const input = field('Adresse de l’image', draft.url || '', 'https://…');
    content.append(el('p','Seul le nom du site sera affiché dans l’aperçu. Pour afficher l’image ici, importe le fichier.'));
  };

  function download(name, data) {
    const link = el('a');
    link.href = URL.createObjectURL(data);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),30000);
  }
  function exportDraft() {
    const json = JSON.stringify({format:'NP-Annonces/1',draft:clean(draft)},null,2);
    download('NP-Annonces-' + draft.id + '.json',new Blob([json],{type:'application/json'}));
    unsaved.delete(draft.id);
    notify('Brouillon exporté sans salon ni destinataire.');
  }
  $('export').onclick = exportDraft;
  $('loadFile').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > 4400000) throw new Error();
      const saved = JSON.parse(await file.text());
      if (!['NP-Annonces/1','HoriBot-NP/1'].includes(saved?.format)) throw new Error();
      const imported = clean(saved.draft);
      if (imported.picture) await checkPicture(imported.picture);
      confirmChange('Ouvrir ce brouillon ?', '« ' + (imported.title || 'Sans titre') + ' » remplacera le brouillon du modèle « ' + imported.label + ' ».','Ouvrir',() => selectDraft(imported,true));
    } catch { notify('Choisis un brouillon JSON du studio NP · Annonces.'); }
  };
  $('drafts').onclick = () => {
    modal('Mes brouillons',button('Importer un fichier',() => { close(); $('loadFile').click(); }),primary('Exporter le brouillon',() => { close(); exportDraft(); }));
    content.append(el('p',db ? 'Un brouillon par modèle sur ce navigateur. Exporte-le pour le reprendre dans le Compagnon.' : 'Les modifications restent dans cet onglet. Exporte-les avant de fermer le studio.'));
    const list = [...cache.values()].sort((a,b) => b.updated - a.updated);
    if (!list.length) content.append(el('p','Tes premières modifications apparaîtront ici.','hint'));
    for (const d of list) {
      const b = button(d.title.slice(0,55) || 'Sans titre', () => { close(); select(d.id); },'row');
      b.prepend(icon(d.id));
      b.append(el('span',d.label));
      content.append(b);
    }
  };
  $('copy').onclick = async () => {
    const text = [draft.title.trim() && '**'+draft.title.trim()+'**',draft.description.trim(),draft.url,draft.footer.trim()].filter(Boolean).join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      notify('Texte copié pour Discord.');
    } catch {
      modal('Copier le texte',button('Fermer',close));
      const area = el('textarea');
      area.readOnly = true;
      area.rows = 7;
      area.value = text;
      content.append(area);
      area.select();
    }
  };
  for (const k of ['mobile','desktop']) $(k).onclick = () => {
    $('stage').classList.toggle('narrow',k === 'mobile');
    $(k).setAttribute('aria-pressed','true');
    $(k === 'mobile' ? 'desktop' : 'mobile').setAttribute('aria-pressed','false');
  };
  const editor = document.querySelector('.editor'), preview = document.querySelector('.preview');
  const jumpTo = node => {
    node.tabIndex = -1;
    node.focus({preventScroll:true});
    node.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  };
  $('jump').onclick = () => jumpTo(preview);
  $('back').onclick = () => jumpTo(editor);
  $('time').textContent = 'Aujourd’hui à ' + new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
  try {
    if (local) {
      live = (await (await fetch('/local.json')).json()).live === true;
      try {
        db = await openDatabase();
        for (const item of await restore()) cache.set(item.id,clean(item));
      } catch {
        db = null;
        notify('Stockage local indisponible. Pense à exporter tes annonces.');
      }
    } else {
      await api({action:'access'});
      live = true;
    }
  } catch (e) { return failGate(e.message); }
  if (!local && live) {
    $('forums').hidden = false;
    $('forums').onclick = openForums;
  }
  $('mode').textContent = local ? (live ? 'Studio local avec accès Discord' : 'Mode local · Publication Discord désactivée') : 'Compagnon · Administration';
  if (!live) $('privacy').querySelector('span').textContent = 'Mode local. Tu pourras exporter le brouillon sans l’envoyer.';
  $('saveState').textContent = db ? 'Sauvegarde locale' : 'Dans cet onglet';
  delivery = window.horiDelivery({$,el,button,content,dialog,modal,close,cancel,primary,field,error,api,live,exportDraft,readData,viewSrc,invalid,get:() => draft});
  let first = 'annonce';
  if (db) try { first = localStorage.getItem('horiNP:model') || first; } catch {}
  $('gate').hidden = true;
  $('tools').hidden = document.querySelector('main').hidden = false;
  select(model(first) ? first : 'annonce');
  window.addEventListener('beforeunload',event => {
    if (unsaved.size || pendingRead) { event.preventDefault(); event.returnValue = true; }
  });
})();
