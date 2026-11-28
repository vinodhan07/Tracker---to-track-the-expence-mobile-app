import React, { useState, useEffect } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StorageService } from '../src/db/storage';
import type { Transaction, Category, TransactionType } from '../src/types';
import { toPaise, fromPaise, getTodayString } from '../src/lib/currency';

export default function TransactionModalScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; date?: string }>();

  const [txType, setTxType] = useState<TransactionType>('expense');
  const [amountStr, setAmountStr] = useState('');
  const [title, setTitle] = useState('');
  const [selectedCatId, setSelectedCatId] = useState('');
  const [date, setDate] = useState(params.date || getTodayString());

  const [categories, setCategories] = useState<Category[]>([]);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  useEffect(() => {
    async function load() {
      const [allCats, allTx] = await Promise.all([
        StorageService.getCategories(),
        StorageService.getTransactions(),
      ]);
      setCategories(allCats);

      if (params.id) {
        const found = allTx.find((t) => t.id === params.id);
        if (found) {
          setEditingTx(found);
          setTxType(found.transactionType);
          setAmountStr(String(fromPaise(found.amountPaise)));
          setTitle(found.title);
          setSelectedCatId(found.categoryId || '');
          setDate(found.transactionDate);
          return;
        }
      }

      const defaultExp =
        allCats.find((c) => c.id === 'cat-food') ||
        allCats.find((c) => c.type === 'expense');
      if (defaultExp) setSelectedCatId(defaultExp.id);
    }
    load();
  }, [params.id]);

  const handleSave = async () => {
    const paise = toPaise(amountStr);
    if (paise <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount greater than ₹0');
      return;
    }

    const currentCat = categories.find((c) => c.id === selectedCatId);
    const finalTitle =
      title.trim() ||
      currentCat?.name ||
      (txType === 'income' ? 'Income' : 'Outgoing');

    if (editingTx) {
      const updated: Transaction = {
        ...editingTx,
        transactionType: txType,
        amountPaise: paise,
        title: finalTitle,
        categoryId: selectedCatId || undefined,
        transactionDate: date,
        updatedAt: Date.now(),
      };
      await StorageService.updateTransaction(updated);
    } else {
      const newTx: Transaction = {
        id: 'tx-' + Date.now(),
        transactionType: txType,
        amountPaise: paise,
        title: finalTitle,
        categoryId: selectedCatId || undefined,
        transactionDate: date,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await StorageService.addTransaction(newTx);
    }

    router.back();
  };

  const handleDelete = () => {
    if (!editingTx) return;
    Alert.alert('Delete Entry', 'Are you sure you want to delete this entry?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await StorageService.deleteTransaction(editingTx.id);
          router.back();
        },
      },
    ]);
  };

  const filteredCats = categories.filter(
    (c) => c.type === (txType === 'income' ? 'income' : 'expense')
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.circleBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={18} color="#181a1a" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>
          {editingTx ? 'Edit Entry' : 'Add Outgoing'}
        </Text>
        {editingTx ? (
          <TouchableOpacity style={styles.deleteCircleBtn} onPress={handleDelete}>
            <Ionicons name="trash-outline" size={18} color="#b55647" />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 38 }} />
        )}
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Amount Card */}
        <View style={styles.card}>
          <Text style={styles.label}>
            {txType === 'income' ? 'Income Amount' : 'Outgoing Amount'}
          </Text>
          <View style={styles.amountRow}>
            <Text style={styles.rupee}>₹</Text>
            <TextInput
              keyboardType="decimal-pad"
              autoFocus
              placeholder="0.00"
              placeholderTextColor="#9ca3af"
              value={amountStr}
              onChangeText={setAmountStr}
              style={styles.amountInput}
            />
          </View>
          <View style={styles.chipsRow}>
            {[100, 250, 500, 1000, 2000].map((v) => (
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

        {/* Category Grid */}
        <View style={styles.card}>
          <Text style={styles.label}>Category</Text>
          <View style={styles.catGrid}>
            {filteredCats.map((cat) => {
              const selected = selectedCatId === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => setSelectedCatId(cat.id)}
                  style={[styles.catItem, selected && styles.catItemSelected]}
                >
                  <Ionicons
                    name={(cat.icon as keyof typeof Ionicons.glyphMap) || 'ellipse'}
                    size={16}
                    color={cat.color}
                  />
                  <Text style={styles.catText} numberOfLines={1}>
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Description & Date */}
        <View style={styles.card}>
          <Text style={styles.label}>Description</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="What did you spend on?"
            placeholderTextColor="#9ca3af"
            style={styles.textInput}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Date</Text>
          <TextInput
            value={date}
            onChangeText={setDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor="#9ca3af"
            style={styles.textInput}
          />
        </View>

        {/* Bottom Dual Buttons */}
        <View style={styles.actionsRow}>
          <TouchableOpacity style={styles.cancelBtn} onPress={() => router.back()}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.saveBtn,
              { backgroundColor: txType === 'income' ? '#a9c8a2' : '#f1a697' },
            ]}
            onPress={handleSave}
          >
            <Text style={styles.saveText}>
              {editingTx ? 'Save' : 'Add Outgoing'}
            </Text>
          </TouchableOpacity>
        </View>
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#f6f6f7',
    borderWidth: 1,
    borderColor: '#efefef',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#fbece8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 16, fontWeight: '800', color: '#181a1a' },
  content: { padding: 20, paddingBottom: 40, gap: 14 },
  card: {
    backgroundColor: '#f6f6f7',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#efefef',
  },
  label: { fontSize: 11, fontWeight: '700', color: '#6e7378', marginBottom: 6 },
  amountRow: { flexDirection: 'row', alignItems: 'center' },
  rupee: { fontSize: 22, fontWeight: '700', color: '#6e7378', marginRight: 6 },
  amountInput: { flex: 1, fontSize: 28, fontWeight: '800', color: '#181a1a' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  chip: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#efefef',
  },
  chipText: { fontSize: 11, fontWeight: '700', color: '#181a1a' },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  catItem: {
    width: '31%',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#efefef',
  },
  catItemSelected: { backgroundColor: '#fbece8', borderColor: '#f1a697' },
  catText: { fontSize: 10, fontWeight: '700', color: '#181a1a' },
  textInput: { fontSize: 14, fontWeight: '700', color: '#181a1a', paddingVertical: 2 },
  actionsRow: { flexDirection: 'row', gap: 12, marginTop: 12, marginBottom: 30 },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 20,
    borderCurve: 'continuous',
    paddingVertical: 14,
    alignItems: 'center',
  },
  cancelText: { fontSize: 14, fontWeight: '700', color: '#6e7378' },
  saveBtn: {
    flex: 1.2,
    borderRadius: 20,
    borderCurve: 'continuous',
    paddingVertical: 14,
    alignItems: 'center',
    shadowColor: '#d97362',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  saveText: { fontSize: 14, fontWeight: '800', color: '#181a1a' },
});
