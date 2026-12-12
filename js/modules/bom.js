import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';
import { ExcelTool } from '../core/excel.js';
import { Audit } from '../core/audit.js';

export async function renderBOM(container) {
  const [products, warehouses, productions] = await Promise.all([
    DB.getAll('products'), DB.getAll('warehouses'), DB.getAll('productions')
  ]);
  const bomProducts = products.filter(p => p.type === 'bom');

  container.innerHTML = `
    <div class="flex flex-wrap justify-between items-center gap-2 mb-4">
      <div class="flex gap-2">
        <button id="btn-new-bom" class="btn-primary"><i class="fa-solid fa-layer-group"></i> Configure BOM Recipe</button>
        <button id="btn-exp-prodlog" class="btn-secondary"><i class="fa-solid fa-file-excel text-emerald-600"></i> Export Production Log</button>
      </div>
    </div>

    <!-- BOM Recipes Grid -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
      ${bomProducts.length === 0 ? `<div class="card p-6 col-span-full text-center text-slate-400">No BOM products configured yet. Mark a product as "BOM Finished" or click "Configure BOM Recipe".</div>` :
        bomProducts.map(bp => {
          const matCost = (bp.bom || []).reduce((sum, c) => {
            const raw = products.find(x => x.id === c.productId);
            return sum + (Number(raw?.cost || 0) * Number(c.qty || 0));
          }, 0);
          const totalUnitCost = matCost + Number(bp.laborCost || 0);
          const totalStock = Object.values(bp.stock || {}).reduce((a, b) => a + Number(b), 0);

          return `
            <div class="card p-4 flex flex-col justify-between">
              <div>
                <div class="flex justify-between items-start">
                  <div>
                    <span class="font-mono text-xs text-purple-600 font-bold">${bp.sku}</span>
                    <h4 class="font-bold text-slate-800">${bp.name}</h4>
                  </div>
                  <span class="badge bg-blue-50 text-blue-700">Stock: ${totalStock} ${bp.unit}</span>
                </div>

                <div class="mt-3 p-2.5 bg-slate-50 rounded-lg text-xs space-y-1">
                  <div class="font-semibold text-slate-600 mb-1">Ingredients (Per 1 ${bp.unit}):</div>
                  ${(bp.bom || []).map(c => {
                    const raw = products.find(x => x.id === c.productId);
                    return `<div class="flex justify-between">
                      <span>• ${raw ? raw.name : c.productId}</span>
                      <span class="font-mono">${c.qty} ${raw?.unit || ''}</span>
                    </div>`;
                  }).join('')}
                  <div class="border-t pt-1 mt-1 flex justify-between text-slate-500">
                    <span>Material + Labor (${Utils.formatMoney(bp.laborCost || 0)})</span>
                    <strong class="text-slate-800">${Utils.formatMoney(totalUnitCost)}</strong>
                  </div>
                </div>
              </div>

              <div class="flex flex-wrap gap-1.5 mt-4 pt-3 border-t">
                <button data-produce="${bp.id}" class="btn-primary text-xs py-1.5 flex-1 justify-center">
                  <i class="fa-solid fa-industry"></i> Produce
                </button>
                <button data-unbundle="${bp.id}" class="btn-secondary text-xs py-1.5" title="Disassemble back to raw materials">
                  <i class="fa-solid fa-boxes-packing"></i> Unbundle
                </button>
                <button data-edit-bom="${bp.id}" class="btn-secondary text-xs py-1.5">
                  <i class="fa-solid fa-pen"></i>
                </button>
              </div>
            </div>
          `;
        }).join('')
      }
    </div>

    <!-- Production / Work Order History -->
    <div class="card p-4">
      <h3 class="font-bold text-sm mb-3">Production & Disassembly Work Order History</h3>
      <div class="overflow-x-auto">
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-50 border-b text-slate-600">
            <tr>
              <th class="p-2.5">Batch / WO</th><th class="p-2.5">Date</th><th class="p-2.5">Action</th>
              <th class="p-2.5">Finished Good</th><th class="p-2.5">Warehouse</th><th class="p-2.5">Qty</th><th class="p-2.5 text-right">Total Cost</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            ${productions.length === 0 ? `<tr><td colspan="7" class="p-4 text-center text-slate-400">No production runs recorded yet.</td></tr>` :
              productions.slice().reverse().map(pr => `
                <tr>
                  <td class="p-2.5 font-mono">${pr.batchNo}</td>
                  <td class="p-2.5">${pr.date}</td>
                  <td class="p-2.5"><span class="badge ${pr.action === 'PRODUCE' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">${pr.action}</span></td>
                  <td class="p-2.5 font-semibold">${pr.productName}</td>
                  <td class="p-2.5">${pr.warehouseName}</td>
                  <td class="p-2.5 font-bold">${pr.qty}</td>
                  <td class="p-2.5 text-right">${Utils.formatMoney(pr.totalCost)}</td>
                </tr>
              `).join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('btn-new-bom').onclick = () => openRecipeModal(null, products, container);
  document.getElementById('btn-exp-prodlog').onclick = () => {
    ExcelTool.exportJSON(productions, 'BOM_Production_Orders.xlsx', 'Production');
  };

  container.querySelectorAll('[data-edit-bom]').forEach(b => {
    b.onclick = () => openRecipeModal(products.find(x => x.id === b.dataset.editBom), products, container);
  });
  container.querySelectorAll('[data-produce]').forEach(b => {
    b.onclick = () => openWorkOrderModal('PRODUCE', products.find(x => x.id === b.dataset.produce), products, warehouses, container);
  });
  container.querySelectorAll('[data-unbundle]').forEach(b => {
    b.onclick = () => openWorkOrderModal('UNBUNDLE', products.find(x => x.id === b.dataset.unbundle), products, warehouses, container);
  });
}

function openRecipeModal(targetProd, allProducts, container) {
  let selectedId = targetProd?.id || allProducts[0]?.id;
  let bomList = JSON.parse(JSON.stringify(targetProd?.bom || []));
  let laborCost = Number(targetProd?.laborCost || 0);

  Utils.openModal('BOM Recipe & Auto-Costing Builder', `
    <form id="bom-recipe-form" class="space-y-3">
      <div>
        <label class="text-xs font-semibold">Select Target Finished Product</label>
        <select id="br-target" class="input-field" ${targetProd ? 'disabled' : ''}>
          ${allProducts.map(p => `<option value="${p.id}" ${p.id===selectedId?'selected':''}>${p.name} (${p.sku})</option>`).join('')}
        </select>
      </div>
      <div>
        <label class="text-xs font-semibold">Labor / Overhead Cost per Unit (Base Currency)</label>
        <input id="br-labor" type="number" min="0" class="input-field" value="${laborCost}" />
      </div>
      <div class="p-3 bg-purple-50 rounded-lg border border-purple-200 space-y-2">
        <div class="flex justify-between items-center">
          <span class="text-xs font-bold text-purple-800">Raw Material Components</span>
          <button type="button" id="br-add-row" class="text-xs bg-purple-600 text-white px-2.5 py-1 rounded">+ Add Material</button>
        </div>
        <div id="br-rows" class="space-y-2"></div>
        <div id="br-cost-preview" class="text-xs font-bold text-right text-purple-900 pt-2 border-t border-purple-200"></div>
      </div>
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="window.ERP.closeModal()" class="btn-secondary">${i18n.t('cancel')}</button>
        <button type="submit" class="btn-primary">Save Recipe & Update Unit Cost</button>
      </div>
    </form>
  `);

  const drawRows = () => {
    const tid = document.getElementById('br-target').value;
    const rawOptions = allProducts.filter(x => x.id !== tid);
    const wrap = document.getElementById('br-rows');
    wrap.innerHTML = bomList.map((b, idx) => `
      <div class="flex gap-2 items-center">
        <select data-bp="${idx}" class="input-field flex-1 text-xs">
          ${rawOptions.map(x => `<option value="${x.id}" ${x.id===b.productId?'selected':''}>${x.name} (${Utils.formatMoney(x.cost)}/${x.unit})</option>`).join('')}
        </select>
        <input type="number" step="0.01" min="0.01" data-bq="${idx}" class="input-field w-20 text-xs" value="${b.qty}">
        <button type="button" data-brm="${idx}" class="text-rose-600"><i class="fa-solid fa-trash"></i></button>
      </div>
    `).join('');

    const matCost = bomList.reduce((s, b) => s + (Number(allProducts.find(x => x.id === b.productId)?.cost || 0) * Number(b.qty || 0)), 0);
    const lCost = Number(document.getElementById('br-labor').value || 0);
    document.getElementById('br-cost-preview').textContent = `Calculated BOM Unit Cost: ${Utils.formatMoney(matCost + lCost)}`;

    wrap.querySelectorAll('[data-bp]').forEach(el => el.onchange = () => { bomList[el.dataset.bp].productId = el.value; drawRows(); });
    wrap.querySelectorAll('[data-bq]').forEach(el => el.oninput = () => { bomList[el.dataset.bq].qty = Number(el.value); drawRows(); });
    wrap.querySelectorAll('[data-brm]').forEach(el => el.onclick = () => { bomList.splice(el.dataset.brm, 1); drawRows(); });
  };

  drawRows();
  document.getElementById('br-labor').oninput = drawRows;
  document.getElementById('br-add-row').onclick = () => {
    const tid = document.getElementById('br-target').value;
    const firstRaw = allProducts.find(x => x.id !== tid);
    if (firstRaw) { bomList.push({ productId: firstRaw.id, qty: 1 }); drawRows(); }
  };

  document.getElementById('bom-recipe-form').onsubmit = async (e) => {
    e.preventDefault();
    const tid = document.getElementById('br-target').value;
    const prod = allProducts.find(x => x.id === tid);
    const lCost = Number(document.getElementById('br-labor').value || 0);
    const matCost = bomList.reduce((s, b) => s + (Number(allProducts.find(x => x.id === b.productId)?.cost || 0) * Number(b.qty || 0)), 0);

    prod.type = 'bom';
    prod.bom = bomList;
    prod.laborCost = lCost;
    prod.cost = matCost + lCost;
    await DB.save('products', prod);
    await Audit.log('BOM_UPDATED', 'bom', `Updated BOM recipe for ${prod.name}, Unit Cost: ${prod.cost}`);
    Utils.closeModal();
    Utils.toast('BOM Recipe & Unit Cost updated!');
    renderBOM(container);
  };
}

function openWorkOrderModal(action, bomProd, allProducts, warehouses, container) {
  const isProduce = action === 'PRODUCE';
  Utils.openModal(`${isProduce ? 'Produce Work Order' : 'Disassemble / Unbundle'}: ${bomProd.name}`, `
    <form id="wo-form" class="space-y-3">
      <div>
        <label class="text-xs font-semibold">Warehouse / Plant Location</label>
        <select id="wo-wh" class="input-field">${warehouses.map(w => `<option value="${w.id}">${w.name}</option>`).join('')}</select>
      </div>
      <div>
        <label class="text-xs font-semibold">Quantity (${bomProd.unit})</label>
        <input id="wo-qty" type="number" min="1" value="1" class="input-field" required />
      </div>
      <div id="wo-check" class="p-3 bg-slate-50 rounded-lg text-xs space-y-1"></div>
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="window.ERP.closeModal()" class="btn-secondary">${i18n.t('cancel')}</button>
        <button type="submit" class="btn-primary">${isProduce ? 'Confirm Production' : 'Confirm Disassembly'}</button>
      </div>
    </form>
  `);

  const updateCheck = () => {
    const whId = document.getElementById('wo-wh').value;
    const qty = Math.max(1, Number(document.getElementById('wo-qty').value) || 1);
    const box = document.getElementById('wo-check');
    if (isProduce) {
      box.innerHTML = `<p class="font-bold mb-1">Material Availability Check:</p>` + (bomProd.bom || []).map(c => {
        const raw = allProducts.find(x => x.id === c.productId);
        const need = c.qty * qty;
        const avail = Number(raw?.stock?.[whId] || 0);
        const ok = avail >= need;
        return `<div class="flex justify-between ${ok ? 'text-emerald-700' : 'text-rose-600 font-bold'}">
          <span>${raw?.name || c.productId}</span>
          <span>Need: ${need} | Have: ${avail} ${ok ? '✓' : '✗'}</span>
        </div>`;
      }).join('');
    } else {
      const avail = Number(bomProd.stock?.[whId] || 0);
      box.innerHTML = `<p>Finished stock in warehouse: <strong>${avail} ${bomProd.unit}</strong>. Disassembling will return raw components to this warehouse.</p>`;
    }
  };
  updateCheck();
  document.getElementById('wo-wh').onchange = updateCheck;
  document.getElementById('wo-qty').oninput = updateCheck;

  document.getElementById('wo-form').onsubmit = async (e) => {
    e.preventDefault();
    const wh = warehouses.find(w => w.id === document.getElementById('wo-wh').value);
    const qty = Number(document.getElementById('wo-qty').value);

    if (isProduce) {
      for (const c of (bomProd.bom || [])) {
        const raw = allProducts.find(x => x.id === c.productId);
        if (Number(raw?.stock?.[wh.id] || 0) < c.qty * qty) {
          return Utils.toast(`Insufficient raw material: ${raw?.name}`, 'error');
        }
      }
      for (const c of (bomProd.bom || [])) {
        const raw = allProducts.find(x => x.id === c.productId);
        raw.stock[wh.id] = Number(raw.stock[wh.id] || 0) - (c.qty * qty);
        await DB.save('products', raw);
      }
      bomProd.stock[wh.id] = Number(bomProd.stock?.[wh.id] || 0) + qty;
    } else {
      if (Number(bomProd.stock?.[wh.id] || 0) < qty) {
        return Utils.toast('Not enough finished stock to disassemble', 'error');
      }
      bomProd.stock[wh.id] -= qty;
      for (const c of (bomProd.bom || [])) {
        const raw = allProducts.find(x => x.id === c.productId);
        raw.stock[wh.id] = Number(raw.stock?.[wh.id] || 0) + (c.qty * qty);
        await DB.save('products', raw);
      }
    }
    await DB.save('products', bomProd);

    const batchNo = Utils.genDocNo(isProduce ? 'WO' : 'UNB');
    await DB.save('productions', {
      batchNo, date: Utils.today(), action, productId: bomProd.id, productName: bomProd.name,
      warehouseName: wh.name, qty, totalCost: Number(bomProd.cost || 0) * qty
    });
    await Audit.log(`BOM_${action}`, 'bom', `${batchNo}: ${qty} x ${bomProd.name} @ ${wh.name}`);
    Utils.closeModal();
    Utils.toast(`${isProduce ? 'Production' : 'Disassembly'} ${batchNo} completed!`);
    renderBOM(container);
  };
}