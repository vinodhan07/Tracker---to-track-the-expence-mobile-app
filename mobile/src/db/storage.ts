import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { ApiClient, getAuthToken, setAuthToken } from '../services/api';
import type { 
  Category, 
  Account, 
  Transaction, 
  PendingItem, 
  PendingPaymentHistory, 
  MonthlyBudget 
} from '../types';

const STORAGE_KEYS = {
  CATEGORIES: '@mymoney_categories',
  ACCOUNTS: '@mymoney_accounts',
  TRANSACTIONS: '@mymoney_transactions',
  PENDING_ITEMS: '@mymoney_pending_items',
  PENDING_PAYMENTS: '@mymoney_pending_payments',
  BUDGETS: '@mymoney_budgets',
  USER: '@mymoney_user',
};

export interface LocalUser {
  id?: string;
  email?: string;
  name: string;
  emailVerified?: boolean;
  pin?: string;
  loggedInAt: number;
}

// Global simple pub/sub listener for cross-screen reactivity
type Listener = () => void;
const listeners = new Set<Listener>();

let pushTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleCloudPush() {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    void StorageService.syncPushToCloud();
  }, 500);
}

export function notifyStoreChange() {
  listeners.forEach(fn => fn());
}

export function useStoreSubscription() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const listener = () => setTick(t => t + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
}

// Storage Operations
export const StorageService = {
  async init() {
    try {
      const categoriesRaw = await AsyncStorage.getItem(STORAGE_KEYS.CATEGORIES);
      if (!categoriesRaw) {
        const defaultCategories: Category[] = [
          { id: 'cat-food', name: 'Food & Dining', type: 'expense', icon: 'restaurant', color: '#f97316', isDefault: true },
          { id: 'cat-transport', name: 'Travel & Transport', type: 'expense', icon: 'car', color: '#3b82f6', isDefault: true },
          { id: 'cat-shopping', name: 'Shopping', type: 'expense', icon: 'cart', color: '#ec4899', isDefault: true },
          { id: 'cat-college', name: 'College & Education', type: 'expense', icon: 'school', color: '#8b5cf6', isDefault: true },
          { id: 'cat-recharge', name: 'Recharge & Mobile', type: 'expense', icon: 'phone-portrait', color: '#06b6d4', isDefault: true },
          { id: 'cat-bills', name: 'Bills & Utilities', type: 'expense', icon: 'receipt', color: '#eab308', isDefault: true },
          { id: 'cat-other-exp', name: 'Other Expense', type: 'expense', icon: 'ellipsis-horizontal-circle', color: '#64748b', isDefault: true },
          { id: 'cat-salary', name: 'Salary', type: 'income', icon: 'briefcase', color: '#10b981', isDefault: true },
          { id: 'cat-pocket-money', name: 'Pocket Money', type: 'income', icon: 'wallet', color: '#14b8a6', isDefault: true },
          { id: 'cat-freelance', name: 'Freelancing', type: 'income', icon: 'laptop', color: '#0284c7', isDefault: true },
          { id: 'cat-received-friend', name: 'Received from Friend', type: 'income', icon: 'person-add', color: '#84cc16', isDefault: true },
          { id: 'cat-other-inc', name: 'Other Income', type: 'income', icon: 'add-circle', color: '#64748b', isDefault: true },
        ];
        await AsyncStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(defaultCategories));
      }

      const accountsRaw = await AsyncStorage.getItem(STORAGE_KEYS.ACCOUNTS);
      if (!accountsRaw) {
        const defaultAccounts: Account[] = [
          { id: 'acc-cash', name: 'Cash', accountType: 'cash', openingBalancePaise: 200000, color: '#10b981', icon: 'wallet' },
          { id: 'acc-bank', name: 'Bank Account', accountType: 'bank', openingBalancePaise: 1500000, color: '#3b82f6', icon: 'business' },
          { id: 'acc-upi', name: 'UPI', accountType: 'upi', openingBalancePaise: 300000, color: '#8b5cf6', icon: 'phone-portrait' },
          { id: 'acc-savings', name: 'Savings', accountType: 'savings', openingBalancePaise: 1000000, color: '#f59e0b', icon: 'card' },
        ];
        await AsyncStorage.setItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(defaultAccounts));
      }

      const pendingRaw = await AsyncStorage.getItem(STORAGE_KEYS.PENDING_ITEMS);
      if (!pendingRaw) {
        await AsyncStorage.setItem(STORAGE_KEYS.PENDING_ITEMS, JSON.stringify([]));
      }
    } catch (e) {
      console.error('Failed to init storage', e);
    }
  },

  async getUser(): Promise<LocalUser | null> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.USER);
    return raw ? (JSON.parse(raw) as LocalUser) : null;
  },
  async saveUser(user: LocalUser) {
    await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    notifyStoreChange();
  },
  async logoutUser() {
    await setAuthToken(null);
    await AsyncStorage.removeItem(STORAGE_KEYS.USER);
    notifyStoreChange();
  },

  async syncPushToCloud(): Promise<boolean> {
    const token = await getAuthToken();
    if (!token) return false;
    try {
      const [categories, transactions, pendingItems, pendingPayments] = await Promise.all([
        this.getCategories(),
        this.getTransactions(),
        this.getPendingItems(),
        this.getPendingPayments(),
      ]);
      await ApiClient.pushSync({ categories, transactions, pendingItems, pendingPayments });
      return true;
    } catch (err) {
      console.warn('Cloud push failed (will retry on next sync):', err);
      return false;
    }
  },

  async syncPullFromCloud(): Promise<boolean> {
    const token = await getAuthToken();
    if (!token) return false;
    try {
      const remote = await ApiClient.pullSync();
      const hasRemoteData =
        remote.transactions.length > 0 ||
        remote.pendingItems.length > 0 ||
        remote.categories.length > 0;

      if (hasRemoteData) {
        if (remote.categories.length > 0) {
          await AsyncStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(remote.categories));
        }
        await AsyncStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(remote.transactions));
        await AsyncStorage.setItem(STORAGE_KEYS.PENDING_ITEMS, JSON.stringify(remote.pendingItems));
        await AsyncStorage.setItem(STORAGE_KEYS.PENDING_PAYMENTS, JSON.stringify(remote.pendingPayments));
        notifyStoreChange();
      } else {
        // Cloud is empty for this new account; push any local categories/entries up
        await this.syncPushToCloud();
      }
      return true;
    } catch (err) {
      console.warn('Cloud pull failed:', err);
      return false;
    }
  },

  // Categories
  async getCategories(): Promise<Category[]> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.CATEGORIES);
    return raw ? JSON.parse(raw) : [];
  },
  async saveCategories(items: Category[]) {
    await AsyncStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(items));
    notifyStoreChange();
    scheduleCloudPush();
  },

  // Accounts
  async getAccounts(): Promise<Account[]> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.ACCOUNTS);
    return raw ? JSON.parse(raw) : [];
  },
  async saveAccounts(items: Account[]) {
    await AsyncStorage.setItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(items));
    notifyStoreChange();
  },

  // Transactions
  async getTransactions(): Promise<Transaction[]> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
    return raw ? JSON.parse(raw) : [];
  },
  async addTransaction(tx: Transaction) {
    const all = await this.getTransactions();
    all.unshift(tx);
    await AsyncStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(all));
    notifyStoreChange();
    scheduleCloudPush();
  },
  async updateTransaction(tx: Transaction) {
    const all = await this.getTransactions();
    const idx = all.findIndex(t => t.id === tx.id);
    if (idx !== -1) {
      all[idx] = tx;
      await AsyncStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(all));
      notifyStoreChange();
      scheduleCloudPush();
    }
  },
  async deleteTransaction(id: string) {
    const all = await this.getTransactions();
    const filtered = all.filter(t => t.id !== id);
    await AsyncStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(filtered));
    notifyStoreChange();
    scheduleCloudPush();
  },

  // Pending Items
  async getPendingItems(): Promise<PendingItem[]> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.PENDING_ITEMS);
    return raw ? JSON.parse(raw) : [];
  },
  async addPendingItem(item: PendingItem) {
    const all = await this.getPendingItems();
    all.unshift(item);
    await AsyncStorage.setItem(STORAGE_KEYS.PENDING_ITEMS, JSON.stringify(all));
    notifyStoreChange();
    scheduleCloudPush();
  },
  async updatePendingItem(item: PendingItem) {
    const all = await this.getPendingItems();
    const idx = all.findIndex(i => i.id === item.id);
    if (idx !== -1) {
      all[idx] = item;
      await AsyncStorage.setItem(STORAGE_KEYS.PENDING_ITEMS, JSON.stringify(all));
      notifyStoreChange();
      scheduleCloudPush();
    }
  },
  async deletePendingItem(id: string) {
    const all = await this.getPendingItems();
    const filtered = all.filter(i => i.id !== id);
    await AsyncStorage.setItem(STORAGE_KEYS.PENDING_ITEMS, JSON.stringify(filtered));
    notifyStoreChange();
    scheduleCloudPush();
  },

  // Pending Payment History
  async getPendingPayments(): Promise<PendingPaymentHistory[]> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.PENDING_PAYMENTS);
    return raw ? JSON.parse(raw) : [];
  },
  async addPendingPayment(payment: PendingPaymentHistory) {
    const all = await this.getPendingPayments();
    all.unshift(payment);
    await AsyncStorage.setItem(STORAGE_KEYS.PENDING_PAYMENTS, JSON.stringify(all));
    notifyStoreChange();
    scheduleCloudPush();
  },

  async clearPendingItems() {
    await AsyncStorage.setItem(STORAGE_KEYS.PENDING_ITEMS, JSON.stringify([]));
    await AsyncStorage.setItem(STORAGE_KEYS.PENDING_PAYMENTS, JSON.stringify([]));
    notifyStoreChange();
    scheduleCloudPush();
  },

  // Budgets
  async getBudgets(): Promise<MonthlyBudget[]> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.BUDGETS);
    return raw ? JSON.parse(raw) : [];
  },
  async setBudget(budget: MonthlyBudget) {
    const all = await this.getBudgets();
    const idx = all.findIndex(b => b.month === budget.month && b.year === budget.year);
    if (idx !== -1) {
      all[idx] = budget;
    } else {
      all.push(budget);
    }
    await AsyncStorage.setItem(STORAGE_KEYS.BUDGETS, JSON.stringify(all));
    notifyStoreChange();
  },

  // Danger: Reset all
  async clearAll() {
    await AsyncStorage.multiRemove([
      STORAGE_KEYS.TRANSACTIONS,
      STORAGE_KEYS.PENDING_ITEMS,
      STORAGE_KEYS.PENDING_PAYMENTS,
      STORAGE_KEYS.BUDGETS,
    ]);
    notifyStoreChange();
    scheduleCloudPush();
  }
};

// Auto-run init only on client / native runtime (not during Node SSR bundling)
if (typeof window !== 'undefined' || (typeof navigator !== 'undefined' && navigator.product === 'ReactNative')) {
  StorageService.init().catch(console.error);
}
