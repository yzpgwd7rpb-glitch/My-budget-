/**
 * My Budget — Personal Monthly Budget Tracker (EGP)
 * Local-first PWA optimized for iPhone Safari
 */

const STORAGE_KEY = 'my_budget_egp_v1';
const TOTAL_MONTHLY_BUDGET = 9000;

const CATEGORIES = [
  {
    id: 'food_drinks',
    name: 'Food & Drinks',
    budget: 3000,
    icon: '🍽️',
    color: '#10B981',
    bg: 'rgba(16, 185, 129, 0.15)'
  },
  {
    id: 'transportation',
    name: 'Transportation',
    budget: 700,
    icon: '🚇',
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.15)'
  },
  {
    id: 'personal_misc',
    name: 'Personal & Miscellaneous',
    budget: 1000,
    icon: '✨',
    color: '#A78BFA',
    bg: 'rgba(167, 139, 250, 0.15)'
  },
  {
    id: 'home_utilities',
    name: 'Home & Utilities',
    budget: 1000,
    icon: '🏠',
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.15)'
  },
  {
    id: 'outings',
    name: 'Outings',
    budget: 500,
    icon: '☕',
    color: '#F472B6',
    bg: 'rgba(244, 114, 182, 0.15)'
  },
  {
    id: 'clothing',
    name: 'Clothing',
    budget: 2000,
    icon: '👕',
    color: '#60A5FA',
    bg: 'rgba(96, 165, 250, 0.15)'
  },
  {
    id: 'emergency_savings',
    name: 'Emergency Savings',
    budget: 800,
    icon: '🛡️',
    color: '#34D399',
    bg: 'rgba(52, 211, 153, 0.15)'
  }
];

// Verify fixed category sum equals 9,000 EGP
const VERIFIED_TOTAL = CATEGORIES.reduce((acc, c) => acc + c.budget, 0);
if (VERIFIED_TOTAL !== TOTAL_MONTHLY_BUDGET) {
  console.error('Budget mismatch:', VERIFIED_TOTAL);
}

// Application State
let appData = {
  months: {} // Format: { "2026-12": { expenses: [ { id, amount, categoryId, description, createdAt } ] } }
};

let activeMonthKey = getSystemMonthKey();
let selectedCategoryFilter = 'all';
let modalSelectedCategoryId = CATEGORIES[0].id;
let pendingOverBudgetExpense = null;
let pendingDeleteExpenseId = null;

// --- Date & Formatting Helpers ---

function getSystemMonthKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function formatMonthLabel(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function shiftMonthKey(monthKey, delta) {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return getSystemMonthKey(date);
}

function formatEGP(amount) {
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  const isWhole = Number.isInteger(rounded);
  return rounded.toLocaleString('en-US', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2
  });
}

function formatDateTime(isoString) {
  const date = new Date(isoString);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }) + ' • ' + date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit'
  });
}

// --- Storage Management ---

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.months === 'object') {
        appData = parsed;
      }
    }
  } catch (err) {
    console.error('Failed to read localStorage:', err);
  }
  ensureMonthExists(getSystemMonthKey());
  ensureMonthExists(activeMonthKey);
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
  } catch (err) {
    console.error('Failed to write localStorage:', err);
    showToast('Storage error: could not save data');
  }
}

function ensureMonthExists(monthKey) {
  if (!appData.months[monthKey]) {
    appData.months[monthKey] = {
      budget: TOTAL_MONTHLY_BUDGET,
      expenses: []
    };
    saveData();
  }
}

function getMonthExpenses(monthKey) {
  ensureMonthExists(monthKey);
  return appData.months[monthKey].expenses || [];
}

// --- Core Budget Calculations ---

function calculateMonthStats(monthKey) {
  const expenses = getMonthExpenses(monthKey);
  const categoryStats = {};

  CATEGORIES.forEach((cat) => {
    categoryStats[cat.id] = {
      ...cat,
      spent: 0,
      remaining: cat.budget,
      percent: 0,
      warningLevel: 'none' // 'none' | '80' | '90' | '100'
    };
  });

  let totalSpent = 0;

  expenses.forEach((exp) => {
    const amt = Number(exp.amount) || 0;
    totalSpent += amt;
    if (categoryStats[exp.categoryId]) {
      categoryStats[exp.categoryId].spent += amt;
    }
  });

  totalSpent = Math.round((totalSpent + Number.EPSILON) * 100) / 100;
  const totalRemaining = Math.round(((TOTAL_MONTHLY_BUDGET - totalSpent) + Number.EPSILON) * 100) / 100;
  const totalPercent = TOTAL_MONTHLY_BUDGET > 0 ? (totalSpent / TOTAL_MONTHLY_BUDGET) * 100 : 0;

  Object.values(categoryStats).forEach((stat) => {
    stat.spent = Math.round((stat.spent + Number.EPSILON) * 100) / 100;
    stat.remaining = Math.round(((stat.budget - stat.spent) + Number.EPSILON) * 100) / 100;
    stat.percent = stat.budget > 0 ? (stat.spent / stat.budget) * 100 : 0;

    if (stat.percent >= 100) {
      stat.warningLevel = '100';
    } else if (stat.percent >= 90) {
      stat.warningLevel = '90';
    } else if (stat.percent >= 80) {
      stat.warningLevel = '80';
    } else {
      stat.warningLevel = 'none';
    }
  });

  return {
    totalBudget: TOTAL_MONTHLY_BUDGET,
    totalSpent,
    totalRemaining,
    totalPercent,
    categories: categoryStats
  };
}

// --- Rendering ---

function renderAll() {
  // Always verify if system month rolled over on the 1st of a new month
  const currentSystemMonth = getSystemMonthKey();
  ensureMonthExists(currentSystemMonth);

  renderHeader(currentSystemMonth);
  const stats = calculateMonthStats(activeMonthKey);
  renderDashboard(stats);
  renderHistory();
}

function renderHeader(currentSystemMonth) {
  const labelEl = document.getElementById('currentMonthLabel');
  const nextBtn = document.getElementById('nextMonthBtn');
  const banner = document.getElementById('pastMonthBanner');

  labelEl.textContent = formatMonthLabel(activeMonthKey);

  // Disable navigating into future months beyond current calendar month
  nextBtn.disabled = activeMonthKey >= currentSystemMonth;

  if (activeMonthKey !== currentSystemMonth) {
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}

function renderDashboard(stats) {
  const remEl = document.getElementById('totalRemainingDisplay');
  const spentEl = document.getElementById('totalSpentDisplay');
  const progressBar = document.getElementById('overallProgressBar');
  const percentText = document.getElementById('overallPercentText');
  const statusPill = document.getElementById('overallStatusPill');

  remEl.innerHTML = `${formatEGP(stats.totalRemaining)} <span class="egp">EGP</span>`;
  remEl.classList.toggle('negative', stats.totalRemaining < 0);
  spentEl.textContent = `${formatEGP(stats.totalSpent)} EGP`;

  const clampedWidth = Math.min(Math.max(stats.totalPercent, 0), 100);
  progressBar.style.width = `${clampedWidth}%`;
  percentText.textContent = `${Math.round(stats.totalPercent)}% used`;

  progressBar.className = 'progress-fill';
  statusPill.className = 'hero-pill';

  if (stats.totalPercent >= 100) {
    progressBar.classList.add('warn-100');
    statusPill.classList.add('warn-100');
    statusPill.textContent = stats.totalRemaining < 0 ? 'Over Budget' : 'Budget Used';
  } else if (stats.totalPercent >= 90) {
    progressBar.classList.add('warn-90');
    statusPill.classList.add('warn-90');
    statusPill.textContent = 'Critical (90%+)';
  } else if (stats.totalPercent >= 80) {
    progressBar.classList.add('warn-80');
    statusPill.classList.add('warn-80');
    statusPill.textContent = 'Warning (80%+)';
  } else {
    statusPill.textContent = 'On Track';
  }

  // Render Warnings Banner
  const warningsContainer = document.getElementById('warningsContainer');
  warningsContainer.innerHTML = '';
  const warnings = [];

  CATEGORIES.forEach((cat) => {
    const s = stats.categories[cat.id];
    if (s.warningLevel === '100') {
      const overText = s.remaining < 0 ? ` (Exceeded by ${formatEGP(Math.abs(s.remaining))} EGP)` : '';
      warnings.push({
        level: '100',
        text: `Alert: ${s.name} budget is fully used${overText}.`
      });
    } else if (s.warningLevel === '90') {
      warnings.push({
        level: '90',
        text: `High Warning: ${s.name} has reached ${Math.round(s.percent)}% (${formatEGP(s.remaining)} EGP left).`
      });
    } else if (s.warningLevel === '80') {
      warnings.push({
        level: '80',
        text: `Heads up: ${s.name} has reached ${Math.round(s.percent)}% of its budget.`
      });
    }
  });

  if (warnings.length > 0) {
    warningsContainer.classList.remove('hidden');
    warnings.forEach((w) => {
      const div = document.createElement('div');
      div.className = `warning-banner level-${w.level}`;
      div.textContent = w.text;
      warningsContainer.appendChild(div);
    });
  } else {
    warningsContainer.classList.add('hidden');
  }

  // Render 7 Category Cards
  const listEl = document.getElementById('categoriesList');
  listEl.innerHTML = '';

  CATEGORIES.forEach((cat) => {
    const s = stats.categories[cat.id];
    const barWidth = Math.min(Math.max(s.percent, 0), 100);

    let statusClass = '';
    let barWarnClass = '';
    let badgeHtml = '';

    if (s.warningLevel === '100') {
      statusClass = 'status-100';
      barWarnClass = 'warn-100';
      badgeHtml = `<span class="cat-badge b-100">${s.remaining < 0 ? 'Exceeded' : '100% Used'}</span>`;
    } else if (s.warningLevel === '90') {
      statusClass = 'status-90';
      barWarnClass = 'warn-90';
      badgeHtml = `<span class="cat-badge b-90">90%+ Alert</span>`;
    } else if (s.warningLevel === '80') {
      statusClass = 'status-80';
      barWarnClass = 'warn-80';
      badgeHtml = `<span class="cat-badge b-80">80%+ Warning</span>`;
    }

    const card = document.createElement('div');
    card.className = `category-card ${statusClass}`;
    card.innerHTML = `
      <div class="cat-top">
        <div class="cat-left">
          <div class="cat-icon" style="background: ${cat.bg}; color: ${cat.color};">${cat.icon}</div>
          <div class="cat-info">
            <div class="cat-name-row">
              <span class="cat-name">${cat.name}</span>
              ${badgeHtml}
            </div>
            <div class="cat-sub">Spent ${formatEGP(s.spent)} of ${formatEGP(s.budget)} EGP (${Math.round(s.percent)}%)</div>
          </div>
        </div>
        <div class="cat-right">
          <span class="cat-remaining ${s.remaining < 0 ? 'negative' : ''}">${formatEGP(s.remaining)} EGP</span>
          <span class="cat-rem-label">${s.remaining < 0 ? 'over limit' : 'remaining'}</span>
        </div>
      </div>
      <div class="progress-track">
        <div class="progress-fill ${barWarnClass}" style="width: ${barWidth}%; ${!barWarnClass ? `background:${cat.color};` : ''}"></div>
      </div>
    `;
    listEl.appendChild(card);
  });
}

function renderHistory() {
  const expenses = getMonthExpenses(activeMonthKey);
  const filterBar = document.getElementById('categoryFilterBar');
  const listEl = document.getElementById('transactionsList');
  const countEl = document.getElementById('historyCountText');
  const filterLabelEl = document.getElementById('filterSummaryLabel');
  const filterTotalEl = document.getElementById('filterSummaryTotal');

  // Render Filter Pills
  filterBar.innerHTML = '';
  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = `filter-pill ${selectedCategoryFilter === 'all' ? 'active' : ''}`;
  allBtn.textContent = 'All';
  allBtn.addEventListener('click', () => {
    selectedCategoryFilter = 'all';
    renderHistory();
  });
  filterBar.appendChild(allBtn);

  CATEGORIES.forEach((cat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `filter-pill ${selectedCategoryFilter === cat.id ? 'active' : ''}`;
    btn.textContent = `${cat.icon} ${cat.name}`;
    btn.addEventListener('click', () => {
      selectedCategoryFilter = cat.id;
      renderHistory();
    });
    filterBar.appendChild(btn);
  });

  // Sort chronological (newest first)
  const sorted = [...expenses].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const filtered = selectedCategoryFilter === 'all'
    ? sorted
    : sorted.filter((e) => e.categoryId === selectedCategoryFilter);

  const filteredSum = filtered.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'transaction' : 'transactions'}`;
  if (selectedCategoryFilter === 'all') {
    filterLabelEl.textContent = 'Total Spent (All Categories)';
  } else {
    const activeCat = CATEGORIES.find((c) => c.id === selectedCategoryFilter);
    filterLabelEl.textContent = activeCat ? activeCat.name : 'Filtered';
  }
  filterTotalEl.textContent = `${formatEGP(filteredSum)} EGP`;

  listEl.innerHTML = '';

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🧾</div>
        <h3>No expenses recorded</h3>
        <p>Tap the green + button below to log an expense for ${formatMonthLabel(activeMonthKey)}.</p>
      </div>
    `;
    return;
  }

  filtered.forEach((exp) => {
    const cat = CATEGORIES.find((c) => c.id === exp.categoryId) || CATEGORIES[2];
    const title = exp.description && exp.description.trim() ? exp.description.trim() : cat.name;

    const item = document.createElement('div');
    item.className = 'tx-card';
    item.innerHTML = `
      <div class="tx-left">
        <div class="tx-icon" style="background: ${cat.bg}; color: ${cat.color};">${cat.icon}</div>
        <div class="tx-details">
          <div class="tx-desc">${escapeHtml(title)}</div>
          <div class="tx-meta">${cat.name} • ${formatDateTime(exp.createdAt)}</div>
        </div>
      </div>
      <div class="tx-right">
        <span class="tx-amount">-${formatEGP(exp.amount)} EGP</span>
        <div class="tx-actions">
          <button type="button" class="tx-action-btn edit" aria-label="Edit expense" title="Edit">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
            </svg>
          </button>
          <button type="button" class="tx-action-btn delete" aria-label="Delete expense" title="Delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
        </div>
      </div>
    `;

    item.querySelector('.edit').addEventListener('click', () => openExpenseModal(exp));
    item.querySelector('.delete').addEventListener('click', () => promptDeleteExpense(exp.id));

    listEl.appendChild(item);
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// --- Modal & Expense CRUD ---

function renderModalCategories(editingExpense = null) {
  const grid = document.getElementById('modalCategoryGrid');
  grid.innerHTML = '';

  CATEGORIES.forEach((cat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `modal-cat-option ${modalSelectedCategoryId === cat.id ? 'selected' : ''}`;
    btn.innerHTML = `<span class="opt-icon">${cat.icon}</span><span class="opt-label">${cat.name}</span>`;
    btn.addEventListener('click', () => {
      modalSelectedCategoryId = cat.id;
      renderModalCategories(editingExpense);
      updateSelectedCategoryHint(editingExpense);
    });
    grid.appendChild(btn);
  });

  updateSelectedCategoryHint(editingExpense);
}

function updateSelectedCategoryHint(editingExpense = null) {
  const hintEl = document.getElementById('selectedCategoryHint');
  const stats = calculateMonthStats(activeMonthKey);
  const catStat = stats.categories[modalSelectedCategoryId];
  if (!catStat) return;

  let available = catStat.remaining;
  if (editingExpense && editingExpense.categoryId === modalSelectedCategoryId) {
    available = Math.round(((available + Number(editingExpense.amount)) + Number.EPSILON) * 100) / 100;
  }

  hintEl.innerHTML = `Available in <strong>${catStat.name}</strong>: <strong>${formatEGP(available)} EGP</strong> of ${formatEGP(catStat.budget)} EGP`;
}

function openExpenseModal(expenseToEdit = null) {
  const overlay = document.getElementById('expenseModalOverlay');
  const titleEl = document.getElementById('modalTitle');
  const editIdInput = document.getElementById('editExpenseId');
  const amountInput = document.getElementById('expenseAmount');
  const descInput = document.getElementById('expenseDescription');
  const timestampText = document.getElementById('timestampText');
  const amountError = document.getElementById('amountError');
  const submitBtn = document.getElementById('saveExpenseBtn');

  amountError.classList.add('hidden');

  if (expenseToEdit) {
    titleEl.textContent = 'Edit Expense';
    submitBtn.textContent = 'Update Expense';
    editIdInput.value = expenseToEdit.id;
    amountInput.value = expenseToEdit.amount;
    descInput.value = expenseToEdit.description || '';
    modalSelectedCategoryId = expenseToEdit.categoryId;
    timestampText.textContent = `Originally recorded: ${formatDateTime(expenseToEdit.createdAt)}`;
  } else {
    titleEl.textContent = 'Add Expense';
    submitBtn.textContent = 'Save Expense';
    editIdInput.value = '';
    amountInput.value = '';
    descInput.value = '';
    modalSelectedCategoryId = CATEGORIES[0].id;
    timestampText.textContent = `Will record for ${formatMonthLabel(activeMonthKey)} (${formatDateTime(new Date().toISOString())})`;
  }

  renderModalCategories(expenseToEdit);
  overlay.classList.remove('hidden');
  setTimeout(() => amountInput.focus(), 120);
}

function closeExpenseModal() {
  document.getElementById('expenseModalOverlay').classList.add('hidden');
}

function handleExpenseSubmit(event) {
  event.preventDefault();

  const amountInput = document.getElementById('expenseAmount');
  const descInput = document.getElementById('expenseDescription');
  const editId = document.getElementById('editExpenseId').value;
  const amountError = document.getElementById('amountError');

  const rawAmount = parseFloat(amountInput.value);
  if (isNaN(rawAmount) || rawAmount <= 0) {
    amountError.classList.remove('hidden');
    amountInput.focus();
    return;
  }

  amountError.classList.add('hidden');
  const amount = Math.round((rawAmount + Number.EPSILON) * 100) / 100;
  const description = descInput.value.trim();
  const categoryId = modalSelectedCategoryId;

  // Check if this expense exceeds the category's remaining budget
  const stats = calculateMonthStats(activeMonthKey);
  const catStat = stats.categories[categoryId];
  let availableBefore = catStat.remaining;

  if (editId) {
    const existing = getMonthExpenses(activeMonthKey).find((e) => e.id === editId);
    if (existing && existing.categoryId === categoryId) {
      availableBefore = Math.round(((availableBefore + Number(existing.amount)) + Number.EPSILON) * 100) / 100;
    }
  }

  const expensePayload = {
    id: editId || `exp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    amount,
    categoryId,
    description,
    isEdit: Boolean(editId)
  };

  if (amount > availableBefore) {
    const overBy = Math.round(((amount - Math.max(availableBefore, 0)) + Number.EPSILON) * 100) / 100;
    pendingOverBudgetExpense = expensePayload;
    const msgEl = document.getElementById('overBudgetMessage');
    msgEl.textContent = `This ${formatEGP(amount)} EGP expense exceeds your remaining ${catStat.name} balance (${formatEGP(availableBefore)} EGP left) by ${formatEGP(overBy)} EGP. Do you want to record it anyway?`;
    document.getElementById('overBudgetOverlay').classList.remove('hidden');
    return;
  }

  commitExpenseSave(expensePayload);
}

function commitExpenseSave(payload) {
  const expenses = getMonthExpenses(activeMonthKey);

  if (payload.isEdit) {
    const idx = expenses.findIndex((e) => e.id === payload.id);
    if (idx !== -1) {
      expenses[idx] = {
        ...expenses[idx],
        amount: payload.amount,
        categoryId: payload.categoryId,
        description: payload.description
      };
    }
    showToast('Expense updated');
  } else {
    // Build timestamp aligned to activeMonthKey if user is adding to an archived month, or exact now for current month
    const now = new Date();
    let createdAt = now.toISOString();
    if (activeMonthKey !== getSystemMonthKey(now)) {
      const [y, m] = activeMonthKey.split('-').map(Number);
      const safeDay = Math.min(now.getDate(), new Date(y, m, 0).getDate());
      const archivedDate = new Date(y, m - 1, safeDay, now.getHours(), now.getMinutes(), now.getSeconds());
      createdAt = archivedDate.toISOString();
    }

    expenses.push({
      id: payload.id,
      amount: payload.amount,
      categoryId: payload.categoryId,
      description: payload.description,
      createdAt
    });
    showToast(`Saved ${formatEGP(payload.amount)} EGP`);
  }

  saveData();
  closeExpenseModal();
  renderAll();
}

function promptDeleteExpense(expenseId) {
  pendingDeleteExpenseId = expenseId;
  document.getElementById('deleteConfirmOverlay').classList.remove('hidden');
}

function executeDeleteExpense() {
  if (!pendingDeleteExpenseId) return;
  const expenses = getMonthExpenses(activeMonthKey);
  appData.months[activeMonthKey].expenses = expenses.filter((e) => e.id !== pendingDeleteExpenseId);
  pendingDeleteExpenseId = null;
  saveData();
  document.getElementById('deleteConfirmOverlay').classList.add('hidden');
  showToast('Expense deleted');
  renderAll();
}

// --- Toast Notification ---
let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
  }, 2400);
}

// --- Event Listeners & Initialization ---

function initEvents() {
  // Navigation tabs
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-view');
      document.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');

      document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
      document.getElementById(targetId).classList.add('active');
    });
  });

  // Month Switcher
  document.getElementById('prevMonthBtn').addEventListener('click', () => {
    activeMonthKey = shiftMonthKey(activeMonthKey, -1);
    ensureMonthExists(activeMonthKey);
    renderAll();
  });

  document.getElementById('nextMonthBtn').addEventListener('click', () => {
    const currentSystemMonth = getSystemMonthKey();
    if (activeMonthKey < currentSystemMonth) {
      activeMonthKey = shiftMonthKey(activeMonthKey, 1);
      ensureMonthExists(activeMonthKey);
      renderAll();
    }
  });

  document.getElementById('currentMonthLabel').addEventListener('click', () => {
    activeMonthKey = getSystemMonthKey();
    ensureMonthExists(activeMonthKey);
    renderAll();
  });

  document.getElementById('jumpToCurrentBtn').addEventListener('click', () => {
    activeMonthKey = getSystemMonthKey();
    ensureMonthExists(activeMonthKey);
    renderAll();
  });

  // Add Expense Modal Triggers
  document.getElementById('openAddModalBtn').addEventListener('click', () => openExpenseModal(null));
  document.getElementById('closeExpenseModalBtn').addEventListener('click', closeExpenseModal);
  document.getElementById('expenseModalOverlay').addEventListener('click', (e) => {
    if (e.target.id === 'expenseModalOverlay') closeExpenseModal();
  });

  document.getElementById('expenseForm').addEventListener('submit', handleExpenseSubmit);

  // Over-budget Confirmation
  document.getElementById('cancelOverBudgetBtn').addEventListener('click', () => {
    pendingOverBudgetExpense = null;
    document.getElementById('overBudgetOverlay').classList.add('hidden');
  });

  document.getElementById('confirmOverBudgetBtn').addEventListener('click', () => {
    document.getElementById('overBudgetOverlay').classList.add('hidden');
    if (pendingOverBudgetExpense) {
      const payload = pendingOverBudgetExpense;
      pendingOverBudgetExpense = null;
      commitExpenseSave(payload);
    }
  });

  // Delete Confirmation
  document.getElementById('cancelDeleteBtn').addEventListener('click', () => {
    pendingDeleteExpenseId = null;
    document.getElementById('deleteConfirmOverlay').classList.add('hidden');
  });

  document.getElementById('confirmDeleteBtn').addEventListener('click', executeDeleteExpense);

  // Automatic Month Rollover Check when app resumes from background on iOS
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const latestSystemMonth = getSystemMonthKey();
      if (!appData.months[latestSystemMonth]) {
        activeMonthKey = latestSystemMonth;
        ensureMonthExists(latestSystemMonth);
        renderAll();
      }
    }
  });
}

// Register Service Worker for Offline & Home Screen PWA support
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch((err) => {
      console.warn('Service worker registration skipped:', err);
    });
  });
}

// Boot App
loadData();
initEvents();
renderAll();
