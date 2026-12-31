import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
const url = new URL(process.env.DATABASE_URL ?? '');
if (!/^groupos_test_[a-f0-9]{32}$/.test(process.env.GROUPOS_TEST_DATABASE ?? '') || url.pathname !== `/${process.env.GROUPOS_TEST_DATABASE}`) throw new Error('Use disposable dashboard runner');
const db = new PrismaClient();
test.afterAll(async () => db.$disconnect());
const password = 'Synthetic testing password 2468!';
async function workspace(page: Page, name: string) {
  const button = page.getByRole('navigation', {name:'Event sections',exact:true}).getByRole('button',{name,exact:true});
  await expect(button).toBeVisible(); if (await button.getAttribute('aria-pressed') !== 'true') await button.click();
}
async function register(page: Page, fromHome = false) {
  const email = `${randomUUID()}@example.test`;
  if (fromHome) {
    await page.goto('/');
    await page.getByRole('link',{name:'Start planning'}).click();
  } else {
    await page.goto('/account');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
  }
  await page.getByLabel('Name', { exact: true }).fill('Synthetic Organizer'); await page.getByLabel('Email', { exact: true }).fill(email); await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill(email); await page.getByLabel('Password', { exact: true }).fill(password); await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/); await expect(page.getByRole('heading', { name: 'Hello, Synthetic Organizer.' })).toBeVisible();
  return email;
}
async function createEvent(page: Page, title = 'Synthetic park outing') {
  await page.getByRole('button', { name: 'Create event', exact: true }).click();
  await page.getByLabel('Event title').fill(title); await page.getByLabel('Location', { exact: true }).fill('Synthetic park'); await page.getByLabel('Event status').selectOption('OPEN'); await page.getByRole('button', { name: 'Save event', exact: true }).click();
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  return new URL(page.url()).searchParams.get('event')!;
}
async function createPoll(page: Page, kind: string, question: string) {
  await page.getByRole('button', { name: 'Create poll', exact: true }).click(); const form = page.getByRole('form', { name: 'Create poll', exact: true });
  await form.getByLabel('Poll question').fill(question); await form.getByLabel('Poll type').selectOption(kind);
  for (const [i, label] of ['Walk', 'Museum'].entries()) {
    const option = form.getByRole('group', { name: `Option ${i + 1}`, exact: true }); await option.getByLabel('Label', { exact: true }).fill(label);
    if (kind === 'BUDGET') await option.getByLabel('Amount', { exact: true }).fill(String((i + 1) * 25));
    if (kind === 'DATE') { const date = new Date(Date.now() + (i + 2) * 86400000).toISOString().slice(0, 10); await option.getByLabel('Starts at (UTC)').fill(`${date}T12:00`); await option.getByLabel('Ends at (UTC)').fill(`${date}T13:00`); }
  }
  await form.getByRole('button', { name: 'Save poll' }).click(); await expect(page.getByRole('article', { name: question, exact: true })).toBeVisible();
}

test('organizer and participant complete event, invitation, RSVP and poll flows in a real browser', async ({ page, browser, context }) => {
  await register(page, true); await expect(page.getByText('No events here yet')).toBeVisible(); const id = await createEvent(page);
  await page.getByRole('button', { name: 'Edit event', exact: true }).click(); await page.getByLabel('Description', { exact: true }).fill('Bring a picnic.'); await page.getByRole('button', { name: 'Save event' }).click(); await expect(page.getByText('Bring a picnic.', { exact: true })).toBeVisible();
  await workspace(page, 'People'); await page.getByLabel('Participant name').fill('Synthetic Guest');
  const issuance = page.waitForResponse(response => response.url().endsWith('/invitations') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Generate invitation' }).click(); expect((await issuance).status()).toBe(201);
  const link = await page.getByLabel('Invitation link', { exact: true }).inputValue(); expect(link).toContain('/invite#event=');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']); await page.getByRole('button', { name: 'Copy invitation link' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await page.getByRole('button', { name: 'Decisions', exact: true }).click(); await expect(page.getByLabel('Invitation link', { exact: true })).toHaveCount(0);
  await createPoll(page, 'ACTIVITY', 'Which activity?');
  const card = page.getByRole('article', { name: 'Which activity?', exact: true }); await card.getByRole('button', { name: 'Edit poll' }).click(); await page.getByLabel('Poll question').fill('Choose an activity'); await page.getByRole('button', { name: 'Save poll' }).click();
  const guestContext = await browser.newContext(); const guest = await guestContext.newPage();
  try {
    await guest.goto(link); await guest.getByRole('button', { name: 'Accept invitation', exact: true }).click(); await expect(guest.getByText('Welcome, Synthetic Guest.')).toBeVisible();
    await guest.getByRole('radio', { name: 'Count me in', exact: true }).check(); await guest.getByRole('button', { name: 'Save RSVP' }).click(); await expect(guest.getByText('Your response is saved.')).toBeVisible();
    await guest.getByLabel('Walk', { exact: true }).check(); await guest.getByRole('button', { name: 'Save vote', exact: true }).click(); await expect(guest.getByText('Your vote is saved.')).toBeVisible();
    await page.getByRole('button', { name: 'Refresh polls', exact: true }).click(); const updated = page.getByRole('article', { name: 'Choose an activity', exact: true }); await expect(updated.getByText('1 of 1 responded', { exact: true })).toBeVisible();
    await updated.getByRole('button', { name: 'Close poll', exact: true }).click(); await updated.getByRole('button', { name: 'Confirm close poll', exact: true }).click(); await expect(page.getByText('Activity preference · CLOSED', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'People', exact: true }).click(); await page.getByRole('button', { name: 'Refresh event' }).click(); await workspace(page, 'Overview'); await expect(page.getByText('100%', { exact: true })).toBeVisible(); await workspace(page, 'People');
    await page.getByRole('button', { name: 'Response history', exact: true }).click(); await expect(page.getByRole('region', { name: 'Response history' }).getByRole('listitem')).toContainText('YES');
    await page.getByRole('button', { name: 'Reissue for Synthetic Guest', exact: true }).click(); await page.getByRole('button', { name: 'Confirm reissue for synthetic guest', exact: true }).click(); await expect(page.getByLabel('Invitation link', { exact: true })).toBeVisible();
    expect(await page.getByLabel('Invitation link', { exact: true }).inputValue()).not.toBe(link);
    await guest.getByRole('button', { name: 'Refresh polls' }).click(); await expect(guest.getByText(/Participant access is unavailable/)).toBeVisible(); await expect(guest.getByRole('button', { name: 'Save RSVP' })).toHaveCount(0); await expect(guest.getByText('Bring a picnic.', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Revoke for Synthetic Guest', exact: true }).click(); await page.getByRole('button', { name: 'Confirm revoke for synthetic guest', exact: true }).click(); await expect(page.getByLabel('Invitation link', { exact: true })).toHaveCount(0); await expect(page.getByText('Revoked', { exact: true })).toBeVisible();
    await workspace(page, 'Overview'); await page.getByRole('button', { name: 'Cancel event', exact: true }).click(); await page.getByRole('button', { name: 'Confirm cancel event', exact: true }).click(); await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
    expect((await db.event.findUniqueOrThrow({ where: { id } })).status).toBe('CANCELLED');
    expect(await page.evaluate(() => Object.keys(localStorage).length + Object.keys(sessionStorage).length)).toBe(0);
    await page.screenshot({ path: '.local/dashboard-desktop.png', fullPage: true });
  } finally { await guestContext.close(); }
  await page.getByRole('button', { name: 'Sign out', exact: true }).click(); await expect(page).toHaveURL(/\/account$/); await page.goto('/dashboard'); await expect(page.getByRole('heading', { name: 'Sign in to continue' })).toBeVisible();
});

test('coordination updates after participant responses and removes stale insights on failure and expiry', async ({ page, browser }) => {
  const email = await register(page); await createEvent(page, 'Coordination outing');
  const center = page.getByRole('region', { name: 'Coordination Action Center' });
  await workspace(page, 'Action Center'); await expect(center.getByText('0 active coordination issues')).toBeVisible();
  await workspace(page, 'People'); await page.getByLabel('Participant name').fill('Coordination Guest');
  await page.getByRole('button', { name: 'Generate invitation' }).click();
  const link = await page.getByLabel('Invitation link', { exact: true }).inputValue();
  await workspace(page, 'Action Center'); await expect(center.getByRole('article', { name: 'Awaiting RSVPs' })).toBeVisible();
  const guestContext = await browser.newContext(); const guest = await guestContext.newPage();
  try {
    await guest.goto(link); await guest.getByRole('button', { name: 'Accept invitation', exact: true }).click();
    await guest.getByRole('radio', { name: 'Count me in', exact: true }).check(); await guest.getByRole('button', { name: 'Save RSVP' }).click();
    await expect(guest.getByText('Your response is saved.')).toBeVisible();
    await workspace(page, 'Action Center'); await center.getByRole('button', { name: 'Refresh coordination' }).click(); await workspace(page, 'Action Center'); await expect(center.getByText('0 active coordination issues')).toBeVisible();
    await guest.getByRole('radio', { name: 'Maybe', exact: true }).check(); await guest.getByRole('button', { name: 'Save RSVP' }).click();
    await expect(guest.getByText('Your response is saved.')).toBeVisible();
    await workspace(page, 'People'); await page.getByLabel('Participant name').fill('Outstanding Guest'); await page.getByRole('button', { name: 'Generate invitation' }).click();
    await workspace(page, 'Action Center'); await expect(center.getByRole('article', { name: 'Awaiting RSVPs' })).toBeVisible();
    await page.getByRole('button', { name: 'Decisions', exact: true }).click(); // Clear invitation secret before screenshots.
    await page.screenshot({ path: '.local/coordination-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: '.local/coordination-mobile.png', fullPage: true });
    await page.route('**/coordination', route => route.abort());
    await workspace(page, 'Action Center'); await center.getByRole('button', { name: 'Refresh coordination' }).click();
    await workspace(page, 'Action Center'); await expect(center.getByRole('alert')).toContainText('Previous suggestions have been cleared');
    await workspace(page, 'Action Center'); await expect(center.getByRole('article')).toHaveCount(0);
    await page.unroute('**/coordination'); await workspace(page, 'Action Center'); await center.getByRole('button', { name: 'Refresh coordination' }).click();
    await workspace(page, 'Action Center'); await expect(center.getByRole('article')).toHaveCount(1);
    await db.authSession.updateMany({ where: { user: { email } }, data: { expiresAt: new Date(0) } });
    await workspace(page, 'Action Center'); await center.getByRole('button', { name: 'Refresh coordination' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in to continue' })).toBeVisible(); await expect(center).toHaveCount(0);
  } finally { await guestContext.close(); }
});

test('mobile dashboard supports typed date and budget polls, cancellation, and keyboard navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await register(page); await createEvent(page, 'Mobile outing'); await page.getByRole('button', { name: 'Decisions', exact: true }).click();
  await createPoll(page, 'DATE', 'Available times?'); await createPoll(page, 'BUDGET', 'Budget preference?');
  const budget = page.getByRole('article', { name: 'Budget preference?', exact: true }); await expect(budget.getByText(/25.00 USD/)).toBeVisible();
  await budget.getByRole('button', { name: 'Cancel poll', exact: true }).click(); await budget.getByRole('button', { name: 'Confirm cancel poll', exact: true }).click(); await expect(page.getByText('Budget preference · CANCELLED')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.keyboard.press('Control+Home'); await page.getByRole('link', { name: 'Skip to content' }).focus(); await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.screenshot({ path: '.local/dashboard-mobile.png', fullPage: true });
});

test('expired sessions clear private data and other organizers cannot open an event', async ({ page, browser }) => {
  const email = await register(page); const id = await createEvent(page, 'Private outing');
  const outsider = await browser.newContext(); const other = await outsider.newPage();
  try { await register(other); await other.goto(`/dashboard?event=${id}`); await expect(other.getByText('Event not found', { exact: true })).toBeVisible(); await expect(other.getByRole('heading', { name: 'Private outing', exact: true })).toHaveCount(0); } finally { await outsider.close(); }
  await db.authSession.updateMany({ where: { user: { email } }, data: { expiresAt: new Date(0) } });
  await page.getByRole('button', { name: 'Refresh event' }).click(); await expect(page.getByRole('heading', { name: 'Sign in to continue' })).toBeVisible(); await expect(page.getByRole('heading', { name: 'Private outing', exact: true })).toHaveCount(0);
});

test('loading, network failures and stale poll edits show recoverable states without silent retries', async ({ page }) => {
  await register(page); await createEvent(page, 'Error-state outing'); await page.getByRole('button', { name: 'Decisions', exact: true }).click(); await createPoll(page, 'ACTIVITY', 'Original question?');
  await page.getByRole('button', { name: 'Edit poll' }).click(); const id = new URL(page.url()).searchParams.get('event')!; await db.poll.updateMany({ where: { eventId: id }, data: { version: { increment: 1 } } });
  await page.getByLabel('Poll question').fill('Stale question'); await page.getByRole('button', { name: 'Save poll' }).click(); await expect(page.getByText(/Poll changed; reload before editing/)).toBeVisible();
  await page.getByRole('button', { name: 'Reconcile server state and discard local edits' }).click(); await expect(page.getByRole('button', {name:'Overview',exact:true})).toHaveAttribute('aria-pressed','true'); await workspace(page, 'Decisions');
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/v1/events/*/polls?*', async route => { await gate; await route.continue(); });
  try { await page.getByRole('button', { name: 'Refresh polls', exact: true }).click(); await expect(page.getByText('Loading polls…', { exact: true })).toBeVisible(); } finally { release(); }
  await expect(page.getByRole('article', { name: 'Original question?', exact: true })).toBeVisible(); await page.unroute('**/api/v1/events/*/polls?*');
  await page.route('**/api/v1/events/*/polls?*', route => route.abort()); await page.getByRole('button', { name: 'Refresh polls', exact: true }).click(); await expect(page.getByText('Unable to reach GroupOS. Check your connection and refresh.', { exact: true })).toBeVisible(); await page.unroute('**/api/v1/events/*/polls?*'); await page.getByRole('button', { name: 'Refresh polls', exact: true }).click(); await expect(page.getByRole('article', { name: 'Original question?', exact: true })).toBeVisible();
});

test('failed issuance retains input and failed reissue keeps confirmation open without success', async ({ page }) => {
  await register(page); const eventId = await createEvent(page);
  const endpoint = `**/api/v1/events/${eventId}/invitations`;
  await page.route(endpoint, route => route.request().method() === 'POST' ? route.fulfill({ status: 503, json: { error: 'Synthetic issuance failure' } }) : route.continue());
  await workspace(page, 'People'); await page.getByLabel('Participant name').fill('Retained guest'); await page.getByLabel('Link validity (hours)').fill('24');
  await page.getByRole('button', { name: 'Generate invitation' }).click();
  await expect(page.getByText(/Synthetic issuance failure/)).toBeVisible();
  await expect(page.getByLabel('Participant name')).toHaveValue('Retained guest'); await expect(page.getByLabel('Link validity (hours)')).toHaveValue('24');
  expect(await db.participant.count({ where: { eventId } })).toBe(0);
  await page.unroute(endpoint); await page.getByRole('button', { name: 'Reconcile server state and discard local edits' }).click(); await expect(page.getByRole('button',{name:'Overview',exact:true})).toHaveAttribute('aria-pressed','true'); await workspace(page,'People'); await page.getByLabel('Participant name').fill('Retained guest'); await page.getByRole('button', { name: 'Generate invitation' }).click(); await expect(page.getByLabel('Invitation link', { exact: true })).toBeVisible();
  await page.route(endpoint, route => route.request().method() === 'POST' ? route.fulfill({ status: 503, json: { error: 'Synthetic reissue failure' } }) : route.continue());
  await page.getByRole('button', { name: 'Reissue for Retained guest', exact: true }).click(); await page.getByRole('button', { name: 'Confirm reissue for retained guest', exact: true }).click();
  const confirmation = page.getByRole('group', { name: 'Confirm Reissue for Retained guest', exact: true });
  await expect(confirmation).toBeVisible(); await expect(confirmation.getByText(/Synthetic reissue failure/)).toBeVisible();
  await expect(page.getByLabel('Invitation link', { exact: true })).toHaveCount(0);
  expect(await db.invitationToken.count({ where: { eventId } })).toBe(1);
});

test('revoked metadata clears invitation secrets and failed refreshes remove actionable stale state', async ({ page }) => {
  await register(page); const eventId = await createEvent(page, 'Refresh safety');
  await workspace(page, 'People'); await page.getByLabel('Participant name').fill('Refresh guest'); await page.getByRole('button', { name: 'Generate invitation' }).click(); await expect(page.getByLabel('Invitation link', { exact: true })).toBeVisible();
  await db.invitationToken.updateMany({ where: { eventId }, data: { revokedAt: new Date() } }); await page.getByRole('button', { name: 'Refresh event' }).click();
  await expect(page.getByText('Revoked', { exact: true })).toBeVisible(); await expect(page.getByLabel('Invitation link', { exact: true })).toHaveCount(0);
  await page.route(`**/api/v1/events/${eventId}/invitations`, route => route.abort()); await page.getByRole('button', { name: 'Refresh event' }).click();
  await expect(page.getByText('Unable to reach GroupOS. Check your connection and refresh.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reissue for Refresh guest', exact: true })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Generate invitation' })).toBeDisabled();
  await page.unroute(`**/api/v1/events/${eventId}/invitations`); await page.getByRole('button', { name: 'Refresh event' }).click(); await expect(page.getByRole('button', { name: 'Generate invitation' })).toBeEnabled();
  await page.getByRole('button', { name: 'Decisions', exact: true }).click(); await createPoll(page, 'ACTIVITY', 'Fresh decisions');
  await page.route(`**/api/v1/events/${eventId}/polls?*`, route => route.abort()); await page.getByRole('button', { name: 'Refresh polls', exact: true }).click();
  await expect(page.getByText('Unable to reach GroupOS. Check your connection and refresh.', { exact: true })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Fresh decisions' })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Create poll', exact: true })).toHaveCount(0);
  await page.unroute(`**/api/v1/events/${eventId}/polls?*`);
  await page.route(`**/api/v1/events/${eventId}`, route => route.fulfill({ status: 404, json: { error: 'Event not found' } })); await page.getByRole('button', { name: 'Refresh event' }).click();
  await expect(page.getByText('Event not found', { exact: true })).toBeVisible(); await expect(page.getByRole('heading', { name: 'Refresh safety', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cancel event', exact: true })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Retry event' })).toBeVisible();
  const owner = await db.event.findUniqueOrThrow({ where: { id: eventId } });
  await db.event.createMany({ data: Array.from({ length: 20 }, (_, i) => ({ organizerId: owner.organizerId, title: `Pagination fixture ${i}` })) });
  await page.getByRole('button', { name: 'All events' }).click(); await expect(page.getByRole('button', { name: 'Open event', exact: true })).toHaveCount(20);
  await page.route('**/api/v1/events?limit=20&offset=20', route => route.abort()); await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry loading events' })).toBeVisible(); await expect(page.getByRole('button', { name: 'Open event', exact: true })).toHaveCount(0);
});

test('poll editing preserves UTC seconds and milliseconds, including the deadline', async ({ page }) => {
  await register(page); const eventId = await createEvent(page); await page.getByRole('button', { name: 'Decisions', exact: true }).click(); await createPoll(page, 'DATE', 'Precise timing');
  const poll = await db.poll.findFirstOrThrow({ where: { eventId }, include: { options: { orderBy: { position: 'asc' } } } });
  const start = new Date(Date.now() + 5 * 86400000); start.setUTCSeconds(23, 456); const end = new Date(start.getTime() + 3600000); const deadline = new Date(start.getTime() - 86400000);
  await db.pollOption.update({ where: { id: poll.options[0].id }, data: { startsAt: start, endsAt: end } }); await db.poll.update({ where: { id: poll.id }, data: { closesAt: deadline } });
  await page.getByRole('button', { name: 'Refresh polls', exact: true }).click(); await page.getByRole('button', { name: 'Edit poll', exact: true }).click();
  const form = page.getByRole('form', { name: 'Edit poll', exact: true });
  await expect(form.getByLabel('Closing deadline (UTC, optional)')).toHaveValue(deadline.toISOString().slice(0, -1));
  await expect(form.getByRole('group', { name: 'Option 1', exact: true }).getByLabel('Starts at (UTC)')).toHaveValue(start.toISOString().slice(0, -1));
  await form.getByLabel('Poll question').fill('Precise timing updated'); await form.getByRole('button', { name: 'Save poll' }).click(); await expect(page.getByRole('heading', { name: 'Precise timing updated', exact: true })).toBeVisible();
  const updated = await db.poll.findUniqueOrThrow({ where: { id: poll.id }, include: { options: { orderBy: { position: 'asc' } } } });
  expect(updated.closesAt?.toISOString()).toBe(deadline.toISOString()); expect(updated.options[0].startsAt?.toISOString()).toBe(start.toISOString()); expect(updated.options[0].endsAt?.toISOString()).toBe(end.toISOString());
});


test('recommendations require explicit generation and decisions never execute actions', async ({ page }) => {
  await register(page); const id = await createEvent(page, 'Recommendation review');
  const section = page.getByRole('region', { name: 'AI Recommendations', exact: true });
  await workspace(page, 'Action Center'); await expect(section.getByText('No saved recommendations. Generation occurs only when you request it.')).toBeVisible();
  expect(await db.recommendation.count({ where: { eventId: id } })).toBe(0);
  await workspace(page, 'People'); await page.getByLabel('Participant name').fill('Synthetic recommendation guest');
  await page.getByRole('button', { name: 'Generate invitation', exact: true }).click();
  await expect(page.getByLabel('Invitation link', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Decisions', exact: true }).click();
  await workspace(page, 'Action Center'); await section.getByRole('button', { name: 'Generate recommendations', exact: true }).click();
  await workspace(page, 'Action Center'); await expect(section.getByText('Local deterministic test output \u2014 not live AI')).toBeVisible();
  await workspace(page, 'Action Center'); await section.getByRole('button', { name: 'Approve recommendation', exact: true }).click();
  await workspace(page, 'Action Center'); await expect(section.getByText('Approved', { exact: true })).toBeVisible();
  expect(await db.rsvp.count({ where: { participant: { eventId: id } } })).toBe(0);
  expect(await db.recommendation.count({ where: { eventId: id, status: 'APPROVED' } })).toBe(1);
  await page.screenshot({ path: '.local/recommendations-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await workspace(page, 'Action Center'); await expect(section.getByRole('button', { name: 'Generate recommendations', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: '.local/recommendations-mobile.png' });
  await page.route(`**/events/${id}/recommendations`, route => route.abort());
  await workspace(page, 'Action Center'); await section.getByRole('button', { name: 'Refresh recommendations', exact: true }).click();
  await workspace(page, 'Action Center'); await expect(section.getByRole('alert')).toBeVisible();
  await workspace(page, 'Action Center'); await expect(section.getByText('Approved', { exact: true })).toHaveCount(0);
});

test('recommendation replies cannot restore private cards after event switching or logout', async ({ page }) => {
  await register(page); const id = await createEvent(page, 'Old recommendation event');
  const section = page.getByRole('region', { name: 'AI Recommendations', exact: true });
  await workspace(page, 'Action Center'); await expect(section.getByText('No saved recommendations. Generation occurs only when you request it.')).toBeVisible();
  let release!: () => void; let entered!: () => void;
  const gate = new Promise<void>(r => { release = r; }); const ready = new Promise<void>(r => { entered = r; });
  await page.route(`**/events/${id}/recommendations`, async route => {
    entered(); await gate; await route.fulfill({ json: { provider: 'local-test', limit: 100, recommendations: [{ id: 'synthetic-old', summary: 'Superseded private recommendation', rationale: 'Old evidence', status: 'PENDING', version: 0, provider: 'local-test', stale: false, evidence: [] }] } });
  });
  await workspace(page, 'Action Center'); await section.getByRole('button', { name: 'Refresh recommendations', exact: true }).click(); await ready;
  await page.getByRole('button', { name: 'All events' }).click();
  await createEvent(page, 'New recommendation event'); release();
  await expect(page.getByText('Superseded private recommendation')).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/account$/); await expect(page.getByRole('region', { name: 'AI Recommendations', exact: true })).toHaveCount(0);
});


test('legacy rule recommendations retain provenance and cannot be approved without evidence', async ({ page }) => {
  await register(page); const eventId = await createEvent(page, 'Legacy recommendation review');
  const legacy = await db.recommendation.create({ data: { eventId, source: 'RULE', summary: 'Legacy deterministic suggestion', rationale: 'Historical rule evidence' } });
  const section = page.getByRole('region', { name: 'AI Recommendations', exact: true });
  await workspace(page, 'Action Center'); await section.getByRole('button', { name: 'Refresh recommendations', exact: true }).click();
  await workspace(page, 'Action Center'); await expect(section.getByText('Deterministic rule recommendation', { exact: true })).toBeVisible();
  await workspace(page, 'Action Center'); await expect(section.getByText('AI output: legacy', { exact: true })).toHaveCount(0);
  await workspace(page, 'Action Center'); await expect(section.getByRole('button', { name: 'Approve recommendation', exact: true })).toBeDisabled();
  await workspace(page, 'Action Center'); await section.getByRole('button', { name: 'Dismiss recommendation', exact: true }).click();
  await workspace(page, 'Action Center'); await expect(section.getByText('Dismissed', { exact: true })).toBeVisible();
  expect((await db.recommendation.findUniqueOrThrow({ where: { id: legacy.id } })).source).toBe('RULE');
});


test('recommendation history pagination preserves access to older pending decisions', async ({ page }) => {
  await register(page); const eventId = await createEvent(page, 'Recommendation history');
  const pending = await db.recommendation.create({ data: { eventId, source: 'RULE', summary: 'Older pending decision', rationale: 'Synthetic history' } });
  await db.recommendation.createMany({ data: Array.from({ length: 101 }, (_, n) => ({ eventId, source: 'RULE' as const, status: 'APPROVED' as const,
    summary: `Newer history ${n}`, rationale: 'Synthetic history', createdAt: new Date(Date.now() + 10000) })) });
  const section = page.getByRole('region', { name: 'AI Recommendations', exact: true });
  await workspace(page, 'Action Center'); await section.getByRole('button', { name: 'Refresh recommendations', exact: true }).click();
  await workspace(page, 'Action Center'); await expect(section.getByRole('heading', { name: 'Older pending decision', exact: true })).toHaveCount(0);
  await workspace(page, 'Action Center'); await section.getByRole('button', { name: 'Older recommendations', exact: true }).click();
  await workspace(page, 'Action Center'); await expect(section.getByRole('heading', { name: 'Older pending decision', exact: true })).toBeVisible();
  await workspace(page, 'Action Center'); await expect(section.getByRole('button', { name: 'Older recommendations', exact: true })).toHaveCount(0);
  await workspace(page, 'Action Center'); await section.getByRole('button', { name: 'Newest recommendations', exact: true }).click();
  await workspace(page, 'Action Center'); await expect(section.getByRole('heading', { name: 'Older pending decision', exact: true })).toHaveCount(0);
  await workspace(page, 'Action Center'); await section.getByRole('button', { name: 'Older recommendations', exact: true }).click();
  await workspace(page, 'Action Center'); await section.getByRole('button', { name: 'Dismiss recommendation', exact: true }).click();
  await workspace(page, 'Action Center'); await expect(section.getByRole('button', { name: 'Older recommendations', exact: true })).toBeVisible();
  expect((await db.recommendation.findUniqueOrThrow({ where: { id: pending.id } })).status).toBe('DISMISSED');
});


test('design system responsive synthetic surfaces', async ({ page, browser }) => {
  const phase = 'after';
  async function capture(view: Page, name: string) {
    for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
      await view.setViewportSize({ width, height: 900 });
      expect(await view.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} overflow at ${width}`).toBe(true);
      const controls = view.locator('button:visible, select:visible, input:visible, nav a:visible');
      for (const control of await controls.all()) {
        const metrics = await control.evaluate(el => {
          const choice = el.matches('input[type=checkbox],input[type=radio]');
          const box = (choice ? el.closest('label')! : el).getBoundingClientRect();
          return { left: box.left, right: box.right, width: box.width, height: box.height };
        });
        expect(metrics.width, `${name} touch width`).toBeGreaterThanOrEqual(44);
        expect(metrics.height, `${name} touch height`).toBeGreaterThanOrEqual(44);
        expect(metrics.left).toBeGreaterThanOrEqual(0); expect(metrics.right).toBeLessThanOrEqual(width + 1);
      }
      if (width === 390 || width === 1440) await view.screenshot({ path: `.local/ux001/${phase}-${name}-${width}.png`, fullPage: true });
    }
  }
  await page.goto('/'); await capture(page, 'home');
  await page.goto('/account'); await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible(); await capture(page, 'account');
  await register(page); const eventId = await createEvent(page, 'Synthetic weekend outing');
  await workspace(page, 'People'); await page.getByLabel('Participant name').fill('Synthetic Guest');
  await page.getByRole('button', { name: 'Generate invitation', exact: true }).click();
  await expect(page.getByLabel('Invitation link', { exact: true })).toBeVisible();
  const link = await page.getByLabel('Invitation link', { exact: true }).inputValue();
  await page.getByRole('button', { name: 'Decisions', exact: true }).click();
  await createPoll(page, 'DATE', 'When can you join?');
  await capture(page, 'dashboard');
  expect(await page.locator('.tabs').evaluate(el => parseFloat(getComputedStyle(el).gap))).toBeGreaterThanOrEqual(8);
  const context = await browser.newContext(); const guest = await context.newPage();
  try {
    await guest.goto(link); await expect(guest.getByRole('button', { name: 'Accept invitation', exact: true })).toBeVisible();
    await expect(guest.getByText('Synthetic weekend outing', { exact: true })).toHaveCount(0);
    await expect(guest.getByRole('status')).toHaveText('Accept this invitation to view your outing.');
    await expect(guest.getByRole('status')).toHaveClass(/tone-info/);
    await capture(guest, 'invitation');
    await guest.getByRole('button', { name: 'Accept invitation', exact: true }).click();
    await expect(guest.getByText('Welcome, Synthetic Guest.')).toBeVisible();
    await expect(guest.getByRole('button', { name: 'Save vote', exact: true })).toBeVisible();
    await capture(guest, 'participant');
    const fieldset = await guest.getByRole('group', { name: 'When can you join?', exact: true }).boundingBox();
    const refresh = await guest.getByRole('button', { name: 'Refresh polls', exact: true }).boundingBox();
    expect(refresh!.y - (fieldset!.y + fieldset!.height)).toBeGreaterThanOrEqual(12);
    await expect(guest.getByText('You have not voted yet.')).toBeVisible();
    await expect(guest.getByRole('button', { name: 'Save vote', exact: true })).toBeDisabled();
    await guest.getByRole('checkbox', { name: 'None of these dates work for me', exact: true }).check();
    await guest.getByRole('button', { name: 'Save vote', exact: true }).click();
    await expect(guest.getByText('Saved availability: none of these dates work for you.')).toBeVisible();
    await expect(guest.getByRole('status').filter({ hasText: 'Your vote is saved.' })).toHaveClass(/tone-success/);
    await guest.getByRole('radio', { name: 'Maybe', exact: true }).check();
    await guest.getByRole('button', { name: 'Save RSVP', exact: true }).click();
    await expect(guest.getByRole('status').filter({ hasText: 'Your response is saved.' })).toHaveClass(/tone-success/);
    expect(await db.pollBallot.count({ where: { eventId, version: 1 } })).toBe(1);
    expect(await db.vote.count({ where: { eventId } })).toBe(0);
    // Long unbroken user content must wrap without clipping navigation or actions.
    await db.event.update({ where: { id: eventId }, data: { title: 'Synthetic'.repeat(20) } });
    await page.getByRole('button', { name: 'Refresh event', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Synthetic'.repeat(20), exact: true })).toBeVisible();
    for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  } finally { await context.close(); }
});


test('shared controls support keyboard focus, labelled fields, announcements and reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/account');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await page.keyboard.press('Tab'); await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter'); await expect(page.locator('main')).toBeFocused();
  await page.keyboard.press('Tab'); await expect(page.getByLabel('Email', { exact: true })).toBeFocused();
  expect(await page.getByLabel('Email', { exact: true }).evaluate(el => getComputedStyle(el).outlineStyle)).toBe('solid');
  await page.keyboard.press('Tab'); await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAccessibleDescription(/15.*128 characters/);
  await page.keyboard.press('Tab'); await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeFocused();
  expect(await page.getByRole('button', { name: 'Sign in', exact: true }).evaluate(el => getComputedStyle(el).transitionDuration)).toBe('0s');
  await page.route('**/api/v1/auth/login', route => route.fulfill({ status: 401, json: { error: 'Invalid credentials' } }));
  await page.getByLabel('Email', { exact: true }).fill('synthetic@example.test');
  await page.getByLabel('Password', { exact: true }).fill('Synthetic testing password 2468!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Invalid credentials');
  await expect(page.getByRole('main').getByRole('alert')).toHaveAttribute('aria-live', 'assertive');
  await page.getByLabel('Email', { exact: true }).fill('');
  await page.getByLabel('Password', { exact: true }).fill('');
  // CSS 200% zoom exercises Chromium layout scaling, separately from narrow viewport reflow.
  await page.setViewportSize({ width: 768, height: 900 });
  await page.evaluate(() => { document.body.style.zoom = '2'; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await page.screenshot({ path: '.local/ux001/after-account-200-percent.png', fullPage: true });
});

test('design token foregrounds and control boundaries meet contrast thresholds', async ({ page }) => {
  await page.goto('/');
  const values = await page.evaluate(() => {
    const css = getComputedStyle(document.documentElement);
    const keys = ['ink','canvas','surface','muted','primary','accent','success','success-bg','warning','warning-bg','error','error-bg','info','info-bg','control-border','focus-color'];
    return Object.fromEntries(keys.map(key => [key, css.getPropertyValue(`--${key}`).trim()]));
  });
  const luminance = (hex: string) => {
    const rgb = hex.replace('#','').match(/../g)!.map(channel => parseInt(channel, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
  };
  for (const [fg,bg,minimum] of [
    ['ink','canvas',4.5], ['ink','surface',4.5], ['muted','surface',4.5], ['muted','canvas',4.5],
    ['surface','primary',4.5], ['primary','surface',4.5], ['ink','accent',4.5],
    ['success','success-bg',4.5], ['warning','warning-bg',4.5], ['error','error-bg',4.5], ['info','info-bg',4.5],
    ['control-border','surface',3], ['focus-color','surface',3], ['focus-color','canvas',3],
  ] as const) {
    const a = luminance(values[fg]), b = luminance(values[bg]);
    expect((Math.max(a,b) + .05) / (Math.min(a,b) + .05), `${fg} on ${bg}`).toBeGreaterThanOrEqual(minimum);
  }
  const primary = page.getByRole('link', { name: 'Start planning' });
  expect(await primary.evaluate(el => ({ foreground: getComputedStyle(el).color, background: getComputedStyle(el).backgroundColor })))
    .toEqual({ foreground: 'rgb(255, 255, 255)', background: 'rgb(17, 94, 89)' });
});


test('semantic feedback keeps stable announcement channels and clears stale messages', async ({ page }) => {
  await page.goto('/account');
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
  const alert = page.getByRole('main').getByRole('alert'); const status = page.getByRole('status');
  await expect(alert).toHaveText(''); await expect(status).toHaveText('');
  const alertNode = await alert.elementHandle(); const statusNode = await status.elementHandle();
  await page.route('**/api/v1/auth/login', route => route.fulfill({ status: 401, json: { error: 'Invalid credentials' } }));
  await page.getByLabel('Email', { exact: true }).fill('synthetic@example.test');
  await page.getByLabel('Password', { exact: true }).fill('Synthetic testing password 2468!');
  await page.getByLabel('Password', { exact: true }).press('Enter');
  await expect(alert).toHaveText('Invalid credentials'); await expect(alert).toHaveClass(/tone-error/);
  await expect(alert).toHaveAttribute('aria-live', 'assertive'); await expect(alert).toHaveAttribute('aria-atomic', 'true');
  await expect(status).toHaveText(''); await expect(page.getByText('Invalid credentials', { exact: true })).toHaveCount(1);
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  await page.getByLabel('Email', { exact: true }).fill(''); await page.getByLabel('Password', { exact: true }).fill('');
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `.local/ux001/after-authentication-error-${width}.png`, fullPage: true });
  }
  await page.getByRole('button', { name: 'Forgot password?', exact: true }).click();
  await expect(alert).toHaveText(''); await expect(status).toHaveText('');
  const generic = 'If the account exists, recovery instructions will be sent.';
  await page.route('**/api/v1/auth/forgot', route => route.fulfill({ status: 200, json: { message: generic } }));
  await page.getByLabel('Email', { exact: true }).fill('synthetic@example.test');
  await page.getByRole('button', { name: 'Send reset instructions', exact: true }).click();
  await expect(status).toHaveText(generic); await expect(status).toHaveClass(/tone-success/);
  await expect(status).toHaveAttribute('aria-live', 'polite'); await expect(status).toHaveAttribute('aria-atomic', 'true');
  await expect(alert).toHaveText(''); await expect(page.getByText(generic, { exact: true })).toHaveCount(1);
  expect(await alertNode!.evaluate(el => el === document.querySelector('main [role=alert]'))).toBe(true);
  expect(await statusNode!.evaluate(el => el === document.querySelector('[role=status]'))).toBe(true);
});

test('landing navigation, signup and recovery work by keyboard at narrow widths', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await expect(page.getByText('EXAMPLE EVENT')).toBeVisible();
  await page.setViewportSize({width:768,height:900});
  await page.evaluate(()=>document.documentElement.style.zoom='2');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const preview=await page.getByLabel('Example event').boundingBox();
  const start=await page.getByRole('link',{name:'Start planning'}).boundingBox();
  expect(preview!.y).toBeGreaterThan(start!.y+start!.height);
  await page.evaluate(()=>document.documentElement.style.zoom='');
  const how = page.getByRole('link',{name:'See how it works'});
  await how.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#how')).toBeFocused();
  await page.getByRole('link',{name:'Create your organizer account'}).click();
  await expect(page.getByLabel('Name',{exact:true})).toBeVisible();
  await expect(page.getByLabel('Password',{exact:true})).toHaveAttribute('autocomplete','new-password');
  for (const width of [320,375,390,430,768,1024,1440]) {
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.locator('button').evaluateAll(buttons=>buttons.every(b=>b.getBoundingClientRect().height>=44))).toBe(true);
  }
  await page.getByRole('button',{name:'Forgot password?'}).click();
  await expect(page.getByRole('heading',{name:'Recover your account'})).toBeVisible();
  await page.goto('/');
  await page.getByRole('link',{name:'Sign in',exact:true}).click();
  await expect(page.getByLabel('Password',{exact:true})).toHaveAttribute('autocomplete','current-password');
});

test('only a complete empty first page offers first-event guidance', async ({page}) => {
  await page.route('**/auth/me',r=>r.fulfill({json:{user:{name:'Jordan'}}}));
  let result:unknown = {events:[]};
  await page.route('**/events?limit=20&offset=*',r=>r.fulfill({json:result}));
  await page.goto('/dashboard');
  const welcome = page.getByText('No events here yet');
  const retry = page.getByRole('button',{name:'Retry loading events'});
  await expect(retry).toBeVisible();
  await expect(welcome).toHaveCount(0);
  result={events:[],offset:20,limit:20};
  await retry.click();
  await expect(retry).toBeVisible();
  await expect(welcome).toHaveCount(0);
  result={events:Array.from({length:20},(_,i)=>({id:randomUUID(),title:'Trip '+i,status:'DRAFT',description:null,location:null,startsAt:null,endsAt:null,timeZone:'UTC'})),offset:0,limit:20};
  await retry.click();
  await expect(page.getByRole('button',{name:'Open event'})).toHaveCount(20);
  result={events:[],offset:20,limit:20};
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(page.getByText('No more events on this page.')).toBeVisible();
  await expect(welcome).toHaveCount(0);
});

test('retrying an unavailable event list keeps unfinished creation details', async ({page}) => {
  await page.route('**/auth/me',r=>r.fulfill({json:{user:{name:'Sam'}}}));
  let available=false;
  await page.route('**/events?limit=20&offset=0',r=>available
    ? r.fulfill({json:{events:[],limit:20,offset:0}})
    : r.fulfill({status:503,json:{error:'List unavailable'}}));
  await page.goto('/dashboard');
  await expect(page.getByText('List unavailable')).toBeVisible();
  await expect(page.getByText('No events here yet')).toHaveCount(0);
  await page.getByRole('button',{name:'Create event',exact:true}).click();
  const title=page.getByLabel('Event title');
  await title.fill('Weekend draft');
  available=true;
  await page.getByRole('button',{name:'Retry loading events'}).click();
  await expect(page.getByText('Start with a name.',{exact:false})).toBeVisible();
  await expect(title).toHaveValue('Weekend draft');
  await page.getByRole('button',{name:'Discard edits'}).click();
  await expect(page.getByText('No events here yet')).toBeVisible();
});
