import { DB } from '../core/db.js';
import { Utils } from '../core/utils.js';

const ALL_MODULES = ['dashboard', 'products', 'inventory', 'sales', 'purchases', 'crm', 'promotions', 'employees', 'settings'];

export async function renderEmployees(container) {
  const employees = await DB.getAll('employees');

  container.innerHTML = `
    <div class="mb-4">
      <button id="btn-add-emp" class="btn-primary"><i class="fa-solid fa-user-plus"></i> Add Employee Tier</button>
    </div>
    <div class="card overflow-x-auto">
      <table class="w-full text-sm text-left">
        <thead class="bg-slate-50 border-b text-slate-600">
          <tr>
            <th class="p-3">Employee</th><th class="p-3">Tier / Role</th>
            <th class="p-3">Commission %</th><th class="p-3">Allowed Modules</th><th class="p-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody class="divide-y">
          ${employees.map(e => `
            <tr>
              <td class="p-3 font-semibold">${e.name}</td>
              <td class="p-3"><span class="badge bg-indigo-100 text-indigo-700">${e.tier}</span></td>
              <td class="p-3">${e.commissionPct}%</td>
              <td class="p-3 text-xs text-slate-500">${e.permissions.includes('all') ? 'Full Admin Access' : e.permissions.join(', ')}</td>
              <td class="p-3 text-right">
                <button data-del-e="${e.id}" class="text-rose-600 text-xs">Delete</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('btn-add-emp').onclick = () => {
    Utils.openModal('Add Employee & Tier Access', `
      <form id="f-emp" class="space-y-3">
        <input id="e-name" class="input-field" placeholder="Employee Name" required>
        <div class="grid grid-cols-2 gap-3">
          <input id="e-tier" class="input-field" placeholder="Tier (e.g. Senior Sales)" required>
          <input id="e-comm" type="number" step="0.5" class="input-field" placeholder="Commission %" value="2">
        </div>
        <div class="text-xs font-semibold pt-1">Module Permissions:</div>
        <div class="grid grid-cols-3 gap-2 text-xs">
          ${ALL_MODULES.map(m => `<label class="flex items-center gap-1.5"><input type="checkbox" name="perm" value="${m}" checked> ${m}</label>`).join('')}
        </div>
        <button class="btn-primary w-full justify-center">Save Employee</button>
      </form>
    `);
    document.getElementById('f-emp').onsubmit = async (e) => {
      e.preventDefault();
      const perms = [...document.querySelectorAll('input[name="perm"]:checked')].map(c => c.value);
      await DB.save('employees', {
        name: document.getElementById('e-name').value,
        tier: document.getElementById('e-tier').value,
        commissionPct: Number(document.getElementById('e-comm').value),
        permissions: perms
      });
      Utils.closeModal();
      window.ERP.reloadHeader();
      renderEmployees(container);
    };
  };

  container.querySelectorAll('[data-del-e]').forEach(b => b.onclick = async () => {
    await DB.remove('employees', b.dataset.delE);
    renderEmployees(container);
  });
}