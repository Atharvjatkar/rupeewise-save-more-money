'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createServer, computeDashboard, createEmptyStore } = require('../server');

async function startTestServer(options = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rupeewise-test-'));
  const dataPath = options.dataPath || path.join(tmpDir, 'store.json');
  const server = createServer({
    dataPath,
    seedIfMissing: options.seedIfMissing ?? false,
    sarvamApiKey: options.sarvamApiKey ?? '',
    fetchImpl: options.fetchImpl,
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    server,
    baseUrl,
    dataPath,
    tmpDir,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

async function requestJson(baseUrl, pathname, options = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const body = await res.json();
  return { status: res.status, body };
}

describe('RupeeWise Static & Health Checks', () => {
  let ctx;

  beforeEach(async () => {
    ctx = await startTestServer({ seedIfMissing: true });
  });

  afterEach(async () => {
    await ctx.close();
  });

  it('serves index.html, styles.css, and app.js', async () => {
    const htmlRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-type'), /text\/html/);
    const html = await htmlRes.text();
    assert.match(html, /RupeeWise/);

    const cssRes = await fetch(`${ctx.baseUrl}/styles.css`);
    assert.equal(cssRes.status, 200);
    assert.match(cssRes.headers.get('content-type'), /text\/css/);

    const jsRes = await fetch(`${ctx.baseUrl}/app.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get('content-type'), /application\/javascript/);
  });

  it('returns 404 for missing static files and blocks path traversal', async () => {
    const missing = await fetch(`${ctx.baseUrl}/does-not-exist.txt`);
    assert.equal(missing.status, 404);

    const traversal = await fetch(`${ctx.baseUrl}/../package.json`);
    assert.ok([403, 404].includes(traversal.status));
  });

  it('reports health status', async () => {
    const { status, body } = await requestJson(ctx.baseUrl, '/api/health');
    assert.equal(status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.app, 'RupeeWise');
  });
});

describe('RupeeWise 50/30/20 Budget Math & Transactions API', () => {
  let ctx;

  beforeEach(async () => {
    ctx = await startTestServer({ seedIfMissing: false });
  });

  afterEach(async () => {
    await ctx.close();
  });

  it('computes accurate 50/30/20 percentages and targets', () => {
    const store = createEmptyStore();
    store.profile.monthlyIncomeGoal = 100000;
    store.transactions = [
      { id: '1', type: 'income', bucket: 'income', category: 'Salary', description: 'Pay', amount: 100000, date: '2026-04-01' },
      { id: '2', type: 'expense', bucket: 'needs', category: 'Rent', description: 'Rent', amount: 45000, date: '2026-04-02' },
      { id: '3', type: 'expense', bucket: 'wants', category: 'Dining', description: 'Dinner', amount: 35000, date: '2026-04-03' },
      { id: '4', type: 'expense', bucket: 'savings', category: 'SIP', description: 'Index', amount: 20000, date: '2026-04-04' },
    ];

    const d = computeDashboard(store);
    assert.equal(d.summary.loggedIncome, 100000);
    assert.equal(d.breakdown.needs.pctOfIncome, 45);
    assert.equal(d.breakdown.needs.status, 'on-track');
    assert.equal(d.breakdown.wants.pctOfIncome, 35);
    assert.equal(d.breakdown.wants.status, 'watch');
    assert.equal(d.breakdown.wants.variance, 5000);
    assert.equal(d.breakdown.savings.pctOfIncome, 20);
    assert.equal(d.breakdown.savings.status, 'on-track');
    assert.equal(d.summary.unallocatedBalance, 0);
  });

  it('logs and deletes transactions and rejects invalid payloads', async () => {
    const incomeRes = await requestJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        type: 'income',
        category: 'Salary',
        description: 'April Salary',
        amount: 80000,
        date: '2026-04-01',
      }),
    });
    assert.equal(incomeRes.status, 201);
    assert.equal(incomeRes.body.transaction.bucket, 'income');

    const expRes = await requestJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        type: 'expense',
        category: 'Groceries',
        description: 'Supermarket run',
        amount: 4000,
        date: '2026-04-02',
      }),
    });
    assert.equal(expRes.status, 201);
    assert.equal(expRes.body.transaction.bucket, 'needs');
    assert.equal(expRes.body.dashboard.breakdown.needs.actual, 4000);
    assert.equal(expRes.body.dashboard.breakdown.needs.pctOfIncome, 5);

    // Delete transaction
    const delRes = await requestJson(
      ctx.baseUrl,
      `/api/transactions/${expRes.body.transaction.id}`,
      { method: 'DELETE' }
    );
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.dashboard.breakdown.needs.actual, 0);

    // Validation failures
    const badAmt = await requestJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      body: JSON.stringify({ type: 'expense', description: 'Invalid', amount: -50 }),
    });
    assert.equal(badAmt.status, 400);

    const malformed = await fetch(`${ctx.baseUrl}/api/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not-valid-json',
    });
    assert.equal(malformed.status, 400);
  });
});

describe('RupeeWise Jars, Persistence, Impulse Cool-Down & Subscriptions', () => {
  let ctx;

  beforeEach(async () => {
    ctx = await startTestServer({ seedIfMissing: false });
  });

  afterEach(async () => {
    await ctx.close();
  });

  it('creates and tops up savings jars and persists to store.json across restarts', async () => {
    const createRes = await requestJson(ctx.baseUrl, '/api/jars', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Emergency Fund',
        emoji: '🛡️',
        targetAmount: 10000,
        currentAmount: 2000,
      }),
    });
    assert.equal(createRes.status, 201);
    const jarId = createRes.body.jar.id;

    const topupRes = await requestJson(ctx.baseUrl, `/api/jars/${jarId}/topup`, {
      method: 'POST',
      body: JSON.stringify({ amount: 3000, logTransaction: true }),
    });
    assert.equal(topupRes.status, 200);
    assert.equal(topupRes.body.jar.currentAmount, 5000);
    assert.equal(topupRes.body.dashboard.breakdown.savings.actual, 3000);

    // Spin up a second server pointing to the exact same dataPath to verify persistence
    const savedDataPath = ctx.dataPath;
    await new Promise((resolve) => ctx.server.close(resolve));

    const server2 = createServer({ dataPath: savedDataPath, seedIfMissing: false });
    await new Promise((resolve) => server2.listen(0, '127.0.0.1', resolve));
    const url2 = `http://127.0.0.1:${server2.address().port}`;
    try {
      const dash = await requestJson(url2, '/api/dashboard');
      assert.equal(dash.status, 200);
      assert.equal(dash.body.jars.length, 1);
      assert.equal(dash.body.jars[0].currentAmount, 5000);
      assert.equal(dash.body.jars[0].progressPct, 50);
    } finally {
      await new Promise((resolve) => server2.close(resolve));
    }
  });

  it('calculates hours-of-work and tracks skipped/bought impulse items', async () => {
    await requestJson(ctx.baseUrl, '/api/profile', {
      method: 'PATCH',
      body: JSON.stringify({ hourlyRate: 500, monthlyIncomeGoal: 100000 }),
    });

    const addRes = await requestJson(ctx.baseUrl, '/api/wishlist', {
      method: 'POST',
      body: JSON.stringify({
        itemName: 'Smartwatch',
        price: 10000,
        coolDownHours: 48,
        reason: 'Promo banner',
      }),
    });
    assert.equal(addRes.status, 201);
    const wish = addRes.body.dashboard.wishlist[0];
    assert.equal(wish.hoursOfWork, 20);
    assert.equal(wish.status, 'cooling');

    // Skip it and verify savings tracked
    const skipRes = await requestJson(ctx.baseUrl, `/api/wishlist/${wish.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'skipped' }),
    });
    assert.equal(skipRes.status, 200);
    assert.equal(skipRes.body.dashboard.impulseMetrics.totalSavedBySkipping, 10000);

    // Add another item and mark bought with logExpense
    const addRes2 = await requestJson(ctx.baseUrl, '/api/wishlist', {
      method: 'POST',
      body: JSON.stringify({ itemName: 'Desk Lamp', price: 1500, coolDownHours: 24 }),
    });
    const buyRes = await requestJson(ctx.baseUrl, `/api/wishlist/${addRes2.body.item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'bought', logExpense: true }),
    });
    assert.equal(buyRes.status, 200);
    assert.equal(buyRes.body.dashboard.breakdown.wants.actual, 1500);
  });

  it('detects subscription leaks and tracks annual savings when cancelled', async () => {
    const sub1 = await requestJson(ctx.baseUrl, '/api/subscriptions', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Unused Streaming',
        amount: 600,
        billingCycle: 'monthly',
        lastUsedDaysAgo: 35,
      }),
    });
    assert.equal(sub1.status, 201);

    const sub2 = await requestJson(ctx.baseUrl, '/api/subscriptions', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Annual Cloud',
        amount: 2400,
        billingCycle: 'yearly',
        lastUsedDaysAgo: 2,
      }),
    });
    assert.equal(sub2.status, 201);
    const metrics = sub2.body.dashboard.subscriptionMetrics;
    assert.equal(metrics.activeMonthlyTotal, 800);
    assert.equal(metrics.activeAnnualTotal, 9600);
    assert.equal(metrics.leakCount, 1);
    assert.equal(metrics.potentialLeakAnnualSavings, 7200);

    // Cancel the leak
    const cancelRes = await requestJson(
      ctx.baseUrl,
      `/api/subscriptions/${sub1.body.subscription.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled' }),
      }
    );
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.dashboard.subscriptionMetrics.leakCount, 0);
    assert.equal(cancelRes.body.dashboard.subscriptionMetrics.cancelledAnnualSavings, 7200);
  });
});

describe('RupeeWise Smart Money Advisor (Deterministic + Sarvam Fallback)', () => {
  it('returns deterministic advice when SARVAM_API_KEY is unset', async () => {
    const ctx = await startTestServer({ seedIfMissing: true, sarvamApiKey: '' });
    try {
      const { status, body } = await requestJson(ctx.baseUrl, '/api/advice', {
        method: 'POST',
        body: JSON.stringify({ question: 'How can I save more?' }),
      });
      assert.equal(status, 200);
      assert.equal(body.source, 'deterministic');
      assert.ok(Array.isArray(body.insights) && body.insights.length > 0);
      assert.ok(typeof body.headline === 'string' && body.headline.length > 0);
    } finally {
      await ctx.close();
    }
  });

  it('uses Sarvam AI response when API key and fetch succeed, and falls back on failure', async () => {
    const mockSuccessFetch = async () => ({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                headline: 'Cut 2 leaks to save ₹12,588/yr',
                tips: ['Cancel OTT Bundle Pro immediately.', 'Automate ₹15,000 SIP on payday.', 'Keep Wants under 30%.'],
              }),
            },
          },
        ],
      }),
    });

    const ctxOk = await startTestServer({
      seedIfMissing: true,
      sarvamApiKey: 'test-key',
      fetchImpl: mockSuccessFetch,
    });
    try {
      const resOk = await requestJson(ctxOk.baseUrl, '/api/advice', {
        method: 'POST',
        body: JSON.stringify({ question: 'Audit my month' }),
      });
      assert.equal(resOk.status, 200);
      assert.equal(resOk.body.source, 'sarvam');
      assert.match(resOk.body.headline, /Cut 2 leaks/);
    } finally {
      await ctxOk.close();
    }

    const mockFailFetch = async () => {
      throw new Error('Network unavailable');
    };
    const ctxFail = await startTestServer({
      seedIfMissing: true,
      sarvamApiKey: 'test-key',
      fetchImpl: mockFailFetch,
    });
    try {
      const resFail = await requestJson(ctxFail.baseUrl, '/api/advice', {
        method: 'POST',
        body: JSON.stringify({ question: 'Help me save' }),
      });
      assert.equal(resFail.status, 200);
      assert.equal(resFail.body.source, 'deterministic');
    } finally {
      await ctxFail.close();
    }
  });

  it('returns 404 for unknown API routes and unknown resource IDs', async () => {
    const ctx = await startTestServer({ seedIfMissing: false });
    try {
      const unknownRoute = await requestJson(ctx.baseUrl, '/api/nonexistent');
      assert.equal(unknownRoute.status, 404);

      const unknownJar = await requestJson(ctx.baseUrl, '/api/jars/missing-id', { method: 'DELETE' });
      assert.equal(unknownJar.status, 404);
    } finally {
      await ctx.close();
    }
  });

  it('parses natural-language INR expenses and evaluates wishlist items', async () => {
    const ctx = await startTestServer({ seedIfMissing: true, sarvamApiKey: '' });
    try {
      const parsed = await requestJson(ctx.baseUrl, '/api/transactions/parse', {
        method: 'POST',
        body: JSON.stringify({ text: 'Paid ₹680 for Zomato dinner' }),
      });
      assert.equal(parsed.status, 200);
      assert.equal(parsed.body.amount, 680);
      assert.equal(parsed.body.bucket, 'wants');

      const dash = await requestJson(ctx.baseUrl, '/api/dashboard');
      const coolItem = dash.body.wishlist.find((w) => w.status === 'cooling');
      if (coolItem) {
        const evalRes = await requestJson(ctx.baseUrl, `/api/wishlist/${coolItem.id}/evaluate`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        assert.equal(evalRes.status, 200);
        assert.ok(evalRes.body.evaluation.verdict);
      }
    } finally {
      await ctx.close();
    }
  });
});
