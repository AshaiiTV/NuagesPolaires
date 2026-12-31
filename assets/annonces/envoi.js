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
    if (connection.slot) content.append(button('Programmation de minuit',showPlan));
  }
  const midnight = '1ᵉʳ janvier 2027 à 00 h 00 (Paris)';
  function confirmPlanMention(planned,slot) {
    const everyone = planned.everyone !== true;
    modal(everyone ? 'Ajouter @everyone ?' : 'Retirer @everyone ?',button('Retour',showPlan),
      primary(everyone ? 'Confirmer l’ajout' : 'Confirmer le retrait',async () => {
        lock(true);
        try {
          await api({action:'schedule-mention',slot,nonce:planned.nonce,channelId:planned.channelId,
            confirm:true,everyone,confirmEveryone:true});
          await showPlan();
        } catch (e) { error(e.message); } finally { lock(false); }
      }));
    content.append(el('strong',planned.title || 'Sans titre'),
      el('p',connection.guild.name + ' · #' + planned.channelName + ' · ' + midnight),
      el('p',everyone
        ? 'À minuit, @everyone pourra prévenir tous les membres qui ont accès à ce salon.'
        : 'À minuit, cette annonce sera publiée sans mention générale.',everyone ? 'caution' : 'hint'));
  }
  async function showPlan() {
    modal('Programmation de minuit',button('Fermer',close));
    lock(true);
    try {
      const {planned,slot} = await api({action:'schedule-status'});
      if (!planned) return content.append(el('p','Aucune annonce prévue pour le ' + midnight + '.'));
      content.append(el('strong',planned.title),el('p','#' + planned.channelName + ' · ' + midnight),
        el('p',planned.everyone === true ? 'Image jointe · Mention @everyone' : 'Image jointe · Aucune mention'));
      if (planned.state === 'pending') {
        content.append(button(planned.everyone === true ? 'Retirer @everyone' : 'Ajouter @everyone',
          () => confirmPlanMention(planned,slot)));
        content.append(button('Annuler la programmation',() => {
          modal('Annuler cette annonce ?',button('Conserver',close),primary('Confirmer l’annulation',async () => {
            lock(true);
            try {
              await api({action:'schedule-cancel',nonce:planned.nonce,slot,confirm:true});
              modal('Programmation annulée',primary('Fermer',close));
            } catch (e) { error(e.message); } finally { lock(false); }
          }));
          content.append(el('p',planned.title + ' · #' + planned.channelName + ' · ' + midnight));
        }));
      } else content.append(el('p',planned.state === 'sent' ? 'Annonce publiée.' : 'Envoi en cours.'));
    } catch (e) { error(e.message); } finally { lock(false); }
  }
  $('connect').onclick = settings;
  $('review').onclick = () => {
    if (invalid() || busy) return;
    if (!live) return offline(true);
    if (!connection) return connect(true);
    choose();
  };
  function choose(edit) {
    const {guild,channels,videoUpload} = connection;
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
    let clip;
    if (videoUpload === true) {
      const label = el('label','Vidéo facultative · MP4 de 10 Mio maximum');
      clip = edit?.clip || el('input');
      clip.type = 'file';
      clip.accept = 'video/mp4';
      label.append(clip);
      content.append(label);
      if (get().art !== 'none') {
        clip.disabled = true;
        content.append(el('p','Pour joindre une vidéo, ferme cette fenêtre et choisis « Aucune » dans la rubrique Illustration.','hint'));
      } else {
        const remove = button('Retirer la vidéo',() => {
          clip.value = '';
          clip.onchange();
          clip.focus();
        },'plain');
        clip.onchange = () => { remove.hidden = !clip.files.length; error(); };
        remove.hidden = !clip.files.length;
        content.append(remove);
      }
    }
    const mentions = select('Notifications','Aucune mention');
    mentions.append(new Option('Membres précis','members'),new Option('Tout le monde (@everyone)','all'));
    const later = el('input');
    later.type = 'checkbox';
    if (connection.slot && get().art === 'file') {
      const label = el('label');
      label.append(later,'Programmer pour le ' + midnight + ' sans mention');
      content.append(label);
      later.checked = !!edit?.slot;
      later.onchange = () => {
        if (later.checked) mentions.value = '';
        mentions.disabled = later.checked;
        mentions.onchange();
      };
    }
    const users = field('Identifiants ou mentions de 1 à 10 membres','','Un identifiant par membre');
    users.parentElement.hidden = true;
    const warning = el('p','Une mention @everyone peut prévenir tous les membres du salon.','caution');
    warning.hidden = true;
    content.append(warning);
    mentions.onchange = () => {
      users.parentElement.hidden = mentions.value !== 'members';
      warning.hidden = mentions.value !== 'all';
    };
    if (edit) {
      target.value = edit.channel.id;
      mentions.value = edit.everyone ? 'all' : edit.userIds.length ? 'members' : '';
      users.value = edit.userIds.join(' ');
      mentions.onchange();
      if (later.checked) later.onchange();
    }
    function validate() {
      const channel = channels.find(ch => ch.id === target.value);
      if (!channel) return error('Choisis le salon qui recevra l’annonce.');
      const video = clip?.files[0];
      if (video && get().art !== 'none') return error('Retire l’illustration avant de joindre la vidéo.');
      if (video && (video.type !== 'video/mp4' || !video.size || video.size > 10 * 1024 * 1024))
        return error('Choisis une vidéo MP4 non vide de 10 Mio maximum.');
      const everyone = mentions.value === 'all';
      const ids = mentions.value === 'members' ? [...new Set(users.value.trim().split(/[\s,;]+/).map(x => x.replace(/^<@!?(\d+)>$/,'$1')))] : [];
      if (ids.length > 10 || ids.some(id => !/^[1-9]\d{16,19}$/.test(id) || BigInt(id) > 18446744073709551615n))
        return error('Indique jusqu’à dix identifiants Discord valides, séparés par des espaces.');
      finalReview({channel,everyone,userIds:ids,clip,video,slot:later.checked ? connection.slot : null});
    }
  }
  function finalReview(selection) {
    const {channel,everyone,userIds,video,slot} = selection;
    const d = get();
    const dest = [connection.guild.name,channel.category,'#'+channel.name].filter(Boolean).join(' → ');
    const who = everyone ? '@everyone' : userIds.map(id => '<@'+id+'>').join(' ');
    const back = button('Modifier',() => choose(selection));
    const send = primary(slot ? 'Programmer pour minuit' : 'Publier sur Discord',submit);
    modal(slot ? 'Confirmer la programmation' : 'Confirmer la publication',back,send);
    if (slot) content.append(el('strong',midnight));
    $('channelName').textContent = channel.name;
    $('status').textContent = 'Destination';
    $('mentionView').textContent = who;
    $('mentionView').hidden = !who;
    content.append(el('strong',dest),el('p',who ? 'Mention · ' + who : 'Aucune mention',who ? 'caution' : 'hint'));
    const card = document.querySelector('article').cloneNode(true);
    card.querySelectorAll('[id]').forEach(node => { node.className = node.id; node.removeAttribute('id'); });
    content.append(card);
    if (video) {
      const size = (video.size / 1000000).toLocaleString('fr-FR',{maximumFractionDigits:2});
      content.append(el('p','Vidéo jointe · ' + video.name + ' · ' + size + ' Mo'),el('p','Nom sur Discord · teaser.mp4','hint'));
    }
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
        if (slot) Object.assign(body,{action:'schedule',slot});
        if (video) {
          if (d.art !== 'none') throw new Error('Retire l’illustration avant de joindre la vidéo.');
          const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',await video.arrayBuffer()));
          body.video = {sha256:[...bytes].map(x => x.toString(16).padStart(2,'0')).join(''),size:video.size};
        } else if (viewSrc()) body.file = await imageFile(d);
        // Une nouvelle tentative après une interruption doit conserver le même nonce.
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(body))));
        const key = hash.join('-');
        if (previous?.key !== key) {
          previous = {key,nonce:[...crypto.getRandomValues(new Uint32Array(2))].map(x => String(x).padStart(10,'0')).join('')};
        }
        body.nonce = previous.nonce;
        if (video) {
          const step = 3 * 1024 * 1024;
          const count = Math.ceil(video.size / step);
          for (let index = 0; index < count; index++) {
            result.textContent = 'Transfert de la vidéo · ' + (index + 1) + ' / ' + count;
            const part = await readData(video.slice(index * step,(index + 1) * step));
            await api({action:'video-part',video:body.video,index,data:part.slice(part.indexOf(',') + 1)});
          }
        }
        result.textContent = slot ? 'Vérification des droits et programmation…' : 'Envoi en cours…';
        const out = await api(body);
        if (slot) {
          const saved = await api({action:'schedule-status'});
          if (saved.slot !== slot || saved.planned?.state !== 'pending' || saved.planned.nonce !== body.nonce ||
              saved.planned.channelId !== channel.id || saved.planned.title !== d.title) {
            throw new Error('Programmation non confirmée. Vérifie la connexion Discord.');
          }
          lock(false);
          modal('Annonce programmée',primary('Terminer',close));
          content.append(el('strong',d.title),el('p',dest),el('p',midnight),
            el('p','Droits de NP vérifiés · Image jointe · Aucune mention'),
            el('p','Pour annuler, ouvre NP connecté puis Programmation de minuit.','hint'));
          resetTarget();
          return;
        }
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
