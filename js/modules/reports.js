import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';
import { ExcelTool } from '../core/excel.js';

let chartTrend = null;
let chartPay = null;

function getFiscalRange(fyStartYear, quarter) {
  // April-to-March Fiscal Year (Q1: Apr-Jun, Q2: Jul-Sep, Q3: Oct-Dec, Q4: Jan-Mar)
  const y = Number(fyStartYear);
  const ranges = {
    ALL: [`${y}-04-01`, `${y + 1}-03-31`],
    Q1:  [`${y}-04-01`, `${y}-06-30`],
    Q2:  [`${y}-07-01`, `${y}-09-30`],
    Q3:  [`${y}-10-01`, `${y}-12-31`],
    Q4:  [`${y + 1}-01-01`, `${y + 1}-03-31`]
  };
  return ranges[quarter] || ranges.ALL;
}

export async function renderReports(container) {
  const [sales, purchases, products, warehouses, employees, returns, expenses, settingsList] = await Promise.all([
    DB.getAll('sales'),
    DB.getAll('purchases'),
    DB.getAll('products'),
    DB.getAll('warehouses'),
    DB.getAll('employees'),
    DB.getAll('returns'),
    DB.getAll('expenses'),
    DB.getAll('settings')
  ]);

  const settings = settingsList[0] || {};
  const now = new Date();
  const nowYear = now.getFullYear();
  const defaultFY = now.getMonth() >= 3 ? nowYear : nowYear - 1;
  const defaultStart = `${nowYear}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  const defaultEnd = Utils.today();

  container.innerHTML = `
    <!-- Filter, Print & Export Bar -->
    <div class="card p-4 mb-5 flex flex-wrap gap-3 items-end justify-between">
      <div class="flex flex-wrap gap-3 items-end">
        <div>
          <label class="text-xs font-semibold block mb-1">Period / Fiscal Year</label>
          <select id="rep-fy" class="input-field text-xs w-44">
            <option value="${defaultFY}" selected>FY ${defaultFY}-${defaultFY + 1} (Apr–Mar)</option>
            <option value="${defaultFY - 1}">FY ${defaultFY - 1}-${defaultFY} (Apr–Mar)</option>
            <option value="${defaultFY - 2}">FY ${defaultFY - 2}-${defaultFY - 1} (Apr–Mar)</option>
            <option value="CUSTOM">Custom Date Range</option>
            <option value="ALL_TIME">All Time</option>
          </select>
        </div>

        <!-- Quarter Selector (Fiscal Year Mode Only) -->
        <div id="rep-q-wrap">
          <label class="text-xs font-semibold block mb-1">Quarter</label>
          <select id="rep-q" class="input-field text-xs w-36">
            <option value="ALL">Full Year</option>
            <option value="Q1">Q1 (Apr-Jun)</option>
            <option value="Q2">Q2 (Jul-Sep)</option>
            <option value="Q3">Q3 (Oct-Dec)</option>
            <option value="Q4">Q4 (Jan-Mar)</option>
          </select>
        </div>

        <!-- Custom Start & End Date Inputs -->
        <div id="rep-custom-wrap" class="hidden flex flex-wrap gap-2 items-end">
          <div>
            <label class="text-xs font-semibold block mb-1">Start Date</label>
            <input id="rep-start" type="date" class="input-field text-xs w-36" value="${defaultStart}" />
          </div>
          <div>
            <label class="text-xs font-semibold block mb-1">End Date</label>
            <input id="rep-end" type="date" class="input-field text-xs w-36" value="${defaultEnd}" />
          </div>
        </div>

        <button id="btn-run-rep" class="btn-primary text-xs">
          <i class="fa-solid fa-filter"></i> Apply Filter
        </button>
      </div>

      <div class="flex flex-wrap gap-2">
        <button id="btn-print-pl" class="btn-primary text-xs bg-slate-800 hover:bg-slate-900">
          <i class="fa-solid fa-print"></i> Print P&amp;L (A4)
        </button>
        <button id="btn-exp-pl" class="btn-secondary text-xs">
          <i class="fa-solid fa-file-excel text-emerald-600"></i> Export Excel
        </button>
      </div>
    </div>

    <!-- KPI Cards -->
    <div id="rep-kpis" class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5"></div>

    <!-- Charts Row -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-5">
      <div class="card p-4 lg:col-span-2">
        <h3 id="chart-trend-title" class="font-bold text-sm mb-3">Revenue, Gross Profit &amp; Net Profit (${Utils.activeCurrency.code})</h3>
        <div class="h-64"><canvas id="chart-rev-profit"></canvas></div>
      </div>
      <div class="card p-4">
        <h3 class="font-bold text-sm mb-3">Sales by Payment Method</h3>
        <div class="h-64"><canvas id="chart-pay-method"></canvas></div>
      </div>
    </div>

    <!-- Breakdown Tables -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5">
      <div class="card p-4">
        <h3 class="font-bold text-sm mb-3">Employee Sales &amp; Commission Report</h3>
        <div id="rep-emp-table" class="overflow-x-auto"></div>
      </div>
      <div class="card p-4">
        <h3 class="font-bold text-sm mb-3">Warehouse Inventory Valuation</h3>
        <div id="rep-wh-table" class="overflow-x-auto"></div>
      </div>
    </div>

    <!-- Operating Expense Breakdown -->
    <div class="card p-4">
      <h3 class="font-bold text-sm mb-3">Operating Expenses by Category</h3>
      <div id="rep-exp-table" class="overflow-x-auto"></div>
    </div>
  `;

  let lastSummary = {};

  const getItemUnitCost = (item) => {
    if (item.cost !== undefined && item.cost !== null) return Number(item.cost) || 0;
    const prod = products.find(p => p.id === item.productId);
    return Number(prod?.cost || 0);
  };

  const syncFilterInputs = () => {
    const mode = document.getElementById('rep-fy').value;
    document.getElementById('rep-q-wrap').classList.toggle('hidden', mode === 'CUSTOM' || mode === 'ALL_TIME');
    document.getElementById('rep-custom-wrap').classList.toggle('hidden', mode !== 'CUSTOM');
  };

  const computeAndDraw = () => {
    const fy = document.getElementById('rep-fy').value;
    const q = document.getElementById('rep-q').value;

    let filteredSales = sales;
    let filteredPurchases = purchases;
    let filteredReturns = returns.filter(r => r.type === 'SALE_RETURN');
    let filteredExpenses = expenses;

    let periodLabel = 'All Time';
    let dateRangeText = 'All Recorded Dates';
    let useDailyGrouping = false;

    if (fy === 'CUSTOM') {
      const start = document.getElementById('rep-start').value;
      const end = document.getElementById('rep-end').value;

      if (!start || !end) {
        return Utils.toast('Please select both Start Date and End Date', 'error');
      }
      if (start > end) {
        return Utils.toast('Start Date cannot be later than End Date', 'error');
      }

      periodLabel = 'Custom Date Range';
      dateRangeText = `${start} to ${end}`;

      const diffDays = Math.round((new Date(end) - new Date(start)) / 86400000);
      useDailyGrouping = diffDays <= 45;

      filteredSales = sales.filter(s => s.date >= start && s.date <= end);
      filteredPurchases = purchases.filter(p => p.date >= start && p.date <= end);
      filteredReturns = filteredReturns.filter(r => r.date >= start && r.date <= end);
      filteredExpenses = expenses.filter(e => e.date >= start && e.date <= end);
    } else if (fy !== 'ALL_TIME') {
      const [start, end] = getFiscalRange(fy, q);
      periodLabel = `FY ${fy}-${Number(fy) + 1} (${q})`;
      dateRangeText = `${start} to ${end}`;

      filteredSales = sales.filter(s => s.date >= start && s.date <= end);
      filteredPurchases = purchases.filter(p => p.date >= start && p.date <= end);
      filteredReturns = filteredReturns.filter(r => r.date >= start && r.date <= end);
      filteredExpenses = expenses.filter(e => e.date >= start && e.date <= end);
    }

    // 1. P&L Calculations
    const grossSales = filteredSales.reduce((s, x) => s + Number(x.grandTotal || 0), 0);
    const salesReturnTotal = filteredReturns.reduce((s, x) => s + Number(x.totalAmount || 0), 0);
    const netRevenue = grossSales - salesReturnTotal;

    const grossCOGS = filteredSales.reduce((s, sale) => {
      return s + (sale.items || []).reduce((a, i) => a + (getItemUnitCost(i) * Number(i.qty || 0)), 0);
    }, 0);
    const returnedCOGS = filteredReturns.reduce((s, ret) => {
      return s + (ret.items || []).reduce((a, i) => a + (getItemUnitCost(i) * Number(i.qty || 0)), 0);
    }, 0);
    const netCOGS = Math.max(0, grossCOGS - returnedCOGS);

    const grossProfit = netRevenue - netCOGS;
    const grossMarginPct = netRevenue > 0 ? ((grossProfit / netRevenue) * 100).toFixed(1) : '0.0';

    const opExpenses = filteredExpenses.reduce((s, x) => s + Number(x.amount || 0), 0);
    const netProfit = grossProfit - opExpenses;
    const netMarginPct = netRevenue > 0 ? ((netProfit / netRevenue) * 100).toFixed(1) : '0.0';
    const purchaseTotal = filteredPurchases.reduce((s, x) => s + Number(x.total || 0), 0);

    // Render KPI Cards
    document.getElementById('rep-kpis').innerHTML = `
      <div class="card p-4">
        <p class="text-xs text-slate-500">Net Sales Revenue</p>
        <p class="text-lg md:text-xl font-bold text-blue-600 mt-1">${Utils.formatMoney(netRevenue)}</p>
        <p class="text-[11px] text-slate-400">Returns: -${Utils.formatMoney(salesReturnTotal)}</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500">${i18n.t('gross_profit')}</p>
        <p class="text-lg md:text-xl font-bold text-slate-800 mt-1">${Utils.formatMoney(grossProfit)}</p>
        <p class="text-[11px] text-slate-400">Net COGS: ${Utils.formatMoney(netCOGS)} (${grossMarginPct}%)</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500">Operating Expenses</p>
        <p class="text-lg md:text-xl font-bold text-rose-600 mt-1">${Utils.formatMoney(opExpenses)}</p>
        <p class="text-[11px] text-slate-400">${filteredExpenses.length} entries | PO: ${Utils.formatMoney(purchaseTotal)}</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500">${i18n.t('net_profit')}</p>
        <p class="text-lg md:text-xl font-bold ${netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'} mt-1">${Utils.formatMoney(netProfit)}</p>
        <p class="text-[11px] ${netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}">Net Margin: ${netMarginPct}%</p>
      </div>
    `;

    // 2. Employee Sales & Commission Table
    const empStats = employees.map(emp => {
      const empSales = filteredSales.filter(s => s.employeeId === emp.id);
      const rev = empSales.reduce((a, b) => a + Number(b.grandTotal || 0), 0);
      const comm = empSales.reduce((a, b) => a + Number(b.commissionAmount || 0), 0);
      return { name: emp.name, tier: emp.tier, orders: empSales.length, revenue: rev, commission: comm };
    });

    document.getElementById('rep-emp-table').innerHTML = `
      <table class="w-full text-xs text-left">
        <thead class="bg-slate-50 border-b">
          <tr>
            <th class="p-2">Staff</th>
            <th class="p-2">Orders</th>
            <th class="p-2">Sales</th>
            <th class="p-2 text-right">Commission</th>
          </tr>
        </thead>
        <tbody class="divide-y">
          ${empStats.map(e => `
            <tr>
              <td class="p-2 font-medium">${e.name} <span class="text-slate-400">(${e.tier})</span></td>
              <td class="p-2">${e.orders}</td>
              <td class="p-2">${Utils.formatMoney(e.revenue)}</td>
              <td class="p-2 text-right font-bold text-emerald-600">${Utils.formatMoney(e.commission)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    // 3. Warehouse Inventory Valuation Table
    const whStats = warehouses.map(w => {
      let costVal = 0, retailVal = 0, units = 0;
      products.forEach(p => {
        const qty = Number(p.stock?.[w.id] || 0);
        units += qty;
        costVal += qty * Number(p.cost || 0);
        retailVal += qty * Number(p.price || 0);
      });
      return { name: w.name, units, costVal, retailVal };
    });

    document.getElementById('rep-wh-table').innerHTML = `
      <table class="w-full text-xs text-left">
        <thead class="bg-slate-50 border-b">
          <tr>
            <th class="p-2">Warehouse</th>
            <th class="p-2">Units</th>
            <th class="p-2">Cost Value</th>
            <th class="p-2 text-right">Retail Value</th>
          </tr>
        </thead>
        <tbody class="divide-y">
          ${whStats.map(w => `
            <tr>
              <td class="p-2 font-medium">${w.name}</td>
              <td class="p-2">${w.units}</td>
              <td class="p-2">${Utils.formatMoney(w.costVal)}</td>
              <td class="p-2 text-right font-bold text-blue-600">${Utils.formatMoney(w.retailVal)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    // 4. Expense Category Breakdown Table
    const expMap = {};
    filteredExpenses.forEach(e => {
      const cat = e.category || 'Other';
      expMap[cat] = (expMap[cat] || 0) + Number(e.amount || 0);
    });
    const expEntries = Object.entries(expMap).sort((a, b) => b[1] - a[1]);

    document.getElementById('rep-exp-table').innerHTML = expEntries.length === 0
      ? `<p class="text-xs text-slate-400">No operating expenses recorded in this period.</p>`
      : `
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-50 border-b">
            <tr><th class="p-2">Category</th><th class="p-2">% of Expenses</th><th class="p-2 text-right">Amount</th></tr>
          </thead>
          <tbody class="divide-y">
            ${expEntries.map(([cat, amt]) => `
              <tr>
                <td class="p-2 font-medium">${cat}</td>
                <td class="p-2 text-slate-500">${opExpenses > 0 ? ((amt / opExpenses) * 100).toFixed(1) : '0.0'}%</td>
                <td class="p-2 text-right font-bold text-rose-600">${Utils.formatMoney(amt)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;

    // 5. Render Charts (Daily for short custom ranges, Monthly otherwise)
    document.getElementById('chart-trend-title').textContent =
      `${useDailyGrouping ? 'Daily' : 'Monthly'} Revenue, Gross Profit & Net Profit (${Utils.activeCurrency.code})`;

    if (window.Chart) {
      const rate = Number(Utils.activeCurrency.rate) || 1;
      const keyLen = useDailyGrouping ? 10 : 7; // YYYY-MM-DD vs YYYY-MM
      const grouped = {};
      const ensureBucket = (k) => {
        if (!grouped[k]) grouped[k] = { rev: 0, gp: 0, exp: 0 };
      };

      filteredSales.forEach(s => {
        const k = (s.date || '').slice(0, keyLen) || 'Unknown';
        ensureBucket(k);
        const cogs = (s.items || []).reduce((a, i) => a + (getItemUnitCost(i) * Number(i.qty || 0)), 0);
        grouped[k].rev += Number(s.grandTotal || 0);
        grouped[k].gp += (Number(s.grandTotal || 0) - cogs);
      });

      filteredReturns.forEach(r => {
        const k = (r.date || '').slice(0, keyLen) || 'Unknown';
        ensureBucket(k);
        const rCogs = (r.items || []).reduce((a, i) => a + (getItemUnitCost(i) * Number(i.qty || 0)), 0);
        grouped[k].rev -= Number(r.totalAmount || 0);
        grouped[k].gp -= (Number(r.totalAmount || 0) - rCogs);
      });

      filteredExpenses.forEach(e => {
        const k = (e.date || '').slice(0, keyLen) || 'Unknown';
        ensureBucket(k);
        grouped[k].exp += Number(e.amount || 0);
      });

      const labels = Object.keys(grouped).sort();

      if (chartTrend) chartTrend.destroy();
      chartTrend = new Chart(document.getElementById('chart-rev-profit'), {
        type: 'bar',
        data: {
          labels: labels.length ? labels : ['No Data'],
          datasets: [
            { label: 'Net Revenue', data: labels.map(l => +(grouped[l].rev / rate).toFixed(2)), backgroundColor: '#2563eb' },
            { label: 'Gross Profit', data: labels.map(l => +(grouped[l].gp / rate).toFixed(2)), backgroundColor: '#0ea5e9' },
            { label: 'Net Profit', data: labels.map(l => +((grouped[l].gp - grouped[l].exp) / rate).toFixed(2)), backgroundColor: '#10b981' }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false }
      });

      const payMap = {};
      filteredSales.forEach(s => {
        const pm = s.paymentMethod || 'Other';
        payMap[pm] = (payMap[pm] || 0) + (Number(s.grandTotal || 0) / rate);
      });

      if (chartPay) chartPay.destroy();
      chartPay = new Chart(document.getElementById('chart-pay-method'), {
        type: 'doughnut',
        data: {
          labels: Object.keys(payMap).length ? Object.keys(payMap) : ['No Sales'],
          datasets: [{
            data: Object.keys(payMap).length ? Object.values(payMap).map(v => +v.toFixed(2)) : [1],
            backgroundColor: ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444']
          }]
        },
        options: { responsive: true, maintainAspectRatio: false }
      });
    }

    lastSummary = {
      period: periodLabel,
      dateRangeText,
      salesCount: filteredSales.length,
      returnCount: filteredReturns.length,
      grossSales, salesReturnTotal, netRevenue, netCOGS, grossProfit,
      grossMarginPct, opExpenses, netProfit, netMarginPct, purchaseTotal,
      expEntries, empStats, whStats
    };
  };

  // Event Listeners
  document.getElementById('rep-fy').onchange = () => {
    syncFilterInputs();
    computeAndDraw();
  };
  document.getElementById('rep-q').onchange = computeAndDraw;
  document.getElementById('rep-start').onchange = computeAndDraw;
  document.getElementById('rep-end').onchange = computeAndDraw;
  document.getElementById('btn-run-rep').onclick = computeAndDraw;

  // A4 Profit & Loss Print Handler
  document.getElementById('btn-print-pl').onclick = () => printPnLA4(lastSummary, settings);

  // Excel Export Handler
  document.getElementById('btn-exp-pl').onclick = () => {
    const rows = [
      { Metric: 'Period', Value: lastSummary.period },
      { Metric: 'Date Range', Value: lastSummary.dateRangeText },
      { Metric: 'Gross Sales', Value: lastSummary.grossSales },
      { Metric: 'Less: Sales Returns', Value: -lastSummary.salesReturnTotal },
      { Metric: 'Net Sales Revenue', Value: lastSummary.netRevenue },
      { Metric: 'Less: Net COGS', Value: -lastSummary.netCOGS },
      { Metric: 'Gross Profit', Value: lastSummary.grossProfit },
      { Metric: 'Gross Margin %', Value: `${lastSummary.grossMarginPct}%` },
      { Metric: 'Less: Operating Expenses', Value: -lastSummary.opExpenses },
      { Metric: 'Net Profit', Value: lastSummary.netProfit },
      { Metric: 'Net Margin %', Value: `${lastSummary.netMarginPct}%` },
      { Metric: 'Total Purchases (PO)', Value: lastSummary.purchaseTotal },
      ...lastSummary.empStats.map(e => ({
        Metric: `Commission - ${e.name} (${e.tier})`,
        Value: e.commission
      }))
    ];
    ExcelTool.exportJSON(rows, `PnL_Report_${Utils.today()}.xlsx`, 'PnL_Report');
  };

  syncFilterInputs();
  computeAndDraw();
}

function printPnLA4(summary, settings) {
  const area = document.getElementById('print-area');
  const totalCommission = (summary.empStats || []).reduce((a, b) => a + Number(b.commission || 0), 0);
  const totalInvCost = (summary.whStats || []).reduce((a, b) => a + Number(b.costVal || 0), 0);
  const totalInvRetail = (summary.whStats || []).reduce((a, b) => a + Number(b.retailVal || 0), 0);
  const preparedBy = window.ERP?.currentEmployee?.name || 'Admin';

  area.innerHTML = `
    <div class="print-a4" style="font-family:'Inter','Noto Sans Myanmar',sans-serif; color:#0f172a;">
      <!-- Company & Statement Header -->
      <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #0f172a; padding-bottom:12px; margin-bottom:16px;">
        <div style="display:flex; align-items:center; gap:12px;">
          ${settings.showLogoOnPrint && settings.logoUrl
            ? `<img src="${settings.logoUrl}" style="height:52px; width:auto; object-fit:contain;">`
            : ''}
          <div>
            <h1 style="font-size:20px; font-weight:700; margin:0;">${settings.companyName || 'SmartBiz ERP'}</h1>
            <p style="font-size:11px; color:#475569; margin:2px 0;">${settings.address || ''}</p>
            <p style="font-size:11px; color:#475569; margin:0;">Tel: ${settings.phone || '-'}</p>
          </div>
        </div>
        <div style="text-align:right;">
          <h2 style="font-size:16px; font-weight:700; margin:0; text-transform:uppercase;">Profit &amp; Loss Statement</h2>
          <p style="font-size:12px; font-weight:600; color:#334155; margin:2px 0;">အရှုံးအမြတ် ရှင်းတမ်း</p>
          <p style="font-size:11px; margin:2px 0;"><strong>Period:</strong> ${summary.period} (${summary.dateRangeText})</p>
          <p style="font-size:11px; margin:0;"><strong>Currency:</strong> ${Utils.activeCurrency.code} | <strong>Printed:</strong> ${Utils.today()}</p>
        </div>
      </div>

      <!-- Main Income Statement Table -->
      <table style="width:100%; border-collapse:collapse; font-size:12px; margin-bottom:18px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1; padding:8px; text-align:left;">Account / Description</th>
            <th style="border:1px solid #cbd5e1; padding:8px; text-align:right; width:28%;">Amount (${Utils.activeCurrency.code})</th>
          </tr>
        </thead>
        <tbody>
          <tr style="background:#f8fafc;">
            <td colspan="2" style="border:1px solid #cbd5e1; padding:6px 8px; font-weight:700; text-transform:uppercase; font-size:11px;">1. Revenue (ဝင်ငွေ)</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1; padding:7px 8px 7px 20px;">Gross Sales Revenue (${summary.salesCount} invoices)</td>
            <td style="border:1px solid #cbd5e1; padding:7px 8px; text-align:right;">${Utils.formatMoney(summary.grossSales)}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1; padding:7px 8px 7px 20px; color:#b91c1c;">Less: Sales Returns &amp; Credit Notes (${summary.returnCount} returns)</td>
            <td style="border:1px solid #cbd5e1; padding:7px 8px; text-align:right; color:#b91c1c;">(${Utils.formatMoney(summary.salesReturnTotal)})</td>
          </tr>
          <tr style="background:#eff6ff; font-weight:700;">
            <td style="border:1px solid #cbd5e1; padding:8px;">Net Sales Revenue (အသားတင်ရောင်းရငွေ)</td>
            <td style="border:1px solid #cbd5e1; padding:8px; text-align:right;">${Utils.formatMoney(summary.netRevenue)}</td>
          </tr>

          <tr style="background:#f8fafc;">
            <td colspan="2" style="border:1px solid #cbd5e1; padding:6px 8px; font-weight:700; text-transform:uppercase; font-size:11px;">2. Cost of Goods Sold (ကုန်ပစ္စည်းအရင်းတန်ဖိုး)</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1; padding:7px 8px 7px 20px;">Net Cost of Goods Sold (COGS)</td>
            <td style="border:1px solid #cbd5e1; padding:7px 8px; text-align:right; color:#b91c1c;">(${Utils.formatMoney(summary.netCOGS)})</td>
          </tr>
          <tr style="background:#f1f5f9; font-weight:700;">
            <td style="border:1px solid #cbd5e1; padding:8px;">Gross Profit (ကုန်သွယ်မှုအမြတ် — Margin: ${summary.grossMarginPct}%)</td>
            <td style="border:1px solid #cbd5e1; padding:8px; text-align:right;">${Utils.formatMoney(summary.grossProfit)}</td>
          </tr>

          <tr style="background:#f8fafc;">
            <td colspan="2" style="border:1px solid #cbd5e1; padding:6px 8px; font-weight:700; text-transform:uppercase; font-size:11px;">3. Operating Expenses (လုပ်ငန်းလည်ပတ်မှု အသုံးစရိတ်များ)</td>
          </tr>
          ${(summary.expEntries || []).length === 0
            ? `<tr><td style="border:1px solid #cbd5e1; padding:7px 8px 7px 20px; color:#64748b;">No operating expenses recorded</td><td style="border:1px solid #cbd5e1; padding:7px 8px; text-align:right;">${Utils.formatMoney(0)}</td></tr>`
            : summary.expEntries.map(([cat, amt]) => `
                <tr>
                  <td style="border:1px solid #cbd5e1; padding:6px 8px 6px 20px;">${cat}</td>
                  <td style="border:1px solid #cbd5e1; padding:6px 8px; text-align:right;">${Utils.formatMoney(amt)}</td>
                </tr>
              `).join('')
          }
          <tr style="font-weight:700;">
            <td style="border:1px solid #cbd5e1; padding:7px 8px;">Total Operating Expenses</td>
            <td style="border:1px solid #cbd5e1; padding:7px 8px; text-align:right; color:#b91c1c;">(${Utils.formatMoney(summary.opExpenses)})</td>
          </tr>

          <tr style="background:${summary.netProfit >= 0 ? '#ecfdf5' : '#fef2f2'}; font-size:14px; font-weight:700;">
            <td style="border:2px solid #0f172a; padding:10px 8px;">NET PROFIT / (LOSS) — အသားတင်အမြတ် (Net Margin: ${summary.netMarginPct}%)</td>
            <td style="border:2px solid #0f172a; padding:10px 8px; text-align:right; color:${summary.netProfit >= 0 ? '#047857' : '#b91c1c'};">
              ${Utils.formatMoney(summary.netProfit)}
            </td>
          </tr>
        </tbody>
      </table>

      <!-- Supporting Schedules -->
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:14px; page-break-inside:avoid; break-inside:avoid; margin-bottom:24px;">
        <div>
          <h3 style="font-size:12px; font-weight:700; margin:0 0 6px 0;">Employee Commission Summary</h3>
          <table style="width:100%; border-collapse:collapse; font-size:11px;">
            <thead>
              <tr style="background:#f1f5f9;">
                <th style="border:1px solid #cbd5e1; padding:5px;">Staff</th>
                <th style="border:1px solid #cbd5e1; padding:5px; text-align:right;">Sales</th>
                <th style="border:1px solid #cbd5e1; padding:5px; text-align:right;">Comm.</th>
              </tr>
            </thead>
            <tbody>
              ${(summary.empStats || []).map(e => `
                <tr>
                  <td style="border:1px solid #cbd5e1; padding:5px;">${e.name}</td>
                  <td style="border:1px solid #cbd5e1; padding:5px; text-align:right;">${Utils.formatMoney(e.revenue)}</td>
                  <td style="border:1px solid #cbd5e1; padding:5px; text-align:right; font-weight:600;">${Utils.formatMoney(e.commission)}</td>
                </tr>
              `).join('')}
              <tr style="background:#f8fafc; font-weight:700;">
                <td colspan="2" style="border:1px solid #cbd5e1; padding:5px;">Total Payable Commission</td>
                <td style="border:1px solid #cbd5e1; padding:5px; text-align:right;">${Utils.formatMoney(totalCommission)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <h3 style="font-size:12px; font-weight:700; margin:0 0 6px 0;">Current Inventory Valuation</h3>
          <table style="width:100%; border-collapse:collapse; font-size:11px;">
            <thead>
              <tr style="background:#f1f5f9;">
                <th style="border:1px solid #cbd5e1; padding:5px;">Warehouse</th>
                <th style="border:1px solid #cbd5e1; padding:5px; text-align:right;">Cost Value</th>
                <th style="border:1px solid #cbd5e1; padding:5px; text-align:right;">Retail Value</th>
              </tr>
            </thead>
            <tbody>
              ${(summary.whStats || []).map(w => `
                <tr>
                  <td style="border:1px solid #cbd5e1; padding:5px;">${w.name} (${w.units})</td>
                  <td style="border:1px solid #cbd5e1; padding:5px; text-align:right;">${Utils.formatMoney(w.costVal)}</td>
                  <td style="border:1px solid #cbd5e1; padding:5px; text-align:right;">${Utils.formatMoney(w.retailVal)}</td>
                </tr>
              `).join('')}
              <tr style="background:#f8fafc; font-weight:700;">
                <td style="border:1px solid #cbd5e1; padding:5px;">Total Inventory</td>
                <td style="border:1px solid #cbd5e1; padding:5px; text-align:right;">${Utils.formatMoney(totalInvCost)}</td>
                <td style="border:1px solid #cbd5e1; padding:5px; text-align:right;">${Utils.formatMoney(totalInvRetail)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Signature Block -->
      <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:24px; margin-top:36px; text-align:center; font-size:11px; page-break-inside:avoid;">
        <div>
          <div style="border-top:1px solid #334155; padding-top:6px;"><strong>Prepared By</strong></div>
          <div style="color:#64748b; margin-top:2px;">${preparedBy}</div>
        </div>
        <div>
          <div style="border-top:1px solid #334155; padding-top:6px;"><strong>Checked By (Accountant)</strong></div>
          <div style="color:#64748b; margin-top:2px;">Date: ____ / ____ / ______</div>
        </div>
        <div>
          <div style="border-top:1px solid #334155; padding-top:6px;"><strong>Approved By (Management)</strong></div>
          <div style="color:#64748b; margin-top:2px;">Date: ____ / ____ / ______</div>
        </div>
      </div>
    </div>
  `;

  setTimeout(() => window.print(), 120);
}