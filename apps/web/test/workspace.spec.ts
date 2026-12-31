import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { transpileModule, ModuleKind, ScriptTarget } from 'typescript';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { hashPassword, hashToken, newToken } from '../../api/src/auth/security';
const url = new URL(process.env.DATABASE_URL ?? '');
if (!/^groupos_test_[a-f0-9]{32}$/.test(process.env.GROUPOS_TEST_DATABASE ?? '') || url.pathname !== `/${process.env.GROUPOS_TEST_DATABASE}`) throw new Error('Use disposable dashboard runner');
const db = new PrismaClient();
test.afterAll(async () => db.$disconnect());
async function fixture(page: Page) {
  const email = `${randomUUID()}@example.test`; const password = 'Synthetic workspace password 123!';
  const user = await db.user.create({ data: { email, name: 'Workspace Organizer', passwordHash: await hashPassword(password) } });
  const headers = { Origin: `http://localhost:${process.env.GROUPOS_TEST_WEB_PORT ?? 3000}`, 'X-GroupOS-Request': '1' };
  const post = async (path: string, data: unknown) => { const response = await page.request.post(`/api/v1${path}`, { headers, data }); expect(response.ok()).toBe(true); return response.json(); };
  // Isolate workspace fixtures from the shared IP login budget. Existing browser
  // login/signup assertions and API rate-limit tests remain unchanged. All workspace
  // requests still pass through real database-backed authorization and CSRF checks.
  const token = newToken(); const expiresAt = new Date(Date.now() + 3600000);
  await db.authSession.create({data:{userId:user.id,tokenHash:hashToken(token),authVersion:user.authVersion,expiresAt}});
  await page.context().addCookies([{name:'groupos_session',value:token,url:`http://localhost:${process.env.GROUPOS_TEST_WEB_PORT ?? 3000}`,httpOnly:true,sameSite:'Strict',secure:false,expires:expiresAt.getTime()/1000}]);
  const { event } = await post('/events', { title: 'Workspace outing', description: 'Synthetic plans together.', status: 'OPEN', timeZone: 'America/Chicago' });
  await page.goto(`/dashboard?event=${event.id}`);
  await expect(page.getByRole('heading', { name: event.title, exact: true })).toBeVisible();
  return { event, email, post };
}
const navigation = (page: Page) => page.getByRole('navigation', {name:'Event sections',exact:true});
async function section(page: Page, name: string) { await navigation(page).getByRole('button',{name,exact:true}).click(); }
async function shot(page: Page, name: string) {
  await expect(page.getByLabel('Invitation link',{exact:true})).toHaveCount(0);
  for(const width of [390,1440]) { await page.setViewportSize({width,height:900}); await page.screenshot({path:`.local/ux003/after-${name}-${width}.png`,fullPage:true}); }
}

test('workspace navigation, event-wide counts, review focus and secret-free visual states', async ({page}) => {
  const f=await fixture(page);
  await expect(navigation(page).getByRole('button',{name:'Overview',exact:true})).toHaveAttribute('aria-pressed','true');
  await shot(page,'empty');
  for(let i=0;i<21;i++) await f.post(`/events/${f.event.id}/invitations`,{displayName:`Synthetic guest ${i}`});
  await page.getByRole('button',{name:'Refresh event',exact:true}).click();
  await expect(page.getByText('0 of 21 responded',{exact:true})).toBeVisible(); await shot(page,'overview');
  await section(page,'People'); await expect(page.getByRole('region',{name:'Group summary'})).toContainText('21');
  await expect(page.getByRole('button',{name:'Response history',exact:true})).toHaveCount(20); await shot(page,'people');
  await page.getByRole('button',{name:'Response history',exact:true}).first().click(); await shot(page,'participant-management');
  await section(page,'Decisions'); await shot(page,'decisions-empty');
  await f.post(`/events/${f.event.id}/polls`,{kind:'ACTIVITY',question:'A synthetic decision?',options:[{label:'A walk'},{label:'Museum'}]});
  await page.getByRole('button',{name:'Refresh polls',exact:true}).click(); await expect(page.getByText('0 of 21 responded',{exact:true})).toBeVisible(); await shot(page,'poll-results');
  await section(page,'Action Center'); const center=page.getByRole('region',{name:'Coordination Action Center'});
  await expect(center.getByRole('article',{name:'Awaiting RSVPs'})).toBeVisible(); await shot(page,'action-center');
  await center.getByRole('article',{name:'Awaiting RSVPs'}).getByRole('button').click();
  await expect(navigation(page).getByRole('button',{name:'People',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('heading',{name:'Your group',exact:true})).toBeFocused();
  await section(page,'Action Center'); await page.getByRole('button',{name:'Generate recommendations',exact:true}).click();
  await expect(page.getByText('Local deterministic test output — not live AI').first()).toBeVisible(); await shot(page,'recommendations');
  await page.getByRole('button',{name:'All events'}).click(); await shot(page,'my-events');
});

test('invitation same-tick duplicates, retained secret, section exit and authoritative ambiguity recovery', async ({page}) => {
  const f=await fixture(page); await section(page,'People'); await page.getByLabel('Participant name').fill('One guest');
  let posts=0; let release!:()=>void; let entered!:()=>void; const gate=new Promise<void>(r=>release=r); const ready=new Promise<void>(r=>entered=r);
  await page.route(`**/events/${f.event.id}/invitations`, async route=>{ if(route.request().method()!=='POST') return route.continue(); posts++; entered(); await gate; await route.continue(); });
  const form=page.locator('form').filter({has:page.getByLabel('Participant name')});
  await form.evaluate(el=>{el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));}); await ready;
  await expect(navigation(page).getByRole('button',{name:'Decisions',exact:true})).toBeDisabled(); release();
  await expect(page.getByLabel('Invitation link',{exact:true})).toBeVisible(); expect(posts).toBe(1);
  expect(await db.participant.count({where:{eventId:f.event.id}})).toBe(1); await section(page,'Decisions'); await expect(page.getByLabel('Invitation link',{exact:true})).toHaveCount(0);
  await section(page,'People'); await page.unroute(`**/events/${f.event.id}/invitations`);
  await page.route(`**/events/${f.event.id}/invitations`,async route=>{if(route.request().method()!=='POST')return route.continue();posts++;await route.fetch();await route.abort();});
  await page.getByLabel('Participant name').fill('Uncertain guest'); await page.getByRole('button',{name:'Generate invitation',exact:true}).click();
  await expect(page.getByText(/The update outcome is uncertain/)).toBeVisible(); await expect(page.getByRole('button',{name:'Generate invitation',exact:true})).toBeDisabled();
  expect(await db.participant.count({where:{eventId:f.event.id}})).toBe(2); await expect(page.getByLabel('Participant name')).toHaveValue('Uncertain guest');
  await page.unroute(`**/events/${f.event.id}/invitations`); await page.getByRole('button',{name:'Reconcile server state and discard local edits'}).click();
  await expect(navigation(page).getByRole('button',{name:'Overview',exact:true})).toHaveAttribute('aria-pressed','true'); await section(page,'People');
  await expect(page.getByRole('heading',{name:'Uncertain guest',exact:true})).toBeVisible();expect(posts).toBe(2);expect(await db.participant.count({where:{eventId:f.event.id}})).toBe(2);
});

test('unfinished edits block navigation and refresh until explicit discard', async ({page})=>{
  await fixture(page); await page.getByRole('button',{name:'Edit event',exact:true}).click(); await page.getByLabel('Event title').fill('Unsaved title');
  await page.getByRole('link',{name:'My events',exact:true}).click(); await expect(page.getByLabel('Event title')).toHaveValue('Unsaved title');
  await expect(page.getByRole('button',{name:'Refresh event',exact:true})).toBeDisabled(); await page.getByRole('button',{name:'Discard edits',exact:true}).click();
  await section(page,'Decisions'); await page.getByRole('button',{name:'Create poll',exact:true}).click(); await page.getByLabel('Poll question').fill('Unsaved decision');
  await expect(navigation(page).getByRole('button',{name:'People',exact:true})).toBeDisabled(); await page.getByRole('button',{name:'Refresh polls',exact:true}).click(); await expect(page.getByLabel('Poll question')).toHaveValue('Unsaved decision');
  await page.getByRole('button',{name:'Discard poll edits',exact:true}).click(); await section(page,'People'); await expect(page.getByRole('heading',{name:'Your group',exact:true})).toBeVisible();
});

test('late poll results cannot restore a departed section and failures remove actions', async ({page})=>{
  const f=await fixture(page); const {poll}=await f.post(`/events/${f.event.id}/polls`,{kind:'ACTIVITY',question:'Delayed poll',options:[{label:'One'},{label:'Two'}]});
  let release!:()=>void; let entered!:()=>void; const gate=new Promise<void>(r=>release=r);const ready=new Promise<void>(r=>entered=r);
  await page.route(`**/polls/${poll.id}/results`,async route=>{const response=await route.fetch();entered();await gate;await route.fulfill({response});});
  await section(page,'Decisions');await ready;await expect(page.getByRole('button',{name:'Edit poll',exact:true})).toHaveCount(0);await section(page,'People');release();
  await expect(page.getByRole('heading',{name:'Your group',exact:true})).toBeVisible();await expect(page.getByRole('article',{name:'Delayed poll'})).toHaveCount(0);
  await page.unroute(`**/polls/${poll.id}/results`);await page.route(`**/polls/${poll.id}/results`,r=>r.abort());await section(page,'Decisions');
  await expect(page.getByText('Unable to reach GroupOS. Check your connection and refresh.',{exact:true})).toBeVisible(); await expect(page.getByRole('button',{name:'Close poll',exact:true})).toHaveCount(0); await shot(page,'error');
});

test('observed session expiry clears every workspace section including unfinished forms', async ({page})=>{
  for(const name of ['Overview','People','Decisions','Action Center']) {
    const f=await fixture(page); if(name!=='Overview')await section(page,name);
    await db.authSession.updateMany({where:{user:{email:f.email}},data:{expiresAt:new Date(0)}});
    await page.getByRole('button',{name:'Refresh event',exact:true}).click();await expect(page.getByRole('heading',{name:'Sign in to continue'})).toBeVisible();await expect(page.getByRole('heading',{name:f.event.title,exact:true})).toHaveCount(0);
  }
});

test('workspace long content and controls reflow at seven widths and 200 percent scaling', async ({page})=>{
  const f=await fixture(page);await db.event.update({where:{id:f.event.id},data:{title:'LongEvent'.repeat(22)}});await f.post(`/events/${f.event.id}/invitations`,{displayName:'Guest'.repeat(24)});await f.post(`/events/${f.event.id}/polls`,{kind:'ACTIVITY',question:'Question'.repeat(35),options:[{label:'Option'.repeat(32)},{label:'Two'}]});
  await db.recommendation.create({data:{eventId:f.event.id,source:'RULE',summary:'Planning'.repeat(40),rationale:'Synthetic long recommendation content. '.repeat(30),messageDraft:'A synthetic message preview. '.repeat(30)}});
  await page.getByRole('button',{name:'Refresh event',exact:true}).click();await expect(page.getByRole('heading',{name:'LongEvent'.repeat(22)})).toBeVisible();
  for(const name of ['Overview','People','Decisions','Action Center']) {
    if(name!=='Overview')await section(page,name);
    for(const width of [320,375,390,430,768,1024,1440]) {await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name} at ${width}`).toBe(true);
      for(const el of await page.locator('button:visible, input:visible, select:visible, nav a:visible').all()){const box=await el.boundingBox();expect(box!.height).toBeGreaterThanOrEqual(44);expect(box!.width).toBeGreaterThanOrEqual(44);expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(width+1);}
      await page.screenshot({path:`.local/ux003/width-${width}-${name}.png`,fullPage:true});
    }
  }
  await page.setViewportSize({width:768,height:900});await page.evaluate(()=>{document.body.style.zoom='2';});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'.local/ux003/zoom.png',fullPage:true});
});

test('a superseded result read cannot replace the newer authoritative poll result', async ({page})=>{
  const f=await fixture(page);const {poll}=await f.post(`/events/${f.event.id}/polls`,{kind:'ACTIVITY',question:'Original result',options:[{label:'One'},{label:'Two'}]});
  await page.evaluate(()=>{
    const original=window.fetch.bind(window);const state={held:false,delivered:false,release:()=>{}};const gate=new Promise<void>(resolve=>state.release=resolve);
    (window as typeof window & {resultGate:typeof state}).resultGate=state;
    window.fetch=async(...args)=>{const response=await original(...args);if(String(args[0]).endsWith('/results')&&!state.held){state.held=true;await gate;state.delivered=true;window.fetch=original;}return response;};
  });
  await section(page,'Decisions');await page.waitForFunction(()=>(window as typeof window & {resultGate:{held:boolean}}).resultGate.held);
  await db.poll.update({where:{id:poll.id},data:{question:'New authoritative result',version:{increment:1}}});
  await page.getByRole('button',{name:'Retry results',exact:true}).click();await expect(page.getByRole('article',{name:'New authoritative result',exact:true})).toBeVisible();
  await page.evaluate(()=>(window as typeof window & {resultGate:{release:()=>void}}).resultGate.release());await page.waitForFunction(()=>(window as typeof window & {resultGate:{delivered:boolean}}).resultGate.delivered);
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));await expect(page.getByRole('article',{name:'Original result',exact:true})).toHaveCount(0);await expect(page.getByRole('article',{name:'New authoritative result',exact:true})).toBeVisible();
});

test('reconciliation read failure stays locked and session expiry overrides recovery', async ({page})=>{
  const f=await fixture(page);await section(page,'People');const path=`**/events/${f.event.id}/invitations`;
  await page.route(path,r=>r.request().method()==='POST'?r.fulfill({status:503,json:{error:'Synthetic uncertain delivery'}}):r.continue());
  await page.getByLabel('Participant name').fill('Do not repeat');await page.getByRole('button',{name:'Generate invitation',exact:true}).click();await expect(page.getByText(/The update outcome is uncertain/)).toBeVisible();
  await page.unroute(path);await page.route(path,r=>r.abort());await page.getByRole('button',{name:'Reconcile server state and discard local edits'}).click();await expect(page.getByText(/Reconciliation failed/)).toBeVisible();await expect(page.getByRole('button',{name:'Generate invitation',exact:true})).toBeDisabled();
  await page.unroute(path);await db.authSession.updateMany({where:{user:{email:f.email}},data:{expiresAt:new Date(0)}});await page.getByRole('button',{name:'Reconcile server state and discard local edits'}).click();await expect(page.getByRole('heading',{name:'Sign in to continue'})).toBeVisible();await expect(page.getByLabel('Participant name')).toHaveCount(0);expect(await db.participant.count({where:{eventId:f.event.id}})).toBe(0);
});

test('successful issuance with an unreadable receipt is confirmed and never automatically repeated', async ({page})=>{
  const f=await fixture(page);await section(page,'People');let posts=0;
  await page.route(`**/events/${f.event.id}/invitations`,async route=>{if(route.request().method()!=='POST')return route.continue();posts++;const response=await route.fetch();expect(response.status()).toBe(201);await route.fulfill({status:201,contentType:'application/json',body:'{'});});
  await page.getByLabel('Participant name').fill('Confirmed without receipt');await page.getByRole('button',{name:'Generate invitation',exact:true}).click();await expect(page.getByText(/The server confirmed success/)).toBeVisible();await expect(page.getByText(/The update outcome is uncertain/)).toHaveCount(0);await expect(page.getByLabel('Invitation link',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Reconcile server state and discard local edits'}).click();await expect(navigation(page).getByRole('button',{name:'Overview',exact:true})).toHaveAttribute('aria-pressed','true');await section(page,'People');await expect(page.getByRole('heading',{name:'Confirmed without receipt',exact:true})).toBeVisible();expect(posts).toBe(1);expect(await db.participant.count({where:{eventId:f.event.id}})).toBe(1);
});

test('invitation secret timeout, visibility and failed metadata clear access to the receipt', async ({page})=>{
  const f=await fixture(page);await page.clock.install();await section(page,'People');await page.getByLabel('Participant name').fill('Private receipt guest');await page.getByRole('button',{name:'Generate invitation',exact:true}).click();
  await expect(page.getByLabel('Invitation link',{exact:true})).toBeVisible();
  await page.clock.fastForward(120001);await expect(page.getByLabel('Invitation link',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Reissue for Private receipt guest',exact:true}).click();await page.getByRole('button',{name:'Confirm reissue for private receipt guest',exact:true}).click();await expect(page.getByLabel('Invitation link',{exact:true})).toBeVisible();
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});await expect(page.getByLabel('Invitation link',{exact:true})).toHaveCount(0);
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});});
  await page.getByRole('button',{name:'Reissue for Private receipt guest',exact:true}).click();await page.getByRole('button',{name:'Confirm reissue for private receipt guest',exact:true}).click();await expect(page.getByLabel('Invitation link',{exact:true})).toBeVisible();
  await page.route(`**/events/${f.event.id}/invitations`,r=>r.abort());await page.getByRole('button',{name:'Refresh people',exact:true}).click();await expect(page.getByLabel('Invitation link',{exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Generate invitation',exact:true})).toBeDisabled();
  expect(await db.participant.count({where:{eventId:f.event.id}})).toBe(1);expect(await db.invitationToken.count({where:{eventId:f.event.id}})).toBe(3);
});

test('same-tick event creation and poll creation produce one persisted record each', async ({page})=>{
  const f=await fixture(page);await page.getByRole('button',{name:'All events'}).click();await page.getByRole('button',{name:'Create event',exact:true}).click();await page.getByLabel('Event title').fill('One new event');
  const submitTwice=async(name:string)=>page.getByRole('form',{name,exact:true}).evaluate(el=>{el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});
  await submitTwice('Create event');await expect(page.getByRole('heading',{name:'One new event',exact:true})).toBeVisible();
  expect(await db.event.count({where:{organizerId:f.event.organizerId,title:'One new event'}})).toBe(1);
  await section(page,'Decisions');await page.getByRole('button',{name:'Create poll',exact:true}).click();await page.getByLabel('Poll question').fill('One new poll');for(const [i,label] of ['First','Second'].entries())await page.getByRole('group',{name:`Option ${i+1}`,exact:true}).getByLabel('Label',{exact:true}).fill(label);
  await submitTwice('Create poll');await expect(page.getByRole('article',{name:'One new poll',exact:true})).toBeVisible();
  const eventId=new URL(page.url()).searchParams.get('event')!;expect(await db.poll.count({where:{eventId}})).toBe(1);
  let release!:()=>void;let entered!:()=>void;const gate=new Promise<void>(r=>release=r);const ready=new Promise<void>(r=>entered=r);
  await page.route(`**/events/${eventId}/polls?*`,async route=>{entered();await gate;await route.continue();});await page.getByRole('button',{name:'Refresh polls',exact:true}).click();await ready;await expect(page.getByRole('button',{name:'Edit poll',exact:true})).toHaveCount(0);await shot(page,'loading');release();
});


test('separate mounted drafts cannot save over each other', async ({page})=>{
  const f=await fixture(page);await section(page,'People');await page.getByRole('button',{name:'Edit event',exact:true}).click();
  await page.getByLabel('Event title').fill('Must not discard participant draft');await page.getByLabel('Participant name').fill('Keep this unfinished participant');
  await page.getByRole('button',{name:'Save event',exact:true}).click();
  await expect(page.getByLabel('Participant name')).toHaveValue('Keep this unfinished participant');
  await expect(page.getByText('Finish or discard the other form before saving this update.',{exact:true})).toBeVisible();
  expect((await db.event.findUniqueOrThrow({where:{id:f.event.id}})).title).toBe('Workspace outing');
  await page.getByRole('button',{name:'Discard participant edits',exact:true}).click();await page.getByRole('button',{name:'Save event',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Must not discard participant draft',exact:true})).toBeVisible();
});


test('invalid JSON event creation receipt preserves confirmed success and one persisted event', async ({page})=>{
  const f=await fixture(page);await page.getByRole('button',{name:'All events'}).click();let posts=0;let created='';
  await page.route('**/api/v1/events',async r=>{if(r.request().method()!=='POST')return r.continue();posts++;const response=await r.fetch();expect(response.status()).toBe(201);created=(await response.json()).event.id;await r.fulfill({response,json:{event:{id:created}}});});
  await page.getByRole('button',{name:'Create event',exact:true}).click();await page.getByLabel('Event title').fill('Receipt validation outing');await page.getByRole('button',{name:'Save event',exact:true}).click();
  await expect(page.getByText(/The server confirmed success/)).toBeVisible();await expect(page.getByText(/The update outcome is uncertain/)).toHaveCount(0);await expect(page.getByRole('button',{name:'Save event',exact:true})).toBeDisabled();
  expect(await db.event.count({where:{organizerId:f.event.organizerId,title:'Receipt validation outing'}})).toBe(1);
  await page.route(`**/api/v1/events/${created}`,r=>r.fulfill({json:{event:{id:created}}}));await page.getByRole('button',{name:'Reconcile server state and discard local edits'}).click();await expect(page.getByText(/Reconciliation failed/)).toBeVisible();await expect(page.getByRole('button',{name:'Save event',exact:true})).toBeDisabled();await shot(page,'invalid-receipt');
  await page.unroute(`**/api/v1/events/${created}`);await page.getByRole('button',{name:'Reconcile server state and discard local edits'}).click();await expect(page.getByRole('heading',{name:'My events',exact:true})).toBeVisible();expect(posts).toBe(1);
});

test('mismatched event edit receipt cannot replace the selected event', async ({page})=>{
  const f=await fixture(page);let writes=0;
  await page.route(`**/api/v1/events/${f.event.id}`,async r=>{if(r.request().method()!=='PATCH')return r.continue();writes++;const response=await r.fetch();expect(response.ok()).toBe(true);const data=await response.json();data.event.id=randomUUID();await r.fulfill({response,json:data});});
  await page.getByRole('button',{name:'Edit event',exact:true}).click();await page.getByLabel('Event title').fill('Edited once');await page.getByRole('button',{name:'Save event',exact:true}).click();await expect(page.getByText(/The server confirmed success/)).toBeVisible();
  expect((await db.event.findUniqueOrThrow({where:{id:f.event.id}})).title).toBe('Edited once');await page.getByRole('button',{name:'Reconcile server state and discard local edits'}).click();await expect(page.getByRole('heading',{name:'Edited once',exact:true})).toBeVisible();expect(writes).toBe(1);
});

test('invalid invitation receipts never expose a secret or repeat persisted issuance', async ({page})=>{
  const f=await fixture(page);await section(page,'People');let posts=0;let participant='';
  await page.route(`**/api/v1/events/${f.event.id}/invitations`,async r=>{
    if(r.request().method()!=='POST')return r.continue();posts++;const response=await r.fetch();expect(response.status()).toBe(201);const data=await response.json();participant=data.invitation.participantId;
    if(posts===1)delete data.invitation.expiresAt;
    if(posts===2)data.invitation.participantId=randomUUID();
    if(posts===3)data.invitationUrl='https://untrusted.example.test/invite#event='+f.event.id+'&token=invalid';
    await r.fulfill({response,json:data});
  });
  await page.getByLabel('Participant name').fill('Validated receipt guest');await page.getByRole('button',{name:'Generate invitation',exact:true}).click();
  for(let attempt=1;attempt<=3;attempt++){
    await expect(page.getByText(/The server confirmed success/)).toBeVisible();await expect(page.getByText(/The update outcome is uncertain/)).toHaveCount(0);await expect(page.getByLabel('Invitation link',{exact:true})).toHaveCount(0);expect(posts).toBe(attempt);
    expect(await db.participant.count({where:{eventId:f.event.id}})).toBe(1);expect(await db.invitationToken.count({where:{participantId:participant}})).toBe(attempt);
    await page.getByRole('button',{name:'Reconcile server state and discard local edits'}).click();await expect(navigation(page).getByRole('button',{name:'Overview',exact:true})).toHaveAttribute('aria-pressed','true');await section(page,'People');
    if(attempt<3){await page.getByRole('button',{name:'Reissue for Validated receipt guest',exact:true}).click();await page.getByRole('button',{name:'Confirm reissue for validated receipt guest',exact:true}).click();}
  }
});

// Execute the actual client source in an isolated browser module instance. Fetch is
// controlled only inside this harness so epoch ordering is deterministic, not timed.
async function clientHarness(page: Page) {
  for(const [url,file] of [['/ux-client.js','api.ts'],['/receipts','receipts.ts']]){
    const source=readFileSync(`apps/web/app/dashboard/${file}`,'utf8');
    const output=transpileModule(source,{compilerOptions:{module:ModuleKind.ESNext,target:ScriptTarget.ES2022}}).outputText;
    await page.route(`**${url}`,r=>r.fulfill({contentType:'text/javascript',body:output}));
  }
  await page.goto('/account');
}

test('obsolete session responses cannot expire or restore a newer session or release its operation', async ({page})=>{
  await clientHarness(page);
  const result=await page.evaluate(async()=>{
    const url='/ux-client.js';const c=await import(url);let expired=0;window.addEventListener('groupos-session-expired',()=>expired++);
    const pending:Array<(response:Response)=>void>=[];const originalFetch=window.fetch.bind(window);window.fetch=(input,init)=>String(input).startsWith('/api/v1/')?new Promise<Response>(resolve=>pending.push(resolve)):originalFetch(input,init);
    const old401=c.api('/auth/me').then(()=>false,()=>true);const oldSuccess=c.api('/events').then(()=>false,()=>true);
    const oldMutation=c.api('/auth/logout','POST',{}).then(()=>false,()=>true);
    c.clearOperations();const current=c.api('/events/one/invitations/two/revoke','POST',{});const during=c.getActiveMutations();
    pending[0](new Response('{}',{status:401}));pending[1](new Response('{}',{status:200}));pending[2](new Response(null,{status:204}));
    const rejected=await Promise.all([old401,oldSuccess,oldMutation]);const afterOld=c.getActiveMutations();const obsoleteExpiry=expired;
    pending[3](new Response(null,{status:204}));await current;const afterCurrent=c.getActiveMutations();
    const current401=c.api('/auth/me').catch(()=>{});pending[4](new Response('{}',{status:401}));await current401;
    const logout=c.api('/auth/logout','POST',{});pending[5](new Response('',{status:200}));await logout;
    return {during,rejected,afterOld,obsoleteExpiry,afterCurrent,expired,final:c.getActiveMutations()};
  });
  expect(result).toEqual({during:1,rejected:[true,true,true],afterOld:1,obsoleteExpiry:0,afterCurrent:0,expired:1,final:0});
});

test('reconciliation walks bounded history and refuses malformed or truncated authoritative collections', async ({page})=>{
  const f=await fixture(page);const event=(await page.request.get(`/api/v1/events/${f.event.id}`)).ok();expect(event).toBe(true);
  await clientHarness(page);
  const result=await page.evaluate(async(eventId)=>{
    const url='/ux-client.js';const c=await import(url);const id='00000000-0000-4000-8000-000000000001';
    const row={id,eventId,stale:false,version:0,source:'AI',status:'PENDING',summary:'Synthetic pending',rationale:'Synthetic explanation'};
    let reads:string[]=[];let malformed=true;const originalFetch=window.fetch.bind(window);
    window.fetch=async(input,init)=>{if(!String(input).startsWith('/api/v1/'))return originalFetch(input,init);if(init?.method==='POST')return new Response('{}',{status:503});const path=String(input);reads.push(path);
      if(malformed)return Response.json({recommendations:[]});
      return Response.json({recommendations:path.includes('cursor=')?[row]:Array.from({length:100},(_,i)=>({...row,id:'00000000-0000-4000-8000-'+String(i+2).padStart(12,'0')})),provider:'local-test',limit:100,nextCursor:path.includes('cursor=')?null:'00000000-0000-4000-8000-000000000101'});
    };
    await c.api(`/events/${eventId}/recommendations/${id}/approve`,'POST',{version:0}).catch(()=>{});
    await c.reconcileOperation().catch(()=>{});const malformedLocked=!!c.getRecovery();malformed=false;reads=[];const recovered=await c.reconcileOperation();const pages=reads.length;
    c.clearOperations();const invitation={id,participantId:id,expiresAt:'2099-01-01T00:00:00Z',createdAt:'2026-01-01T00:00:00Z',revokedAt:null,acceptedAt:null};
    window.fetch=async(_input,init)=>!String(_input).startsWith('/api/v1/')?originalFetch(_input,init):init?.method==='POST'?new Response('{}',{status:503}):Response.json({invitations:Array.from({length:100},(_,i)=>({...invitation,id:'00000000-0000-4000-8000-'+String(i+2).padStart(12,'0')}))});
    await c.api(`/events/${eventId}/invitations`,'POST',{displayName:'Unknown outcome'}).catch(()=>{});await c.reconcileOperation().catch(()=>{});const truncatedLocked=!!c.getRecovery();
    c.clearOperations();let eventPages=0;
    window.fetch=async(_input,init)=>!String(_input).startsWith('/api/v1/')?originalFetch(_input,init):init?.method==='POST'?Response.json({}, {status:201}):Response.json({limit:20,offset:20*eventPages++,events:Array.from({length:20},(_,i)=>({id:'00000000-0000-4000-8000-'+String(eventPages*20+i).padStart(12,'0'),title:'Bounded event',description:null,location:null,startsAt:null,endsAt:null,timeZone:'UTC',status:'OPEN'}))});
    await c.api('/events','POST',{title:'Unknown creation'}).catch(()=>{});await c.reconcileOperation().catch(()=>{});
    return {malformedLocked,recovered,pages,truncatedLocked,eventPages,eventBoundLocked:!!c.getRecovery()};
  },f.event.id);
  expect(result).toEqual({malformedLocked:true,recovered:true,pages:2,truncatedLocked:true,eventPages:10,eventBoundLocked:true});
});


test('successful HTTP headers followed by a broken receipt stream retain confirmed recovery', async ({page})=>{
  await clientHarness(page);
  const result=await page.evaluate(async()=>{
    const url='/ux-client.js';const c=await import(url);const originalFetch=window.fetch.bind(window);let calls=0;
    window.fetch=async(input,init)=>{if(!String(input).startsWith('/api/v1/'))return originalFetch(input,init);calls++;return new Response(new ReadableStream({start(controller){controller.error(new TypeError('Synthetic body stream failure'));}}),{status:201});};
    await c.api('/events','POST',{title:'Accepted headers'}).catch(()=>{});
    const message=c.getRecovery()?.message;await c.api('/events','POST',{title:'Do not duplicate'}).catch(()=>{});
    return {calls,message,locked:c.getActiveMutations()};
  });
  expect(result.calls).toBe(1);expect(result.locked).toBe(1);expect(result.message).toContain('The server confirmed success');expect(result.message).not.toContain('uncertain');
});

test('lost creation response reconciles a single persisted draft without sending invitations',async({page})=>{
  await fixture(page);
  await page.getByRole('button',{name:'All events'}).click();
  await expect(page.getByRole('button',{name:'Open event'})).toBeVisible();
  await expect(page.getByText('No events here yet')).toHaveCount(0);
  let writes=0;
  await page.route('**/api/v1/events',async route=>{
    if(route.request().method()!=='POST') return route.continue();
    writes++;
    expect((await route.fetch()).ok()).toBe(true);
    await route.abort();
  });
  await page.getByRole('button',{name:'Create event',exact:true}).click();
  const title='Draft '+randomUUID();
  await page.getByLabel('Event title').fill(title);
  await page.getByRole('form',{name:'Create event'}).evaluate((form:HTMLFormElement)=>{form.requestSubmit();form.requestSubmit();});
  await expect(page.getByText(/update outcome is uncertain/)).toBeVisible();
  await page.getByRole('button',{name:/Reconcile server state/}).click();
  await expect(page.getByRole('button',{name:title})).toBeVisible();
  expect(writes).toBe(1);
  const events=await db.event.findMany({where:{title}});
  expect(events).toHaveLength(1);
  expect(events[0].status).toBe('DRAFT');
  expect(await db.participant.count({where:{eventId:events[0].id}})).toBe(0);
  expect(await db.poll.count({where:{eventId:events[0].id}})).toBe(0);
});

test('attendance shows all four authoritative counts for empty and populated events', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  const {event} = await fixture(page);
  async function checkCounts(YES:number, MAYBE:number, NO:number, pending:number) {
    const response = await page.request.get(`/api/v1/events/${event.id}/rsvps?limit=1`);
    expect(response.ok()).toBe(true);
    expect((await response.json()).counts).toEqual({YES,MAYBE,NO,pending,total:YES+MAYBE+NO+pending});
    for (const [label, value] of Object.entries({Going:YES, Maybe:MAYBE, Declined:NO, 'Outstanding RSVPs':pending})) {
      const number = page.locator('.attendance-stat').filter({has:page.getByText(label,{exact:true})}).locator('strong');
      await expect(number).toBeVisible();
      await expect(number).toHaveText(String(value));
    }
  }
  await checkCounts(0,0,0,0);
  const responses = ['YES','MAYBE','MAYBE','NO','NO','NO',null,null,null,null] as const;
  for (const [index,response] of responses.entries()) {
    await db.participant.create({data:{eventId:event.id,displayName:`Guest ${index}`,
      ...(response ? {rsvp:{create:{response,version:1}}} : {})}});
  }
  await page.getByRole('button',{name:'Refresh event',exact:true}).click();
  await checkCounts(1,2,3,4);
});
