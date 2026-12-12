import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';
import { ExcelTool } from '../core/excel.js';
import { Scanner } from '../core/scanner.js';
import { Audit } from '../core/audit.js';

let cart = [];

export async function renderSales(container) {
  const [products, customers, tiers, warehouses, promos, sales, settingsList] = await Promise.all([
    DB.getAll('products'), DB.getAll('customers'), DB.getAll('customerTiers'),
    DB.getAll('warehouses'), DB.getAll('promotions'), DB.getAll('sales'), DB.getAll('settings')
  ]);
  const settings = settingsList[0] || {};
  const activePromos = promos.filter(p => p.active);

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
      <div class="lg:col-span-2 card p-4">
        <div class="flex flex-wrap gap-2 justify-between items-center mb-3">
          <div class="flex gap-2 flex-1 min-w-[220px]">
            <input id="pos-barcode-input" class="input-field text-xs flex-1" placeholder="Scan Barcode or search SKU/Name..." />
            <button id="btn-pos-scan" class="btn-primary text-xs whitespace-nowrap"><i class="fa-solid fa-camera"></i> ${i18n.t('scan_barcode')}</button>
          </div>
          <select id="pos-wh" class="input-field w-auto text-xs">${warehouses.map(w => `<option value="${w.id}">${w.name}</option>`).join('')}</select>
        </div>

        <div id="pos-prod-grid" class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[380px] overflow-y-auto pr-1"></div>
      </div>

      <div class="card p-4 flex flex-col justify-between">
        <div class="space-y-2.5">
          <div>
            <label class="text-xs font-semibold">${i18n.t('customer')} (Tier Price List + Auto Discount)</label>
            <select id="pos-cust" class="input-field text-xs">
              ${customers.map(c => {
                const t = tiers.find(x => x.id === c.tierId) || { id: 'ct_reg', name: 'Regular', discountPct: 0 };
                return `<option value="${c.id}" data-tierid="${t.id}" data-disc="${t.discountPct}">${c.name} [${t.name} -${t.discountPct}%]</option>`;
              }).join('')}
            </select>
          </div>
          <div>
            <label class="text-xs font-semibold">${i18n.t('promo_code')}</label>
            <select id="pos-promo" class="input-field text-xs">
              <option value="">-- No Promotion --</option>
              ${activePromos.map(pr => `<option value="${pr.id}">${pr.code} (${pr.name})</option>`).join('')}
            </select>
          </div>
          <div id="pos-cart-list" class="border-t border-b py-2 max-h-44 overflow-y-auto space-y-2 text-xs"></div>
        </div>

        <div class="pt-3 space-y-1.5 text-sm">
          <div class="flex justify-between text-slate-500 text-xs"><span>${i18n.t('subtotal')}</span><span id="pos-sub">0</span></div>
          <div class="flex justify-between text-emerald-600 text-xs"><span>Tier % Discount (Non-Custom Items)</span><span id="pos-tier-disc">0</span></div>
          <div class="flex justify-between text-purple-600 text-xs"><span>Promotion Discount</span><span id="pos-promo-disc">0</span></div>
          <div class="flex justify-between text-slate-500 text-xs"><span>Tax (${settings.taxRate || 0}%)</span><span id="pos-tax">0</span></div>
          <div class="flex justify-between font-bold text-base border-t pt-1.5"><span>${i18n.t('total')}</span><span id="pos-total" class="text-blue-600">0</span></div>

          <div class="grid grid-cols-2 gap-2 pt-1">
            <div><label class="text-[11px] font-semibold text-slate-500">Paid Now</label><input id="pos-paid-amt" type="number" min="0" class="input-field text-xs py-1.5" /></div>
            <div><label class="text-[11px] font-semibold text-slate-500">Method</label>
              <select id="pos-pay" class="input-field text-xs py-1.5">
                <option value="Cash">Cash</option><option value="KBZPay">KBZPay</option><option value="WavePay">WavePay</option>
                <option value="Bank Transfer">Bank Transfer</option><option value="Credit">Credit (0 Paid)</option>
              </select>
            </div>
          </div>
          <button id="btn-checkout" class="btn-primary w-full justify-center mt-2"><i class="fa-solid fa-check"></i> Complete Sale & Print</button>
        </div>
      </div>
    </div>

    <div class="card p-4">
      <div class="flex justify-between items-center mb-3">
        <h3 class="font-bold">Sales History</h3>
        <button id="btn-export-sales" class="btn-secondary text-xs"><i class="fa-solid fa-file-excel text-emerald-600"></i> ${i18n.t('export_excel')}</button>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead class="bg-slate-50 border-b text-xs text-slate-600">
            <tr><th class="p-2.5">Invoice</th><th class="p-2.5">Date</th><th class="p-2.5">Customer</th><th class="p-2.5">Status</th><th class="p-2.5">Total</th><th class="p-2.5 text-right">Print</th></tr>
          </thead>
          <tbody class="divide-y">
            ${sales.slice().reverse().map(s => `
              <tr>
                <td class="p-2.5 font-mono text-xs">${s.invoiceNo}</td>
                <td class="p-2.5 text-xs">${s.date}</td>
                <td class="p-2.5">${s.customerName}</td>
                <td class="p-2.5"><span class="badge ${s.dueAmount > 0 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}">${s.paymentStatus || 'Paid'} ${s.dueAmount > 0 ? `(Due: ${Utils.formatMoney(s.dueAmount)})` : ''}</span></td>
                <td class="p-2.5 font-bold">${Utils.formatMoney(s.grandTotal)}</td>
                <td class="p-2.5 text-right"><button data-print-sale="${s.id}" class="btn-secondary text-xs py-1 px-2"><i class="fa-solid fa-print"></i></button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const getTierPrice = (prod, tierId) => {
    const custom = Number(prod.tierPrices?.[tierId]);
    return custom > 0 ? { price: custom, isCustom: true } : { price: Number(prod.price), isCustom: false };
  };

  const renderGrid = () => {
    const tierId = document.getElementById('pos-cust').selectedOptions[0]?.dataset.tierid;
    const q = document.getElementById('pos-barcode-input').value.trim().toLowerCase();
    const grid = document.getElementById('pos-prod-grid');
    grid.innerHTML = products
      .filter(p => !q || (p.name + ' ' + p.sku + ' ' + (p.barcode||'')).toLowerCase().includes(q))
      .map(p => {
        const tp = getTierPrice(p, tierId);
        return `
          <button data-add-cart="${p.id}" class="text-left p-3 border rounded-xl hover:border-blue-500 hover:bg-blue-50/40 transition">
            <div class="flex justify-between text-[11px] text-slate-400 font-mono"><span>${p.sku}</span><span>${p.barcode || ''}</span></div>
            <div class="font-semibold text-sm line-clamp-2 my-0.5">${p.name}</div>
            <div class="flex items-center gap-1.5">
              <span class="text-blue-600 font-bold text-sm">${Utils.formatMoney(tp.price)}</span>
              ${tp.isCustom ? `<span class="badge bg-indigo-100 text-indigo-700 text-[10px]">Tier Price</span>` : ''}
            </div>
          </button>`;
      }).join('');

    grid.querySelectorAll('[data-add-cart]').forEach(btn => {
      btn.onclick = () => addProductToCart(products.find(p => p.id === btn.dataset.addCart));
    });
  };

  const addProductToCart = (prod) => {
    if (!prod) return;
    const existing = cart.find(c => c.productId === prod.id);
    if (existing) existing.qty++;
    else cart.push({ productId: prod.id, name: prod.name, cost: Number(prod.cost || 0), qty: 1 });
    recalc();
  };

  const recalc = () => {
    const custOpt = document.getElementById('pos-cust').selectedOptions[0];
    const tierId = custOpt?.dataset.tierid;
    const tierPct = Number(custOpt?.dataset.disc || 0);
    const promo = activePromos.find(p => p.id === document.getElementById('pos-promo').value);

    let subtotal = 0, tierDisc = 0;
    const pricedCart = cart.map(item => {
      const prod = products.find(p => p.id === item.productId);
      const tp = prod ? getTierPrice(prod, tierId) : { price: item.price || 0, isCustom: false };
      const lineTotal = tp.price * item.qty;
      subtotal += lineTotal;
      // Custom Tier Price မသတ်မှတ်ထားသော ပစ္စည်းများကိုသာ Tier % Discount ပေးမည် (Double Discount မဖြစ်စေရန်)
      if (!tp.isCustom) tierDisc += lineTotal * (tierPct / 100);
      return { ...item, price: tp.price, isCustomTierPrice: tp.isCustom };
    });

    let promoDisc = 0;
    if (promo && subtotal >= (promo.minSpend || 0)) {
      promoDisc = promo.type === 'percent' ? (subtotal - tierDisc) * (promo.value / 100) : promo.value;
    }
    const taxable = Math.max(0, subtotal - tierDisc - promoDisc);
    const tax = taxable * ((settings.taxRate || 0) / 100);
    const grandTotal = Math.round(taxable + tax);

    document.getElementById('pos-cart-list').innerHTML = pricedCart.length === 0
      ? `<p class="text-slate-400 text-center py-4">Cart is empty</p>`
      : pricedCart.map((c, idx) => `
          <div class="flex justify-between items-center gap-2">
            <div class="flex-1 truncate">
              <strong>${c.name}</strong>
              <div class="text-slate-500">${Utils.formatMoney(c.price)} ${c.isCustomTierPrice ? '<span class="text-indigo-600 font-semibold">(Tier Price)</span>' : ''}</div>
            </div>
            <input type="number" min="1" value="${c.qty}" data-cart-qty="${idx}" class="w-14 border rounded px-1 py-0.5 text-center">
            <button data-cart-rm="${idx}" class="text-rose-500"><i class="fa-solid fa-xmark"></i></button>
          </div>
        `).join('');

    document.getElementById('pos-sub').textContent = Utils.formatMoney(subtotal);
    document.getElementById('pos-tier-disc').textContent = `-${Utils.formatMoney(tierDisc)}`;
    document.getElementById('pos-promo-disc').textContent = `-${Utils.formatMoney(promoDisc)}`;
    document.getElementById('pos-tax').textContent = Utils.formatMoney(tax);
    document.getElementById('pos-total').textContent = Utils.formatMoney(grandTotal);
    document.getElementById('pos-paid-amt').value = document.getElementById('pos-pay').value === 'Credit' ? 0 : grandTotal;

    document.querySelectorAll('[data-cart-qty]').forEach(el => { el.onchange = () => { cart[el.dataset.cartQty].qty = Math.max(1, Number(el.value)); recalc(); }; });
    document.querySelectorAll('[data-cart-rm]').forEach(el => { el.onclick = () => { cart.splice(el.dataset.cartRm, 1); recalc(); }; });

    return { pricedCart, subtotal, tierDisc, promoDisc, tax, grandTotal };
  };

  const searchInput = document.getElementById('pos-barcode-input');
  searchInput.oninput = renderGrid;
  searchInput.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const code = searchInput.value.trim().toLowerCase();
      const exact = products.find(p => (p.barcode || '').toLowerCase() === code || p.sku.toLowerCase() === code);
      if (exact) { addProductToCart(exact); searchInput.value = ''; renderGrid(); Utils.toast(`Added: ${exact.name}`, 'info'); }
    }
  };

  document.getElementById('btn-pos-scan').onclick = () => {
    Scanner.open((code) => {
      const match = products.find(p => (p.barcode || '') === code || p.sku.toLowerCase() === code.toLowerCase());
      if (match) { addProductToCart(match); Utils.toast(`Scanned: ${match.name}`); }
      else Utils.toast(`Barcode "${code}" not found`, 'error');
    });
  };

  document.getElementById('pos-cust').onchange = () => { renderGrid(); recalc(); };
  document.getElementById('pos-promo').onchange = recalc;
  document.getElementById('pos-pay').onchange = recalc;
  renderGrid();
  recalc();

  document.getElementById('btn-checkout').onclick = async () => {
    if (cart.length === 0) return Utils.toast('Add items to cart first', 'error');
    const whId = document.getElementById('pos-wh').value;
    const cust = customers.find(c => c.id === document.getElementById('pos-cust').value);
    const method = document.getElementById('pos-pay').value;
    const { pricedCart, subtotal, tierDisc, promoDisc, tax, grandTotal } = recalc();

    const paidAmount = Math.min(grandTotal, Math.max(0, Number(document.getElementById('pos-paid-amt').value) || 0));
    const dueAmount = Math.max(0, grandTotal - paidAmount);
    const paymentStatus = dueAmount === 0 ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Unpaid');

    for (const item of pricedCart) {
      const p = products.find(x => x.id === item.productId);
      if (p) { p.stock = p.stock || {}; p.stock[whId] = Number(p.stock[whId] || 0) - item.qty; await DB.save('products', p); }
    }

    if (cust && cust.id !== 'c1') {
      cust.totalSpent = (Number(cust.totalSpent) || 0) + grandTotal;
      const eligible = tiers.filter(t => cust.totalSpent >= Number(t.minSpend || 0)).sort((a, b) => b.discountPct - a.discountPct);
      if (eligible[0] && eligible[0].id !== cust.tierId) {
        cust.tierId = eligible[0].id;
        Utils.toast(`${cust.name} upgraded to ${eligible[0].name} Tier!`, 'info');
      }
      await DB.save('customers', cust);
    }

    const emp = window.ERP?.currentEmployee;
    const invoiceNo = Utils.genDocNo('INV');
    const saleRecord = await DB.save('sales', {
      invoiceNo, date: Utils.today(), warehouseId: whId,
      customerId: cust?.id || '', customerName: cust?.name || 'Walk-in',
      employeeId: emp?.id || '', employeeName: emp?.name || 'Admin',
      commissionAmount: grandTotal * ((Number(emp?.commissionPct) || 0) / 100),
      paymentMethod: method, paidAmount, dueAmount, paymentStatus,
      items: pricedCart, subtotal, tierDisc, promoDisc, tax, grandTotal
    });

    if (paidAmount > 0) {
      await DB.save('payments', { date: Utils.today(), refNo: invoiceNo, partyName: saleRecord.customerName, direction: 'IN', method, amount: paidAmount });
    }
    await Audit.log('SALE_CREATED', 'sales', `${invoiceNo} (${paymentStatus}) Total: ${grandTotal}`);

    cart = [];
    Utils.toast(`Sale ${invoiceNo} completed!`);
    printInvoice(saleRecord, settings);
    renderSales(container);
  };

  document.getElementById('btn-export-sales').onclick = () => {
    ExcelTool.exportJSON(sales.map(s => ({
      Invoice: s.invoiceNo, Date: s.date, Customer: s.customerName, Staff: s.employeeName,
      Status: s.paymentStatus, Paid: s.paidAmount, Due: s.dueAmount, Total: s.grandTotal
    })), 'Sales_Report.xlsx', 'Sales');
  };

  container.querySelectorAll('[data-print-sale]').forEach(btn => {
    btn.onclick = () => { const s = sales.find(x => x.id === btn.dataset.printSale); if (s) printInvoice(s, settings); };
  });
}

export function printInvoice(sale, settings) {
  const isThermal = (settings.printLayout || 'thermal') === 'thermal';
  const area = document.getElementById('print-area');
  area.innerHTML = `
    <div class="${isThermal ? 'print-thermal' : 'print-a4'}">
      <div style="text-align:center; margin-bottom:10px;">
        ${settings.showLogoOnPrint && settings.logoUrl ? `<img src="${settings.logoUrl}" style="height:45px;margin:0 auto 5px;">` : ''}
        <h2 style="font-weight:bold; font-size:${isThermal?'15px':'20px'};">${settings.companyName || 'SmartBiz ERP'}</h2>
        <p>${settings.address || ''}</p><p>Tel: ${settings.phone || ''}</p>
        <p style="margin-top:4px; font-style:italic;">${settings.printHeader || ''}</p>
      </div>
      <div style="margin-bottom:8px; border-top:1px solid #000; padding-top:6px;">
        <div><strong>Invoice:</strong> ${sale.invoiceNo} | <strong>Date:</strong> ${sale.date}</div>
        <div><strong>Customer:</strong> ${sale.customerName} | <strong>Staff:</strong> ${sale.employeeName || '-'}</div>
      </div>
      <table>
        <thead><tr><th>Item</th><th>Qty</th><th style="text-align:right;">Amount</th></tr></thead>
        <tbody>${sale.items.map(i => `<tr><td>${i.name}</td><td>${i.qty}</td><td style="text-align:right;">${Utils.formatMoney(i.price * i.qty)}</td></tr>`).join('')}</tbody>
      </table>
      <div style="margin-top:8px; text-align:right;">
        <div>Subtotal: ${Utils.formatMoney(sale.subtotal)}</div>
        ${sale.tierDisc > 0 ? `<div>Tier Discount: -${Utils.formatMoney(sale.tierDisc)}</div>` : ''}
        ${sale.promoDisc > 0 ? `<div>Promo Discount: -${Utils.formatMoney(sale.promoDisc)}</div>` : ''}
        <div>Tax: ${Utils.formatMoney(sale.tax)}</div>
        <div style="font-size:15px; font-weight:bold; margin-top:4px;">TOTAL: ${Utils.formatMoney(sale.grandTotal)}</div>
        <div>Paid (${sale.paymentMethod}): ${Utils.formatMoney(sale.paidAmount || 0)}</div>
        ${sale.dueAmount > 0 ? `<div style="font-weight:bold;">BALANCE DUE: ${Utils.formatMoney(sale.dueAmount)}</div>` : ''}
      </div>
      <p style="text-align:center; margin-top:14px; font-size:11px;">${settings.printFooter || ''}</p>
    </div>
  `;
  window.print();
}