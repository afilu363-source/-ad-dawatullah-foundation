import { useEffect, useState } from 'react';
import { FOUNDATION_LOGO_URL } from '../lib/formatters';

interface SplashOverlayProps {
  onComplete?: () => void;
}

export function SplashOverlay({ onComplete }: SplashOverlayProps) {
  const [fading, setFading] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 1200);
    const hideTimer = window.setTimeout(() => {
      setDismissed(true);
      onComplete?.();
    }, 1650);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [onComplete]);

  if (dismissed) return null;

  return (
    <div
      role="dialog"
      aria-label="আদ দাওয়াত উল্লাহ ফাউন্ডেশন স্বাগতম"
      onClick={() => {
        setFading(true);
        window.setTimeout(() => {
          setDismissed(true);
          onComplete?.();
        }, 200);
      }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center text-center px-6 bg-gradient-to-br from-[#0A3622] to-[#0F5132] text-white transition-opacity duration-400 cursor-pointer ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-28 h-28 rounded-full bg-white p-1.5 border-2 border-[#D4AF37] shadow-xl mb-5 flex items-center justify-center overflow-hidden">
        {!imgError ? (
          <img
            src={FOUNDATION_LOGO_URL}
            alt="আদ দাওয়াত উল্লাহ ফাউন্ডেশন লোগো"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-contain rounded-full"
          />
        ) : (
          <span className="text-2xl font-bold text-[#0F5132]">আদ-দাওয়াত</span>
        )}
      </div>

      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mb-2.5 text-balance">
        আদ দাওয়াত উল্লাহ ফাউন্ডেশন
      </h1>
      <p className="text-sm sm:text-base text-[#FDE68A] font-medium tracking-wide">
        মানবতার সেবায় আল্লাহর সন্তুষ্টির আশায়
      </p>
      <p className="mt-8 text-xs text-white/60">প্রবেশ করতে ক্লিক করুন বা অপেক্ষা করুন</p>
    </div>
  );
}
