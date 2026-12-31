'use strict';
// Browser → Compagnon session and functions → simulated Discord. Nothing leaves loopback.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');
const guildId = '123456789012345678', appId = '223456789012345678', channelId = '323456789012345678';
const member = '423456789012345678';
const channel = {id:channelId, guild_id:guildId, name:'annonces-test', type:5};
const messages = [];
async function fakeDiscord(url, options) {
  const routes = {
    '/users/@me': {id:appId,bot:true,username:'NP'},
    ['/guilds/'+guildId]: {id:guildId,name:'Campagne de test'},
    ['/guilds/'+guildId+'/channels']: [channel,{...channel,type:2,name:'vocal'}],
    ['/channels/'+channelId]: channel
  };
  const path = url.replace('https://discord.com/api/v10','');
  if (path === '/channels/'+channelId+'/messages') {
    const multipart = options.body instanceof FormData;
    const message = JSON.parse(multipart ? options.body.get('payload_json') : options.body);
    const file = multipart ? options.body.get('files[0]') : null;
    messages.push({message,file});
    return Response.json({id:'523456789012345678',author:{id:appId},channel_id:channelId});
  }
  assert.ok(routes[path]);
  return Response.json(routes[path]);
}

async function main() {
  const app = await createLocalApp({fetchImpl:fakeDiscord,httpPreview:true});
  Object.assign(app.env,{DISCORD_BOT_TOKEN:'test-only',DISCORD_APPLICATION_ID:appId,DISCORD_GUILD_ID:guildId});
  const browser = await chromium.launch();
  const url = app.origin + '/assets/annonces/index.html';
  const errors = [];
  try {
    for (const role of ['alice','mj','admin']) {
      const ctx = await browser.newContext();
      await ctx.addCookies([{name:'np_session', value:(await app.cookie(role)).slice('np_session='.length), url:app.origin, httpOnly:true}]);
      await ctx.route('**/*',route => route.request().url().startsWith(app.origin+'/') ? route.continue() : route.abort());
      ctx.setDefaultTimeout(7500);
      ctx.on('page',p => p.on('pageerror',err => errors.push(err.message)));
      const home = await ctx.newPage();
      if (role !== 'admin') {
        await home.goto(url);
        await home.getByText(/réservée aux administrateurs/).waitFor();
        assert.equal(await home.locator('main').isVisible(),false);
        if (role === 'mj') {
          await home.goto(app.origin+'/#panel-mj');
          await home.locator('.mj-open-dossiers').waitFor();
          assert.equal(await home.locator('.mj-horibot').count(),0);
        }
        await ctx.close();
        continue;
      }
      await home.goto(app.origin+'/#panel-mj');
      const [page] = await Promise.all([ctx.waitForEvent('page'),home.getByRole('link',{name:'NP · Annonces',exact:true}).click()]);
      await page.locator('main').waitFor();
      assert.equal(await page.url(),url);
      assert.equal(await page.title(),'NP · Annonces — Nuages Polaires');
      assert.match(await page.locator('.brand').innerText(),/NP · Annonces/);
      await page.getByText('Premiers pas',{exact:true}).first().waitFor();
      const dlg = page.getByRole('dialog');
      const publish = dlg.getByRole('button',{name:'Publier sur Discord'});
      const video = dlg.locator('input[type=file][accept="video/mp4"]');
      const channelList = dlg.getByRole('combobox',{name:'Salon de destination'});
      async function choose() {
        await page.locator('#review').click();
        await dlg.getByText('Salon de destination').waitFor();
        assert.equal(await channelList.locator('option').count(),2);
        assert.equal(await channelList.inputValue(),'');
        await channelList.selectOption(channelId);
        assert.equal(await video.inputValue(),'');
        const recipients = dlg.getByRole('combobox',{name:'Notifications'});
        assert.equal(await recipients.inputValue(),'');
        return recipients;
      }
      async function confirm() {
        await dlg.getByRole('button',{name:'Relire avant envoi'}).click();
      }
      async function finish() {
        await publish.click();
        await dlg.getByText('Annonce publiée').waitFor();
        await dlg.getByRole('button',{name:'Terminer'}).click();
      }
      await choose();
      assert.equal(await video.isDisabled(),true);
      await dlg.getByText(/choisis « Aucune »/).waitFor();
      await confirm();
      assert.equal(messages.length,0);
      await finish();
      assert.equal(messages.length,1);
      const first = messages[0];
      assert.deepEqual(first.message.allowed_mentions,{parse:[],users:[]});
      assert.equal(first.message.embeds[0].image.url,'attachment://visuel.png');
      assert.ok(first.file.size > 20000 && first.file.type === 'image/png');
      await page.setViewportSize({width:390,height:844});
      await page.locator('[data-model=rumeur]').click();
      assert.equal(await page.locator('#kind').textContent(),'RP');
      let mentions = await choose();
      await mentions.selectOption('all');
      await confirm();
      assert.equal(await publish.isDisabled(),true);
      await dlg.getByRole('checkbox').check();
      assert.equal(await publish.isEnabled(),true);
      await page.keyboard.press('Escape');
      assert.equal(messages.length,1);
      mentions = await choose();
      await mentions.selectOption('members');
      await dlg.getByRole('textbox').fill('bad');
      await confirm();
      await dlg.getByRole('alert').waitFor();
      await dlg.getByRole('textbox').fill('<@'+member+'>');
      await confirm();
      await finish();
      assert.equal(messages.length,2);
      assert.equal(messages[1].file.type,'image/jpeg');
      assert.deepEqual(messages[1].message.allowed_mentions,{parse:[],users:[member]});
      await page.locator('#none').click();
      await page.locator('#description').fill('@everyone <img src=x>');
      assert.equal(await page.locator('#viewDescription img').count(),0);
      await choose();
      await confirm();
      await finish();
      assert.equal(messages[2].file,null);
      assert.deepEqual(messages[2].message.allowed_mentions,{parse:[],users:[]});
      assert.equal(messages[2].message.content,undefined);
      assert.equal(await page.evaluate(()=>localStorage.getItem('horiNP:model')),null);
      // Simule seulement le transfert temporaire et la publication avec vidéo.
      const parts = [], posts = [];
      let interrupted = true;
      await page.route(app.origin+'/.netlify/functions/horibot',async route => {
        const body = route.request().postDataJSON();
        if (!body.video) return route.fallback();
        if (body.action === 'video-part') {
          parts.push(body);
          if (interrupted && body.index === 1)
            return route.fulfill({status:503,json:{ok:false,error:'Transfert interrompu.'}});
          return route.fulfill({json:{ok:true}});
        }
        posts.push(body);
        return route.fulfill({json:{ok:true,url:'https://discord.com/channels/'+guildId+'/'+channelId+'/523456789012345678'}});
      });
      await choose();
      assert.equal(await video.isEnabled(),true);
      for (const [mimeType,size] of [['video/mp4',0],['video/webm',32],['video/mp4',10 * 1024 * 1024 + 1]]) {
        await video.setInputFiles({name:'invalide.mp4',mimeType,buffer:Buffer.alloc(size)});
        await confirm();
        await dlg.getByRole('alert').waitFor();
      }
      await dlg.getByRole('button',{name:'Retirer la vidéo'}).click();
      assert.equal(await video.inputValue(),'');
      const fileName = 'Exemple-interne.mp4';
      const buffer = Buffer.alloc(8632504,17);
      buffer.write('ftypisom',4);
      buffer.write('fin',buffer.length-3);
      const meta = {sha256:createHash('sha256').update(buffer).digest('hex'),size:buffer.length};
      await video.setInputFiles({name:fileName,mimeType:'video/mp4',buffer});
      assert.equal(await dlg.evaluate(node=>node.scrollWidth<=node.clientWidth),true);
      await confirm();
      await dlg.getByText(/Exemple-interne.mp4 · 8,63 Mo/).waitFor();
      await dlg.getByText(/Nom sur Discord · teaser.mp4/).waitFor();
      await dlg.getByRole('button',{name:'Modifier'}).click();
      assert.equal(await video.evaluate(node => node.files[0].name),fileName);
      assert.equal(await channelList.inputValue(),channelId);
      await confirm();
      await dlg.getByText(/Exemple-interne.mp4/).waitFor();
      assert.equal(await dlg.evaluate(node=>node.scrollWidth<=node.clientWidth),true);
      assert.equal(parts.length,0);
      await publish.click();
      await dlg.getByText('Transfert interrompu.').waitFor();
      assert.equal(posts.length,0);
      assert.equal(messages.length,3);
      assert.deepEqual(parts.map(p=>p.index),[0,1]);
      interrupted = false;
      parts.length = 0;
      await finish();
      assert.deepEqual(parts.map(p=>p.index),[0,1,2]);
      const chunks = parts.map(p=>Buffer.from(p.data,'base64'));
      assert.deepEqual(chunks.map(p=>p.length),[3145728,3145728,buffer.length-6291456]);
      assert.ok(Buffer.concat(chunks).equals(buffer));
      for (const part of parts) assert.deepEqual(part.video,meta);
      assert.equal(posts.length,1);
      const [post] = posts;
      assert.equal(post.action,'publish');
      assert.deepEqual(post.video,meta);
      assert.equal(post.channelId,channelId);
      assert.equal(post.file,undefined);
      assert.equal(post.embed.image,undefined);
      assert.equal(post.everyone,false);
      assert.deepEqual(post.userIds,[]);
      assert.notEqual(post.nonce,messages[2].message.nonce);
      assert.ok(!JSON.stringify(post).includes(fileName));
      await ctx.clearCookies();
      await choose();
      await confirm();
      await publish.click();
      await dlg.getByText('Connecte-toi au Compagnon.').waitFor();
      assert.equal(messages.length,3);
      await ctx.close();
    }
    assert.deepEqual(app.errors,[]);
    assert.deepEqual(errors,[]);
    console.log('NP · Annonces, accès admin, session expirée, confirmation, PNG, JPEG, MP4, texte et mentions vérifiés. Discord simulé.');
  } finally { await browser.close(); await app.close(); }
}
main().catch(e=>{ console.error(e); process.exitCode = 1; });
