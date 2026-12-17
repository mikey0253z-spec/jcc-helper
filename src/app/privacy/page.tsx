import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Check, ShieldCheck } from 'lucide-react';

export const metadata: Metadata = {
  title: '隐私说明',
  description: '铲奕局收集哪些数据、为什么收集、如何同步与退出。',
};

const POINTS = [
  {
    title: '我们收集什么',
    items: [
      '邮箱地址：用于发送一次性登录验证码、识别账号与跨设备同步。',
      '可选昵称、反馈内容与联系方式：由你主动填写。',
      '本机数据：收藏、预定、阵容码收藏、匿名投票标识与本局输入，保存在浏览器 localStorage / IndexedDB 中。',
      '匿名使用统计：当前版本只保留站点运行所需的基础访问日志，不接入第三方广告或行为追踪脚本。',
    ],
  },
  {
    title: '我们不收集什么',
    items: [
      '不要求手机号、真实姓名或身份证信息。',
      '不读取、不绑定你的腾讯游戏账号、游戏内 ID 或对局记录。',
      '不接入第三方广告 SDK，不出售、不向第三方出售个人信息。',
    ],
  },
  {
    title: '数据如何被使用',
    items: [
      '收藏、预定、阵容码收藏通过你的账号在设备间同步；登录后会在合并时保留双方较新的条目。',
      '投票用于生成官方阵容码的玩家评价，登录用户按账号记一票，未登录用户按匿名浏览器标识记一票。',
      '反馈用于排查问题与改进功能；在「账户与消息」页提交的反馈会关联到账号，方便查看回复。',
    ],
  },
  {
    title: '你可以怎么做',
    items: [
      '不登录也可以使用阵容库、图鉴、智能推荐、作战卡与公告等核心功能。',
      '可以在「账户与消息」页退出登录；退出后本机收藏仍保留，方便继续以游客方式使用。',
      '可以清空浏览器站点数据来清除本机的收藏与匿名标识。',
      '如需查询、更正或删除账号相关信息，可通过「账户与消息 → 意见反馈」联系我们。',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="privacy-page">
      <div className="privacy-head">
        <Link href="/me" className="back-link">
          <ArrowLeft size={16} /> 返回账户与消息
        </Link>
        <p className="eyebrow">PRIVACY</p>
        <h1>隐私说明</h1>
        <p>
          铲奕局是玩家自制的非官方工具。我们把「少收集、可退出、说清楚」作为默认原则：只收集让账号同步与站内消息正常工作所必需的信息。
        </p>
      </div>
      <div className="privacy-grid">
        {POINTS.map((section) => (
          <section className="panel privacy-card" key={section.title}>
            <h2>{section.title}</h2>
            <ul>
              {section.items.map((item) => (
                <li key={item}>
                  <Check size={15} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="panel privacy-note">
        <ShieldCheck size={20} />
        <div>
          <h3>关于第三方服务</h3>
          <p>
            登录验证码可能通过你部署时配置的邮件服务发送；数据抓取由服务端访问腾讯官方公开资料库完成，不需要你的浏览器提供任何游戏账号信息。部署者应根据实际启用的邮件、监控与存储服务，在本说明中补充对应的服务提供方与保存期限。
          </p>
        </div>
      </div>
    </div>
  );
}
