import React, { useState, useEffect, useMemo } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  ScrollView, 
  TouchableOpacity 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StorageService, useStoreSubscription } from '../../src/db/storage';
import type { Transaction, Category } from '../../src/types';
import { formatINR } from '../../src/lib/currency';

export default function AnalyticsScreen() {
  useStoreSubscription();
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth() + 1;
  const currentMonthStr = String(currentMonth).padStart(2, '0');

  useEffect(() => {
    async function load() {
      const allTx = await StorageService.getTransactions();
      const allCats = await StorageService.getCategories();
      setTransactions(allTx);
      setCategories(allCats);
    }
    load();
  }, []);

  const catMap = useMemo(() => new Map(categories.map(c => [c.id, c])), [categories]);

  // Current month filter
  const monthPrefix = `${currentYear}-${currentMonthStr}`;
  const monthTransactions = useMemo(() => {
    return transactions.filter(t => t.transactionDate.startsWith(monthPrefix));
  }, [transactions, monthPrefix]);

  const stats = useMemo(() => {
    let incomePaise = 0;
    let expensePaise = 0;
    const catMapSpending = new Map<string, number>();
    const dayMapSpending = new Map<string, number>();

    monthTransactions.forEach(t => {
      if (t.transactionType === 'income') {
        incomePaise += t.amountPaise;
      } else if (t.transactionType === 'expense') {
        expensePaise += t.amountPaise;
        if (t.categoryId) {
          catMapSpending.set(t.categoryId, (catMapSpending.get(t.categoryId) || 0) + t.amountPaise);
        }
        dayMapSpending.set(t.transactionDate, (dayMapSpending.get(t.transactionDate) || 0) + t.amountPaise);
      }
    });

    const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
    const dailyAverage = Math.round(expensePaise / daysInMonth);

    // Highest day
    let highestDay = 'None';
    let maxDaySpend = 0;
    dayMapSpending.forEach((amt, dStr) => {
      if (amt > maxDaySpend) {
        maxDaySpend = amt;
        highestDay = `${dStr.split('-')[2]}th (${formatINR(amt)})`;
      }
    });

    // Ranked categories
    const catRanked: Array<{ name: string; paise: number; color: string; pct: number }> = [];
    catMapSpending.forEach((paise, catId) => {
      const c = catMap.get(catId);
      const pct = expensePaise > 0 ? Math.round((paise / expensePaise) * 100) : 0;
      catRanked.push({
        name: c?.name || 'Other',
        paise,
        color: c?.color || '#94a3b8',
        pct,
      });
    });
    catRanked.sort((a, b) => b.paise - a.paise);

    return {
      incomePaise,
      expensePaise,
      netPaise: incomePaise - expensePaise,
      dailyAverage,
      highestDay,
      catRanked,
    };
  }, [monthTransactions, catMap, currentYear, currentMonth]);

  const monthLabel = currentDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Month Navigator */}
      <View style={styles.monthRow}>
        <TouchableOpacity 
          onPress={() => setCurrentDate(new Date(currentYear, currentMonth - 2, 1))}
          style={styles.navButton}
        >
          <Ionicons name="chevron-back" size={18} color="#334155" />
        </TouchableOpacity>
        <Text style={styles.monthText}>{monthLabel}</Text>
        <TouchableOpacity 
          onPress={() => setCurrentDate(new Date(currentYear, currentMonth, 1))}
          style={styles.navButton}
        >
          <Ionicons name="chevron-forward" size={18} color="#334155" />
        </TouchableOpacity>
      </View>

      {/* 4 Metrics Cards */}
      <View style={styles.gridCards}>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Total Income</Text>
          <Text style={[styles.metricValue, { color: '#10b981' }]}>{formatINR(stats.incomePaise)}</Text>
        </View>

        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Total Expense</Text>
          <Text style={[styles.metricValue, { color: '#ef4444' }]}>{formatINR(stats.expensePaise)}</Text>
        </View>

        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Net Cash Flow</Text>
          <Text style={[
            styles.metricValue, 
            { color: stats.netPaise >= 0 ? '#0f172a' : '#ef4444' }
          ]}>
            {formatINR(stats.netPaise, { showSign: true })}
          </Text>
        </View>

        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Daily Average</Text>
          <Text style={styles.metricValue}>{formatINR(stats.dailyAverage)}</Text>
        </View>
      </View>

      {/* Category Breakdown */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Ionicons name="pie-chart" size={18} color="#10b981" />
          <Text style={styles.sectionTitle}>Spending by Category</Text>
        </View>

        {stats.catRanked.length === 0 ? (
          <Text style={styles.noDataText}>No expenses recorded for this month</Text>
        ) : (
          stats.catRanked.map((cat, idx) => (
            <View key={idx} style={styles.catRow}>
              <View style={styles.catTopRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={[styles.colorBadge, { backgroundColor: cat.color }]} />
                  <Text style={styles.catName}>{cat.name}</Text>
                </View>
                <Text style={styles.catAmount}>{formatINR(cat.paise)} ({cat.pct}%)</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${cat.pct}%`, backgroundColor: cat.color }]} />
              </View>
            </View>
          ))
        )}
      </View>

      {/* Highlights */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Ionicons name="sparkles" size={18} color="#f59e0b" />
          <Text style={styles.sectionTitle}>Monthly Highlights</Text>
        </View>
        <View style={styles.highlightRow}>
          <Text style={styles.highlightLabel}>Highest Spending Day</Text>
          <Text style={styles.highlightVal}>{stats.highestDay}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, paddingBottom: 60 },
  monthRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 14,
    marginBottom: 12,
  },
  navButton: { padding: 6, backgroundColor: '#f1f5f9', borderRadius: 8 },
  monthText: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  gridCards: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  metricCard: {
    width: '48%',
    backgroundColor: '#ffffff',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  metricLabel: { fontSize: 11, fontWeight: '600', color: '#64748b', marginBottom: 4 },
  metricValue: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  sectionCard: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    marginBottom: 14,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  noDataText: { fontSize: 13, color: '#94a3b8', textAlign: 'center', paddingVertical: 12 },
  catRow: { marginBottom: 12 },
  catTopRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  colorBadge: { width: 8, height: 8, borderRadius: 4 },
  catName: { fontSize: 13, fontWeight: '600', color: '#334155' },
  catAmount: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  barTrack: { height: 6, backgroundColor: '#f1f5f9', borderRadius: 3, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3 },
  highlightRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  highlightLabel: { fontSize: 13, color: '#64748b' },
  highlightVal: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
});
