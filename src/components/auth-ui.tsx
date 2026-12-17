'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { AccountDialog } from './account-dialog';

export type AuthModalMode = 'login' | 'account';
export type AccountSection = 'profile' | 'security' | 'sync';

interface AuthUiContextValue {
  mode: AuthModalMode | null;
  accountSection: AccountSection;
  openLogin: () => void;
  openAccount: (section?: AccountSection) => void;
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
  const [accountSection, setAccountSection] = useState<AccountSection>('profile');
  const openLogin = useCallback(() => setMode('login'), []);
  const openAccount = useCallback((section: AccountSection = 'profile') => {
    setAccountSection(section);
    setMode('account');
  }, []);
  const closeAuth = useCallback(() => setMode(null), []);
  const value = useMemo<AuthUiContextValue>(
    () => ({ mode, accountSection, openLogin, openAccount, closeAuth }),
    [accountSection, closeAuth, mode, openAccount, openLogin],
  );

  return (
    <AuthUiContext.Provider value={value}>
      {children}
      {mode ? <AccountDialog mode={mode} initialSection={accountSection} onClose={closeAuth} /> : null}
    </AuthUiContext.Provider>
  );
}
