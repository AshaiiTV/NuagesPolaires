'use strict';
window.horiDelivery = helpers => {
  const {$,el,button,content,dialog,modal,close,cancel,primary,field,error,api,live,exportDraft,readData,viewSrc,invalid,get} = helpers;
  let connection = null, busy = false, previous = null;
  const localText = 'Ce studio est en mode local. Tu peux exporter ton brouillon et le reprendre dans le studio du Compagnon avec un compte administrateur.';
  function resetTarget() {
    $('mentionView').hidden = true;
    $('mentionView').textContent = '';
    $('channelName').textContent = 'annonces';
    $('status').textContent = 'Simulation';
  }
  dialog.addEventListener('cancel',e => { if (busy) e.preventDefault(); });
  dialog.addEventListener('close',resetTarget);
  function lock(value) {
    busy = value;
    dialog.querySelectorAll('button,select,input').forEach(x => x.disabled = value);
  }
  function displayConnection() {
    $('connectText').textContent = connection ? connection.bot.name + ' connecté' : live ? 'Connecter Discord' : 'Discord hors ligne';
    $('connect').setAttribute('aria-label',$('connectText').textContent);
    $('connect').title = $('connectText').textContent;
    $('connect').classList.toggle('connected',!!connection);
    $('botName').textContent = connection?.bot.name || 'NP';
  }
  displayConnection();
  function offline(review) {
    modal(review ? 'Brouillon prêt à exporter' : 'Discord hors ligne',button('Fermer',close),primary('Exporter le brouillon',() => { close(); exportDraft(); }));
    if (review) {
      const d = get();
      content.append(el('strong',d.title || 'Sans titre'),el('p',d.type + ' · ' + (d.art === 'none' ? 'Sans illustration' : 'Illustration incluse') + ' · Aucune mention'));
    }
    content.append(el('p',localText),el('p','Aucun message ne partira de cette fenêtre.','hint'));
  }
  async function connect(next) {
    if (!live) return offline(false);
    modal('Connexion à Discord');
    const status = el('p','Vérification du bot et des salons disponibles…');
    content.append(status);
    lock(true);
    try {
      connection = await api({action:'channels'});
      displayConnection();
      resetTarget();
      lock(false);
      if (next) return choose();
      settings();
    } catch (e) {
      lock(false);
      modal('Discord indisponible',button('Fermer',close),primary('Réessayer',() => connect(next)));
      error(e.message);
    }
  }
  function settings() {
    if (!live) return offline(false);
    if (!connection) return connect(false);
    modal('Connexion Discord',button('Déconnecter',() => { connection = null; displayConnection(); resetTarget(); close(); }),primary('Actualiser',() => connect(false)));
    content.append(el('strong',connection.bot.name + ' · ' + connection.guild.name),
      el('p',connection.channels.length + ' salons textuels ou d’annonces. Les permissions du bot varient selon le salon.'),
      el('p','La déconnexion ferme l’accès de cet onglet. Le bot NP reste en service.','hint'));
  }
  $('connect').onclick = settings;
  $('review').onclick = () => {
    if (invalid() || busy) return;
    if (!live) return offline(true);
    if (!connection) return connect(true);
    choose();
  };
  function choose() {
    const {guild,channels} = connection;
    resetTarget();
    modal('Préparer l’envoi',cancel(),primary('Relire avant envoi',validate));
    content.append(el('p',guild.name + ' · ' + get().type));
    function select(text, label) {
      const node = el('label',text);
      const list = el('select');
      list.append(new Option(label,''));
      node.append(list);
      content.append(node);
      return list;
    }
    const target = select('Salon de destination','Choisir un salon');
    const groups = new Map();
    for (const channel of channels) {
      const key = channel.category || 'Sans catégorie';
      if (!groups.has(key)) {
        const group = el('optgroup');
        group.label = key;
        groups.set(key,group);
        target.append(group);
      }
      groups.get(key).append(new Option('#' + channel.name,channel.id));
    }
    if (!channels.length) error('Aucun salon disponible pour ce bot.');
    const mentions = select('Notifications','Aucune mention');
    mentions.append(new Option('Membres précis','members'),new Option('Tout le monde (@everyone)','all'));
    const users = field('Identifiants ou mentions de 1 à 10 membres','','Un identifiant par membre');
    users.parentElement.hidden = true;
    const warning = el('p','Une mention @everyone peut prévenir tous les membres du salon.','caution');
    warning.hidden = true;
    content.append(warning);
    mentions.onchange = () => {
      users.parentElement.hidden = mentions.value !== 'members';
      warning.hidden = mentions.value !== 'all';
    };
    function validate() {
      const channel = channels.find(ch => ch.id === target.value);
      if (!channel) return error('Choisis le salon qui recevra l’annonce.');
      const everyone = mentions.value === 'all';
      const ids = mentions.value === 'members' ? [...new Set(users.value.trim().split(/[\s,;]+/).map(x => x.replace(/^<@!?(\d+)>$/,'$1')))] : [];
      if (ids.length > 10 || ids.some(id => !/^[1-9]\d{16,19}$/.test(id) || BigInt(id) > 18446744073709551615n))
        return error('Indique jusqu’à dix identifiants Discord valides, séparés par des espaces.');
      finalReview(channel,everyone,ids);
    }
  }
  function finalReview(channel,everyone,userIds) {
    const d = get();
    const dest = [connection.guild.name,channel.category,'#'+channel.name].filter(Boolean).join(' → ');
    const who = everyone ? '@everyone' : userIds.map(id => '<@'+id+'>').join(' ');
    const back = button('Modifier',choose);
    const send = primary('Publier sur Discord',submit);
    modal('Confirmer la publication',back,send);
    $('channelName').textContent = channel.name;
    $('status').textContent = 'Destination';
    $('mentionView').textContent = who;
    $('mentionView').hidden = !who;
    content.append(el('strong',dest),el('p',who ? 'Mention · ' + who : 'Aucune mention',who ? 'caution' : 'hint'));
    const card = document.querySelector('article').cloneNode(true);
    card.querySelectorAll('[id]').forEach(node => { node.className = node.id; node.removeAttribute('id'); });
    content.append(card);
    if (d.url) content.append(el('p',d.url,'hint'));
    const check = el('input');
    check.type = 'checkbox';
    if (everyone) {
      const label = el('label');
      label.append(check,'Je confirme la mention @everyone dans ce salon.');
      content.append(label);
      send.disabled = true;
      check.onchange = () => send.disabled = !check.checked;
    }
    const result = el('p');
    result.setAttribute('role','status');
    result.hidden = true;
    content.append(result);
    async function submit() {
      if (busy || (everyone && !check.checked) || invalid()) return;
      lock(true);
      error();
      result.hidden = false;
      result.textContent = 'Préparation de l’annonce…';
      try {
        const embed = {title:d.title,description:d.description,color:parseInt(d.color.slice(1),16)};
        if (d.footer.trim()) embed.footer = {text:d.footer};
        if (d.art === 'url') embed.image = {url:d.url};
        const body = {action:'publish',confirm:true,channelId:channel.id,everyone,userIds,embed};
        if (viewSrc()) body.file = await imageFile(d);
        // Une nouvelle tentative après une interruption doit conserver le même nonce.
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(body))));
        const key = hash.join('-');
        if (previous?.key !== key) {
          previous = {key,nonce:[...crypto.getRandomValues(new Uint32Array(2))].map(x => String(x).padStart(10,'0')).join('')};
        }
        body.nonce = previous.nonce;
        result.textContent = 'Envoi en cours…';
        const out = await api(body);
        if (!/^https:\/\/discord\.com\/channels\/\d+\/\d+\/\d+$/.test(out.url)) throw new Error('Résultat incertain. Vérifie le salon avant de réessayer.');
        $('sent').href = out.url;
        $('sent').hidden = false;
        lock(false);
        modal('Annonce publiée',primary('Terminer',close));
        const link = $('sent').cloneNode(true);
        link.removeAttribute('id');
        content.append(el('p',dest),link);
        resetTarget();
      } catch (e) {
        lock(false);
        result.hidden = true;
        error(e.message);
      }
    }
  }
  async function imageFile(d) {
    try {
      let data;
      if (d.art === 'file') data = d.picture;
      else if (d.art === 'nord') {
        // Discord reçoit une pièce jointe PNG, le site garde son illustration vectorielle.
        const img = new Image();
        img.width = 1600;
        img.height = 680;
        img.src = viewSrc();
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 1600;
        canvas.height = 680;
        canvas.getContext('2d').drawImage(img,0,0,1600,680);
        data = canvas.toDataURL('image/png');
      } else {
        const response = await fetch(viewSrc());
        if (!response.ok) throw new Error();
        data = await readData(await response.blob());
      }
      const ext = /^data:image\/(jpeg|png|webp);base64,/.exec(data)?.[1];
      if (!ext || data.length > 4194330) throw new Error();
      return {data,name:'visuel.'+(ext === 'jpeg'?'jpg':ext)};
    } catch { throw new Error('Impossible de joindre ce visuel. Choisis une autre image ou un lien.'); }
  }
  return {resetTarget};
};
