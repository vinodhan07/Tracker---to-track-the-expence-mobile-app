import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StorageService, useStoreSubscription } from '../../src/db/storage';
import type { Transaction, Category } from '../../src/types';
import { formatINR, toPaise, getTodayString } from '../../src/lib/currency';

export default function IncomeScreen() {
  useStoreSubscription();

  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [amountStr, setAmountStr] = useState('');
  const [selectedCatId, setSelectedCatId] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayString());

  useEffect(() => {
    async function load() {
      const [allCats, allTx] = await Promise.all([
        StorageService.getCategories(),
        StorageService.getTransactions(),
      ]);
      setCategories(allCats);
      setTransactions(allTx);
    }
    load();
  });

  const incomeCategories = useMemo(
    () => categories.filter((c) => c.type === 'income'),
    [categories]
  );

  const effectiveCatId = selectedCatId || incomeCategories[0]?.id || '';
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const incomeEntries = useMemo(
    () =>
      transactions
        .filter((t) => t.transactionType === 'income')
        .sort((a, b) => b.createdAt - a.createdAt),
    [transactions]
  );

  const totalIncomePaise = useMemo(
    () => incomeEntries.reduce((sum, t) => sum + t.amountPaise, 0),
    [incomeEntries]
  );

  const handleAddIncome = async () => {
    const paise = toPaise(amountStr);
    if (paise <= 0) {
      Alert.alert('Invalid Amount', 'Please enter an amount greater than ₹0');
      return;
    }

    const cat = catMap.get(effectiveCatId);
    const tx: Transaction = {
      id: 'tx-inc-' + Date.now(),
      transactionType: 'income',
      amountPaise: paise,
      title: description.trim() || cat?.name || 'Income',
      categoryId: effectiveCatId || undefined,
      transactionDate: date,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    await StorageService.addTransaction(tx);
    setAmountStr('');
    setDescription('');
  };

  const handleDelete = (id: string) => {
    Alert.alert('Delete Income', 'Remove this income entry?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => StorageService.deleteTransaction(id),
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View>
            <Text style={styles.subLabel}>Add & Track Returns</Text>
            <Text style={styles.title}>Income</Text>
          </View>
          <View style={styles.totalPill}>
            <Ionicons name="trending-up" size={14} color="#3b6e52" />
            <Text style={styles.totalPillText}>{formatINR(totalIncomePaise)}</Text>
          </View>
        </View>

        {/* Add Income Card */}
        <View style={styles.formCard}>
          <View style={styles.amountBox}>
            <Text style={styles.fieldLabel}>Add Income Amount (₹)</Text>
            <View style={styles.amountRow}>
              <Text style={styles.rupee}>₹</Text>
              <TextInput
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor="#9ca3af"
                value={amountStr}
                onChangeText={setAmountStr}
                style={styles.amountInput}
              />
            </View>
            <View style={styles.chipsRow}>
              {[500, 1000, 2000, 5000].map((v) => (
                <TouchableOpacity
                  key={v}
                  style={styles.chip}
                  onPress={() => setAmountStr(String((parseFloat(amountStr) || 0) + v))}
                >
                  <Text style={styles.chipText}>+{v}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <Text style={styles.fieldLabel}>Source / Category</Text>
          <View style={styles.catWrap}>
            {incomeCategories.map((cat) => {
              const active = effectiveCatId === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => setSelectedCatId(cat.id)}
                  style={[styles.catPill, active && styles.catPillActive]}
                >
                  <Text style={[styles.catPillText, active && styles.catPillTextActive]}>
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>Date</Text>
              <TextInput
                value={date}
                onChangeText={setDate}
                placeholder="YYYY-MM-DD"
                style={styles.smallInput}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>Description</Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="e.g. Salary, Return"
                style={styles.smallInput}
              />
            </View>
          </View>

          <TouchableOpacity style={styles.addBtn} onPress={handleAddIncome}>
            <Text style={styles.addBtnText}>Add Income</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Income Entries ({incomeEntries.length})</Text>
        {incomeEntries.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>No income recorded yet</Text>
          </View>
        ) : (
          incomeEntries.map((tx) => {
            const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
            return (
              <View key={tx.id} style={styles.entryCard}>
                <View style={styles.entryLeft}>
                  <View style={styles.entryIcon}>
                    <Ionicons name="trending-up" size={18} color="#3b6e52" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.entryTitle} numberOfLines={1}>
                      {tx.title}
                    </Text>
                    <Text style={styles.entrySub}>
                      {cat?.name || 'Income'} • {tx.transactionDate}
                    </Text>
                  </View>
                </View>
                <View style={styles.entryRight}>
                  <Text style={styles.entryAmt}>+{formatINR(tx.amountPaise)}</Text>
                  <TouchableOpacity onPress={() => handleDelete(tx.id)}>
                    <Ionicons name="trash-outline" size={16} color="#9ca3af" />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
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
  content: { padding: 20, paddingBottom: 100 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  subLabel: { fontSize: 12, fontWeight: '600', color: '#6e7378' },
  title: { fontSize: 24, fontWeight: '800', color: '#181a1a', marginTop: 2 },
  totalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#e5f2ea',
    borderWidth: 1,
    borderColor: '#a9c8a2',
  },
  totalPillText: { fontSize: 12, fontWeight: '800', color: '#181a1a' },
  formCard: {
    backgroundColor: '#f6f6f7',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: '#efefef',
    marginBottom: 22,
    gap: 12,
  },
  amountBox: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#efefef',
  },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: '#6e7378', marginBottom: 4 },
  amountRow: { flexDirection: 'row', alignItems: 'center' },
  rupee: { fontSize: 22, fontWeight: '700', color: '#6e7378', marginRight: 6 },
  amountInput: { flex: 1, fontSize: 26, fontWeight: '800', color: '#181a1a' },
  chipsRow: { flexDirection: 'row', gap: 6, marginTop: 10, flexWrap: 'wrap' },
  chip: {
    backgroundColor: '#f6f6f7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#efefef',
  },
  chipText: { fontSize: 11, fontWeight: '700', color: '#181a1a' },
  catWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  catPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#efefef',
  },
  catPillActive: { backgroundColor: '#e5f2ea', borderColor: '#a9c8a2' },
  catPillText: { fontSize: 12, fontWeight: '600', color: '#6e7378' },
  catPillTextActive: { color: '#181a1a', fontWeight: '700' },
  row2: { flexDirection: 'row', gap: 10 },
  smallInput: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#efefef',
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 12,
    fontWeight: '700',
    color: '#181a1a',
  },
  addBtn: {
    backgroundColor: '#a9c8a2',
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: 'center',
  },
  addBtnText: { fontSize: 14, fontWeight: '800', color: '#181a1a' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#181a1a', marginBottom: 10 },
  emptyBox: {
    backgroundColor: '#f6f6f7',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: { fontSize: 12, color: '#6e7378' },
  entryCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#efefef',
    marginBottom: 8,
  },
  entryLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  entryIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#e5f2ea',
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryTitle: { fontSize: 13, fontWeight: '700', color: '#181a1a' },
  entrySub: { fontSize: 11, color: '#6e7378', marginTop: 1 },
  entryRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  entryAmt: { fontSize: 14, fontWeight: '800', color: '#3b6e52' },
});
