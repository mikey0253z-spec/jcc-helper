'use client';

import { useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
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

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    const content = text.trim();
    if (content.length < 2) {
      toast('先写点具体内容吧（至少 2 个字）', 'error');
      return;
    }
    setSending(true);
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: content, contact: contact.trim(), route: window.location.pathname }),
        credentials: 'same-origin',
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        toast(extractError(data, '发送失败，请稍后再试'), 'error');
        return;
      }
      setText('');
      setContact('');
      toast('反馈已收到，感谢你的建议', 'success');
    } catch {
      toast('网络不太稳定，请稍后再试', 'error');
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="feedback-form" onSubmit={submit}>
      <label className="feedback-field">
        <span>反馈内容</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={7}
          maxLength={2000}
          placeholder="发现数据错误、页面问题，或者想要新功能，都可以写在这里。"
          aria-label="反馈内容"
        />
      </label>
      <div className="feedback-row">
        <input
          type="text"
          value={contact}
          onChange={(event) => setContact(event.target.value)}
          maxLength={120}
          placeholder="联系方式（选填，QQ / 微信 / 邮箱）"
          aria-label="联系方式"
        />
        <button type="submit" className="btn btn-primary" disabled={sending}>
          <Send size={15} /> {sending ? '发送中…' : '发送反馈'}
        </button>
      </div>
      <p className="feedback-hint">登录后提交的反馈会关联到账号，回复会出现在站内消息里。</p>
    </form>
  );
}
