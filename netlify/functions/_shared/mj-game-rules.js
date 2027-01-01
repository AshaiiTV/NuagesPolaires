'use strict';

const {createHash} = require('node:crypto');
const progression = require('../../../assets/js/progression');
const profile = require('../../../assets/js/mj-profile');
const {native} = require('../../../assets/js/serments');
const {activeName} = require('../../../assets/js/combat-effects');
const {gearSlot} = require('../../../assets/js/character-skins');

const MAX_NAME = 100, MAX_QTY = 999, MAX_POINTS = 100000, MAX_OPS = 32;
const slots = ['helmet', 'chest', 'legs', 'weapon'];
const stats = {hp:'pv', ep:'ep', em:'em'};
const fields = {
  gain:['name','qty'], consume:['name','qty'], equip:['name','slot'], unequip:['name','slot'],
  xp:['qty'], hp:['qty'], ep:['qty'], em:['qty']
};
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const normalized = s => typeof s === 'string' ? s.trim().normalize('NFD')
  .replace(/\p{M}/gu,'').replace(/’/g,"'").replace(/\s+/g,' ').toLowerCase() : '';

function check(ok, message = 'Vérifie les champs du mouvement.') {
  if (!ok) throw Object.assign(new Error(message), {code:'GAME_RULE'});
}

function itemName(value) {
  check(typeof value === 'string' && value.length <= MAX_NAME && value.isWellFormed() &&
    /^[\p{L}\p{N}][\p{L}\p{N}\p{M} '’.,()\-–—]*$/u.test(value.trim()) &&
    activeName(value), 'Vérifie le nom de l’objet.');
  return value.trim().replace(/ +/g, ' ');
}

// Le nom entier est prioritaire. À défaut seul le premier mot peut porter
// un pluriel régulier (« potions de soin »), jamais un rapprochement flou.
function matches(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const [short, long] = a.length < b.length ? [a,b] : [b,a];
  const head = short.split(' ')[0];
  return /^[a-z]{3,}$/.test(head) && !/[sxz]$/.test(head) &&
    head + 's' + short.slice(head.length) === long;
}

function stock(inventory, name) {
  const key = normalized(name);
  const candidates = inventory.filter(item => matches(normalized(item?.name), key));
  const exact = candidates.filter(item => normalized(item.name) === key);
  const found = exact.length ? exact : candidates;
  check(found.length <= 1, 'Plusieurs objets correspondent. Précise le nom dans le sac.');
  const item = found[0];
  if (item) {
    itemName(item.name);
    check(Number.isSafeInteger(item.qty) && item.qty >= 0, 'Vérifie la quantité dans le sac.');
    check(item.id == null || inventory.filter(i => i?.id === item.id).length === 1,
      'Plusieurs objets partagent un identifiant. Vérifie le sac.');
  }
  return item;
}

const consumable = /^(?:potion|fiole|elixir|baume|ration|pain|bandage|pansement|remede|philtre|flacon|herbe|vivre)s?\b/;
function slotFor(name) {
  const head = normalized(name).split(/\s+(?:(?:de|des|du|au|aux|en|a)\s+|d')/,1)[0];
  return gearSlot(head) || gearSlot(head.replace(/^([a-z]{3,})s\b/,'$1'));
}
function category(name) {
  const key = normalized(name);
  if (/^gemmes?\b/.test(key)) return 'Gemme';
  if (consumable.test(key)) return 'Consommable';
  return slotFor(name) ? 'Équipement' : 'Divers';
}

const pieceName = piece => typeof piece === 'string' ? piece : piece?.name || piece?.nom || piece?.id;
function equip(player, item, requested) {
  check(item && item.qty > 0, 'La pièce à équiper est absente du sac.');
  check(activeName(item), 'La pièce est cassée ou inactive.');
  const declared = item.slot || gearSlot(item.type) || gearSlot(item.kind) || gearSlot(item.category);
  const named = slotFor(item.name);
  const slot = requested || declared || named;
  check(slots.includes(slot) && (!declared || declared === slot) && (!named || named === slot)
    && (declared || named || normalized(item.category) === 'equipement')
    && !/^(?:gemme|consommable)s?$/.test(normalized(item.category))
    && !consumable.test(normalized(item.name)),
  'Vérifie la pièce et son emplacement.');
  check(!slots.some(s => normalized(pieceName(player.equipment[s])) === normalized(item.name)),
    'Cette pièce est déjà équipée. Vérifie la tenue.');
  // Le sac reste la source du stock. La tenue ne duplique ni la quantité
  // ni les effets libres, uniquement l’identité et les données de présentation.
  const piece = {name:item.name};
  for (const key of ['id','kind','type','material','matiere','matière','tone','color','couleur','durability']) {
    if (typeof item[key] === 'string' || Number.isFinite(item[key])) piece[key] = item[key];
  }
  player.equipment[slot] = piece;
}

function unequip(player, name, slot, definition) {
  const worn = player.equipment;
  const label = key => pieceName(key === 'weapon' && !Object.hasOwn(worn, key)
    ? player.arme || definition.arme : worn[key]);
  const found = slots.filter(key => (!slot || key === slot) && label(key) &&
    (!name || matches(normalized(label(key)), normalized(name))));
  check((name || slot) && found.length === 1, 'Vérifie la pièce portée à retirer.');
  const key = found[0], removed = label(key);
  // Une arme explicitement retirée ne doit pas faire réapparaître celle du Serment.
  worn[key] = null;
  return itemName(removed);
}

function resource(player, stat) {
  const max = player[stat+'Max'], cur = player[stat+'Cur'];
  check(Number.isSafeInteger(max) && max >= (stat === 'pv' ? 1 : 0) &&
    Number.isSafeInteger(cur) && cur >= 0 && cur <= max, 'Vérifie les ressources de la fiche.');
  return {cur, max};
}

function award(player, qty, growth, log) {
  check(qty > 0 && Number.isSafeInteger(player.level) && player.level > 0 &&
    Number.isSafeInteger(player.xp) && player.xp >= 0 && player.xp < player.xpMax &&
    Number.isSafeInteger(player.xpMax) && Number.isSafeInteger(player.xp + qty),
  'Vérifie l’expérience et le niveau.');
  player.xp += qty;
  log('xp', '+' + qty + ' XP');
  while (player.xp >= player.xpMax) {
    player.xp -= player.xpMax;
    player.xpMax = progression.xpRequired(++player.level);
    check(Number.isSafeInteger(player.xpMax), 'Niveau hors limites.');
    // Même croissance et restauration que la montée de niveau du Compagnon.
    // Une récompense ne relève pas un personnage à terre.
    for (const stat of Object.values(stats)) {
      const {cur,max} = resource(player,stat);
      const gain = Number(growth[stat+'N']);
      check(Number.isSafeInteger(max + gain) && gain >= 0, 'Vérifie la progression du Serment.');
      player[stat+'Max'] = max + gain;
      player[stat+'Cur'] = stat === 'pv' && !cur ? 0 : max + gain;
    }
    log('level', 'Niveau ' + player.level);
  }
}

// Simulation et confirmation utilisent la même horloge et la même source.
// Les droits, les cibles et l’unicité de l’envoi sont vérifiés par la transaction.
function applyGame(player, operations, {serments = {}, now = Date.now(), sourceId = ''} = {}) {
  check(record(player) && Array.isArray(operations) && operations.length <= MAX_OPS &&
    Number.isSafeInteger(now) && now >= 0);
  const copy = structuredClone(player);
  if (!operations.length) return copy;
  const classe = player.classe || player.class || '';
  const definition = progression.effectiveDefinition(classe, serments);
  if (!definition.arme && Object.hasOwn(native,classe)) definition.arme = native[classe].arme;
  const xp = operations.some(op => op?.kind === 'xp');
  const sheet = xp ? progression.normalizePlayer(copy, definition) : copy;
  sheet.history ??= [];
  check(Array.isArray(sheet.history), 'Vérifie l’historique de la fiche.');
  const log = (type,text,itemId) => sheet.history.push({
    type, text, by:'MJ Discord', ts:now, ...(itemId != null ? {itemId} : {})
  });
  for (const [index,op] of operations.entries()) {
    check(record(op) && typeof op.kind === 'string' && Object.hasOwn(fields,op.kind) &&
      Object.keys(op).every(key => key === 'kind' || fields[op.kind].includes(key)));
    const {kind,slot} = op;
    if (Object.hasOwn(stats,kind) || kind === 'xp') {
      const qty = op.qty;
      check(Number.isSafeInteger(qty) && qty !== 0 && Math.abs(qty) <= MAX_POINTS,
        'Vérifie la variation de points.');
      if (kind === 'xp') award(sheet,qty,definition,log);
      else {
        const stat = stats[kind];
        const {cur,max} = resource(sheet,stat);
        const next = Math.min(max,Math.max(0,cur + qty));
        sheet[stat+'Cur'] = next;
        if (next !== cur) log('stat', stat.toUpperCase()+' '+cur+' → '+next);
      }
      continue;
    }
    check(slot === undefined || slots.includes(slot), 'Emplacement inconnu.');
    const name = kind === 'unequip' && op.name === undefined ? undefined : itemName(op.name);
    if (kind === 'equip' || kind === 'unequip') {
      sheet.equipment ??= progression.normalizeEquipment({});
      check(record(sheet.equipment), 'Vérifie la tenue.');
    }
    if (kind === 'unequip') {
      log('item','Pièce retirée — '+unequip(sheet,name,slot,definition));
      continue;
    }
    sheet.inventory ??= [];
    check(Array.isArray(sheet.inventory) && sheet.inventory.length <= 500, 'Vérifie le sac.');
    const {qty = 1} = op;
    check(Number.isSafeInteger(qty) && qty > 0 && qty <= MAX_QTY, 'Quantité d’objets invalide.');
    let item = stock(sheet.inventory,name);
    if (kind === 'equip') {
      // The native weapon already belongs to the character. Removing the
      // null override restores it without creating an inventory copy.
      if (!item && slot==='weapon' && sheet.equipment.weapon===null &&
          name===(sheet.arme || definition.arme)) {
        delete sheet.equipment.weapon;
        log('item','Équipement — '+name);
        continue;
      }
      equip(sheet,item,slot);
      log('item','Équipement — '+item.name,item.id);
      continue;
    }
    if (kind === 'gain') {
      if (!item) {
        check(sheet.inventory.length < 500,'Le sac a atteint sa limite de 500 entrées.');
        const id = 'i_mj_'+createHash('sha256').update(JSON.stringify([sourceId,now,index,name])).digest('hex').slice(0,24);
        check(!sheet.inventory.some(i => i?.id === id), 'Vérifie l’identifiant du nouvel objet.');
        item = {id, name, category:category(name), qty:0};
        sheet.inventory.push(item);
      }
      check(Number.isSafeInteger(item.qty + qty), 'Quantité totale hors limites.');
      item.qty += qty;
    } else {
      check(item && item.qty >= qty, 'Quantité disponible insuffisante.');
      item.qty -= qty;
      if (!item.qty && sheet.equipment) {
        for (const key of slots) {
          const piece = sheet.equipment[key];
          const same = piece?.id != null && item.id != null ? item.id === piece.id :
            normalized(pieceName(piece)) === normalized(item.name);
          if (same) sheet.equipment[key] = null;
        }
      }
    }
    log('item',(kind === 'gain' ? 'Ajout' : 'Retrait')+' : '+qty+'× '+item.name,item.id);
  }
  sheet.history = sheet.history.slice(-200);
  if (xp) sheet.mjProfile = {...sheet.mjProfile, ...profile.build(sheet,serments)};
  return sheet;
}

module.exports = {applyGame, MAX_NAME, MAX_QTY, MAX_POINTS, MAX_OPS};
