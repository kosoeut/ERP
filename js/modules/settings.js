import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';
import { BackupTool } from '../core/backup.js';

export async function renderSettings(container) {
  const [settingsList, warehouses, logs] = await Promise.all([
    DB.getAll('settings'), DB.getAll('warehouses'), DB.getAll('auditLogs')
  ]);
  const s = settingsList[0] || { id: 'main', currencies: [] };

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
      <form id="settings-form" class="card p-5 space-y-3">
        <h3 class="font-bold border-b pb-2">${i18n.t('company_setup')} & ${i18n.t('print_settings')}</h3>
        <div><label class="text-xs font-semibold">Company Name</label><input id="st-name" class="input-field" value="${s.companyName||''}"></div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-xs font-semibold">Phone</label><input id="st-phone" class="input-field" value="${s.phone||''}"></div>
          <div><label class="text-xs font-semibold">Default Tax %</label><input id="st-tax" type="number" class="input-field" value="${s.taxRate||0}"></div>
        </div>
        <div><label class="text-xs font-semibold">Address</label><input id="st-addr" class="input-field" value="${s.address||''}"></div>
        <div><label class="text-xs font-semibold">Logo Image URL</label><input id="st-logo" class="input-field" value="${s.logoUrl||''}" placeholder="https://..."></div>
        <div class="pt-2 border-t">
          <label class="text-xs font-semibold">Print Paper Layout</label>
          <select id="st-layout" class="input-field">
            <option value="thermal" ${s.printLayout==='thermal'?'selected':''}>80mm Thermal POS Receipt</option>
            <option value="a4" ${s.printLayout==='a4'?'selected':''}>A4 Standard Business Invoice</option>
          </select>
        </div>
        <div><label class="text-xs font-semibold">Receipt Header Note</label><input id="st-phead" class="input-field" value="${s.printHeader||''}"></div>
        <div><label class="text-xs font-semibold">Receipt Footer Note</label><input id="st-pfoot" class="input-field" value="${s.printFooter||''}"></div>
        <button type="submit" class="btn-primary w-full justify-center">${i18n.t('save')} Settings</button>
      </form>

      <div class="space-y-5">
        <!-- Backup & Restore -->
        <div class="card p-5">
          <h3 class="font-bold mb-2">${i18n.t('backup_restore')}</h3>
          <p class="text-xs text-slate-500 mb-3">Download a full JSON snapshot of all collections or restore from a backup file.</p>
          <div class="flex flex-wrap gap-2">
            <button id="btn-backup-json" class="btn-primary text-xs"><i class="fa-solid fa-cloud-arrow-down"></i> Download Full Backup</button>
            <label class="btn-secondary text-xs cursor-pointer">
              <i class="fa-solid fa-cloud-arrow-up text-blue-600"></i> Restore JSON Backup
              <input type="file" id="input-restore-json" accept=".json" class="hidden" />
            </label>
          </div>
        </div>

        <!-- Warehouses -->
        <div class="card p-5">
          <div class="flex justify-between items-center mb-3">
            <h3 class="font-bold">Warehouses / Locations</h3>
            <button id="btn-add-wh" class="btn-secondary text-xs">+ Add</button>
          </div>
          <div class="divide-y text-sm">
            ${warehouses.map(w => `
              <div class="py-2 flex justify-between">
                <div><strong>${w.name}</strong><div class="text-xs text-slate-400">${w.location}</div></div>
                <button data-del-wh="${w.id}" class="text-rose-500 text-xs">Delete</button>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Currencies -->
        <div class="card p-5">
          <div class="flex justify-between items-center mb-3">
            <h3 class="font-bold">${i18n.t('currencies')}</h3>
            <button id="btn-add-cur" class="btn-secondary text-xs">+ Add</button>
          </div>
          <div class="divide-y text-sm">
            ${(s.currencies || []).map(c => `
              <div class="py-2 flex justify-between">
                <span><strong>${c.code}</strong> (${c.symbol})</span>
                <span class="text-slate-600">1 ${c.code} = ${c.rate} ${s.baseCurrency}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>

    <!-- Audit Log Viewer -->
    <div class="card p-4">
      <h3 class="font-bold text-sm mb-3"><i class="fa-solid fa-clock-rotate-left text-slate-500 mr-1"></i> Recent Activity Audit Log</h3>
      <div class="max-h-56 overflow-y-auto divide-y text-xs">
        ${logs.length === 0 ? `<p class="text-slate-400">No activities logged yet.</p>` : logs.slice(-20).reverse().map(l => `
          <div class="py-2 flex justify-between gap-2">
            <div><span class="badge bg-slate-100 text-slate-700 mr-1">${l.action}</span> <strong>${l.employeeName}</strong>: ${l.details}</div>
            <span class="text-slate-400 whitespace-nowrap">${(l.timestamp || '').replace('T', ' ').slice(0, 16)}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  document.getElementById('btn-backup-json').onclick = () => BackupTool.exportAllJSON();
  document.getElementById('input-restore-json').onchange = (e) => {
    BackupTool.importAllJSON(e.target.files[0], () => renderSettings(container));
  };

  document.getElementById('settings-form').onsubmit = async (e) => {
    e.preventDefault();
    await DB.save('settings', {
      ...s,
      companyName: document.getElementById('st-name').value,
      phone: document.getElementById('st-phone').value,
      taxRate: Number(document.getElementById('st-tax').value),
      address: document.getElementById('st-addr').value,
      logoUrl: document.getElementById('st-logo').value,
      printLayout: document.getElementById('st-layout').value,
      printHeader: document.getElementById('st-phead').value,
      printFooter: document.getElementById('st-pfoot').value
    });
    Utils.toast('Settings saved!');
    window.ERP.reloadHeader();
  };

  document.getElementById('btn-add-wh').onclick = () => {
    Utils.openModal('Add Warehouse', `
      <form id="f-wh" class="space-y-3">
        <input id="w-name" class="input-field" placeholder="Branch / Warehouse Name" required>
        <input id="w-loc" class="input-field" placeholder="City / Address">
        <button class="btn-primary w-full justify-center">Add Location</button>
      </form>
    `);
    document.getElementById('f-wh').onsubmit = async (e) => {
      e.preventDefault();
      await DB.save('warehouses', { name: document.getElementById('w-name').value, location: document.getElementById('w-loc').value });
      Utils.closeModal(); renderSettings(container);
    };
  };

  document.getElementById('btn-add-cur').onclick = () => {
    Utils.openModal('Add Currency', `
      <form id="f-cur" class="space-y-3">
        <input id="cur-code" class="input-field" placeholder="Code (e.g. SGD)" required>
        <input id="cur-sym" class="input-field" placeholder="Symbol (e.g. S$)" required>
        <input id="cur-rate" type="number" class="input-field" placeholder="Rate to Base Currency" required>
        <button class="btn-primary w-full justify-center">Save Currency</button>
      </form>
    `);
    document.getElementById('f-cur').onsubmit = async (e) => {
      e.preventDefault();
      s.currencies = s.currencies || [];
      s.currencies.push({
        code: document.getElementById('cur-code').value.toUpperCase(),
        symbol: document.getElementById('cur-sym').value,
        rate: Number(document.getElementById('cur-rate').value)
      });
      await DB.save('settings', s);
      Utils.closeModal(); window.ERP.reloadHeader(); renderSettings(container);
    };
  };

  container.querySelectorAll('[data-del-wh]').forEach(b => b.onclick = async () => {
    await DB.remove('warehouses', b.dataset.delWh); renderSettings(container);
  });
}