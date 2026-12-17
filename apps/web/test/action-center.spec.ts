import { test, expect, type Page } from '@playwright/test';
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
const center = (page: Page) => page.getByRole('region',{name:'Coordination Action Center',exact:true});
const recommendations = (page: Page) => page.getByRole('region',{name:'AI Recommendations',exact:true});
function evaluation(eventId: string) {
  const at='2026-12-11T12:00:00.000Z';
  const issue=(rule:string,severity:string,poll?:string)=>({id:`${eventId}:${rule}:v1:${poll ?? 'event'}`,eventId,rule,ruleVersion:1,severity,
    title:rule==='R07'?'Low poll participation':rule==='R03'?'Confirm attendance soon':'Unknown future rule',reason:'Synthetic evidence. Missing ballots do not imply unavailability.',
    evidence:poll?{pollQuestion:`Choose ${poll}`,eligible:99,responded:69,thresholdPercent:70}:{affected:4,startsAt:at},
    ...(poll?{pollId:poll}:{}),participantIds:[],action:{label:poll?'Review outstanding ballots':'Review participants and responses',section:poll?'polls':'participants'},evaluatedAt:at});
  return {eventId,evaluatedAt:at,insights:[issue('R07','MEDIUM','dates'),issue('R99','LOW'),issue('R03','HIGH'),issue('R07','MEDIUM','activities')]};
}
async function capture(page:Page,state:string) {
  for(const width of [320,375,390,430,768,1024,1440]) {
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:`.local/ux004/after-${state}-${width}.png`,fullPage:true});
  }
}
test('Action Center groups preserve priority, exact ballots, evidence and keyboard destinations',async({page})=>{
  const f=await fixture(page);await page.route('**/coordination',r=>r.fulfill({json:evaluation(f.event.id)}));
  await section(page,'Action Center'); const c=center(page);
  await expect(c.getByText('4 active coordination issues across 3 priorities.',{exact:true})).toBeVisible();
  await expect(c.locator('.ac-stat strong')).toHaveText(['3','1','4']);
  expect(await c.getByRole('article').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-severity')))).toEqual(['high','medium','low']);
  const grouped=c.getByRole('article',{name:'Collect outstanding votes',exact:true});
  await expect(grouped.getByRole('progressbar')).toHaveCount(2);
  await expect(grouped.getByText('30 outstanding ballots',{exact:true})).toHaveCount(2);
  await expect(grouped.getByText('69.6% (rounded down)',{exact:true})).toHaveCount(2);
  await expect(c.getByRole('article',{name:'Unknown future rule'})).toBeVisible();
  await capture(page,'populated');
  await grouped.getByText('View supporting evidence',{exact:true}).first().focus();await page.keyboard.press('Enter');
  await expect(grouped.getByText('Participation threshold: 70%').first()).toBeVisible();
  await capture(page,'expanded');
  await grouped.getByRole('button').first().click();await expect(page.getByRole('heading',{name:'Decisions',exact:true})).toBeFocused();
  await section(page,'Action Center');await c.getByRole('article',{name:'Confirm attendance soon',exact:true}).getByRole('button').click();
  await expect(page.getByRole('heading',{name:'Your group',exact:true})).toBeFocused();
});
test('Action Center malformed reads, empty states and refresh failures never retain actions',async({page})=>{
  const f=await fixture(page);let body:unknown=evaluation(f.event.id);
  await page.route('**/coordination',r=>r.fulfill({json:body}));await section(page,'Action Center');await expect(center(page).getByRole('article')).toHaveCount(3);
  body={eventId:f.event.id,insights:[]};await center(page).getByRole('button',{name:'Refresh coordination'}).click();
  await expect(center(page).getByRole('alert')).toContainText('Invalid coordination response');await expect(center(page).getByRole('article')).toHaveCount(0);await capture(page,'error');
  body={...evaluation(f.event.id),insights:[]};await center(page).getByRole('button',{name:'Refresh coordination'}).click();
  await expect(center(page).getByRole('heading',{name:'No priorities right now'})).toBeVisible();await capture(page,'empty');
  body=evaluation(f.event.id);await center(page).getByRole('button',{name:'Refresh coordination'}).click();await expect(center(page).getByRole('article')).toHaveCount(3);
  await page.unroute('**/coordination');await page.route('**/coordination',r=>r.abort());await center(page).getByRole('button',{name:'Refresh coordination'}).click();
  await expect(center(page).getByRole('alert')).toContainText('Previous suggestions have been cleared');await expect(center(page).getByRole('article')).toHaveCount(0);
});
test('delayed coordination cannot return after revision refresh or event departure',async({page})=>{
  const f=await fixture(page);let release!:()=>void;const gate=new Promise<void>(r=>release=r);let entered!:()=>void;const ready=new Promise<void>(r=>entered=r);
  let requests=0;await page.route('**/coordination',async r=>{requests++;if(requests===1){entered();await gate;await r.fulfill({json:evaluation(f.event.id),headers:{'x-ux004-delayed':'1'}});}else await r.fulfill({json:{...evaluation(f.event.id),insights:[]}});});
  await section(page,'Action Center');await ready;await expect(center(page).getByText('Evaluating coordination...',{exact:true})).toBeVisible();await capture(page,'loading');
  await page.getByRole('button',{name:'Refresh event',exact:true}).click();await expect(center(page).getByRole('heading',{name:'No priorities right now'})).toBeVisible();
  const delivered=page.waitForResponse(r=>r.headers()['x-ux004-delayed']==='1');release();await (await delivered).finished();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await expect(center(page).getByRole('article')).toHaveCount(0);
  await section(page,'People');await expect(center(page)).toHaveCount(0);
});
test('recommendation availability, malformed pages, stale evidence and long-content layouts',async({page})=>{
  const f=await fixture(page); const saved=await db.recommendation.create({data:{eventId:f.event.id,source:'RULE',summary:'Synthetic recommendation '+ 'LongContent'.repeat(25),rationale:'Review submitted preferences before making a decision.',messageDraft:'Synthetic draft only. Nothing will be sent.'}});
  let provider='disabled';let malformed=false;
  await page.route(`**/events/${f.event.id}/recommendations*`,async r=>{if(r.request().method()!=='GET')return r.continue();const response=await r.fetch();const json=await response.json();await r.fulfill({response,json:malformed?{recommendations:[]}:{...json,provider}});});
  await section(page,'Action Center');const rec=recommendations(page);
  await expect(rec.getByRole('button',{name:'Generate recommendations',exact:true})).toBeDisabled();
  await expect(rec.getByRole('button',{name:'Approve recommendation',exact:true})).toBeDisabled();
  await expect(rec.getByText('Awaiting your review',{exact:true})).toBeVisible();
  await rec.getByText('Review supporting evidence and provenance',{exact:true}).click();await expect(rec.getByText('No verifiable supporting evidence is available.',{exact:true})).toBeVisible();
  await capture(page,'stale-recommendation');
  await page.evaluate(()=>document.documentElement.style.zoom='2');await page.setViewportSize({width:768,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(await page.locator('.ac-stat').evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth && n.getBoundingClientRect().width>=200))).toBe(true);await page.screenshot({path:'.local/ux004/after-zoom-200.png',fullPage:true});await page.evaluate(()=>document.documentElement.style.zoom='');
  malformed=true;await rec.getByRole('button',{name:'Refresh recommendations'}).click();await expect(rec.getByRole('alert')).toContainText('Invalid recommendation response');await expect(rec.getByRole('article')).toHaveCount(0);
  malformed=false;provider='unavailable';await rec.getByRole('button',{name:'Refresh recommendations'}).click();await expect(rec.getByRole('button',{name:'Generate recommendations',exact:true})).toBeDisabled();
  provider='local-test';await rec.getByRole('button',{name:'Refresh recommendations'}).click();await expect(rec.getByRole('button',{name:'Generate recommendations',exact:true})).toBeEnabled();
  await expect(rec.getByText(/Local deterministic test provider/)).toBeVisible();
  await rec.getByRole('button',{name:'Dismiss recommendation',exact:true}).click();await expect(rec.getByText('Dismissed',{exact:true})).toBeVisible();
  expect((await db.recommendation.findUniqueOrThrow({where:{id:saved.id}})).status).toBe('DISMISSED');
});

test('failed older recommendation pages clear actions and retain a safe route to newest',async({page})=>{
  const f=await fixture(page);
  await db.recommendation.createMany({data:Array.from({length:101},(_,n)=>({eventId:f.event.id,source:'RULE' as const,status:'APPROVED' as const,summary:`History ${n}`,rationale:'Synthetic decision history'}))});
  let release!:()=>void;const gate=new Promise<void>(r=>release=r);let entered!:()=>void;const ready=new Promise<void>(r=>entered=r);
  await page.route(`**/events/${f.event.id}/recommendations?cursor=*`,async r=>{await r.fetch();entered();await gate;await r.fulfill({json:{recommendations:[]}});});
  await section(page,'Action Center');const rec=recommendations(page);await expect(rec.getByRole('article')).toHaveCount(100);
  await rec.getByRole('button',{name:'Older recommendations',exact:true}).click();await ready;
  await expect(rec.getByRole('article')).toHaveCount(0);await expect(rec.getByRole('button',{name:'Newest recommendations',exact:true})).toBeDisabled();
  release();await expect(rec.getByRole('alert')).toContainText('Invalid recommendation response');
  await rec.getByRole('button',{name:'Newest recommendations',exact:true}).click();await expect(rec.getByRole('article')).toHaveCount(100);
});

test('local-test generation retains provenance, evidence, single submission and decision-only approval',async({page})=>{
  const f=await fixture(page);await f.post(`/events/${f.event.id}/invitations`,{displayName:'Synthetic action guest'});
  await section(page,'Action Center');const rec=recommendations(page);
  let writes=0;await page.route(`**/events/${f.event.id}/recommendations/generate`,async r=>{writes++;await r.continue();});
  await rec.getByRole('button',{name:'Generate recommendations',exact:true}).evaluate((button:HTMLButtonElement)=>{button.click();button.click();});
  await expect(rec.getByRole('article')).toHaveCount(1);expect(writes).toBe(1);
  await expect(rec.getByText(/Local deterministic test output/)).toBeVisible();
  await rec.getByText('Review supporting evidence and provenance',{exact:true}).click();
  await expect(rec.getByText(/Model:/)).toBeVisible();await capture(page,'recommendation');
  await rec.getByRole('button',{name:'Approve recommendation',exact:true}).click();await expect(rec.getByText('Approved',{exact:true})).toBeVisible();
  expect(await db.recommendation.count({where:{eventId:f.event.id,status:'APPROVED'}})).toBe(1);
  expect(await db.rsvp.count({where:{participant:{eventId:f.event.id}}})).toBe(0);
});
