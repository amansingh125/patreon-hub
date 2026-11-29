import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, HealthStatus, setAuthToken, UserProfile } from '../services/api';
import { useToast } from './ToastContext';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  oauthLoading: boolean;
  retryingDb: boolean;
  health: HealthStatus | null;
  healthError: string | null;
  refreshUser: () => Promise<UserProfile | null>;
  refreshHealth: (retry?: boolean) => Promise<HealthStatus | null>;
  retryDatabaseConnection: () => Promise<boolean>;
  loginWithGitHub: () => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: (confirmUsername: string) => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [retryingDb, setRetryingDb] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const { showToast } = useToast();

  const refreshHealth = useCallback(async (retry = false): Promise<HealthStatus | null> => {
    try {
      const data = await api.getHealth(retry);
      setHealth(data);
      setHealthError(null);
      return data;
    } catch (error) {
      setHealthError(
        error instanceof Error ? error.message : 'Unable to reach backend API (/api/health).'
      );
      return null;
    }
  }, []);

  const refreshUser = useCallback(async (): Promise<UserProfile | null> => {
    try {
      const { user: fetchedUser } = await api.getCurrentUser();
      setUser(fetchedUser);
      return fetchedUser;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      setLoading(true);
      await Promise.all([refreshHealth(), refreshUser()]);
      if (active) setLoading(false);
    }
    init();
    return () => {
      active = false;
    };
  }, [refreshHealth, refreshUser]);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      const origin = event.origin;
      const isAllowedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.includes('localhost');

      if (!isAllowedOrigin) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        if (typeof event.data.token === 'string' && event.data.token) {
          setAuthToken(event.data.token);
        }
        const loadedUser = await refreshUser();
        setOauthLoading(false);
        if (loadedUser) {
          showToast(`Signed in as @${loadedUser.username}`, 'success');
        }
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        setOauthLoading(false);
        showToast(event.data.error || 'GitHub sign-in did not complete.', 'error');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [refreshUser, showToast]);

  const loginWithGitHub = useCallback(async () => {
    setOauthLoading(true);
    try {
      const { url } = await api.getGitHubAuthUrl();
      const popup = window.open(url, 'github_oauth_popup', 'width=600,height=700');
      if (!popup) {
        setOauthLoading(false);
        showToast('Please allow popups for this site to sign in with GitHub.', 'error');
        return;
      }

      const timer = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(timer);
          setOauthLoading(false);
        }
      }, 600);
    } catch (error) {
      setOauthLoading(false);
      const message =
        error instanceof Error ? error.message : 'Unable to start GitHub sign-in.';
      showToast(message, 'error');
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Clear local session regardless
    } finally {
      setAuthToken(null);
      setUser(null);
      showToast('Signed out of Patreon Hub.', 'info');
    }
  }, [showToast]);

  const deleteAccount = useCallback(
    async (confirmUsername: string) => {
      await api.deleteAccount(confirmUsername);
      setAuthToken(null);
      setUser(null);
      showToast('Your Patreon Hub account has been permanently deleted.', 'info');
    },
    [showToast]
  );

  const retryDatabaseConnection = useCallback(async (): Promise<boolean> => {
    setRetryingDb(true);
    try {
      const data = await refreshHealth(true);
      if (data?.mongoConnected) {
        showToast('MongoDB Atlas connected successfully.', 'success');
        await refreshUser();
        return true;
      }
      showToast(
        'Still unable to reach MongoDB Atlas. Verify 0.0.0.0/0 is active in Atlas Network Access.',
        'error'
      );
      return false;
    } finally {
      setRetryingDb(false);
    }
  }, [refreshHealth, refreshUser, showToast]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        oauthLoading,
        retryingDb,
        health,
        healthError,
        refreshUser,
        refreshHealth,
        retryDatabaseConnection,
        loginWithGitHub,
        logout,
        deleteAccount,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
