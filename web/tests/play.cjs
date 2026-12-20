// Run with npm run test:e2e. The local SQLite database is unique to this run.
// No fixture injects hidden state into the browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const {join,resolve} = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright-core');

const root = resolve(__dirname, '../..');
const engine = process.env.TELL_ENGINE || join(process.env.CARGO_TARGET_DIR || join(root,'target'),'release/table');
const chrome = process.env.CHROME || ['/usr/bin/google-chrome','/usr/bin/chromium'].find(f => fs.existsSync(f));
const failures = [];
const button = (p,name) => p.locator('[data-do="' + name + '"]');
const press = (p,name) => button(p,name).click();
const tab = (p,name) => p.locator('[data-tab="' + name + '"]').click();
const pick = (p,name) => p.locator('[data-kind="' + name + '"]').click();

async function openPage(browser, url) {
  const p = await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
  p.setDefaultTimeout(15000);
  p.on('pageerror',e => { console.error(e); failures.push(e.message); });
  p.on('request',req => {
    if (!req.url().startsWith(url) && !req.url().startsWith('data:') && !req.url().startsWith('blob:'+url))
      failures.push('External resource');
  });
  p.on('response',async r => {
    if (!r.url().endsWith('/api')) return;
    if (!r.ok()) failures.push('HTTP ' + r.status());
    const d = await r.json().catch(() => null);
    if (!d?.view) return;
    try {
      assert(!('room' in d || 'seed' in d));
      if (d.view.phase !== 'Revealed' || d.outcome?.sealed) {
        assert(!d.outcome || !('roots' in d.outcome || 'home' in d.outcome));
        assert(d.history.length === 0);
        assert(d.summary.every(s => !('presence_correct' in s || 'correct' in s)));
        assert(!JSON.stringify(d).match(/"(profile|seed|roots|decisions|draw|weights|spots)":/));
      }
    } catch (e) { failures.push(e.message); }
  });
  await p.goto(url);
  await p.waitForSelector('body[data-pack="glen"] #world').catch(async error => {
    console.error(await p.locator('#error').textContent());
    throw error;
  });
  assert.equal(await p.locator('#world .site').count(),19);
  return p;
}
async function send(p,op,fn) {
  const [response] = await Promise.all([
    p.waitForResponse(r => r.url().endsWith('/api') && r.request().postDataJSON().op === op),
    fn()
  ]);
  const data = await response.json();
  assert(!data.error,data.error);
  await p.locator('#head[data-step="' + data.at + '"]').waitFor();
  return data;
}
async function start(p,mode,scenario,seed,pack='valley') {
  await p.getByRole('button',{name:'New game and session settings'}).click();
  await p.locator('.experiments > summary').click();
  await p.selectOption('[name=pack]',pack);
  await p.selectOption('#mode',mode);
  if (mode !== 'campaign') await p.selectOption('#scenario',scenario);
  await p.locator('#new summary').click();
  await p.fill('[name=seed]',String(seed));
  const result = await send(p,'start',() => p.click('#new button'));
  await p.waitForSelector('dialog',{state:'hidden'});
  return result;
}
const command = (p,k) => send(p,'order',() => press(p,k));
async function vote(p) {
  await p.check('[name=present][value=no]');
  await p.locator('[name=calls]').first().selectOption('Natural');
  return send(p,'order',() => p.click('#ballot button'));
}

async function help(p) {
  await start(p,'solo','trail',4);
  await pick(p,'Close');
  const before = await p.locator('.preview').innerText();
  const requests = [];
  const track = req => { if (req.url().endsWith('/api')) requests.push(req.method()); };
  p.on('request',track);
  await press(p,'explain');
  assert.equal(await p.locator('#dialog-title').innerText(),'Close');
  assert.equal(await p.locator('dialog h1').count(),0);
  await p.locator('dialog').getByText('Why this risk?',{exact:true}).waitFor();
  await p.getByRole('searchbox').fill('examine a handled case');
  await p.locator('dialog .rule-search a[href="/actions/investigate/"]').waitFor();
  const [manual] = await Promise.all([p.waitForEvent('popup'),p.locator('dialog .read').click()]);
  try {
    await manual.waitForSelector('article');
    assert.equal(new URL(manual.url()).pathname,'/actions/close/');
    assert.equal(await manual.evaluate(() => sessionStorage.length),0);
    assert.equal(await manual.locator('article h1').innerText(),'Close');
    const lookups = [];
    manual.on('request',req => lookups.push(new URL(req.url()).pathname));
    await manual.locator('article a[href="/practice/"]').click();
    assert.equal(lookups.includes('/api'),false);
    assert.equal(lookups.includes('/okf/search.json'),false);
    const [practice] = await Promise.all([
      manual.waitForEvent('popup'),manual.getByText('Try this opening',{exact:false}).click()
    ]);
    try {
      await practice.waitForSelector('#cell-84');
      assert.equal(new URL(practice.url()).hash,'');
      assert.notEqual(await practice.evaluate(() => sessionStorage.getItem('tell-seat')),
        await p.evaluate(() => sessionStorage.getItem('tell-seat')));
      assert.match(await practice.locator('.preview').innerText(),/60% chance/);
      await pick(practice,'Close');
      for (const [site,risk] of [['72','10%'],['83','30%']]) {
        await practice.selectOption('#stage',site);
        assert.ok((await practice.locator('.preview').innerText()).includes(risk + ' injury risk'));
      }
      assert.equal(await practice.locator('#head').getAttribute('data-step'),'0');
    } finally { await practice.close(); }
    await manual.fill('#search','examine a handled case');
    await manual.waitForSelector('nav a[hidden]',{state:'attached'});
    assert.equal(lookups.filter(url=>url==='/okf/search.json').length,1);
    assert.equal(lookups.includes('/api'),false);
    assert.equal(await manual.locator('nav a:visible').innerText(),'Investigate');
    await manual.locator('nav a:visible').click();
    await manual.locator('article h1').getByText('Investigate').waitFor();
  } finally { await manual.close(); }
  await press(p,'dismiss');
  assert(await button(p,'explain').evaluate(el => el === document.activeElement));
  assert.equal(await p.locator('.preview').innerText(),before);
  await press(p,'help');
  await p.locator('dialog').getByText('First orders').waitFor();
  await p.keyboard.press('Escape');
  await p.waitForSelector('dialog',{state:'hidden'});
  p.off('request',track);
  assert.deepEqual(requests,[]);
}
async function retryFromDialog(p) {
  await press(p,'setup');
  await p.locator('.experiments > summary').click();
  const attempts = [];
  await p.route('**/api', async route => {
    attempts.push(route.request().postData());
    if (attempts.length <= 2) return route.abort();
    return route.continue();
  });
  try {
    await p.click('#new button');
    await p.locator('#dialog-error [data-do=retry]').click();
    await send(p,'start',() => p.locator('#dialog-error [data-do=retry]').click());
    await p.waitForSelector('dialog',{state:'hidden'});
    assert.equal(attempts.length,3);
    assert.equal(new Set(attempts).size,1);
    assert.ok(JSON.parse(attempts[0]).requestId);
  } finally { await p.unroute('**/api'); }
}
async function layout(p) {
  // The level-2 opening has the longest Close risk label on narrow screens.
  await start(p,'solo','trail',4);
  assert.match(await p.locator('[data-kind=Close]').innerText(),/10–30% risk/);
  assert.equal(await p.locator('.site').count(),127);
  for (const [width,height] of [[1440,900],[1280,720],[390,844],[320,640]]) {
    await p.setViewportSize({width,height});
    if(width===390)await p.locator('#sheet-toggle').tap();
    const {x,y,width:w,height:h} = await p.locator('[data-kind=Ranged]').boundingBox();
    assert(x>=0 && x+w<=width && y+h<=height && h>=44,'Response at ' + width);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await p.setViewportSize({width:390,height:844});
  await p.locator('#sheet-toggle').tap();
  await button(p,'zoom-in').tap();
  await button(p,'zoom-reset').tap();
  await p.locator('#cell-84').tap();
  await p.locator('#sheet-toggle').tap();
  const commit = await button(p,'commit').boundingBox();
  assert(commit.y + commit.height <= 844 && commit.height >= 44);
  await p.locator('#cell-84').focus();
  await p.keyboard.press('ArrowDown');
  assert.equal(await p.locator('#site').inputValue(),'85');
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('Enter');
  assert(await p.locator('#site').evaluate(el => el === document.activeElement));
  await press(p,'incidents');
  await press(p,'locate');
  await press(p,'journal');
  assert.match(await p.locator('#modal').innerText(),/Origin estimate/);
  const ax = await p.locator('body').ariaSnapshot();
  assert(!/Actual cause|What happened|Opponent was based|\bseed\b/i.test(ax));
  await p.keyboard.press('Escape');
  await press(p,'help');
  await p.locator('dialog .aids').uncheck();
  await p.keyboard.press('Escape');
  await press(p,'journal');
  assert(!/Origin estimate/.test(await p.locator('#modal').innerText()));
  await p.keyboard.press('Escape');
  await press(p,'help');
  await p.locator('dialog .aids').check();
  await p.keyboard.press('Escape');
  await tab(p,'agent');
  assert.equal(await p.locator('#panel .aids').count(),0);
  assert.match(await p.locator('.policy-note').innerText(),/weighs/i);
  await p.selectOption('#policy','saved');
  assert.match(await p.locator('.policy-note').innerText(),/free clues/i);
  const step = await send(p,'auto',() => press(p,'auto'));
  assert.equal(step.at,1);
  assert(!step.events[0].command.Investigate);
  await p.selectOption('#policy','mixed');
  await p.setViewportSize({width:1280,height:720});
}
async function quiet(p) {
  await start(p,'solo','quiet',20);
  assert.match(await p.locator('.preview').innerText(),/75%/);
  await pick(p,'Close');
  assert.match(await p.locator('.preview').innerText(),/injury risk/);
  // Drop the first successful response after commit. Retry must carry the same ID.
  const retries = [];
  let receipt;
  await p.route('**/api', async route => {
    retries.push(route.request().postData());
    if (retries.length !== 1) return route.continue();
    receipt = await (await route.fetch()).text();
    await route.abort();
  });
  await button(p,'commit').dblclick();
  await button(p,'retry').waitFor();
  assert.equal(retries.length,1);
  const [delivery] = await Promise.all([
    p.waitForResponse(r=>r.url().endsWith('/api')),
    press(p,'retry')
  ]);
  assert.equal(await delivery.text(),receipt);
  await p.waitForSelector('[data-kind=Investigate]');
  await p.unroute('**/api');
  assert(retries[0] && retries.length===2 && retries[0]===retries[1]);
  const result = await command(p,'commit');
  assert.equal(result.view.close,3);
  assert.equal(result.revision,2);
  assert(result.view.cases[0].clue);
  await pick(p,'Patrol');
  assert(await p.locator('[fill="url(#patrolled)"]').count()>0);
  await command(p,'commit');
  await command(p,'end');
  assert.match(await p.locator('#cell-84').getAttribute('aria-label'),/Hour 1/);
  await send(p,'view',() => p.reload());
  const dusk = await send(p,'advance',() => press(p,'advance'));
  assert.equal(dusk.view.phase,'Ballot');
  assert(!dusk.outcome);
  await p.check('[name=present][value=no]');
  await p.locator('[name=calls]').first().selectOption('Natural');
  await send(p,'share',() => press(p,'share'));
  await p.keyboard.press('Escape');
  assert(await p.isChecked('[name=present][value=no]'), 'Sharing must preserve an unfinished ballot');
  assert.equal(await p.locator('[name=calls]').first().inputValue(),'Natural');
  const report = await vote(p);
  assert(report.outcome.score.survived);
  await send(p,'unshare',() => press(p,'unshare'));
  await p.getByText('What happened').waitFor();
  const dawn = await send(p,'seek',() => press(p,'replay'));
  assert.equal(dawn.at,0);
  assert(await button(p,'commit').isDisabled());
  await send(p,'seek',() => p.locator('#scrub').press('ArrowRight'));
  const fork = await send(p,'branch',() => press(p,'branch'));
  assert.notEqual(fork.token,report.token);
  assert.equal(fork.revision,1);
  assert(!fork.outcome);
  assert(await button(p,'commit').isEnabled());
  await p.selectOption('#site','85');
  await pick(p,'Deploy');
  const sent = await command(p,'commit');
  assert.equal(sent.view.units[0].position.At,85);
  assert.match(await p.locator('.preview').innerText(),/endurance/);
  const seen = await command(p,'commit');
  assert.equal(seen.view.seen[85].hour,1);
  await p.locator('#cell-85').click();
  await pick(p,'Prevent');
  const protectedSite = await command(p,'commit');
  assert(protectedSite.view.barriers[85]);
  await tab(p,'crew');
  await pick(p,'Recall');
  await command(p,'commit');
  await command(p,'end');
  await tab(p,'crew');
  await pick(p,'Resupply');
  const refilled = await command(p,'commit');
  assert.equal(refilled.view.units[0].endurance,8);
}
async function flare(p) {
  const opening = await start(p,'solo','trail',10);
  assert.equal(opening.view.orders,4);
  assert.equal(opening.view.barriers_left,2);
  assert.equal(opening.view.spot_chance,35);
  assert.equal(opening.view.briefing.opening_chance,65);
  const orders = p.locator('#panel');
  assert.equal(await orders.locator('.site-details[open]').count(),0);
  assert.doesNotMatch(await orders.innerText(), /Opening estimate|Sensitivity|Opponent estimate/);
  await orders.locator('.site-details summary').click();
  assert.match(await orders.innerText(), /Sensitivity/);
  await press(p,'journal');
  assert.match(await p.locator('#modal').innerText(),/Opening flare · 65%/);
  await p.keyboard.press('Escape');
  await pick(p,'Close');
  const handled = await command(p,'commit');
  assert(!handled.view.cases[0].warning);
  await press(p,'journal');
  await p.locator('#modal [data-do=investigate]').click();
  assert.equal(await p.locator('#modal').isVisible(),false);
  assert.equal(await p.locator('#head').getAttribute('data-step'),'1');
  assert.match(await button(p,'commit').innerText(),/Investigate/);
  const report = await command(p,'commit');
  const {cell,due} = report.view.cases[0].warning;
  assert.equal(due,2);
  assert.equal(report.view.orders,2);
  assert(!report.canAdvance);
  assert.doesNotMatch(await orders.innerText(),/First impression|Investigation ·|Lead ·/);
  assert(!report.view.barriers[cell]);
  await orders.locator('[data-do=forecast][data-id="0"]').click();
  await p.locator('#modal [data-case="0"]:focus').waitFor();
  assert.match(await p.locator('#modal').innerText(),/65% risk/);
  await p.locator('#modal [data-do=protect]').click();
  assert.equal(await p.locator('#head').getAttribute('data-step'),'2');
  assert.equal(await p.inputValue('#site'),String(cell));
  const result = await command(p,'commit');
  assert(result.view.barriers[cell]);
  assert.equal(result.view.orders,1);
  assert.equal(result.view.barriers_left,1);
  await press(p,'journal');
  assert.match(await p.locator('#modal').innerText(),/protected by a barrier/i);
  await p.keyboard.press('Escape');
  await tab(p,'orders');
  await pick(p,'Patrol');
  const monitoring = await command(p,'commit');
  assert(monitoring.listening && !monitoring.canAdvance);
  const next = await command(p,'end');
  const reading = next.view.briefing.watch;
  assert.equal(reading.length,1);
  assert.equal(reading[0].hour,1);
  await press(p,'journal');
  const text = await p.locator('#modal').innerText();
  assert(text.includes(reading[0].heard ? 'Hour 1 · Signal' : 'Hour 1 · Quiet'));
  assert(text.includes('Signs alone'));
  await p.keyboard.press('Escape');
}
async function loss(p) {
  let data = await start(p,'solo','trail',0);
  while (data.view.phase === 'Playing') {
    data = await command(p,'end');
    if (data.view.phase === 'Playing' && data.view.crew.some(c => !c.fit)) {
      await tab(p,'crew');
      assert.match(await p.locator('#panel').innerText(),/Out/);
      await tab(p,'orders');
    }
  }
  assert(data.view.hour < 12);
  const report = await vote(p);
  assert(!report.outcome.score.survived);
  await p.getByText('Defeat',{exact:true}).waitFor();
}
async function coop(p,q) {
  await start(p,'coop','trail',1);
  const invite = await p.locator('.coop input').inputValue();
  await tab(p,'agent');
  await press(q,'setup');
  await q.locator('.experiments > summary').click();
  await q.fill('[name=invite]',invite);
  const second = await send(q,'join',() => q.click('#join button'));
  assert.equal(second.seat,1);
  await q.waitForSelector('dialog',{state:'hidden'});
  assert(await button(q,'commit').isDisabled());
  // Joining removes the invite without changing the order or the selected tab.
  await p.waitForSelector('.coop input',{state:'detached'});
  assert(await button(p,'auto').isVisible());
  const move = await send(p,'auto',() => press(p,'auto'));
  assert.equal(move.turn,1);
  await q.waitForSelector('#head[data-step="1"]');
  assert(await button(q,'end').isEnabled());
  await command(q,'end');
  await p.waitForSelector('#head[data-step="2"]');
  assert(await button(p,'end').isEnabled());
}
async function campaign(p, seed, days) {
  let d = await start(p,'campaign','trail',seed);
  for (let day=1;day<=days;day++) {
    // Accelerate uneventful orders through the same public endpoint as Agent.
    while (d.view.phase === 'Playing') {
      d = await p.evaluate(async ({token,revision}) => (await fetch('/api',{
        method:'POST', headers:{'content-type':'application/json'},
        body:JSON.stringify({op:'auto',policy:'mixed',token,revision,requestId:crypto.randomUUID()})
      })).json(),{token:d.token,revision:d.revision});
    }
    await send(p,'view',() => p.reload());
    d = await vote(p);
    if (day<days) {
      assert(d.outcome.sealed);
      await p.getByText(/stays sealed/).waitFor();
      d = await send(p,'next',() => press(p,'next'));
      assert.equal(d.day,day+1);
    }
  }
  assert.equal(d.summary.length,days);
  assert(!d.outcome.sealed);
  assert(d.outcome.spots.length > 0);
  assert.equal(d.history.length,days-1);
  if (days<3) {
    assert(!d.outcome.score.survived);
    assert.equal(d.outcome.score.settlements,3);
    assert.equal(await button(p,'next').count(),0);
  } else assert(d.outcome.score.survived);
  await p.getByText('What happened').waitFor();
  await p.locator('#panel details summary').first().click();
  assert.match(await p.locator('#panel details').first().innerText(),/No flare|Site occupied|Barrier stopped a flare|New front ignited/);
}

async function delegate(p) {
  const solo = await start(p,'solo','quiet',20);
  if (!process.env.TELL_PDP) {
    await tab(p,'agent');
    assert.equal(await button(p,'delegate').count(),0);
    return;
  }
  await pick(p,'Close');
  await command(p,'commit');
  await command(p,'end');
  await command(p,'end');
  await tab(p,'agent');
  const grant = await send(p,'delegate',() => press(p,'delegate'));
  const field = p.getByLabel('Private investigator token');
  await field.waitFor();
  assert.equal(await field.inputValue(),grant.delegateToken);
  assert.notEqual(grant.delegateToken,solo.token);
  assert.equal(await p.evaluate(() => JSON.stringify(sessionStorage).includes('investigator.')),false);
  await press(p,'dismiss');
  await field.waitFor({state:'detached'});
  const api = new URL('/api',p.url()).href;
  const order = {op:'order', token:grant.delegateToken, revision:grant.revision,
    command:{Investigate:0}, requestId:'browser-investigation'};
  const investigation = await p.request.post(api,{data:order});
  assert.equal(investigation.status(),200);
  const result = await investigation.json();
  assert.equal(result.revision,grant.revision+1);
  // The owner's board should pick up the agent's order without a reload.
  await p.locator('#head[data-step="' + result.revision + '"]').waitFor();
  // Hold a successful poll until after revocation. A stale grant must stay revoked.
  const polled=Promise.withResolvers(),release=Promise.withResolvers(),finished=Promise.withResolvers();
  await p.route('**/api',async route=>{
    if(route.request().postDataJSON().op!=='view')return route.continue();
    const response=await route.fetch();
    polled.resolve();
    await release.promise;
    await route.fulfill({response});
    finished.resolve();
  });
  try {
    await Promise.race([polled.promise,p.waitForTimeout(10000).then(()=>{throw Error('No background poll');})]);
    await send(p,'revoke',() => press(p,'revoke'));
  } finally {release.resolve();}
  await finished.promise;
  await p.unroute('**/api');
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await p.getByText('Investigator access revoked.').waitFor();
  const denied = await p.request.post(api,{data:order});
  const { revoked } = await import('@astrokjs/testing');
  revoked(await button(p,'delegate').count() !== 0 || await button(p,'revoke').count() !== 0,denied.ok());
  assert.equal(denied.status(),403);
  await press(p,'journal');
  await p.locator('.inspector > summary').click();
  const audit = await p.locator('.inspector').innerText();
  assert.match(audit,/Investigator grant · revoked/);
  assert.match(audit,/Investigation allowed · 1 left after this order/);
  assert.match(audit,/Policy [a-f0-9]{64}/);
  assert(!audit.includes(grant.delegateToken) && !audit.includes(solo.token));
  await p.getByRole('button',{name:'Close dialog'}).click();
}

async function foreground(p) {
  const game=await start(p,'solo','trail',4);
  await pick(p,'Close');
  await p.selectOption('#stage','83');
  const transition=type=>p.evaluate(type=>window.dispatchEvent(new PageTransitionEvent(type,{persisted:true})),type);
  await transition('pagehide');
  await send(p,'view',()=>transition('pageshow'));
  assert.equal(await p.locator('#stage').inputValue(),'83');
  await transition('pagehide');
  const api=new URL('/api',p.url()).href;
  const other=await p.request.post(api,{data:{op:'order',command:'EndHour',token:game.token,revision:0,requestId:'another-client-order'}});
  assert.equal(other.status(),200);
  await send(p,'view',()=>transition('pageshow'));
  await p.getByText('The revision or access changed.',{exact:false}).waitFor();
  assert.equal(await button(p,'commit').count(),0);
  if(!process.env.TELL_PDP)return;
  await tab(p,'agent');
  const grant=await send(p,'delegate',()=>press(p,'delegate'));
  await p.getByLabel('Private investigator token').waitFor();
  await transition('pagehide');
  const revoke=await p.request.post(api,{data:{op:'revoke',token:grant.token,revision:grant.revision,requestId:'another-client-revoke'}});
  assert.equal(revoke.status(),200);
  await send(p,'view',()=>transition('pageshow'));
  await p.getByText('Investigator access revoked.').waitFor();
  assert.equal(await p.getByLabel('Private investigator token').count(),0);
  assert.equal(await button(p,'delegate').count(),0);
  assert.equal((await p.request.post(api,{data:{op:'view',token:grant.delegateToken}})).status(),403);
}
async function historicalHelp(p) {
  await start(p,'solo','trail',4);
  await command(p,'end');
  await p.route('**/api',async route=>{
    if(route.request().postDataJSON().op!=='seek')return route.continue();
    const response=await route.fetch();
    const data=await response.json();
    assert.equal(data.rulesVersion,4);
    await route.fulfill({response,json:{...data,rulesVersion:2}});
  });
  try{
    await press(p,'journal');
    await send(p,'seek',()=>button(p,'seek').first().click());
    await p.keyboard.press('Escape');
    await press(p,'help');
    await p.getByText('Guidance is unavailable',{exact:false}).waitFor();
    assert.equal(await p.locator('dialog .rule').count(),0);
    await press(p,'dismiss');
    await send(p,'view',()=>button(p,'live').first().click());
  }finally{await p.unroute('**/api');}
}
async function staticGuide(url,browser) {
  const reader = await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:640}});
  const requests = [];
  reader.on('request',req => requests.push(new URL(req.url()).pathname));
  try {
    await reader.goto(url+'guide/');
    assert.equal(await reader.locator('#search').isVisible(),false);
    await reader.locator('nav a[href="/evidence/"]').click();
    await reader.getByText('Stale for rules v4').waitFor();
    assert.equal(await reader.locator('article section').count(),3);
    assert(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await reader.locator('nav a[href="/practice/"]').click();
    await reader.getByText('Try this opening',{exact:false}).waitFor();
    assert(!requests.includes('/api') && !requests.includes('/okf/search.json'));
  } finally { await reader.close(); }
}
async function training(p) {
  await p.getByRole('button',{name:'New game and session settings'}).click();
  assert.equal(await p.locator('#new').isVisible(), false);
  assert.equal(await p.locator('#join').isVisible(), false);
  assert.equal(await p.locator('.training a').count(), 3);
  await p.locator('.experiments > summary').click();
  const story = () => p.locator('#new .synopsis').innerText();
  for (const [scenario, phrase] of [['quiet','hat on the pole'], ['rescue','The crossing'],
      ['mystery','Rumours of revenge'], ['trail','apple shot']]) {
    await p.selectOption('#scenario',scenario);
    assert((await story()).includes(phrase));
  }
  await p.selectOption('[name=pack]','network');
  assert.match(await story(),/five gateways/);
  assert.doesNotMatch(await story(),/Gessler/);
  await p.selectOption('[name=pack]','glen');
  assert.match(await story(),/Guillaume Tell/);
  for (const [pack, count, height] of [['glen',19,216],['ridge',37,288]]) {
    const [day] = await Promise.all([
      p.context().waitForEvent('page'), p.locator('#modal a[href$="=' + pack + '"]').click()
    ]);
    try {
      day.setDefaultTimeout(10000);
      await day.locator('body[data-pack="' + pack + '"] #world').waitFor();
      assert.equal(await day.locator('#world .site').count(),count);
      assert.equal(await day.locator('#world').evaluate(el => el.viewBox.baseVal.height),height);
      if (pack === 'glen') {
        const click = (name) => day.locator('[data-do="'+name+'"]').first().click();
        const at = (step) => day.locator('#head[data-step="'+step+'"]').waitFor();
        const act = async (name, step) => { await click(name); await at(step); };
        const task = () => day.locator('#task').innerText();
        const note = () => day.locator('.watch-note').innerText();
        const panel = () => day.locator('#panel').innerText();
        assert.equal(await task(), 'The bell at Pine End');
        const trace = day.locator('#world .human-trace');
        assert.equal(await trace.count(),0);
        assert.match(await note(), /Guillaume Tell.*apple.*arson/s);
        assert.match(await panel(), /lead the valley watch.*five villages.*dusk/s);
        assert.doesNotMatch(await note(), /trace|weather signs|estimate/i);
        assert.equal(await day.locator('[data-tab]').count(),0);
        const routes = day.locator('[data-do=route]');
        assert.equal(await routes.count(),2);
        assert.match(await routes.first().innerText(),/Watchtower · C3/);
        assert.match(await routes.last().innerText(),/Pine End · E2/);
        await routes.last().click();
        assert.match(await note(), /council.*arsonist.*evidence/s);
        assert.match(await routes.last().innerText(),/20% injury/);
        await day.locator('#cell-9').click();
        assert.equal(await routes.first().getAttribute('aria-pressed'),'true');
        assert.match(await routes.first().innerText(),/0% injury/);
        await at(0);
        await act('lesson-order',1);
        assert.equal(await task(),'The fire is out');
        assert.deepEqual(await day.locator('#panel :is(a,button)').allTextContents(), ['Investigate the fire · 1 order']);
        assert.equal(await trace.count(),1);
        assert.match(await trace.locator('.trace-label').textContent(),/Human trace.*Pine Wood/s);
        assert.equal(await trace.locator('.trace-site').textContent(),'D3');
        assert.match(await day.locator('#world').getAttribute('aria-label'), /Human trace at Pine Wood/);
        assert.match(await panel(), /never deliberate.*Investigate the fire · 1 order/s);
        assert.match(await note(), /trace of human activity.*46% natural · 54% accidental/s);
        assert.doesNotMatch(await note(), /Weather signs/);
        await act('lesson-order',2);
        assert.equal(await task(),'Choose two of three');
        assert.match(await note(), /Weather signs.*three times.*72% natural · 28% accidental/s);
        assert.match(await panel(), /Millford.*hour 2.*65%.*North Gate.*High Fold/s);
        assert.match(await day.locator('#world').textContent(), /Millford65% risk/);
        assert.equal(await day.locator('#world .embers').count(),1);
        assert.equal(await day.locator('#world .case-mark').count(),1);
        assert.equal(await trace.count(),1);
        const left = async (count) => assert.match(await day.locator('.lesson-budget').innerText(), new RegExp(count+' of 4 orders left'));
        await left(2);
        assert.equal(await day.locator('.tasks button:enabled').count(),3);
        assert.equal(await day.locator('[data-do=end]').count(),0);
        const spend = async (index, step) => {
          await day.locator('.tasks button').nth(index).click();
          await at(step);
        };
        await spend(0,3);
        await left(1);
        assert.equal(await day.locator('#world .embers').count(),0);
        assert.match(await day.locator('#world .covered').textContent(), /MillfordBarrier/);
        assert.equal(await day.locator('.tasks button:enabled').count(),2);
        await spend(1,4);
        await left(0);
        assert.equal(await task(),'High Fold has no scout');
        assert.match(await panel(), /mill has a barrier.*patrol guards North Gate/s);
        assert.match(await note(), /arsonist could still be in the valley/);
        await act('try-again',2);
        await left(2);
        await spend(2,3);
        await spend(0,4);
        assert.equal(await task(),'North Gate has no patrol');
        assert.match(await panel(), /mill has a barrier.*scout is at High Fold/s);
        await act('try-again',2);
        await left(2);
        await spend(1,3);
        await spend(2,4);
        assert.equal(await task(),'Millford has no barrier');
        assert.match(await panel(), /end of hour 2/);
        await day.reload();
        await at(4);
        assert.equal(await task(),'Millford has no barrier');
        assert.match(await note(), /72% natural · 28% accidental/);
        await act('end',5);
        await day.locator('[data-tab=orders]').waitFor();
        assert.equal(await day.locator('.stats .pips .left').count(),4);
        assert.doesNotMatch(await day.locator('#cell-1').getAttribute('aria-label'), /Barrier/);
        assert.match(await day.locator('#cell-1').getAttribute('aria-label'), /A4 · Millford · Village/);
        const guide = () => day.locator('.follow-up').innerText();
        assert.match(await guide(), /Millford is out of sight.*three orders/s);
        assert.match(await day.locator('#world .village-pin.suggested').textContent(), /MillfordSend scout/);
        assert.equal(await day.locator('#map .watch-reading').count(),0);
        assert.equal(await day.locator('[data-do=commit]').count(),0);
        await day.getByRole('button',{name:/Open journal · Human trace · D3/}).press('Enter');
        await at(5);
        const journal = day.locator('#modal');
        assert.match(await journal.innerText(), /Weather signs.*71.59%/s);
        assert.match(await journal.innerText(), /three orders/i);
        assert.match(await journal.innerText(), /Hour 1 · Quiet/);
        await day.keyboard.press('Escape');
        await tab(day,'orders');
        const preview = async (label, verb, revision) => {
          await day.locator('#world .village-pin.suggested').click();
          await at(revision);
          assert.match(await guide(), /Preview only/);
          assert.equal(await day.locator('[data-do=commit]').innerText().then(s=>s.trim()),verb);
          assert.match(await day.locator('.site.selected').getAttribute('aria-label'),new RegExp(label));
          assert.equal(await day.locator('.stats .pips .left').count(),9-revision);
        };
        await preview('Millford','Deploy',5);
        await act('commit',6);
        assert.match(await guide(),/Is Millford still clear/);
        await day.reload();
        await at(6);
        assert.equal(await day.locator('#world .proposed').count(),5);
        await preview('Millford','Observe',6);
        await act('commit',7);
        assert.match(await guide(),/Millford is clear.*65%/s);
        await preview('Millford','Build barrier at A4',7);
        await act('commit',8);
        assert.match(await day.locator('#cell-1').getAttribute('aria-label'), /Barrier/);
        assert.equal(await day.locator('#world .proposed').count(),3);
        await preview('North Gate','Patrol',8);
        await act('commit',9);
        assert.match(await guide(),/watch is listening/);
        await act('end',10);
        assert.match(await guide(),/quiet watch.*56%/s);
        await click('full');
        await day.reload();
        await at(10);
        assert.equal(await day.locator('.follow-up').count(),0);
        assert.equal(await day.locator('.village-pin.suggested').count(),0);
        assert.equal(await day.locator('.stats .pips .left').count(),4);
      }
    } finally { await day.close(); }
  }
  await p.keyboard.press('Escape');
}

async function observer(p, guided, url) {
  const requests = [];
  guided.on('request', r => { if (r.method() === 'POST') requests.push(r.url()); });
  assert(await button(guided,'snapshot').isVisible(), 'The guided watch can export a snapshot');
  await press(guided,'snapshot');
  const [file] = await Promise.all([guided.waitForEvent('download'), press(guided,'download')]);
  const snapshot = JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
  await file.delete();
  assert.equal(snapshot.view.orders,4);
  assert.equal(snapshot.revision,0);
  assert.doesNotMatch(JSON.stringify(snapshot), /"(seed|room|token|seats|invite|journal|patrol|history|observerToken)":/);
  assert.deepEqual(requests,[]);
  await start(p,'solo','trail',1,'glen');
  await tab(p,'agent');
  const grant = await send(p,'share',() => press(p,'share'));
  assert.equal(await p.getByLabel('Private observer token').inputValue(),grant.observerToken);
  const read = () => fetch(url+'api',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({op:'view',token:grant.observerToken})});
  assert.deepEqual(await (await read()).json(),snapshot);
  await p.keyboard.press('Escape');
  const revoked = await send(p,'unshare',() => press(p,'unshare'));
  assert.equal(revoked.revision,0);
  assert.equal((await read()).status,403);
  assert(await button(guided,'journal').isVisible(), 'The current watch has a journal');
  await press(guided,'journal');
  const story = guided.locator('#modal');
  const navBox = () => guided.locator('#head .record-nav').boundingBox();
  const opening = await navBox();
  const journalNav = await story.locator('.record-nav').boundingBox();
  assert(Math.abs(opening.x - journalNav.x) < 2 && Math.abs(opening.y - journalNav.y) < 2,
    'Journal shares the map header');
  assert.equal(await story.getByRole('heading',{name:'Journal',exact:true}).count(),1);
  assert.equal(await guided.locator('[data-do=storyboard],[data-tab=cases],[data-do=history]').count(),0);
  assert.equal(await story.locator('#scrub').count(),1);
  assert.match(await story.innerText(),/Gessler/);
  assert.doesNotMatch(await story.innerText(),/Boot prints|Lightning/);
  await story.getByRole('button',{name:'Map',exact:true}).click();
  await guided.getByRole('button',{name:/Watchtower · C3/}).click();
  await press(guided,'lesson-order');
  await guided.locator('#head[data-step="1"]').waitFor();
  const prints = guided.locator('#world .human-trace');
  assert.equal(await prints.getAttribute('role'),'button');
  await prints.press('Enter');
  await story.locator('[data-case="0"]:focus').waitFor();
  assert.match(await story.innerText(),/Boot prints/);
  assert.doesNotMatch(await story.innerText(),/Lightning/);
  await guided.keyboard.press('Escape');
  await press(guided,'lesson-order');
  await guided.locator('#head[data-step="2"]').waitFor();
  await press(guided,'journal');
  assert.match(await story.innerText(),/Pine Wood.*Boot prints.*Weather signs.*Lightning/s);
  assert.doesNotMatch(await story.innerText(),/Close response/);
  assert.match(await story.innerText(),/45.65%.*71.59%/s);
  await story.getByLabel('Previous decision').click();
  await guided.locator('#head[data-step="1"]').waitFor();
  assert.doesNotMatch(await story.innerText(),/Lightning|71.59%/);
  assert.equal(await story.locator('[data-do=investigate]').count(),0);
  assert.equal(await guided.locator('.first-watch [data-do=lesson-order]').count(),0);
  assert(await guided.locator('#head [data-do=snapshot]').isDisabled());
  assert.equal(await guided.locator('.first-watch [data-do=live]').count(),1);
  await story.getByLabel('Next decision').click();
  await guided.locator('#head[data-step="2"]').waitFor();
  assert.equal(await guided.locator('.first-watch .tasks').count(),1,'Reading history preserves the guide');
  await story.getByRole('button',{name:/Follow evidence/}).click();
  await story.locator('[data-node="cause-0"]:focus').waitFor();
  const views = story.getByRole('group',{name:'Watch views'});
  const active = name => views.getByRole('button',{name,pressed:true});
  assert(await active('Journal').isVisible());
  assert(await views.evaluate(el => el.getBoundingClientRect().top >= 0),'View buttons stay visible after following a link');
  assert.match(await story.innerText(),/Lightning/);
  assert.match(await story.innerText(),/Challenges/);
  assert.match(await story.innerText(),/Close response.*3 orders left.*investigated.*2 orders left/is);
  await story.locator('[data-node="cause-0"] [data-do="story-link"]').first().click();
  assert(await story.locator('[data-node="clue-0"]').evaluate(el => el === document.activeElement));
  await story.locator('[data-node="cause-0"] [data-do="story-link"]').last().click();
  assert(await story.locator('[data-node="accusation"]').evaluate(el => el === document.activeElement));
  await story.locator('[data-node="clue-0"] [data-do="story-cell"]').click();
  assert.equal(await story.isVisible(),false);
  assert.equal(await guided.locator('#head').getAttribute('data-step'),'2');
  for (const [i, name] of [/Millford/, /North Gate/, /Start hour 2/].entries()) {
    await guided.getByRole('button',{name}).click();
    await guided.locator('#head[data-step="'+(i+3)+'"]').waitFor();
  }
  const later = await navBox();
  assert(Math.abs(opening.x - later.x) < 2 && Math.abs(opening.y - later.y) < 2);
  assert.equal(await guided.locator('[data-do=storyboard],[data-tab=cases],[data-do=history]').count(),0);
  await press(guided,'journal');
  assert.match(await story.innerText(),/Millford.*protected by a barrier/is);
  assert.match(await story.innerText(),/High Fold/);
  await story.getByLabel('Previous decision').click();
  await guided.locator('#head[data-step="4"]').waitFor();
  assert(await story.isVisible());
  assert.equal(await story.locator('[data-do=branch]').count(),1);
  await story.getByLabel('Next decision').click();
  await guided.locator('#head[data-step="5"]').waitFor();
  assert.equal(await story.locator('[data-do=branch]').count(),0);
  await guided.keyboard.press('Escape');
  assert.equal(await guided.locator('#head').getAttribute('data-step'),'5');
  assert.deepEqual(requests,[]);
}

async function run(url,browser) {
  await staticGuide(url,browser);
  const p = await openPage(browser,url);
  const learn = p.getByRole('link', {name:/Learn.*Guided first hour/});
  assert(await learn.isVisible());
  const [guided] = await Promise.all([p.context().waitForEvent('page'), learn.click()]);
  try {
    await guided.locator('.first-watch .routes').waitFor();
    assert.equal(await guided.locator('#world .site').count(),19);
    assert.equal(await guided.locator('[data-do=lesson-order]').isDisabled(),true);
    assert.equal(await guided.locator('#head').getAttribute('data-step'),'0');
    assert.equal(await p.locator('#head').getAttribute('data-step'),'0');
    await observer(p,guided,url);
  } finally { await guided.close(); }
  await training(p);
  await help(p);
  await retryFromDialog(p);
  await historicalHelp(p);
  await foreground(p);
  console.log('Astrok handbook, search and in-game explanations passed');
  await layout(p);
  console.log('Keyboard, accessibility and responsive layout passed');
  await quiet(p);
  await flare(p);
  await loss(p);
  console.log('Retry, debrief, replay, flare protection and early loss passed');
  for (const pack of ['glen','ridge','network','frontier','climate','wildfire','test-basin']) {
    await start(p,'solo','trail',0,pack);
    assert.equal(await p.locator('body').getAttribute('data-pack'),pack);
  }
  await campaign(p,0,2);
  await campaign(p,10,3);
  console.log('Pack selection and campaign passed');
  await delegate(p);
  const q = await openPage(browser,url);
  await coop(p,q);
  assert.deepEqual(failures,[]);
  console.log('Tell browser checks passed');
}

async function main() {
  assert(fs.existsSync(engine),'Build table --release or set TELL_ENGINE.');
  const tmp = fs.mkdtempSync(join(os.tmpdir(),'tell-ui-'));
  console.log('Temporary browser database in',tmp);
  const serve = spawn(process.execPath,['web/server.mjs','--port','0',
    '--db',join(tmp,'test.sqlite'),'--engine',resolve(engine),
    ...(process.env.TELL_PDP ? ['--pdp'] : [])], {cwd:root,stdio:['ignore','pipe','inherit']});
  let browser;
  try {
    const [ready] = await Promise.race([
      once(serve.stdout,'data'),
      once(serve,'exit').then(() => { throw Error('Could not start Tell'); })
    ]);
    browser = await chromium.launch({executablePath:chrome});
    await run(String(ready).trim().split(' ').at(-1),browser);
  } finally {
    await browser?.close();
    if (serve.exitCode === null && serve.signalCode === null) {
      serve.kill();
      await once(serve,'exit');
    }
    fs.rmSync(tmp,{recursive:true});
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
