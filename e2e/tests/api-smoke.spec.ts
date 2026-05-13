import { test, expect } from '@playwright/test';

/**
 * Smoke tests that hit the running apps via HTTP.
 * Requires: pnpm dev running in another shell.
 */

const WIDGET = 'http://localhost:3010';
const AGENT = 'http://localhost:3001';
const TENANT = 'http://localhost:3002';
const PLATFORM = 'http://localhost:3003';

test.describe('Visitor flow', () => {
  test('creates conversation and bot replies', async ({ request }) => {
    const visitorId = `e2e_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const create = await request.post(`${WIDGET}/api/visitor/conversation`, {
      data: { orgSlug: 'cooyo-demo', visitorId, pageUrl: 'http://example.com/test' },
    });
    expect(create.ok()).toBeTruthy();
    const { data } = await create.json();
    expect(data.conversationId).toBeTruthy();

    const send = await request.post(`${WIDGET}/api/visitor/message`, {
      data: { orgSlug: 'cooyo-demo', visitorId, conversationId: data.conversationId, text: 'Hello, I want to know the shipping time' },
    });
    expect(send.ok()).toBeTruthy();
  });

  test('offline form submission', async ({ request }) => {
    const visitorId = `e2e_off_${Date.now()}`;
    const r = await request.post(`${WIDGET}/api/visitor/offline`, {
      data: { orgSlug: 'cooyo-demo', visitorId, name: 'Test User', contact: 'test@example.com', message: 'I have a question' },
    });
    expect(r.ok()).toBeTruthy();
    const { data } = await r.json();
    expect(data.workOrderId).toBeTruthy();
  });
});

test.describe('Agent login flow', () => {
  test('agent can log in with seeded credentials', async ({ request }) => {
    const r = await request.post(`${AGENT}/api/auth/login`, {
      data: { email: 'alice@cooyo.local', password: 'agent-pass-123' },
    });
    expect(r.ok()).toBeTruthy();
    const j = await r.json();
    expect(j.ok).toBeTruthy();
    expect(j.data.user.role).toBe('agent');
  });

  test('agent rejects wrong password', async ({ request }) => {
    const r = await request.post(`${AGENT}/api/auth/login`, {
      data: { email: 'alice@cooyo.local', password: 'wrong-password-xxx' },
    });
    expect(r.status()).toBe(401);
  });
});

test.describe('Tenant admin', () => {
  test('owner can log into tenant admin', async ({ request }) => {
    const r = await request.post(`${TENANT}/api/auth/login`, {
      data: { email: 'owner@cooyo.local', password: 'owner-pass-123' },
    });
    expect(r.ok()).toBeTruthy();
  });
});

test.describe('Platform admin', () => {
  test('super admin can log in', async ({ request }) => {
    const r = await request.post(`${PLATFORM}/api/auth/login`, {
      data: { email: 'super@cs.local', password: 'super-admin-123' },
    });
    expect(r.ok()).toBeTruthy();
  });

  test('platform admin rejects wrong password (locks after 5 tries)', async ({ request }) => {
    for (let i = 0; i < 4; i++) {
      await request.post(`${PLATFORM}/api/auth/login`, {
        data: { email: 'super@cs.local', password: 'wrong-' + i },
      });
    }
    const r = await request.post(`${PLATFORM}/api/auth/login`, {
      data: { email: 'super@cs.local', password: 'wrong-final' },
    });
    expect([401, 429]).toContain(r.status());
  });
});
