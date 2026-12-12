import { USE_FIREBASE, firestore } from '../config/firebase-config.js';
import {
  collection, getDocs, doc, setDoc, deleteDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DEFAULT_DATA = {
  settings: [{
    id: 'main',
    companyName: 'Golden Yangon Trading Co., Ltd',
    phone: '09-799001122',
    address: 'No. 123, Pyay Road, Yangon, Myanmar',
    taxRate: 5,
    baseCurrency: 'MMK',
    currencies: [
      { code: 'MMK', symbol: 'Ks', rate: 1 },
      { code: 'USD', symbol: '$', rate: 4500 },
      { code: 'THB', symbol: '฿', rate: 130 }
    ],
    printLayout: 'thermal',
    printHeader: 'Thank you for shopping with us!',
    printFooter: 'Goods sold are not returnable without receipt.',
    showLogoOnPrint: true,
    logoUrl: ''
  }],
  warehouses: [
    { id: 'wh_ygn', name: 'Yangon Main Warehouse', location: 'Hlaing Tharyar, Yangon' },
    { id: 'wh_shop', name: 'Downtown Retail Shop', location: 'Pabedan, Yangon' },
    { id: 'wh_mdy', name: 'Mandalay Branch', location: 'Chanayethazan, Mandalay' }
  ],
  products: [
    {
      id: 'p1', sku: 'RAW-COF', barcode: '8851001001', name: 'Roasted Coffee Beans (1kg)',
      category: 'Raw Material', type: 'standard', unit: 'kg', cost: 25000, price: 35000, minStock: 10,
      tierPrices: { ct_slv: 33500, ct_gld: 31500, ct_vip: 29500 },
      stock: { wh_ygn: 50, wh_shop: 12, wh_mdy: 20 }, bom: [], laborCost: 0
    },
    {
      id: 'p2', sku: 'RAW-MLK', barcode: '8851001002', name: 'Condensed Milk (Can)',
      category: 'Raw Material', type: 'standard', unit: 'can', cost: 2500, price: 3500, minStock: 20,
      tierPrices: { ct_vip: 3000 },
      stock: { wh_ygn: 100, wh_shop: 30, wh_mdy: 40 }, bom: [], laborCost: 0
    },
    {
      id: 'p3', sku: 'FIN-BOX', barcode: '8851001003', name: 'Premium Coffee Gift Box (BOM)',
      category: 'Finished Good', type: 'bom', unit: 'box', cost: 32000, price: 48000, minStock: 5,
      tierPrices: { ct_gld: 44000, ct_vip: 41000 },
      stock: { wh_ygn: 8, wh_shop: 4, wh_mdy: 2 },
      bom: [{ productId: 'p1', qty: 1 }, { productId: 'p2', qty: 2 }],
      laborCost: 2000
    }
  ],
  customerTiers: [
    { id: 'ct_reg', name: 'Regular', discountPct: 0, minSpend: 0 },
    { id: 'ct_slv', name: 'Silver', discountPct: 5, minSpend: 500000 },
    { id: 'ct_gld', name: 'Gold', discountPct: 10, minSpend: 2000000 },
    { id: 'ct_vip', name: 'VIP Wholesale', discountPct: 15, minSpend: 5000000 }
  ],
  customers: [
    { id: 'c1', name: 'Walk-in Customer', phone: '-', tierId: 'ct_reg', totalSpent: 0 },
    { id: 'c2', name: 'U Kyaw Min (Shwe Cafe)', phone: '09-5123456', tierId: 'ct_gld', totalSpent: 2500000 },
    { id: 'c3', name: 'Daw Su Su (Mandalay Mart)', phone: '09-4432100', tierId: 'ct_vip', totalSpent: 6200000 }
  ],
  suppliers: [
    { id: 's1', name: 'Shan Highland Coffee Co.', phone: '09-2011223', address: 'Pyin Oo Lwin' },
    { id: 's2', name: 'Asia Dairy Imports', phone: '09-7788990', address: 'Yangon Port' }
  ],
  promotions: [
    { id: 'pr1', code: 'NEWYEAR10', name: 'New Year Special 10% Off', type: 'percent', value: 10, minSpend: 30000, active: true, startDate: '2026-01-01', endDate: '2026-12-31' },
    { id: 'pr2', code: 'SAVE5000', name: 'Instant 5,000 Ks Off', type: 'fixed', value: 5000, minSpend: 50000, active: true, startDate: '2026-01-01', endDate: '2026-12-31' }
  ],
  employees: [
    { id: 'e1', email: 'admin@smartbiz.com', name: 'Mg Mg (Owner)', tier: 'Owner / Admin', commissionPct: 0, permissions: ['all'] },
    { id: 'e2', email: 'manager@smartbiz.com', name: 'Ma Hla (Manager)', tier: 'Manager', commissionPct: 2, permissions: ['dashboard','products','bom','inventory','quotations','sales','purchases','returns','payments','expenses','reports','crm','promotions'] },
    { id: 'e3', email: 'cashier@smartbiz.com', name: 'Ko Aung (Cashier)', tier: 'Sales Staff', commissionPct: 3.5, permissions: ['dashboard','quotations','sales','returns','crm','payments'] },
    { id: 'e4', email: 'store@smartbiz.com', name: 'Ko Zaw (Storekeeper)', tier: 'Warehouse Staff', commissionPct: 1, permissions: ['dashboard','products','bom','inventory','purchases','returns'] }
  ],
  sales: [],
  purchases: [],
  quotations: [],
  returns: [],
  productions: [],
  transfers: [],
  payments: [],
  expenses: [],
  auditLogs: []
};

export const DB = {
  async getAll(colName) {
    if (USE_FIREBASE) {
      const snap = await getDocs(collection(firestore, colName));
      return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    }
    const key = `erp_col_${colName}`;
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify(DEFAULT_DATA[colName] || []));
    }
    return JSON.parse(localStorage.getItem(key));
  },

  async save(colName, item) {
    if (!item.id) item.id = `${colName.slice(0, 3)}_${Date.now()}_${Math.floor(Math.random()*1000)}`;
    if (USE_FIREBASE) {
      await setDoc(doc(firestore, colName, item.id), item, { merge: true });
      return item;
    }
    const list = await this.getAll(colName);
    const idx = list.findIndex(x => x.id === item.id);
    if (idx >= 0) list[idx] = item; else list.push(item);
    localStorage.setItem(`erp_col_${colName}`, JSON.stringify(list));
    return item;
  },

  async remove(colName, id) {
    if (USE_FIREBASE) {
      await deleteDoc(doc(firestore, colName, id));
      return;
    }
    const list = (await this.getAll(colName)).filter(x => x.id !== id);
    localStorage.setItem(`erp_col_${colName}`, JSON.stringify(list));
  }
};