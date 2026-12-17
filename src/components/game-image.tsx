'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';

interface GameImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallback?: string;
  eager?: boolean;
  dataTip?: string;
}

/** 官方图标统一入口：加载失败时用首字/文字占位，避免出现破图。 */
export function GameImage({ src, alt, className, fallback, eager = false, dataTip }: GameImageProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  if (!src || failed) {
    return (
      <span className={clsx('img-fallback', className)} role="img" aria-label={alt} data-fallback={alt} data-tip={dataTip}>
        <span>{(fallback || alt || '?').replace(/^《|》$/g, '').slice(0, 2)}</span>
      </span>
    );
  }
  return (
    // 官方 CDN 图片尺寸多样，直接使用原始 URL 并懒加载，避免构建时下载大量素材。
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className={clsx('game-img', className)}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      draggable={false}
      data-tip={dataTip}
      onError={() => setFailed(true)}
    />
  );
}
