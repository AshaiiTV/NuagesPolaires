'use strict';

const { createLocalApp } = require('./helpers/local-app');
const { createDossierStore } = require('../netlify/functions/_shared/mj-dossiers');

// Uniquement dans la base éphémère. Le repère de démonstration passe par le
// même contrôle de liaison et de présence que les contributions de campagne.
async function seedAtlas(app, player) {
  const guildId = app.env.DISCORD_GUILD_ID = '830000000000000001';
  const discordId = '830000000000000002', channelId = '830000000000000003';
  const messages = createDossierStore({ sql:app.sql, guild:()=>guildId, readPlayers:()=>app.players });
  await messages.manage({action:'dossier_link', playerId:player.id, discordId}, 'admin');
  await messages.manage({action:'dossier_watch', enabled:true, channelId,
    channelName:'arbre-géant', cursor:'830000000000000100'}, 'admin');
  const messageId='830000000000000101';
  await messages.ingest(await messages.claimChannel(), {cursor:messageId, messages:[{
    playerId:player.id, discordId, messageId, createdAt:new Date().toISOString(),
    text:'*Je pose ma main sur le tronc de l’arbre géant.*'
  }]});
}

async function preview() {
  // The same handlers and isolated, in-memory database as the browser tests.
  const app = await createLocalApp({ httpPreview: true });
  try {
    const player = app.players.find(p => p.id === 'p_alice');
    Object.assign(player, {
      classe: 'Duelliste', branch: 'Branche A — L’Élan Tranchant',
      level: 4, xp: 105, xpMax: 120, pvCur: 32, pvMax: 48, epCur: 42, epMax: 68, emCur: 19, emMax: 26,
      statuts: [{ id:'blesse', desc:'Entorse à la cheville après une chute dans la neige.', source:'mj', posedAt:Date.now() }],
      inventory: [{ id: 'potion', name: 'Potion boréale', category: 'Consommable', qty: 3 }],
      history: [{ ts: Date.now() - 400000, type: 'item', text: 'Potion boréale reçue', by: 'Maître du jeu' }],
      journal: 'Nous avons franchi le col au crépuscule. La tempête a effacé les traces du groupe.'
    });
    await app.seed('players', app.players);
    await seedAtlas(app, player);
    const date = new Date();
    date.setDate(date.getDate() + 1);
    date.setHours(20, 30, 0, 0);
    await app.seed('events', [{
      id: 'preview', nom: 'Expédition du navigateur', type: 'exploration', date: date.getTime(),
      max: 3, inscrits: [], desc: 'Rendez-vous au camp.', createdBy: 'Admin'
    }]);
    console.log('Nuages Polaires · aperçu local sur ' + app.origin);
    console.log('Comptes fictifs · Alice / Alice-audit-123! · Maitre / Maitre-audit-123! · Admin / Admin-audit-123!');
    console.log('Ctrl+C arrête le serveur et efface les données de démonstration.');
    process.once('SIGINT', () => app.close());
    process.once('SIGTERM', () => app.close());
  } catch (error) {
    await app.close();
    throw error;
  }
}

preview().catch(error => { console.error(error); process.exitCode = 1; });
