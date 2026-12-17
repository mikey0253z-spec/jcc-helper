'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ArrowRight, Check, ChevronRight, Cloud, LogOut, Mail, RefreshCw, User, X } from 'lucide-react';
import type { User as UserType } from '@/lib/types';
import { useToast, useUserData } from './providers';
import { useFocusTrap } from '@/lib/use-focus-trap';

function extractError(data: unknown, fallback: string): string {
  if (data && typeof data === 'object') {
    const obj = data as { error?: { message?: string }; msg?: string };
    return obj.error?.message || obj.msg || fallback;
  }
  return fallback;
}

type AccountModal = 'login' | 'account' | null;

export function AccountCenter() {
  const { toast } = useToast();
  const { user, authLoading, syncing, lastSyncAt, refreshUser, logout } = useUserData();

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [loginMode, setLoginMode] = useState<'code' | 'password'>('code');
  const [loginStep, setLoginStep] = useState<'email' | 'code'>('email');
  const [devCode, setDevCode] = useState('');
  const [mailConfigured, setMailConfigured] = useState<boolean | null>(null);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [loginError, setLoginError] = useState('');

  const [nickname, setNickname] = useState('');
  const [savingNickname, setSavingNickname] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [modal, setModal] = useState<AccountModal>(null);
  const modalRef = useRef<HTMLElement>(null);
  useFocusTrap(Boolean(modal), modalRef);

  useEffect(() => {
    if (user) setNickname(user.nickname || '');
  }, [user]);

  useEffect(() => {
    if (user && modal === 'login') setModal(null);
  }, [modal, user]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((value) => (value <= 1 ? 0 : value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (!modal) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setModal(null);
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [modal]);

  async function sendOtp(event?: FormEvent) {
    event?.preventDefault();
    if (sending || cooldown > 0) return;
    const target = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(target)) {
      setLoginError('请填写正确的邮箱地址');
      return;
    }
    setSending(true);
    setLoginError('');
    try {
      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: target, purpose: 'login' }),
        credentials: 'same-origin',
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setLoginError(extractError(data, '验证码发送失败，请稍后再试'));
        return;
      }
      setMailConfigured(Boolean(data.mailConfigured));
      setDevCode(data.devCode || '');
      setLoginStep('code');
      setCooldown(data.retryAfterSeconds || 60);
      setCode('');
      toast(
        data.mailConfigured ? '验证码已发送，请查收邮箱（也看看垃圾箱）' : '当前未配置邮件服务，验证码显示在输入框下方',
        'success',
      );
    } catch {
      setLoginError('网络不太稳定，请稍后再试');
    } finally {
      setSending(false);
    }
  }

  async function verifyOtp(event: FormEvent) {
    event.preventDefault();
    if (verifying) return;
    const target = email.trim().toLowerCase();
    const value = code.trim();
    if (!/^\d{6}$/.test(value)) {
      setLoginError('请输入 6 位数字验证码');
      return;
    }
    setVerifying(true);
    setLoginError('');
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: target, code: value }),
        credentials: 'same-origin',
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setLoginError(extractError(data, '登录失败，请检查验证码'));
        return;
      }
      await refreshUser();
      toast(data.isNew ? '账号已创建，本机收藏已合并进账号' : '登录成功，收藏与预定已同步', 'success');
      setLoginStep('email');
      setCode('');
      setDevCode('');
      setCooldown(0);
    } catch {
      setLoginError('网络不太稳定，请稍后再试');
    } finally {
      setVerifying(false);
    }
  }

  async function loginWithPassword(event?: FormEvent) {
    event?.preventDefault();
    if (verifying) return;
    const target = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(target)) {
      setLoginError('请填写正确的邮箱地址');
      return;
    }
    if (!password) {
      setLoginError('请输入密码');
      return;
    }
    setVerifying(true);
    setLoginError('');
    try {
      const res = await fetch('/api/auth/password/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: target, password }),
        credentials: 'same-origin',
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setLoginError(extractError(data, '邮箱或密码不正确'));
        return;
      }
      await refreshUser();
      toast('登录成功，收藏与预定已同步', 'success');
      setPassword('');
      setLoginMode('code');
      setLoginStep('email');
    } catch {
      setLoginError('网络不太稳定，请稍后再试');
    } finally {
      setVerifying(false);
    }
  }

  async function savePassword() {
    if (newPassword.length < 8) {
      toast('密码至少需要 8 位', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: newPassword }),
        credentials: 'same-origin',
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast(extractError(data, '密码保存失败'), 'error');
        return;
      }
      setNewPassword('');
      toast('密码已保存，下次可以直接用邮箱 + 密码登录', 'success');
    } catch {
      toast('网络不太稳定，请稍后再试', 'error');
    } finally {
      setSavingPassword(false);
    }
  }

  async function saveNickname() {
    const value = nickname.trim();
    if (value && !/^[\u4e00-\u9fa5A-Za-z0-9_]{2,12}$/.test(value)) {
      toast('昵称需为 2–12 位中英文、数字或下划线', 'error');
      return;
    }
    setSavingNickname(true);
    try {
      const res = await fetch('/api/me', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nickname: value }),
        credentials: 'same-origin',
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        toast(extractError(data, '昵称保存失败'), 'error');
        return;
      }
      await refreshUser();
      toast(value ? '昵称已保存' : '已恢复显示邮箱', 'success');
    } catch {
      toast('网络不太稳定，请稍后再试', 'error');
    } finally {
      setSavingNickname(false);
    }
  }

  async function handleLogout() {
    await logout();
    setModal(null);
    setNickname('');
    toast('已退出登录，本机收藏仍保留', 'info');
  }

  const displayName = user ? user.nickname || user.email : '';
  const initial = (displayName || '?').trim().slice(0, 1).toUpperCase();

  return (
    <>
      <section className="me-account-card panel">
        {authLoading ? (
          <div className="loading-state"><span className="spinner" /> 正在读取登录状态…</div>
        ) : user ? (
          <button type="button" className="me-account-trigger" onClick={() => setModal('account')}>
            <span className="me-account-avatar">{initial}</span>
            <span className="me-account-text">
              <b>{displayName}</b>
              <em>{user.nickname ? user.email : '点这里设置昵称'}</em>
            </span>
            <span className="me-account-go">账号设置 <ChevronRight size={16} /></span>
          </button>
        ) : (
          <button type="button" className="me-account-trigger" onClick={() => setModal('login')}>
            <span className="me-account-avatar is-guest"><User size={20} /></span>
            <span className="me-account-text">
              <b>登录 / 注册</b>
              <em>收藏换手机也不丢</em>
            </span>
            <span className="btn btn-primary btn-sm me-account-login">登录</span>
          </button>
        )}
      </section>

      {modal === 'login' && !user ? (
        <div className="modal-backdrop me-account-backdrop" role="presentation" onMouseDown={() => setModal(null)}>
          <section ref={modalRef} className="modal-card me-account-dialog" role="dialog" aria-modal="true" aria-label="登录 / 注册" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="modal-x" onClick={() => setModal(null)} aria-label="关闭登录弹窗" autoFocus>
              <X size={18} />
            </button>
            <div className="login-panel">
              <div className="account-card-head">
                <span className="account-big-icon"><User size={21} /></span>
                <div>
                  <h2>登录 / 注册</h2>
                  <p>只需邮箱验证码，第一次使用会自动创建账号。登录是为了让收藏、预定和阵容码收藏跨设备同步。</p>
                </div>
              </div>
              <form
                className="login-form"
                onSubmit={(event) => {
                  if (loginMode === 'password') {
                    void loginWithPassword(event);
                    return;
                  }
                  if (loginStep === 'email') {
                    void sendOtp(event);
                    return;
                  }
                  void verifyOtp(event);
                }}
              >
                <label className="login-field">
                  <span>邮箱</span>
                  <div className="login-input-wrap">
                    <Mail size={16} />
                    <input
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="常用邮箱，QQ 邮箱 / 163 等都可以"
                      autoComplete="email"
                      maxLength={254}
                      disabled={loginMode === 'code' && loginStep === 'code'}
                    />
                  </div>
                </label>

                {loginMode === 'password' ? (
                  <label className="login-field">
                    <span>密码</span>
                    <div className="login-input-wrap">
                      <Check size={16} />
                      <input
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="输入登录密码"
                        autoComplete="current-password"
                        maxLength={128}
                        autoFocus
                      />
                    </div>
                  </label>
                ) : null}

                {loginMode === 'code' && loginStep === 'code' ? (
                  <>
                    <label className="login-field">
                      <span>验证码</span>
                      <div className="login-input-wrap">
                        <Check size={16} />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={code}
                          onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="6 位数字验证码"
                          autoComplete="one-time-code"
                          maxLength={6}
                          autoFocus
                        />
                      </div>
                    </label>
                    {devCode ? (
                      <div className="dev-code-box">
                        <span>未配置邮件服务，本次验证码</span>
                        <code>{devCode}</code>
                        <button type="button" className="btn btn-sm" onClick={() => setCode(devCode)}>
                          填入
                        </button>
                      </div>
                    ) : (
                      <p className="login-hint">
                        验证码已发送到 {email}，10 分钟内有效。没收到请看看垃圾箱 / 广告邮件。
                      </p>
                    )}
                  </>
                ) : null}

                {loginError ? <p className="login-error">{loginError}</p> : null}
                {mailConfigured === false ? <p className="login-hint">当前环境未配置邮件服务，验证码会直接显示在表单中。</p> : null}

                {loginMode === 'password' ? (
                  <button type="submit" className="btn btn-primary btn-lg login-submit" disabled={verifying}>
                    {verifying ? '正在登录…' : '用密码登录'} <ArrowRight size={16} />
                  </button>
                ) : loginStep === 'email' ? (
                  <button type="submit" className="btn btn-primary btn-lg login-submit" disabled={sending}>
                    {sending ? '正在发送…' : '获取验证码'} <ArrowRight size={16} />
                  </button>
                ) : (
                  <div className="login-code-actions">
                    <button type="submit" className="btn btn-primary btn-lg" disabled={verifying}>
                      {verifying ? '正在验证…' : '继续，登录 / 注册'}
                    </button>
                    <button type="button" className="btn" onClick={() => sendOtp()} disabled={cooldown > 0 || sending}>
                      {cooldown > 0 ? `${cooldown} 秒后可重发` : '重新获取验证码'}
                    </button>
                  </div>
                )}
              </form>
              <button
                type="button"
                className="login-mode-switch"
                onClick={() => {
                  setLoginMode((mode) => (mode === 'code' ? 'password' : 'code'));
                  setLoginError('');
                  setPassword('');
                  if (loginMode === 'password') setLoginStep('email');
                }}
              >
                {loginMode === 'code' ? '已经设置过密码？用邮箱 + 密码登录' : '没有设置密码？用邮箱验证码登录'}
              </button>
              <p className="login-foot">
                继续即表示你同意本站的 <Link href="/privacy">隐私说明</Link>。登录不会读取或绑定你的游戏账号。
              </p>
            </div>
          </section>
        </div>
      ) : null}

      {modal === 'account' && user ? (
        <div className="modal-backdrop me-account-backdrop" role="presentation" onMouseDown={() => setModal(null)}>
          <section ref={modalRef} className="modal-card me-account-dialog" role="dialog" aria-modal="true" aria-label="账号设置" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="modal-x" onClick={() => setModal(null)} aria-label="关闭账号设置" autoFocus>
              <X size={18} />
            </button>
            <UserPanel
              user={user}
              syncing={syncing}
              lastSyncAt={lastSyncAt}
              nickname={nickname}
              setNickname={setNickname}
              savingNickname={savingNickname}
              onSaveNickname={saveNickname}
              newPassword={newPassword}
              setNewPassword={setNewPassword}
              savingPassword={savingPassword}
              onSavePassword={savePassword}
              onRefresh={async () => {
                await refreshUser();
                toast('账号数据已刷新', 'success');
              }}
              onLogout={handleLogout}
            />
          </section>
        </div>
      ) : null}
    </>
  );
}

function UserPanel({
  user,
  syncing,
  lastSyncAt,
  nickname,
  setNickname,
  savingNickname,
  onSaveNickname,
  newPassword,
  setNewPassword,
  savingPassword,
  onSavePassword,
  onRefresh,
  onLogout,
}: {
  user: UserType;
  syncing: boolean;
  lastSyncAt: number | null;
  nickname: string;
  setNickname: (value: string) => void;
  savingNickname: boolean;
  onSaveNickname: () => void;
  newPassword: string;
  setNewPassword: (value: string) => void;
  savingPassword: boolean;
  onSavePassword: () => void;
  onRefresh: () => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const initial = (user.nickname || user.email || '?').slice(0, 1).toUpperCase();
  return (
    <div className="user-panel">
      <div className="account-profile">
        <span className="account-profile-avatar">{initial}</span>
        <div className="account-profile-main">
          <h2>{user.nickname || '已登录'}</h2>
          <p>{user.email}</p>
        </div>
        <span className={clsx('sync-pill', (syncing || lastSyncAt) && 'is-on')}>
          <Cloud size={14} /> {syncing ? '同步中…' : lastSyncAt ? `已同步 ${new Date(lastSyncAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}` : '云端同步已开启'}
        </span>
      </div>
      <div className="account-nickname-row">
        <label>
          <span>昵称（选填）</span>
          <input
            type="text"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            maxLength={12}
            placeholder="2–12 位中英文、数字或下划线"
          />
        </label>
        <button type="button" className="btn" onClick={onSaveNickname} disabled={savingNickname}>
          {savingNickname ? '保存中…' : '保存昵称'}
        </button>
      </div>
      <div className="account-nickname-row account-password-row">
        <label>
          <span>设置 / 修改登录密码（选填）</span>
          <input
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            maxLength={128}
            placeholder="至少 8 位，设置后可用邮箱 + 密码登录"
            autoComplete="new-password"
          />
        </label>
        <button type="button" className="btn" onClick={onSavePassword} disabled={savingPassword || newPassword.length < 8}>
          {savingPassword ? '保存中…' : '保存密码'}
        </button>
      </div>
      <div className="account-actions">
        <button type="button" className="btn" onClick={() => void onRefresh()} disabled={syncing}>
          <RefreshCw size={14} className={syncing ? 'spin' : ''} /> 立即同步
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => void onLogout()}>
          <LogOut size={14} /> 退出登录
        </button>
      </div>
    </div>
  );
}
