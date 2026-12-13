import { useMemo, useState } from 'react';
import { collection, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CheckCircle2, Search } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  MEMBER_ROLE_LABELS,
  formatMonthBn,
  formatTaka,
  generateDocId,
  getCurrentMonthYM,
  sanitizeText,
} from '../lib/formatters';
import {
  computeMemberMonthStats,
  computeMemberTotalDueAllMonths,
} from './OverviewSection';
import type { Contribution, EffectiveRole, Member } from '../types/foundation';

interface VolunteersDueSectionProps {
  effectiveRole: EffectiveRole;
  userUid: string | null;
  members: Member[];
  contributions: Contribution[];
  loading: boolean;
}

export function VolunteersDueSection({
  effectiveRole,
  userUid,
  members,
  contributions,
  loading,
}: VolunteersDueSectionProps) {
  const canCollect = effectiveRole === 'admin' || effectiveRole === 'cashier';
  const currentMonth = getCurrentMonthYM();

  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [searchTerm, setSearchTerm] = useState('');
  const [collectingId, setCollectingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const monthOptions = useMemo(() => {
    const set = new Set<string>([currentMonth]);
    contributions.forEach((c) => set.add(c.month));
    members.forEach((m) => set.add(m.joinedMonth));
    return Array.from(set).sort().reverse();
  }, [contributions, members, currentMonth]);

  const rows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return members
      .filter(
        (m) =>
          !q ||
          m.name.toLowerCase().includes(q) ||
          m.designation.toLowerCase().includes(q)
      )
      .map((member) => {
        const monthStats = computeMemberMonthStats(member, selectedMonth, contributions);
        const totalDueAllMonths = computeMemberTotalDueAllMonths(
          member,
          contributions,
          currentMonth
        );
        return {
          member,
          ...monthStats,
          totalDueAllMonths,
        };
      });
  }, [members, selectedMonth, contributions, currentMonth, searchTerm]);

  const sumFee = rows.reduce((s, r) => s + r.fee, 0);
  const sumPaid = rows.reduce((s, r) => s + r.paidForMonth, 0);
  const sumDueMonth = rows.reduce((s, r) => s + r.dueForMonth, 0);
  const sumDueAll = rows.reduce((s, r) => s + r.totalDueAllMonths, 0);

  async function handleQuickCollect(member: Member, dueAmount: number) {
    if (!canCollect || !userUid || dueAmount <= 0) return;
    setCollectingId(member.id);
    setFeedback(null);

    const docId = generateDocId('contrib');
    try {
      await setDoc(doc(collection(db, 'contributions'), docId), {
        memberId: member.id,
        memberName: sanitizeText(member.name, 120),
        month: selectedMonth,
        type: 'monthly',
        amount: dueAmount,
        status: 'paid',
        paymentMethod: 'cash',
        receiptNo: `ADU-${Math.floor(1000 + Math.random() * 9000)}`,
        note: `${formatMonthBn(selectedMonth)} মাসের চাঁদা আদায়`,
        isPublicTransparency: true,
        recordedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFeedback(
        `${member.name}-এর ${formatMonthBn(selectedMonth)} মাসের ${formatTaka(dueAmount)} আদায় নথিভুক্ত হয়েছে।`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `contributions/${docId}`);
    } finally {
      setCollectingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E2E8E4]">
          <div>
            <h2 className="text-lg font-bold text-[#18221D]">
              স্বেচ্ছাসেবকদের তালিকা ও মাসিক চাঁদার হিসাব
            </h2>
            <p className="text-xs text-[#4F5E56] mt-1">
              নির্বাচিত মাস অনুযায়ী প্রত্যেকের ধার্য চাঁদা, আদায় এবং সর্বমোট বকেয়া দেখুন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#4F5E56] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="নাম বা পদবি খুঁজুন..."
                className="pl-9 pr-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white w-48 sm:w-56 focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <select
              id="filterMonthSelect"
              aria-label="মাস নির্বাচন করুন"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
            >
              {monthOptions.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthBn(ym)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {feedback && (
          <div className="mt-4 px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-[#157347]">
            {feedback}
          </div>
        )}

        {loading ? (
          <div className="py-10 text-center text-sm text-[#4F5E56]">তালিকা লোড হচ্ছে...</div>
        ) : rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#4F5E56]">
            কোনো স্বেচ্ছাসেবক বা সদস্য পাওয়া যায়নি।
          </div>
        ) : (
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E8E4] text-xs text-[#4F5E56]">
                  <th className="py-3 pr-3 text-left font-semibold">নাম ও পদবি</th>
                  <th className="py-3 px-3 text-left font-semibold">নির্বাচিত মাস</th>
                  <th className="py-3 px-3 text-right font-semibold">ধার্য চাঁদা</th>
                  <th className="py-3 px-3 text-right font-semibold">আদায় হয়েছে</th>
                  <th className="py-3 px-3 text-right font-semibold">বকেয়া</th>
                  <th className="py-3 px-3 text-right font-semibold">মোট বকেয়া (সব মাস)</th>
                  {canCollect && <th className="py-3 pl-3 text-right font-semibold">আদায়</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF]">
                {rows.map(({ member, fee, paidForMonth, dueForMonth, totalDueAllMonths }) => (
                  <tr key={member.id} className="hover:bg-[#F9FBFA]">
                    <td className="py-3.5 pr-3">
                      <p className="font-semibold text-[#18221D]">{member.name}</p>
                      <p className="text-xs text-[#4F5E56] mt-0.5">
                        {member.designation}
                        <span aria-hidden="true"> · </span>
                        {MEMBER_ROLE_LABELS[member.roleType]}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#35443D] whitespace-nowrap tabular-nums">
                      {formatMonthBn(selectedMonth)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#18221D] whitespace-nowrap">
                      {formatTaka(fee)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-[#157347] whitespace-nowrap">
                      {formatTaka(paidForMonth)}
                    </td>
                    <td
                      className={`py-3.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        dueForMonth > 0 ? 'text-[#DC2626]' : 'text-[#157347]'
                      }`}
                    >
                      {dueForMonth > 0 ? formatTaka(dueForMonth) : 'পরিশোধিত'}
                    </td>
                    <td
                      className={`py-3.5 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                        totalDueAllMonths > 0 ? 'text-[#DC2626]' : 'text-[#157347]'
                      }`}
                    >
                      {formatTaka(totalDueAllMonths)}
                    </td>
                    {canCollect && (
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        {dueForMonth > 0 ? (
                          <button
                            type="button"
                            disabled={collectingId === member.id}
                            onClick={() => handleQuickCollect(member, dueForMonth)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0A3622] disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {collectingId === member.id ? '...' : 'আদায় করুন'}
                          </button>
                        ) : (
                          <span className="text-xs text-[#157347] font-medium">সম্পন্ন</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#DCE4DF] bg-[#F9FBFA] font-bold text-xs sm:text-sm">
                  <td className="py-3 pr-3 text-[#18221D]" colSpan={2}>
                    সর্বমোট ({formatMonthBn(selectedMonth)})
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#18221D]">
                    {formatTaka(sumFee)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#157347]">
                    {formatTaka(sumPaid)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#DC2626]">
                    {formatTaka(sumDueMonth)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#DC2626]">
                    {formatTaka(sumDueAll)}
                  </td>
                  {canCollect && <td />}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
