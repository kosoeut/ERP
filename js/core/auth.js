import { USE_FIREBASE, auth } from '../config/firebase-config.js';
import {
  signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { DB } from './db.js';
import { Utils } from './utils.js';
import { Audit } from './audit.js';

export const Auth = {
  async resolveEmployeeByEmail(email) {
    const employees = await DB.getAll('employees');
    const matched = employees.find(e => (e.email || '').toLowerCase() === (email || '').toLowerCase());
    if (matched) return matched;
    // Firebase Auth ဝင်ထားသော်လည်း Employee စာရင်းထဲ မရှိသေးပါက Default Admin ပေးထားမည်
    return employees[0] || { id: 'e_admin', name: email || 'Admin', email, tier: 'Owner / Admin', commissionPct: 0, permissions: ['all'] };
  },

  init(onReady) {
    const screen = document.getElementById('auth-screen');
    const form = document.getElementById('login-form');
    const demoBox = document.getElementById('demo-login-hint');
    const resetBtn = document.getElementById('btn-reset-pw');

    if (!USE_FIREBASE && demoBox) demoBox.classList.remove('hidden');

    form.onsubmit = async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;

      if (USE_FIREBASE) {
        try {
          const cred = await signInWithEmailAndPassword(auth, email, password);
          const emp = await this.resolveEmployeeByEmail(cred.user.email);
          screen.classList.add('hidden');
          await Audit.log('LOGIN', 'auth', `Signed in as ${emp.email}`);
          onReady(emp);
        } catch (err) {
          Utils.toast(`Login failed: ${err.message}`, 'error');
        }
      } else {
        // Offline / Demo Mode Login (Default PIN/Pass: 123456)
        if (password.length < 4) return Utils.toast('Password must be at least 4 characters', 'error');
        const emp = await this.resolveEmployeeByEmail(email);
        localStorage.setItem('erp_demo_session', JSON.stringify(emp));
        screen.classList.add('hidden');
        onReady(emp);
      }
    };

    if (resetBtn) {
      resetBtn.onclick = async () => {
        const email = document.getElementById('login-email').value.trim();
        if (!email) return Utils.toast('Enter your email first', 'info');
        if (!USE_FIREBASE) return Utils.toast('Demo mode: use any email + password 123456', 'info');
        try {
          await sendPasswordResetEmail(auth, email);
          Utils.toast('Password reset email sent!');
        } catch (err) {
          Utils.toast(err.message, 'error');
        }
      };
    }

    if (USE_FIREBASE) {
      onAuthStateChanged(auth, async (user) => {
        if (user) {
          const emp = await this.resolveEmployeeByEmail(user.email);
          screen.classList.add('hidden');
          onReady(emp);
        } else {
          screen.classList.remove('hidden');
        }
      });
    } else {
      const saved = localStorage.getItem('erp_demo_session');
      if (saved) {
        screen.classList.add('hidden');
        onReady(JSON.parse(saved));
      } else {
        screen.classList.remove('hidden');
      }
    }
  },

  async logout() {
    await Audit.log('LOGOUT', 'auth', 'User logged out');
    if (USE_FIREBASE) {
      await signOut(auth);
    } else {
      localStorage.removeItem('erp_demo_session');
    }
    document.getElementById('auth-screen').classList.remove('hidden');
    Utils.toast('Signed out');
  }
};