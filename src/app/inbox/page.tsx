import type { Metadata } from 'next';
import { InboxPanel } from '@/components/inbox-panel';

export const metadata: Metadata = {
  title: '消息',
  description: '站内消息：版本更新、阵容码上新与反馈回复。',
};

export default function InboxPage() {
  return <InboxPanel />;
}
