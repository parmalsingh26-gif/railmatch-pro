import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiFetch, clearSessionStorage, getAuthToken } from '../lib/api';
import type { TransferRequestData, UserProfileData } from '../types';

interface UserContextType {
  user: UserProfileData | null;
  transferRequest: TransferRequestData | null;
  setUser: (user: UserProfileData | null) => void;
  setTransferRequest: (req: TransferRequestData | null) => void;
  logout: () => void;
  refreshSession: () => Promise<void>;
  loading: boolean;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfileData | null>(null);
  const [transferRequest, setTransferRequest] = useState<TransferRequestData | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    clearSessionStorage();
    setUser(null);
    setTransferRequest(null);
  }, []);

  const refreshSession = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setTransferRequest(null);
      setLoading(false);
      return;
    }

    try {
      const { ok, status, data } = await apiFetch('/api/auth/me');
      if (ok && data?.user) {
        setUser(data.user);
        setTransferRequest(data.transferRequest || null);
      } else if (status === 401 || status === 403) {
        clearSessionStorage();
        setUser(null);
        setTransferRequest(null);
      }
    } catch (error) {
      console.error('Failed to verify session:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  return (
    <UserContext.Provider value={{ user, transferRequest, setUser, setTransferRequest, logout, refreshSession, loading }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
}
