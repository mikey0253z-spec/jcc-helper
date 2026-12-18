import type { ReactNode } from 'react';
import clsx from 'clsx';

/**
 * 个人中心关联页面共用的深色标题横幅：
 * - 收藏页使用官方英雄原画；
 * - 反馈 / 消息 / 隐私页使用右侧线性图标与轨道装饰。
 * 横幅始终为深色，浅色与深色主题下保持一致；图片加载失败时保留渐变兜底。
 */
export function CenterHero({
  title,
  mobileTitle,
  subtitle,
  mobileSubtitle,
  icon,
  artSrc,
  className,
  children,
}: {
  title: ReactNode;
  mobileTitle?: ReactNode;
  subtitle?: ReactNode;
  mobileSubtitle?: ReactNode;
  icon?: ReactNode;
  artSrc?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section className={clsx('cy-hero', className)}>
      <div className="cy-hero-bg" aria-hidden="true">
        <span className="cy-hero-glow" />
        {artSrc ? (
          <span
            className="cy-hero-art"
            style={{ backgroundImage: `url("${artSrc}")` }}
          />
        ) : null}
        <span className="cy-hero-shade" />
        <svg className="cy-hero-lines" viewBox="0 0 900 220" preserveAspectRatio="xMidYMid slice">
          <g fill="none" stroke="currentColor" strokeWidth="1">
            <path d="M-40 188 C 170 90, 380 84, 610 28" />
            <path d="M-70 232 C 190 126, 420 118, 700 54" />
            <path d="M-10 146 C 210 76, 420 52, 660 12" />
            <ellipse cx="705" cy="118" rx="128" ry="62" />
            <ellipse cx="705" cy="118" rx="92" ry="112" />
            <ellipse cx="705" cy="118" rx="152" ry="152" />
          </g>
        </svg>
        {icon ? (
          <>
            <span className="cy-hero-star cy-hero-star-one" />
            <span className="cy-hero-star cy-hero-star-two" />
            <span className="cy-hero-emblem">{icon}</span>
          </>
        ) : null}
      </div>
      <div className="cy-hero-copy">
        <h1 className="cy-hero-title">
          {mobileTitle ? (
            <>
              <span className="cy-desktop-only">{title}</span>
              <span className="cy-mobile-only">{mobileTitle}</span>
            </>
          ) : (
            title
          )}
        </h1>
        {subtitle || mobileSubtitle ? (
          <p className="cy-hero-sub">
            {mobileSubtitle ? (
              <>
                <span className="cy-desktop-only">{subtitle}</span>
                <span className="cy-mobile-only">{mobileSubtitle}</span>
              </>
            ) : (
              subtitle
            )}
          </p>
        ) : null}
        {children ? <div className="cy-hero-meta">{children}</div> : null}
      </div>
    </section>
  );
}
