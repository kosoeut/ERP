import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';
import { ExcelTool } from '../core/excel.js';
import { Audit } from '../core/audit.js';

export async function renderPayments(container) {
  const [sales, purchases, payments] = await Promise.all([
    DB.getAll('sales'), DB.getAll('purchases'), DB.getAll('payments')
  ]);

  const receivables = sales.filter(s => Number(s.dueAmount || 0) > 0);
  const payables = purchases.filter(p => Number(p.dueAmount || 0) > 0);

  const totalAR = receivables.reduce((sum, s) => sum + Number(s.dueAmount || 0), 0);
  const totalAP = payables.reduce((sum, p) => sum + Number(p.dueAmount || 0), 0);
  const totalIn = payments.filter(p => p.direction === 'IN').reduce((s, p) => s + Number(p.amount || 0), 0);
  const totalOut = payments.filter(p => p.direction === 'OUT').reduce((s, p) => s + Number(p.amount || 0), 0);

  container.innerHTML = `
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
      <div class="card p-4">
        <p class="text-xs text-slate-500">${i18n.t('receivable')} (A/R)</p>
        <p class="text-lg md:text-xl font-bold text-amber-600 mt-1">${Utils.formatMoney(totalAR)}</p>
        <p class="text-xs text-slate-400">${receivables.length} unpaid invoices</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500">${i18n.t('payable')} (A/P)</p>
        <p class="text-lg md:text-xl font-bold text-rose-600 mt-1">${Utils.formatMoney(totalAP)}</p>
        <p class="text-xs text-slate-400">${payables.length} unpaid POs</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500">Total Cash In</p>
        <p class="text-lg md:text-xl font-bold text-emerald-600 mt-1">${Utils.formatMoney(totalIn)}</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500">Total Cash Out</p>
        <p class="text-lg md:text-xl font-bold text-slate-700 mt-1">${Utils.formatMoney(totalOut)}</p>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5">
      <!-- Customer Credit / Receivables -->
      <div class="card p-4">
        <h3 class="font-bold text-slate-800 mb-3">Customer Credit Due (A/R)</h3>
        ${receivables.length === 0 ? `<p class="text-sm text-slate-400">No pending customer receivables.</p>` : `
          <div class="divide-y text-sm">
            ${receivables.map(s => `
              <div class="py-2.5 flex justify-between items-center gap-2">
                <div>
                  <strong>${s.invoiceNo}</strong> • ${s.customerName}
                  <div class="text-xs text-slate-500">Total: ${Utils.formatMoney(s.grandTotal)} | Paid: ${Utils.formatMoney(s.paidAmount || 0)}</div>
                </div>
                <div class="text-right">
                  <div class="font-bold text-amber-600">${Utils.formatMoney(s.dueAmount)}</div>
                  <button data-collect="${s.id}" class="text-xs bg-emerald-600 text-white px-2.5 py-1 rounded mt-1">Receive</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>

      <!-- Supplier Payables -->
      <div class="card p-4">
        <h3 class="font-bold text-slate-800 mb-3">Supplier Payables (A/P)</h3>
        ${payables.length === 0 ? `<p class="text-sm text-slate-400">No pending supplier payables.</p>` : `
          <div class="divide-y text-sm">
            ${payables.map(p => `
              <div class="py-2.5 flex justify-between items-center gap-2">
                <div>
                  <strong>${p.poNo}</strong> • ${p.supplierName}
                  <div class="text-xs text-slate-500">Total: ${Utils.formatMoney(p.total)} | Paid: ${Utils.formatMoney(p.paidAmount || 0)}</div>
                </div>
                <div class="text-right">
                  <div class="font-bold text-rose-600">${Utils.formatMoney(p.dueAmount)}</div>
                  <button data-pay-po="${p.id}" class="text-xs bg-blue-600 text-white px-2.5 py-1 rounded mt-1">Pay</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    </div>

    <!-- Cashbook / Payment Ledger -->
    <div class="card p-4">
      <div class="flex justify-between items-center mb-3">
        <h3 class="font-bold">Payment Ledger / Cashbook</h3>
        <button id="btn-exp-pay" class="btn-secondary text-xs"><i class="fa-solid fa-file-excel text-emerald-600"></i> ${i18n.t('export_excel')}</button>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead class="bg-slate-50 border-b text-xs text-slate-600">
            <tr>
              <th class="p-2.5">Date</th><th class="p-2.5">Ref No</th><th class="p-2.5">Party</th>
              <th class="p-2.5">Type</th><th class="p-2.5">Method</th><th class="p-2.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            ${payments.slice().reverse().map(p => `
              <tr>
                <td class="p-2.5 text-xs">${p.date}</td>
                <td class="p-2.5 font-mono text-xs">${p.refNo}</td>
                <td class="p-2.5">${p.partyName}</td>
                <td class="p-2.5">
                  <span class="badge ${p.direction === 'IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">
                    ${p.direction === 'IN' ? 'IN (Receipt)' : 'OUT (Payment)'}
                  </span>
                </td>
                <td class="p-2.5 text-xs">${p.method}</td>
                <td class="p-2.5 text-right font-bold ${p.direction === 'IN' ? 'text-emerald-600' : 'text-rose-600'}">
                  ${p.direction === 'IN' ? '+' : '-'}${Utils.formatMoney(p.amount)}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('btn-exp-pay').onclick = () => {
    ExcelTool.exportJSON(payments.map(p => ({
      Date: p.date, RefNo: p.refNo, Party: p.partyName, Direction: p.direction, Method: p.method, Amount: p.amount
    })), 'Payment_Ledger.xlsx', 'Payments');
  };

  container.querySelectorAll('[data-collect]').forEach(btn => {
    btn.onclick = () => openSettleModal('IN', sales.find(x => x.id === btn.dataset.collect), container);
  });

  container.querySelectorAll('[data-pay-po]').forEach(btn => {
    btn.onclick = () => openSettleModal('OUT', purchases.find(x => x.id === btn.dataset.payPo), container);
  });
}

function openSettleModal(direction, docItem, container) {
  const isSale = direction === 'IN';
  const refNo = isSale ? docItem.invoiceNo : docItem.poNo;
  const partyName = isSale ? docItem.customerName : docItem.supplierName;

  Utils.openModal(`${isSale ? 'Receive Customer Payment' : 'Pay Supplier'}: ${refNo}`, `
    <form id="settle-form" class="space-y-3">
      <div class="p-3 bg-slate-50 rounded text-sm">
        <p><strong>Party:</strong> ${partyName}</p>
        <p><strong>Remaining Due:</strong> <span class="text-rose-600 font-bold">${Utils.formatMoney(docItem.dueAmount)}</span></p>
      </div>
      <div>
        <label class="text-xs font-semibold">Amount (Base Currency)</label>
        <input id="settle-amt" type="number" max="${docItem.dueAmount}" min="1" value="${docItem.dueAmount}" class="input-field" required>
      </div>
      <div>
        <label class="text-xs font-semibold">Payment Method</label>
        <select id="settle-method" class="input-field">
          <option>Cash</option><option>KBZPay</option><option>WavePay</option><option>Bank Transfer</option>
        </select>
      </div>
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="window.ERP.closeModal()" class="btn-secondary">${i18n.t('cancel')}</button>
        <button type="submit" class="btn-primary">Confirm Payment</button>
      </div>
    </form>
  `);

  document.getElementById('settle-form').onsubmit = async (e) => {
    e.preventDefault();
    const amt = Number(document.getElementById('settle-amt').value);
    const method = document.getElementById('settle-method').value;
    docItem.paidAmount = (Number(docItem.paidAmount) || 0) + amt;
    docItem.dueAmount = Math.max(0, (Number(docItem.dueAmount) || 0) - amt);
    docItem.paymentStatus = docItem.dueAmount === 0 ? 'Paid' : 'Partial';

    await DB.save(isSale ? 'sales' : 'purchases', docItem);
    await DB.save('payments', {
      date: Utils.today(), refNo, partyName, direction, method, amount: amt
    });
    await Audit.log(isSale ? 'PAYMENT_IN' : 'PAYMENT_OUT', 'payments', `${refNo}: ${amt} via ${method}`);
    Utils.closeModal();
    Utils.toast('Payment recorded!');
    renderPayments(container);
  };
}