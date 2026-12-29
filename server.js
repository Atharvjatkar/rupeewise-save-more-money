'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sarvamSuite = require('./sarvam-suite');

const DEFAULT_PORT = Number(process.env.PORT) || 3003;
const DEFAULT_PUBLIC_DIR = path.join(__dirname, 'public');
const DEFAULT_DATA_PATH = path.join(__dirname, 'data', 'store.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const CATEGORY_BUCKET_MAP = {
  Rent: 'needs',
  Groceries: 'needs',
  Utilities: 'needs',
  Healthcare: 'needs',
  Transport: 'needs',
  Education: 'needs',
  Dining: 'wants',
  Shopping: 'wants',
  Entertainment: 'wants',
  Travel: 'wants',
  Subscriptions: 'wants',
  SIP: 'savings',
  'Emergency Fund': 'savings',
  Savings: 'savings',
  FD: 'savings',
  Salary: 'income',
  Freelance: 'income',
  Bonus: 'income',
};

function createSeedStore(now = new Date()) {
  const isoDate = (daysAgo) => {
    const d = new Date(now.getTime() - daysAgo * 86400000);
    return d.toISOString().slice(0, 10);
  };
  const isoTs = (hoursDelta) => new Date(now.getTime() + hoursDelta * 3600000).toISOString();

  return {
    profile: {
      monthlyIncomeGoal: 85000,
      hourlyRate: 500,
      currency: 'INR',
    },
    transactions: [
      {
        id: 'tx-seed-1',
        type: 'income',
        bucket: 'income',
        category: 'Salary',
        description: 'Monthly Salary',
        amount: 85000,
        date: isoDate(12),
        createdAt: isoTs(-288),
      },
      {
        id: 'tx-seed-2',
        type: 'expense',
        bucket: 'needs',
        category: 'Rent',
        description: 'Apartment Rent & Maintenance',
        amount: 22000,
        date: isoDate(10),
        createdAt: isoTs(-240),
      },
      {
        id: 'tx-seed-3',
        type: 'expense',
        bucket: 'needs',
        category: 'Groceries',
        description: 'Weekly Fresh Produce & Staples',
        amount: 6400,
        date: isoDate(6),
        createdAt: isoTs(-144),
      },
      {
        id: 'tx-seed-4',
        type: 'expense',
        bucket: 'needs',
        category: 'Utilities',
        description: 'Electricity, Fiber Wi-Fi & Mobile',
        amount: 3100,
        date: isoDate(5),
        createdAt: isoTs(-120),
      },
      {
        id: 'tx-seed-5',
        type: 'expense',
        bucket: 'wants',
        category: 'Dining',
        description: 'Weekend Cafe & Food Delivery',
        amount: 4850,
        date: isoDate(3),
        createdAt: isoTs(-72),
      },
      {
        id: 'tx-seed-6',
        type: 'expense',
        bucket: 'wants',
        category: 'Shopping',
        description: 'Running Shoes',
        amount: 5500,
        date: isoDate(2),
        createdAt: isoTs(-48),
      },
      {
        id: 'tx-seed-7',
        type: 'expense',
        bucket: 'savings',
        category: 'SIP',
        description: 'Nifty 50 Index SIP',
        amount: 12000,
        date: isoDate(8),
        createdAt: isoTs(-192),
      },
    ],
    jars: [
      {
        id: 'jar-seed-1',
        name: 'Emergency Cushion',
        emoji: '🛡️',
        targetAmount: 150000,
        currentAmount: 68000,
        targetDate: '2026-12-31',
        createdAt: isoTs(-500),
      },
      {
        id: 'jar-seed-2',
        name: 'Goa & Workation Fund',
        emoji: '🌴',
        targetAmount: 35000,
        currentAmount: 21500,
        targetDate: '2026-09-15',
        createdAt: isoTs(-300),
      },
      {
        id: 'jar-seed-3',
        name: 'Laptop Upgrade',
        emoji: '💻',
        targetAmount: 90000,
        currentAmount: 27000,
        targetDate: '2027-03-01',
        createdAt: isoTs(-200),
      },
    ],
    wishlist: [
      {
        id: 'wish-seed-1',
        itemName: 'Noise-Cancelling Headphones',
        price: 18999,
        reason: 'Focus during commute and deep work',
        coolDownHours: 48,
        createdAt: isoTs(-20),
        coolDownUntil: isoTs(28),
        status: 'cooling',
      },
      {
        id: 'wish-seed-2',
        itemName: 'Smart Coffee Maker',
        price: 7500,
        reason: 'Saw a flash sale reel',
        coolDownHours: 48,
        createdAt: isoTs(-96),
        coolDownUntil: isoTs(-48),
        status: 'skipped',
      },
    ],
    subscriptions: [
      {
        id: 'sub-seed-1',
        name: 'Cloud Storage 200GB',
        amount: 210,
        billingCycle: 'monthly',
        category: 'Utilities',
        status: 'active',
        lastUsedDaysAgo: 2,
        createdAt: isoTs(-720),
      },
      {
        id: 'sub-seed-2',
        name: 'OTT Bundle Pro',
        amount: 649,
        billingCycle: 'monthly',
        category: 'Entertainment',
        status: 'active',
        lastUsedDaysAgo: 38,
        createdAt: isoTs(-600),
      },
      {
        id: 'sub-seed-3',
        name: 'Premium Gym App',
        amount: 4800,
        billingCycle: 'yearly',
        category: 'Health',
        status: 'active',
        lastUsedDaysAgo: 45,
        createdAt: isoTs(-500),
      },
    ],
  };
}

function createEmptyStore() {
  return {
    profile: {
      monthlyIncomeGoal: 60000,
      hourlyRate: 400,
      currency: 'INR',
    },
    transactions: [],
    jars: [],
    wishlist: [],
    subscriptions: [],
  };
}

function round2(num) {
  return Math.round((Number(num) || 0) * 100) / 100;
}

function formatINR(amount) {
  return `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;
}

function inferBucket(type, category, explicitBucket) {
  if (type === 'income') return 'income';
  if (explicitBucket && ['needs', 'wants', 'savings'].includes(explicitBucket)) {
    return explicitBucket;
  }
  if (category && CATEGORY_BUCKET_MAP[category] && CATEGORY_BUCKET_MAP[category] !== 'income') {
    return CATEGORY_BUCKET_MAP[category];
  }
  return 'wants';
}

function computeDashboard(store, now = new Date()) {
  const profile = store.profile || { monthlyIncomeGoal: 60000, hourlyRate: 400, currency: 'INR' };
  const hourlyRate = Math.max(1, Number(profile.hourlyRate) || 400);
  const monthlyIncomeGoal = Math.max(0, Number(profile.monthlyIncomeGoal) || 0);

  let loggedIncome = 0;
  let needsSpent = 0;
  let wantsSpent = 0;
  let savingsAllocated = 0;

  for (const tx of store.transactions || []) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'income') {
      loggedIncome += amt;
    } else if (tx.bucket === 'needs') {
      needsSpent += amt;
    } else if (tx.bucket === 'savings') {
      savingsAllocated += amt;
    } else {
      wantsSpent += amt;
    }
  }

  const baseIncome = loggedIncome > 0 ? loggedIncome : monthlyIncomeGoal;
  const totalOutflow = needsSpent + wantsSpent + savingsAllocated;
  const totalExpenses = needsSpent + wantsSpent;
  const unallocatedBalance = loggedIncome - totalOutflow;

  const makeBucketStats = (actual, targetPct, higherIsBetter = false) => {
    const target = round2(baseIncome * (targetPct / 100));
    const pctOfIncome = baseIncome > 0 ? round2((actual / baseIncome) * 100) : 0;
    const variance = round2(actual - target);
    let status = 'on-track';
    if (baseIncome > 0) {
      if (higherIsBetter) {
        status = pctOfIncome >= targetPct ? 'on-track' : pctOfIncome >= targetPct * 0.6 ? 'building' : 'behind';
      } else {
        status = pctOfIncome <= targetPct ? 'on-track' : pctOfIncome <= targetPct + 5 ? 'watch' : 'over';
      }
    }
    return {
      actual: round2(actual),
      target,
      pctOfIncome,
      targetPct,
      variance,
      status,
    };
  };

  const breakdown = {
    needs: makeBucketStats(needsSpent, 50, false),
    wants: makeBucketStats(wantsSpent, 30, false),
    savings: makeBucketStats(savingsAllocated, 20, true),
  };

  const enrichedWishlist = (store.wishlist || []).map((item) => {
    const coolUntilMs = new Date(item.coolDownUntil).getTime();
    const remainingMs = Math.max(0, coolUntilMs - now.getTime());
    const hoursOfWork = round2((Number(item.price) || 0) / hourlyRate);
    return {
      ...item,
      hoursOfWork,
      remainingMs,
      isReady: item.status === 'cooling' && remainingMs === 0,
    };
  });

  const coolingItems = enrichedWishlist.filter((w) => w.status === 'cooling');
  const skippedItems = enrichedWishlist.filter((w) => w.status === 'skipped');
  const totalSavedBySkipping = round2(skippedItems.reduce((sum, w) => sum + (Number(w.price) || 0), 0));
  const coolingTotalValue = round2(coolingItems.reduce((sum, w) => sum + (Number(w.price) || 0), 0));

  const enrichedSubscriptions = (store.subscriptions || []).map((sub) => {
    const monthlyEquivalent = round2(
      sub.billingCycle === 'yearly' ? (Number(sub.amount) || 0) / 12 : Number(sub.amount) || 0
    );
    const annualCost = round2(monthlyEquivalent * 12);
    const isLeak = sub.status === 'active' && (Number(sub.lastUsedDaysAgo) || 0) >= 21;
    return {
      ...sub,
      monthlyEquivalent,
      annualCost,
      isLeak,
    };
  });

  const activeSubs = enrichedSubscriptions.filter((s) => s.status === 'active');
  const cancelledSubs = enrichedSubscriptions.filter((s) => s.status === 'cancelled');
  const leakAlerts = activeSubs.filter((s) => s.isLeak);
  const activeMonthlyTotal = round2(activeSubs.reduce((sum, s) => sum + s.monthlyEquivalent, 0));
  const activeAnnualTotal = round2(activeMonthlyTotal * 12);
  const cancelledAnnualSavings = round2(cancelledSubs.reduce((sum, s) => sum + s.annualCost, 0));
  const potentialLeakAnnualSavings = round2(leakAlerts.reduce((sum, s) => sum + s.annualCost, 0));

  const enrichedJars = (store.jars || []).map((jar) => {
    const target = Math.max(1, Number(jar.targetAmount) || 1);
    const current = Math.max(0, Number(jar.currentAmount) || 0);
    const progressPct = Math.min(100, round2((current / target) * 100));
    const remainingAmount = Math.max(0, round2(target - current));
    return {
      ...jar,
      progressPct,
      remainingAmount,
    };
  });

  const totalSavedInJars = round2(enrichedJars.reduce((sum, j) => sum + (Number(j.currentAmount) || 0), 0));
  const totalTargetInJars = round2(enrichedJars.reduce((sum, j) => sum + (Number(j.targetAmount) || 0), 0));

  // Deterministic RupeeWise Financial Health Score (0-100)
  let score = 70;
  if (baseIncome > 0) {
    if (breakdown.needs.pctOfIncome <= 50) score += 8;
    else score -= Math.min(18, Math.round((breakdown.needs.pctOfIncome - 50) * 0.8));

    if (breakdown.wants.pctOfIncome <= 30) score += 8;
    else score -= Math.min(20, Math.round((breakdown.wants.pctOfIncome - 30) * 1.1));

    if (breakdown.savings.pctOfIncome >= 20) score += 12;
    else score -= Math.min(18, Math.round((20 - breakdown.savings.pctOfIncome) * 0.8));
  }
  score -= Math.min(12, leakAlerts.length * 6);
  score += Math.min(6, skippedItems.length * 3);
  const healthScore = Math.max(15, Math.min(100, Math.round(score)));

  return {
    profile: {
      monthlyIncomeGoal,
      hourlyRate,
      currency: profile.currency || 'INR',
    },
    summary: {
      loggedIncome: round2(loggedIncome),
      baseIncome: round2(baseIncome),
      totalExpenses: round2(totalExpenses),
      totalOutflow: round2(totalOutflow),
      savingsAllocated: round2(savingsAllocated),
      unallocatedBalance: round2(unallocatedBalance),
      totalSavedInJars,
      totalSavedBySkipping,
      cancelledAnnualSavings,
      healthScore,
    },
    breakdown,
    transactions: [...(store.transactions || [])].sort(
      (a, b) => new Date(b.createdAt || b.date).getTime() - new Date(a.createdAt || a.date).getTime()
    ),
    jars: enrichedJars,
    jarMetrics: {
      totalSavedInJars,
      totalTargetInJars,
      overallProgressPct: totalTargetInJars > 0 ? Math.min(100, round2((totalSavedInJars / totalTargetInJars) * 100)) : 0,
    },
    wishlist: enrichedWishlist.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    ),
    impulseMetrics: {
      coolingCount: coolingItems.length,
      coolingTotalValue,
      skippedCount: skippedItems.length,
      totalSavedBySkipping,
    },
    subscriptions: enrichedSubscriptions,
    subscriptionMetrics: {
      activeCount: activeSubs.length,
      activeMonthlyTotal,
      activeAnnualTotal,
      leakCount: leakAlerts.length,
      potentialLeakAnnualSavings,
      cancelledAnnualSavings,
    },
  };
}

function generateDeterministicAdvice(dashboard, question = '') {
  const { summary, breakdown, subscriptions, wishlist, jars, subscriptionMetrics, impulseMetrics } = dashboard;
  const insights = [];
  const actionPlan = [];

  if (breakdown.wants.pctOfIncome > 30) {
    const excess = breakdown.wants.actual - breakdown.wants.target;
    insights.push({
      type: 'warning',
      title: `Wants spending is at ${breakdown.wants.pctOfIncome}% (target 30%)`,
      detail: `You are ${formatINR(excess)} above your 30% Wants guideline. Trimming discretionary orders or shopping will directly boost your savings rate.`,
    });
    actionPlan.push(`Cap remaining Wants this month and shift ${formatINR(Math.min(excess, 3000))} into a Savings Jar.`);
  } else {
    insights.push({
      type: 'positive',
      title: `Wants discipline is strong at ${breakdown.wants.pctOfIncome}%`,
      detail: `You are within your 30% Wants cap (${formatINR(breakdown.wants.actual)} of ${formatINR(breakdown.wants.target)}).`,
    });
  }

  if (breakdown.savings.pctOfIncome < 20) {
    const shortfall = breakdown.savings.target - breakdown.savings.actual;
    insights.push({
      type: 'warning',
      title: `Savings rate is ${breakdown.savings.pctOfIncome}% (goal 20%)`,
      detail: `Allocating ${formatINR(shortfall)} more to SIPs or Savings Jars will hit the 20% benchmark (${formatINR(breakdown.savings.target)}).`,
    });
    actionPlan.push(`Automate a ${formatINR(Math.max(1000, Math.round(shortfall / 2)))} transfer right after payday.`);
  } else {
    insights.push({
      type: 'positive',
      title: `Savings target achieved (${breakdown.savings.pctOfIncome}%)`,
      detail: `You've put ${formatINR(breakdown.savings.actual)} toward savings and investments this cycle.`,
    });
  }

  const leaks = subscriptions.filter((s) => s.isLeak);
  if (leaks.length > 0) {
    const names = leaks.map((l) => `${l.name} (${l.lastUsedDaysAgo}d idle)`).join(', ');
    insights.push({
      type: 'alert',
      title: `${leaks.length} subscription leak${leaks.length > 1 ? 's' : ''} detected`,
      detail: `${names} can save ${formatINR(subscriptionMetrics.potentialLeakAnnualSavings)} per year if cancelled.`,
    });
    actionPlan.push(`Cancel unused subscription "${leaks[0].name}" to reclaim ${formatINR(leaks[0].annualCost)}/year.`);
  }

  const cooling = wishlist.filter((w) => w.status === 'cooling');
  if (cooling.length > 0) {
    const topItem = cooling[0];
    insights.push({
      type: 'info',
      title: `${cooling.length} impulse item${cooling.length > 1 ? 's' : ''} in cool-down (${formatINR(impulseMetrics.coolingTotalValue)})`,
      detail: `"${topItem.itemName}" costs ${topItem.hoursOfWork} hours of your work. Let the timer finish before deciding.`,
    });
  }

  if (jars.length > 0) {
    const closest = [...jars]
      .filter((j) => j.remainingAmount > 0)
      .sort((a, b) => b.progressPct - a.progressPct)[0];
    if (closest) {
      actionPlan.push(
        `Closest jar: "${closest.name}" is ${closest.progressPct}% funded (${formatINR(closest.remainingAmount)} left).`
      );
    }
  }

  const q = String(question || '').trim().toLowerCase();
  if (q) {
    if (q.includes('save') || q.includes('5000') || q.includes('more')) {
      const potential = round2(
        Math.max(0, breakdown.wants.variance) + subscriptionMetrics.potentialLeakAnnualSavings / 12
      );
      insights.unshift({
        type: 'info',
        title: 'Answer to your savings goal question',
        detail: `By cancelling idle subscriptions (${formatINR(subscriptionMetrics.potentialLeakAnnualSavings / 12)}/mo) and staying within your Wants cap, you unlock roughly ${formatINR(potential || 2500)}/mo in immediate cashflow.`,
      });
    } else if (q.includes('subscription') || q.includes('leak')) {
      insights.unshift({
        type: 'info',
        title: 'Subscription audit answer',
        detail: `Active recurring spend is ${formatINR(subscriptionMetrics.activeMonthlyTotal)}/mo (${formatINR(subscriptionMetrics.activeAnnualTotal)}/yr). You have ${leaks.length} unused leak(s).`,
      });
    } else if (q.includes('impulse') || q.includes('buy') || q.includes('wish')) {
      insights.unshift({
        type: 'info',
        title: 'Impulse spending guidance',
        detail: `You've already saved ${formatINR(impulseMetrics.totalSavedBySkipping)} by skipping impulse buys. Always compare price against your ${formatINR(dashboard.profile.hourlyRate)}/hr work rate.`,
      });
    } else {
      insights.unshift({
        type: 'info',
        title: 'RupeeWise assessment',
        detail: `Your current RupeeWise Health Score is ${summary.healthScore}/100 with ${formatINR(summary.unallocatedBalance)} unallocated cashflow remaining.`,
      });
    }
  }

  const headline =
    summary.healthScore >= 80
      ? `Strong financial pulse (${summary.healthScore}/100) — keep compounding your savings!`
      : summary.healthScore >= 60
        ? `Solid base (${summary.healthScore}/100) — a few targeted trims will boost your 20% savings rate.`
        : `Needs attention (${summary.healthScore}/100) — tackle subscription leaks and Wants overspend first.`;

  return {
    source: 'deterministic',
    headline,
    insights,
    actionPlan,
    generatedAt: new Date().toISOString(),
  };
}

function parseTransactionDeterministic(text) {
  const raw = String(text || '').trim();
  const numMatch = raw.match(/(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)/i);
  const amount = numMatch ? Math.max(1, Math.round(Number(numMatch[1].replace(/,/g, '')) || 100)) : 500;
  const lower = raw.toLowerCase();
  const isIncome = /\b(received|salary|credited|freelance|income|bonus|refund)\b/.test(lower);
  let category = 'Dining';
  if (isIncome) {
    category = /freelance|client|project/.test(lower) ? 'Freelance' : 'Salary';
  } else if (/rent|pg|flat|landlord/.test(lower)) category = 'Rent';
  else if (/grocer|blinkit|zepto|bigbasket|milk|veg|sabzi/.test(lower)) category = 'Groceries';
  else if (/electric|wifi|broadband|bill|recharge|water|gas/.test(lower)) category = 'Utilities';
  else if (/metro|uber|ola|cab|auto|petrol|fuel|train|flight/.test(lower)) category = 'Transport';
  else if (/medic|doctor|pharmacy|hospital|health/.test(lower)) category = 'Healthcare';
  else if (/sip|mutual|ppf|fd|invest|emergency|savings/.test(lower)) category = 'SIP';
  else if (/netflix|spotify|prime|subscription|hotstar/.test(lower)) category = 'Subscriptions';
  else if (/movie|concert|game|entertainment/.test(lower)) category = 'Entertainment';
  else if (/amazon|flipkart|myntra|shoe|shirt|keyboard|shop/.test(lower)) category = 'Shopping';

  const type = isIncome ? 'income' : 'expense';
  const bucket = isIncome ? 'income' : inferBucket(category);
  return {
    source: 'deterministic',
    type,
    bucket,
    category,
    amount,
    description: raw.slice(0, 120) || `${category} entry`
  };
}

async function parseTransactionWithAI(text, sarvamApiKey, fetchImpl = globalThis.fetch) {
  const fallback = parseTransactionDeterministic(text);
  if (!sarvamApiKey || typeof fetchImpl !== 'function') {
    return fallback;
  }
  try {
    const res = await fetchImpl('https://api.sarvam.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': sarvamApiKey,
        Authorization: `Bearer ${sarvamApiKey}`
      },
      body: JSON.stringify({
        model: 'sarvam-105b-conversations',
        temperature: 0.1,
        max_tokens: 250,
        messages: [
          {
            role: 'system',
            content:
              'Parse an Indian personal finance entry into strict JSON: {"type":"expense|income","bucket":"needs|wants|savings|income","category":"Groceries|Rent|Utilities|Healthcare|Transport|Dining|Shopping|Entertainment|Subscriptions|SIP|Emergency Fund|Salary|Freelance","amount":number,"description":"short label"}. Return JSON only.'
          },
          { role: 'user', content: String(text || '').slice(0, 300) }
        ]
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return fallback;
    const data = await res.json();
    const parsed = sarvamSuite.parseJsonFromLLM(data?.choices?.[0]?.message?.content || '');
    if (!parsed || !Number.isFinite(Number(parsed.amount)) || Number(parsed.amount) <= 0) {
      return fallback;
    }
    const type = parsed.type === 'income' ? 'income' : 'expense';
    const bucket = type === 'income' ? 'income' : ['needs', 'wants', 'savings'].includes(parsed.bucket) ? parsed.bucket : fallback.bucket;
    return {
      source: 'sarvam',
      type,
      bucket,
      category: String(parsed.category || fallback.category).trim(),
      amount: round2(Number(parsed.amount)),
      description: String(parsed.description || fallback.description).trim().slice(0, 120)
    };
  } catch {
    return fallback;
  }
}

async function evaluateWishlistWithAI(item, dashboard, sarvamApiKey, fetchImpl = globalThis.fetch) {
  const hourlyRate = dashboard?.profile?.hourlyRate || 500;
  const hoursOfWork = round2(item.price / hourlyRate);
  const fallback = {
    source: 'deterministic',
    impulseRisk: hoursOfWork >= 4 || /cool|want|crav|sale|deal/i.test(item.reason || ''),
    impulseConfidence: hoursOfWork >= 4 ? 0.78 : 0.62,
    bucket: /course|book|health|work|laptop/i.test(`${item.itemName} ${item.reason}`) ? 'Needs' : 'Wants',
    regretLikelihood: hoursOfWork >= 8 ? 4 : hoursOfWork >= 3 ? 3 : 2,
    verdict: hoursOfWork >= 6 ? 'Skip & Redirect to SIP' : 'Hold Full Cool-Down'
  };
  if (!sarvamApiKey || typeof fetchImpl !== 'function') {
    return fallback;
  }
  try {
    const prism = await sarvamSuite.decide({
      apiKey: sarvamApiKey,
      fetchImpl,
      state: `Item: ${item.itemName}, Price: ₹${item.price} (${hoursOfWork} hours of work), Reason: ${item.reason || 'Unspecified'}. User Wants spend: ${dashboard.breakdown.wants.pctOfIncome}% (target 30%), Health Score: ${dashboard.summary.healthScore}/100.`,
      questions: {
        impulse_risk: { type: 'noul', instructions: 'Is this likely an impulse discretionary purchase rather than a planned need?' },
        bucket: {
          type: 'choice',
          instructions: 'Classify into 50/30/20 budget bucket',
          criteria: {
            Needs: 'Essential housing, groceries, utilities, health, work tool',
            Wants: 'Discretionary dining, gadgets, shopping, upgrades',
            Savings: 'Investments, emergency fund, debt payoff'
          }
        },
        regret_likelihood: {
          type: 'score',
          instructions: 'Rate 48-hour buyer regret likelihood 1 to 5',
          criteria: ['1 - Essential', '2 - Low', '3 - Moderate', '4 - Likely', '5 - Almost certain']
        }
      },
      timeoutMs: 8000
    });
    const ans = prism?.answers;
    if (!ans || !ans.bucket) return fallback;
    const regret = Number(ans.regret_likelihood?.score || fallback.regretLikelihood);
    const impulseConf = Number((ans.impulse_risk?.noul ?? fallback.impulseConfidence).toFixed(2));
    return {
      source: 'sarvam-prism',
      impulseRisk: impulseConf >= 0.5,
      impulseConfidence: impulseConf,
      bucket: ans.bucket.choice || fallback.bucket,
      regretLikelihood: regret,
      verdict: regret >= 4 ? 'Skip & Redirect to Savings' : regret === 3 ? 'Wait Full Cool-Down' : 'Low Regret if Budgeted'
    };
  } catch {
    return fallback;
  }
}

async function generateSmartAdvice(dashboard, question, sarvamApiKey, fetchImpl = globalThis.fetch, targetLanguage = 'en-IN') {
  const fallback = generateDeterministicAdvice(dashboard, question);
  if (!sarvamApiKey || typeof fetchImpl !== 'function') {
    return { ...fallback, targetLanguage };
  }

  const promptPayload = {
    healthScore: dashboard.summary.healthScore,
    income: dashboard.summary.baseIncome,
    needsPct: dashboard.breakdown.needs.pctOfIncome,
    wantsPct: dashboard.breakdown.wants.pctOfIncome,
    savingsPct: dashboard.breakdown.savings.pctOfIncome,
    leakCount: dashboard.subscriptionMetrics.leakCount,
    leakAnnualSavingsINR: dashboard.subscriptionMetrics.potentialLeakAnnualSavings,
    coolingItemsCount: dashboard.impulseMetrics.coolingCount,
    savedBySkippingINR: dashboard.impulseMetrics.totalSavedBySkipping,
    question: question || 'Give me 3 concise, practical money-saving actions in INR.',
  };

  try {
    const response = await fetchImpl('https://api.sarvam.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': sarvamApiKey,
      },
      body: JSON.stringify({
        model: 'sarvam-105b-conversations',
        temperature: 0.3,
        max_tokens: 500,
        messages: [
          {
            role: 'system',
            content:
              'You are RupeeWise, a crisp Indian personal finance coach. Respond in JSON with keys: headline (string), tips (array of 3 concise strings using ₹ INR).',
          },
          {
            role: 'user',
            content: `Analyze this snapshot and question: ${JSON.stringify(promptPayload)}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return fallback;
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      return fallback;
    }

    const parsed = sarvamSuite.parseJsonFromLLM(content) || { headline: fallback.headline, tips: [content.trim()] };

    const aiTips = Array.isArray(parsed.tips) ? parsed.tips.filter(Boolean).slice(0, 4) : [];
    const headline = typeof parsed.headline === 'string' && parsed.headline ? parsed.headline : fallback.headline;
    const actionPlan = aiTips.length > 0 ? aiTips : fallback.actionPlan;

    let translatedHeadline = null;
    let translatedActionPlan = null;
    if (targetLanguage && targetLanguage !== 'en-IN') {
      try {
        const joined = `${headline} ||| ${actionPlan.join(' ||| ')}`;
        const tr = await sarvamSuite.translateText({
          apiKey: sarvamApiKey,
          fetchImpl,
          input: joined,
          sourceLanguageCode: 'en-IN',
          targetLanguageCode: targetLanguage,
        });
        if (tr.translatedText) {
          const parts = tr.translatedText.split('|||').map((p) => p.trim()).filter(Boolean);
          translatedHeadline = parts[0] || tr.translatedText;
          translatedActionPlan = parts.length > 1 ? parts.slice(1) : [tr.translatedText];
        }
      } catch {
        translatedHeadline = null;
      }
    }

    return {
      source: 'sarvam',
      headline,
      translatedHeadline,
      translatedActionPlan,
      targetLanguage,
      insights: [
        ...aiTips.map((tip, idx) => ({
          type: 'info',
          title: `Sarvam AI Insight #${idx + 1}`,
          detail: String(tip),
        })),
        ...fallback.insights.slice(0, 2),
      ],
      actionPlan,
      generatedAt: new Date().toISOString(),
    };
  } catch {
    return fallback;
  }
}

function createJsonStore(filePath, seedIfMissing = true) {
  const resolved = path.resolve(filePath);

  function load() {
    if (!fs.existsSync(resolved)) {
      const initial = seedIfMissing ? createSeedStore() : createEmptyStore();
      save(initial);
      return initial;
    }
    const raw = fs.readFileSync(resolved, 'utf8');
    return JSON.parse(raw);
  }

  function save(data) {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    const tmpPath = `${resolved}.${process.pid}.${crypto.randomUUID().slice(0, 8)}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, resolved);
  }

  return { load, save, filePath: resolved };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Invalid JSON body');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', (err) => reject(err));
  });
}

function serveStatic(req, res, publicDir, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(safePath);
  } catch {
    sendJson(res, 400, { error: 'Bad request path' });
    return;
  }

  const rootDir = path.resolve(publicDir);
  const fullPath = path.resolve(rootDir, `.${decodedPath}`);

  if (fullPath !== rootDir && !fullPath.startsWith(rootDir + path.sep)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }

  fs.stat(fullPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
    });
    fs.createReadStream(fullPath).pipe(res);
  });
}

function createServer(options = {}) {
  const dataPath = options.dataPath || DEFAULT_DATA_PATH;
  const publicDir = options.publicDir || DEFAULT_PUBLIC_DIR;
  const sarvamApiKey =
    options.sarvamApiKey !== undefined ? options.sarvamApiKey : process.env.SARVAM_API_KEY || '';
  const seedIfMissing = options.seedIfMissing !== undefined ? options.seedIfMissing : true;
  const fetchImpl = options.fetchImpl || globalThis.fetch;

  const storeApi = createJsonStore(dataPath, seedIfMissing);

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = reqUrl.pathname;
    const method = (req.method || 'GET').toUpperCase();

    try {
      if (
        await sarvamSuite.handleSarvamRoutes(req, res, pathname, method, {
          apiKey: sarvamApiKey,
          fetchImpl,
          appName: 'RupeeWise',
          appRole: 'Indian personal finance & 50/30/20 savings advisor',
        })
      ) {
        return;
      }

      if (pathname === '/api/health' && method === 'GET') {
        sendJson(res, 200, { ok: true, app: 'RupeeWise', sarvamConfigured: Boolean(sarvamApiKey) });
        return;
      }

      if (pathname === '/api/dashboard' && method === 'GET') {
        const store = storeApi.load();
        const dashboard = computeDashboard(store);
        sendJson(res, 200, {
          ...dashboard,
          sarvamConfigured: Boolean(sarvamApiKey),
        });
        return;
      }

      if (pathname === '/api/profile' && method === 'PATCH') {
        const body = await readJsonBody(req);
        const store = storeApi.load();
        if (body.monthlyIncomeGoal !== undefined) {
          const val = Number(body.monthlyIncomeGoal);
          if (!Number.isFinite(val) || val < 0) {
            sendJson(res, 400, { error: 'monthlyIncomeGoal must be a non-negative number' });
            return;
          }
          store.profile.monthlyIncomeGoal = round2(val);
        }
        if (body.hourlyRate !== undefined) {
          const val = Number(body.hourlyRate);
          if (!Number.isFinite(val) || val <= 0) {
            sendJson(res, 400, { error: 'hourlyRate must be greater than 0' });
            return;
          }
          store.profile.hourlyRate = round2(val);
        }
        storeApi.save(store);
        sendJson(res, 200, { profile: store.profile, dashboard: computeDashboard(store) });
        return;
      }

      // Transactions
      if (pathname === '/api/transactions/parse' && method === 'POST') {
        const body = await readJsonBody(req);
        const text = String(body.text || '').trim();
        if (!text) {
          sendJson(res, 400, { error: 'text is required' });
          return;
        }
        const parsed = await parseTransactionWithAI(text, sarvamApiKey, fetchImpl);
        sendJson(res, 200, parsed);
        return;
      }

      if (pathname === '/api/transactions' && method === 'GET') {
        const store = storeApi.load();
        sendJson(res, 200, { transactions: computeDashboard(store).transactions });
        return;
      }

      if (pathname === '/api/transactions' && method === 'POST') {
        const body = await readJsonBody(req);
        const type = body.type === 'income' ? 'income' : body.type === 'expense' ? 'expense' : null;
        const amount = Number(body.amount);
        const description = String(body.description || '').trim();
        const category = String(body.category || (type === 'income' ? 'Salary' : 'General')).trim();
        const date = String(body.date || new Date().toISOString().slice(0, 10)).trim();

        if (!type) {
          sendJson(res, 400, { error: 'type must be "income" or "expense"' });
          return;
        }
        if (!Number.isFinite(amount) || amount <= 0) {
          sendJson(res, 400, { error: 'amount must be a positive number' });
          return;
        }
        if (!description) {
          sendJson(res, 400, { error: 'description is required' });
          return;
        }

        const bucket = inferBucket(type, category, body.bucket);
        const tx = {
          id: `tx-${crypto.randomUUID().slice(0, 8)}`,
          type,
          bucket,
          category,
          description,
          amount: round2(amount),
          date,
          createdAt: new Date().toISOString(),
        };

        const store = storeApi.load();
        store.transactions.push(tx);
        storeApi.save(store);
        sendJson(res, 201, { transaction: tx, dashboard: computeDashboard(store) });
        return;
      }

      const txDeleteMatch = pathname.match(/^\/api\/transactions\/([^/]+)$/);
      if (txDeleteMatch && method === 'DELETE') {
        const id = decodeURIComponent(txDeleteMatch[1]);
        const store = storeApi.load();
        const idx = store.transactions.findIndex((t) => t.id === id);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Transaction not found' });
          return;
        }
        store.transactions.splice(idx, 1);
        storeApi.save(store);
        sendJson(res, 200, { deletedId: id, dashboard: computeDashboard(store) });
        return;
      }

      // Savings Jars
      if (pathname === '/api/jars' && method === 'POST') {
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        const targetAmount = Number(body.targetAmount);
        const currentAmount = body.currentAmount !== undefined ? Number(body.currentAmount) : 0;
        const emoji = String(body.emoji || '🏺').trim() || '🏺';
        const targetDate = body.targetDate ? String(body.targetDate).trim() : '';

        if (!name) {
          sendJson(res, 400, { error: 'Jar name is required' });
          return;
        }
        if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
          sendJson(res, 400, { error: 'targetAmount must be a positive number' });
          return;
        }
        if (!Number.isFinite(currentAmount) || currentAmount < 0) {
          sendJson(res, 400, { error: 'currentAmount cannot be negative' });
          return;
        }

        const jar = {
          id: `jar-${crypto.randomUUID().slice(0, 8)}`,
          name,
          emoji,
          targetAmount: round2(targetAmount),
          currentAmount: round2(currentAmount),
          targetDate,
          createdAt: new Date().toISOString(),
        };

        const store = storeApi.load();
        store.jars.push(jar);
        storeApi.save(store);
        sendJson(res, 201, { jar, dashboard: computeDashboard(store) });
        return;
      }

      const jarTopupMatch = pathname.match(/^\/api\/jars\/([^/]+)\/topup$/);
      if (jarTopupMatch && method === 'POST') {
        const id = decodeURIComponent(jarTopupMatch[1]);
        const body = await readJsonBody(req);
        const amount = Number(body.amount);
        const logTransaction = body.logTransaction !== false;

        if (!Number.isFinite(amount) || amount <= 0) {
          sendJson(res, 400, { error: 'Top-up amount must be a positive number' });
          return;
        }

        const store = storeApi.load();
        const jar = store.jars.find((j) => j.id === id);
        if (!jar) {
          sendJson(res, 404, { error: 'Savings jar not found' });
          return;
        }

        jar.currentAmount = round2((Number(jar.currentAmount) || 0) + amount);
        if (logTransaction) {
          store.transactions.push({
            id: `tx-${crypto.randomUUID().slice(0, 8)}`,
            type: 'expense',
            bucket: 'savings',
            category: 'Savings',
            description: `Top-up: ${jar.name}`,
            amount: round2(amount),
            date: new Date().toISOString().slice(0, 10),
            createdAt: new Date().toISOString(),
          });
        }
        storeApi.save(store);
        sendJson(res, 200, { jar, dashboard: computeDashboard(store) });
        return;
      }

      const jarDeleteMatch = pathname.match(/^\/api\/jars\/([^/]+)$/);
      if (jarDeleteMatch && method === 'DELETE') {
        const id = decodeURIComponent(jarDeleteMatch[1]);
        const store = storeApi.load();
        const idx = store.jars.findIndex((j) => j.id === id);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Savings jar not found' });
          return;
        }
        store.jars.splice(idx, 1);
        storeApi.save(store);
        sendJson(res, 200, { deletedId: id, dashboard: computeDashboard(store) });
        return;
      }

      // Impulse-Buy Cool-Down Wishlist
      if (pathname === '/api/wishlist' && method === 'POST') {
        const body = await readJsonBody(req);
        const itemName = String(body.itemName || '').trim();
        const price = Number(body.price);
        const reason = String(body.reason || '').trim();
        const coolDownHours = body.coolDownHours !== undefined ? Number(body.coolDownHours) : 48;

        if (!itemName) {
          sendJson(res, 400, { error: 'itemName is required' });
          return;
        }
        if (!Number.isFinite(price) || price <= 0) {
          sendJson(res, 400, { error: 'price must be a positive number' });
          return;
        }
        if (!Number.isFinite(coolDownHours) || coolDownHours < 0) {
          sendJson(res, 400, { error: 'coolDownHours must be non-negative' });
          return;
        }

        const now = new Date();
        const item = {
          id: `wish-${crypto.randomUUID().slice(0, 8)}`,
          itemName,
          price: round2(price),
          reason,
          coolDownHours,
          createdAt: now.toISOString(),
          coolDownUntil: new Date(now.getTime() + coolDownHours * 3600000).toISOString(),
          status: 'cooling',
        };

        const store = storeApi.load();
        store.wishlist.push(item);
        storeApi.save(store);
        sendJson(res, 201, { item, dashboard: computeDashboard(store) });
        return;
      }

      const wishEvalMatch = pathname.match(/^\/api\/wishlist\/([^/]+)\/evaluate$/);
      if (wishEvalMatch && method === 'POST') {
        const id = decodeURIComponent(wishEvalMatch[1]);
        const store = storeApi.load();
        const item = store.wishlist.find((w) => w.id === id);
        if (!item) {
          sendJson(res, 404, { error: 'Wishlist item not found' });
          return;
        }
        const dashboard = computeDashboard(store);
        const evaluation = await evaluateWishlistWithAI(item, dashboard, sarvamApiKey, fetchImpl);
        item.evaluation = evaluation;
        storeApi.save(store);
        sendJson(res, 200, { item, evaluation, dashboard: computeDashboard(store) });
        return;
      }

      const wishPatchMatch = pathname.match(/^\/api\/wishlist\/([^/]+)$/);
      if (wishPatchMatch && method === 'PATCH') {
        const id = decodeURIComponent(wishPatchMatch[1]);
        const body = await readJsonBody(req);
        const status = body.status;
        if (!['cooling', 'skipped', 'bought'].includes(status)) {
          sendJson(res, 400, { error: 'status must be cooling, skipped, or bought' });
          return;
        }

        const store = storeApi.load();
        const item = store.wishlist.find((w) => w.id === id);
        if (!item) {
          sendJson(res, 404, { error: 'Wishlist item not found' });
          return;
        }

        const prevStatus = item.status;
        item.status = status;

        if (status === 'bought' && prevStatus !== 'bought' && body.logExpense) {
          store.transactions.push({
            id: `tx-${crypto.randomUUID().slice(0, 8)}`,
            type: 'expense',
            bucket: 'wants',
            category: 'Shopping',
            description: `Bought after cool-down: ${item.itemName}`,
            amount: round2(item.price),
            date: new Date().toISOString().slice(0, 10),
            createdAt: new Date().toISOString(),
          });
        }

        storeApi.save(store);
        sendJson(res, 200, { item, dashboard: computeDashboard(store) });
        return;
      }

      if (wishPatchMatch && method === 'DELETE') {
        const id = decodeURIComponent(wishPatchMatch[1]);
        const store = storeApi.load();
        const idx = store.wishlist.findIndex((w) => w.id === id);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Wishlist item not found' });
          return;
        }
        store.wishlist.splice(idx, 1);
        storeApi.save(store);
        sendJson(res, 200, { deletedId: id, dashboard: computeDashboard(store) });
        return;
      }

      // Subscription Leak Tracker
      if (pathname === '/api/subscriptions' && method === 'POST') {
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        const amount = Number(body.amount);
        const billingCycle = body.billingCycle === 'yearly' ? 'yearly' : 'monthly';
        const category = String(body.category || 'Subscriptions').trim();
        const lastUsedDaysAgo = body.lastUsedDaysAgo !== undefined ? Number(body.lastUsedDaysAgo) : 0;

        if (!name) {
          sendJson(res, 400, { error: 'Subscription name is required' });
          return;
        }
        if (!Number.isFinite(amount) || amount <= 0) {
          sendJson(res, 400, { error: 'amount must be a positive number' });
          return;
        }
        if (!Number.isFinite(lastUsedDaysAgo) || lastUsedDaysAgo < 0) {
          sendJson(res, 400, { error: 'lastUsedDaysAgo must be non-negative' });
          return;
        }

        const sub = {
          id: `sub-${crypto.randomUUID().slice(0, 8)}`,
          name,
          amount: round2(amount),
          billingCycle,
          category,
          status: 'active',
          lastUsedDaysAgo: Math.round(lastUsedDaysAgo),
          createdAt: new Date().toISOString(),
        };

        const store = storeApi.load();
        store.subscriptions.push(sub);
        storeApi.save(store);
        sendJson(res, 201, { subscription: sub, dashboard: computeDashboard(store) });
        return;
      }

      const subMatch = pathname.match(/^\/api\/subscriptions\/([^/]+)$/);
      if (subMatch && method === 'PATCH') {
        const id = decodeURIComponent(subMatch[1]);
        const body = await readJsonBody(req);
        const store = storeApi.load();
        const sub = store.subscriptions.find((s) => s.id === id);
        if (!sub) {
          sendJson(res, 404, { error: 'Subscription not found' });
          return;
        }
        if (body.status !== undefined) {
          if (!['active', 'cancelled'].includes(body.status)) {
            sendJson(res, 400, { error: 'status must be active or cancelled' });
            return;
          }
          sub.status = body.status;
        }
        if (body.lastUsedDaysAgo !== undefined) {
          const days = Number(body.lastUsedDaysAgo);
          if (!Number.isFinite(days) || days < 0) {
            sendJson(res, 400, { error: 'lastUsedDaysAgo must be non-negative' });
            return;
          }
          sub.lastUsedDaysAgo = Math.round(days);
        }
        storeApi.save(store);
        sendJson(res, 200, { subscription: sub, dashboard: computeDashboard(store) });
        return;
      }

      if (subMatch && method === 'DELETE') {
        const id = decodeURIComponent(subMatch[1]);
        const store = storeApi.load();
        const idx = store.subscriptions.findIndex((s) => s.id === id);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Subscription not found' });
          return;
        }
        store.subscriptions.splice(idx, 1);
        storeApi.save(store);
        sendJson(res, 200, { deletedId: id, dashboard: computeDashboard(store) });
        return;
      }

      // Smart Money Advice
      if (pathname === '/api/advice' && (method === 'GET' || method === 'POST')) {
        const body = method === 'POST' ? await readJsonBody(req) : {};
        const question = typeof body.question === 'string' ? body.question : '';
        const targetLanguage = typeof body.targetLanguage === 'string' ? body.targetLanguage : 'en-IN';
        const store = storeApi.load();
        const dashboard = computeDashboard(store);
        const advice = await generateSmartAdvice(dashboard, question, sarvamApiKey, fetchImpl, targetLanguage);
        sendJson(res, 200, advice);
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'API endpoint not found' });
        return;
      }

      if (method !== 'GET' && method !== 'HEAD') {
        sendJson(res, 405, { error: 'Method not allowed' });
        return;
      }

      serveStatic(req, res, publicDir, pathname);
    } catch (err) {
      const status = err.statusCode || 500;
      sendJson(res, status, { error: err.message || 'Internal server error' });
    }
  });

  return server;
}

if (require.main === module) {
  sarvamSuite.loadDotEnv(path.join(__dirname, '.env'));
  const port = Number(process.env.PORT) || DEFAULT_PORT;
  const server = createServer();
  server.listen(port, () => {
    console.log(`RupeeWise running at http://localhost:${port}`);
  });
}

module.exports = {
  createServer,
  computeDashboard,
  generateDeterministicAdvice,
  generateSmartAdvice,
  inferBucket,
  createSeedStore,
  createEmptyStore,
};
