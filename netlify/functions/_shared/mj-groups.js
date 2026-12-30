'use strict';

const { createHash } = require('node:crypto');
const { isSnowflake } = require('./mj-discord');
const { prose, words } = require('./mj-ai');

// Keep the roster inside the private draft. A member can be selected by
// mention even without a character sheet. Never copy account IDs to the panel.
function memberKey(guild, id) {
  return createHash('sha256').update(guild + '/' + id).digest('hex');
}

function selectGroup(value, guild, bindings, problem) {
  const invalid = () => problem(400, 'Indique les noms complets de personnages liés ou des mentions Discord, séparés par des virgules.');
  if (typeof value !== 'string' || value.length > 500 || /[\u0000-\u001f]/u.test(value)) throw invalid();
  const roster = {};
  for (const part of value.split(',')) {
    const token = part.trim();
    const mention = /^<@!?([1-9]\d{16,19})>$/.exec(token);
    if (!mention && (!words(token) || /[<>@]/.test(token))) throw invalid();
    const matches = bindings.filter(b => mention ? b.discordId === mention[1] : words(b.name) === words(token));
    if (matches.length > 1 || (!mention && !matches.length)) throw invalid();
    const link = matches[0];
    const id = link?.discordId ?? mention[1];
    if (!isSnowflake(id)) throw invalid();
    const key = memberKey(guild, id);
    if (roster[key]) throw invalid();
    roster[key] = { binding: link?.bindingId || null, label: link ? prose(link.name, 100) : '' };
  }
  return roster;
}

function groupLabels(roster) {
  const members = Object.keys(roster || {}).sort().map(key => roster[key]);
  return members.map(({label}, i) => {
    if (!label) return 'Participant ' + (i + 1);
    return members.some((other, j) => i !== j && other.label === label) ? label + ' (' + (i + 1) + ')' : label;
  });
}

function sameGroup(a, b) {
  return Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(k => b[k] && a[k].binding === b[k].binding);
}

function permits(roster, guild) {
  return id => isSnowflake(id) && Object.hasOwn(roster, memberKey(guild, id));
}

function linksUnchanged(roster, guild, bindings) {
  const current = new Map(bindings.map(b => [memberKey(guild, b.discordId), b.bindingId]));
  return Object.entries(roster).every(([key, member]) => (current.get(key) || null) === member.binding);
}

// A plain /mj can continue the last speaker's established scene. Never guess
// by display name, message proximity or an isolated ping. A regrouping retires
// earlier overlapping rosters, including those of absent former companions.
function resumeGroup(history, guild, authorId) {
  if (!isSnowflake(authorId)) return null;
  const recent = new Set();
  const author = memberKey(guild, authorId);
  for (const {scene} of history) {
    const keys = Object.keys(scene);
    if (!keys.length) break;
    if (keys.includes(author)) return keys.some(k => recent.has(k)) ? null : scene;
    keys.forEach(k => recent.add(k));
  }
  return null;
}

module.exports = { selectGroup, groupLabels, sameGroup, permits, linksUnchanged, resumeGroup };
