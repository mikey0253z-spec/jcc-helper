'use client';

import { useEffect } from 'react';

/** 注册 Service Worker，让已访问过的页面与官方数据快照在离线时也可打开。 */
export function PwaRegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    if (!window.isSecureContext) return;
    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* 某些内嵌浏览器不支持 Service Worker，不影响页面功能 */
      });
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, []);
  return null;
}
