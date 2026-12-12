import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';
import { ExcelTool } from '../core/excel.js';
import { BarcodeTool } from '../core/barcode.js';
import { Audit } from '../core/audit.js';

export async function renderProducts(container) {
  const [products, warehouses, tiers, settingsList] = await Promise.all([
    DB.getAll('products'), DB.getAll('warehouses'), DB.getAll('customerTiers'), DB.getAll('settings')
  ]);
  const companyName = settingsList[0]?.companyName || 'SmartBiz ERP';

  container.innerHTML = `
    <div class="flex flex-wrap gap-2 justify-between items-center mb-4">
      <div class="flex flex-wrap gap-2">
        <button id="btn-add-prod" class="btn-primary"><i class="fa-solid fa-plus"></i> ${i18n.t('add_new')}</button>
        <button id="btn-export-prod" class="btn-secondary"><i class="fa-solid fa-file-excel text-emerald-600"></i> ${i18n.t('export_excel')}</button>
        <label class="btn-secondary cursor-pointer">
          <i class="fa-solid fa-file-import text-blue-600"></i> ${i18n.t('import_excel')}
          <input type="file" id="input-import-prod" accept=".xlsx,.xls,.csv" class="hidden" />
        </label>
      </div>
      <input id="prod-filter" class="input-field w-full sm:w-60 text-xs" placeholder="Search SKU, Barcode, Name..." />
    </div>

    <div class="card overflow-x-auto">
      <table class="w-full text-sm text-left">
        <thead class="bg-slate-50 text-slate-600 border-b text-xs">
          <tr>
            <th class="p-3">SKU / Barcode</th>
            <th class="p-3">${i18n.t('name')}</th>
            <th class="p-3">${i18n.t('cost')} / ${i18n.t('price')}</th>
            <th class="p-3">Custom Tier Prices</th>
            <th class="p-3">${i18n.t('stock')}</th>
            <th class="p-3 text-right">${i18n.t('actions')}</th>
          </tr>
        </thead>
        <tbody id="prod-tbody" class="divide-y">
          ${products.map(p => {
            const totalStock = Object.values(p.stock || {}).reduce((a, b) => a + Number(b), 0);
            const tpBadges = Object.entries(p.tierPrices || {})
              .filter(([_, val]) => Number(val) > 0)
              .map(([tid, val]) => {
                const t = tiers.find(x => x.id === tid);
                return t ? `<span class="badge bg-indigo-50 text-indigo-700 mr-1 mb-1">${t.name}: ${Utils.formatMoney(val)}</span>` : '';
              }).join('');

            return `
              <tr class="hover:bg-slate-50" data-psearch="${(p.sku + ' ' + (p.barcode||'') + ' ' + p.name).toLowerCase()}">
                <td class="p-3 font-mono text-xs">
                  <div class="font-bold text-slate-700">${p.sku}</div>
                  <div class="text-slate-400"><i class="fa-solid fa-barcode mr-1"></i>${p.barcode || '-'}</div>
                </td>
                <td class="p-3">
                  <div class="font-medium">${p.name} <span class="text-xs text-slate-400">(${p.unit})</span></div>
                  ${p.type === 'bom' ? `<span class="badge bg-purple-100 text-purple-700">BOM (${(p.bom||[]).length})</span>` : `<span class="text-xs text-slate-400">${p.category || 'Standard'}</span>`}
                </td>
                <td class="p-3 text-xs">
                  <div class="text-slate-500">Cost: ${Utils.formatMoney(p.cost)}</div>
                  <div class="font-bold text-blue-600 text-sm">${Utils.formatMoney(p.price)}</div>
                </td>
                <td class="p-3 max-w-[200px]">${tpBadges || `<span class="text-xs text-slate-400">Default Tier %</span>`}</td>
                <td class="p-3 font-bold">${totalStock}</td>
                <td class="p-3 text-right space-x-1 whitespace-nowrap">
                  <button data-label="${p.id}" class="text-xs px-2 py-1 bg-slate-800 text-white rounded hover:bg-slate-700" title="${i18n.t('print_label')}"><i class="fa-solid fa-barcode"></i></button>
                  <button data-edit="${p.id}" class="text-blue-600 hover:underline text-xs px-1">${i18n.t('edit')}</button>
                  <button data-del="${p.id}" class="text-rose-600 hover:underline text-xs px-1">${i18n.t('delete')}</button>
                </td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('prod-filter').oninput = (e) => {
    const q = e.target.value.toLowerCase();
    container.querySelectorAll('[data-psearch]').forEach(tr => tr.classList.toggle('hidden', q && !tr.dataset.psearch.includes(q)));
  };

  document.getElementById('btn-add-prod').onclick = () => openProductModal(null, products, warehouses, tiers, container);

  document.getElementById('btn-export-prod').onclick = () => {
    const flat = products.map(p => {
      const row = {
        SKU: p.sku, Barcode: p.barcode || '', Name: p.name, Category: p.category,
        Type: p.type, Unit: p.unit, Cost: p.cost, Price: p.price,
        TotalStock: Object.values(p.stock || {}).reduce((a, b) => a + Number(b), 0)
      };
      tiers.forEach(t => { row[`TierPrice_${t.name}`] = p.tierPrices?.[t.id] || ''; });
      return row;
    });
    ExcelTool.exportJSON(flat, 'Products_PriceList.xlsx', 'Products');
  };

  document.getElementById('input-import-prod').onchange = (e) => {
    ExcelTool.importFile(e.target.files[0], async (rows) => {
      for (const r of rows) {
        if (!r.Name) continue;
        const tierPrices = {};
        tiers.forEach(t => {
          const val = Number(r[`TierPrice_${t.name}`]);
          if (val > 0) tierPrices[t.id] = val;
        });
        await DB.save('products', {
          sku: r.SKU || `SKU-${Math.floor(Math.random()*9999)}`,
          barcode: String(r.Barcode || BarcodeTool.generateCode()),
          name: r.Name, category: r.Category || 'General', type: r.Type || 'standard',
          unit: r.Unit || 'pcs', cost: Number(r.Cost) || 0, price: Number(r.Price) || 0,
          tierPrices, minStock: 5,
          stock: { [warehouses[0]?.id || 'wh_ygn']: Number(r.TotalStock) || 0 },
          bom: [], laborCost: 0
        });
      }
      renderProducts(container);
    });
  };

  container.querySelectorAll('[data-label]').forEach(btn => {
    btn.onclick = () => {
      const p = products.find(x => x.id === btn.dataset.label);
      openLabelModal(p, companyName);
    };
  });

  container.querySelectorAll('[data-edit]').forEach(btn => {
    btn.onclick = () => openProductModal(products.find(x => x.id === btn.dataset.edit), products, warehouses, tiers, container);
  });

  container.querySelectorAll('[data-del]').forEach(btn => {
    btn.onclick = async () => {
      if (confirm('Delete this product?')) {
        await DB.remove('products', btn.dataset.del);
        await Audit.log('PRODUCT_DELETED', 'products', `Deleted product ID ${btn.dataset.del}`);
        renderProducts(container);
      }
    };
  });
}

function openLabelModal(product, companyName) {
  Utils.openModal(`Print Barcode Labels: ${product.name}`, `
    <div class="space-y-4">
      <div class="text-center p-4 bg-slate-50 rounded-lg border">
        <div class="text-xs font-bold">${companyName}</div>
        <div class="text-sm font-semibold">${product.name}</div>
        <svg id="preview-bc" class="mx-auto my-2"></svg>
        <div class="text-xs font-bold text-blue-600">${Utils.formatMoney(product.price)}</div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="text-xs font-semibold">Number of Stickers to Print</label>
          <input id="lbl-qty" type="number" min="1" max="100" value="6" class="input-field" />
        </div>
        <div class="flex items-end pb-2">
          <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input id="lbl-price" type="checkbox" checked /> Show Selling Price on Sticker
          </label>
        </div>
      </div>
      <div class="flex justify-end gap-2">
        <button onclick="window.ERP.closeModal()" class="btn-secondary">${i18n.t('cancel')}</button>
        <button id="btn-do-print-lbl" class="btn-primary"><i class="fa-solid fa-print"></i> Print Stickers</button>
      </div>
    </div>
  `);
  if (window.JsBarcode) {
    try { JsBarcode('#preview-bc', product.barcode || product.sku, { format: 'CODE128', width: 1.8, height: 45, fontSize: 12 }); } catch (_) {}
  }
  document.getElementById('btn-do-print-lbl').onclick = () => {
    BarcodeTool.printLabels(product, document.getElementById('lbl-qty').value, companyName, document.getElementById('lbl-price').checked);
  };
}

function openProductModal(prod, allProducts, warehouses, tiers, container) {
  const isEdit = !!prod;
  const p = prod || { sku: '', barcode: '', name: '', category: 'General', type: 'standard', unit: 'pcs', cost: 0, price: 0, minStock: 5, tierPrices: {}, stock: {}, bom: [], laborCost: 0 };

  Utils.openModal(isEdit ? 'Edit Product & Tier Price List' : 'Add Product', `
    <form id="prod-form" class="space-y-3">
      <div class="grid grid-cols-2 gap-3">
        <div><label class="text-xs font-semibold">SKU</label><input id="p-sku" class="input-field" value="${p.sku}" required></div>
        <div>
          <label class="text-xs font-semibold">Barcode</label>
          <div class="flex gap-1">
            <input id="p-barcode" class="input-field flex-1" value="${p.barcode || ''}" placeholder="Auto or Scan">
            <button type="button" id="btn-gen-bc" class="btn-secondary text-xs px-2" title="Generate Barcode"><i class="fa-solid fa-wand-magic-sparkles"></i></button>
          </div>
        </div>
      </div>
      <div class="grid grid-cols-3 gap-3">
        <div class="col-span-2"><label class="text-xs font-semibold">Product Name</label><input id="p-name" class="input-field" value="${p.name}" required></div>
        <div><label class="text-xs font-semibold">Type</label>
          <select id="p-type" class="input-field">
            <option value="standard" ${p.type==='standard'?'selected':''}>Standard / Raw</option>
            <option value="bom" ${p.type==='bom'?'selected':''}>BOM Finished</option>
          </select>
        </div>
      </div>
      <div class="grid grid-cols-4 gap-2">
        <div><label class="text-xs font-semibold">Unit</label><input id="p-unit" class="input-field" value="${p.unit}"></div>
        <div><label class="text-xs font-semibold">Min Stock</label><input id="p-min" type="number" class="input-field" value="${p.minStock||5}"></div>
        <div><label class="text-xs font-semibold">Cost (Base)</label><input id="p-cost" type="number" class="input-field" value="${p.cost}"></div>
        <div><label class="text-xs font-semibold">Base Price</label><input id="p-price" type="number" class="input-field" value="${p.price}"></div>
      </div>

      <!-- Custom Customer Tier Price List -->
      <div class="p-3 bg-indigo-50/70 rounded-lg border border-indigo-200">
        <div class="text-xs font-bold text-indigo-800 mb-2">
          <i class="fa-solid fa-tags mr-1"></i> Custom Customer Tier Price List (Optional - Overrides Tier %)
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          ${tiers.map(t => `
            <div>
              <label class="text-[11px] font-semibold text-slate-600">${t.name} (-${t.discountPct}%)</label>
              <input type="number" min="0" data-tier-price="${t.id}" class="input-field text-xs py-1"
                value="${p.tierPrices?.[t.id] || ''}" placeholder="Auto">
            </div>
          `).join('')}
        </div>
      </div>

      <div class="flex justify-end gap-2 pt-3 border-t">
        <button type="button" onclick="window.ERP.closeModal()" class="btn-secondary">${i18n.t('cancel')}</button>
        <button type="submit" class="btn-primary">${i18n.t('save')}</button>
      </div>
    </form>
  `);

  document.getElementById('btn-gen-bc').onclick = () => {
    document.getElementById('p-barcode').value = BarcodeTool.generateCode();
  };

  document.getElementById('prod-form').onsubmit = async (e) => {
    e.preventDefault();
    const tierPrices = {};
    document.querySelectorAll('[data-tier-price]').forEach(el => {
      const val = Number(el.value);
      if (val > 0) tierPrices[el.dataset.tierPrice] = val;
    });

    const updated = {
      ...p,
      sku: document.getElementById('p-sku').value.trim(),
      barcode: document.getElementById('p-barcode').value.trim() || BarcodeTool.generateCode(),
      name: document.getElementById('p-name').value.trim(),
      type: document.getElementById('p-type').value,
      unit: document.getElementById('p-unit').value.trim() || 'pcs',
      minStock: Number(document.getElementById('p-min').value) || 5,
      cost: Number(document.getElementById('p-cost').value) || 0,
      price: Number(document.getElementById('p-price').value) || 0,
      tierPrices
    };
    if (!isEdit) {
      updated.stock = {};
      warehouses.forEach(w => updated.stock[w.id] = 0);
    }
    await DB.save('products', updated);
    await Audit.log(isEdit ? 'PRODUCT_UPDATED' : 'PRODUCT_CREATED', 'products', `${updated.sku} - ${updated.name}`);
    Utils.closeModal();
    Utils.toast('Product & Price List saved!');
    renderProducts(container);
  };
}