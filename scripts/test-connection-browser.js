'use strict';
const assert=require('node:assert/strict');
const { engine, chromium, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp }=require('./helpers/local-app');
const fs=require('node:fs');
const path=require('node:path');

async function shot(page,name){
  if(!process.env.NP_TEST_OUTPUT) return;
  fs.mkdirSync(process.env.NP_TEST_OUTPUT,{recursive:true});
  await page.screenshot({path:path.join(process.env.NP_TEST_OUTPUT,name+'.png'),animations:'disabled'});
}
async function checkCookie(page,remember){
  const cookie=(await page.context().cookies()).find(c=>c.name==='np_session');
  assert.ok(cookie?.httpOnly);
  // WebKit on Windows does not expose the SameSite field reliably for loopback.
  // The actual Set-Cookie header is checked below on every engine.
  if(engine===chromium)assert.equal(cookie.sameSite,'Strict');
  if(remember) assert.ok(Math.abs(cookie.expires-Date.now()/1000-2592000)<90);
  else assert.ok(cookie.expires<=0);
}
async function openAccount(page){
  await page.locator('#hdr-profile').click();
  const account=page.locator('#profil.active');
  await account.getByRole('heading',{name:'Mon compte',exact:true}).waitFor();
  await account.getByRole('button',{name:'Se déconnecter',exact:true}).waitFor();
  await page.locator('#tog-session').waitFor();
}
async function main(){
  const app=await createLocalApp({httpPreview:true}),browser=await engine.launch();
  const errors=[];
  try {
    for(const remember of [false,true]){
      const p=await browser.newPage({viewport:{width:360,height:640},...touchOptions(),reducedMotion:'reduce'});
      p.setDefaultTimeout(11000);
      p.on('pageerror',err=>errors.push(err.message));
      // Attendre la fin de la requête de présence avant de détruire le document.
      // La fiche peut déjà être visible alors que cette écriture est en cours.
      const presence=()=>p.waitForResponse(r=>r.url().endsWith('/auth') && r.request().postDataJSON()?.action==='touch_last_seen');
      await p.route('https://**/*',route=>route.abort());
      await p.goto(app.origin);
      await p.locator('#db-loader').waitFor({state:'detached'});
      await p.locator('.np-nav-login').tap();
      await p.locator('#login-id').fill('Alice');
      await p.locator('#login-id').press('Enter');
      await p.locator('#login-pass:focus').waitFor();
      await p.locator('#login-pass').fill('Alice-audit-123!');
      if(remember) await p.locator('#login-remember-label').tap();
      let release,logins=0,interrupted=true,refuseToggle=false;
      const gate=new Promise(done=>{release=done;});
      await p.route('**/.netlify/functions/auth',async route=>{
        const action=route.request().postDataJSON().action;
        if(action==='login') logins++;
        if(action==='session_bundle' && interrupted){
          await gate;
          interrupted=false;
          return route.abort();
        }
        if(action==='self_set_remember' && refuseToggle)return route.fulfill({status:503,json:{ok:false}});
        await route.continue();
      });
      try{
        const login=p.waitForResponse(r=>r.url().endsWith('/auth') && r.request().postDataJSON().action==='login');
        await p.locator('#login-pass').press('Enter');
        const header=await (await login).headerValue('set-cookie');
        assert.ok(header.includes('SameSite=Strict') && header.includes('HttpOnly'));
        assert.equal(header.includes('Max-Age=2592000'),remember);
        await p.locator('#login-submit').getByText(/Chargement du compte/).waitFor();
        await p.keyboard.press('Enter');
        assert.equal(await p.locator('#login-submit').isDisabled(),true);
        assert.equal(await p.locator('#login-pass').inputValue(),'');
        assert.equal(await p.locator('#login-id').getAttribute('readonly')!==null,true);
        if(!remember) await shot(p,'connexion-attente');
      }finally{ release(); }
      await p.locator('#login-recovery:visible').waitFor();
      assert.equal(await p.locator('#s-app.active').count(),0);
      assert.equal(logins,1);
      if(!remember)await shot(p,'connexion-reprise');
      const accountReady=presence();
      await p.locator('#login-retry').tap();
      await p.locator('.au-intro').filter({hasText:'Alice'}).waitFor();
      assert.equal(await (await accountReady).finished(),null);
      assert.equal(logins,1);
      assert.equal(await p.isVisible('#login-transition-overlay.active'),false);
      await checkCookie(p,remember);
      await p.reload();
      await p.locator('.au-intro').waitFor();
      await checkCookie(p,remember);
      const redundant=[];
      p.on('request',request=>{
        if(!request.url().includes('/.netlify/functions/')) return;
        const data=request.postDataJSON();
        if(data?.action==='ping' || data?.checkOnly) redundant.push(data.action);
      });
      await openAccount(p);
      if(!remember){
        // Stay on the account beyond the 1.2 s startup timer. The other
        // branch exercises an immediate retry and reload instead.
        await p.waitForTimeout(1400);
        assert.deepEqual(redundant,[]);
      }
      const toggle=p.locator('#tog-session input');
      assert.equal(await toggle.isChecked(),remember);
      const switchTo=async desired=>{
        const response=p.waitForResponse(r=>r.url().endsWith('/auth') && r.request().postDataJSON()?.action==='self_set_remember');
        await p.locator('#tog-session').tap();
        await response;
        await p.locator('#tog-session input:enabled').waitFor({state:'attached'});
        assert.equal(await toggle.isChecked(),desired);
        await checkCookie(p,desired);
      };
      refuseToggle=true;
      await switchTo(remember);
      assert.equal(await p.locator('#np-api-status-banner.show.bad').count(),0);
      refuseToggle=false;
      await switchTo(!remember);
      assert.equal(await p.evaluate(()=>npApiHardening.state().online),true);
      assert.equal(await p.locator('#np-api-status-banner.show.bad').count(),0);
      const finalReady=presence();
      await p.reload();
      await p.locator('#s-app.active').waitFor();
      await p.locator('#db-loader').waitFor({state:'detached'});
      assert.equal(await (await finalReady).finished(),null);
      await checkCookie(p,!remember);
      assert.equal(await p.evaluate(()=>localStorage.getItem('np_session_flag')==='1'),!remember);
      await p.close();
      console.log('Connexion, double appui, reprise sans deuxième identification, préférence avant et après rechargement',remember);
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
  }finally{await browser.close();await app.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
