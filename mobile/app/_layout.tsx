import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Platform,
  StatusBar,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import 'react-native-reanimated';
import { StorageService, useStoreSubscription, type LocalUser } from '../src/db/storage';
import { ApiClient, setAuthToken } from '../src/services/api';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

type AuthMode = 'login' | 'signup' | 'verify';

function RootLayoutNav() {
  useStoreSubscription();
  const [user, setUser] = useState<LocalUser | null | undefined>(undefined);
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    StorageService.getUser().then(setUser);
  });

  const completeAuth = async (token: string, authUser: { id: string; email: string; name: string; emailVerified: boolean }) => {
    await setAuthToken(token);
    const nextUser: LocalUser = {
      id: authUser.id,
      email: authUser.email,
      name: authUser.name,
      emailVerified: authUser.emailVerified,
      loggedInAt: Date.now(),
    };
    await StorageService.saveUser(nextUser);
    await StorageService.syncPullFromCloud();
    setUser(nextUser);
    setName('');
    setEmail('');
    setPassword('');
    setCode('');
    setErrMsg('');
    setInfoMsg('');
    setMode('login');
  };

  const handleLogin = async () => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setErrMsg('Please enter your email and password');
      return;
    }
    setLoading(true);
    setErrMsg('');
    setInfoMsg('');
    try {
      const res = await ApiClient.login(trimmedEmail, password);
      await completeAuth(res.token, res.user);
    } catch (err: any) {
      if (err?.requiresVerification) {
        setEmail(err.email || trimmedEmail);
        setMode('verify');
        setInfoMsg('Enter the 6-digit verification code sent to your email.');
      } else {
        setErrMsg(err?.message || 'Unable to sign in');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async () => {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedName) {
      setErrMsg('Please enter your name');
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrMsg('Please enter a valid email address');
      return;
    }
    if (password.length < 6) {
      setErrMsg('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    setErrMsg('');
    setInfoMsg('');
    try {
      const res = await ApiClient.signup(trimmedName, trimmedEmail, password);
      setEmail(res.email);
      setMode('verify');
      setInfoMsg(res.message);
    } catch (err: any) {
      setErrMsg(err?.message || 'Unable to create account');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedCode = code.trim();
    if (!trimmedCode || trimmedCode.length < 6) {
      setErrMsg('Enter the 6-digit verification code');
      return;
    }
    setLoading(true);
    setErrMsg('');
    try {
      const res = await ApiClient.verifyEmail(trimmedEmail, trimmedCode);
      await completeAuth(res.token, res.user);
    } catch (err: any) {
      setErrMsg(err?.message || 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) return;
    setLoading(true);
    setErrMsg('');
    try {
      const res = await ApiClient.resendVerification(trimmedEmail);
      setInfoMsg(res.message);
    } catch (err: any) {
      setErrMsg(err?.message || 'Could not resend code');
    } finally {
      setLoading(false);
    }
  };

  if (user === undefined) {
    return null;
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.loginContainer}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View>
              <View style={styles.logoBadge}>
                <Ionicons name="shield-checkmark-outline" size={28} color="#3b6e52" />
              </View>
              <Text style={styles.subtitle}>Cloud Synced • Neon PostgreSQL</Text>
              <Text style={styles.title}>
                {mode === 'verify'
                  ? 'Verify Email'
                  : mode === 'signup'
                    ? 'Create Account'
                    : 'Welcome Back'}
              </Text>
              <Text style={styles.desc}>
                {mode === 'verify'
                  ? `Enter the 6-digit verification code sent to ${email}.`
                  : 'Sign in with your verified email to sync your income, outgoing, and notes.'}
              </Text>

              {mode !== 'verify' && (
                <View style={styles.modeTabs}>
                  <Pressable
                    onPress={() => {
                      setMode('login');
                      setErrMsg('');
                      setInfoMsg('');
                    }}
                    style={[styles.modeTab, mode === 'login' && styles.modeTabActive]}
                  >
                    <Text style={[styles.modeTabText, mode === 'login' && styles.modeTabTextActive]}>
                      Sign In
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setMode('signup');
                      setErrMsg('');
                      setInfoMsg('');
                    }}
                    style={[styles.modeTab, mode === 'signup' && styles.modeTabActive]}
                  >
                    <Text style={[styles.modeTabText, mode === 'signup' && styles.modeTabTextActive]}>
                      Create Account
                    </Text>
                  </Pressable>
                </View>
              )}

              {errMsg ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errMsg}</Text>
                </View>
              ) : null}

              {infoMsg ? (
                <View style={styles.infoBox}>
                  <Text style={styles.infoText}>{infoMsg}</Text>
                </View>
              ) : null}

              {mode === 'signup' && (
                <View style={styles.inputCard}>
                  <Text style={styles.inputLabel}>Full Name</Text>
                  <TextInput
                    value={name}
                    onChangeText={(t) => {
                      setName(t);
                      setErrMsg('');
                    }}
                    placeholder="Enter your name"
                    placeholderTextColor="#9ca3af"
                    style={styles.textInput}
                  />
                </View>
              )}

              {mode !== 'verify' ? (
                <>
                  <View style={styles.inputCard}>
                    <Text style={styles.inputLabel}>Email Address</Text>
                    <TextInput
                      value={email}
                      onChangeText={(t) => {
                        setEmail(t);
                        setErrMsg('');
                      }}
                      placeholder="you@example.com"
                      placeholderTextColor="#9ca3af"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoComplete="email"
                      style={styles.textInput}
                    />
                  </View>

                  <View style={styles.inputCard}>
                    <Text style={styles.inputLabel}>Password</Text>
                    <View style={styles.passwordRow}>
                      <TextInput
                        value={password}
                        onChangeText={(t) => {
                          setPassword(t);
                          setErrMsg('');
                        }}
                        placeholder="Min 6 characters"
                        placeholderTextColor="#9ca3af"
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                        style={[styles.textInput, { flex: 1 }]}
                      />
                      <Pressable
                        onPress={() => setShowPassword(!showPassword)}
                        style={{ padding: 4 }}
                      >
                        <Ionicons
                          name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={20}
                          color="#6e7378"
                        />
                      </Pressable>
                    </View>
                  </View>
                </>
              ) : (
                <View style={styles.inputCard}>
                  <Text style={styles.inputLabel}>6-Digit Verification Code</Text>
                  <TextInput
                    value={code}
                    onChangeText={(t) => {
                      setCode(t.replace(/[^0-9]/g, ''));
                      setErrMsg('');
                    }}
                    placeholder="123456"
                    placeholderTextColor="#9ca3af"
                    keyboardType="number-pad"
                    maxLength={6}
                    style={[styles.textInput, { letterSpacing: 6, fontSize: 20 }]}
                  />
                </View>
              )}

              <Pressable
                disabled={loading}
                style={({ pressed }) => [
                  styles.continueBtn,
                  pressed && { transform: [{ scale: 0.98 }], opacity: 0.92 },
                  loading && { opacity: 0.7 },
                ]}
                onPress={
                  mode === 'verify' ? handleVerify : mode === 'signup' ? handleSignup : handleLogin
                }
              >
                {loading ? (
                  <ActivityIndicator color="#181a1a" />
                ) : (
                  <>
                    <Text style={styles.continueText}>
                      {mode === 'verify'
                        ? 'Verify & Continue'
                        : mode === 'signup'
                          ? 'Create & Send Code'
                          : 'Sign In'}
                    </Text>
                    <Ionicons name="arrow-forward" size={18} color="#181a1a" />
                  </>
                )}
              </Pressable>

              {mode === 'verify' && (
                <View style={styles.verifyActions}>
                  <Pressable onPress={handleResend} disabled={loading}>
                    <Text style={styles.linkText}>Resend Code</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setMode('login');
                      setErrMsg('');
                      setInfoMsg('');
                    }}
                  >
                    <Text style={styles.linkTextMuted}>Back to Sign In</Text>
                  </Pressable>
                </View>
              )}
            </View>

            <Text style={styles.footerNote}>
              Encrypted session • Synced with Neon PostgreSQL
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <ThemeProvider value={DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal', headerShown: false }} />
      </Stack>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  loginContainer: {
    flexGrow: 1,
    padding: 24,
    justifyContent: 'space-between',
    paddingTop: 40,
  },
  logoBadge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    borderCurve: 'continuous',
    backgroundColor: '#e5f2ea',
    borderWidth: 1,
    borderColor: '#a9c8a2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  subtitle: { fontSize: 13, fontWeight: '600', color: '#3b6e52' },
  title: { fontSize: 28, fontWeight: '800', color: '#181a1a', marginTop: 4 },
  desc: { fontSize: 14, color: '#6e7378', lineHeight: 20, marginTop: 8, marginBottom: 18 },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: '#f6f6f7',
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 4,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#efefef',
  },
  modeTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
  },
  modeTabActive: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#efefef',
  },
  modeTabText: { fontSize: 13, fontWeight: '600', color: '#6e7378' },
  modeTabTextActive: { color: '#181a1a', fontWeight: '800' },
  errorBox: {
    padding: 12,
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: '#fbece8',
    marginBottom: 12,
  },
  errorText: { fontSize: 12, fontWeight: '600', color: '#b55647' },
  infoBox: {
    padding: 12,
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: '#e5f2ea',
    marginBottom: 12,
  },
  infoText: { fontSize: 12, fontWeight: '600', color: '#3b6e52' },
  inputCard: {
    backgroundColor: '#f6f6f7',
    borderWidth: 1,
    borderColor: '#efefef',
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 14,
    marginBottom: 12,
  },
  inputLabel: { fontSize: 11, fontWeight: '700', color: '#6e7378', marginBottom: 4 },
  textInput: { fontSize: 16, fontWeight: '700', color: '#181a1a', paddingVertical: 2 },
  passwordRow: { flexDirection: 'row', alignItems: 'center' },
  continueBtn: {
    marginTop: 8,
    backgroundColor: '#a9c8a2',
    borderRadius: 18,
    borderCurve: 'continuous',
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  continueText: { fontSize: 15, fontWeight: '800', color: '#181a1a' },
  verifyActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingHorizontal: 4,
  },
  linkText: { fontSize: 13, fontWeight: '700', color: '#3b6e52' },
  linkTextMuted: { fontSize: 13, fontWeight: '600', color: '#6e7378' },
  footerNote: { fontSize: 11, color: '#9ca3af', textAlign: 'center', marginTop: 24 },
});
