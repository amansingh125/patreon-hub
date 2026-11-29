export interface UserProfile {
  id: string;
  name: string;
  email: string;
  username: string;
  profileImage: string;
  coverImage: string;
  bio: string;
  tagline: string;
  chaiPrice: number;
  upiId: string;
  upiQrImage: string;
  upiQrUrl: string;
  hasUploadedQr: boolean;
  githubId: string;
  createdAt: string;
}

export interface PublicCreator {
  name: string;
  username: string;
  profileImage: string;
  coverImage: string;
  tagline: string;
  bio: string;
  chaiPrice: number;
  upiId?: string;
  upiQrUrl?: string;
  totalRaised?: number;
  supportersCount?: number;
  createdAt?: string;
}

export interface PaymentRecord {
  _id?: string;
  id?: string;
  creatorUsername: string;
  supporterName: string;
  supporterMessage: string;
  amount: number;
  currency: string;
  paymentMethod?: 'razorpay' | 'upi';
  utrNumber?: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  status: 'created' | 'pending_upi' | 'paid' | 'failed';
  date: string;
}

export interface HealthStatus {
  status: string;
  mongoConnected: boolean;
  mongoConfigured: boolean;
  mongoError: string | null;
  mongoErrorKind?: 'missing_uri' | 'auth_failed' | 'ip_whitelist' | 'network_error' | null;
  githubOAuthConfigured: boolean;
  razorpayConfigured: boolean;
}

let inMemoryAuthToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'XMLHttpRequest');

  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (inMemoryAuthToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return data as T;
}

export const api = {
  getHealth: (retry = false) =>
    request<HealthStatus>(retry ? '/api/health?retry=1' : '/api/health'),

  getGitHubAuthUrl: () =>
    request<{ url: string; redirectUri: string }>('/api/auth/github/url'),

  getCurrentUser: () => request<{ user: UserProfile }>('/api/auth/me'),

  deleteAccount: (confirmUsername: string) =>
    request<{ deleted: boolean }>('/api/auth/me', {
      method: 'DELETE',
      body: JSON.stringify({ confirmUsername }),
    }),

  logout: () => request<{ success: boolean }>('/api/auth/logout', { method: 'POST' }),

  listCreators: (q?: string) => {
    const trimmed = q?.trim();
    const url = trimmed ? `/api/creators?q=${encodeURIComponent(trimmed)}` : '/api/creators';
    return request<{ creators: PublicCreator[]; dbConnected: boolean }>(url);
  },

  getCreatorByUsername: (username: string) =>
    request<{
      creator: PublicCreator;
      stats: { totalRaised: number; supportersCount: number };
      supporters: PaymentRecord[];
    }>(`/api/creators/${encodeURIComponent(username)}`),

  updateProfile: (payload: {
    name: string;
    username: string;
    tagline: string;
    bio: string;
    chaiPrice: number;
    profileImage: string;
    coverImage: string;
    upiId: string;
    upiQrImage: string;
    upiQrUploadDataUrl?: string;
    clearUploadedQr?: boolean;
  }) =>
    request<{ user: UserProfile }>('/api/creators/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  createRazorpayOrder: (payload: {
    creatorUsername: string;
    supporterName: string;
    supporterMessage: string;
    amount: number;
  }) =>
    request<{
      orderId: string;
      amount: number;
      currency: string;
      keyId: string;
      creatorName: string;
      creatorUsername: string;
    }>('/api/payments/create-order', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyRazorpayPayment: (payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) =>
    request<{ verified: boolean; payment: PaymentRecord }>('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  markPaymentFailed: (orderId: string) =>
    request<{ recorded: boolean }>('/api/payments/fail', {
      method: 'POST',
      body: JSON.stringify({ razorpay_order_id: orderId }),
    }),

  reportUpiPayment: (payload: {
    creatorUsername: string;
    supporterName: string;
    supporterMessage: string;
    amount: number;
    utrNumber: string;
  }) =>
    request<{ payment: PaymentRecord }>('/api/payments/upi-report', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resolveUpiPayment: (paymentId: string, action: 'confirm' | 'reject') =>
    request<{ payment: PaymentRecord }>(
      `/api/payments/${encodeURIComponent(paymentId)}/upi-status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      }
    ),

  deletePayment: (paymentId: string) =>
    request<{ deleted: boolean; id: string }>(
      `/api/payments/${encodeURIComponent(paymentId)}`,
      {
        method: 'DELETE',
      }
    ),

  getPaymentReceipt: (paymentId: string) =>
    request<{ payment: PaymentRecord }>(`/api/payments/receipt/${encodeURIComponent(paymentId)}`),

  getMyPayments: () =>
    request<{
      payments: PaymentRecord[];
      stats: { totalRaised: number; supportersCount: number };
    }>('/api/payments/mine'),
};
