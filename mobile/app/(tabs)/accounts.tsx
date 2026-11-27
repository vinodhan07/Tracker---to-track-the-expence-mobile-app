import React, { useState, useEffect, useMemo } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  ScrollView, 
  TouchableOpacity, 
  Modal, 
  TextInput, 
  Alert 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StorageService, useStoreSubscription } from '../../src/db/storage';
import type { Account, Transaction } from '../../src/types';
import { formatINR, toPaise, getTodayString } from '../../src/lib/currency';

export default function AccountsScreen() {
  useStoreSubscription();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  // Transfer Modal state
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [fromAccId, setFromAccId] = useState('');
  const [toAccId, setToAccId] = useState('');
  const [transferAmountStr, setTransferAmountStr] = useState('');
  const [transferNotes, setTransferNotes] = useState('');

  // Add Account Modal state
  const [isAddAccModalOpen, setIsAddAccModalOpen] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [newAccOpeningStr, setNewAccOpeningStr] = useState('');

  useEffect(() => {
    async function load() {
      const allAcc = await StorageService.getAccounts();
      const allTx = await StorageService.getTransactions();
      setAccounts(allAcc);
      setTransactions(allTx);
      if (allAcc.length >= 2) {
        setFromAccId(allAcc[0].id);
        setToAccId(allAcc[1].id);
      }
    }
    load();
  }, []);

  // Compute live balance for every account
  const accountBalances = useMemo(() => {
    const map = new Map<string, number>();
    accounts.forEach(a => map.set(a.id, a.openingBalancePaise));

    transactions.forEach(t => {
      if (t.transactionType === 'income' && t.accountId) {
        map.set(t.accountId, (map.get(t.accountId) || 0) + t.amountPaise);
      } else if (t.transactionType === 'expense' && t.accountId) {
        map.set(t.accountId, (map.get(t.accountId) || 0) - t.amountPaise);
      } else if (t.transactionType === 'transfer') {
        if (t.accountId) map.set(t.accountId, (map.get(t.accountId) || 0) - t.amountPaise);
        if (t.toAccountId) map.set(t.toAccountId, (map.get(t.toAccountId) || 0) + t.amountPaise);
      }
    });
    return map;
  }, [accounts, transactions]);

  const totalNetWorth = useMemo(() => {
    let sum = 0;
    accountBalances.forEach(v => sum += v);
    return sum;
  }, [accountBalances]);

  const handleTransfer = async () => {
    const paise = toPaise(transferAmountStr);
    if (paise <= 0) {
      Alert.alert('Error', 'Please enter a valid amount');
      return;
    }
    if (fromAccId === toAccId) {
      Alert.alert('Error', 'Source and target account must be different');
      return;
    }

    const fromAcc = accounts.find(a => a.id === fromAccId);
    const toAcc = accounts.find(a => a.id === toAccId);

    const tx: Transaction = {
      id: 'tx-trans-' + Date.now(),
      transactionType: 'transfer',
      amountPaise: paise,
      title: `Transfer: ${fromAcc?.name} → ${toAcc?.name}`,
      accountId: fromAccId,
      toAccountId: toAccId,
      transactionDate: getTodayString(),
      notes: transferNotes || undefined,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    await StorageService.addTransaction(tx);
    setIsTransferModalOpen(false);
    setTransferAmountStr('');
    setTransferNotes('');
  };

  const handleAddAccount = async () => {
    if (!newAccName.trim()) {
      Alert.alert('Error', 'Account name is required');
      return;
    }

    const newAcc: Account = {
      id: 'acc-' + Date.now(),
      name: newAccName.trim(),
      accountType: 'bank',
      openingBalancePaise: toPaise(newAccOpeningStr || '0'),
      color: '#3b82f6',
      icon: 'business',
    };

    const updated = [...accounts, newAcc];
    await StorageService.saveAccounts(updated);
    setAccounts(updated);
    setIsAddAccModalOpen(false);
    setNewAccName('');
    setNewAccOpeningStr('');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Total Net Worth Banner */}
      <View style={styles.netWorthCard}>
        <View style={styles.netWorthHeader}>
          <Ionicons name="shield-checkmark" size={16} color="#34d399" />
          <Text style={styles.netWorthLabel}>Total Available Net Worth</Text>
        </View>
        <Text style={styles.netWorthAmount}>{formatINR(totalNetWorth)}</Text>
        <Text style={styles.netWorthSub}>Across {accounts.length} active wallets and bank accounts</Text>
      </View>

      {/* Action Buttons Row */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          onPress={() => setIsTransferModalOpen(true)}
          style={[styles.actionBtn, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}
        >
          <Ionicons name="swap-horizontal" size={18} color="#2563eb" />
          <Text style={[styles.actionBtnText, { color: '#2563eb' }]}>Inter-Wallet Transfer</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setIsAddAccModalOpen(true)}
          style={[styles.actionBtn, { backgroundColor: '#f8fafc', borderColor: '#e2e8f0' }]}
        >
          <Ionicons name="add" size={18} color="#0f172a" />
          <Text style={[styles.actionBtnText, { color: '#0f172a' }]}>Add Account</Text>
        </TouchableOpacity>
      </View>

      {/* Account Cards */}
      <View style={styles.accountList}>
        {accounts.map(acc => {
          const balance = accountBalances.get(acc.id) || 0;
          return (
            <View key={acc.id} style={styles.accCard}>
              <View style={styles.accLeft}>
                <View style={[styles.accIconBox, { backgroundColor: acc.color || '#3b82f6' }]}>
                  <Ionicons name="wallet" size={20} color="#ffffff" />
                </View>
                <View>
                  <Text style={styles.accName}>{acc.name}</Text>
                  <Text style={styles.accInitial}>Opening: {formatINR(acc.openingBalancePaise)}</Text>
                </View>
              </View>
              <Text style={[
                styles.accBalance,
                { color: balance >= 0 ? '#0f172a' : '#ef4444' }
              ]}>
                {formatINR(balance)}
              </Text>
            </View>
          );
        })}
      </View>

      {/* Transfer Modal */}
      <Modal visible={isTransferModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Transfer Money</Text>
              <TouchableOpacity onPress={() => setIsTransferModalOpen(false)}>
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={styles.inputLabel}>Amount (₹)</Text>
              <TextInput
                keyboardType="decimal-pad"
                placeholder="0"
                value={transferAmountStr}
                onChangeText={setTransferAmountStr}
                style={styles.amountInput}
              />

              <Text style={styles.inputLabel}>From Account</Text>
              <View style={styles.pickerRow}>
                {accounts.map(a => (
                  <TouchableOpacity
                    key={a.id}
                    onPress={() => setFromAccId(a.id)}
                    style={[styles.chip, fromAccId === a.id && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, fromAccId === a.id && styles.chipTextActive]}>{a.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>To Account</Text>
              <View style={styles.pickerRow}>
                {accounts.map(a => (
                  <TouchableOpacity
                    key={a.id}
                    onPress={() => setToAccId(a.id)}
                    style={[styles.chip, toAccId === a.id && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, toAccId === a.id && styles.chipTextActive]}>{a.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Notes</Text>
              <TextInput
                placeholder="e.g. ATM withdrawal"
                value={transferNotes}
                onChangeText={setTransferNotes}
                style={styles.textInput}
              />

              <TouchableOpacity onPress={handleTransfer} style={styles.submitBtn}>
                <Text style={styles.submitBtnText}>Confirm Transfer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Account Modal */}
      <Modal visible={isAddAccModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add New Account</Text>
              <TouchableOpacity onPress={() => setIsAddAccModalOpen(false)}>
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={styles.inputLabel}>Account Name</Text>
              <TextInput
                placeholder="e.g. Main Wallet, Cash"
                value={newAccName}
                onChangeText={setNewAccName}
                style={styles.textInput}
              />

              <Text style={styles.inputLabel}>Initial Balance (₹)</Text>
              <TextInput
                keyboardType="decimal-pad"
                placeholder="0.00"
                value={newAccOpeningStr}
                onChangeText={setNewAccOpeningStr}
                style={styles.textInput}
              />

              <TouchableOpacity onPress={handleAddAccount} style={[styles.submitBtn, { backgroundColor: '#0f172a' }]}>
                <Text style={styles.submitBtnText}>Create Account</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, paddingBottom: 60 },
  netWorthCard: {
    backgroundColor: '#0f172a',
    padding: 20,
    borderRadius: 20,
    marginBottom: 14,
  },
  netWorthHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  netWorthLabel: { fontSize: 12, fontWeight: '600', color: '#94a3b8' },
  netWorthAmount: { fontSize: 26, fontWeight: '900', color: '#ffffff' },
  netWorthSub: { fontSize: 11, color: '#64748b', marginTop: 4 },
  actionsRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  actionBtnText: { fontSize: 13, fontWeight: '700' },
  accountList: { gap: 10 },
  accCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  accLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  accIconBox: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  accName: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  accInitial: { fontSize: 12, color: '#94a3b8', marginTop: 1 },
  accBalance: { fontSize: 17, fontWeight: '800' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  modalBody: { gap: 12 },
  inputLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
  amountInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    padding: 12,
    fontSize: 20,
    fontWeight: '800',
    backgroundColor: '#f8fafc',
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    backgroundColor: '#ffffff',
  },
  pickerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  chipActive: { backgroundColor: '#2563eb' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  chipTextActive: { color: '#ffffff' },
  submitBtn: {
    backgroundColor: '#2563eb',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  submitBtnText: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
});
