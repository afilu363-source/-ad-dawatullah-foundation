import { useMemo, useState } from 'react';
import { collection, deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Plus, Search, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  PAYMENT_METHOD_LABELS,
  formatCount,
  formatDateBn,
  formatMonthBn,
  formatTaka,
  generateDocId,
  getCurrentMonthYM,
  getTodayYMD,
  sanitizeText,
} from '../lib/formatters';
import type { Contribution, EffectiveRole, PaymentMethod } from '../types/foundation';

interface DonationsSectionProps {
  effectiveRole: EffectiveRole;
  userUid: string | null;
  contributions: Contribution[];
  loading: boolean;
}

export function DonationsSection({
  effectiveRole,
  userUid,
  contributions,
  loading,
}: DonationsSectionProps) {
  const canRecord = effectiveRole === 'admin' || effectiveRole === 'cashier';
  const isAdmin = effectiveRole === 'admin';

  const [searchTerm, setSearchTerm] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');

  // Add one-time donation form (visible to Admin & Cashier)
  const [donorName, setDonorName] = useState('');
  const [donationDate, setDonationDate] = useState(getTodayYMD());
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [purpose, setPurpose] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const donations = useMemo(
    () => contributions.filter((c) => c.type === 'donation'),
    [contributions]
  );

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return donations.filter((d) => {
      if (methodFilter !== 'all' && d.paymentMethod !== methodFilter) return false;
      if (
        q &&
        !d.memberName.toLowerCase().includes(q) &&
        !d.receiptNo.toLowerCase().includes(q) &&
        !d.note.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [donations, methodFilter, searchTerm]);

  const totalDonations = filtered.reduce((sum, d) => sum + d.amount, 0);

  async function handleAddDonation(e: React.FormEvent) {
    e.preventDefault();
    if (!canRecord || !userUid) return;

    const cleanName = sanitizeText(donorName, 120) || 'বেনামী দাতা';
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10000000) {
      setFeedback({ kind: 'err', text: 'সঠিক টাকার পরিমাণ লিখুন।' });
      return;
    }

    const month = /^\d{4}-\d{2}-\d{2}$/.test(donationDate)
      ? donationDate.slice(0, 7)
      : getCurrentMonthYM();

    setSubmitting(true);
    setFeedback(null);
    const docId = generateDocId('don');

    try {
      await setDoc(doc(collection(db, 'contributions'), docId), {
        memberId: 'external',
        memberName: cleanName,
        month,
        type: 'donation',
        amount: numericAmount,
        status: 'paid',
        paymentMethod,
        receiptNo: /^\d{4}-\d{2}-\d{2}$/.test(donationDate)
          ? donationDate
          : `DON-${Math.floor(100 + Math.random() * 900)}`,
        note: sanitizeText(purpose, 300) || 'সাধারণ তহবিল',
        isPublicTransparency: true,
        recordedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setDonorName('');
      setAmount('');
      setPurpose('');
      setFeedback({ kind: 'ok', text: 'এককালীন দান সফলভাবে সংরক্ষণ করা হয়েছে।' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `contributions/${docId}`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteDonation(item: Contribution) {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'contributions', item.id));
      setFeedback({ kind: 'ok', text: 'দানের এন্ট্রি মুছে ফেলা হয়েছে।' });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `contributions/${item.id}`);
    }
  }

  function renderDonationDate(item: Contribution): string {
    if (/^\d{4}-\d{2}-\d{2}$/.test(item.receiptNo)) {
      return formatDateBn(item.receiptNo);
    }
    if (item.createdAt?.toDate) {
      const d = item.createdAt.toDate();
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      return formatDateBn(ymd);
    }
    return formatMonthBn(item.month);
  }

  return (
    <div className="space-y-6">
      {canRecord && (
        <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
          <h2 className="text-lg font-bold text-[#18221D] mb-1">নতুন এককালীন দান এন্ট্রি করুন</h2>
          <p className="text-xs text-[#4F5E56] mb-4">
            দাতা বা শুভাকাঙ্ক্ষীদের কাছ থেকে প্রাপ্ত এককালীন দান এখানে যুক্ত করুন।
          </p>

          <form onSubmit={handleAddDonation} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                দাতার নাম *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                placeholder="দাতার নাম বা বেনামী"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                পরিমাণ (টাকা) *
              </label>
              <input
                type="number"
                required
                min={1}
                max={10000000}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="1000"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono tabular-nums focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                খাত / প্রজেক্ট *
              </label>
              <input
                type="text"
                required
                maxLength={300}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="যেমন: শীতবস্ত্র / সাধারণ তহবিল"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">তারিখ *</label>
              <input
                type="date"
                required
                value={donationDate}
                onChange={(e) => setDonationDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                গ্রহণের মাধ্যম
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              >
                <option value="cash">নগদ (হাতে)</option>
                <option value="bkash">বিকাশ</option>
                <option value="nagad">নগদ (অ্যাপ)</option>
                <option value="bank">ব্যাংক ট্রান্সফার</option>
              </select>
            </div>

            <div className="flex items-end justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {submitting ? 'সংরক্ষণ হচ্ছে...' : 'দান সংরক্ষণ করুন'}
              </button>
            </div>

            {feedback && (
              <div className="sm:col-span-2 lg:col-span-3">
                <p
                  className={`text-xs font-medium ${
                    feedback.kind === 'ok' ? 'text-[#157347]' : 'text-[#DC2626]'
                  }`}
                >
                  {feedback.text}
                </p>
              </div>
            )}
          </form>
        </section>
      )}

      <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E2E8E4]">
          <div>
            <h2 className="text-lg font-bold text-[#18221D]">এককালীন দান গ্রহণ তালিকা</h2>
            <p className="text-xs text-[#4F5E56] mt-1 tabular-nums">
              মোট এন্ট্রি: {formatCount(filtered.length)}টি
              <span aria-hidden="true"> · </span>
              মোট প্রাপ্ত দান:{' '}
              <strong className="font-mono text-[#157347]">{formatTaka(totalDonations)}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#4F5E56] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="দাতার নাম বা খাত খুঁজুন..."
                className="pl-9 pr-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white w-48 sm:w-56 focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <select
              aria-label="মাধ্যম ফিল্টার"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
              className="px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
            >
              <option value="all">সকল মাধ্যম</option>
              <option value="cash">নগদ (হাতে)</option>
              <option value="bkash">বিকাশ</option>
              <option value="nagad">নগদ (অ্যাপ)</option>
              <option value="bank">ব্যাংক ট্রান্সফার</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-[#4F5E56]">দানের তালিকা লোড হচ্ছে...</div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#4F5E56]">
            এখনো কোনো এককালীন দান নথিভুক্ত হয়নি।
          </div>
        ) : (
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E8E4] text-xs text-[#4F5E56]">
                  <th className="py-3 pr-3 text-left font-semibold">তারিখ</th>
                  <th className="py-3 px-3 text-left font-semibold">দাতার নাম</th>
                  <th className="py-3 px-3 text-left font-semibold">খাত / উদ্দেশ্য</th>
                  <th className="py-3 px-3 text-right font-semibold">পরিমাণ</th>
                  <th className="py-3 px-3 text-left font-semibold">গ্রহণকারী</th>
                  {isAdmin && <th className="py-3 pl-3 text-right font-semibold">কার্যক্রম</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF]">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F9FBFA]">
                    <td className="py-3.5 pr-3 text-xs text-[#35443D] whitespace-nowrap tabular-nums">
                      {renderDonationDate(item)}
                    </td>
                    <td className="py-3.5 px-3 font-semibold text-[#18221D]">
                      {item.memberName}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#4F5E56]">
                      {item.note || 'সাধারণ তহবিল'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums font-bold text-[#157347] whitespace-nowrap">
                      {formatTaka(item.amount)}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#35443D] whitespace-nowrap">
                      ক্যাশিয়ার / অ্যাডমিন · {PAYMENT_METHOD_LABELS[item.paymentMethod]}
                    </td>
                    {isAdmin && (
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDeleteDonation(item)}
                          aria-label="মুছে ফেলুন"
                          className="p-1.5 rounded-md text-[#DC2626] hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
