import type { Metadata } from 'next';
import { FeedbackForm } from '@/components/feedback-form';

export const metadata: Metadata = {
  title: '意见反馈',
  description: '提交数据纠错、页面问题或功能建议。',
};

export default function FeedbackPage() {
  return (
    <div className="feedback-page">
      <div className="page-head">
        <div>
          <h1>意见反馈</h1>
          <p>发现数据错误、页面问题，或者想要新功能，都可以写在这里。登录后提交的反馈会关联到账号，回复会出现在站内消息里。</p>
        </div>
      </div>
      <section className="panel feedback-card">
        <FeedbackForm />
      </section>
    </div>
  );
}
