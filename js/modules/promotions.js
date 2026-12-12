import { DB } from '../core/db.js';
import { Utils } from '../core/utils.js';

export async function renderPromotions(container) {
  const promos = await DB.getAll('promotions');

  container.innerHTML = `
    <div class="mb-4">
      <button id="btn-add-promo" class="btn-primary"><i class="fa-solid fa-tags"></i> Create Campaign</button>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      ${promos.map(p => `
        <div class="card p-4 flex flex-col justify-between">
          <div>
            <div class="flex justify-between items-start">
              <span class="font-mono font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded text-xs">${p.code}</span>
              <span class="badge ${p.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}">${p.active ? 'Active' : 'Paused'}</span>
            </div>
            <h4 class="font-bold mt-2">${p.name}</h4>
            <p class="text-sm text-slate-600 mt-1">
              Discount: <strong>${p.type === 'percent' ? p.value + '%' : Utils.formatMoney(p.value)}</strong>
            </p>
            <p class="text-xs text-slate-400 mt-1">Min Spend: ${Utils.formatMoney(p.minSpend)} | ${p.startDate} to ${p.endDate}</p>
          </div>
          <div class="flex justify-end gap-2 mt-4 pt-2 border-t text-xs">
            <button data-toggle-p="${p.id}" class="text-blue-600 font-semibold">${p.active ? 'Pause' : 'Activate'}</button>
            <button data-del-p="${p.id}" class="text-rose-600">Delete</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  document.getElementById('btn-add-promo').onclick = () => {
    Utils.openModal('New Promotion Campaign', `
      <form id="f-promo" class="space-y-3">
        <div class="grid grid-cols-2 gap-3">
          <input id="pr-code" class="input-field" placeholder="Code (e.g. THADINGYUT15)" required>
          <select id="pr-type" class="input-field"><option value="percent">Percentage (%)</option><option value="fixed">Fixed Amount</option></select>
        </div>
        <input id="pr-name" class="input-field" placeholder="Campaign Name" required>
        <div class="grid grid-cols-2 gap-3">
          <input id="pr-val" type="number" class="input-field" placeholder="Discount Value" required>
          <input id="pr-min" type="number" class="input-field" placeholder="Min Spend" value="0">
        </div>
        <div class="grid grid-cols-2 gap-3">
          <input id="pr-s" type="date" class="input-field" value="${Utils.today()}">
          <input id="pr-e" type="date" class="input-field" value="2026-12-31">
        </div>
        <button class="btn-primary w-full justify-center">Launch Campaign</button>
      </form>
    `);
    document.getElementById('f-promo').onsubmit = async (e) => {
      e.preventDefault();
      await DB.save('promotions', {
        code: document.getElementById('pr-code').value.toUpperCase(),
        name: document.getElementById('pr-name').value,
        type: document.getElementById('pr-type').value,
        value: Number(document.getElementById('pr-val').value),
        minSpend: Number(document.getElementById('pr-min').value),
        startDate: document.getElementById('pr-s').value,
        endDate: document.getElementById('pr-e').value,
        active: true
      });
      Utils.closeModal(); renderPromotions(container);
    };
  };

  container.querySelectorAll('[data-toggle-p]').forEach(b => b.onclick = async () => {
    const item = promos.find(x => x.id === b.dataset.toggleP);
    item.active = !item.active;
    await DB.save('promotions', item);
    renderPromotions(container);
  });
  container.querySelectorAll('[data-del-p]').forEach(b => b.onclick = async () => {
    await DB.remove('promotions', b.dataset.delP);
    renderPromotions(container);
  });
}