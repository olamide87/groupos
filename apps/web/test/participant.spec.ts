import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../../api/src/auth/security';
const url = new URL(process.env.DATABASE_URL ?? '');
if (!/^groupos_test_[a-f0-9]{32}$/.test(process.env.GROUPOS_TEST_DATABASE ?? '') || url.pathname !== `/${process.env.GROUPOS_TEST_DATABASE}`) throw new Error('Use disposable dashboard runner');
const db = new PrismaClient();
test.afterAll(async () => db.$disconnect());
async function fixture(page: Page) {
  const headers = { Origin: `http://localhost:${process.env.GROUPOS_TEST_WEB_PORT ?? 3000}`, 'X-GroupOS-Request': '1' };
  const post = async (path: string, data: unknown) => { const r = await page.request.post(`/api/v1${path}`, { headers, data }); expect(r.ok()).toBe(true); return r.json(); };
  const email = `${randomUUID()}@example.test`; const password = 'Synthetic testing password 2468!';
  await db.user.create({ data: { email, passwordHash: await hashPassword(password), name: 'Synthetic Organizer' } }); await post('/auth/login', { email, password });
  const { event } = await post('/events', { title: 'A little time together', description: 'A synthetic weekend with space to explore, share a meal and catch up.', location: 'Nashville', timeZone: 'America/Chicago', status: 'OPEN' });
  const invitation = await post(`/events/${event.id}/invitations`, { displayName: 'Synthetic Guest' });
  const polls = [];
  for (const kind of ['DATE', 'BUDGET', 'ACTIVITY'] as const) {
    const options = kind === 'DATE' ? [2,3].map((n,i) => ({ label: ['Saturday afternoon','Sunday afternoon'][i], startsAt: new Date(Date.now()+n*86400000).toISOString(), endsAt: new Date(Date.now()+n*86400000+3600000).toISOString() })) : kind === 'BUDGET' ? [{label:'A relaxed outing',amountMinor:2500,currency:'USD'},{label:'A special occasion',amountMinor:5000,currency:'USD'}] : [{label:'A walk and a picnic'},{label:'Museum and lunch'}];
    polls.push((await post(`/events/${event.id}/polls`, { kind, question: {DATE:'When can you join?',BUDGET:'What budget feels comfortable?',ACTIVITY:'What sounds good?'}[kind], options })).poll);
  }
  await page.goto(invitation.invitationUrl); await expect(page.getByRole('button', {name:'Accept invitation',exact:true})).toBeVisible();
  return { event, invitation, polls, post };
}
async function capture(page: Page, name: string, phase = 'after') {
  for (const width of [390,1440]) { await page.setViewportSize({width,height:900}); await page.screenshot({path:`.local/ux002/${phase}-${name}-${width}.png`,fullPage:true}); }
}
async function accept(page: Page, pollCount = 3) {
  await page.getByRole('button', { name: 'Accept invitation', exact: true }).click();
  await expect(page.getByText('Welcome, Synthetic Guest.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save vote', exact: true })).toHaveCount(pollCount);
  await expect(page.getByRole('button', { name: 'Refresh outing', exact: true })).toBeEnabled();
}
const dateCard = (page: Page) => page.getByRole('region', {name:'When can you join?',exact:true});
const rsvpCard = (page: Page) => page.getByRole('region', {name:'Your RSVP',exact:true});

test('participant explicit choices, saved restoration, independent polls and visual evidence', async ({page}) => {
  const f = await fixture(page);
  expect(new URL(page.url()).hash).toBe(''); expect(page.url()).not.toContain('token');
  expect((await db.invitationToken.findUniqueOrThrow({where:{id:f.invitation.invitation.id}})).acceptedAt).toBeNull();
  await expect(page.getByText(f.event.title,{exact:true})).toHaveCount(0); await expect(page.getByText('Welcome, Synthetic Guest.')).toHaveCount(0);
  await expect(page.getByText(/No account or password required/)).toBeVisible(); await capture(page,'invitation');
  await accept(page);
  for (const name of ['overview','rsvp-initial','date','budget','activity']) await capture(page,name);
  const rsvp = rsvpCard(page); await expect(rsvp.getByRole('radio',{checked:true})).toHaveCount(0); await expect(rsvp.getByRole('button',{name:'Save RSVP',exact:true})).toBeDisabled();
  const yes = rsvp.getByRole('radio',{name:'Count me in',exact:true}); await yes.focus(); await page.keyboard.press('Space'); await expect(yes).toBeChecked(); await expect(yes).toBeFocused();
  expect(await yes.evaluate(el=>getComputedStyle(el).outlineStyle)).toBe('solid');
  await expect(rsvp.getByText(/Unsaved response/)).toBeVisible(); expect(await db.rsvp.count({where:{participantId:f.invitation.invitation.participantId}})).toBe(0);
  await rsvp.getByRole('button',{name:'Save RSVP',exact:true}).click(); await expect(rsvp.getByText('Your response is saved.')).toBeVisible(); await capture(page,'rsvp-saved');
  await rsvp.locator('summary').click(); await expect(rsvp.getByRole('listitem')).toContainText('YES'); await capture(page,'history');
  const date = dateCard(page); const none = date.getByRole('checkbox',{name:'None of these dates work for me',exact:true}); const first = date.getByRole('checkbox',{name:/Saturday afternoon/});
  await expect(date.getByRole('button',{name:'Save vote'})).toBeDisabled(); await none.check(); await expect(first).not.toBeChecked(); await capture(page,'unavailable');
  await first.check(); await expect(none).not.toBeChecked(); await none.check(); await expect(first).not.toBeChecked();
  await date.getByRole('button',{name:'Save vote'}).click(); await expect(date.getByText('Your vote is saved.')).toBeVisible();
  expect(await db.pollBallot.count({where:{eventId:f.event.id,version:1}})).toBe(1); expect(await db.vote.count({where:{eventId:f.event.id}})).toBe(0);
  await page.reload(); await expect(date.getByText('Saved availability: none of these dates work for you.')).toBeVisible(); await expect(none).toBeChecked(); await expect(yes).toBeChecked(); await capture(page,'empty-restored');
  await first.check(); await date.getByRole('button',{name:'Save vote'}).click(); await expect(date.getByText('Your vote is saved.')).toBeVisible(); expect(await db.vote.count({where:{pollId:f.polls[0].id}})).toBe(1);
  await none.check(); await date.getByRole('button',{name:'Save vote'}).click(); await expect(date.getByText('Saved availability: none of these dates work for you.')).toBeVisible();
  expect((await db.pollBallot.findFirstOrThrow({where:{pollId:f.polls[0].id}})).version).toBe(3);
  for (const [question,label] of [['What budget feels comfortable?','A special occasion'],['What sounds good?','Museum and lunch']]) {
    const card = page.getByRole('region',{name:question,exact:true}); await card.getByRole('radio',{name:new RegExp(label)}).check(); await card.getByRole('button',{name:'Save vote'}).click(); await expect(card.getByText('Your vote is saved.')).toBeVisible();
  }
  expect(await db.pollBallot.count({where:{eventId:f.event.id}})).toBe(3);
  await f.post(`/events/${f.event.id}/polls/${f.polls[0].id}/close`,{expectedVersion:0}); await page.getByRole('button',{name:'Refresh polls',exact:true}).click(); await expect(date.getByText(/This poll is closed for voting/)).toBeVisible(); await expect(first).toBeDisabled(); await f.post(`/events/${f.event.id}/polls/${f.polls[2].id}/cancel`,{expectedVersion:0}); await page.getByRole('button',{name:'Refresh polls',exact:true}).click(); await expect(page.getByText(/This poll is cancelled/)).toBeVisible(); await capture(page,'closed');
  await page.route('**/polls?offset=0',r=>r.abort()); await page.getByRole('button',{name:'Refresh polls',exact:true}).click(); await expect(page.getByText(/Unable to load polls/)).toBeVisible(); await expect(page.getByRole('button',{name:'Save vote'})).toHaveCount(0); await capture(page,'error');
});

test('ambiguous RSVP keeps exact pending payload, disables edits and commits one history entry', async ({page}) => {
  const f = await fixture(page); await accept(page); const rsvp = rsvpCard(page); const payloads: unknown[] = [];
  await page.route('**/rsvp',async route=> { if(route.request().method() !== 'POST') return route.continue(); payloads.push(route.request().postDataJSON()); if(payloads.length===1){ await route.fetch(); await route.abort(); } else await route.continue(); });
  await rsvp.getByRole('radio',{name:'Count me in',exact:true}).check(); await rsvp.getByRole('button',{name:'Save RSVP',exact:true}).click();
  await expect(rsvp.getByText(/We could not confirm the save/)).toBeVisible(); await expect(rsvp.getByRole('radio',{name:'Maybe',exact:true})).toBeDisabled(); await expect(page.getByRole('button',{name:'Refresh outing'})).toBeDisabled(); await expect(rsvp.getByRole('button',{name:'Refresh RSVP'})).toBeDisabled();
  await rsvp.getByRole('button',{name:'Retry same RSVP'}).click(); await expect(rsvp.getByText('Your response is saved.')).toBeVisible(); expect(payloads).toHaveLength(2); expect(payloads[1]).toEqual(payloads[0]);
  expect(await db.rsvpHistory.count({where:{participantId:f.invitation.invitation.participantId}})).toBe(1);
  await rsvp.getByRole('radio',{name:'Maybe',exact:true}).check(); await rsvp.getByRole('button',{name:'Save RSVP',exact:true}).click(); await expect(rsvp.getByText('Saved response: Maybe')).toBeVisible();
  expect((payloads[2] as {requestId:string}).requestId).not.toBe((payloads[0] as {requestId:string}).requestId);
});

test('confirmed RSVP with failed history refresh remains confirmed and refresh never resubmits', async ({page}) => {
  const f = await fixture(page); await accept(page); let posts=0;
  await page.route('**/rsvp',async route=>{if(route.request().method()==='POST') posts++; await route.continue();});
  await page.route('**/rsvp/history?limit=100',r=>r.fulfill({status:503,json:{}}));
  const rsvp=rsvpCard(page); await rsvp.getByRole('radio',{name:'Maybe',exact:true}).check(); await rsvp.getByRole('button',{name:'Save RSVP',exact:true}).click();
  await expect(rsvp.getByText(/Your response is saved. Refresh failed/)).toBeVisible(); await expect(rsvp.getByRole('button',{name:'Save RSVP',exact:true})).toHaveCount(0);
  await page.unroute('**/rsvp/history?limit=100'); await rsvp.getByRole('button',{name:'Refresh RSVP'}).click(); await expect(rsvp.getByText('Saved response: Maybe')).toBeVisible(); expect(posts).toBe(1);
  expect(await db.rsvpHistory.count({where:{participantId:f.invitation.invitation.participantId}})).toBe(1);
});

test('ambiguous vote retries the exact empty ballot and confirmed read failure does not repeat a vote', async ({page}) => {
  const f=await fixture(page); await accept(page); const date=dateCard(page); const payloads: any[]=[]; let failRead=false;
  await page.route('**/polls?offset=0',r=>failRead?r.fulfill({status:503,json:{}}):r.continue());
  await page.route('**/vote',async route=>{payloads.push(route.request().postDataJSON()); if(payloads.length===1){await route.fetch(); await route.abort();}else {failRead=true; await route.continue();}});
  await date.getByRole('checkbox',{name:'None of these dates work for me',exact:true}).check(); await date.getByRole('button',{name:'Save vote'}).click();
  await expect(date.getByText(/We could not confirm/)).toBeVisible(); await expect(date.getByRole('checkbox',{name:/Saturday/})).toBeDisabled(); await expect(page.getByRole('button',{name:'Refresh polls',exact:true})).toBeDisabled();
  await date.getByRole('button',{name:'Retry same vote'}).click(); await expect(date.getByText(/Your vote is saved. Refresh failed/)).toBeVisible(); expect(payloads[1]).toEqual(payloads[0]); expect(payloads[0].optionIds).toEqual([]);
  failRead=false; await date.getByRole('button',{name:'Refresh saved vote'}).click(); await expect(date.getByText('Saved availability: none of these dates work for you.')).toBeVisible(); expect(payloads).toHaveLength(2);
  expect(await db.pollSubmission.count({where:{eventId:f.event.id}})).toBe(1); expect(await db.vote.count({where:{eventId:f.event.id}})).toBe(0);
});

test('RSVP and poll version conflicts refresh authoritative choices without automatic resubmission', async ({page}) => {
  const f=await fixture(page); await accept(page); const rsvp=rsvpCard(page); const date=dateCard(page); let posts=0;
  await f.post(`/participant/events/${f.event.id}/rsvp`,{response:'NO',expectedVersion:0,requestId:randomUUID()});
  await rsvp.getByRole('radio',{name:'Count me in',exact:true}).check(); await rsvp.getByRole('button',{name:'Save RSVP',exact:true}).click(); await expect(rsvp.getByText(/Review the refreshed choices/)).toBeVisible(); await expect(rsvp.getByRole('radio',{name:"Can't make it",exact:true})).toBeChecked();
  expect(await db.rsvpHistory.count({where:{participantId:f.invitation.invitation.participantId}})).toBe(1);
  await f.post(`/participant/events/${f.event.id}/polls/${f.polls[0].id}/vote`,{optionIds:[f.polls[0].options[0].id],expectedVersion:0,expectedPollVersion:0,requestId:randomUUID()});
  await page.route('**/vote',async r=>{posts++;await r.continue();}); await date.getByRole('checkbox',{name:'None of these dates work for me',exact:true}).check(); await date.getByRole('button',{name:'Save vote'}).click(); await expect(date.getByText(/Review the refreshed choices/)).toBeVisible();
  await expect(date.getByRole('checkbox',{name:/Saturday/})).toBeChecked(); expect(posts).toBe(1); expect(await db.pollSubmission.count({where:{pollId:f.polls[0].id}})).toBe(1);
});

test('expired access clears private state and delayed poll responses cannot restore it', async ({page}) => {
  const f=await fixture(page); await accept(page);
  // Hold the real, authorized GET result at the application fetch boundary.
  // Waiting for Playwright response.finished() does not establish delivery to React.
  await page.evaluate(() => {
    const original = window.fetch.bind(window);
    const state = { held: false, delivered: false, release: () => {} };
    const gate = new Promise<void>(resolve => { state.release = resolve; });
    (window as typeof window & { delayedPoll: typeof state }).delayedPoll = state;
    window.fetch = async (...args) => {
      const response = await original(...args);
      if (String(args[0]).endsWith('/polls?offset=0')) {
        state.held = true; await gate; state.delivered = true; window.fetch = original;
      }
      return response;
    };
  });
  await page.getByRole('button',{name:'Refresh polls',exact:true}).click();
  await page.waitForFunction(() => (window as typeof window & { delayedPoll: { held: boolean } }).delayedPoll.held);
  await db.participantSession.updateMany({where:{invitationId:f.invitation.invitation.id},data:{expiresAt:new Date(0)}});
  await page.getByRole('button',{name:'Refresh RSVP'}).click(); await expect(page.getByText(/Participant access is unavailable/)).toBeVisible();
  await page.evaluate(() => (window as typeof window & { delayedPoll: { release: () => void } }).delayedPoll.release());
  await page.waitForFunction(() => (window as typeof window & { delayedPoll: { delivered: boolean } }).delayedPoll.delivered);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(page.getByText(f.event.title,{exact:true})).toHaveCount(0); await expect(page.getByText('Welcome, Synthetic Guest.')).toHaveCount(0); await expect(page.getByRole('button',{name:'Save vote'})).toHaveCount(0); await expect(page.getByRole('button',{name:'Save RSVP'})).toHaveCount(0);
});

test('pagination clears actionable old polls while loading and on failed refresh', async ({page}) => {
  const f=await fixture(page); for(let n=0;n<18;n++) await f.post(`/events/${f.event.id}/polls`,{kind:'ACTIVITY',question:`Extra preference ${n}`,options:[{label:'One'},{label:'Two'}]}); await accept(page,20);
  let release!:()=>void; const gate=new Promise<void>(r=>release=r); let started!:()=>void; const waiting=new Promise<void>(r=>started=r);
  await page.route('**/polls?offset=20',async route=>{const response=await route.fetch();started();await gate;await route.fulfill({response});});
  await page.getByRole('button',{name:'More polls'}).click(); await waiting; await expect(page.getByRole('button',{name:'Save vote'})).toHaveCount(0); await expect(page.getByRole('button',{name:'Refresh polls',exact:true})).toBeDisabled(); release();
  await expect(page.getByRole('button',{name:'Save vote'})).toHaveCount(1); await expect(page.getByRole('region',{name:'Extra preference 17',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Previous polls'}).click(); await expect(page.getByRole('button',{name:'Save vote'})).toHaveCount(20);
  await page.route('**/polls?offset=0',r=>r.abort()); await page.getByRole('button',{name:'Refresh polls',exact:true}).click(); await expect(page.getByText(/Unable to load polls/)).toBeVisible(); await expect(page.getByRole('button',{name:'Save vote'})).toHaveCount(0);
});

test('expired invitation and finalized or cancelled outing keep authorization and write restrictions', async ({page}) => {
  const f=await fixture(page); await db.invitationToken.update({where:{id:f.invitation.invitation.id},data:{expiresAt:new Date(Date.now()-1000),createdAt:new Date(0)}});
  await page.getByRole('button',{name:'Accept invitation',exact:true}).click(); await expect(page.getByText(/Participant access is unavailable/)).toBeVisible(); await expect(page.getByText(f.event.title,{exact:true})).toHaveCount(0);
  const newLink=await f.post(`/events/${f.event.id}/invitations`,{participantId:f.invitation.invitation.participantId}); await page.goto(newLink.invitationUrl); await accept(page);
  await page.goto(newLink.invitationUrl); await page.getByRole('button',{name:'Accept invitation',exact:true}).click(); await expect(page.getByText(/Participant access is unavailable/)).toBeVisible(); await expect(page.getByText(f.event.title,{exact:true})).toHaveCount(0); await page.getByRole('button',{name:'Check participant access'}).click(); await expect(page.getByText('Welcome, Synthetic Guest.')).toBeVisible(); await expect(page.getByRole('button',{name:'Refresh outing'})).toBeEnabled();
  await db.event.update({where:{id:f.event.id},data:{status:'FINALIZED'}}); await page.getByRole('button',{name:'Refresh outing'}).click(); await expect(page.getByText('Plan finalized',{exact:true})).toBeVisible(); await expect(page.getByRole('button',{name:'Save RSVP'})).toHaveCount(0); await expect(page.getByRole('button',{name:'Save vote'})).toHaveCount(0);
  await f.post(`/events/${f.event.id}/cancel`,{}); await page.getByRole('button',{name:'Refresh outing'}).click(); await expect(page.getByText(/Participant access is unavailable/)).toBeVisible(); await expect(page.getByText(f.event.title,{exact:true})).toHaveCount(0);
});

test('participant long content reflows across seven widths with native controls and touch targets', async ({page}) => {
  const f=await fixture(page); await db.event.update({where:{id:f.event.id},data:{title:'Together'.repeat(25),description:'A long description. '.repeat(150),location:null}});
  await db.poll.update({where:{id:f.polls[0].id},data:{question:'Availability'.repeat(24)}}); await db.pollOption.update({where:{id:f.polls[0].options[0].id},data:{label:'Weekend'.repeat(28)}}); await accept(page);
  await expect(page.getByText('Location to be decided')).toBeVisible(); await expect(page.getByText('Date to be decided',{exact:false})).toBeVisible();
  for(const width of [320,375,390,430,768,1024,1440]) {
    await page.setViewportSize({width,height:900}); expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    for(const control of await page.locator('button:visible, input:visible, summary:visible').all()) {
      const box=await control.evaluate(el=>(el.matches('input')?el.closest('label')!:el).getBoundingClientRect().toJSON()); expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44); expect(box.left).toBeGreaterThanOrEqual(0);expect(box.right).toBeLessThanOrEqual(width+1);
    }
    if(width===320) await page.screenshot({path:'.local/ux002/after-long-320.png',fullPage:true});
  }
  await page.setViewportSize({width:768,height:900});await page.evaluate(()=>{document.body.style.zoom='2';});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'.local/ux002/after-zoom.png',fullPage:true});
});

test('in-flight submission locks choices and suppresses duplicate form submissions', async ({page}) => {
  const f=await fixture(page); await accept(page); let posts=0; let release!:()=>void; const gate=new Promise<void>(r=>release=r); let started!:()=>void; const waiting=new Promise<void>(r=>started=r);
  await page.route('**/rsvp',async route=>{if(route.request().method()!=='POST') return route.continue(); posts++; started(); await gate; await route.continue();});
  const rsvp=rsvpCard(page); await rsvp.getByRole('radio',{name:'Count me in',exact:true}).check(); await rsvp.getByRole('button',{name:'Save RSVP',exact:true}).click(); await waiting;
  await expect(rsvp.getByRole('radio',{name:'Maybe',exact:true})).toBeDisabled(); await expect(page.getByRole('button',{name:'Refresh outing'})).toBeDisabled();
  await rsvp.locator('form').evaluate(form=>{form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});
  release(); await expect(rsvp.getByText('Your response is saved.')).toBeVisible(); expect(posts).toBe(1); expect(await db.rsvpHistory.count({where:{participantId:f.invitation.invitation.participantId}})).toBe(1);
});
