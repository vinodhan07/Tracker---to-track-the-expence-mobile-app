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
import type { Category, Transaction } from '../../src/types';
import { formatINR } from '../../src/lib/currency';

export default function ProfileScreen() {
  useStoreSubscription();

  const [userName, setUserName] = useState('MyMoney');
  const [userEmail, setUserEmail] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [showAddCat, setShowAddCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<'expense' | 'income'>('expense');

  useEffect(() => {
    async function load() {
      const [user, allCats, allTx] = await Promise.all([
        StorageService.getUser(),
        StorageService.getCategories(),
        StorageService.getTransactions(),
      ]);
      if (user?.name) setUserName(user.name);
      if (user?.email) setUserEmail(user.email);
      setCategories(allCats);
      setTransactions(allTx);
    }
    load();
  });

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const sortedEntries = useMemo(
    () =>
      [...transactions]
        .filter((t) => t.transactionType !== 'transfer')
        .sort((a, b) => b.createdAt - a.createdAt),
    [transactions]
  );

  const handleAddCategory = async () => {
    if (!newCatName.trim()) return;
    const next: Category = {
      id: 'cat-custom-' + Date.now(),
      name: newCatName.trim(),
      type: newCatType,
      icon: 'pricetag',
      color: newCatType === 'income' ? '#3b6e52' : '#b55647',
      isDefault: false,
    };
    await StorageService.saveCategories([...categories, next]);
    setNewCatName('');
    setShowAddCat(false);
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Return to the login screen?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', onPress: () => StorageService.logoutUser() },
    ]);
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    const pushed = await StorageService.syncPushToCloud();
    const pulled = pushed ? await StorageService.syncPullFromCloud() : false;
    setSyncing(false);
    Alert.alert(
      pulled ? 'Synced' : 'Sync Unavailable',
      pulled
        ? 'Your data is synced with Neon PostgreSQL.'
        : 'Could not reach the sync server. Your data remains saved locally.'
    );
  };

  const handleReset = () => {
    Alert.alert('Clear All Data', 'Remove all income, outgoing, and note entries from this device?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear All',
        style: 'destructive',
        onPress: async () => {
          await StorageService.clearAll();
          Alert.alert('Cleared', 'All local entries have been cleared.');
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Profile Header */}
        <View style={styles.profileHeader}>
          <View style={styles.profileLeft}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{userName.charAt(0).toUpperCase()}</Text>
            </View>
            <View>
              <Text style={styles.userName}>{userName}</Text>
              <Text style={styles.userSub}>
                {userEmail ? `${userEmail} • Verified` : 'Categories & entry log'}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TouchableOpacity style={styles.signOutBtn} onPress={handleSyncNow} disabled={syncing}>
              <Ionicons name="cloud-done-outline" size={16} color="#3b6e52" />
              <Text style={[styles.signOutText, { color: '#3b6e52' }]}>
                {syncing ? '...' : 'Sync'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut}>
              <Ionicons name="log-out-outline" size={16} color="#6e7378" />
              <Text style={styles.signOutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Categories Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View>
              <Text style={styles.cardTitle}>Categories</Text>
              <Text style={styles.cardSub}>{categories.length} categories</Text>
            </View>
            <TouchableOpacity style={styles.addBtn} onPress={() => setShowAddCat(!showAddCat)}>
              <Ionicons name="add" size={16} color="#181a1a" />
              <Text style={styles.addBtnText}>Add</Text>
            </TouchableOpacity>
          </View>

          {showAddCat && (
            <View style={styles.addCatBox}>
              <TextInput
                value={newCatName}
                onChangeText={setNewCatName}
                placeholder="Category name"
                style={styles.catInput}
              />
              <View style={styles.typeRow}>
                {(['expense', 'income'] as const).map((t) => (
                  <TouchableOpacity
                    key={t}
                    onPress={() => setNewCatType(t)}
                    style={[styles.typeChip, newCatType === t && styles.typeChipActive]}
                  >
                    <Text style={styles.typeChipText}>
                      {t === 'expense' ? 'Outgoing' : 'Income'}
                    </Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity style={styles.createBtn} onPress={handleAddCategory}>
                  <Text style={styles.createBtnText}>Create</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.catWrap}>
            {categories.map((cat) => (
              <View key={cat.id} style={styles.catPill}>
                <Text style={styles.catPillText}>{cat.name}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* All Entries Log */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>All Entries ({sortedEntries.length})</Text>
          {sortedEntries.length === 0 ? (
            <Text style={styles.emptyText}>No entries recorded yet.</Text>
          ) : (
            sortedEntries.slice(0, 20).map((tx) => {
              const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
              const isExp = tx.transactionType === 'expense';
              return (
                <View key={tx.id} style={styles.entryRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.entryTitle} numberOfLines={1}>
                      {tx.title || cat?.name}
                    </Text>
                    <Text style={styles.entrySub}>
                      {cat?.name || (isExp ? 'Outgoing' : 'Income')} • {tx.transactionDate}
                    </Text>
                  </View>
                  <Text style={[styles.entryAmt, { color: isExp ? '#181a1a' : '#3b6e52' }]}>
                    {isExp ? '-' : '+'}{formatINR(tx.amountPaise)}
                  </Text>
                </View>
              );
            })
          )}
        </View>

        {/* Clear Local Data */}
        <View style={styles.dangerCard}>
          <Text style={styles.dangerTitle}>Reset Local Data</Text>
          <Text style={styles.dangerSub}>
            Clear all income, outgoing, and note entries stored on this device.
          </Text>
          <TouchableOpacity style={styles.dangerBtn} onPress={handleReset}>
            <Text style={styles.dangerBtnText}>Clear All Data</Text>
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
  content: { padding: 20, paddingBottom: 100, gap: 16 },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  profileLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#e5f2ea',
    borderWidth: 1,
    borderColor: '#a9c8a2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 18, fontWeight: '800', color: '#3b6e52' },
  userName: { fontSize: 20, fontWeight: '800', color: '#181a1a' },
  userSub: { fontSize: 12, color: '#6e7378' },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#f6f6f7',
    borderWidth: 1,
    borderColor: '#efefef',
  },
  signOutText: { fontSize: 12, fontWeight: '700', color: '#6e7378' },
  card: {
    backgroundColor: '#f6f6f7',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: '#efefef',
    gap: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#181a1a' },
  cardSub: { fontSize: 11, color: '#6e7378' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#a9c8a2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  addBtnText: { fontSize: 12, fontWeight: '800', color: '#181a1a' },
  addCatBox: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#efefef',
    gap: 8,
  },
  catInput: {
    backgroundColor: '#f6f6f7',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    fontWeight: '600',
  },
  typeRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  typeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#f6f6f7',
  },
  typeChipActive: { backgroundColor: '#e5f2ea' },
  typeChipText: { fontSize: 11, fontWeight: '700', color: '#181a1a' },
  createBtn: {
    marginLeft: 'auto',
    backgroundColor: '#a9c8a2',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
  },
  createBtnText: { fontSize: 12, fontWeight: '800', color: '#181a1a' },
  catWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  catPill: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#efefef',
  },
  catPillText: { fontSize: 11, fontWeight: '600', color: '#181a1a' },
  emptyText: { fontSize: 12, color: '#6e7378' },
  entryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#efefef',
  },
  entryTitle: { fontSize: 13, fontWeight: '700', color: '#181a1a' },
  entrySub: { fontSize: 11, color: '#6e7378', marginTop: 1 },
  entryAmt: { fontSize: 13, fontWeight: '800' },
  dangerCard: {
    backgroundColor: '#fbece8',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: '#f6d6ce',
    gap: 8,
  },
  dangerTitle: { fontSize: 14, fontWeight: '800', color: '#b55647' },
  dangerSub: { fontSize: 12, color: '#6e7378' },
  dangerBtn: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 11,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#f6d6ce',
  },
  dangerBtnText: { fontSize: 13, fontWeight: '800', color: '#b55647' },
});
