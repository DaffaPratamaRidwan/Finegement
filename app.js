(function () {
  "use strict";

  var INCOME_CATEGORIES = ["Salary", "Business", "Investment", "Gift", "Other"];
  var OUTCOME_CATEGORIES = ["Food", "Transport", "Shopping", "Bills", "Entertainment", "Health", "Education", "Other"];
  var CATEGORY_EMOJI = {
    Salary: "💼", Business: "🏢", Investment: "📈", Gift: "🎁",
    Food: "🍔", Transport: "🚗", Shopping: "🛍️", Bills: "🧾",
    Entertainment: "🎬", Health: "💊", Education: "📚", Other: "✨"
  };
  var ACCOUNT_COLORS = ["#3ECF8E", "#E8B85C", "#6FA8FF", "#EF6461", "#B490E5", "#5FD3C4"];
  var PIE_COLORS = ["#3ECF8E", "#E8B85C", "#6FA8FF", "#EF6461", "#B490E5", "#5FD3C4", "#F2A65A", "#8A9A91"];
  var MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var STORAGE_KEY = "currency-data-v1";

  function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function todayISO() { return new Date().toISOString().slice(0, 10); }

  var accounts = [];
  var transactions = [];

  var ui = {
    tab: "dashboard",
    period: "monthly",
    refDate: new Date(),
    confirmDelAcc: null,
    confirmDelTx: null,
    confirmReset: false,
    txType: "outcome",
    accColor: ACCOUNT_COLORS[0]
  };

  function seed() {
    accounts = [];
    transactions = [];
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) { seed(); saveState(); return; }
      var parsed = JSON.parse(raw);
      accounts = Array.isArray(parsed.accounts) ? parsed.accounts : [];
      transactions = Array.isArray(parsed.transactions) ? parsed.transactions : [];
    } catch (e) { seed(); }
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ accounts: accounts, transactions: transactions })); } catch (e) {}
  }

  function fmtIDR(n) {
    var v = Math.round(n || 0);
    var grouped;
    try { grouped = v.toLocaleString("id-ID"); }
    catch (e) { grouped = String(v).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
    return "IDR " + grouped;
  }
  function fmtShort(n) {
    var v = Math.round(n || 0);
    var abs = Math.abs(v);
    if (abs >= 1000000) return (v / 1000000).toFixed(1).replace(/\.0$/, "") + "jt";
    if (abs >= 1000) return (v / 1000).toFixed(0) + "rb";
    return String(v);
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function onlyDigits(s) { return (s || "").replace(/[^\d]/g, ""); }
  function formatThousands(s) {
    var digits = onlyDigits(s);
    if (!digits) return "";
    digits = digits.replace(/^0+(?=\d)/, "");
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }
  function parseFormattedAmount(s) {
    var digits = onlyDigits(s);
    return digits ? parseInt(digits, 10) : 0;
  }

  function getAccountBalance(acc) {
    var delta = 0;
    for (var i = 0; i < transactions.length; i++) {
      var t = transactions[i];
      if (t.accountId === acc.id) delta += (t.type === "income" ? t.amount : -t.amount);
    }
    return acc.initialBalance + delta;
  }
  function totalBalance() {
    var s = 0;
    for (var i = 0; i < accounts.length; i++) s += getAccountBalance(accounts[i]);
    return s;
  }

  function inPeriod(dateStr, ref, p) {
    var d = new Date(dateStr + "T00:00:00");
    if (p === "daily") return d.toDateString() === ref.toDateString();
    if (p === "monthly") return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth();
    return d.getFullYear() === ref.getFullYear();
  }
  function getPeriodTx() {
    return transactions.filter(function (t) { return inPeriod(t.date, ui.refDate, ui.period); });
  }
  function periodLabel() {
    var d = ui.refDate;
    if (ui.period === "daily") return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    if (ui.period === "monthly") return MONTH_NAMES[d.getMonth()] + " " + d.getFullYear();
    return String(d.getFullYear());
  }

  function switchTab(tab) {
    ui.tab = tab;
    ["dashboard", "accounts", "stats"].forEach(function (t) {
      document.getElementById("screen-" + t).classList.toggle("active", t === tab);
      document.getElementById("nav-" + t).classList.toggle("active", t === tab);
    });
    renderAll();
  }

  function renderAll() {
    if (ui.tab === "dashboard") renderDashboard();
    if (ui.tab === "accounts") renderAccounts();
    if (ui.tab === "stats") renderStats();
  }

  function renderDashboard() {
    var el = document.getElementById("screen-dashboard");
    var periodTx = transactions.filter(function (t) { return inPeriod(t.date, new Date(), "monthly"); });
    var inc = periodTx.filter(function (t) { return t.type === "income"; }).reduce(function (s, t) { return s + t.amount; }, 0);
    var out = periodTx.filter(function (t) { return t.type === "outcome"; }).reduce(function (s, t) { return s + t.amount; }, 0);
    var recent = transactions.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 6);

    var accCards = accounts.map(function (acc) {
      return '<div class="card acc-card">' +
        '<div class="acc-swatch" style="background:' + acc.color + '"></div>' +
        '<div class="acc-bank">' + esc(acc.bank) + '</div>' +
        '<div class="acc-name">' + esc(acc.name) + '</div>' +
        '<div class="acc-bal mono">' + fmtIDR(getAccountBalance(acc)) + '</div>' +
        '</div>';
    }).join("");

    var txRows = recent.length ? recent.map(function (t) {
      var acc = accounts.filter(function (a) { return a.id === t.accountId; })[0];
      var color = t.type === "income" ? "#12281F" : "#2A1616";
      var amtColor = t.type === "income" ? "var(--green)" : "var(--red)";
      var sign = t.type === "income" ? "+" : "-";
      return '<div class="card tx-row">' +
        '<div class="tx-icon" style="background:' + color + '">' + (CATEGORY_EMOJI[t.category] || "✨") + '</div>' +
        '<div class="tx-mid"><div class="tx-note">' + esc(t.note || t.category) + '</div>' +
        '<div class="tx-sub">' + (acc ? esc(acc.name) : "—") + " · " + t.date + '</div></div>' +
        '<div class="tx-amt mono" style="color:' + amtColor + '">' + sign + fmtShort(t.amount) + '</div>' +
        '</div>';
    }).join("") : '<p class="empty-note">No transactions yet. Tap + to add one.</p>';

    el.innerHTML =
      '<div class="topbar"><div><div class="greet">Good day</div><div class="title">Your Currency</div></div>' +
      '<div class="badge">🏦</div></div>' +
      '<div class="card balance-card">' +
      '<div class="balance-label">Total balance</div>' +
      '<div class="balance-val mono">' + fmtIDR(totalBalance()) + '</div>' +
      '<div class="balrow">' +
      '<div class="balitem"><div class="balicon" style="background:#12281F">↓</div>' +
      '<div><div class="tx-sub" style="margin:0">Income · This month</div>' +
      '<div class="mono" style="color:var(--green);font-size:13px;font-weight:600">' + fmtShort(inc) + '</div></div></div>' +
      '<div class="balitem"><div class="balicon" style="background:#2A1616">↑</div>' +
      '<div><div class="tx-sub" style="margin:0">Outcome · This month</div>' +
      '<div class="mono" style="color:var(--red);font-size:13px;font-weight:600">' + fmtShort(out) + '</div></div></div>' +
      '</div></div>' +
      '<div class="section-head"><div class="section-title">Accounts</div>' +
      '<button class="link-btn" data-action="switch-tab" data-tab="accounts">See all</button></div>' +
      '<div class="acc-scroll">' + accCards +
      '<button class="acc-add" data-action="open-acc-modal">+</button></div>' +
      '<div class="section-title" style="margin-bottom:10px">Recent activity</div>' +
      txRows;
  }

  function renderAccounts() {
    var el = document.getElementById("screen-accounts");
    var rows = accounts.length ? accounts.map(function (acc) {
      var delBtn = ui.confirmDelAcc === acc.id
        ? '<button class="del-confirm" data-action="delete-acc" data-id="' + acc.id + '">Confirm</button>'
        : '<button class="del-btn" data-action="ask-delete-acc" data-id="' + acc.id + '">🗑</button>';
      return '<div class="card" style="padding:14px 16px; position:relative; overflow:hidden; margin-bottom:10px;">' +
        '<div style="position:absolute;left:0;top:0;bottom:0;width:4px;background:' + acc.color + '"></div>' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;padding-left:8px;">' +
        '<div style="display:flex;gap:10px;align-items:center;">' +
        '<div style="width:36px;height:36px;border-radius:10px;background:var(--surface2);display:flex;align-items:center;justify-content:center;">🏛</div>' +
        '<div><div style="font-size:14px;font-weight:600;">' + esc(acc.name) + '</div>' +
        '<div class="tx-sub">' + esc(acc.bank) + '</div></div></div>' + delBtn + '</div>' +
        '<div class="mono" style="font-size:18px;font-weight:600;margin-top:10px;padding-left:8px;">' + fmtIDR(getAccountBalance(acc)) + '</div>' +
        '</div>';
    }).join("") : '<p class="empty-note">No accounts yet. Add your first bank account.</p>';

    var resetBlock = "";
    if (accounts.length > 0 || transactions.length > 0) {
      resetBlock = ui.confirmReset
        ? '<div style="display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-bottom:18px;">' +
          '<span style="color:var(--faint);font-size:11px;">Erase all accounts &amp; transactions?</span>' +
          '<button class="del-confirm" data-action="reset-data">Confirm</button>' +
          '<button style="background:none;border:1px solid var(--border2);border-radius:8px;padding:6px 10px;color:var(--muted);font-size:11px;" data-action="cancel-reset">Cancel</button>' +
          '</div>'
        : '<div style="display:flex;justify-content:flex-end;margin-bottom:18px;">' +
          '<button style="background:none;border:none;color:var(--faint);font-size:12px;" data-action="ask-reset">🗑 Reset all data</button>' +
          '</div>';
    }

    el.innerHTML =
      '<div class="topbar"><div class="title">Accounts</div>' +
      '<button class="save-btn" style="width:auto;padding:8px 12px;font-size:12px;" data-action="open-acc-modal">+ Add</button></div>' +
      '<div class="card" style="padding:16px 18px;margin-bottom:12px;">' +
      '<div class="tx-sub" style="margin-bottom:4px;">Combined balance</div>' +
      '<div class="mono" style="font-size:22px;font-weight:600;">' + fmtIDR(totalBalance()) + '</div></div>' +
      resetBlock +
      rows;
  }

  function buildTrendChart() {
    var data = [];
    if (ui.period === "yearly") {
      for (var m = 0; m < 12; m++) {
        var monthTx = transactions.filter(function (t) {
          var d = new Date(t.date + "T00:00:00");
          return d.getFullYear() === ui.refDate.getFullYear() && d.getMonth() === m;
        });
        data.push({
          label: MONTH_NAMES[m],
          income: monthTx.filter(function (t) { return t.type === "income"; }).reduce(function (s, t) { return s + t.amount; }, 0),
          outcome: monthTx.filter(function (t) { return t.type === "outcome"; }).reduce(function (s, t) { return s + t.amount; }, 0)
        });
      }
    } else if (ui.period === "monthly") {
      var daysInMonth = new Date(ui.refDate.getFullYear(), ui.refDate.getMonth() + 1, 0).getDate();
      for (var day = 1; day <= daysInMonth; day++) {
        (function (day) {
          var dayTx = transactions.filter(function (t) {
            var d = new Date(t.date + "T00:00:00");
            return d.getFullYear() === ui.refDate.getFullYear() && d.getMonth() === ui.refDate.getMonth() && d.getDate() === day;
          });
          data.push({
            label: String(day),
            income: dayTx.filter(function (t) { return t.type === "income"; }).reduce(function (s, t) { return s + t.amount; }, 0),
            outcome: dayTx.filter(function (t) { return t.type === "outcome"; }).reduce(function (s, t) { return s + t.amount; }, 0)
          });
        })(day);
      }
    }
    if (!data.length) return "";
    var maxVal = 1;
    data.forEach(function (d) { maxVal = Math.max(maxVal, d.income, d.outcome); });
    var bars = data.map(function (d) {
      var hIn = Math.max(2, Math.round((d.income / maxVal) * 100));
      var hOut = Math.max(2, Math.round((d.outcome / maxVal) * 100));
      return '<div class="bargroup" title="' + d.label + '">' +
        '<div class="bar" style="height:' + hIn + '%;background:var(--green)"></div>' +
        '<div class="bar" style="height:' + hOut + '%;background:var(--red)"></div>' +
        '</div>';
    }).join("");
    return '<div class="card chartcard"><div class="chartlabel">Income vs outcome</div>' +
      '<div class="barchart">' + bars + '</div></div>';
  }

  function buildCategoryChart(periodTx) {
    var map = {};
    periodTx.filter(function (t) { return t.type === "outcome"; }).forEach(function (t) {
      map[t.category] = (map[t.category] || 0) + t.amount;
    });
    var entries = Object.keys(map).map(function (k) { return { name: k, value: map[k] }; })
      .sort(function (a, b) { return b.value - a.value; });
    if (!entries.length) return '<p class="empty-note">No outcome recorded for this period.</p>';

    var total = entries.reduce(function (s, e) { return s + e.value; }, 0);
    var gradParts = [];
    var acc = 0;
    entries.forEach(function (e, i) {
      var start = (acc / total) * 360;
      acc += e.value;
      var end = (acc / total) * 360;
      gradParts.push(PIE_COLORS[i % PIE_COLORS.length] + " " + start.toFixed(1) + "deg " + end.toFixed(1) + "deg");
    });
    var donutStyle = "background: conic-gradient(" + gradParts.join(", ") + ")";

    var rows = entries.slice(0, 5).map(function (e, i) {
      return '<div class="catrow"><div class="catdot" style="background:' + PIE_COLORS[i % PIE_COLORS.length] + '"></div>' +
        '<div class="catname">' + (CATEGORY_EMOJI[e.name] || "") + " " + esc(e.name) + '</div>' +
        '<div class="catval mono">' + fmtShort(e.value) + '</div></div>';
    }).join("");

    return '<div class="card catcard"><div class="donut" style="' + donutStyle + '"></div>' +
      '<div class="catlist">' + rows + '</div></div>';
  }

  function renderStats() {
    var el = document.getElementById("screen-stats");
    var periodTx = getPeriodTx();
    var inc = periodTx.filter(function (t) { return t.type === "income"; }).reduce(function (s, t) { return s + t.amount; }, 0);
    var out = periodTx.filter(function (t) { return t.type === "outcome"; }).reduce(function (s, t) { return s + t.amount; }, 0);

    var periods = ["daily", "monthly", "yearly"];
    var segBtns = periods.map(function (p) {
      return '<button data-action="set-period" data-period="' + p + '" class="' + (ui.period === p ? "active" : "") + '">' +
        p.charAt(0).toUpperCase() + p.slice(1) + '</button>';
    }).join("");

    var txRows = periodTx.length ? periodTx.map(function (t) {
      var acc = accounts.filter(function (a) { return a.id === t.accountId; })[0];
      var amtColor = t.type === "income" ? "var(--green)" : "var(--red)";
      var sign = t.type === "income" ? "+" : "-";
      var delBtn = ui.confirmDelTx === t.id
        ? '<button class="del-confirm" data-action="delete-tx" data-id="' + t.id + '">Del</button>'
        : '<button class="del-btn" data-action="ask-delete-tx" data-id="' + t.id + '">🗑</button>';
      return '<div class="card tx-row">' +
        '<div style="font-size:15px;">' + (CATEGORY_EMOJI[t.category] || "✨") + '</div>' +
        '<div class="tx-mid"><div class="tx-note" style="font-size:12px;">' + esc(t.note || t.category) + '</div>' +
        '<div class="tx-sub">' + (acc ? esc(acc.name) : "—") + " · " + t.date + '</div></div>' +
        '<div class="tx-amt mono" style="color:' + amtColor + ';font-size:12px;">' + sign + fmtShort(t.amount) + '</div>' +
        delBtn + '</div>';
    }).join("") : '<p class="empty-note">Nothing recorded yet.</p>';

    el.innerHTML =
      '<div class="title" style="margin-bottom:16px;">Statistics</div>' +
      '<div class="seg">' + segBtns + '</div>' +
      '<div class="pernav">' +
      '<button data-action="shift-period" data-dir="-1">‹</button>' +
      '<div class="lbl">' + periodLabel() + '</div>' +
      '<button data-action="shift-period" data-dir="1">›</button></div>' +
      '<div class="stat3">' +
      '<div class="card"><div class="l">Income</div><div class="v mono" style="color:var(--green)">' + fmtShort(inc) + '</div></div>' +
      '<div class="card"><div class="l">Outcome</div><div class="v mono" style="color:var(--red)">' + fmtShort(out) + '</div></div>' +
      '<div class="card"><div class="l">Net</div><div class="v mono" style="color:var(--gold)">' + fmtShort(inc - out) + '</div></div>' +
      '</div>' +
      buildTrendChart() +
      '<div class="section-title" style="margin-bottom:10px;">Spending by category</div>' +
      buildCategoryChart(periodTx) +
      '<div class="section-title" style="margin-bottom:10px;">Transactions this period</div>' +
      txRows;
  }

  function populateTxFormOptions() {
    var accSel = document.getElementById("in-tx-account");
    accSel.innerHTML = accounts.map(function (a) {
      return '<option value="' + a.id + '">' + esc(a.name) + " (" + esc(a.bank) + ")</option>";
    }).join("");
    var cats = ui.txType === "income" ? INCOME_CATEGORIES : OUTCOME_CATEGORIES;
    var catSel = document.getElementById("in-tx-category");
    catSel.innerHTML = cats.map(function (c) {
      return '<option value="' + c + '">' + CATEGORY_EMOJI[c] + " " + c + '</option>';
    }).join("");
    document.getElementById("in-tx-date").value = todayISO();
    var warn = document.getElementById("tx-warn");
    var btn = document.getElementById("btn-submit-tx");
    if (accounts.length === 0) { warn.style.display = "block"; btn.disabled = true; }
    else { warn.style.display = "none"; btn.disabled = false; }
  }

  function populateColorRow() {
    var row = document.getElementById("color-row");
    row.innerHTML = ACCOUNT_COLORS.map(function (c) {
      return '<button type="button" class="colordot ' + (ui.accColor === c ? "active" : "") + '" style="background:' + c + '" data-action="set-acc-color" data-color="' + c + '"></button>';
    }).join("");
  }

  function openTxModal() {
    ui.txType = "outcome";
    document.getElementById("btn-type-outcome").classList.add("active");
    document.getElementById("btn-type-income").classList.remove("active");
    document.getElementById("in-tx-amount").value = "";
    document.getElementById("in-tx-note").value = "";
    populateTxFormOptions();
    document.getElementById("overlay-tx").classList.add("active");
  }
  function closeTxModal() { document.getElementById("overlay-tx").classList.remove("active"); }

  function openAccModal() {
    ui.accColor = ACCOUNT_COLORS[0];
    document.getElementById("in-acc-name").value = "";
    document.getElementById("in-acc-bank").value = "";
    document.getElementById("in-acc-balance").value = "";
    populateColorRow();
    document.getElementById("overlay-acc").classList.add("active");
  }
  function closeAccModal() { document.getElementById("overlay-acc").classList.remove("active"); }

  function submitTx() {
    var amount = parseFormattedAmount(document.getElementById("in-tx-amount").value);
    var accountId = document.getElementById("in-tx-account").value;
    var category = document.getElementById("in-tx-category").value;
    var date = document.getElementById("in-tx-date").value || todayISO();
    var note = document.getElementById("in-tx-note").value.trim();
    if (!accountId || !amount || amount <= 0) return;
    transactions.unshift({ id: genId(), accountId: accountId, type: ui.txType, amount: amount, category: category, note: note, date: date });
    saveState();
    closeTxModal();
    renderAll();
  }

  function submitAcc() {
    var name = document.getElementById("in-acc-name").value.trim();
    var bank = document.getElementById("in-acc-bank").value.trim() || "Other";
    var balance = parseFormattedAmount(document.getElementById("in-acc-balance").value);
    if (!name) return;
    accounts.push({ id: genId(), name: name, bank: bank, initialBalance: balance, color: ui.accColor });
    saveState();
    closeAccModal();
    renderAll();
  }

  function deleteAccount(id) {
    accounts = accounts.filter(function (a) { return a.id !== id; });
    transactions = transactions.filter(function (t) { return t.accountId !== id; });
    ui.confirmDelAcc = null;
    saveState();
    renderAll();
  }
  function deleteTx(id) {
    transactions = transactions.filter(function (t) { return t.id !== id; });
    ui.confirmDelTx = null;
    saveState();
    renderAll();
  }

  function resetAllData() {
    accounts = [];
    transactions = [];
    ui.confirmReset = false;
    saveState();
    renderAll();
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-action]");
    if (!t) return;
    var action = t.getAttribute("data-action");

    if (action === "switch-tab") switchTab(t.getAttribute("data-tab"));
    else if (action === "open-tx-modal") openTxModal();
    else if (action === "close-tx-modal") closeTxModal();
    else if (action === "open-acc-modal") openAccModal();
    else if (action === "close-acc-modal") closeAccModal();
    else if (action === "set-tx-type") {
      ui.txType = t.getAttribute("data-type");
      document.getElementById("btn-type-outcome").classList.toggle("active", ui.txType === "outcome");
      document.getElementById("btn-type-income").classList.toggle("active", ui.txType === "income");
      populateTxFormOptions();
    }
    else if (action === "set-acc-color") { ui.accColor = t.getAttribute("data-color"); populateColorRow(); }
    else if (action === "submit-tx") submitTx();
    else if (action === "submit-acc") submitAcc();
    else if (action === "set-period") { ui.period = t.getAttribute("data-period"); renderStats(); }
    else if (action === "shift-period") {
      var dir = parseInt(t.getAttribute("data-dir"), 10);
      var d = new Date(ui.refDate);
      if (ui.period === "daily") d.setDate(d.getDate() + dir);
      else if (ui.period === "monthly") d.setMonth(d.getMonth() + dir);
      else d.setFullYear(d.getFullYear() + dir);
      ui.refDate = d;
      renderStats();
    }
    else if (action === "ask-delete-acc") { ui.confirmDelAcc = t.getAttribute("data-id"); renderAccounts(); }
    else if (action === "delete-acc") deleteAccount(t.getAttribute("data-id"));
    else if (action === "ask-delete-tx") { ui.confirmDelTx = t.getAttribute("data-id"); renderStats(); }
    else if (action === "delete-tx") deleteTx(t.getAttribute("data-id"));
    else if (action === "ask-reset") { ui.confirmReset = true; renderAccounts(); }
    else if (action === "cancel-reset") { ui.confirmReset = false; renderAccounts(); }
    else if (action === "reset-data") resetAllData();

    if (t.closest(".overlay") && (e.target === t.closest(".overlay"))) {}
  });

  document.addEventListener("input", function (e) {
    if (e.target.id === "in-tx-amount" || e.target.id === "in-acc-balance") {
      var el = e.target;
      var formatted = formatThousands(el.value);
      el.value = formatted;
    }
  });

  document.getElementById("overlay-tx").addEventListener("click", function (e) {
    if (e.target.id === "overlay-tx") closeTxModal();
  });
  document.getElementById("overlay-acc").addEventListener("click", function (e) {
    if (e.target.id === "overlay-acc") closeAccModal();
  });

  loadState();
  renderAll();
})();
