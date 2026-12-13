import { useState } from 'react';
import { signInWithPopup, type User } from 'firebase/auth';
import { ShieldCheck, X } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { EFFECTIVE_ROLE_LABELS, FOUNDATION_LOGO_URL } from '../lib/formatters';
import type { EffectiveRole } from '../types/foundation';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: User | null;
  effectiveRole: EffectiveRole;
}

export function AuthModal({ open, onClose, currentUser, effectiveRole }: AuthModalProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  async function handleGoogleLogin() {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('লগইন উইন্ডোটি বন্ধ করা হয়েছে। আবার চেষ্টা করুন।');
      } else if (msg.includes('popup-blocked')) {
        setErrorMsg('ব্রাউজার পপ-আপ ব্লক করেছে। অনুগ্রহ করে পপ-আপ অনুমতি দিন।');
      } else {
        setErrorMsg('লগইন সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white border border-[#DCE4DF] rounded-xl max-w-md w-full p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <img
              src={FOUNDATION_LOGO_URL}
              alt="ফাউন্ডেশন লোগো"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full border border-[#D4AF37] object-contain bg-white"
            />
            <div>
              <h2 id="auth-modal-title" className="text-lg font-bold text-[#18221D]">
                অ্যাডমিন / ক্যাশিয়ার লগইন
              </h2>
              <p className="text-xs text-[#4F5E56]">আদ দাওয়াত উল্লাহ ফাউন্ডেশন</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="p-2 rounded-lg text-[#4F5E56] hover:text-[#18221D] hover:bg-[#F1F5F3] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-sm text-[#35443D] mb-5">
          <p className="leading-relaxed">
            হিসাব পরিচালনা, সদস্য যোগ ও চাঁদা বা ব্যয় নথিভুক্ত করার জন্য অনুমোদিত Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।
          </p>
          <div className="bg-[#F6F8F7] border border-[#E2E8E4] rounded-lg p-3 text-xs space-y-1.5 text-[#35443D]">
            <p>
              <strong className="text-[#0F5132]">অ্যাডমিন:</strong> সদস্য ব্যবস্থাপনা, ক্যাশিয়ার অনুমোদন, প্রকল্প ও সকল হিসাব নিয়ন্ত্রণ।
            </p>
            <p>
              <strong className="text-[#0F5132]">ক্যাশিয়ার:</strong> মাসিক চাঁদা আদায়, বকেয়া পরিশোধ এবং ব্যয় এন্ট্রি।
            </p>
            <p>
              <strong className="text-[#4F5E56]">স্বেচ্ছাসেবক / সাধারণ সদস্য:</strong> লগইন ছাড়াই স্বচ্ছ হিসাব ও প্রকল্প দেখার সুবিধা।
            </p>
          </div>
        </div>

        {currentUser && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            বর্তমানে সাইন-ইন করা আছে: <strong>{currentUser.email}</strong>
            <br />
            অবস্থান: {EFFECTIVE_ROLE_LABELS[effectiveRole]}
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg border border-[#DCE4DF] text-sm font-medium text-[#35443D] hover:bg-[#F6F8F7] transition-colors cursor-pointer"
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            {loading ? 'যাচাই হচ্ছে...' : 'Google দিয়ে লগইন করুন'}
          </button>
        </div>
      </div>
    </div>
  );
}
