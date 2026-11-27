export type TransactionType = 'expense' | 'income' | 'transfer';

export interface Category {
  id: string;
  name: string;
  type: 'expense' | 'income';
  icon: string;
  color: string;
  isDefault?: boolean;
}

export type AccountType = 'cash' | 'bank' | 'upi' | 'savings' | 'card' | 'other';

export interface Account {
  id: string;
  name: string;
  accountType: AccountType;
  openingBalancePaise: number;
  color: string;
  icon: string;
}

export interface Transaction {
  id: string;
  transactionType: TransactionType;
  amountPaise: number;
  title: string;
  categoryId?: string;
  accountId?: string;
  toAccountId?: string;
  transactionDate: string; // YYYY-MM-DD
  notes?: string;
  person?: string;
  createdAt: number;
  updatedAt: number;
}

export type PendingDirection = 'payable' | 'receivable';
export type PendingStatus = 'pending' | 'partially_paid' | 'completed';

export interface PendingItem {
  id: string;
  personName: string;
  contactInfo?: string;
  direction: PendingDirection;
  originalAmountPaise: number;
  remainingAmountPaise: number;
  description: string;
  createdDate: string;
  dueDate?: string;
  status: PendingStatus;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PendingPaymentHistory {
  id: string;
  pendingItemId: string;
  amountPaise: number;
  paymentDate: string;
  transactionId?: string;
  notes?: string;
  createdAt: number;
}

export interface MonthlyBudget {
  id: string;
  month: number;
  year: number;
  totalBudgetPaise: number;
  createdAt: number;
}
