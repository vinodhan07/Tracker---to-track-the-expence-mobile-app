import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const TOKEN_KEY = '@mymoney_auth_token';

export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured && !configured.includes('localhost') && !configured.includes('127.0.0.1')) {
    return configured.replace(/\/+$/, '');
  }

  // In Expo Go / dev builds, extract the PC's LAN IP from Metro's hostUri (e.g. "192.168.1.15:8081")
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants.manifest2 as any)?.extra?.expoGo?.debuggerHost ||
    (Constants as any).manifest?.debuggerHost;

  if (typeof hostUri === 'string' && hostUri.length > 0) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:4000`;
    }
  }

  // Android Emulator maps 10.0.2.2 -> host PC localhost
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:4000';
  }

  return (configured || 'http://localhost:4000').replace(/\/+$/, '');
}

export async function getAuthToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function setAuthToken(token: string | null): Promise<void> {
  if (token) {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } else {
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path}`;
  const token = await getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
  } catch (err: any) {
    clearTimeout(timer);
    const reason =
      err?.name === 'AbortError'
        ? 'Request timed out'
        : err?.message || 'Network connection failed';
    throw new Error(
      `Cannot reach server at ${baseUrl} (${reason}). Start the backend server ("cd server && npm run dev") and ensure your device & PC are on the same Wi-Fi.`
    );
  }
  clearTimeout(timer);

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      requiresVerification?: boolean;
      email?: string;
    };
    err.status = res.status;
    err.requiresVerification = data?.requiresVerification;
    err.email = data?.email;
    throw err;
  }
  return data as T;
}

export interface AuthUserResponse {
  token: string;
  user: {
    id: string;
    email: string;
    name: string;
    emailVerified: boolean;
  };
}

export const ApiClient = {
  signup(displayName: string, email: string, password: string) {
    return request<{ message: string; requiresVerification: boolean; email: string }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ displayName, email, password }),
    });
  },

  verifyEmail(email: string, code: string) {
    return request<AuthUserResponse>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });
  },

  resendVerification(email: string) {
    return request<{ message: string }>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  login(email: string, password: string) {
    return request<AuthUserResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  pullSync() {
    return request<{
      categories: any[];
      transactions: any[];
      pendingItems: any[];
      pendingPayments: any[];
    }>('/sync/pull');
  },

  pushSync(payload: {
    categories: any[];
    transactions: any[];
    pendingItems: any[];
    pendingPayments: any[];
  }) {
    return request<{ ok: boolean; syncedAt: number }>('/sync/push', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
