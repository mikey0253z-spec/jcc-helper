import type { Metadata } from 'next';
import { FeedbackCenter } from '@/components/feedback-center';

export const metadata: Metadata = {
  title: '意见反馈',
  description: '提交数据纠错、页面问题或功能建议，登录后反馈会关联到账号。',
};

export default function FeedbackPage() {
  return <FeedbackCenter />;
}
