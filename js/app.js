import { USE_FIREBASE } from './config/firebase-config.js';
import { DB } from './core/db.js';
import { Auth } from './core/auth.js';
import { Scanner } from './core/scanner.js';
import { i18n } from './core/i18n.js';
import { Utils } from './core/utils.js';

import { renderDashboard } from './modules/dashboard.js';
import { renderProducts } from './modules/products.js';
import { renderBOM } from './modules/bom.js';
import { renderInventory } from './modules/inventory.js';
import { renderQuotations } from './modules/quotations.js';
import { renderSales } from './modules/sales.js';
import { renderPurchases } from './modules/purchases.js';
import { renderReturns } from './modules/returns.js';
import { renderPayments } from './modules/payments.js';
import { renderExpenses } from './modules/expenses.js';
import { renderReports } from './modules/reports.js';
import { renderCRM } from './modules/crm.js';
import { renderPromotions } from './modules/promotions.js';
import { renderEmployees } from './modules/employees.js';
import { renderSettings } from './modules/settings.js';

const ROUTES = [
  { id: 'dashboard',  icon: 'fa-chart-pie',            render: renderDashboard,  mobileBottom: true },
  { id: 'sales',      icon: 'fa-cash-register',        render: renderSales,      mobileBottom: true },
  { id: 'quotations', icon: 'fa-file-invoice',         render: renderQuotations },
  { id: 'products',   icon: 'fa-box-open',             render: renderProducts,   mobileBottom: true },
  { id: 'bom',        icon: 'fa-industry',             render: renderBOM },
  { id: 'inventory',  icon: 'fa-warehouse',            render: renderInventory },
  { id: 'purchases',  icon: 'fa-truck-ramp-box',       render: renderPurchases },
  { id: 'returns',    icon: 'fa-rotate-left',          render: renderReturns },
  { id: 'payments',   icon: 'fa-money-bill-transfer',  render: renderPayments,   mobileBottom: true },
  { id: 'expenses',   icon: 'fa-wallet',               render: renderExpenses },
  { id: 'reports',    icon: 'fa-chart-line',           render: renderReports,    mobileBottom: true },
  { id: 'crm',        icon: 'fa-users',                render: renderCRM },
  { id: 'promotions', icon: 'fa-tags',                 render: renderPromotions },
  { id: 'employees',  icon: 'fa-user-shield',          render: renderEmployees },
  { id: 'settings',   icon: 'fa-gear',                 render: renderSettings }
];

let currentRoute = 'dashboard';
let deferredPrompt = null;

window.ERP = {
  currentEmployee: null,
  closeModal: () => Utils.closeModal(),
  reloadHeader: () => initHeaderAndNav(),
  Scanner
};

async function initHeaderAndNav() {
  const settingsList = await DB.getAll('settings');
  const settings = settingsList[0] || {};
  document.getElementById('sidebar-company-name').textContent = settings.companyName || 'SmartBiz ERP';
  document.getElementById('db-mode-badge').textContent = USE_FIREBASE ? 'Firebase Cloud' : 'Local Demo Mode';

  const curSel = document.getElementById('currency-switcher');
  const currencies = settings.currencies || [{ code: 'MMK', symbol: 'Ks', rate: 1 }];
  curSel.innerHTML = currencies.map(c => `<option value="${c.code}">${c.code}</option>`).join('');
  curSel.value = Utils.activeCurrency.code;
  curSel.onchange = () => {
    Utils.activeCurrency = currencies.find(c => c.code === curSel.value) || currencies[0];
    navigate(currentRoute);
  };

  if (window.ERP.currentEmployee) {
    document.getElementById('current-user-label').textContent =
      `${window.ERP.currentEmployee.name} (${window.ERP.currentEmployee.tier})`;
  }
  document.getElementById('lang-label').textContent = i18n.lang === 'my' ? 'EN' : 'မြန်မာ';
  renderNavs();
}

function canAccess(routeId) {
  const emp = window.ERP.currentEmployee;
  if (!emp) return false;
  return emp.permissions.includes('all') || emp.permissions.includes(routeId);
}

function renderNavs() {
  const allowed = ROUTES.filter(r => canAccess(r.id));
  const navHTML = allowed.map(r => `
    <div data-route="${r.id}" class="nav-item ${currentRoute === r.id ? 'active' : ''}">
      <i class="fa-solid ${r.icon} w-5 text-center"></i>
      <span>${i18n.t(r.id)}</span>
    </div>
  `).join('');

  document.getElementById('desktop-nav').innerHTML = navHTML;
  document.getElementById('mobile-drawer-nav').innerHTML = navHTML;

  document.getElementById('mobile-bottom-nav').innerHTML = allowed.filter(r => r.mobileBottom).slice(0, 5).map(r => `
    <button data-route="${r.id}" class="flex flex-col items-center gap-0.5 ${currentRoute === r.id ? 'text-blue-600 font-bold' : 'text-slate-500'}">
      <i class="fa-solid ${r.icon} text-base"></i>
      <span class="text-[10px]">${i18n.t(r.id).split(' ')[0]}</span>
    </button>
  `).join('');

  document.querySelectorAll('[data-route]').forEach(el => {
    el.onclick = () => {
      document.getElementById('mobile-drawer').classList.add('hidden');
      navigate(el.dataset.route);
    };
  });
}

async function navigate(routeId) {
  if (!canAccess(routeId)) return Utils.toast('Permission denied for your employee tier', 'error');
  currentRoute = routeId;
  const route = ROUTES.find(r => r.id === routeId) || ROUTES[0];
  document.getElementById('page-title').textContent = i18n.t(route.id);
  renderNavs();
  const main = document.getElementById('main-content');
  main.innerHTML = `<div class="p-8 text-center text-slate-400">Loading...</div>`;
  await route.render(main);
}

// Global UI Events
document.getElementById('lang-toggle').onclick = () => {
  i18n.toggle();
  document.getElementById('lang-label').textContent = i18n.lang === 'my' ? 'EN' : 'မြန်မာ';
  renderNavs();
  navigate(currentRoute);
};
document.getElementById('modal-close').onclick = () => Utils.closeModal();
document.getElementById('scanner-close').onclick = () => Scanner.close();
document.getElementById('mobile-menu-btn').onclick = () => document.getElementById('mobile-drawer').classList.remove('hidden');
document.getElementById('mobile-drawer-close').onclick = () => document.getElementById('mobile-drawer').classList.add('hidden');
document.getElementById('mobile-drawer-backdrop').onclick = () => document.getElementById('mobile-drawer').classList.add('hidden');
document.getElementById('btn-logout').onclick = () => Auth.logout();
document.getElementById('mobile-logout-btn').onclick = () => Auth.logout();

// PWA Registration
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const btn = document.getElementById('btn-install-pwa');
  btn.classList.remove('hidden');
  btn.onclick = async () => {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    btn.classList.add('hidden');
  };
});

// Boot via Auth Gate
Auth.init(async (employee) => {
  window.ERP.currentEmployee = employee;
  await initHeaderAndNav();
  navigate('dashboard');
});
