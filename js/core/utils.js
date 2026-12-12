export const Utils = {
  activeCurrency: { code: 'MMK', symbol: 'Ks', rate: 1 },

  formatMoney(amountInBase) {
    const val = (Number(amountInBase) || 0) / (this.activeCurrency.rate || 1);
    const formatted = val.toLocaleString('en-US', {
      minimumFractionDigits: this.activeCurrency.code === 'MMK' ? 0 : 2,
      maximumFractionDigits: this.activeCurrency.code === 'MMK' ? 0 : 2
    });
    return this.activeCurrency.code === 'MMK'
      ? `${formatted} ${this.activeCurrency.symbol}`
      : `${this.activeCurrency.symbol}${formatted}`;
  },

  today() {
    return new Date().toISOString().split('T')[0];
  },

  genDocNo(prefix) {
    const d = new Date();
    const stamp = `${d.getFullYear().toString().slice(-2)}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
    return `${prefix}-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`;
  },

  toast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const colors = {
      success: 'bg-emerald-600 text-white',
      error: 'bg-rose-600 text-white',
      info: 'bg-blue-600 text-white'
    };
    const el = document.createElement('div');
    el.className = `${colors[type] || colors.info} px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium transition-opacity`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 2800);
  },

  openModal(title, htmlContent) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = htmlContent;
    const modal = document.getElementById('app-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  },

  closeModal() {
    const modal = document.getElementById('app-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
};