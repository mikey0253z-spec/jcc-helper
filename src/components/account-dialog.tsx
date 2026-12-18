'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import {
  ArrowRight,
  Check,
  Cloud,
  Eye,
  EyeOff,
  Flag,
  Info,
  KeyRound,
  Mail,
  QrCode,
  RefreshCw,
  Shield,
  ShieldCheck,
  Star,
  User,
  UserRound,
  X,
} from 'lucide-react';
import { maskEmail } from '@/lib/profile';
import type { AccountSection } from './auth-ui';
import { useToast, useUserData } from './providers';
import { useFocusTrap } from '@/lib/use-focus-trap';
import { UserAvatar } from './user-avatar';

function extractError(data: unknown, fallback: string): string {
  if (data && typeof data === 'object') {
    const obj = data as { error?: { message?: string }; msg?: string };
    return obj.error?.message || obj.msg || fallback;
  }
  return fallback;
}

const SECTIONS: { key: AccountSection; label: string; icon: ReactNode }[] = [
  { key: 'profile', label: '个人资料', icon: <UserRound size={16} aria-hidden="true" /> },
  { key: 'security', label: '账号安全', icon: <Shield size={16} aria-hidden="true" /> },
  { key: 'sync', label: '数据同步', icon: <Cloud size={16} aria-hidden="true" /> },
];

export function AccountDialog({
  mode,
  initialSection = 'profile',
  onClose,
}: {
  mode: 'login' | 'account';
  initialSection?: AccountSection;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const { user, refreshUser } = useUserData();
  const modalRef = useRef<HTMLElement>(null);
  useFocusTrap(true, modalRef);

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

  useEffect(() => {
    if (mode === 'login' && user) onClose();
  }, [mode, onClose, user]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((value) => (value <= 1 ? 0 : value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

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
      onClose();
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
      onClose();
    } catch {
      setLoginError('网络不太稳定，请稍后再试');
    } finally {
      setVerifying(false);
    }
  }

  if (mode === 'login' && user) return null;
  if (mode === 'account' && !user) return null;

  return (
    <div className="modal-backdrop me-account-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        ref={modalRef}
        className={clsx('modal-card me-account-dialog', mode === 'account' && 'cy-account-dialog')}
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'login' ? '登录 / 注册' : '账号设置'}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {mode === 'login' ? (
          <>
            <button type="button" className="modal-x" onClick={onClose} aria-label="关闭账号弹窗" autoFocus>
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
                setLoginMode((value) => (value === 'code' ? 'password' : 'code'));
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
          </>
        ) : user ? (
          <>
            <header className="cy-account-head">
              <div className="cy-account-head-bg" aria-hidden="true">
                <span className="cy-account-head-glow" />
                <svg className="cy-account-head-lines" viewBox="0 0 720 140" preserveAspectRatio="xMidYMid slice">
                  <g fill="none" stroke="currentColor" strokeWidth="1">
                    <path d="M300 128 C 410 84, 520 68, 690 26" />
                    <path d="M270 154 C 410 108, 560 94, 760 42" />
                    <circle cx="606" cy="80" r="86" />
                    <circle cx="606" cy="80" r="128" />
                    <circle cx="606" cy="80" r="174" />
                  </g>
                </svg>
              </div>
              <div className="cy-account-head-main">
                <span className="cy-account-avatar">
                  <UserAvatar user={user} className="cy-account-avatar-face" />
                  <span className="cy-account-online" aria-hidden="true" />
                </span>
                <div className="cy-account-head-copy">
                  <b>{user.nickname?.trim() || '棋逢对手'}</b>
                  <span>{maskEmail(user.email)}</span>
                </div>
              </div>
              <button
                type="button"
                className="cy-account-close"
                onClick={onClose}
                aria-label="关闭账号设置"
                autoFocus
              >
                <X size={18} />
              </button>
            </header>
            <div className="cy-account-body">
              <h2 className="cy-account-title">账号设置</h2>
              <UserPanel initialSection={initialSection} onClose={onClose} />
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
}

function formatSyncTime(ts: number) {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function UserPanel({ initialSection, onClose }: { initialSection: AccountSection; onClose: () => void }) {
  const { toast } = useToast();
  const { user, hasPassword, syncing, syncError, lastSyncAt, refreshUser, syncNow } = useUserData();
  const [section, setSection] = useState<AccountSection>(initialSection);
  const [nickname, setNickname] = useState(user?.nickname || '');
  const [nicknameError, setNicknameError] = useState('');
  const [savingNickname, setSavingNickname] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setSection(initialSection);
    setPasswordOpen(false);
    setPasswordError('');
  }, [initialSection]);

  useEffect(() => {
    if (user) setNickname(user.nickname || '');
  }, [user]);

  if (!user) return null;

  function switchSection(next: AccountSection) {
    setSection(next);
    setPasswordOpen(false);
    setPasswordError('');
    setShowPassword(false);
  }

  function openPasswordForm() {
    setPasswordOpen(true);
    setPasswordError('');
    setNewPassword('');
    setShowPassword(false);
  }

  function closePasswordForm() {
    setPasswordOpen(false);
    setPasswordError('');
    setNewPassword('');
    setShowPassword(false);
  }

  async function handleNicknameSubmit(event: FormEvent) {
    event.preventDefault();
    if (savingNickname) return;
    const value = nickname.trim();
    if (value && !/^[\u4e00-\u9fa5A-Za-z0-9_]{2,12}$/.test(value)) {
      setNicknameError('昵称需为 2–12 位中英文、数字或下划线');
      toast('昵称需为 2–12 位中英文、数字或下划线', 'error');
      return;
    }
    setNicknameError('');
    setSavingNickname(true);
    try {
      const res = await fetch('/api/me', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nickname: value }),
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        const message = extractError(data, '昵称保存失败');
        setNicknameError(message);
        toast(message, 'error');
        return;
      }
      setNickname(value);
      await refreshUser();
      toast(value ? '昵称已保存' : '已恢复默认昵称', 'success');
    } catch {
      setNicknameError('网络不太稳定，请稍后再试');
      toast('网络不太稳定，请稍后再试', 'error');
    } finally {
      setSavingNickname(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent) {
    event.preventDefault();
    if (savingPassword) return;
    const value = newPassword;
    if (value.length < 8 || value.length > 128) {
      setPasswordError('密码长度需为 8–128 位');
      return;
    }
    setPasswordError('');
    setSavingPassword(true);
    try {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: value }),
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        const message = extractError(data, '密码保存失败');
        setPasswordError(message);
        toast(message, 'error');
        return;
      }
      closePasswordForm();
      await refreshUser();
      toast('密码已保存，下次可以直接用邮箱 + 密码登录', 'success');
    } catch {
      setPasswordError('网络不太稳定，请稍后再试');
      toast('网络不太稳定，请稍后再试', 'error');
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleSync() {
    if (syncing) return;
    const ok = await syncNow();
    toast(ok ? '账号数据已同步' : '同步没有完成，请稍后重试', ok ? 'success' : 'error');
  }

  const syncStatus = syncing ? '正在同步…' : syncError ? '同步失败' : lastSyncAt ? '已同步' : '尚未同步';
  const syncDetail = lastSyncAt
    ? `最近同步时间 ${formatSyncTime(lastSyncAt)}`
    : syncError
      ? '最近一次同步没有完成，可以稍后重试。'
      : '还没有完成过一次同步，点击右侧按钮立即同步。';

  return (
    <div className="cy-account-panel">
      <div className="cy-account-tabs" role="tablist" aria-label="账号设置分类">
        {SECTIONS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={section === item.key}
            className={clsx('cy-account-tab', section === item.key && 'is-on')}
            onClick={() => switchSection(item.key)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {section === 'profile' ? (
        <form
          className="cy-account-pane"
          role="tabpanel"
          aria-label="个人资料"
          onSubmit={(event) => void handleNicknameSubmit(event)}
          noValidate
        >
          <div className="cy-account-field">
            <label htmlFor="pc-account-nickname">
              昵称 <span>选填</span>
            </label>
            <div className="cy-account-input-shell">
              <input
                id="pc-account-nickname"
                type="text"
                value={nickname}
                onChange={(event) => {
                  setNickname(event.target.value);
                  if (nicknameError) setNicknameError('');
                }}
                maxLength={12}
                placeholder="2–12 位中英文、数字或下划线"
                autoComplete="nickname"
                aria-invalid={Boolean(nicknameError)}
                aria-describedby="cy-account-nickname-help"
              />
              <span className="cy-account-char">{nickname.length} / 12</span>
            </div>
            <p
              id="cy-account-nickname-help"
              className={clsx('cy-account-hint', nicknameError && 'is-error')}
            >
              {nicknameError || '可使用 2–12 位中英文、数字或下划线。留空可恢复默认昵称。'}
            </p>
            <p className="cy-account-info">
              <Info size={15} aria-hidden="true" />
              头像来自登录邮箱，修改昵称不会更改游戏内的名字。
            </p>
          </div>
          <div className="cy-account-foot">
            <button type="button" className="cy-btn cy-btn-ghost" onClick={onClose}>
              关闭
            </button>
            <button type="submit" className="cy-btn cy-btn-primary" disabled={savingNickname}>
              {savingNickname ? '保存中…' : '保存昵称'}
            </button>
          </div>
        </form>
      ) : null}

      {section === 'security' ? (
        passwordOpen ? (
          <form
            className="cy-account-pane"
            role="tabpanel"
            aria-label="账号安全"
            onSubmit={(event) => void handlePasswordSubmit(event)}
            noValidate
          >
            <div className="cy-account-field">
              <h3 className="cy-account-pane-title">{hasPassword ? '修改登录密码' : '设置登录密码'}</h3>
              <p className="cy-account-hint">请使用 8–128 位字符。</p>
              <div className="cy-password-input">
                <input
                  id="pc-account-password"
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(event) => {
                    setNewPassword(event.target.value);
                    if (passwordError) setPasswordError('');
                  }}
                  maxLength={128}
                  placeholder="输入新密码"
                  autoComplete="new-password"
                  aria-invalid={Boolean(passwordError)}
                  aria-describedby={passwordError ? 'cy-account-password-error' : undefined}
                  autoFocus
                />
                <button
                  type="button"
                  className="cy-password-eye"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {passwordError ? (
                <p id="cy-account-password-error" className="cy-account-error" role="alert">
                  {passwordError}
                </p>
              ) : null}
              <p className="cy-account-info">
                <ShieldCheck size={15} aria-hidden="true" />
                设置密码后仍可使用邮箱验证码登录。
              </p>
            </div>
            <div className="cy-account-foot">
              <button type="button" className="cy-btn cy-btn-ghost" onClick={closePasswordForm}>
                返回
              </button>
              <button type="submit" className="cy-btn cy-btn-primary" disabled={savingPassword}>
                {savingPassword ? '保存中…' : '保存密码'}
              </button>
            </div>
          </form>
        ) : (
          <div className="cy-account-pane" role="tabpanel" aria-label="账号安全">
            <div className="cy-security-list">
              <div className="cy-security-row">
                <span className="cy-security-icon">
                  <Mail size={19} aria-hidden="true" />
                </span>
                <div className="cy-security-copy">
                  <b>邮箱验证码</b>
                  <p>验证码会发送到你的登录邮箱。</p>
                </div>
                <span className="cy-security-state is-on">使用中</span>
              </div>
              <div className="cy-security-row">
                <span className="cy-security-icon is-gold">
                  <KeyRound size={19} aria-hidden="true" />
                </span>
                <div className="cy-security-copy">
                  <b>登录密码</b>
                  <p>
                    {hasPassword
                      ? '已设置密码，可随时修改；也可以继续使用邮箱验证码登录。'
                      : '设置后，也可以用邮箱和密码登录。'}
                  </p>
                </div>
                <span className={clsx('cy-security-state', hasPassword ? 'is-on' : 'is-off')}>
                  {hasPassword ? '已设置' : '未设置'}
                </span>
              </div>
            </div>
            <div className="cy-account-foot">
              <button type="button" className="cy-btn cy-btn-ghost" onClick={onClose}>
                关闭
              </button>
              <button type="button" className="cy-btn cy-btn-primary" onClick={openPasswordForm}>
                {hasPassword ? '修改密码' : '设置密码'}
              </button>
            </div>
          </div>
        )
      ) : null}

      {section === 'sync' ? (
        <div className="cy-account-pane" role="tabpanel" aria-label="数据同步">
          <div className={clsx('cy-sync-box', syncError && 'is-error')}>
            <span className="cy-sync-box-icon">
              {syncing ? (
                <RefreshCw size={22} className="cy-spin" aria-hidden="true" />
              ) : syncError ? (
                <Cloud size={22} aria-hidden="true" />
              ) : (
                <ShieldCheck size={22} aria-hidden="true" />
              )}
            </span>
            <div className="cy-sync-box-copy">
              <b>{syncStatus}</b>
              <span>{syncDetail}</span>
            </div>
          </div>
          <div className="cy-sync-kinds" aria-label="同步内容">
            <span>
              <Star size={16} aria-hidden="true" /> 收藏阵容
            </span>
            <span>
              <Flag size={16} aria-hidden="true" /> 本局预定
            </span>
            <span>
              <QrCode size={16} aria-hidden="true" /> 收藏阵容码
            </span>
          </div>
          <p className="cy-account-hint">
            同一账号下的这些内容会跨设备合并。退出登录后，本机记录仍会保留。
          </p>
          <div className="cy-account-foot">
            <button type="button" className="cy-btn cy-btn-ghost" onClick={onClose}>
              关闭
            </button>
            <button type="button" className="cy-btn cy-btn-primary" onClick={() => void handleSync()} disabled={syncing}>
              <RefreshCw size={15} className={syncing ? 'cy-spin' : ''} aria-hidden="true" />
              {syncing ? '正在同步…' : '立即同步'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
