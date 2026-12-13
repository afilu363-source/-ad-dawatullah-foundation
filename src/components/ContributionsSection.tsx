import { useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { CalendarPlus, CheckCircle2, Plus, Search, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CONTRIBUTION_STATUS_LABELS,
  CONTRIBUTION_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  formatCount,
  formatMonthBn,
  formatTaka,
  generateDocId,
  getCurrentMonthYM,
  sanitizeText,
} from '../lib/formatters';
import type {
  Contribution,
  ContributionStatus,
  ContributionType,
  EffectiveRole,
  Member,
  PaymentMethod,
} from '../types/foundation';

interface ContributionsSectionProps {
  effectiveRole: EffectiveRole;
  userUid: string | null;
  members: Member[];
  contributions: Contribution[];
  loading: boolean;
}

export function ContributionsSection({
  effectiveRole,
  userUid,
  members,
  contributions,
  loading,
}: ContributionsSectionProps) {
  const canRecord = effectiveRole === 'admin' || effectiveRole === 'cashier';
  const isAdmin = effectiveRole === 'admin';

  const [statusFilter, setStatusFilter] = useState<'all' | ContributionStatus>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Form state
  const [memberId, setMemberId] = useState<string>('external');
  const [externalName, setExternalName] = useState('');
  const [month, setMonth] = useState(getCurrentMonthYM());
  const [type, setType] = useState<ContributionType>('monthly');
  const [amount, setAmount] = useState('500');
  const [status, setStatus] = useState<ContributionStatus>('paid');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [receiptNo, setReceiptNo] = useState('');
  const [note, setNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [generatingDues, setGeneratingDues] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    set.add(getCurrentMonthYM());
    contributions.forEach((c) => set.add(c.month));
    return Array.from(set).sort().reverse();
  }, [contributions]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return contributions.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (monthFilter !== 'all' && item.month !== monthFilter) return false;
      if (q && !item.memberName.toLowerCase().includes(q) && !item.receiptNo.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [contributions, statusFilter, monthFilter, searchTerm]);

  const filteredPaidTotal = filtered
    .filter((c) => c.status === 'paid')
    .reduce((sum, c) => sum + c.amount, 0);
  const filteredDueTotal = filtered
    .filter((c) => c.status === 'due')
    .reduce((sum, c) => sum + c.amount, 0);

  function handleMemberSelect(selectedId: string) {
    setMemberId(selectedId);
    if (selectedId === 'external') {
      setType('donation');
    } else {
      const m = members.find((mem) => mem.id === selectedId);
      if (m) {
        setType('monthly');
        setAmount(String(m.monthlyFee > 0 ? m.monthlyFee : 500));
      }
    }
  }

  async function handleAddContribution(e: React.FormEvent) {
    e.preventDefault();
    if (!canRecord || !userUid) return;

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10000000) {
      setFeedback({ kind: 'err', text: 'সঠিক টাকার পরিমাণ লিখুন (০ এর বেশি)।' });
      return;
    }

    if (!/^\d{4}-\d{2}$/.test(month)) {
      setFeedback({ kind: 'err', text: 'সঠিক মাস (YYYY-MM) নির্বাচন করুন।' });
      return;
    }

    let resolvedMemberName = sanitizeText(externalName, 120);
    if (memberId !== 'external') {
      const m = members.find((mem) => mem.id === memberId);
      if (!m) {
        setFeedback({ kind: 'err', text: 'নির্বাচিত সদস্য পাওয়া যায়নি।' });
        return;
      }
      resolvedMemberName = sanitizeText(m.name, 120);
    }

    if (!resolvedMemberName) {
      setFeedback({ kind: 'err', text: 'দাতার নাম লিখুন অথবা সদস্য নির্বাচন করুন।' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    const docId = generateDocId('contrib');
    const path = `contributions/${docId}`;

    try {
      await setDoc(doc(collection(db, 'contributions'), docId), {
        memberId,
        memberName: resolvedMemberName,
        month,
        type,
        amount: numericAmount,
        status,
        paymentMethod: status === 'due' ? 'none' : paymentMethod,
        receiptNo: sanitizeText(receiptNo, 40),
        note: sanitizeText(note, 300),
        isPublicTransparency: true,
        recordedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setExternalName('');
      setReceiptNo('');
      setNote('');
      setFeedback({ kind: 'ok', text: 'চাঁদা / অনুদানের তথ্য সফলভাবে সংরক্ষণ করা হয়েছে।' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMarkAsPaid(item: Contribution) {
    if (!canRecord || !userUid || item.status === 'paid') return;
    const path = `contributions/${item.id}`;
    try {
      await updateDoc(doc(db, 'contributions', item.id), {
        status: 'paid',
        paymentMethod: 'cash',
        receiptNo: item.receiptNo || `ADU-${Math.floor(1000 + Math.random() * 9000)}`,
        updatedAt: serverTimestamp(),
      });
      setFeedback({ kind: 'ok', text: `${item.memberName}-এর বকেয়া পরিশোধিত হিসেবে চিহ্নিত হয়েছে।` });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  async function handleDeleteContribution(item: Contribution) {
    if (!isAdmin) return;
    const path = `contributions/${item.id}`;
    try {
      await deleteDoc(doc(db, 'contributions', item.id));
      setFeedback({ kind: 'ok', text: 'এন্ট্রি মুছে ফেলা হয়েছে।' });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  async function handleGenerateMonthlyDues() {
    if (!canRecord || !userUid) return;
    const targetMonth = monthFilter !== 'all' ? monthFilter : getCurrentMonthYM();
    const activeMembers = members.filter((m) => m.isActive && m.monthlyFee > 0);
    const existingMemberIdsForMonth = new Set(
      contributions
        .filter((c) => c.month === targetMonth && c.type === 'monthly')
        .map((c) => c.memberId)
    );

    const missingMembers = activeMembers.filter((m) => !existingMemberIdsForMonth.has(m.id));
    if (missingMembers.length === 0) {
      setFeedback({
        kind: 'ok',
        text: `${formatMonthBn(targetMonth)} মাসের সকল সক্রিয় সদস্যের চাঁদার এন্ট্রি ইতিমধ্যেই রয়েছে।`,
      });
      return;
    }

    setGeneratingDues(true);
    setFeedback(null);
    const batch = writeBatch(db);
    for (const m of missingMembers.slice(0, 50)) {
      const id = generateDocId('due');
      batch.set(doc(db, 'contributions', id), {
        memberId: m.id,
        memberName: sanitizeText(m.name, 120),
        month: targetMonth,
        type: 'monthly',
        amount: m.monthlyFee,
        status: 'due',
        paymentMethod: 'none',
        receiptNo: '',
        note: `${formatMonthBn(targetMonth)} মাসিক চাঁদা`,
        isPublicTransparency: true,
        recordedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      setFeedback({
        kind: 'ok',
        text: `${formatMonthBn(targetMonth)} মাসের জন্য ${formatCount(
          Math.min(missingMembers.length, 50)
        )} জন সদস্যের বকেয়া তালিকা তৈরি হয়েছে।`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'contributions_batch_dues');
    } finally {
      setGeneratingDues(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Add Contribution / Due Form (Admin & Cashier only) */}
      {canRecord && (
        <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-bold text-[#18221D]">নতুন চাঁদা / অনুদান এন্ট্রি</h2>
              <p className="text-xs text-[#4F5E56] mt-0.5">
                ক্যাশিয়ার এবং অ্যাডমিন মাসিক চাঁদা, বকেয়া ও বিশেষ অনুদান যোগ করতে পারবেন।
              </p>
            </div>
            <button
              type="button"
              disabled={generatingDues || members.length === 0}
              onClick={handleGenerateMonthlyDues}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#0F5132] text-[#0F5132] text-xs font-semibold hover:bg-[#0F5132]/5 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4" />
              {generatingDues ? 'তৈরি হচ্ছে...' : 'মাসের বকেয়া তালিকা তৈরি করুন'}
            </button>
          </div>

          <form onSubmit={handleAddContribution} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                সদস্য / দাতার ধরন
              </label>
              <select
                value={memberId}
                onChange={(e) => handleMemberSelect(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              >
                <option value="external">বাইরের দাতা / বিশেষ অনুদান</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({formatTaka(m.monthlyFee)})
                  </option>
                ))}
              </select>
            </div>

            {memberId === 'external' ? (
              <div>
                <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                  দাতার নাম *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={externalName}
                  onChange={(e) => setExternalName(e.target.value)}
                  placeholder="যেমন: আলহাজ্ব করিম সাহেব"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                  চাঁদার ধরন
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as ContributionType)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
                >
                  <option value="monthly">মাসিক চাঁদা</option>
                  <option value="donation">বিশেষ অনুদান</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">মাস *</label>
              <input
                type="month"
                required
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono focus:outline-none focus:border-[#0F5132]"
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
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono tabular-nums focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">অবস্থা</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ContributionStatus)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              >
                <option value="paid">পরিশোধিত</option>
                <option value="due">বকেয়া</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                পরিশোধের মাধ্যম
              </label>
              <select
                value={status === 'due' ? 'none' : paymentMethod}
                disabled={status === 'due'}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white disabled:bg-[#F3F6F4] focus:outline-none focus:border-[#0F5132]"
              >
                <option value="cash">নগদ (হাতে)</option>
                <option value="bkash">বিকাশ</option>
                <option value="nagad">নগদ (অ্যাপ)</option>
                <option value="bank">ব্যাংক ট্রান্সফার</option>
                <option value="none">অনির্ধারিত</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                রসিদ নম্বর
              </label>
              <input
                type="text"
                maxLength={40}
                value={receiptNo}
                onChange={(e) => setReceiptNo(e.target.value)}
                placeholder="ঐচ্ছিক (যেমন: ADU-105)"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">মন্তব্য</label>
              <input
                type="text"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="সংক্ষিপ্ত নোট"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-between gap-4 pt-1">
              {feedback ? (
                <p
                  className={`text-xs font-medium ${
                    feedback.kind === 'ok' ? 'text-[#157347]' : 'text-[#DC2626]'
                  }`}
                >
                  {feedback.text}
                </p>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {submitting ? 'সংরক্ষণ হচ্ছে...' : 'এন্ট্রি যোগ করুন'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Ledger Table & Filters */}
      <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E2E8E4]">
          <div>
            <h2 className="text-lg font-bold text-[#18221D]">মাসিক চাঁদা, বকেয়া ও অনুদান খতিয়ান</h2>
            <p className="text-xs text-[#4F5E56] mt-1 tabular-nums">
              ফিল্টারকৃত আদায়: <strong className="text-[#157347] font-mono">{formatTaka(filteredPaidTotal)}</strong>
              <span aria-hidden="true"> · </span>
              বকেয়া: <strong className="text-[#DC2626] font-mono">{formatTaka(filteredDueTotal)}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#4F5E56] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="নাম বা রসিদ খুঁজুন..."
                className="pl-9 pr-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white w-48 sm:w-56 focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="মাস নির্বাচন"
              className="px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
            >
              <option value="all">সকল মাস</option>
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthBn(ym)}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 p-1 bg-[#F1F5F3] rounded-lg">
              {(['all', 'paid', 'due'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === tab
                      ? 'bg-white text-[#18221D] shadow-xs'
                      : 'text-[#4F5E56] hover:text-[#18221D]'
                  }`}
                >
                  {tab === 'all' ? 'সকল' : CONTRIBUTION_STATUS_LABELS[tab]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-[#4F5E56]">তথ্য লোড হচ্ছে...</div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#4F5E56]">
            নির্বাচিত ফিল্টারে কোনো চাঁদা বা অনুদানের রেকর্ড পাওয়া যায়নি।
          </div>
        ) : (
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E8E4] text-xs text-[#4F5E56]">
                  <th className="py-3 pr-3 text-left font-semibold">সদস্য / দাতা</th>
                  <th className="py-3 px-3 text-left font-semibold">মাস</th>
                  <th className="py-3 px-3 text-left font-semibold">ধরন ও মাধ্যম</th>
                  <th className="py-3 px-3 text-right font-semibold">পরিমাণ</th>
                  <th className="py-3 px-3 text-center font-semibold">অবস্থা</th>
                  {canRecord && <th className="py-3 pl-3 text-right font-semibold">কার্যক্রম</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF]">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F9FBFA]">
                    <td className="py-3.5 pr-3">
                      <p className="font-semibold text-[#18221D]">{item.memberName}</p>
                      {(item.receiptNo || item.note) && (
                        <p className="text-xs text-[#4F5E56] mt-0.5">
                          {item.receiptNo && <span className="font-mono">#{item.receiptNo}</span>}
                          {item.receiptNo && item.note && <span aria-hidden="true"> · </span>}
                          {item.note}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#35443D] whitespace-nowrap tabular-nums">
                      {formatMonthBn(item.month)}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#4F5E56]">
                      <span>{CONTRIBUTION_TYPE_LABELS[item.type]}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{PAYMENT_METHOD_LABELS[item.paymentMethod]}</span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums font-bold text-[#18221D] whitespace-nowrap">
                      {formatTaka(item.amount)}
                    </td>
                    <td className="py-3.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`text-xs font-bold ${
                          item.status === 'paid' ? 'text-[#157347]' : 'text-[#DC2626]'
                        }`}
                      >
                        {CONTRIBUTION_STATUS_LABELS[item.status]}
                      </span>
                    </td>
                    {canRecord && (
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {item.status === 'due' && (
                            <button
                              type="button"
                              onClick={() => handleMarkAsPaid(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#157347] text-white text-xs font-semibold hover:bg-[#0F5132] transition-colors cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              আদায় করুন
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteContribution(item)}
                              aria-label="মুছে ফেলুন"
                              className="p-1.5 rounded-md text-[#DC2626] hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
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
