'use client';

import Link from 'next/link';
import { ArrowRight, Lightbulb, LogIn, Mail, Send } from 'lucide-react';
import { useAuthUi } from './auth-ui';
import { useUserData } from './providers';
import { CenterHero } from './center-hero';
import { FeedbackForm } from './feedback-form';

const TIPS = [
  {
    number: '01',
    title: '数据有误',
    text: '写明赛季、阵容名和出错的位置。',
  },
  {
    number: '02',
    title: '页面异常',
    text: '说明使用的设备和出现问题前的操作。',
  },
  {
    number: '03',
    title: '功能建议',
    text: '说说你希望在哪一步节省时间。',
  },
];

export function FeedbackCenter() {
  const { user } = useUserData();
  const { openLogin } = useAuthUi();

  return (
    <div className="cy-page cy-feedback">
      <CenterHero
        title="意见反馈"
        mobileTitle="提交反馈"
        subtitle="遇到了问题，或者有新点子？写在这里。"
        icon={<Send size={38} strokeWidth={1.7} />}
      />

      <div className="cy-feedback-grid">
        <section className="cy-card cy-feedback-card" aria-label="提交反馈">
          <div className="cy-panel-heading">
            <h2>提交反馈</h2>
          </div>
          <FeedbackForm />
        </section>

        <aside className="cy-feedback-side">
          <section className="cy-card cy-tip-card" aria-label="如何描述问题">
            <div className="cy-side-heading">
              <span className="cy-side-icon is-gold">
                <Lightbulb size={20} aria-hidden="true" />
              </span>
              <h2>怎么描述更清楚？</h2>
            </div>
            <ol className="cy-tip-list">
              {TIPS.map((tip) => (
                <li key={tip.number}>
                  <span className="cy-tip-number">{tip.number}</span>
                  <div>
                    <b>{tip.title}</b>
                    <p>{tip.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="cy-card cy-reply-card" aria-label="查看回复">
            <div className="cy-side-heading">
              <span className="cy-side-icon">
                <Mail size={20} aria-hidden="true" />
              </span>
              <h2>在哪里看回复？</h2>
            </div>
            {user ? (
              <>
                <p>你已登录，反馈会关联当前账号。如有站内回复，可在消息中心查看。</p>
                <Link href="/inbox" className="cy-btn cy-btn-soft">
                  查看站内消息 <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </>
            ) : (
              <>
                <p>当前未登录，反馈不会关联账号；登录后再提交，便于在站内查看回复。</p>
                <button type="button" className="cy-btn cy-btn-soft" onClick={openLogin}>
                  <LogIn size={15} aria-hidden="true" /> 去登录
                </button>
              </>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
