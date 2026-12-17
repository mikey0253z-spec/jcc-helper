'use client';

import { ChevronRight, User } from 'lucide-react';
import { useAuthUi } from './auth-ui';
import { useUserData } from './providers';
import { UserAvatar } from './user-avatar';

export function AccountCenter() {
  const { user, authLoading } = useUserData();
  const { openLogin, openAccount } = useAuthUi();
  const displayName = user ? user.nickname || user.email : '';

  return (
    <section className="me-account-card panel">
      {authLoading ? (
        <div className="loading-state"><span className="spinner" /> 正在读取登录状态…</div>
      ) : user ? (
        <button type="button" className="me-account-trigger" onClick={openAccount}>
          <UserAvatar user={user} className="me-account-avatar" />
          <span className="me-account-text">
            <b>{displayName}</b>
            <em>{user.nickname ? user.email : '点这里设置昵称'}</em>
          </span>
          <span className="me-account-go">账号设置 <ChevronRight size={16} /></span>
        </button>
      ) : (
        <button type="button" className="me-account-trigger" onClick={openLogin}>
          <span className="me-account-avatar is-guest"><User size={20} /></span>
          <span className="me-account-text">
            <b>登录 / 注册</b>
            <em>收藏换手机也不丢</em>
          </span>
          <span className="btn btn-primary btn-sm me-account-login">登录</span>
        </button>
      )}
    </section>
  );
}
