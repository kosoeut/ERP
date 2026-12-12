import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';
import { ExcelTool } from '../core/excel.js';

export async function renderInventory(container) {
  const [products, warehouses, transfers] = await Promise.all([
    DB.getAll('products'), DB.getAll('warehouses'), DB.getAll('transfers')
  ]);

  container.innerHTML = `
    <div class="flex flex-wrap gap-2 justify-between items-center mb-4">
      <div class="flex gap-2">
        <button id="btn-transfer" class="btn-primary"><i class="fa-solid fa-right-left"></i> ${i18n.t('transfer')}</button>
        <button id="btn-adjust" class="btn-secondary"><i class="fa-solid fa-sliders"></i> Stock Adjust</button>
        <button id="btn-export-inv" class="btn-secondary"><i class="fa-solid fa-file-excel text-emerald-600"></i> ${i18n.t('export_excel')}</button>
      </div>
    </div>

    <div class="card overflow-x-auto mb-6">
      <table class="w-full text-sm text-left">
        <thead class="bg-slate-50 border-b text-slate-600">
          <tr>
            <th class="p-3">Product</th>
            ${warehouses.map(w => `<th class="p-3">${w.name}</th>`).join('')}
            <th class="p-3 font-bold">Total</th>
          </tr>
        </thead>
        <tbody class="divide-y">
          ${products.map(p => {
            const total = warehouses.reduce((s, w) => s + Number(p.stock?.[w.id] || 0), 0);
            return `
              <tr class="hover:bg-slate-50">
                <td class="p-3"><strong>${p.name}</strong><div class="text-xs text-slate-400">${p.sku}</div></td>
                ${warehouses.map(w => `<td class="p-3">${Number(p.stock?.[w.id] || 0)} ${p.unit}</td>`).join('')}
                <td class="p-3 font-bold text-blue-600">${total} ${p.unit}</td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>

    <div class="card p-4">
      <h3 class="font-bold mb-3">Recent Stock Transfers</h3>
      ${transfers.length === 0 ? `<p class="text-sm text-slate-400">No transfers recorded yet.</p>` : `
        <div class="space-y-2 text-sm">
          ${transfers.slice(-8).reverse().map(t => `
            <div class="flex justify-between p-2 bg-slate-50 rounded">
              <span><strong>${t.productName}</strong> (${t.qty}) : ${t.fromName} → ${t.toName}</span>
              <span class="text-xs text-slate-500">${t.date}</span>
            </div>
          `).join('')}
        </div>
      `}
    </div>
  `;

  document.getElementById('btn-export-inv').onclick = () => {
    const rows = products.map(p => {
      const row = { SKU: p.sku, Product: p.name };
      warehouses.forEach(w => row[w.name] = Number(p.stock?.[w.id] || 0));
      return row;
    });
    ExcelTool.exportJSON(rows, 'MultiWarehouse_Inventory.xlsx', 'Inventory');
  };

  document.getElementById('btn-transfer').onclick = () => {
    Utils.openModal('Warehouse Stock Transfer', `
      <form id="transfer-form" class="space-y-3">
        <div><label class="text-xs font-semibold">Product</label>
          <select id="tr-prod" class="input-field">${products.map(p => `<option value="${p.id}">${p.name}</option>`).join('')}</select>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-xs font-semibold">From Warehouse</label>
            <select id="tr-from" class="input-field">${warehouses.map(w => `<option value="${w.id}">${w.name}</option>`).join('')}</select>
          </div>
          <div><label class="text-xs font-semibold">To Warehouse</label>
            <select id="tr-to" class="input-field">${warehouses.map((w, i) => `<option value="${w.id}" ${i===1?'selected':''}>${w.name}</option>`).join('')}</select>
          </div>
        </div>
        <div><label class="text-xs font-semibold">Quantity</label><input id="tr-qty" type="number" min="1" value="1" class="input-field" required></div>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" onclick="window.ERP.closeModal()" class="btn-secondary">${i18n.t('cancel')}</button>
          <button type="submit" class="btn-primary">Transfer Stock</button>
        </div>
      </form>
    `);

    document.getElementById('transfer-form').onsubmit = async (e) => {
      e.preventDefault();
      const prod = products.find(x => x.id === document.getElementById('tr-prod').value);
      const fromId = document.getElementById('tr-from').value;
      const toId = document.getElementById('tr-to').value;
      const qty = Number(document.getElementById('tr-qty').value);
      if (fromId === toId) return Utils.toast('Source and destination must differ', 'error');
      if (Number(prod.stock?.[fromId] || 0) < qty) return Utils.toast('Insufficient stock in source warehouse', 'error');

      prod.stock[fromId] = Number(prod.stock[fromId] || 0) - qty;
      prod.stock[toId] = Number(prod.stock[toId] || 0) + qty;
      await DB.save('products', prod);
      await DB.save('transfers', {
        productId: prod.id, productName: prod.name, qty, date: Utils.today(),
        fromName: warehouses.find(w => w.id === fromId).name,
        toName: warehouses.find(w => w.id === toId).name
      });
      Utils.closeModal();
      Utils.toast('Stock transferred successfully');
      renderInventory(container);
    };
  };

  document.getElementById('btn-adjust').onclick = () => {
    Utils.openModal('Manual Stock Adjustment', `
      <form id="adj-form" class="space-y-3">
        <div><label class="text-xs font-semibold">Product</label>
          <select id="adj-prod" class="input-field">${products.map(p => `<option value="${p.id}">${p.name}</option>`).join('')}</select>
        </div>
        <div><label class="text-xs font-semibold">Warehouse</label>
          <select id="adj-wh" class="input-field">${warehouses.map(w => `<option value="${w.id}">${w.name}</option>`).join('')}</select>
        </div>
        <div><label class="text-xs font-semibold">Set Exact Quantity</label><input id="adj-qty" type="number" min="0" value="0" class="input-field" required></div>
        <div class="flex justify-end gap-2"><button type="submit" class="btn-primary">Update Stock</button></div>
      </form>
    `);
    document.getElementById('adj-form').onsubmit = async (e) => {
      e.preventDefault();
      const prod = products.find(x => x.id === document.getElementById('adj-prod').value);
      const whId = document.getElementById('adj-wh').value;
      prod.stock = prod.stock || {};
      prod.stock[whId] = Number(document.getElementById('adj-qty').value);
      await DB.save('products', prod);
      Utils.closeModal();
      Utils.toast('Inventory updated');
      renderInventory(container);
    };
  };
}