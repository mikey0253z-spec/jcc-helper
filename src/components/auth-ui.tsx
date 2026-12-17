'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { AccountDialog } from './account-dialog';

export type AuthModalMode = 'login' | 'account';

interface AuthUiContextValue {
  mode: AuthModalMode | null;
  openLogin: () => void;
  openAccount: () => void;
  closeAuth: () => void;
}

const AuthUiContext = createContext<AuthUiContextValue | null>(null);

export function useAuthUi() {
  const ctx = useContext(AuthUiContext);
  if (!ctx) throw new Error('useAuthUi 必须在 AuthUiProvider 内使用');
  return ctx;
}

export function AuthUiProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<AuthModalMode | null>(null);
  const openLogin = useCallback(() => setMode('login'), []);
  const openAccount = useCallback(() => setMode('account'), []);
  const closeAuth = useCallback(() => setMode(null), []);
  const value = useMemo<AuthUiContextValue>(
    () => ({ mode, openLogin, openAccount, closeAuth }),
    [closeAuth, mode, openAccount, openLogin],
  );

  return (
    <AuthUiContext.Provider value={value}>
      {children}
      {mode ? <AccountDialog mode={mode} onClose={closeAuth} /> : null}
    </AuthUiContext.Provider>
  );
}
