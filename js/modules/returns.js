import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';
import { ExcelTool } from '../core/excel.js';
import { Audit } from '../core/audit.js';

export async function renderReturns(container) {
  const [returns, sales, purchases, products, warehouses, settingsList] = await Promise.all([
    DB.getAll('returns'), DB.getAll('sales'), DB.getAll('purchases'),
    DB.getAll('products'), DB.getAll('warehouses'), DB.getAll('settings')
  ]);
  const settings = settingsList[0] || {};

  container.innerHTML = `
    <div class="flex flex-wrap gap-2 mb-4">
      <button id="btn-sale-ret" class="btn-primary"><i class="fa-solid fa-rotate-left"></i> New Sales Return (Credit Note)</button>
      <button id="btn-pur-ret" class="btn-secondary"><i class="fa-solid fa-truck-arrow-right text-amber-600"></i> New Purchase Return (Debit Note)</button>
      <button id="btn-exp-ret" class="btn-secondary"><i class="fa-solid fa-file-excel text-emerald-600"></i> ${i18n.t('export_excel')}</button>
    </div>

    <div class="card overflow-x-auto">
      <table class="w-full text-sm text-left">
        <thead class="bg-slate-50 border-b text-xs text-slate-600">
          <tr>
            <th class="p-3">Return No</th><th class="p-3">Date</th><th class="p-3">Type</th>
            <th class="p-3">Ref Doc</th><th class="p-3">Party</th><th class="p-3">Settlement</th>
            <th class="p-3">Amount</th><th class="p-3 text-right">Print</th>
          </tr>
        </thead>
        <tbody class="divide-y">
          ${returns.length === 0 ? `<tr><td colspan="8" class="p-6 text-center text-slate-400">No sales or purchase returns recorded yet.</td></tr>` :
            returns.slice().reverse().map(r => `
              <tr>
                <td class="p-3 font-mono text-xs font-bold">${r.returnNo}</td>
                <td class="p-3 text-xs">${r.date}</td>
                <td class="p-3"><span class="badge ${r.type === 'SALE_RETURN' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'}">${r.type === 'SALE_RETURN' ? 'Sales Return' : 'Purchase Return'}</span></td>
                <td class="p-3 font-mono text-xs">${r.refDocNo}</td>
                <td class="p-3">${r.partyName}</td>
                <td class="p-3 text-xs">${r.refundMethod}</td>
                <td class="p-3 font-bold text-rose-600">${Utils.formatMoney(r.totalAmount)}</td>
                <td class="p-3 text-right"><button data-print-ret="${r.id}" class="btn-secondary text-xs py-1 px-2"><i class="fa-solid fa-print"></i></button></td>
              </tr>
            `).join('')
          }
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('btn-exp-ret').onclick = () => ExcelTool.exportJSON(returns, 'Returns_Report.xlsx', 'Returns');
  document.getElementById('btn-sale-ret').onclick = () => openReturnModal('SALE_RETURN', sales, products, warehouses, container);
  document.getElementById('btn-pur-ret').onclick = () => openReturnModal('PURCHASE_RETURN', purchases, products, warehouses, container);

  container.querySelectorAll('[data-print-ret]').forEach(btn => {
    btn.onclick = () => {
      const ret = returns.find(x => x.id === btn.dataset.printRet);
      if (ret) printReturnNote(ret, settings);
    };
  });
}

function openReturnModal(type, docs, products, warehouses, container) {
  const isSale = type === 'SALE_RETURN';
  if (docs.length === 0) return Utils.toast(`No ${isSale ? 'Sales Invoices' : 'Purchase Orders'} available to return`, 'error');

  Utils.openModal(isSale ? 'Sales Return (Restock & Refund/Credit)' : 'Purchase Return to Supplier (Deduct Stock)', `
    <form id="ret-form" class="space-y-3">
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="text-xs font-semibold">Select Reference ${isSale ? 'Invoice' : 'PO'}</label>
          <select id="ret-doc" class="input-field text-xs">
            ${docs.slice().reverse().map(d => `<option value="${d.id}">${isSale ? d.invoiceNo : d.poNo} — ${isSale ? d.customerName : d.supplierName}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="text-xs font-semibold">Stock ${isSale ? 'Return Into' : 'Deduct From'} Warehouse</label>
          <select id="ret-wh" class="input-field text-xs">${warehouses.map(w => `<option value="${w.id}">${w.name}</option>`).join('')}</select>
        </div>
      </div>

      <div class="p-3 bg-slate-50 rounded-lg border space-y-2">
        <div class="text-xs font-bold">Select Return Quantities:</div>
        <div id="ret-items" class="space-y-2 text-xs"></div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="text-xs font-semibold">Settlement / Refund Method</label>
          <select id="ret-method" class="input-field text-xs">
            <option value="Cash Refund">${isSale ? 'Cash Refund to Customer' : 'Cash Refund from Supplier'}</option>
            <option value="Bank/Mobile Refund">Bank / KBZPay Refund</option>
            <option value="Credit Balance">Deduct from Credit Due / Store Credit</option>
          </select>
        </div>
        <div>
          <label class="text-xs font-semibold">Reason</label>
          <input id="ret-reason" class="input-field text-xs" placeholder="Damaged / Wrong item..." required />
        </div>
      </div>

      <div class="flex justify-between items-center pt-2 border-t">
        <div class="text-sm font-bold">Return Value: <span id="ret-total" class="text-rose-600">0</span></div>
        <div class="flex gap-2">
          <button type="button" onclick="window.ERP.closeModal()" class="btn-secondary">${i18n.t('cancel')}</button>
          <button type="submit" class="btn-primary">Process Return</button>
        </div>
      </div>
    </form>
  `);

  let selectedDoc = docs[docs.length - 1];
  const drawItems = () => {
    selectedDoc = docs.find(d => d.id === document.getElementById('ret-doc').value);
    if (selectedDoc.warehouseId) document.getElementById('ret-wh').value = selectedDoc.warehouseId;
    const box = document.getElementById('ret-items');
    box.innerHTML = (selectedDoc.items || []).map((item, idx) => {
      const prod = products.find(p => p.id === item.productId);
      const unitRate = isSale ? Number(item.price) : Number(item.cost);
      return `
        <div class="flex justify-between items-center gap-2 border-b pb-1.5 last:border-0">
          <div class="flex-1"><strong>${item.name || prod?.name || item.productId}</strong> <span class="text-slate-400">(Orig: ${item.qty} @ ${Utils.formatMoney(unitRate)})</span></div>
          <input type="number" min="0" max="${item.qty}" value="0" data-ridx="${idx}" data-rrate="${unitRate}" class="input-field w-20 text-xs py-1 text-center" />
        </div>`;
    }).join('');

    const calcTotal = () => {
      let sum = 0;
      box.querySelectorAll('[data-ridx]').forEach(el => sum += Number(el.value || 0) * Number(el.dataset.rrate));
      document.getElementById('ret-total').textContent = Utils.formatMoney(sum);
    };
    box.querySelectorAll('[data-ridx]').forEach(el => el.oninput = calcTotal);
    calcTotal();
  };

  document.getElementById('ret-doc').onchange = drawItems;
  drawItems();

  document.getElementById('ret-form').onsubmit = async (e) => {
    e.preventDefault();
    const whId = document.getElementById('ret-wh').value;
    const method = document.getElementById('ret-method').value;
    const reason = document.getElementById('ret-reason').value.trim();

    const retItems = [];
    let totalAmount = 0;
    document.querySelectorAll('[data-ridx]').forEach(el => {
      const qty = Number(el.value || 0);
      if (qty > 0) {
        const orig = selectedDoc.items[el.dataset.ridx];
        const unitRate = Number(el.dataset.rrate);
        const prod = products.find(p => p.id === orig.productId);
        retItems.push({ productId: orig.productId, name: orig.name || prod?.name, qty, unitRate, cost: Number(orig.cost || prod?.cost || 0) });
        totalAmount += qty * unitRate;
      }
    });
    if (retItems.length === 0) return Utils.toast('Enter return quantity for at least one item', 'error');

    // Adjust Stock automatically
    for (const ri of retItems) {
      const p = products.find(x => x.id === ri.productId);
      if (p) {
        p.stock = p.stock || {};
        p.stock[whId] = Number(p.stock[whId] || 0) + (isSale ? ri.qty : -ri.qty);
        await DB.save('products', p);
      }
    }

    // Adjust Due Amount or Cashbook Payment
    const refDocNo = isSale ? selectedDoc.invoiceNo : selectedDoc.poNo;
    const partyName = isSale ? selectedDoc.customerName : selectedDoc.supplierName;
    const returnNo = Utils.genDocNo(isSale ? 'CN' : 'DN');

    if (method === 'Credit Balance' && Number(selectedDoc.dueAmount || 0) > 0) {
      selectedDoc.dueAmount = Math.max(0, Number(selectedDoc.dueAmount) - totalAmount);
      selectedDoc.paymentStatus = selectedDoc.dueAmount === 0 ? 'Paid' : 'Partial';
      await DB.save(isSale ? 'sales' : 'purchases', selectedDoc);
    } else if (method !== 'Credit Balance') {
      await DB.save('payments', {
        date: Utils.today(), refNo: returnNo, partyName: `${partyName} (Return)`,
        direction: isSale ? 'OUT' : 'IN', method, amount: totalAmount
      });
    }

    await DB.save('returns', {
      returnNo, date: Utils.today(), type, refDocId: selectedDoc.id, refDocNo,
      partyName, warehouseId: whId, refundMethod: method, reason, items: retItems, totalAmount
    });
    await Audit.log(type, 'returns', `${returnNo} for ${refDocNo}: ${totalAmount}`);
    Utils.closeModal();
    Utils.toast(`${returnNo} processed & stock updated!`);
    renderReturns(container);
  };
}

function printReturnNote(ret, settings) {
  const title = ret.type === 'SALE_RETURN' ? 'CREDIT NOTE (SALES RETURN)' : 'DEBIT NOTE (PURCHASE RETURN)';
  const area = document.getElementById('print-area');
  area.innerHTML = `
    <div class="print-a4">
      <div style="display:flex; justify-content:space-between; border-bottom:2px solid #000; padding-bottom:10px;">
        <div><h2 style="font-size:18px; font-weight:bold;">${settings.companyName || 'SmartBiz ERP'}</h2><p>${settings.address || ''}</p></div>
        <div style="text-align:right;"><h3 style="font-size:16px; font-weight:bold;">${title}</h3><p>No: ${ret.returnNo}</p><p>Date: ${ret.date}</p></div>
      </div>
      <div style="margin-top:10px;"><strong>Party:</strong> ${ret.partyName} | <strong>Ref Doc:</strong> ${ret.refDocNo} | <strong>Reason:</strong> ${ret.reason}</div>
      <table>
        <thead><tr><th>Item</th><th>Return Qty</th><th>Unit Rate</th><th style="text-align:right;">Total</th></tr></thead>
        <tbody>${ret.items.map(i => `<tr><td>${i.name}</td><td>${i.qty}</td><td>${Utils.formatMoney(i.unitRate)}</td><td style="text-align:right;">${Utils.formatMoney(i.qty * i.unitRate)}</td></tr>`).join('')}</tbody>
      </table>
      <div style="text-align:right; margin-top:12px; font-size:16px; font-weight:bold;">TOTAL RETURN AMOUNT: ${Utils.formatMoney(ret.totalAmount)}</div>
      <p style="margin-top:6px; font-size:12px;">Settlement Method: ${ret.refundMethod}</p>
    </div>
  `;
  window.print();
}