'use strict';

// Shared by the local studio and the authenticated Compagnon function.
// Credentials and guild selection belong to the host, never to the editor.
const API = 'https://discord.com/api/v10';
const MAX_FILE = 3 * 1024 * 1024;
const MAX_REQUEST = MAX_FILE * 4 / 3 + 65536;
const isId = value => typeof value === 'string' && /^[1-9]\d{16,19}$/.test(value) &&
  BigInt(value) <= 18446744073709551615n;
const isTextChannel = channel => channel?.type === 0 || channel?.type === 5;
const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);

class StudioError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function validateEmbed(input) {
  if (!isRecord(input) || typeof input.title !== 'string' || typeof input.description !== 'string' ||
      !Number.isInteger(input.color) || input.color < 0 || input.color > 0xffffff) {
    throw new StudioError(400, 'Vérifie le titre, le texte et la couleur de l’annonce.');
  }
  const title = input.title.trim();
  const description = input.description.trim();
  if (!title && !description) throw new StudioError(400, 'Ajoute un titre ou un texte.');
  if (input.footer !== undefined && typeof input.footer?.text !== 'string') {
    throw new StudioError(400, 'Le pied de page doit contenir du texte.');
  }
  const footer = input.footer?.text.trim() || '';
  if (title.length > 256 || description.length > 4096 || footer.length > 2048 ||
      title.length + description.length + footer.length > 6000) {
    throw new StudioError(400, 'Raccourcis l’annonce pour respecter les limites de Discord.');
  }
  const embed = { color: input.color };
  if (title) embed.title = title;
  if (description) embed.description = description;
  if (footer) embed.footer = { text: footer };
  if (input.image !== undefined) {
    const url = input.image?.url;
    const parsed = typeof url === 'string' && url.length <= 2048 && /^https:\/\/[^\s\\]+$/i.test(url) &&
      URL.canParse(url) ? new URL(url) : null;
    if (!parsed || parsed.username || parsed.password || parsed.href.length > 2048) {
      throw new StudioError(400, 'Utilise une adresse HTTPS d’image sans identifiants.');
    }
    embed.image = { url: parsed.href };
  }
  return embed;
}

function decodeFile(file) {
  const formats = {
    'visuel.jpg': ['image/jpeg', 'ffd8ff'],
    'visuel.png': ['image/png', '89504e470d0a1a0a'],
    'visuel.webp': ['image/webp', '52494646']
  };
  if (!isRecord(file) || typeof file.name !== 'string' || !Object.hasOwn(formats, file.name) ||
      typeof file.data !== 'string') {
    throw new StudioError(400, 'Choisis un visuel JPEG, PNG ou WebP.');
  }
  const [type, signature] = formats[file.name];
  const prefix = 'data:' + type + ';base64,';
  if (file.data.length > MAX_FILE * 4 / 3 + prefix.length) {
    throw new StudioError(413, 'Le visuel dépasse 3 Mio.');
  }
  const encoded = file.data.slice(prefix.length);
  const bytes = Buffer.from(encoded, 'base64');
  // Node's decoder accepts whitespace, URL-safe variants and trailing junk.
  if (!file.data.startsWith(prefix) || bytes.toString('base64') !== encoded ||
      bytes.toString('hex', 0, signature.length / 2) !== signature ||
      (type === 'image/webp' && bytes.toString('hex', 8, 12) !== '57454250')) {
    throw new StudioError(400, 'Le contenu du visuel ne correspond pas au format annoncé.');
  }
  return new Blob([bytes], { type });
}

async function publication({ channelId, nonce, confirm, everyone, userIds, embed: input, file, video }, readVideo) {
  if (confirm !== true) throw new StudioError(400, 'Confirme la publication avant l’envoi.');
  if (!isId(channelId) || typeof nonce !== 'string' || !/^\d{16,24}$/.test(nonce)) {
    throw new StudioError(400, 'Salon ou identifiant d’envoi invalide.');
  }
  if (typeof everyone !== 'boolean' || !Array.isArray(userIds) || userIds.length > 10 ||
      !userIds.every(isId) || (everyone && userIds.length)) {
    throw new StudioError(400, 'Choisis au plus dix membres ou une mention générale.');
  }
  const embed = validateEmbed(input);
  const users = [...new Set(userIds)];
  // No editor-supplied content, raw mentions, flags or embeds are forwarded.
  const message = {
    nonce, enforce_nonce: true, embeds: [embed],
    allowed_mentions: everyone ? { parse: ['everyone'] } : { parse: [], users }
  };
  if (everyone) message.content = '@everyone';
  if (users.length) message.content = users.map(id => '<@' + id + '>').join(' ');
  if (file === undefined && video === undefined) return JSON.stringify(message);
  if (embed.image || (file !== undefined && video !== undefined)) {
    throw new StudioError(400, 'Choisis une seule pièce jointe ou un lien pour le visuel.');
  }
  const isVideo = video !== undefined;
  if (isVideo && !readVideo) throw new StudioError(400, 'La vidéo nécessite le studio en ligne.');
  const blob = isVideo ? new Blob([await readVideo(video)], { type: 'video/mp4' }) : decodeFile(file);
  const filename = isVideo ? 'teaser.mp4' : file.name;
  if (!isVideo) embed.image = { url: 'attachment://' + filename };
  message.attachments = [{ id: 0, filename }];
  const form = new FormData();
  form.append('payload_json', JSON.stringify(message));
  form.append('files[0]', blob, filename);
  return form;
}

function discordFailure(status, sending) {
  if (status === 429) return new StudioError(429, 'Discord limite les demandes. Patiente avant de recommencer.');
  if (status === 401) return new StudioError(502, 'Discord ne reconnaît pas le bot configuré.');
  if (status === 403 || status === 404) return new StudioError(502, sending
    ? 'Discord refuse l’envoi. Vérifie les droits du bot dans le salon, y compris les liens et les fichiers.'
    : 'Le bot ne peut pas accéder au serveur ou au salon sélectionné.');
  if (status === 400 || status === 413) return new StudioError(400, 'Discord a refusé le contenu de l’annonce.');
  return new StudioError(502, sending
    ? 'Envoi non confirmé. Vérifie le salon Discord avant toute nouvelle tentative.'
    : 'Connexion à Discord indisponible. Réessaie dans quelques instants.');
}

function channelList(list, guildId) {
  if (!Array.isArray(list)) throw discordFailure();
  const channels = list.filter(entry => isId(entry?.id) && typeof entry.name === 'string' &&
    (entry.guild_id === undefined || entry.guild_id === guildId));
  const categories = new Map(channels.filter(row => row.type === 4).map(row => [row.id, row]));
  const position = row => categories.get(row.parent_id)?.position ?? -1;
  return channels.filter(isTextChannel)
    .sort((a, b) => position(a) - position(b) || a.position - b.position || a.name.localeCompare(b.name, 'fr'))
    .map(row => ({ id: row.id, name: row.name, category: categories.get(row.parent_id)?.name || '' }));
}

// Les droits du serveur peuvent être restreints dans un salon d'annonces.
function checkPermissions(guild, member, channel, withFile, everyone) {
  const roles = new Set(member.roles);
  let bits = guild.roles.filter(r => r.id === guild.id || roles.has(r.id))
    .reduce((mask, role) => mask | BigInt(role.permissions), 0n);
  if (bits & 8n) return;
  const apply = matches => {
    let allow = 0n, deny = 0n;
    for (const row of channel.permission_overwrites.filter(matches)) {
      allow |= BigInt(row.allow);
      deny |= BigInt(row.deny);
    }
    bits = (bits & ~deny) | allow;
  };
  apply(row => row.id === guild.id);
  apply(row => row.type === 0 && roles.has(row.id));
  apply(row => row.type === 1 && row.id === member.user.id);
  const need = [[1024n,'voir le salon'], [2048n,'envoyer des messages'], [16384n,'intégrer des liens']];
  if (withFile) need.push([32768n,'joindre des fichiers']);
  if (everyone) need.push([1n << 17n,'mentionner @everyone']);
  const missing = need.filter(([mask]) => !(bits & mask)).map(([,label]) => label);
  if (missing.length) throw new StudioError(403, 'Droits manquants de NP pour ce salon · ' + missing.join(', ') + '.');
}

async function run(body, { env = process.env, fetchImpl = globalThis.fetch, readVideo, inspectOnly = false } = {}) {
  if (!isRecord(body) || !['channels', 'publish'].includes(body.action)) {
    throw new StudioError(400, 'Commande inconnue dans NP · Annonces.');
  }
  const { DISCORD_GUILD_ID: guildId, DISCORD_APPLICATION_ID: appId } = env;
  const token = env.DISCORD_BOT_TOKEN?.trim();
  if (!isId(guildId) || !isId(appId) || !token) {
    throw new StudioError(503, 'Discord n’est pas configuré sur cet hôte. Tu peux préparer et exporter ton annonce.');
  }
  const payload = body.action === 'publish' ? await publication(body, readVideo) : undefined;
  const signal = AbortSignal.timeout(15000);
  async function request(path, data) {
    const headers = { Authorization: 'Bot ' + token, 'User-Agent': 'DiscordBot (https://nuages-polaires.netlify.app, 1.0)' };
    if (typeof data === 'string') headers['Content-Type'] = 'application/json';
    const sending = data !== undefined;
    try {
      const response = await fetchImpl(API + path, {
        method: sending ? 'POST' : 'GET', headers, body: data, redirect: 'error', signal
      });
      if (!response.ok) throw discordFailure(response.status, sending);
      return await response.json();
    } catch (error) {
      if (error instanceof StudioError) throw error;
      throw discordFailure(0, sending);
    }
  }

  const bot = await request('/users/@me');
  if (bot?.bot !== true || bot.id !== appId || typeof bot.username !== 'string') {
    throw new StudioError(502, 'Le bot ne correspond pas à l’application Discord configurée.');
  }
  if (body.action === 'channels') {
    const guild = await request('/guilds/' + guildId);
    if (guild?.id !== guildId || typeof guild.name !== 'string') throw discordFailure();
    const list = await request('/guilds/' + guildId + '/channels');
    return {
      ok: true, guild: { id: guildId, name: guild.name }, bot: { id: appId, name: bot.username },
      channels: channelList(list, guildId)
    };
  }
  // Recheck the target immediately before sending, even if it appeared in an earlier listing.
  const path = '/channels/' + body.channelId;
  const channel = await request(path);
  if (channel?.id !== body.channelId || channel.guild_id !== guildId || !isTextChannel(channel)) {
    throw new StudioError(403, 'Choisis un salon textuel ou d’annonces du serveur configuré.');
  }
  if (inspectOnly) {
    const [guild, member] = await Promise.all([
      request('/guilds/' + guildId), request('/guilds/' + guildId + '/members/' + appId)
    ]);
    if (guild?.id !== guildId || member?.user?.id !== appId) throw discordFailure();
    checkPermissions(guild, member, channel, !!body.file, body.everyone);
    return { guildId, appId, channelName: channel.name };
  }
  const message = await request(path + '/messages', payload);
  if (!isId(message?.id) || message.channel_id !== body.channelId || message.author?.id !== appId) {
    throw discordFailure(0, true);
  }
  if (body.video !== undefined && !message.attachments?.some(file =>
    file.filename === 'teaser.mp4' && file.size === body.video.size)) {
    throw new StudioError(502, 'Message reçu par Discord, vidéo non confirmée. Vérifie le salon avant tout nouvel envoi.');
  }
  return { ok: true, url: 'https://discord.com/channels/' + guildId + '/' + body.channelId + '/' + message.id, id: message.id };
}

module.exports = { run, StudioError, MAX_REQUEST };
