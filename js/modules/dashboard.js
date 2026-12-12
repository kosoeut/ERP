import { DB } from '../core/db.js';
import { i18n } from '../core/i18n.js';
import { Utils } from '../core/utils.js';

export async function renderDashboard(container) {
  const [products, sales, purchases, warehouses] = await Promise.all([
    DB.getAll('products'), DB.getAll('sales'), DB.getAll('purchases'), DB.getAll('warehouses')
  ]);

  const totalSales = sales.reduce((s, x) => s + (Number(x.grandTotal) || 0), 0);
  const totalPurchases = purchases.reduce((s, x) => s + (Number(x.total) || 0), 0);

  const lowStockItems = products.filter(p => {
    const sum = Object.values(p.stock || {}).reduce((a, b) => a + Number(b), 0);
    return sum <= (p.minStock || 5);
  });

  container.innerHTML = `
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-6">
      <div class="card p-4">
        <p class="text-xs text-slate-500 font-medium">${i18n.t('total_sales')}</p>
        <p class="text-lg md:text-2xl font-bold text-blue-600 mt-1">${Utils.formatMoney(totalSales)}</p>
        <p class="text-xs text-slate-400 mt-1">${sales.length} invoices</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500 font-medium">${i18n.t('total_purchases')}</p>
        <p class="text-lg md:text-2xl font-bold text-emerald-600 mt-1">${Utils.formatMoney(totalPurchases)}</p>
        <p class="text-xs text-slate-400 mt-1">${purchases.length} orders</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500 font-medium">${i18n.t('total_products')}</p>
        <p class="text-lg md:text-2xl font-bold text-slate-800 mt-1">${products.length}</p>
        <p class="text-xs text-slate-400 mt-1">${warehouses.length} ${i18n.t('warehouse')}</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500 font-medium">${i18n.t('low_stock')}</p>
        <p class="text-lg md:text-2xl font-bold text-rose-600 mt-1">${lowStockItems.length}</p>
        <p class="text-xs text-slate-400 mt-1">Need restock</p>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="card p-4">
        <h3 class="font-bold text-slate-800 mb-3 flex items-center gap-2">
          <i class="fa-solid fa-triangle-exclamation text-rose-500"></i> ${i18n.t('low_stock')}
        </h3>
        ${lowStockItems.length === 0
          ? `<p class="text-sm text-slate-400">All stock levels are healthy.</p>`
          : `<div class="space-y-2">${lowStockItems.map(p => {
              const total = Object.values(p.stock || {}).reduce((a, b) => a + Number(b), 0);
              return `<div class="flex justify-between items-center text-sm p-2 bg-rose-50 rounded-lg">
                <span><strong>${p.name}</strong> <span class="text-xs text-slate-500">(${p.sku})</span></span>
                <span class="badge bg-rose-100 text-rose-700">${total} ${p.unit}</span>
              </div>`;
            }).join('')}</div>`
        }
      </div>

      <div class="card p-4">
        <h3 class="font-bold text-slate-800 mb-3 flex items-center gap-2">
          <i class="fa-solid fa-receipt text-blue-500"></i> Recent Sales
        </h3>
        ${sales.length === 0
          ? `<p class="text-sm text-slate-400">No sales recorded yet.</p>`
          : `<div class="space-y-2">${sales.slice(-5).reverse().map(s => `
              <div class="flex justify-between items-center text-sm p-2 border-b last:border-0">
                <div>
                  <p class="font-semibold">${s.invoiceNo}</p>
                  <p class="text-xs text-slate-500">${s.customerName} • ${s.date}</p>
                </div>
                <div class="text-right">
                  <p class="font-bold text-blue-600">${Utils.formatMoney(s.grandTotal)}</p>
                  <span class="badge bg-slate-100 text-slate-600">${s.paymentMethod}</span>
                </div>
              </div>
            `).join('')}</div>`
        }
      </div>
    </div>
  `;
}