import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';
import { ExcelTool } from '../core/excel.js';
import { Audit } from '../core/audit.js';

export async function renderPurchases(container) {
  const [purchases, suppliers, products, warehouses] = await Promise.all([
    DB.getAll('purchases'), DB.getAll('suppliers'), DB.getAll('products'), DB.getAll('warehouses')
  ]);

  container.innerHTML = `
    <div class="flex gap-2 mb-4">
      <button id="btn-new-po" class="btn-primary"><i class="fa-solid fa-cart-plus"></i> New Purchase Order</button>
      <button id="btn-exp-po" class="btn-secondary"><i class="fa-solid fa-file-excel text-emerald-600"></i> ${i18n.t('export_excel')}</button>
    </div>

    <div class="card overflow-x-auto">
      <table class="w-full text-sm text-left">
        <thead class="bg-slate-50 border-b text-slate-600">
          <tr>
            <th class="p-3">PO No</th><th class="p-3">Date</th><th class="p-3">Supplier</th>
            <th class="p-3">Warehouse</th><th class="p-3">Status</th><th class="p-3">Total</th>
          </tr>
        </thead>
        <tbody class="divide-y">
          ${purchases.slice().reverse().map(po => `
            <tr>
              <td class="p-3 font-mono text-xs">${po.poNo}</td>
              <td class="p-3">${po.date}</td>
              <td class="p-3 font-medium">${po.supplierName}</td>
              <td class="p-3">${po.warehouseName}</td>
              <td class="p-3">
                <span class="badge ${po.dueAmount > 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-700'}">
                  ${po.paymentStatus || 'Paid'} ${po.dueAmount > 0 ? `(Due: ${Utils.formatMoney(po.dueAmount)})` : ''}
                </span>
              </td>
              <td class="p-3 font-bold">${Utils.formatMoney(po.total)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('btn-exp-po').onclick = () => {
    ExcelTool.exportJSON(purchases.map(p => ({
      PO: p.poNo, Date: p.date, Supplier: p.supplierName, Warehouse: p.warehouseName,
      Paid: p.paidAmount, Due: p.dueAmount, Total: p.total
    })), 'Purchases.xlsx', 'Purchases');
  };

  document.getElementById('btn-new-po').onclick = () => {
    const lines = [{ productId: products[0]?.id, qty: 10, cost: products[0]?.cost || 0 }];
    Utils.openModal('Create Purchase Order (Stock-In & A/P)', `
      <form id="po-form" class="space-y-3">
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-xs font-semibold">Supplier</label>
            <select id="po-sup" class="input-field">${suppliers.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</select>
          </div>
          <div><label class="text-xs font-semibold">Receive Into Warehouse</label>
            <select id="po-wh" class="input-field">${warehouses.map(w => `<option value="${w.id}">${w.name}</option>`).join('')}</select>
          </div>
        </div>
        <div class="flex justify-between items-center pt-2">
          <span class="text-xs font-bold">Multi-Item Purchase Lines</span>
          <button type="button" id="po-add-line" class="text-xs btn-secondary py-1">+ Add Item</button>
        </div>
        <div id="po-lines" class="space-y-2"></div>
        <div class="grid grid-cols-2 gap-3 pt-2 border-t">
          <div><label class="text-xs font-semibold">Payment Method</label>
            <select id="po-pay" class="input-field"><option>Cash</option><option>Bank Transfer</option><option>Credit (Payable)</option></select>
          </div>
          <div><label class="text-xs font-semibold">Paid Now (0 = Full Credit)</label>
            <input id="po-paid" type="number" min="0" value="0" class="input-field" />
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-3 border-t">
          <button type="button" onclick="window.ERP.closeModal()" class="btn-secondary">${i18n.t('cancel')}</button>
          <button type="submit" class="btn-primary">Receive Stock & Save PO</button>
        </div>
      </form>
    `);

    const drawLines = () => {
      const box = document.getElementById('po-lines');
      box.innerHTML = lines.map((l, idx) => `
        <div class="flex gap-2 items-center">
          <select data-lp="${idx}" class="input-field flex-1 text-xs">
            ${products.map(p => `<option value="${p.id}" ${p.id===l.productId?'selected':''}>${p.name}</option>`).join('')}
          </select>
          <input type="number" data-lq="${idx}" class="input-field w-20 text-xs" value="${l.qty}">
          <input type="number" data-lc="${idx}" class="input-field w-28 text-xs" value="${l.cost}">
          <button type="button" data-lr="${idx}" class="text-rose-600"><i class="fa-solid fa-trash"></i></button>
        </div>
      `).join('');
      const total = lines.reduce((s, l) => s + (l.qty * l.cost), 0);
      document.getElementById('po-paid').value = document.getElementById('po-pay').value.includes('Credit') ? 0 : total;

      box.querySelectorAll('[data-lp]').forEach(el => el.onchange = () => {
        lines[el.dataset.lp].productId = el.value;
        lines[el.dataset.lp].cost = products.find(x => x.id === el.value)?.cost || 0;
        drawLines();
      });
      box.querySelectorAll('[data-lq]').forEach(el => el.oninput = () => { lines[el.dataset.lq].qty = Number(el.value); });
      box.querySelectorAll('[data-lc]').forEach(el => el.oninput = () => { lines[el.dataset.lc].cost = Number(el.value); });
      box.querySelectorAll('[data-lr]').forEach(el => el.onclick = () => { lines.splice(el.dataset.lr, 1); drawLines(); });
    };
    drawLines();
    document.getElementById('po-pay').onchange = drawLines;
    document.getElementById('po-add-line').onclick = () => {
      lines.push({ productId: products[0]?.id, qty: 1, cost: products[0]?.cost || 0 });
      drawLines();
    };

    document.getElementById('po-form').onsubmit = async (e) => {
      e.preventDefault();
      const wh = warehouses.find(w => w.id === document.getElementById('po-wh').value);
      const sup = suppliers.find(s => s.id === document.getElementById('po-sup').value);
      const method = document.getElementById('po-pay').value;
      const total = lines.reduce((s, l) => s + (l.qty * l.cost), 0);
      const paidAmount = Math.min(total, Math.max(0, Number(document.getElementById('po-paid').value) || 0));
      const dueAmount = Math.max(0, total - paidAmount);
      const paymentStatus = dueAmount === 0 ? 'Paid' : (paidAmount > 0 ? 'Partial' : 'Unpaid');
      const poNo = Utils.genDocNo('PO');

      for (const l of lines) {
        const p = products.find(x => x.id === l.productId);
        if (p) {
          p.stock = p.stock || {};
          p.stock[wh.id] = Number(p.stock[wh.id] || 0) + l.qty;
          p.cost = l.cost;
          await DB.save('products', p);
        }
      }
      await DB.save('purchases', {
        poNo, date: Utils.today(), supplierName: sup?.name || '-', warehouseName: wh?.name || '-',
        paymentMethod: method, paidAmount, dueAmount, paymentStatus, items: lines, total
      });
      if (paidAmount > 0) {
        await DB.save('payments', {
          date: Utils.today(), refNo: poNo, partyName: sup?.name || '-', direction: 'OUT', method, amount: paidAmount
        });
      }
      await Audit.log('PO_RECEIVED', 'purchases', `${poNo} (${paymentStatus}) Total: ${total}`);
      Utils.closeModal();
      Utils.toast('Purchase Order received!');
      renderPurchases(container);
    };
  };
}