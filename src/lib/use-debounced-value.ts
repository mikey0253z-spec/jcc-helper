'use client';

import { useEffect, useState } from 'react';

/**
 * 返回延迟 delay 毫秒后的值。
 * 搜索输入用它在停止输入 150ms 后才触发过滤与 URL 同步。
 */
export function useDebouncedValue<T>(value: T, delay = 150): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
