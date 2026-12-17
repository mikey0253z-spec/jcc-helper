'use client';

import { useEffect, useState } from 'react';
import type { User } from '@/lib/types';

/** 用户头像：优先显示邮箱头像，加载失败或无地址时回退为首字母。 */
export function UserAvatar({
  user,
  className,
}: {
  user: Pick<User, 'email' | 'nickname' | 'avatar'>;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [user.avatar]);

  const initial = (user.nickname || user.email || '?').trim().slice(0, 1).toUpperCase();
  const src = user.avatar && !failed ? user.avatar : null;

  return (
    <span className={className}>
      {src ? (
        // 头像来自 QQ / Gravatar 等外部服务，加载失败时直接显示首字母
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="user-avatar-img"
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(true)}
        />
      ) : (
        initial
      )}
    </span>
  );
}
