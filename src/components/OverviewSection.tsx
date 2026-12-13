import { useEffect, useMemo, useState } from 'react';
import { Database, MessageCircle, ShieldCheck, Sprout } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import {
  EFFECTIVE_ROLE_LABELS,
  FOUNDATION_LOGO_URL,
  MEMBER_ROLE_LABELS,
  formatCount,
  formatMonthBn,
  formatTaka,
  getCurrentMonthYM,
} from '../lib/formatters';
import type {
  Contribution,
  EffectiveRole,
  Member,
  Project,
} from '../types/foundation';

interface OverviewSectionProps {
  effectiveRole: EffectiveRole;
  userEmail: string | null;
  members: Member[];
  contributions: Contribution[];
  projects: Project[];
  loading: boolean;
  seeding: boolean;
  onSeedSampleData: () => void;
  onOpenLogin: () => void;
}

export function computeMemberMonthStats(
  member: Member,
  month: string,
  contributions: Contribution[]
) {
  const paidForMonth = contributions
    .filter(
      (c) =>
        c.memberId === member.id &&
        c.type === 'monthly' &&
        c.month === month &&
        c.status === 'paid'
    )
    .reduce((sum, c) => sum + c.amount, 0);

  const explicitDueForMonth = contributions
    .filter(
      (c) =>
        c.memberId === member.id &&
        c.type === 'monthly' &&
        c.month === month &&
        c.status === 'due'
    )
    .reduce((sum, c) => sum + c.amount, 0);

  const fee = member.isActive ? member.monthlyFee : 0;
  const dueForMonth =
    explicitDueForMonth > 0
      ? Math.max(0, explicitDueForMonth - Math.max(0, paidForMonth - fee))
      : Math.max(0, fee - paidForMonth);

  return { fee, paidForMonth, dueForMonth };
}

export function enumerateMonthsRange(startYM: string, endYM: string): string[] {
  if (!/^\d{4}-\d{2}$/.test(startYM) || !/^\d{4}-\d{2}$/.test(endYM)) {
    return [endYM];
  }
  const [sy, sm] = startYM.split('-').map(Number);
  const [ey, em] = endYM.split('-').map(Number);
  const months: string[] = [];
  let y = sy;
  let m = sm;
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 36) {
    months.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return months.length > 0 ? months : [endYM];
}

export function computeMemberTotalDueAllMonths(
  member: Member,
  contributions: Contribution[],
  currentMonth: string
): number {
  const startMonth =
    member.joinedMonth <= currentMonth ? member.joinedMonth : currentMonth;
  const months = enumerateMonthsRange(startMonth, currentMonth);
  let total = 0;
  for (const ym of months) {
    total += computeMemberMonthStats(member, ym, contributions).dueForMonth;
  }
  // Also include any explicit 'due' rows outside that month window
  const monthSet = new Set(months);
  const extraDue = contributions
    .filter(
      (c) =>
        c.memberId === member.id &&
        c.type === 'monthly' &&
        c.status === 'due' &&
        !monthSet.has(c.month)
    )
    .reduce((sum, c) => sum + c.amount, 0);
  return total + extraDue;
}

export function OverviewSection({
  effectiveRole,
  userEmail,
  members,
  contributions,
  projects,
  loading,
  seeding,
  onSeedSampleData,
  onOpenLogin,
}: OverviewSectionProps) {
  const [logoError, setLogoError] = useState(false);
  const currentMonth = getCurrentMonthYM();

  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);

  useEffect(() => {
    if (!selectedMemberId && members.length > 0) {
      setSelectedMemberId(members[0].id);
    }
  }, [members, selectedMemberId]);

  const committeeMembers = useMemo(
    () => members.filter((m) => m.roleType === 'admin' || m.roleType === 'cashier'),
    [members]
  );

  const monthOptions = useMemo(() => {
    const set = new Set<string>([currentMonth]);
    contributions.forEach((c) => set.add(c.month));
    members.forEach((m) => set.add(m.joinedMonth));
    return Array.from(set).sort().reverse();
  }, [contributions, members, currentMonth]);

  // 4 Summary KPIs matching user spec
  const totalMonthlyCollected = useMemo(
    () =>
      contributions
        .filter((c) => c.type === 'monthly' && c.status === 'paid')
        .reduce((sum, c) => sum + c.amount, 0),
    [contributions]
  );

  const totalDueAll = useMemo(
    () =>
      members.reduce(
        (sum, m) => sum + computeMemberTotalDueAllMonths(m, contributions, currentMonth),
        0
      ),
    [members, contributions, currentMonth]
  );

  const totalOneTimeDonation = useMemo(
    () =>
      contributions
        .filter((c) => c.type === 'donation' && c.status === 'paid')
        .reduce((sum, c) => sum + c.amount, 0),
    [contributions]
  );

  const totalVolunteersCount = members.length;

  const selectedMember = members.find((m) => m.id === selectedMemberId) ?? null;
  const selectedDueInfo = useMemo(() => {
    if (!selectedMember) return null;
    const monthStats = computeMemberMonthStats(selectedMember, selectedMonth, contributions);
    const totalDue = computeMemberTotalDueAllMonths(selectedMember, contributions, currentMonth);
    return { ...monthStats, totalDue };
  }, [selectedMember, selectedMonth, contributions, currentMonth]);

  const isEmptyDatabase =
    !loading && members.length === 0 && contributions.length === 0 && projects.length === 0;

  return (
    <div className="space-y-6">
      {/* Foundation Hero & Current View Status */}
      <section className="bg-white border border-[#DCE4DF] rounded-xl p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-[#D4AF37] bg-white p-1 shrink-0 flex items-center justify-center overflow-hidden">
              {!logoError ? (
                <img
                  src={FOUNDATION_LOGO_URL}
                  alt="আদ দাওয়াত উল্লাহ ফাউন্ডেশন লোগো"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="w-full h-full object-contain rounded-full"
                />
              ) : (
                <Sprout className="w-8 h-8 text-[#0F5132]" />
              )}
            </div>
            <div>
              <p className="text-xs font-medium text-[#0F5132] mb-1">
                মানবতার সেবায় আল্লাহর সন্তুষ্টির আশায়
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#18221D] text-balance leading-tight">
                আদ দাওয়াত উল্লাহ ফাউন্ডেশন
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#4F5E56]">
                <span>বর্তমান ভিউ: {EFFECTIVE_ROLE_LABELS[effectiveRole]}</span>
                {userEmail && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{userEmail}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <PWAInstallButton />
            {effectiveRole === 'admin' && isEmptyDatabase && (
              <button
                type="button"
                disabled={seeding}
                onClick={onSeedSampleData}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Database className="w-4 h-4" />
                {seeding ? 'যুক্ত হচ্ছে...' : 'নমুনা তথ্য যুক্ত করুন'}
              </button>
            )}
            {effectiveRole === 'viewer' && (
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#0F5132] text-[#0F5132] text-sm font-semibold hover:bg-[#0F5132]/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                অ্যাডমিন / ক্যাশিয়ার লগইন
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4 Summary Stats Grid */}
      <section aria-label="সারসংক্ষেপ পরিসংখ্যান" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE4DF] rounded-xl p-5">
          <p className="text-xs font-medium text-[#4F5E56]">মোট চাঁদা আদায়</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#157347]">
            {loading ? '—' : formatTaka(totalMonthlyCollected)}
          </p>
        </div>

        <div className="bg-white border border-[#DCE4DF] rounded-xl p-5">
          <p className="text-xs font-medium text-[#4F5E56]">মোট বকেয়া চাঁদা</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#DC2626]">
            {loading ? '—' : formatTaka(totalDueAll)}
          </p>
        </div>

        <div className="bg-white border border-[#DCE4DF] rounded-xl p-5">
          <p className="text-xs font-medium text-[#4F5E56]">এককালীন দান গ্রহণ</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#0F5132]">
            {loading ? '—' : formatTaka(totalOneTimeDonation)}
          </p>
        </div>

        <div className="bg-white border border-[#DCE4DF] rounded-xl p-5">
          <p className="text-xs font-medium text-[#4F5E56]">মোট স্বেচ্ছাসেবক</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#18221D]">
            {loading ? '—' : `${formatCount(totalVolunteersCount)} জন`}
          </p>
        </div>
      </section>

      {/* Empty Database Notice */}
      {isEmptyDatabase && (
        <section className="bg-white border border-[#DCE4DF] rounded-xl p-8 text-center">
          <h2 className="text-lg font-bold text-[#18221D] mb-2">
            ফাউন্ডেশনের ডাটাবেস এখনো খালি রয়েছে
          </h2>
          <p className="text-sm text-[#4F5E56] max-w-lg mx-auto mb-5">
            পরিচালনা কমিটি, স্বেচ্ছাসেবকদের মাসিক চাঁদা, বকেয়া ও প্রজেক্ট শুরু করতে অ্যাডমিন হিসেবে লগইন করে প্রাথমিক তথ্য যুক্ত করুন।
          </p>
          {effectiveRole === 'admin' ? (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedSampleData}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] transition-colors cursor-pointer"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'তথ্য যুক্ত হচ্ছে...' : 'প্রাথমিক নমুনা তথ্য যুক্ত করুন'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] transition-colors cursor-pointer"
            >
              অ্যাডমিন লগইন করুন
            </button>
          )}
        </section>
      )}

      {/* পরিচালনা কমিটি (৩ জন অ্যাডমিন ও ১ জন ক্যাশিয়ার) */}
      <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E2E8E4]">
          <h2 className="text-base sm:text-lg font-bold text-[#18221D]">
            পরিচালনা কমিটি (৩ জন অ্যাডমিন ও ১ জন ক্যাশিয়ার)
          </h2>
          <span className="text-xs text-[#4F5E56] tabular-nums">
            মোট দায়িত্বশীল: {formatCount(committeeMembers.length)} জন
          </span>
        </div>

        {loading ? (
          <p className="text-sm text-[#4F5E56] py-6">কমিটির তালিকা লোড হচ্ছে...</p>
        ) : committeeMembers.length === 0 ? (
          <p className="text-sm text-[#4F5E56] py-6">
            কমিটির কোনো অ্যাডমিন বা ক্যাশিয়ার এখনো যুক্ত করা হয়নি।
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
            {committeeMembers.map((member) => {
              const isCashier = member.roleType === 'cashier';
              return (
                <article
                  key={member.id}
                  className="bg-[#F9FBFA] border border-[#E2E8E4] rounded-lg p-4"
                >
                  <p
                    className={`text-xs font-bold mb-1.5 ${
                      isCashier ? 'text-[#B45309]' : 'text-[#0F5132]'
                    }`}
                  >
                    {MEMBER_ROLE_LABELS[member.roleType]}
                  </p>
                  <h3 className="text-sm font-bold text-[#18221D]">{member.name}</h3>
                  <p className="text-xs text-[#4F5E56] mt-0.5">{member.designation}</p>
                  <p className="text-xs text-[#4F5E56] mt-3 pt-2.5 border-t border-[#E6ECE8] tabular-nums">
                    মাসিক চাঁদা: <strong className="font-mono text-[#18221D]">{formatTaka(member.monthlyFee)}</strong>
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* নিজের বকেয়া যাচাই করুন */}
      <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
        <h2 className="text-base sm:text-lg font-bold text-[#18221D] mb-4">
          নিজের বকেয়া যাচাই করুন
        </h2>

        {members.length === 0 ? (
          <p className="text-sm text-[#4F5E56]">
            বকেয়া যাচাই করার জন্য এখনো কোনো স্বেচ্ছাসেবক তালিকাভুক্ত নেই।
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="myDueSelect"
                  className="block text-xs font-semibold text-[#18221D] mb-1.5"
                >
                  স্বেচ্ছাসেবক নির্বাচন করুন
                </label>
                <select
                  id="myDueSelect"
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.designation})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="myDueMonth"
                  className="block text-xs font-semibold text-[#18221D] mb-1.5"
                >
                  মাস নির্বাচন করুন
                </label>
                <select
                  id="myDueMonth"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
                >
                  {monthOptions.map((ym) => (
                    <option key={ym} value={ym}>
                      {formatMonthBn(ym)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedMember && selectedDueInfo && (
              <div className="mt-5 pt-5 border-t border-[#E2E8E4] grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <p className="text-xs text-[#4F5E56]">মাসিক ধার্য চাঁদা</p>
                  <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#18221D]">
                    {formatTaka(selectedDueInfo.fee)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#4F5E56]">
                    আদায় ({formatMonthBn(selectedMonth)})
                  </p>
                  <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#157347]">
                    {formatTaka(selectedDueInfo.paidForMonth)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#4F5E56]">
                    বকেয়া ({formatMonthBn(selectedMonth)})
                  </p>
                  <p
                    className={`mt-1 text-lg font-bold font-mono tabular-nums ${
                      selectedDueInfo.dueForMonth > 0 ? 'text-[#DC2626]' : 'text-[#157347]'
                    }`}
                  >
                    {selectedDueInfo.dueForMonth > 0
                      ? formatTaka(selectedDueInfo.dueForMonth)
                      : 'পরিশোধিত (৳ ০)'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#4F5E56]">মোট বকেয়া (সব মাস)</p>
                  <p
                    className={`mt-1 text-lg font-bold font-mono tabular-nums ${
                      selectedDueInfo.totalDue > 0 ? 'text-[#DC2626]' : 'text-[#157347]'
                    }`}
                  >
                    {formatTaka(selectedDueInfo.totalDue)}
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* ফাউন্ডেশন অফিসিয়াল হোয়াটসঅ্যাপ গ্রুপ */}
      <section className="bg-white border border-[#DCE4DF] rounded-xl p-6 text-center">
        <h2 className="text-base sm:text-lg font-bold text-[#18221D] mb-2">
          ফাউন্ডেশন অফিসিয়াল হোয়াটসঅ্যাপ গ্রুপ
        </h2>
        <p className="text-xs sm:text-sm text-[#4F5E56] max-w-xl mx-auto mb-4 leading-relaxed">
          সকল স্বেচ্ছাসেবক ও সদস্যদের সাথে যুক্ত থাকতে এবং আপডেট পেতে আমাদের হোয়াটসঅ্যাপ গ্রুপে যোগ দিন।
        </p>
        <a
          href="https://chat.whatsapp.com/CgUCIN9JI8REfEluqI3bru?s=cl&p=a&iam=2"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#128C7E] text-white text-sm font-bold hover:bg-[#0E7266] transition-colors whitespace-nowrap shrink-0"
        >
          <MessageCircle className="w-4 h-4" />
          হোয়াটসঅ্যাপ গ্রুপে যুক্ত হোন
        </a>
      </section>
    </div>
  );
}
