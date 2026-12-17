import crypto from 'node:crypto';

/**
 * 根据邮箱生成头像地址：
 * - QQ / Foxmail 纯数字邮箱：使用 QQ 头像服务；
 * - 其他邮箱：使用 Gravatar（按邮箱 MD5 匹配），加载失败时前端回退为首字母头像。
 */
export function avatarForEmail(email: string | null | undefined): string | null {
  const value = String(email || '').trim().toLowerCase();
  if (!value) return null;

  const qq = /^(\d{5,12})@(?:qq\.com|vip\.qq\.com|foxmail\.com)$/.exec(value);
  if (qq) return `https://q.qlogo.cn/headimg_dl?dst_uin=${qq[1]}&spec=100`;

  const hash = crypto.createHash('md5').update(value).digest('hex');
  return `https://www.gravatar.com/avatar/${hash}?s=100&d=identicon&r=g`;
}
