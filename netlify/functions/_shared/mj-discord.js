'use strict';

const { roleplayOnly } = require('./mj-narrator');

const API = 'https://discord.com/api/v10';
const USER_AGENT = 'DiscordBot (https://github.com/AshaiiTV/NuagesPolaires, 1.0)';
const isSnowflake = value => typeof value === 'string' && /^[1-9]\d{16,19}$/.test(value);

function discordError(message, definitelyNotSent = true, status) {
  return Object.assign(new Error(message), { definitelyNotSent, status, panelMessage: message });
}

function failureMessage(response, sending) {
  switch (response.status) {
    case 401: return 'Discord a refusé le jeton du bot. Vérifie sa configuration sur Netlify.';
    case 403: return sending
      ? 'Discord refuse l’envoi. Vérifie la permission du bot d’écrire dans ce salon ou ce fil.'
      : 'Discord refuse l’accès. Autorise le bot à voir le salon et à lire son historique.';
    case 404: return 'Ce salon ou ce fil est introuvable pour le bot. Vérifie son accès sur Discord.';
    case 429: {
      const seconds = Math.ceil(Number(response.headers.get('retry-after')));
      if (seconds > 0 && seconds <= 3600) return 'Discord limite les demandes. Réessaie dans ' + seconds + ' s.';
      return 'Discord limite temporairement les demandes. Réessaie dans quelques instants.';
    }
    default: return 'Discord a renvoyé une erreur (HTTP ' + response.status + '). Réessaie dans quelques instants.';
  }
}

async function discordRequest(path, { method = 'GET', body, sending = false, signal } = {}) {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) throw discordError('Le jeton du bot Discord est absent.');
  let response;
  try {
    response = await fetch(API + path, {
      method,
      headers: { Authorization: 'Bot ' + token, 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ?? AbortSignal.timeout(10_000),
      redirect: 'error'
    });
  } catch {
    throw discordError('La connexion à Discord a été interrompue.', !sending);
  }
  if (!response.ok) {
    const rejected = response.status >= 400 && response.status < 500 && response.status !== 408;
    const error = discordError(failureMessage(response, sending), !sending || rejected, response.status);
    if (response.status === 429) {
      const seconds = Number(response.headers.get('retry-after'));
      error.retryAfter = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 120;
    }
    throw error;
  }
  try {
    return await response.json();
  } catch {
    throw discordError('La réponse de Discord est illisible.', !sending);
  }
}

// Verify the actual channel as well as the guild saved by the signed interaction.
async function channelPath(guildId, channelId) {
  if (!isSnowflake(guildId) || guildId !== process.env.DISCORD_GUILD_ID || !isSnowflake(channelId)) {
    throw discordError('Ce salon ne fait pas partie du serveur configuré.');
  }
  const path = '/channels/' + channelId;
  const channel = await discordRequest(path);
  if (channel?.id !== channelId || channel.guild_id !== guildId) {
    throw discordError('Ce salon ne fait pas partie du serveur configuré.');
  }
  return path;
}

// REST history usually omits the guild member supplied by Gateway events.
// Look up at most eight recent speakers, with one shared time budget. A
// missing nickname must never prevent drafting from the available RP.
async function sceneNicknames(guildId, messages) {
  const known = new Set(messages.filter(m => m.hasMember).map(m => m.authorId));
  const ids = new Set(messages.map(m => m.authorId).reverse().filter(id => isSnowflake(id) && !known.has(id)));
  const nicknames = new Map();
  const signal = AbortSignal.timeout(2500);
  for (const id of [...ids].slice(0, 8)) {
    if (signal.aborted) break;
    try {
      const member = await discordRequest('/guilds/' + guildId + '/members/' + id, { signal });
      if (member?.user?.id === id && typeof member.nick === 'string' && member.nick.trim()) {
        nicknames.set(id, member.nick);
      }
    } catch (error) {
      // Departed members are normal. Stop on rate limits or other failures.
      if (error.status !== 404) break;
    }
  }
  return nicknames;
}

function replyTarget(message, guildId) {
  const ref = message.message_reference;
  // Keep the link only. The embedded referenced_message can contain an
  // unrelated player's text and need not belong to this scene.
  if (message.type !== 19 || ref?.channel_id !== message.channel_id ||
      (ref.type !== undefined && ref.type !== 0) || (ref.guild_id !== undefined && ref.guild_id !== guildId) ||
      !isSnowflake(ref.message_id) || BigInt(ref.message_id) >= BigInt(message.id)) return;
  return ref.message_id;
}

async function readScene({ guildId, channelId, before, after, allowAuthor = () => true, latestAuthorOnly = false }) {
  if (!isSnowflake(before) || (after != null && !isSnowflake(after))) {
    throw discordError('Le repère de lecture Discord est invalide.');
  }
  const path = await channelPath(guildId, channelId);
  const oldest = after ? BigInt(after) : 0n;
  let cursor = BigInt(before);
  const scene = new Map();
  let missingText = false;
  // Discord returns newest first. In a noisy channel a full page of bot
  // messages may hide the actual RP. Keep the same 40-line AI budget.
  for (let page = 0; page < 3 && scene.size < (latestAuthorOnly ? 1 : 40); page++) {
    const messages = await discordRequest(path + '/messages?limit=50&before=' + cursor);
    if (!Array.isArray(messages)) throw discordError('L’historique Discord est illisible.');
    let next = cursor;
    for (const message of messages) {
      if (!isSnowflake(message?.id) || message.channel_id !== channelId ||
          (message.guild_id !== undefined && message.guild_id !== guildId)) continue;
      const messageId = BigInt(message.id);
      if (messageId >= cursor) continue;
      if (messageId < next) next = messageId;
      if (messageId <= oldest || (message.type !== 0 && message.type !== 19)) continue;
      if (!isSnowflake(message.author?.id) || message.author.bot || message.author.system || message.webhook_id) continue;
      if (allowAuthor(message.author.id) !== true) continue;
      if (typeof message.content !== 'string' || !message.content.trim()) {
        missingText = true;
        continue;
      }
      // Discord's mentions array also includes reply notifications and HRP
      // mentions. Only the explicit addresses left in the RP are relevant.
      const mentions = new Set();
      const content = roleplayOnly(message.content).replace(/<@!?(\d+)>/g, (tag, id) => {
        if (!isSnowflake(id) || allowAuthor(id) !== true) return '[joueur]';
        mentions.add(id);
        return tag;
      });
      if (!content) continue;
      scene.set(message.id, {
        id: message.id, authorId: message.author.id, content, hasMember: Boolean(message.member),
        replyTo: replyTarget(message, guildId), mentionIds: [...mentions],
        names: [message.member?.nick, message.author.global_name, message.author.username]
      });
    }
    if (messages.length < 50 || next === cursor || next <= oldest) break;
    cursor = next;
  }
  if (!scene.size && missingText) {
    throw discordError('Le bot ne voit aucun texte. Vérifie le réglage « Message Content Intent » et la présence de messages écrits dans ce salon.');
  }
  const recent = [...scene.values()].sort((a, b) => BigInt(a.id) < BigInt(b.id) ? -1 : 1).slice(-40);
  if (latestAuthorOnly) return recent.slice(-1).map(({ authorId }) => ({ authorId }));
  const nicknames = await sceneNicknames(guildId, recent);
  return recent.map(({ id, authorId, content, names, replyTo, mentionIds }) => {
    const labels = [nicknames.get(authorId), ...names].filter(name => typeof name === 'string' && name.trim());
    const [author = 'Joueur', ...aliases] = new Set(labels);
    return {
      id, author, authorId, content, ...(aliases.length ? { authorAliases: aliases } : {}),
      ...(replyTo ? { replyTo } : {}), ...(mentionIds.length ? { mentionIds } : {})
    };
  });
}

async function sendApproved({ guildId, channelId, id, content }) {
  if (!isSnowflake(id) || typeof content !== 'string' || !content.trim() || content.length > 2000) {
    throw discordError('La réponse doit contenir entre 1 et 2 000 caractères.');
  }
  const path = await channelPath(guildId, channelId);
  const posted = await discordRequest(path + '/messages', {
    method: 'POST',
    sending: true,
    body: { content, allowed_mentions: { parse: [] }, nonce: id, enforce_nonce: true }
  });
  if (!isSnowflake(posted?.id) || posted.channel_id !== channelId) {
    throw discordError('Discord n’a pas confirmé le message envoyé.', false);
  }
  return { id: posted.id };
}

async function registerGuildCommand() {
  const applicationId = process.env.DISCORD_APPLICATION_ID;
  const guildId = process.env.DISCORD_GUILD_ID;
  if (!isSnowflake(applicationId) || !isSnowflake(guildId)) {
    throw discordError('Renseignez DISCORD_APPLICATION_ID et DISCORD_GUILD_ID.');
  }
  // POST upserts only this guild command and preserves other application commands.
  return discordRequest('/applications/' + applicationId + '/guilds/' + guildId + '/commands', {
    method: 'POST',
    body: {
      type: 1,
      name: 'mj',
      description: 'Préparer une réponse à ce RP dans le panel du maître du jeu',
      default_member_permissions: '8',
      options: [{
        type: 3, name: 'consigne', description: 'Indication facultative pour le maître du jeu',
        required: false, max_length: 500
      }, {
        type: 3, name: 'groupe', description: 'Noms des personnages liés ou mentions Discord, séparés par des virgules',
        required: false, min_length: 1, max_length: 500
      }]
    }
  });
}

module.exports = { USER_AGENT, isSnowflake, readScene, replyTarget, sendApproved, registerGuildCommand, discordRequest, discordError };
