'use strict';

const API = 'https://discord.com/api/v10';
const isSnowflake = value => typeof value === 'string' && /^[1-9]\d{16,19}$/.test(value);

function discordError(message, definitelyNotSent = true, status) {
  return Object.assign(new Error(message), { definitelyNotSent, status });
}

async function discordRequest(path, { method = 'GET', body, sending = false } = {}) {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) throw discordError('Le jeton du bot Discord est absent.');
  let response;
  try {
    response = await fetch(API + path, {
      method,
      headers: { Authorization: 'Bot ' + token, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      redirect: 'error'
    });
  } catch {
    throw discordError('La connexion à Discord a été interrompue.', !sending);
  }
  if (!response.ok) {
    const rejected = response.status >= 400 && response.status < 500 && response.status !== 408;
    const message = response.status === 429
      ? 'Discord limite temporairement les demandes. Réessayez dans quelques instants.'
      : 'Discord a retourné une erreur (' + response.status + '). Vérifiez les accès du bot au salon.';
    throw discordError(message, !sending || rejected, response.status);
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

async function readScene({ guildId, channelId, before, after }) {
  if (!isSnowflake(before) || (after != null && !isSnowflake(after))) {
    throw discordError('Le repère de lecture Discord est invalide.');
  }
  const path = await channelPath(guildId, channelId);
  const messages = await discordRequest(path + '/messages?limit=50&before=' + before);
  if (!Array.isArray(messages)) throw discordError('L’historique Discord est illisible.');
  const newest = BigInt(before);
  const oldest = after ? BigInt(after) : 0n;
  return messages.filter(message => {
    if (!isSnowflake(message?.id) || message.channel_id !== channelId) return false;
    if (message.type !== 0 && message.type !== 19) return false;
    if (!message.author || message.author.bot || message.author.system || message.webhook_id) return false;
    return BigInt(message.id) > oldest && BigInt(message.id) < newest &&
      typeof message.content === 'string' && Boolean(message.content.trim());
  }).reverse().map(message => ({
    id: message.id,
    author: message.member?.nick || message.author.global_name || message.author.username || 'Joueur',
    authorId: message.author.id,
    content: message.content
  }));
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
      }]
    }
  });
}

module.exports = { isSnowflake, readScene, sendApproved, registerGuildCommand };
