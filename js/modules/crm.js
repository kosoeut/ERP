import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';

export async function renderCRM(container) {
  const [customers, tiers, suppliers] = await Promise.all([
    DB.getAll('customers'), DB.getAll('customerTiers'), DB.getAll('suppliers')
  ]);

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <!-- Customers & Tiers -->
      <div class="space-y-4">
        <div class="card p-4">
          <div class="flex justify-between items-center mb-3">
            <h3 class="font-bold">Customer Tiers & Discounts</h3>
            <button id="btn-add-ctier" class="btn-secondary text-xs">+ Tier</button>
          </div>
          <div class="grid grid-cols-2 gap-2">
            ${tiers.map(t => `
              <div class="p-2.5 border rounded-lg bg-slate-50 flex justify-between items-center text-xs">
                <div><strong>${t.name}</strong><div class="text-slate-500">Min: ${Utils.formatMoney(t.minSpend)}</div></div>
                <span class="badge bg-emerald-100 text-emerald-700">-${t.discountPct}%</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card p-4">
          <div class="flex justify-between items-center mb-3">
            <h3 class="font-bold">${i18n.t('customer')}s</h3>
            <button id="btn-add-cust" class="btn-primary text-xs">+ Add Customer</button>
          </div>
          <div class="divide-y text-sm">
            ${customers.map(c => {
              const t = tiers.find(x => x.id === c.tierId) || { name: 'Regular', discountPct: 0 };
              return `<div class="py-2 flex justify-between items-center">
                <div><strong>${c.name}</strong> <span class="badge bg-blue-50 text-blue-700">${t.name} (-${t.discountPct}%)</span>
                  <div class="text-xs text-slate-400">${c.phone} • Spent: ${Utils.formatMoney(c.totalSpent)}</div>
                </div>
                <button data-del-c="${c.id}" class="text-rose-500 text-xs"><i class="fa-solid fa-trash"></i></button>
              </div>`;
            }).join('')}
          </div>
        </div>
      </div>

      <!-- Suppliers -->
      <div class="card p-4 h-fit">
        <div class="flex justify-between items-center mb-3">
          <h3 class="font-bold">${i18n.t('supplier')}s</h3>
          <button id="btn-add-sup" class="btn-primary text-xs">+ Add Supplier</button>
        </div>
        <div class="divide-y text-sm">
          ${suppliers.map(s => `
            <div class="py-2.5 flex justify-between items-center">
              <div><strong>${s.name}</strong><div class="text-xs text-slate-500">${s.phone} • ${s.address}</div></div>
              <button data-del-s="${s.id}" class="text-rose-500 text-xs"><i class="fa-solid fa-trash"></i></button>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-add-ctier').onclick = () => {
    Utils.openModal('Add Customer Tier', `
      <form id="f-ctier" class="space-y-3">
        <input id="ct-name" class="input-field" placeholder="Tier Name (e.g. Platinum)" required>
        <input id="ct-disc" type="number" class="input-field" placeholder="Discount %" required>
        <input id="ct-min" type="number" class="input-field" placeholder="Minimum Lifetime Spend" value="0">
        <button class="btn-primary w-full justify-center">Save Tier</button>
      </form>
    `);
    document.getElementById('f-ctier').onsubmit = async (e) => {
      e.preventDefault();
      await DB.save('customerTiers', {
        name: document.getElementById('ct-name').value,
        discountPct: Number(document.getElementById('ct-disc').value),
        minSpend: Number(document.getElementById('ct-min').value)
      });
      Utils.closeModal(); renderCRM(container);
    };
  };

  document.getElementById('btn-add-cust').onclick = () => {
    Utils.openModal('Add Customer', `
      <form id="f-cust" class="space-y-3">
        <input id="c-name" class="input-field" placeholder="Customer Name" required>
        <input id="c-phone" class="input-field" placeholder="Phone Number">
        <select id="c-tier" class="input-field">${tiers.map(t => `<option value="${t.id}">${t.name} (-${t.discountPct}%)</option>`).join('')}</select>
        <button class="btn-primary w-full justify-center">Save Customer</button>
      </form>
    `);
    document.getElementById('f-cust').onsubmit = async (e) => {
      e.preventDefault();
      await DB.save('customers', {
        name: document.getElementById('c-name').value, phone: document.getElementById('c-phone').value,
        tierId: document.getElementById('c-tier').value, totalSpent: 0
      });
      Utils.closeModal(); renderCRM(container);
    };
  };

  document.getElementById('btn-add-sup').onclick = () => {
    Utils.openModal('Add Supplier', `
      <form id="f-sup" class="space-y-3">
        <input id="s-name" class="input-field" placeholder="Supplier Name" required>
        <input id="s-phone" class="input-field" placeholder="Phone">
        <input id="s-addr" class="input-field" placeholder="Address">
        <button class="btn-primary w-full justify-center">Save Supplier</button>
      </form>
    `);
    document.getElementById('f-sup').onsubmit = async (e) => {
      e.preventDefault();
      await DB.save('suppliers', {
        name: document.getElementById('s-name').value, phone: document.getElementById('s-phone').value, address: document.getElementById('s-addr').value
      });
      Utils.closeModal(); renderCRM(container);
    };
  };

  container.querySelectorAll('[data-del-c]').forEach(b => b.onclick = async () => { await DB.remove('customers', b.dataset.delC); renderCRM(container); });
  container.querySelectorAll('[data-del-s]').forEach(b => b.onclick = async () => { await DB.remove('suppliers', b.dataset.delS); renderCRM(container); });
}