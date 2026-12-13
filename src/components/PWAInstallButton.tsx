import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-4 h-4" />
        ফোনে অ্যাপ ইনস্টল করুন
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#DCE4DF] bg-white text-[#18221D] text-sm font-semibold hover:bg-[#F1F5F3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="w-4 h-4 text-[#0F5132]" />
        মোবাইল অ্যাপ ইনস্টল
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="bg-white border border-[#DCE4DF] rounded-xl max-w-md w-full p-6 shadow-lg">
            <div className="flex items-start justify-between gap-4 mb-3">
              <h3 id="pwa-guide-title" className="text-base font-bold text-[#18221D]">
                মোবাইলে অ্যাপ হিসেবে ইনস্টল করুন
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="বন্ধ করুন"
                className="p-1.5 rounded-lg text-[#4F5E56] hover:bg-[#F1F5F3] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-[#35443D] space-y-2 list-decimal list-inside leading-relaxed">
                <li>Safari ব্রাউজারের নিচে বা উপরে থাকা <strong>Share</strong> আইকনে ট্যাপ করুন।</li>
                <li>নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।</li>
                <li>উপরের ডানদিকে <strong>Add</strong> চাপলেই অ্যাপটি হোম স্ক্রিনে যুক্ত হয়ে যাবে।</li>
              </ol>
            ) : (
              <div className="text-sm text-[#35443D] space-y-2.5 leading-relaxed">
                <p>
                  অ্যান্ড্রয়েড ফোনে সরাসরি ইনস্টল করতে:
                </p>
                <ol className="list-decimal list-inside space-y-1.5">
                  <li>Chrome ব্রাউজারে শেয়ার করা লাইভ লিংকটি খুলুন।</li>
                  <li>ব্রাউজারের উপরের ডানদিকের মেনু (<strong>⋮</strong>) থেকে <strong>Install app</strong> বা <strong>Add to Home screen</strong> ট্যাপ করুন।</li>
                </ol>
                <p className="text-xs text-[#4F5E56] pt-1">
                  আর যদি সরাসরি <strong>.apk</strong> ফাইল চান, তবে অ্যাপটি Publish করার পর{' '}
                  <span className="font-mono">pwabuilder.com</span>-এ আপনার লাইভ লিংক দিলেই ১ মিনিটে Android APK তৈরি হয়ে যাবে।
                </p>
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] cursor-pointer"
              >
                বুঝেছি
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg bg-[#B45309] px-3.5 py-2 text-xs font-semibold text-white shadow-md">
      <WifiOff className="w-3.5 h-3.5" />
      অফলাইন মোড — সংরক্ষিত তথ্য দেখানো হচ্ছে
    </div>
  );
}
