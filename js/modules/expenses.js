import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';
import { ExcelTool } from '../core/excel.js';
import { Audit } from '../core/audit.js';

const EXPENSE_CATS = ['Rent & Warehouse', 'Salaries & Wages', 'Utilities & Internet', 'Logistics & Fuel', 'Marketing & Ads', 'Office Supplies', 'Maintenance', 'Other'];

export async function renderExpenses(container) {
  const expenses = await DB.getAll('expenses');
  const totalExp = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);

  container.innerHTML = `
    <div class="flex flex-wrap justify-between items-center gap-2 mb-4">
      <div class="flex gap-2">
        <button id="btn-add-exp" class="btn-primary"><i class="fa-solid fa-plus"></i> Record Expense</button>
        <button id="btn-exp-xlsx" class="btn-secondary"><i class="fa-solid fa-file-excel text-emerald-600"></i> ${i18n.t('export_excel')}</button>
      </div>
      <div class="text-sm font-bold text-rose-600">Total Recorded Expenses: ${Utils.formatMoney(totalExp)}</div>
    </div>

    <div class="card overflow-x-auto">
      <table class="w-full text-sm text-left">
        <thead class="bg-slate-50 border-b text-xs text-slate-600">
          <tr><th class="p-3">Date</th><th class="p-3">Category</th><th class="p-3">Description</th><th class="p-3">Method</th><th class="p-3">Amount</th><th class="p-3 text-right">Action</th></tr>
        </thead>
        <tbody class="divide-y">
          ${expenses.length === 0 ? `<tr><td colspan="6" class="p-6 text-center text-slate-400">No operating expenses recorded yet.</td></tr>` :
            expenses.slice().reverse().map(e => `
              <tr>
                <td class="p-3 text-xs">${e.date}</td>
                <td class="p-3"><span class="badge bg-slate-100 text-slate-700">${e.category}</span></td>
                <td class="p-3">${e.description}</td>
                <td class="p-3 text-xs">${e.method}</td>
                <td class="p-3 font-bold text-rose-600">${Utils.formatMoney(e.amount)}</td>
                <td class="p-3 text-right"><button data-del-exp="${e.id}" class="text-rose-500 text-xs">Delete</button></td>
              </tr>
            `).join('')
          }
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('btn-exp-xlsx').onclick = () => ExcelTool.exportJSON(expenses, 'Operating_Expenses.xlsx', 'Expenses');

  document.getElementById('btn-add-exp').onclick = () => {
    Utils.openModal('Record Operating Expense', `
      <form id="f-exp" class="space-y-3">
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-xs font-semibold">Date</label><input id="ex-date" type="date" class="input-field" value="${Utils.today()}" required></div>
          <div><label class="text-xs font-semibold">Category</label>
            <select id="ex-cat" class="input-field">${EXPENSE_CATS.map(c => `<option>${c}</option>`).join('')}</select>
          </div>
        </div>
        <div><label class="text-xs font-semibold">Description / Payee</label><input id="ex-desc" class="input-field" placeholder="e.g. Monthly Warehouse Rent" required></div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="text-xs font-semibold">Amount (Base Currency)</label><input id="ex-amt" type="number" min="1" class="input-field" required></div>
          <div><label class="text-xs font-semibold">Payment Method</label>
            <select id="ex-meth" class="input-field"><option>Cash</option><option>Bank Transfer</option><option>KBZPay</option><option>WavePay</option></select>
          </div>
        </div>
        <button type="submit" class="btn-primary w-full justify-center">Save Expense & Post to Cashbook</button>
      </form>
    `);

    document.getElementById('f-exp').onsubmit = async (e) => {
      e.preventDefault();
      const amount = Number(document.getElementById('ex-amt').value);
      const date = document.getElementById('ex-date').value;
      const category = document.getElementById('ex-cat').value;
      const description = document.getElementById('ex-desc').value.trim();
      const method = document.getElementById('ex-meth').value;
      const refNo = Utils.genDocNo('EXP');

      await DB.save('expenses', { refNo, date, category, description, method, amount });
      await DB.save('payments', { date, refNo, partyName: `${category}: ${description}`, direction: 'OUT', method, amount });
      await Audit.log('EXPENSE_RECORDED', 'expenses', `${refNo} (${category}): ${amount}`);
      Utils.closeModal();
      Utils.toast('Expense recorded!');
      renderExpenses(container);
    };
  };

  container.querySelectorAll('[data-del-exp]').forEach(b => {
    b.onclick = async () => { await DB.remove('expenses', b.dataset.delExp); renderExpenses(container); };
  });
}