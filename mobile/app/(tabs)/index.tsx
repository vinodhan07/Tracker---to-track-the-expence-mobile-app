import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  TouchableOpacity,
  Platform,
  StatusBar,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StorageService, useStoreSubscription } from '../../src/db/storage';
import type { Transaction, Category } from '../../src/types';
import { formatINR, getTodayString } from '../../src/lib/currency';

type PeriodFilter = 'all' | 'daily' | 'weekly' | 'monthly';

// Pressable with native-feeling tactile spring scale per expo-animation
function TactileCard({
  children,
  onPress,
  style,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: any;
}) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      useNativeDriver: true,
      speed: 20,
      bounciness: 0,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 20,
      bounciness: 4,
    }).start();
  };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
    >
      <Animated.View style={[{ transform: [{ scale: scaleAnim }] }, style]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

const PASTEL_BADGES: Record<string, { bg: string; fg: string }> = {
  'cat-food': { bg: '#faf1d6', fg: '#8c6d23' },
  'cat-transport': { bg: '#e6f0fa', fg: '#356ca6' },
  'cat-shopping': { bg: '#fbece8', fg: '#b55647' },
  'cat-college': { bg: '#ece8f8', fg: '#644ea8' },
  'cat-recharge': { bg: '#e6f4f7', fg: '#277a8a' },
  'cat-bills': { bg: '#faf1d6', fg: '#8c6d23' },
  'cat-salary': { bg: '#e5f2ea', fg: '#3b6e52' },
  'cat-pocket-money': { bg: '#e5f2ea', fg: '#3b6e52' },
  'cat-freelance': { bg: '#e6f0fa', fg: '#356ca6' },
  'cat-received-friend': { bg: '#e5f2ea', fg: '#3b6e52' },
};

function getBadgeStyle(catId?: string, isIncome?: boolean) {
  if (catId && PASTEL_BADGES[catId]) return PASTEL_BADGES[catId];
  return isIncome ? { bg: '#e5f2ea', fg: '#3b6e52' } : { bg: '#faf1d6', fg: '#8c6d23' };
}

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatCompact(paise: number): string {
  const r = Math.round(paise / 100);
  if (r >= 1000) return `${(r / 1000).toFixed(1)}k`;
  return `${r}`;
}

export default function HomeScreen() {
  const router = useRouter();
  useStoreSubscription();

  const todayStr = useMemo(() => getTodayString(), []);
  const [userName, setUserName] = useState('MyMoney');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all');
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [weekAnchor, setWeekAnchor] = useState<Date>(() => new Date());
  const [monthCursor, setMonthCursor] = useState<Date>(() => new Date());
  const [showAllRecent, setShowAllRecent] = useState(false);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  // Entrance animation
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 420, useNativeDriver: true }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  useEffect(() => {
    async function loadData() {
      const [user, allTx, allCats] = await Promise.all([
        StorageService.getUser(),
        StorageService.getTransactions(),
        StorageService.getCategories(),
      ]);
      if (user?.name) setUserName(user.name);
      setTransactions(allTx);
      setCategories(allCats);
    }
    loadData();
  });

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const weekRange = useMemo(() => {
    const d = new Date(weekAnchor);
    const day = (d.getDay() + 6) % 7;
    const start = new Date(d);
    start.setDate(d.getDate() - day);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const fmt = (dt: Date) =>
      dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    return {
      startStr: toDateStr(start),
      endStr: toDateStr(end),
      label: `${fmt(start)} – ${fmt(end)}`,
    };
  }, [weekAnchor]);

  const monthInfo = useMemo(() => {
    const y = monthCursor.getFullYear();
    const m = monthCursor.getMonth() + 1;
    const prefix = `${y}-${String(m).padStart(2, '0')}`;
    const label = monthCursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    return { prefix, label, y, m };
  }, [monthCursor]);

  const periodTransactions = useMemo(() => {
    if (periodFilter === 'all') return transactions;
    if (periodFilter === 'daily') {
      return transactions.filter((t) => t.transactionDate === selectedDateStr);
    }
    if (periodFilter === 'weekly') {
      return transactions.filter(
        (t) => t.transactionDate >= weekRange.startStr && t.transactionDate <= weekRange.endStr
      );
    }
    return transactions.filter((t) => t.transactionDate.startsWith(monthInfo.prefix));
  }, [transactions, periodFilter, selectedDateStr, weekRange, monthInfo]);

  const summary = useMemo(() => {
    let incomePaise = 0;
    let outgoingPaise = 0;
    periodTransactions.forEach((t) => {
      if (t.transactionType === 'income') incomePaise += t.amountPaise;
      if (t.transactionType === 'expense') outgoingPaise += t.amountPaise;
    });
    const totalFlow = incomePaise + outgoingPaise;
    const incomePct = totalFlow > 0 ? Math.round((incomePaise / totalFlow) * 100) : 50;
    return { incomePaise, outgoingPaise, netPaise: incomePaise - outgoingPaise, incomePct };
  }, [periodTransactions]);

  const dailyStrip = useMemo(() => {
    const days: Array<{ dateStr: string; label: string; dayNum: string; spent: number }> = [];
    const base = new Date(todayStr + 'T00:00:00');
    for (let i = 6; i >= 0; i--) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      const dateStr = toDateStr(d);
      let spent = 0;
      transactions.forEach((t) => {
        if (t.transactionDate === dateStr && t.transactionType === 'expense') {
          spent += t.amountPaise;
        }
      });
      days.push({
        dateStr,
        label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        dayNum: String(d.getDate()),
        spent,
      });
    }
    return days;
  }, [transactions, todayStr]);

  const recentEntries = useMemo(() => {
    const list = periodTransactions
      .filter((t) => t.transactionType !== 'transfer')
      .sort((a, b) => b.createdAt - a.createdAt);
    return showAllRecent ? list : list.slice(0, 6);
  }, [periodTransactions, showAllRecent]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
          {/* Dribbble Greeting Header */}
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.greetingSub}>Welcome back,</Text>
              <Text style={styles.greetingTitle}>{userName}</Text>
              <Text style={styles.greetingTagline}>Personal Money & Expansion Tracker</Text>
            </View>
            <TouchableOpacity
              style={styles.bellBtn}
              onPress={() => router.push('/(tabs)/pending')}
            >
              <Ionicons name="notifications-outline" size={20} color="#181a1a" />
            </TouchableOpacity>
          </View>

          {/* Period Filter Pills */}
          <View style={styles.pillsRow}>
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'daily', label: 'Daily' },
                { id: 'weekly', label: 'Weekly' },
                { id: 'monthly', label: 'Monthly' },
              ] as const
            ).map((p) => {
              const active = periodFilter === p.id;
              return (
                <TouchableOpacity
                  key={p.id}
                  onPress={() => setPeriodFilter(p.id)}
                  style={[styles.pill, active && styles.pillActive]}
                >
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>
                    {p.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Interactive Period Sub-Selectors */}
          {periodFilter === 'daily' && (
            <View style={styles.dailyStrip}>
              {dailyStrip.map((d) => {
                const isSel = d.dateStr === selectedDateStr;
                return (
                  <TouchableOpacity
                    key={d.dateStr}
                    onPress={() => setSelectedDateStr(d.dateStr)}
                    style={[styles.dayPill, isSel && styles.dayPillSelected]}
                  >
                    <Text style={styles.dayLabel}>{d.label}</Text>
                    <Text style={styles.dayNum}>{d.dayNum}</Text>
                    <Text style={styles.daySpent} numberOfLines={1}>
                      {d.spent > 0 ? `-${formatCompact(d.spent)}` : '—'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {periodFilter === 'weekly' && (
            <View style={styles.selectorBar}>
              <TouchableOpacity
                style={styles.navCircle}
                onPress={() => {
                  const n = new Date(weekAnchor);
                  n.setDate(n.getDate() - 7);
                  setWeekAnchor(n);
                }}
              >
                <Ionicons name="chevron-back" size={16} color="#181a1a" />
              </TouchableOpacity>
              <Text style={styles.selectorText}>{weekRange.label}</Text>
              <TouchableOpacity
                style={styles.navCircle}
                onPress={() => {
                  const n = new Date(weekAnchor);
                  n.setDate(n.getDate() + 7);
                  setWeekAnchor(n);
                }}
              >
                <Ionicons name="chevron-forward" size={16} color="#181a1a" />
              </TouchableOpacity>
            </View>
          )}

          {periodFilter === 'monthly' && (
            <View style={styles.selectorBar}>
              <TouchableOpacity
                style={styles.navCircle}
                onPress={() => setMonthCursor(new Date(monthInfo.y, monthInfo.m - 2, 1))}
              >
                <Ionicons name="chevron-back" size={16} color="#181a1a" />
              </TouchableOpacity>
              <Text style={styles.selectorText}>{monthInfo.label}</Text>
              <TouchableOpacity
                style={styles.navCircle}
                onPress={() => setMonthCursor(new Date(monthInfo.y, monthInfo.m, 1))}
              >
                <Ionicons name="chevron-forward" size={16} color="#181a1a" />
              </TouchableOpacity>
            </View>
          )}

          {/* Hero Summary Card (Income vs Outgoing) */}
          <View style={styles.heroCard}>
            <View style={styles.heroMetrics}>
              <View style={styles.kpiRow}>
                <View style={[styles.kpiBar, { backgroundColor: '#a9c8a2' }]} />
                <View>
                  <Text style={styles.kpiLabel}>Income</Text>
                  <Text style={styles.kpiValue}>{formatINR(summary.incomePaise)}</Text>
                </View>
              </View>
              <View style={styles.kpiRow}>
                <View style={[styles.kpiBar, { backgroundColor: '#f1a697' }]} />
                <View>
                  <Text style={styles.kpiLabel}>Outgoing</Text>
                  <Text style={styles.kpiValue}>{formatINR(summary.outgoingPaise)}</Text>
                </View>
              </View>
            </View>

            <View style={styles.ratioBox}>
              <Text style={styles.ratioLabel}>Income / Outgoing</Text>
              <View style={styles.ratioTrack}>
                <View style={[styles.ratioIncome, { width: `${summary.incomePct}%` }]} />
              </View>
              <Text style={styles.ratioHint}>
                Net: {formatINR(summary.netPaise)}
              </Text>
            </View>
          </View>

          {/* Recent Activity */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Activity</Text>
            <TouchableOpacity
              style={styles.seeAllPill}
              onPress={() => setShowAllRecent(!showAllRecent)}
            >
              <Text style={styles.seeAllText}>{showAllRecent ? 'Less' : 'See All'}</Text>
              <Ionicons name="chevron-forward" size={12} color="#6e7378" />
            </TouchableOpacity>
          </View>

          {recentEntries.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>No entries for this period yet</Text>
            </View>
          ) : (
            recentEntries.map((tx) => {
              const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
              const isExp = tx.transactionType === 'expense';
              const badge = getBadgeStyle(tx.categoryId, !isExp);
              return (
                <TactileCard
                  key={tx.id}
                  onPress={() =>
                    router.push({ pathname: '/modal', params: { id: tx.id, date: tx.transactionDate } })
                  }
                  style={styles.entryCard}
                >
                  <View style={styles.entryLeft}>
                    <View style={[styles.entryIcon, { backgroundColor: badge.bg }]}>
                      <Ionicons
                        name={(cat?.icon as keyof typeof Ionicons.glyphMap) || (isExp ? 'restaurant' : 'briefcase')}
                        size={18}
                        color={badge.fg}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={styles.entryTitle}>{cat?.name || tx.title}</Text>
                        <Text style={styles.entryBadge}>
                          {isExp ? 'EXPANSION' : 'RETURN'}
                        </Text>
                      </View>
                      <Text style={styles.entrySub}>
                        {tx.title} • {tx.transactionDate}
                      </Text>
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
                    <Text style={[styles.entryAmt, { color: isExp ? '#d97362' : '#3b6e52' }]}>
                      {isExp ? '-' : '+'}{formatINR(tx.amountPaise)}
                    </Text>
                    <Text style={styles.entryDate}>{isExp ? 'Expansion' : 'Income'}</Text>
                  </View>
                </TactileCard>
              );
            })
          )}
        </Animated.View>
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
  scrollContent: { padding: 20, paddingBottom: 100 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  greetingSub: { fontSize: 13, color: '#6e7378', fontWeight: '600' },
  greetingTitle: { fontSize: 26, color: '#181a1a', fontWeight: '800', letterSpacing: -0.5 },
  greetingTagline: { fontSize: 11, color: '#9ca3af', fontWeight: '500', marginTop: 1 },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#efefef',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillsRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  pill: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#efefef',
    backgroundColor: '#ffffff',
  },
  pillActive: { borderColor: '#181a1a' },
  pillText: { fontSize: 12, fontWeight: '600', color: '#6e7378' },
  pillTextActive: { color: '#181a1a' },
  dailyStrip: { flexDirection: 'row', gap: 6, marginBottom: 14 },
  dayPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#f6f6f7',
    borderWidth: 1,
    borderColor: '#efefef',
    alignItems: 'center',
    gap: 3,
  },
  dayPillSelected: { backgroundColor: '#edf4ec', borderColor: '#a9c8a2' },
  dayLabel: { fontSize: 10, fontWeight: '600', color: '#6e7378' },
  dayNum: { fontSize: 13, fontWeight: '800', color: '#181a1a' },
  daySpent: { fontSize: 9, fontWeight: '700', color: '#d97362' },
  selectorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f6f6f7',
    borderRadius: 16,
    padding: 8,
    borderWidth: 1,
    borderColor: '#efefef',
    marginBottom: 14,
  },
  navCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorText: { fontSize: 13, fontWeight: '700', color: '#181a1a' },
  heroCard: {
    backgroundColor: '#f6f6f7',
    borderRadius: 24,
    padding: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#efefef',
  },
  heroMetrics: { gap: 14 },
  kpiRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kpiBar: { width: 4, height: 32, borderRadius: 2 },
  kpiLabel: { fontSize: 12, color: '#6e7378', fontWeight: '500' },
  kpiValue: { fontSize: 20, color: '#181a1a', fontWeight: '800' },
  ratioBox: { width: 120, gap: 6 },
  ratioLabel: { fontSize: 11, color: '#6e7378', fontWeight: '600' },
  ratioTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: '#f1a697',
    overflow: 'hidden',
  },
  ratioIncome: { height: '100%', backgroundColor: '#a9c8a2' },
  ratioHint: { fontSize: 11, color: '#181a1a', fontWeight: '700' },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#181a1a' },
  seeAllPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#efefef',
  },
  seeAllText: { fontSize: 11, fontWeight: '600', color: '#6e7378' },
  emptyBox: {
    padding: 22,
    borderRadius: 16,
    backgroundColor: '#f6f6f7',
    alignItems: 'center',
  },
  emptyText: { fontSize: 12, color: '#6e7378', fontWeight: '500' },
  entryCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: '#f0f0f2',
    backgroundColor: '#ffffff',
    marginBottom: 10,
  },
  entryLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  entryIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryTitle: { fontSize: 14, fontWeight: '700', color: '#181a1a' },
  entryBadge: {
    fontSize: 9,
    fontWeight: '800',
    color: '#6e7378',
    backgroundColor: '#f6f6f7',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  entrySub: { fontSize: 11, color: '#6e7378', marginTop: 2 },
  entryAmt: { fontSize: 14, fontWeight: '800' },
  entryDate: { fontSize: 10, color: '#9ca3af', marginTop: 2 },
});
