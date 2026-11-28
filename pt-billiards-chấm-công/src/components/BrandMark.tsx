import { useState } from 'react';

interface BrandMarkProps {
  size?: 'sm' | 'lg';
}

export function BrandMark({ size = 'sm' }: BrandMarkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dimensions = size === 'lg' ? 'w-44 h-24 rounded-2xl' : 'w-14 h-10 rounded-xl';

  return (
    <div
      className={`${dimensions} overflow-hidden border border-pt-gold/40 bg-[#1e1e1e] flex items-center justify-center shrink-0 shadow-lg`}
    >
      {!imgFailed ? (
        <img
          src="/assets/aistudio/image_ac2ae068.png"
          alt="Billards Phi Thuyền Club"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-1"
        />
      ) : (
        <svg
          viewBox="0 0 48 48"
          className={size === 'lg' ? 'w-12 h-12 text-pt-gold' : 'w-6 h-6 text-pt-gold'}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M10 38L38 10" />
          <path d="M38 38L10 10" />
          <circle cx="24" cy="24" r="9" className="fill-[#121318]" />
          <circle cx="24" cy="24" r="3.5" className="fill-current" />
        </svg>
      )}
    </div>
  );
}
