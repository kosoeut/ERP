import { Utils } from './utils.js';

export const ExcelTool = {
  exportJSON(data, filename = 'export.xlsx', sheetName = 'Data') {
    if (!window.XLSX) return Utils.toast('SheetJS library not loaded', 'error');
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, filename);
    Utils.toast(`Exported ${filename}`);
  },

  importFile(file, callback) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const wb = XLSX.read(data, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet);
        callback(rows);
        Utils.toast(`Imported ${rows.length} rows successfully!`);
      } catch (err) {
        Utils.toast('Invalid Excel/CSV file', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  }
};