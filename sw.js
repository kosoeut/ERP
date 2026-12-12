const CACHE_NAME = 'smartbiz-erp-v3';
const ASSETS = [
  './', './index.html', './manifest.json',
  './css/style.css', './css/print.css',
  './js/app.js', './js/config/firebase-config.js',
  './js/core/auth.js', './js/core/audit.js', './js/core/backup.js',
  './js/core/barcode.js', './js/core/db.js', './js/core/excel.js',
  './js/core/i18n.js', './js/core/scanner.js', './js/core/utils.js',
  './js/modules/dashboard.js', './js/modules/products.js', './js/modules/bom.js',
  './js/modules/inventory.js', './js/modules/quotations.js', './js/modules/sales.js',
  './js/modules/purchases.js', './js/modules/returns.js', './js/modules/payments.js',
  './js/modules/expenses.js', './js/modules/reports.js', './js/modules/crm.js',
  './js/modules/promotions.js', './js/modules/employees.js', './js/modules/settings.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});