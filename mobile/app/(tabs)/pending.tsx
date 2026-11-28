import React, { useState, useEffect, useMemo } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  ScrollView, 
  TouchableOpacity, 
  Modal, 
  TextInput, 
  Alert,
  Platform,
  StatusBar
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StorageService, useStoreSubscription } from '../../src/db/storage';
import type { PendingItem, Account, PendingDirection, Transaction, PendingPaymentHistory } from '../../src/types';
import { formatINR, toPaise, fromPaise, getTodayString } from '../../src/lib/currency';

export default function PendingScreen() {
  useStoreSubscription();
  const [items, setItems] = useState<PendingItem[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [filter, setFilter] = useState<'all' | 'payable' | 'receivable' | 'completed'>('all');

  // Add Item Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addDir, setAddDir] = useState<PendingDirection>('payable');
  const [personName, setPersonName] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');

  // Record Payment Modal
  const [paymentItem, setPaymentItem] = useState<PendingItem | null>(null);
  const [payAmountStr, setPayAmountStr] = useState('');
  const [selectedAccId, setSelectedAccId] = useState('');

  useEffect(() => {
    async function load() {
      const allItems = await StorageService.getPendingItems();
      const allAccs = await StorageService.getAccounts();
      setItems(allItems);
      setAccounts(allAccs);
      if (allAccs.length > 0) setSelectedAccId(allAccs[0].id);
    }
    load();
  }, []);

  // Compute metrics
  const stats = useMemo(() => {
    let payablePaise = 0;
    let receivablePaise = 0;
    items.forEach(i => {
      if (i.status !== 'completed') {
        if (i.direction === 'payable') payablePaise += i.remainingAmountPaise;
        if (i.direction === 'receivable') receivablePaise += i.remainingAmountPaise;
      }
    });
    return { payablePaise, receivablePaise };
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter(i => {
      if (filter === 'all') return i.status !== 'completed';
      if (filter === 'completed') return i.status === 'completed';
      if (filter === 'payable') return i.direction === 'payable' && i.status !== 'completed';
      if (filter === 'receivable') return i.direction === 'receivable' && i.status !== 'completed';
      return true;
    });
  }, [items, filter]);

  // Handle Add Pending Record
  const handleAddPending = async () => {
    const paise = toPaise(amountStr);
    if (!personName.trim()) {
      Alert.alert('Error', "Person's name is required");
      return;
    }
    if (paise <= 0) {
      Alert.alert('Error', 'Please enter a valid amount');
      return;
    }

    const newItem: PendingItem = {
      id: 'pending-' + Date.now(),
      personName: personName.trim(),
      direction: addDir,
      originalAmountPaise: paise,
      remainingAmountPaise: paise,
      description: description.trim() || (addDir === 'payable' ? 'Money to repay' : 'Money to collect'),
      createdDate: getTodayString(),
      dueDate: dueDate || undefined,
      status: 'pending',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    await StorageService.addPendingItem(newItem);
    setIsAddModalOpen(false);
    setPersonName('');
    setAmountStr('');
    setDescription('');
    setDueDate('');
  };

  // Handle Record Payment (creates real Expense or Income transaction!)
  const handleRecordPayment = async () => {
    if (!paymentItem) return;
    const payPaise = toPaise(payAmountStr);

    if (payPaise <= 0) {
      Alert.alert('Error', 'Payment amount must be greater than 0');
      return;
    }
    if (payPaise > paymentItem.remainingAmountPaise) {
      Alert.alert('Error', `Cannot exceed balance of ${formatINR(paymentItem.remainingAmountPaise)}`);
      return;
    }

    const isPayable = paymentItem.direction === 'payable';
    const remainingAfter = paymentItem.remainingAmountPaise - payPaise;

    // 1. Real Transaction
    const txId = 'tx-pay-' + Date.now();
    const realTx: Transaction = {
      id: txId,
      transactionType: isPayable ? 'expense' : 'income',
      amountPaise: payPaise,
      title: isPayable ? `Paid to ${paymentItem.personName}` : `Received from ${paymentItem.personName}`,
      accountId: selectedAccId,
      transactionDate: getTodayString(),
      person: paymentItem.personName,
      notes: `Ref: ${paymentItem.description}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await StorageService.addTransaction(realTx);

    // 2. History record
    const history: PendingPaymentHistory = {
      id: 'payhist-' + Date.now(),
      pendingItemId: paymentItem.id,
      amountPaise: payPaise,
      paymentDate: getTodayString(),
      transactionId: txId,
      createdAt: Date.now(),
    };
    await StorageService.addPendingPayment(history);

    // 3. Update Pending Item
    const updatedItem: PendingItem = {
      ...paymentItem,
      remainingAmountPaise: remainingAfter,
      status: remainingAfter === 0 ? 'completed' : 'partially_paid',
      updatedAt: Date.now(),
    };
    await StorageService.updatePendingItem(updatedItem);

    setPaymentItem(null);
    setPayAmountStr('');
  };

  const handleClearAllNotes = () => {
    Alert.alert(
      'Clear All Notes',
      'Are you sure you want to delete all pending ledger notes? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: async () => {
            await StorageService.clearPendingItems();
            setItems([]);
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <View>
          <Text style={styles.subTitle}>Give & Collect</Text>
          <Text style={styles.mainTitle}>Notes</Text>
        </View>
        {items.length > 0 && (
          <TouchableOpacity
            style={styles.clearBtn}
            onPress={handleClearAllNotes}
          >
            <Ionicons name="trash-outline" size={15} color="#b55647" />
            <Text style={styles.clearBtnText}>Clear All</Text>
          </TouchableOpacity>
        )}
      </View>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Dual Highlights Banner */}
      <View style={styles.statsRow}>
        <View style={[styles.statBox, { backgroundColor: '#fef2f2', borderColor: '#fecaca' }]}>
          <Text style={[styles.statLabel, { color: '#dc2626' }]}>I Owe (To Give)</Text>
          <Text style={[styles.statVal, { color: '#b91c1c' }]}>{formatINR(stats.payablePaise)}</Text>
        </View>

        <View style={[styles.statBox, { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }]}>
          <Text style={[styles.statLabel, { color: '#059669' }]}>They Owe (To Collect)</Text>
          <Text style={[styles.statVal, { color: '#047857' }]}>{formatINR(stats.receivablePaise)}</Text>
        </View>
      </View>

      {/* Filter Row + Add Button */}
      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {[
            { id: 'all', label: 'Active' },
            { id: 'payable', label: 'I Owe' },
            { id: 'receivable', label: 'They Owe' },
            { id: 'completed', label: 'Settled' },
          ].map(f => (
            <TouchableOpacity
              key={f.id}
              onPress={() => setFilter(f.id as typeof filter)}
              style={[styles.filterChip, filter === f.id && styles.filterChipActive]}
            >
              <Text style={[styles.filterChipText, filter === f.id && styles.filterChipTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <TouchableOpacity onPress={() => setIsAddModalOpen(true)} style={styles.addBtn}>
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      {/* List */}
      <View style={styles.list}>
        {filteredItems.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="checkmark-circle-outline" size={36} color="#10b981" />
            <Text style={styles.emptyText}>No pending dues in this view!</Text>
          </View>
        ) : (
          filteredItems.map(item => {
            const isPayable = item.direction === 'payable';
            const paid = item.originalAmountPaise - item.remainingAmountPaise;
            const pct = Math.round((paid / item.originalAmountPaise) * 100);

            return (
              <View key={item.id} style={styles.itemCard}>
                <View style={styles.itemTop}>
                  <View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.personName}>{item.personName}</Text>
                      <View style={[
                        styles.badge, 
                        { backgroundColor: isPayable ? '#fee2e2' : '#dcfce7' }
                      ]}>
                        <Text style={[styles.badgeText, { color: isPayable ? '#dc2626' : '#16a34a' }]}>
                          {isPayable ? 'I Owe' : 'They Owe'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.desc}>{item.description}</Text>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.remLabel}>Remaining</Text>
                    <Text style={[styles.remAmount, { color: isPayable ? '#dc2626' : '#16a34a' }]}>
                      {formatINR(item.remainingAmountPaise)}
                    </Text>
                  </View>
                </View>

                {/* Progress bar */}
                <View style={styles.progressContainer}>
                  <View style={styles.progressLabels}>
                    <Text style={styles.progressSub}>Paid: {formatINR(paid)} ({pct}%)</Text>
                    <Text style={styles.progressSub}>Total: {formatINR(item.originalAmountPaise)}</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View style={[
                      styles.barFill, 
                      { width: `${pct}%`, backgroundColor: isPayable ? '#ef4444' : '#10b981' }
                    ]} />
                  </View>
                </View>

                {/* Bottom Action */}
                {item.status !== 'completed' && (
                  <TouchableOpacity
                    onPress={() => {
                      setPaymentItem(item);
                      setPayAmountStr(String(fromPaise(item.remainingAmountPaise)));
                    }}
                    style={[styles.payBtn, { backgroundColor: isPayable ? '#ef4444' : '#10b981' }]}
                  >
                    <Text style={styles.payBtnText}>
                      {isPayable ? 'Pay Amount' : 'Collect Money'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })
        )}
      </View>

      {/* Add Modal */}
      <Modal visible={isAddModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Pending Dues</Text>
              <TouchableOpacity onPress={() => setIsAddModalOpen(false)}>
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <View style={styles.dirToggle}>
                <TouchableOpacity
                  onPress={() => setAddDir('payable')}
                  style={[styles.dirBtn, addDir === 'payable' && styles.dirBtnActivePayable]}
                >
                  <Text style={[styles.dirText, addDir === 'payable' && styles.dirTextActive]}>I Owe (Give)</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setAddDir('receivable')}
                  style={[styles.dirBtn, addDir === 'receivable' && styles.dirBtnActiveReceivable]}
                >
                  <Text style={[styles.dirText, addDir === 'receivable' && styles.dirTextActive]}>They Owe (Collect)</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Person Name</Text>
              <TextInput
                placeholder="e.g. Kumar, Sister"
                value={personName}
                onChangeText={setPersonName}
                style={styles.textInput}
              />

              <Text style={styles.inputLabel}>Amount (₹)</Text>
              <TextInput
                keyboardType="decimal-pad"
                placeholder="0"
                value={amountStr}
                onChangeText={setAmountStr}
                style={styles.amountInput}
              />

              <Text style={styles.inputLabel}>Reason / Description</Text>
              <TextInput
                placeholder="e.g. Travel, Dinner"
                value={description}
                onChangeText={setDescription}
                style={styles.textInput}
              />

              <TouchableOpacity onPress={handleAddPending} style={styles.submitBtn}>
                <Text style={styles.submitBtnText}>Add to Ledger</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Record Payment Modal */}
      <Modal visible={!!paymentItem} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {paymentItem?.direction === 'payable' ? `Pay to ${paymentItem?.personName}` : `Collect from ${paymentItem?.personName}`}
              </Text>
              <TouchableOpacity onPress={() => setPaymentItem(null)}>
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={styles.inputLabel}>Payment Amount (₹)</Text>
              <TextInput
                keyboardType="decimal-pad"
                value={payAmountStr}
                onChangeText={setPayAmountStr}
                style={styles.amountInput}
              />

              <Text style={styles.inputLabel}>Account</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {accounts.map(a => (
                  <TouchableOpacity
                    key={a.id}
                    onPress={() => setSelectedAccId(a.id)}
                    style={[styles.chip, selectedAccId === a.id && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, selectedAccId === a.id && styles.chipTextActive]}>{a.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity onPress={handleRecordPayment} style={[styles.submitBtn, { backgroundColor: '#10b981' }]}>
                <Text style={styles.submitBtnText}>Confirm Settlement</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#efefef',
  },
  subTitle: { fontSize: 11, fontWeight: '600', color: '#6e7378' },
  mainTitle: { fontSize: 22, fontWeight: '800', color: '#181a1a', letterSpacing: -0.3 },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#fbece8',
    borderWidth: 1,
    borderColor: '#f6d6ce',
  },
  clearBtnText: { fontSize: 11, fontWeight: '800', color: '#b55647' },
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, paddingBottom: 60 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  statBox: { flex: 1, padding: 14, borderRadius: 14, borderWidth: 1 },
  statLabel: { fontSize: 11, fontWeight: '700', marginBottom: 2 },
  statVal: { fontSize: 18, fontWeight: '900' },
  filterBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#ffffff', borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  filterChipActive: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  filterChipText: { fontSize: 12, fontWeight: '600', color: '#64748b' },
  filterChipTextActive: { color: '#ffffff' },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#0f172a', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  addBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  list: { gap: 12 },
  emptyCard: { backgroundColor: '#ffffff', padding: 24, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0' },
  emptyText: { fontSize: 13, fontWeight: '600', color: '#64748b', marginTop: 8 },
  itemCard: { backgroundColor: '#ffffff', padding: 14, borderRadius: 16, borderWidth: 1, borderColor: '#f1f5f9' },
  itemTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  personName: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  desc: { fontSize: 12, color: '#64748b', marginTop: 2 },
  remLabel: { fontSize: 10, fontWeight: '600', color: '#94a3b8' },
  remAmount: { fontSize: 16, fontWeight: '900' },
  progressContainer: { marginTop: 10 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  progressSub: { fontSize: 10, color: '#94a3b8' },
  barTrack: { height: 6, backgroundColor: '#f1f5f9', borderRadius: 3, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3 },
  payBtn: { marginTop: 10, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  payBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#ffffff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  modalBody: { gap: 12 },
  dirToggle: { flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 10, padding: 2 },
  dirBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  dirBtnActivePayable: { backgroundColor: '#ef4444' },
  dirBtnActiveReceivable: { backgroundColor: '#10b981' },
  dirText: { fontSize: 12, fontWeight: '700', color: '#64748b' },
  dirTextActive: { color: '#ffffff' },
  inputLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
  amountInput: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 12, padding: 12, fontSize: 18, fontWeight: '800', backgroundColor: '#f8fafc' },
  textInput: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 12, padding: 12, fontSize: 14, backgroundColor: '#ffffff' },
  submitBtn: { backgroundColor: '#0f172a', paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 6 },
  submitBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: '#f1f5f9' },
  chipActive: { backgroundColor: '#10b981' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  chipTextActive: { color: '#ffffff' },
});
