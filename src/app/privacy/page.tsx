import type { Metadata } from 'next';
import { PrivacyCenter } from '@/components/privacy-center';

export const metadata: Metadata = {
  title: '隐私说明',
  description: '铲奕局如何收集、使用、保存账号与同步数据，以及邮件、头像等第三方服务说明。',
};

export default function PrivacyPage() {
  return <PrivacyCenter />;
}
