import React, { useRef } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Platform, View, TouchableOpacity, Text, StyleSheet, Pressable, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ComponentProps } from 'react';

function DribbbleTabBar({
  state,
  descriptors,
  navigateToTab,
}: {
  state: { routes: Array<{ key: string; name: string }>; index: number };
  descriptors: Record<string, { options: { title?: string } }>;
  navigateToTab: (routeKey: string) => void;
}) {
  const router = useRouter();
  const fabScale = useRef(new Animated.Value(1)).current;

  const handleFabPressIn = () => {
    Animated.spring(fabScale, {
      toValue: 0.92,
      useNativeDriver: true,
      speed: 25,
      bounciness: 0,
    }).start();
  };

  const handleFabPressOut = () => {
    Animated.spring(fabScale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 20,
      bounciness: 6,
    }).start();
  };

  const visibleRoutes = state.routes.filter(
    (r) => r.name !== 'analytics' && r.name !== 'accounts'
  );

  const renderTab = (route: { key: string; name: string }) => {
    const { options } = descriptors[route.key] || { options: {} };
    const label = (options.title ?? route.name) as string;
    const isFocused = state.routes[state.index]?.key === route.key;

    const iconMap: Record<string, { active: keyof typeof Ionicons.glyphMap; idle: keyof typeof Ionicons.glyphMap }> = {
      index: { active: 'home', idle: 'home-outline' },
      income: { active: 'trending-up', idle: 'trending-up-outline' },
      pending: { active: 'document-text', idle: 'document-text-outline' },
      settings: { active: 'person', idle: 'person-outline' },
    };
    const icons = iconMap[route.name] || { active: 'ellipse', idle: 'ellipse-outline' };

    return (
      <TouchableOpacity
        key={route.key}
        accessibilityRole="button"
        accessibilityState={isFocused ? { selected: true } : {}}
        onPress={() => {
          if (!isFocused) {
            navigateToTab(route.key);
          }
        }}
        style={styles.tabItem}
      >
        <Ionicons
          name={isFocused ? icons.active : icons.idle}
          size={21}
          color={isFocused ? '#7ea976' : '#8e949a'}
        />
        <Text style={[styles.tabLabel, isFocused && styles.tabLabelActive]}>{label}</Text>
      </TouchableOpacity>
    );
  };

  const leftTabs = visibleRoutes.slice(0, 2);
  const rightTabs = visibleRoutes.slice(2, 4);
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, Platform.OS === 'ios' ? 20 : 8);

  return (
    <View style={[styles.tabBarWrap, { paddingBottom: bottomPadding, height: 58 + bottomPadding }]}>
      <View style={styles.tabRow}>
        {leftTabs.map(renderTab)}
        <View style={styles.fabSpacer} />
        {rightTabs.map(renderTab)}
      </View>

      <Pressable
        accessibilityLabel="Add Outgoing"
        onPress={() => router.push('/modal')}
        onPressIn={handleFabPressIn}
        onPressOut={handleFabPressOut}
        style={styles.centerFabAnchor}
      >
        <Animated.View style={[styles.centerFab, { transform: [{ scale: fabScale }] }]}>
          <Ionicons name="add" size={28} color="#181a1a" />
        </Animated.View>
      </Pressable>
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <DribbbleTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="income" options={{ title: 'Income' }} />
      <Tabs.Screen name="analytics" options={{ href: null }} />
      <Tabs.Screen name="accounts" options={{ href: null }} />
      <Tabs.Screen name="pending" options={{ title: 'Notes' }} />
      <Tabs.Screen name="settings" options={{ title: 'Profile' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBarWrap: {
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#efefef',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 8,
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#8e949a',
    marginTop: 2,
  },
  tabLabelActive: {
    color: '#181a1a',
    fontWeight: '700',
  },
  fabSpacer: { width: 64 },
  centerFabAnchor: {
    position: 'absolute',
    alignSelf: 'center',
    top: -24,
    zIndex: 10,
  },
  centerFab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderCurve: 'continuous',
    backgroundColor: '#a9c8a2',
    borderWidth: 4,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#7ea976',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
});
