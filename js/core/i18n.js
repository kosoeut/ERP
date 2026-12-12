const translations = {
  en: {
    dashboard: "Dashboard", products: "Products & Price List", bom: "BOM & Production",
    inventory: "Inventory & Warehouses", quotations: "Quotations", sales: "Sales & POS",
    purchases: "Purchases", returns: "Sales/Purchase Returns", payments: "Payments (A/R & A/P)",
    expenses: "Operating Expenses", reports: "P&L & Reports", crm: "Customers & Suppliers",
    promotions: "Promotions", employees: "Employee Tiers", settings: "Settings",
    install_app: "Install App", add_new: "Add New", save: "Save", cancel: "Cancel",
    delete: "Delete", edit: "Edit", print: "Print", export_excel: "Export Excel",
    import_excel: "Import Excel", total_sales: "Total Sales", total_purchases: "Total Purchases",
    total_products: "Total Products", low_stock: "Low Stock Alerts", warehouse: "Warehouse",
    customer: "Customer", supplier: "Supplier", tier: "Tier", discount: "Discount",
    subtotal: "Subtotal", total: "Grand Total", payment_method: "Payment Method",
    status: "Status", actions: "Actions", stock: "Stock", transfer: "Stock Transfer",
    produce_bom: "Produce BOM", sku: "SKU", name: "Name", price: "Price", cost: "Cost",
    qty: "Qty", promo_code: "Promo Campaign", company_setup: "Company Setup",
    print_settings: "Print Layout Settings", currencies: "Currencies & Rates",
    receivable: "Receivable", payable: "Payable", gross_profit: "Gross Profit",
    net_profit: "Net Profit", scan_barcode: "Scan Barcode", backup_restore: "Backup & Restore",
    print_label: "Barcode Label"
  },
  my: {
    dashboard: "ပင်မစာမျက်နှာ", products: "ကုန်ပစ္စည်းနှင့် ဈေးနှုန်းစာရင်း", bom: "BOM နှင့် ကုန်ထုတ်လုပ်မှု",
    inventory: "ကုန်လက်ကျန်နှင့် ဂိုဒေါင်", quotations: "ဈေးနှုန်းကမ်းလှမ်းလွှာ", sales: "အရောင်း (POS)",
    purchases: "အဝယ်စာရင်း", returns: "ကုန်ပြန်သွင်း / ပြန်ပို့", payments: "ငွေစာရင်း (A/R & A/P)",
    expenses: "အထွေထွေအသုံးစရိတ်", reports: "အရှုံးအမြတ်နှင့် အစီရင်ခံစာ", crm: "ဖောက်သည်နှင့် ကုန်ပေးသွင်းသူ",
    promotions: "ပရိုမိုးရှင်းများ", employees: "ဝန်ထမ်းအဆင့်များ", settings: "ဆက်တင်များ",
    install_app: "App ထည့်သွင်းရန်", add_new: "အသစ်ထည့်ရန်", save: "သိမ်းမည်", cancel: "ပယ်ဖျက်မည်",
    delete: "ဖျက်မည်", edit: "ပြင်မည်", print: "ပရင့်ထုတ်မည်", export_excel: "Excel ထုတ်မည်",
    import_excel: "Excel သွင်းမည်", total_sales: "စုစုပေါင်း အရောင်း", total_purchases: "စုစုပေါင်း အဝယ်",
    total_products: "ကုန်ပစ္စည်းအမျိုးအစား", low_stock: "လက်ကျန်နည်းနေသော ပစ္စည်း", warehouse: "ဂိုဒေါင် / ဆိုင်ခွဲ",
    customer: "ဖောက်သည်", supplier: "ကုန်ပေးသွင်းသူ", tier: "အဆင့် (Tier)", discount: "လျှော့ဈေး",
    subtotal: "စုစုပေါင်းတန်ဖိုး", total: "ကျသင့်ငွေ", payment_method: "ငွေပေးချေမှု",
    status: "အခြေအနေ", actions: "လုပ်ဆောင်ချက်", stock: "လက်ကျန်", transfer: "ဂိုဒေါင်ပြောင်းရွှေ့ရန်",
    produce_bom: "BOM ထုတ်လုပ်မည်", sku: "ကုဒ် (SKU)", name: "အမည်", price: "ရောင်းဈေး", cost: "အရင်းဈေး",
    qty: "အရေအတွက်", promo_code: "ပရိုမိုးရှင်း", company_setup: "ကုမ္ပဏီ အချက်အလက်",
    print_settings: "ပရင့်ပုံစံ ဆက်တင်", currencies: "ငွေကြေးနှင့် လဲလှယ်နှုန်း",
    receivable: "ရရန်ရှိအကြွေး", payable: "ပေးရန်ရှိအကြွေး", gross_profit: "ကုန်သွယ်မှုအမြတ် (Gross)",
    net_profit: "အသားတင်အမြတ် (Net)", scan_barcode: "Barcode ဖတ်မည်", backup_restore: "Backup & Restore",
    print_label: "Barcode စတစ်ကာ"
  }
};

export const i18n = {
  lang: localStorage.getItem('erp_lang') || 'my',
  t(key) { return translations[this.lang]?.[key] || translations.en[key] || key; },
  toggle() {
    this.lang = this.lang === 'en' ? 'my' : 'en';
    localStorage.setItem('erp_lang', this.lang);
    return this.lang;
  }
};