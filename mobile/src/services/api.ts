import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_KEY = '@mymoney_auth_token';

export function getApiBaseUrl(): string {
  return (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/+$/, '');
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
  const token = await getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers,
  });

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
