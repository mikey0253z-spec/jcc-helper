'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { RotateCcw } from 'lucide-react';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="not-found-page">
      <p className="eyebrow">SOMETHING WENT WRONG</p>
      <h1>页面暂时出了点问题</h1>
      <p>{error.message || '加载这个页面时遇到了异常，可以重试一次，或回到首页继续。'}</p>
      <div className="not-found-actions">
        <button type="button" className="btn btn-primary" onClick={() => reset()}>
          <RotateCcw size={15} /> 重试
        </button>
        <Link href="/" className="btn">回到首页</Link>
      </div>
    </div>
  );
}
