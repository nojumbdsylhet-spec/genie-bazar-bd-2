import { Package } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isSafeHttpOrLocalUrl } from '../lib/format.ts';

interface ResilientImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackLabel,
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const validSrc = src && isSafeHttpOrLocalUrl(src) ? src : '';

  if (!validSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EAF7E8] text-[#003B24]/70 select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package className="w-8 h-8 mb-2 text-[#008A2E]/60" aria-hidden="true" />
        {fallbackLabel ? (
          <span className="px-3 text-xs font-medium text-center line-clamp-2 max-w-[180px]">
            {fallbackLabel}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={validSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
