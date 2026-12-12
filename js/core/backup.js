import { DB } from './db.js';
import { Utils } from './utils.js';
import { Audit } from './audit.js';

const COLLECTIONS = [
  'settings', 'warehouses', 'products', 'customerTiers', 'customers',
  'suppliers', 'promotions', 'employees', 'sales', 'purchases',
  'quotations', 'returns', 'productions', 'transfers', 'payments',
  'expenses', 'auditLogs'
];

export const BackupTool = {
  async exportAllJSON() {
    const snapshot = { exportedAt: new Date().toISOString(), version: '3.0', data: {} };
    for (const col of COLLECTIONS) {
      snapshot.data[col] = await DB.getAll(col);
    }
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SmartBiz_ERP_Backup_${Utils.today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    await Audit.log('BACKUP_EXPORT', 'settings', 'Exported full JSON database backup');
    Utils.toast('Full backup downloaded!');
  },

  importAllJSON(file, onComplete) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed.data || typeof parsed.data !== 'object') {
          return Utils.toast('Invalid backup file format', 'error');
        }
        for (const col of Object.keys(parsed.data)) {
          const items = parsed.data[col] || [];
          for (const item of items) {
            await DB.save(col, item);
          }
        }
        await Audit.log('BACKUP_RESTORE', 'settings', `Restored backup from ${parsed.exportedAt || 'file'}`);
        Utils.toast('Database restored successfully!');
        if (onComplete) onComplete();
      } catch (err) {
        Utils.toast('Failed to parse backup JSON', 'error');
      }
    };
    reader.readAsText(file);
  }
};
