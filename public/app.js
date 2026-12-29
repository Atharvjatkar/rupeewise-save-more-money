'use strict';

(function () {
  const state = {
    dashboard: null,
    txFilter: 'all',
  };

  const CATEGORY_BUCKET_DEFAULTS = {
    Rent: 'needs',
    Groceries: 'needs',
    Utilities: 'needs',
    Healthcare: 'needs',
    Transport: 'needs',
    Dining: 'wants',
    Shopping: 'wants',
    Entertainment: 'wants',
    Subscriptions: 'wants',
    SIP: 'savings',
    'Emergency Fund': 'savings',
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatINR(num) {
    const val = Math.round(Number(num) || 0);
    const sign = val < 0 ? '-' : '';
    return `${sign}₹${Math.abs(val).toLocaleString('en-IN')}`;
  }

  function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.classList.add('hidden');
    }, 2600);
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function formatCountdown(coolDownUntil) {
    const diff = new Date(coolDownUntil).getTime() - Date.now();
    if (diff <= 0) return 'Cool-down complete — decide now';
    const totalSec = Math.floor(diff / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s left`;
  }

  function updateWorkPreview() {
    const price = Number(document.getElementById('wish-price').value);
    const hourlyRate = state.dashboard?.profile?.hourlyRate || 500;
    const preview = document.getElementById('work-preview');
    if (!price || price <= 0) {
      preview.textContent = `Enter a price to see work-time cost (at ${formatINR(hourlyRate)}/hr).`;
      return;
    }
    const hrs = (price / hourlyRate).toFixed(1);
    const days = (price / (hourlyRate * 8)).toFixed(1);
    preview.textContent = `Costs ${hrs} hours (${days} workdays) of your time at ${formatINR(hourlyRate)}/hr.`;
  }

  function renderDashboard(dashboard) {
    state.dashboard = dashboard;
    const { profile, summary, breakdown, transactions, jars, wishlist, impulseMetrics, subscriptions, subscriptionMetrics } = dashboard;

    // Header & Profile inputs
    document.getElementById('health-score-value').textContent = `${summary.healthScore}/100`;
    document.getElementById('monthly-income-goal').value = profile.monthlyIncomeGoal;
    document.getElementById('hourly-rate').value = profile.hourlyRate;
    updateWorkPreview();

    // KPI Cards
    document.getElementById('kpi-income').textContent = formatINR(summary.loggedIncome);
    document.getElementById('kpi-unallocated').textContent = `Unallocated: ${formatINR(summary.unallocatedBalance)}`;
    document.getElementById('kpi-spent').textContent = formatINR(summary.totalExpenses);
    document.getElementById('kpi-base-income').textContent = `Budget Base: ${formatINR(summary.baseIncome)}`;
    document.getElementById('kpi-savings').textContent = formatINR(summary.savingsAllocated);
    document.getElementById('kpi-jars-total').textContent = `In Jars: ${formatINR(summary.totalSavedInJars)}`;
    const reclaimed = summary.totalSavedBySkipping + summary.cancelledAnnualSavings;
    document.getElementById('kpi-reclaimed').textContent = formatINR(reclaimed);
    document.getElementById('kpi-reclaimed-sub').textContent = `Skipped: ${formatINR(summary.totalSavedBySkipping)} • Leaks cut: ${formatINR(summary.cancelledAnnualSavings)}/yr`;

    // 50/30/20 Meter
    document.getElementById('meter-base-badge').textContent = `Base: ${formatINR(summary.baseIncome)}`;
    const totalPctSum = Math.max(
      100,
      breakdown.needs.pctOfIncome + breakdown.wants.pctOfIncome + breakdown.savings.pctOfIncome
    );
    document.getElementById('seg-needs').style.width = `${(breakdown.needs.pctOfIncome / totalPctSum) * 100}%`;
    document.getElementById('seg-wants').style.width = `${(breakdown.wants.pctOfIncome / totalPctSum) * 100}%`;
    document.getElementById('seg-savings').style.width = `${(breakdown.savings.pctOfIncome / totalPctSum) * 100}%`;

    const bucketDefs = [
      { key: 'needs', label: 'Needs (50% Goal)', fillClass: 'fill-needs' },
      { key: 'wants', label: 'Wants (30% Cap)', fillClass: 'fill-wants' },
      { key: 'savings', label: 'Savings (20% Goal)', fillClass: 'fill-savings' },
    ];

    document.getElementById('bucket-grid').innerHTML = bucketDefs
      .map((def) => {
        const b = breakdown[def.key];
        const isOver = def.key !== 'savings' && b.pctOfIncome > b.targetPct;
        const barWidth = Math.min(100, Math.round((b.pctOfIncome / Math.max(1, b.targetPct)) * 100));
        const badgeClass =
          b.status === 'on-track'
            ? 'badge-success'
            : b.status === 'watch' || b.status === 'building'
              ? 'badge-warn'
              : 'badge-danger';
        return `
          <div class="bucket-card">
            <div class="bucket-top">
              <span>${escapeHtml(def.label)}</span>
              <span class="badge ${badgeClass}">${b.pctOfIncome}%</span>
            </div>
            <div class="bucket-amounts">
              ${formatINR(b.actual)} of ${formatINR(b.target)} target
            </div>
            <div class="progress-track">
              <div class="progress-fill ${isOver ? 'fill-over' : def.fillClass}" style="width: ${barWidth}%"></div>
            </div>
          </div>
        `;
      })
      .join('');

    renderTransactions(transactions);
    renderJars(jars);
    renderWishlist(wishlist, impulseMetrics);
    renderSubscriptions(subscriptions, subscriptionMetrics);
  }

  function renderTransactions(transactions) {
    const filtered =
      state.txFilter === 'all'
        ? transactions
        : transactions.filter((t) => t.bucket === state.txFilter);

    const container = document.getElementById('tx-list');
    if (filtered.length === 0) {
      container.innerHTML = '<div class="empty-state">No transactions in this view yet.</div>';
      return;
    }

    container.innerHTML = filtered
      .map((tx) => {
        const badgeMap = {
          needs: 'badge-info',
          wants: 'badge-warn',
          savings: 'badge-success',
          income: 'badge-success',
        };
        const isIncome = tx.type === 'income';
        return `
          <div class="tx-row">
            <div class="tx-main">
              <div class="tx-title">
                <span>${escapeHtml(tx.description)}</span>
                <span class="badge ${badgeMap[tx.bucket] || 'badge-neutral'}">${escapeHtml(tx.bucket)}</span>
              </div>
              <div class="tx-meta">${escapeHtml(tx.category)} • ${escapeHtml(tx.date)}</div>
            </div>
            <div class="tx-right">
              <span class="${isIncome ? 'amt-income' : 'amt-expense'}">
                ${isIncome ? '+' : '-'}${formatINR(tx.amount)}
              </span>
              <button type="button" class="btn btn-danger-ghost" data-delete-tx="${escapeHtml(tx.id)}">✕</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderJars(jars) {
    const container = document.getElementById('jars-list');
    if (jars.length === 0) {
      container.innerHTML = '<div class="empty-state">Create a savings jar to start ring-fencing money.</div>';
      return;
    }

    container.innerHTML = jars
      .map(
        (jar) => `
        <div class="jar-card">
          <div class="jar-top">
            <span class="jar-name">${escapeHtml(jar.emoji)} ${escapeHtml(jar.name)}</span>
            <span class="badge ${jar.progressPct >= 100 ? 'badge-success' : 'badge-info'}">${jar.progressPct}%</span>
          </div>
          <div class="jar-amounts">
            ${formatINR(jar.currentAmount)} saved of ${formatINR(jar.targetAmount)}
            ${jar.remainingAmount > 0 ? `(${formatINR(jar.remainingAmount)} left)` : '• Goal reached!'}
          </div>
          <div class="progress-track">
            <div class="progress-fill fill-savings" style="width: ${jar.progressPct}%"></div>
          </div>
          <div class="jar-controls">
            <button type="button" class="btn btn-secondary btn-sm" data-jar-topup="${escapeHtml(jar.id)}" data-amount="500">+₹500</button>
            <button type="button" class="btn btn-secondary btn-sm" data-jar-topup="${escapeHtml(jar.id)}" data-amount="2000">+₹2,000</button>
            <input type="number" min="1" step="100" placeholder="Custom ₹" data-jar-input="${escapeHtml(jar.id)}" />
            <button type="button" class="btn btn-primary btn-sm" data-jar-custom="${escapeHtml(jar.id)}">Add</button>
            <button type="button" class="btn btn-danger-ghost" data-delete-jar="${escapeHtml(jar.id)}">Delete</button>
          </div>
        </div>
      `
      )
      .join('');
  }

  function renderWishlist(wishlist, impulseMetrics) {
    document.getElementById('impulse-saved-badge').textContent = `Saved: ${formatINR(impulseMetrics.totalSavedBySkipping)}`;
    const container = document.getElementById('wish-list');

    if (wishlist.length === 0) {
      container.innerHTML = '<div class="empty-state">No impulse purchases waiting. Stay mindful!</div>';
      return;
    }

    container.innerHTML = wishlist
      .map((item) => {
        const statusBadge =
          item.status === 'skipped'
            ? '<span class="badge badge-success">Skipped &amp; Saved</span>'
            : item.status === 'bought'
              ? '<span class="badge badge-neutral">Bought</span>'
              : `<span class="badge badge-warn" data-countdown="${escapeHtml(item.coolDownUntil)}">${escapeHtml(formatCountdown(item.coolDownUntil))}</span>`;

        const actions =
          item.status === 'cooling'
            ? `
              <button type="button" class="btn btn-secondary btn-sm" data-wish-eval="${escapeHtml(item.id)}">Prism Check</button>
              <button type="button" class="btn btn-primary btn-sm" data-wish-status="${escapeHtml(item.id)}" data-next="skipped">Skip &amp; Save</button>
              <button type="button" class="btn btn-ghost btn-sm" data-wish-status="${escapeHtml(item.id)}" data-next="bought">Buy</button>
            `
            : `<button type="button" class="btn btn-danger-ghost" data-delete-wish="${escapeHtml(item.id)}">✕</button>`;

        const evalBadge = item.evaluation
          ? `<span class="badge badge-info">${escapeHtml(item.evaluation.verdict)} · Regret ${item.evaluation.regretLikelihood}/5 (${escapeHtml(item.evaluation.bucket)})</span>`
          : '';

        return `
          <div class="item-row">
            <div class="item-main">
              <div class="item-title">
                <span>${escapeHtml(item.itemName)}</span>
                <span class="badge badge-info">${item.hoursOfWork}h work</span>
                ${statusBadge}
                ${evalBadge}
              </div>
              <div class="item-meta">
                ${formatINR(item.price)}${item.reason ? ` • "${escapeHtml(item.reason)}"` : ''}
              </div>
            </div>
            <div class="item-actions">${actions}</div>
          </div>
        `;
      })
      .join('');
  }

  function renderSubscriptions(subscriptions, metrics) {
    document.getElementById('leak-count-badge').textContent = `${metrics.leakCount} Leak${metrics.leakCount === 1 ? '' : 's'}`;
    document.getElementById('sub-metrics-strip').innerHTML = `
      <div class="sub-stat">Monthly Burn<strong>${formatINR(metrics.activeMonthlyTotal)}/mo</strong></div>
      <div class="sub-stat">Annual Burn<strong>${formatINR(metrics.activeAnnualTotal)}/yr</strong></div>
      <div class="sub-stat">Leak Savings<strong>${formatINR(metrics.potentialLeakAnnualSavings)}/yr</strong></div>
    `;

    const container = document.getElementById('sub-list');
    if (subscriptions.length === 0) {
      container.innerHTML = '<div class="empty-state">No recurring subscriptions logged.</div>';
      return;
    }

    container.innerHTML = subscriptions
      .map((sub) => {
        const leakBadge = sub.isLeak
          ? '<span class="badge badge-danger">Leak Alert</span>'
          : sub.status === 'cancelled'
            ? '<span class="badge badge-success">Cancelled</span>'
            : '<span class="badge badge-neutral">Active</span>';
        const toggleStatus = sub.status === 'active' ? 'cancelled' : 'active';
        const toggleLabel = sub.status === 'active' ? 'Cancel Leak' : 'Resume';

        return `
          <div class="item-row">
            <div class="item-main">
              <div class="item-title">
                <span>${escapeHtml(sub.name)}</span>
                ${leakBadge}
              </div>
              <div class="item-meta">
                ${formatINR(sub.amount)}/${escapeHtml(sub.billingCycle)} (${formatINR(sub.annualCost)}/yr) • Idle ${sub.lastUsedDaysAgo}d
              </div>
            </div>
            <div class="item-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-sub-toggle="${escapeHtml(sub.id)}" data-next="${toggleStatus}">${toggleLabel}</button>
              <button type="button" class="btn btn-danger-ghost" data-delete-sub="${escapeHtml(sub.id)}">✕</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  let lastAdvice = null;

  function renderAdvice(advice) {
    lastAdvice = advice;
    document.getElementById('advice-headline').textContent = advice.translatedHeadline || advice.headline || '';
    const badge = document.getElementById('advice-source-badge');
    badge.textContent = advice.source === 'sarvam' ? 'Sarvam AI (105B)' : 'Smart Analyzer';
    badge.className = `badge ${advice.source === 'sarvam' ? 'badge-success' : 'badge-info'}`;

    document.getElementById('advice-insights').innerHTML = (advice.insights || [])
      .map(
        (ins) => `
        <div class="insight-box ${escapeHtml(ins.type || 'info')}">
          <strong>${escapeHtml(ins.title)}</strong>
          <span>${escapeHtml(ins.detail)}</span>
        </div>
      `
      )
      .join('');

    const plan = advice.translatedActionPlan && advice.translatedActionPlan.length > 0
      ? advice.translatedActionPlan
      : advice.actionPlan || [];

    document.getElementById('advice-actions').innerHTML = plan
      .map((step) => `<li>${escapeHtml(step)}</li>`)
      .join('');
  }

  async function refreshAll(question = '') {
    const dashboard = await api('/api/dashboard');
    renderDashboard(dashboard);
    const advice = await api('/api/advice', {
      method: 'POST',
      body: JSON.stringify({ question }),
    });
    renderAdvice(advice);
  }

  function setupListeners() {
    document.getElementById('tx-date').value = new Date().toISOString().slice(0, 10);

    // Profile drawer toggle
    document.getElementById('toggle-profile-btn').addEventListener('click', () => {
      document.getElementById('profile-drawer').classList.toggle('hidden');
    });
    document.getElementById('close-profile-btn').addEventListener('click', () => {
      document.getElementById('profile-drawer').classList.add('hidden');
    });

    document.getElementById('profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            monthlyIncomeGoal: Number(document.getElementById('monthly-income-goal').value),
            hourlyRate: Number(document.getElementById('hourly-rate').value),
          }),
        });
        renderDashboard(res.dashboard);
        document.getElementById('profile-drawer').classList.add('hidden');
        showToast('Income & wage settings saved');
      } catch (err) {
        showToast(err.message);
      }
    });

    // Transaction type & category auto-mapping
    const txType = document.getElementById('tx-type');
    const txBucket = document.getElementById('tx-bucket');
    const txCategory = document.getElementById('tx-category');

    txType.addEventListener('change', () => {
      txBucket.disabled = txType.value === 'income';
    });

    txCategory.addEventListener('change', () => {
      const cat = txCategory.value;
      if (cat === 'Salary' || cat === 'Freelance') {
        txType.value = 'income';
        txBucket.disabled = true;
      } else {
        txType.value = 'expense';
        txBucket.disabled = false;
        if (CATEGORY_BUCKET_DEFAULTS[cat]) {
          txBucket.value = CATEGORY_BUCKET_DEFAULTS[cat];
        }
      }
    });

    const txAiBtn = document.getElementById('tx-ai-btn');
    if (txAiBtn) {
      txAiBtn.addEventListener('click', async () => {
        const raw = (document.getElementById('tx-ai-input').value || '').trim() || 'Paid ₹680 for Zomato dinner';
        txAiBtn.disabled = true;
        txAiBtn.textContent = 'Parsing...';
        try {
          const parsed = await api('/api/transactions/parse', {
            method: 'POST',
            body: JSON.stringify({ text: raw }),
          });
          txType.value = parsed.type || 'expense';
          txBucket.disabled = txType.value === 'income';
          if (parsed.type !== 'income') txBucket.value = parsed.bucket || 'wants';
          txCategory.value = parsed.category || 'Dining';
          document.getElementById('tx-amount').value = parsed.amount || 500;
          document.getElementById('tx-desc').value = parsed.description || raw;
          showToast(`Parsed via ${parsed.source === 'sarvam' ? 'Sarvam AI (105B)' : 'smart parser'} — click + Log Entry!`);
        } catch (err) {
          showToast(err.message);
        } finally {
          txAiBtn.disabled = false;
          txAiBtn.textContent = 'AI Fill';
        }
      });
    }

    document.getElementById('tx-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const payload = {
          type: txType.value,
          bucket: txType.value === 'income' ? 'income' : txBucket.value,
          category: txCategory.value,
          amount: Number(document.getElementById('tx-amount').value),
          description: document.getElementById('tx-desc').value,
          date: document.getElementById('tx-date').value,
        };
        const res = await api('/api/transactions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        renderDashboard(res.dashboard);
        document.getElementById('tx-amount').value = '';
        document.getElementById('tx-desc').value = '';
        showToast('Transaction logged');
        const advice = await api('/api/advice', { method: 'POST', body: JSON.stringify({}) });
        renderAdvice(advice);
      } catch (err) {
        showToast(err.message);
      }
    });

    document.getElementById('tx-filters').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      state.txFilter = btn.dataset.filter;
      document.querySelectorAll('#tx-filters .pill').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      if (state.dashboard) renderTransactions(state.dashboard.transactions);
    });

    document.getElementById('tx-list').addEventListener('click', async (e) => {
      const del = e.target.closest('[data-delete-tx]');
      if (!del) return;
      try {
        const res = await api(`/api/transactions/${encodeURIComponent(del.dataset.deleteTx)}`, { method: 'DELETE' });
        renderDashboard(res.dashboard);
        showToast('Transaction removed');
      } catch (err) {
        showToast(err.message);
      }
    });

    // Jars
    document.getElementById('toggle-jar-form-btn').addEventListener('click', () => {
      document.getElementById('jar-form').classList.toggle('hidden');
    });

    document.getElementById('jar-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/jars', {
          method: 'POST',
          body: JSON.stringify({
            emoji: document.getElementById('jar-emoji').value,
            name: document.getElementById('jar-name').value,
            targetAmount: Number(document.getElementById('jar-target').value),
            currentAmount: Number(document.getElementById('jar-initial').value || 0),
          }),
        });
        renderDashboard(res.dashboard);
        e.target.reset();
        e.target.classList.add('hidden');
        showToast('Savings jar created');
      } catch (err) {
        showToast(err.message);
      }
    });

    document.getElementById('jars-list').addEventListener('click', async (e) => {
      const preset = e.target.closest('[data-jar-topup]');
      if (preset) {
        try {
          const res = await api(`/api/jars/${encodeURIComponent(preset.dataset.jarTopup)}/topup`, {
            method: 'POST',
            body: JSON.stringify({ amount: Number(preset.dataset.amount), logTransaction: true }),
          });
          renderDashboard(res.dashboard);
          showToast(`Added ${formatINR(preset.dataset.amount)} to jar!`);
        } catch (err) {
          showToast(err.message);
        }
        return;
      }

      const customBtn = e.target.closest('[data-jar-custom]');
      if (customBtn) {
        const id = customBtn.dataset.jarCustom;
        const input = document.querySelector(`[data-jar-input="${id}"]`);
        const amount = Number(input?.value);
        if (!amount || amount <= 0) {
          showToast('Enter a positive amount');
          return;
        }
        try {
          const res = await api(`/api/jars/${encodeURIComponent(id)}/topup`, {
            method: 'POST',
            body: JSON.stringify({ amount, logTransaction: true }),
          });
          renderDashboard(res.dashboard);
          showToast(`Added ${formatINR(amount)} to jar!`);
        } catch (err) {
          showToast(err.message);
        }
        return;
      }

      const delBtn = e.target.closest('[data-delete-jar]');
      if (delBtn) {
        try {
          const res = await api(`/api/jars/${encodeURIComponent(delBtn.dataset.deleteJar)}`, { method: 'DELETE' });
          renderDashboard(res.dashboard);
          showToast('Jar deleted');
        } catch (err) {
          showToast(err.message);
        }
      }
    });

    // Wishlist
    document.getElementById('wish-price').addEventListener('input', updateWorkPreview);

    document.getElementById('wish-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/wishlist', {
          method: 'POST',
          body: JSON.stringify({
            itemName: document.getElementById('wish-name').value,
            price: Number(document.getElementById('wish-price').value),
            coolDownHours: Number(document.getElementById('wish-hours').value),
            reason: document.getElementById('wish-reason').value,
          }),
        });
        renderDashboard(res.dashboard);
        e.target.reset();
        updateWorkPreview();
        showToast('Item added to cool-down freeze!');
      } catch (err) {
        showToast(err.message);
      }
    });

    document.getElementById('wish-list').addEventListener('click', async (e) => {
      const evalBtn = e.target.closest('[data-wish-eval]');
      if (evalBtn) {
        evalBtn.disabled = true;
        evalBtn.textContent = 'Checking...';
        try {
          const res = await api(`/api/wishlist/${encodeURIComponent(evalBtn.dataset.wishEval)}/evaluate`, {
            method: 'POST',
            body: JSON.stringify({}),
          });
          renderDashboard(res.dashboard);
          showToast(`Prism Verdict: ${res.evaluation.verdict}`);
        } catch (err) {
          showToast(err.message);
        }
        return;
      }

      const actionBtn = e.target.closest('[data-wish-status]');
      if (actionBtn) {
        const next = actionBtn.dataset.next;
        try {
          const res = await api(`/api/wishlist/${encodeURIComponent(actionBtn.dataset.wishStatus)}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: next, logExpense: next === 'bought' }),
          });
          renderDashboard(res.dashboard);
          showToast(next === 'skipped' ? 'Impulse skipped — savings locked in!' : 'Marked as bought');
        } catch (err) {
          showToast(err.message);
        }
        return;
      }

      const delBtn = e.target.closest('[data-delete-wish]');
      if (delBtn) {
        try {
          const res = await api(`/api/wishlist/${encodeURIComponent(delBtn.dataset.deleteWish)}`, { method: 'DELETE' });
          renderDashboard(res.dashboard);
        } catch (err) {
          showToast(err.message);
        }
      }
    });

    // Subscriptions
    document.getElementById('sub-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/subscriptions', {
          method: 'POST',
          body: JSON.stringify({
            name: document.getElementById('sub-name').value,
            amount: Number(document.getElementById('sub-amount').value),
            billingCycle: document.getElementById('sub-cycle').value,
            lastUsedDaysAgo: Number(document.getElementById('sub-idle').value),
          }),
        });
        renderDashboard(res.dashboard);
        e.target.reset();
        document.getElementById('sub-idle').value = '30';
        showToast('Subscription added');
      } catch (err) {
        showToast(err.message);
      }
    });

    document.getElementById('sub-list').addEventListener('click', async (e) => {
      const toggleBtn = e.target.closest('[data-sub-toggle]');
      if (toggleBtn) {
        try {
          const res = await api(`/api/subscriptions/${encodeURIComponent(toggleBtn.dataset.subToggle)}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: toggleBtn.dataset.next }),
          });
          renderDashboard(res.dashboard);
          showToast(toggleBtn.dataset.next === 'cancelled' ? 'Subscription cancelled — leak plugged!' : 'Subscription resumed');
        } catch (err) {
          showToast(err.message);
        }
        return;
      }

      const delBtn = e.target.closest('[data-delete-sub]');
      if (delBtn) {
        try {
          const res = await api(`/api/subscriptions/${encodeURIComponent(delBtn.dataset.deleteSub)}`, { method: 'DELETE' });
          renderDashboard(res.dashboard);
        } catch (err) {
          showToast(err.message);
        }
      }
    });

    // Advice
    document.getElementById('advice-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const q = document.getElementById('advice-question').value.trim();
        const targetLanguage = document.getElementById('advice-lang')?.value || 'en-IN';
        const advice = await api('/api/advice', {
          method: 'POST',
          body: JSON.stringify({ question: q, targetLanguage }),
        });
        renderAdvice(advice);
      } catch (err) {
        showToast(err.message);
      }
    });

    const speakBtn = document.getElementById('advice-speak-btn');
    if (speakBtn) {
      speakBtn.addEventListener('click', async () => {
        if (!lastAdvice) return;
        const plan = lastAdvice.translatedActionPlan?.length ? lastAdvice.translatedActionPlan : lastAdvice.actionPlan || [];
        const text = `${lastAdvice.translatedHeadline || lastAdvice.headline}. ${plan.join('. ')}`;
        speakBtn.disabled = true;
        speakBtn.textContent = 'Speaking...';
        try {
          const res = await api('/api/sarvam/tts', {
            method: 'POST',
            body: JSON.stringify({
              text,
              languageCode: lastAdvice.targetLanguage || 'en-IN',
              speaker: 'simran_en_customer',
            }),
          });
          if (res.audioBase64) {
            const audio = new Audio(`data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`);
            await audio.play();
          } else if ('speechSynthesis' in window) {
            window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
          }
        } catch (err) {
          showToast(err.message);
        } finally {
          speakBtn.disabled = false;
          speakBtn.textContent = 'Listen';
        }
      });
    }

    // Live countdown ticker
    setInterval(() => {
      document.querySelectorAll('[data-countdown]').forEach((el) => {
        el.textContent = formatCountdown(el.dataset.countdown);
      });
    }, 1000);
  }

  setupListeners();
  refreshAll().catch((err) => showToast(`Failed to load dashboard: ${err.message}`));
})();
