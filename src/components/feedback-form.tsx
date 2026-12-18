'use client';

import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, RotateCcw, Send, ShieldCheck } from 'lucide-react';
import { useToast } from './providers';

function extractError(data: unknown, fallback: string): string {
  if (data && typeof data === 'object') {
    const obj = data as { error?: { message?: string }; msg?: string };
    return obj.error?.message || obj.msg || fallback;
  }
  return fallback;
}

export function FeedbackForm() {
  const { toast } = useToast();
  const [text, setText] = useState('');
  const [contact, setContact] = useState('');
  const [sending, setSending] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    const content = text.trim();
    const contactValue = contact.trim();
    if (content.length < 2) {
      setFieldError('反馈内容至少需要 2 个字');
      document.getElementById('feedback-text')?.focus();
      return;
    }
    if (content.length > 2000) {
      setFieldError('反馈内容需在 2000 字以内');
      return;
    }
    if (contactValue.length > 120) {
      setFieldError('联系方式过长，请控制在 120 字以内');
      return;
    }
    setFieldError('');
    setSubmitError('');
    setSending(true);
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          text: content,
          contact: contactValue,
          route: window.location.pathname,
        }),
        credentials: 'same-origin',
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        const message = extractError(data, '发送失败，请稍后再试');
        setSubmitError(message);
        toast(message, 'error');
        return;
      }
      setText('');
      setContact('');
      setFieldError('');
      setSubmitError('');
      setSent(true);
      toast('反馈已收到，感谢你的建议', 'success');
    } catch {
      const message = '网络不太稳定，请稍后再试';
      setSubmitError(message);
      toast(message, 'error');
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className="cy-feedback-success" role="status" aria-live="polite">
        <span className="cy-feedback-success-icon" aria-hidden="true">
          <CheckCircle2 size={30} />
        </span>
        <h3>反馈已收到</h3>
        <p>反馈内容已成功提交，感谢你的建议。</p>
        <button
          type="button"
          className="cy-btn"
          onClick={() => {
            setSent(false);
            setFieldError('');
            setSubmitError('');
          }}
        >
          <RotateCcw size={15} aria-hidden="true" /> 再写一条
        </button>
      </div>
    );
  }

  return (
    <form className="cy-feedback-form" onSubmit={(event) => void submit(event)} noValidate aria-busy={sending}>
      <div className="cy-field">
        <div className="cy-field-head">
          <label htmlFor="feedback-text">反馈内容</label>
          <span>2–2000 字</span>
        </div>
        <div className="cy-textarea-wrap">
          <textarea
            id="feedback-text"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              if (fieldError) setFieldError('');
            }}
            rows={8}
            maxLength={2000}
            placeholder="在哪个页面遇到了什么问题？可以写下操作步骤和实际结果。"
            aria-label="反馈内容"
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? 'feedback-text-error' : undefined}
            disabled={sending}
          />
          <span className="cy-char-counter" aria-hidden="true">
            {text.length} / 2000
          </span>
        </div>
        {fieldError ? (
          <p id="feedback-text-error" className="cy-field-error" role="alert">
            {fieldError}
          </p>
        ) : null}
      </div>

      <div className="cy-field">
        <div className="cy-field-head">
          <label htmlFor="feedback-contact">
            联系方式 <span>选填</span>
          </label>
        </div>
        <input
          id="feedback-contact"
          className="cy-text-input"
          type="text"
          value={contact}
          onChange={(event) => setContact(event.target.value)}
          maxLength={120}
          placeholder="QQ、微信或邮箱"
          aria-label="联系方式"
          disabled={sending}
        />
      </div>

      {submitError ? (
        <div className="cy-form-error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      ) : null}

      <div className="cy-feedback-actions">
        <p className="cy-feedback-hint">
          <ShieldCheck size={16} aria-hidden="true" /> 请勿填写密码或验证码。
        </p>
        <button type="submit" className="cy-btn cy-btn-primary cy-feedback-submit" disabled={sending}>
          {sending ? <Loader2 size={16} className="cy-spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
          {sending ? '发送中…' : '发送反馈'}
        </button>
      </div>
    </form>
  );
}
