import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';
import { Audit } from '../core/audit.js';
import { printInvoice } from './sales.js';

export async function renderQuotations(container) {
  const [quotations, products, customers, tiers, warehouses, settingsList] = await Promise.all([
    DB.getAll('quotations'), DB.getAll('products'), DB.getAll('customers'),
    DB.getAll('customerTiers'), DB.getAll('warehouses'), DB.getAll('settings')
  ]);
  const settings = settingsList[0] || {};

  container.innerHTML = `
    <div class="mb-4">
      <button id="btn-new-qt" class="btn-primary"><i class="fa-solid fa-file-invoice"></i> Create Quotation</button>
    </div>

    <div class="card overflow-x-auto">
      <table class="w-full text-sm text-left">
        <thead class="bg-slate-50 border-b text-xs text-slate-600">
          <tr>
            <th class="p-3">Quote No</th><th class="p-3">Date / Valid Until</th><th class="p-3">Customer</th>
            <th class="p-3">Est. Margin</th><th class="p-3">Total</th><th class="p-3">Status</th><th class="p-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y">
          ${quotations.length === 0 ? `<tr><td colspan="7" class="p-6 text-center text-slate-400">No quotations created yet.</td></tr>` :
            quotations.slice().reverse().map(q => `
              <tr>
                <td class="p-3 font-mono text-xs font-bold">${q.quoteNo}</td>
                <td class="p-3 text-xs">${q.date} → ${q.validUntil}</td>
                <td class="p-3">${q.customerName}</td>
                <td class="p-3 text-xs text-emerald-700 font-semibold">${q.marginPct || 0}%</td>
                <td class="p-3 font-bold">${Utils.formatMoney(q.grandTotal)}</td>
                <td class="p-3"><span class="badge ${q.status === 'Converted' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}">${q.status}</span></td>
                <td class="p-3 text-right space-x-1 whitespace-nowrap">
                  ${q.status !== 'Converted' ? `<button data-conv-qt="${q.id}" class="text-xs px-2 py-1 bg-emerald-600 text-white rounded">Convert to Sale</button>` : ''}
                  <button data-print-qt="${q.id}" class="btn-secondary text-xs py-1 px-2"><i class="fa-solid fa-print"></i></button>
                </td>
              </tr>
            `).join('')
          }
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('btn-new-qt').onclick = () => openQuoteModal(products, customers, tiers, settings, container);

  container.querySelectorAll('[data-print-qt]').forEach(btn => {
    btn.onclick = () => printQuotation(quotations.find(x => x.id === btn.dataset.printQt), settings);
  });

  container.querySelectorAll('[data-conv-qt]').forEach(btn => {
    btn.onclick = () => openConvertModal(quotations.find(x => x.id === btn.dataset.convQt), products, warehouses, settings, container);
  });
}

function openQuoteModal(products, customers, tiers, settings, container) {
  const lines = [{ productId: products[0]?.id, qty: 1, price: products[0]?.price || 0, cost: products[0]?.cost || 0 }];
  Utils.openModal('New Multi-Item Quotation (With Gross Margin Preview)', `
    <form id="qt-form" class="space-y-3">
      <div class="grid grid-cols-2 gap-3">
        <div><label class="text-xs font-semibold">Customer</label>
          <select id="qt-cust" class="input-field text-xs">${customers.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
        </div>
        <div><label class="text-xs font-semibold">Valid Until</label>
          <input id="qt-valid" type="date" class="input-field text-xs" value="${Utils.today()}" required>
        </div>
      </div>
      <div class="flex justify-between items-center pt-1">
        <span class="text-xs font-bold">Quoted Items</span>
        <button type="button" id="qt-add-line" class="btn-secondary text-xs py-1">+ Add Item</button>
      </div>
      <div id="qt-lines" class="space-y-2"></div>
      <div class="grid grid-cols-2 gap-3 pt-2 border-t items-center">
        <div><label class="text-xs font-semibold">Extra Discount (Base)</label><input id="qt-disc" type="number" min="0" value="0" class="input-field text-xs"></div>
        <div id="qt-summary" class="text-right text-xs"></div>
      </div>
      <div class="flex justify-end gap-2 pt-2 border-t">
        <button type="button" onclick="window.ERP.closeModal()" class="btn-secondary">${i18n.t('cancel')}</button>
        <button type="submit" class="btn-primary">Save Quotation</button>
      </div>
    </form>
  `);

  const calcAndDraw = () => {
    const box = document.getElementById('qt-lines');
    box.innerHTML = lines.map((l, idx) => `
      <div class="flex gap-2 items-center">
        <select data-qp="${idx}" class="input-field flex-1 text-xs">
          ${products.map(p => `<option value="${p.id}" ${p.id===l.productId?'selected':''}>${p.name}</option>`).join('')}
        </select>
        <input type="number" min="1" data-qq="${idx}" class="input-field w-16 text-xs" value="${l.qty}">
        <input type="number" min="0" data-qpr="${idx}" class="input-field w-28 text-xs" value="${l.price}">
        <button type="button" data-qrm="${idx}" class="text-rose-600"><i class="fa-solid fa-trash"></i></button>
      </div>
    `).join('');

    const subtotal = lines.reduce((s, l) => s + (l.qty * l.price), 0);
    const totalCost = lines.reduce((s, l) => s + (l.qty * l.cost), 0);
    const disc = Number(document.getElementById('qt-disc').value || 0);
    const net = Math.max(0, subtotal - disc);
    const tax = net * ((settings.taxRate || 0) / 100);
    const grandTotal = Math.round(net + tax);
    const gp = net - totalCost;
    const marginPct = net > 0 ? ((gp / net) * 100).toFixed(1) : '0.0';

    document.getElementById('qt-summary').innerHTML = `
      <div>Est. Gross Profit: <strong class="text-emerald-600">${Utils.formatMoney(gp)} (${marginPct}%)</strong></div>
      <div class="text-sm font-bold text-blue-600">Grand Total: ${Utils.formatMoney(grandTotal)}</div>
    `;

    box.querySelectorAll('[data-qp]').forEach(el => el.onchange = () => {
      const p = products.find(x => x.id === el.value);
      const cust = customers.find(c => c.id === document.getElementById('qt-cust').value);
      lines[el.dataset.qp].productId = p.id;
      lines[el.dataset.qp].cost = Number(p.cost || 0);
      lines[el.dataset.qp].price = Number(p.tierPrices?.[cust?.tierId] || p.price || 0);
      calcAndDraw();
    });
    box.querySelectorAll('[data-qq]').forEach(el => el.oninput = () => { lines[el.dataset.qq].qty = Number(el.value); calcAndDraw(); });
    box.querySelectorAll('[data-qpr]').forEach(el => el.oninput = () => { lines[el.dataset.qpr].price = Number(el.value); calcAndDraw(); });
    box.querySelectorAll('[data-qrm]').forEach(el => el.onclick = () => { lines.splice(el.dataset.qrm, 1); calcAndDraw(); });
    return { subtotal, disc, tax, grandTotal, marginPct };
  };

  calcAndDraw();
  document.getElementById('qt-disc').oninput = calcAndDraw;
  document.getElementById('qt-add-line').onclick = () => {
    lines.push({ productId: products[0]?.id, qty: 1, price: products[0]?.price || 0, cost: products[0]?.cost || 0 });
    calcAndDraw();
  };

  document.getElementById('qt-form').onsubmit = async (e) => {
    e.preventDefault();
    const cust = customers.find(c => c.id === document.getElementById('qt-cust').value);
    const { subtotal, disc, tax, grandTotal, marginPct } = calcAndDraw();
    const items = lines.map(l => ({ ...l, name: products.find(p => p.id === l.productId)?.name || '' }));
    const quoteNo = Utils.genDocNo('QT');
    await DB.save('quotations', {
      quoteNo, date: Utils.today(), validUntil: document.getElementById('qt-valid').value,
      customerId: cust?.id || '', customerName: cust?.name || 'Walk-in',
      items, subtotal, promoDisc: disc, tierDisc: 0, tax, grandTotal, marginPct, status: 'Open'
    });
    await Audit.log('QUOTATION_CREATED', 'quotations', `${quoteNo} Total: ${grandTotal}`);
    Utils.closeModal();
    Utils.toast(`Quotation ${quoteNo} saved!`);
    renderQuotations(container);
  };
}

function openConvertModal(quote, products, warehouses, settings, container) {
  Utils.openModal(`Convert ${quote.quoteNo} to Sale Invoice`, `
    <form id="conv-form" class="space-y-3">
      <div><label class="text-xs font-semibold">Fulfill From Warehouse</label>
        <select id="cv-wh" class="input-field">${warehouses.map(w => `<option value="${w.id}">${w.name}</option>`).join('')}</select>
      </div>
      <div><label class="text-xs font-semibold">Payment Method</label>
        <select id="cv-pay" class="input-field"><option>Cash</option><option>Bank Transfer</option><option>KBZPay</option><option>Credit</option></select>
      </div>
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="window.ERP.closeModal()" class="btn-secondary">${i18n.t('cancel')}</button>
        <button type="submit" class="btn-primary">Confirm & Generate Invoice</button>
      </div>
    </form>
  `);

  document.getElementById('conv-form').onsubmit = async (e) => {
    e.preventDefault();
    const whId = document.getElementById('cv-wh').value;
    const method = document.getElementById('cv-pay').value;
    const isCredit = method === 'Credit';
    const paidAmount = isCredit ? 0 : quote.grandTotal;
    const dueAmount = isCredit ? quote.grandTotal : 0;

    for (const item of quote.items) {
      const p = products.find(x => x.id === item.productId);
      if (p) { p.stock[whId] = Number(p.stock?.[whId] || 0) - item.qty; await DB.save('products', p); }
    }
    const invoiceNo = Utils.genDocNo('INV');
    const emp = window.ERP?.currentEmployee;
    const sale = await DB.save('sales', {
      invoiceNo, date: Utils.today(), warehouseId: whId,
      customerId: quote.customerId, customerName: quote.customerName,
      employeeId: emp?.id || '', employeeName: emp?.name || 'Admin',
      commissionAmount: quote.grandTotal * ((Number(emp?.commissionPct) || 0) / 100),
      paymentMethod: method, paidAmount, dueAmount, paymentStatus: isCredit ? 'Unpaid' : 'Paid',
      items: quote.items, subtotal: quote.subtotal, tierDisc: 0, promoDisc: quote.promoDisc, tax: quote.tax, grandTotal: quote.grandTotal
    });
    if (paidAmount > 0) {
      await DB.save('payments', { date: Utils.today(), refNo: invoiceNo, partyName: quote.customerName, direction: 'IN', method, amount: paidAmount });
    }
    quote.status = 'Converted';
    await DB.save('quotations', quote);
    await Audit.log('QUOTATION_CONVERTED', 'quotations', `${quote.quoteNo} -> ${invoiceNo}`);
    Utils.closeModal();
    Utils.toast(`Converted to Invoice ${invoiceNo}!`);
    printInvoice(sale, settings);
    renderQuotations(container);
  };
}

function printQuotation(q, settings) {
  const area = document.getElementById('print-area');
  area.innerHTML = `
    <div class="print-a4">
      <div style="display:flex; justify-content:space-between; border-bottom:2px solid #000; padding-bottom:10px;">
        <div><h2 style="font-size:20px; font-weight:bold;">${settings.companyName || 'SmartBiz ERP'}</h2><p>${settings.address || ''}</p><p>Tel: ${settings.phone || ''}</p></div>
        <div style="text-align:right;"><h3 style="font-size:18px; font-weight:bold;">QUOTATION</h3><p>No: ${q.quoteNo}</p><p>Date: ${q.date} | Valid: ${q.validUntil}</p></div>
      </div>
      <div style="margin-top:12px;"><strong>Prepared For:</strong> ${q.customerName}</div>
      <table>
        <thead><tr><th>Description</th><th>Qty</th><th>Unit Price</th><th style="text-align:right;">Total</th></tr></thead>
        <tbody>${q.items.map(i => `<tr><td>${i.name}</td><td>${i.qty}</td><td>${Utils.formatMoney(i.price)}</td><td style="text-align:right;">${Utils.formatMoney(i.price * i.qty)}</td></tr>`).join('')}</tbody>
      </table>
      <div style="text-align:right; margin-top:12px;">
        <div>Subtotal: ${Utils.formatMoney(q.subtotal)}</div>
        ${q.promoDisc > 0 ? `<div>Discount: -${Utils.formatMoney(q.promoDisc)}</div>` : ''}
        <div>Tax: ${Utils.formatMoney(q.tax)}</div>
        <div style="font-size:16px; font-weight:bold; margin-top:4px;">QUOTED TOTAL: ${Utils.formatMoney(q.grandTotal)}</div>
      </div>
    </div>
  `;
  window.print();
}