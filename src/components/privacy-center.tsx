'use client';

import { useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { CenterHero } from './center-hero';

const SECTIONS = [
  {
    id: 'collect',
    number: '01',
    title: '收集哪些信息',
    paragraphs: [
      '邮箱地址：用于发送一次性登录验证码、识别账号与跨设备同步；设置登录密码后，数据库只保存加盐哈希，不保存明文。',
      '你主动填写的昵称、反馈内容与联系方式，以及提交反馈时由页面附带的当前路径（route）。',
      '浏览器本机保存：收藏阵容、本局预定、收藏阵容码及快照、智能推荐输入、阵容对比、图鉴解锁标记、主题偏好，以及部分筛选、滚动位置和历史返回状态（localStorage / sessionStorage）。',
      '未登录投票使用匿名 Cookie（yice_vid，有效期 365 天）；登录后会把该匿名标识对应的投票合并到账号，并删除该匿名票记录。',
      '部署环境使用 Nginx 反向代理，会生成基础访问日志（如访问时间、IP 地址、请求路径与浏览器标识）；发布脚本还会在服务器上生成 SQLite 数据库备份。',
    ],
  },
  {
    id: 'not-collect',
    number: '02',
    title: '不收集的内容',
    paragraphs: [
      '不要求手机号、真实姓名或身份证信息，也不读取、不绑定你的腾讯游戏账号、游戏内 ID 或对局记录。',
      '不接入第三方广告或行为追踪脚本，不出售、不向第三方出售个人信息。',
    ],
  },
  {
    id: 'use',
    number: '03',
    title: '数据如何使用',
    paragraphs: [
      '登录后，收藏阵容、本局预定与收藏阵容码会通过账号跨设备合并；同一条记录发生冲突时保留更新时间较新的版本。未登录时，它们只保存在当前浏览器。',
      '阵容码投票用于生成玩家评价。登录用户按账号记一票；未登录用户按匿名浏览器标识记一票，并在登录时尝试合并到账号。',
      '反馈内容、联系方式和当前路径用于排查问题与改进功能；登录后提交的反馈会记录关联账号。站内消息与已读状态用于登录用户的通知查看。',
      '保存期限：账号、昵称、收藏、预定、收藏阵容码、站内消息与反馈记录在账号或记录存续期间保留；当前版本没有自动到期删除或自助注销入口。验证码 10 分钟内有效，登录会话 30 天后失效；数据库中已过期或已使用的验证码、过期会话记录目前没有自动清理任务。匿名投票 Cookie 为 365 天；清除浏览器 Cookie 后，新浏览器会生成新的匿名标识。服务器访问日志和数据库备份的保留期限由部署环境的运维策略决定，当前代码不设置固定天数。',
    ],
  },
  {
    id: 'manage',
    number: '04',
    title: '管理我的数据',
    paragraphs: [
      '不登录也可以使用官方阵容库、图鉴、智能推荐、作战卡与公告等核心功能。',
      '退出登录后，本机收藏、预定与阵容码收藏仍会保留，不会被自动清除。',
      '可以在浏览器设置中清除本站站点数据，这会移除本机收藏、本地偏好与匿名 Cookie；不会删除服务器上的账号、投票或反馈记录。',
      '昵称和登录密码可在「个人中心 → 账号设置」中修改。当前版本没有自助注销、数据导出或批量删除账号数据的入口；如需查询、更正或删除账号信息，请通过意见反馈联系维护者人工处理。',
    ],
  },
  {
    id: 'third-party',
    number: '05',
    title: '第三方服务',
    paragraphs: [
      '登录验证码通过部署时配置的 SMTP 邮件服务发送；当前生产环境使用阿里企业邮箱 SMTP。',
      '头像显示：QQ / Foxmail 纯数字邮箱会由浏览器向 QQ 头像服务（q.qlogo.cn）请求头像；其他邮箱会向 Gravatar 发送邮箱的 MD5 哈希并加载头像。图片加载失败时，改用昵称或邮箱首字母。',
      '官方阵容、英雄、装备、羁绊、海克斯与公告资料来自腾讯官方公开资料库（jcc.qq.com / game.gtimg.cn），由服务端抓取，不需要你的浏览器提供游戏账号信息。',
      '站点通过 Nginx 提供 HTTPS 反向代理，证书由 Let’s Encrypt 签发；证书服务不接收账号收藏或反馈内容。',
    ],
  },
];

export function PrivacyCenter() {
  const [openId, setOpenId] = useState('collect');
  const [activeId, setActiveId] = useState('collect');

  return (
    <div className="cy-page cy-privacy">
      <CenterHero
        title="隐私说明"
        mobileTitle="我的数据与隐私"
        subtitle="了解铲奕局如何使用你的信息，以及你可以管理哪些数据。"
        mobileSubtitle="了解数据的用途与管理方式"
        icon={<ShieldCheck size={38} strokeWidth={1.7} />}
      />

      <div className="cy-privacy-grid">
        <aside className="cy-privacy-side">
          <nav className="cy-card cy-privacy-toc" aria-label="本页目录">
            <h2>本页目录</h2>
            <div className="cy-privacy-toc-list">
              {SECTIONS.map((section) => (
                <a
                  key={section.id}
                  href={`#privacy-${section.id}`}
                  className={clsx('cy-privacy-toc-link', activeId === section.id && 'is-on')}
                  aria-current={activeId === section.id ? 'location' : undefined}
                  onClick={() => setActiveId(section.id)}
                >
                  <span>{section.number}</span>
                  <b>{section.title}</b>
                  <ChevronRight size={15} aria-hidden="true" />
                </a>
              ))}
            </div>
          </nav>

          <section className="cy-card cy-privacy-contact">
            <div className="cy-side-heading">
              <span className="cy-side-icon is-gold">
                <MessageSquare size={20} aria-hidden="true" />
              </span>
              <h2>有隐私问题？</h2>
            </div>
            <p>如需查询、更正或删除账号信息，请通过意见反馈联系我们。</p>
            <Link href="/feedback" className="cy-btn cy-btn-soft">
              <Send size={15} aria-hidden="true" /> 提交反馈
            </Link>
          </section>

          <Link href="/me" className="cy-back-link">
            <ArrowLeft size={16} aria-hidden="true" /> 返回个人中心
          </Link>
        </aside>

        <section className="cy-card cy-privacy-main" aria-label="隐私说明正文">
          {SECTIONS.map((section) => {
            const open = openId === section.id;
            return (
              <section
                key={section.id}
                id={`privacy-${section.id}`}
                className={clsx('cy-privacy-section', open && 'is-open')}
              >
                <div className="cy-privacy-head">
                  <span className="cy-privacy-number">{section.number}</span>
                  <h2>{section.title}</h2>
                  <button
                    type="button"
                    className="cy-privacy-toggle"
                    aria-expanded={open}
                    aria-controls={`privacy-body-${section.id}`}
                    aria-label={`${open ? '收起' : '展开'}${section.title}`}
                    onClick={() => setOpenId(open ? '' : section.id)}
                  >
                    <ChevronDown size={19} aria-hidden="true" />
                  </button>
                </div>
                <div className="cy-privacy-body" id={`privacy-body-${section.id}`}>
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
              </section>
            );
          })}
          <p className="cy-privacy-updated">
            本说明依据当前版本代码与部署配置整理，最后更新：2026-12-18。
          </p>
        </section>
      </div>

      <div className="cy-privacy-mobile-cta">
        <p>需要查询、更正或删除账号信息？</p>
        <Link href="/feedback" className="cy-btn cy-btn-soft">
          <Send size={15} aria-hidden="true" /> 提交反馈
        </Link>
      </div>
    </div>
  );
}
