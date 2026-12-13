import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { ShieldCheck } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  EFFECTIVE_ROLE_LABELS,
  formatMonthBn,
  formatTaka,
  generateDocId,
  getCurrentMonthYM,
  getTodayYMD,
  sanitizeText,
} from '../lib/formatters';
import { ContributionsSection } from './ContributionsSection';
import { ExpensesSection } from './ExpensesSection';
import { MembersSection } from './MembersSection';
import { computeMemberMonthStats } from './OverviewSection';
import type {
  Contribution,
  EffectiveRole,
  Expense,
  Member,
  Project,
  ProjectStatus,
  StaffRole,
} from '../types/foundation';

interface AdminCashierPanelProps {
  effectiveRole: EffectiveRole;
  userUid: string | null;
  userEmail: string | null;
  members: Member[];
  contributions: Contribution[];
  expenses: Expense[];
  projects: Project[];
  staffRoles: StaffRole[];
  loading: boolean;
}

type AdminSubTab = 'quickForms' | 'collections' | 'expenses' | 'members';

export function AdminCashierPanel({
  effectiveRole,
  userUid,
  userEmail,
  members,
  contributions,
  expenses,
  projects,
  staffRoles,
  loading,
}: AdminCashierPanelProps) {
  const isAdmin = effectiveRole === 'admin';
  const currentMonth = getCurrentMonthYM();
  const [subTab, setSubTab] = useState<AdminSubTab>('quickForms');

  // Form 1: Edit Monthly Collection
  const [editVolId, setEditVolId] = useState('');
  const [editMonth, setEditMonth] = useState(currentMonth);
  const [editExpectedAmount, setEditExpectedAmount] = useState('300');
  const [editPaidAmount, setEditPaidAmount] = useState('0');
  const [savingMonthly, setSavingMonthly] = useState(false);

  // Form 2: Add Volunteer
  const [newVolName, setNewVolName] = useState('');
  const [newVolPhone, setNewVolPhone] = useState('');
  const [newVolFee, setNewVolFee] = useState('300');
  const [addingVol, setAddingVol] = useState(false);

  // Form 3: Add One-Time Donation
  const [donDonor, setDonDonor] = useState('');
  const [donAmount, setDonAmount] = useState('');
  const [donPurpose, setDonPurpose] = useState('');
  const [donDate, setDonDate] = useState(getTodayYMD());
  const [addingDon, setAddingDon] = useState(false);

  // Form 4: Add Project
  const [projType, setProjType] = useState<ProjectStatus>('ongoing');
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [addingProj, setAddingProj] = useState(false);

  const [panelFeedback, setPanelFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  const monthOptions = useMemo(() => {
    const set = new Set<string>([currentMonth]);
    contributions.forEach((c) => set.add(c.month));
    members.forEach((m) => set.add(m.joinedMonth));
    return Array.from(set).sort().reverse();
  }, [contributions, members, currentMonth]);

  useEffect(() => {
    if (!editVolId && members.length > 0) {
      setEditVolId(members[0].id);
    }
  }, [members, editVolId]);

  useEffect(() => {
    const member = members.find((m) => m.id === editVolId);
    if (!member) return;
    const stats = computeMemberMonthStats(member, editMonth, contributions);
    setEditExpectedAmount(String(member.monthlyFee));
    setEditPaidAmount(String(stats.paidForMonth));
  }, [editVolId, editMonth, members, contributions]);

  if (effectiveRole === 'viewer' || !userUid) {
    return null;
  }

  async function handleSaveMonthlyCollection(e: React.FormEvent) {
    e.preventDefault();
    const member = members.find((m) => m.id === editVolId);
    if (!member) {
      setPanelFeedback({ kind: 'err', text: 'স্বেচ্ছাসেবক নির্বাচন করুন।' });
      return;
    }

    const expectedVal = Math.max(0, Number(editExpectedAmount) || 0);
    const paidVal = Math.max(0, Number(editPaidAmount) || 0);

    setSavingMonthly(true);
    setPanelFeedback(null);

    try {
      // Update member's monthlyFee if Admin changed it
      if (isAdmin && expectedVal !== member.monthlyFee) {
        await updateDoc(doc(db, 'members', member.id), {
          monthlyFee: expectedVal,
          updatedAt: serverTimestamp(),
        });
      }

      // Check existing monthly contribution entries for this member + month
      const existingMonthly = contributions.filter(
        (c) => c.memberId === member.id && c.type === 'monthly' && c.month === editMonth
      );
      const alreadyPaidSum = existingMonthly
        .filter((c) => c.status === 'paid')
        .reduce((s, c) => s + c.amount, 0);
      const dueRecord = existingMonthly.find((c) => c.status === 'due');

      if (paidVal > alreadyPaidSum) {
        const delta = paidVal - alreadyPaidSum;
        if (dueRecord && delta >= dueRecord.amount) {
          // Mark existing due record paid with the new delta
          await updateDoc(doc(db, 'contributions', dueRecord.id), {
            amount: delta,
            status: 'paid',
            paymentMethod: 'cash',
            receiptNo: dueRecord.receiptNo || `ADU-${Math.floor(1000 + Math.random() * 9000)}`,
            note: `${formatMonthBn(editMonth)} মাসের চাঁদা আদায়`,
            updatedAt: serverTimestamp(),
          });
        } else {
          const newId = generateDocId('contrib');
          await setDoc(doc(collection(db, 'contributions'), newId), {
            memberId: member.id,
            memberName: sanitizeText(member.name, 120),
            month: editMonth,
            type: 'monthly',
            amount: delta,
            status: 'paid',
            paymentMethod: 'cash',
            receiptNo: `ADU-${Math.floor(1000 + Math.random() * 9000)}`,
            note: `${formatMonthBn(editMonth)} মাসের চাঁদা আদায়`,
            isPublicTransparency: true,
            recordedBy: userUid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else if (isAdmin && existingMonthly.length > 0 && paidVal !== alreadyPaidSum) {
        // Admin can adjust existing paid record directly
        const firstPaid = existingMonthly.find((c) => c.status === 'paid');
        if (firstPaid && paidVal > 0) {
          await updateDoc(doc(db, 'contributions', firstPaid.id), {
            amount: paidVal,
            updatedAt: serverTimestamp(),
          });
        }
      }

      setPanelFeedback({
        kind: 'ok',
        text: `${member.name}-এর ${formatMonthBn(editMonth)} মাসের হিসাব (${formatTaka(
          paidVal
        )}) আপডেট হয়েছে।`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'contributions/monthly_update');
    } finally {
      setSavingMonthly(false);
    }
  }

  async function handleAddVolunteer(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || !userUid) return;

    const cleanName = sanitizeText(newVolName, 120);
    const cleanPhone = sanitizeText(newVolPhone, 30);
    const fee = Math.max(0, Number(newVolFee) || 300);
    if (!cleanName) return;

    setAddingVol(true);
    setPanelFeedback(null);
    const memberId = generateDocId('mem');
    const batch = writeBatch(db);

    batch.set(doc(db, 'members', memberId), {
      name: cleanName,
      designation: 'স্বেচ্ছাসেবক',
      roleType: 'volunteer',
      monthlyFee: fee,
      joinedMonth: currentMonth,
      isActive: true,
      isPublicRoster: true,
      createdBy: userUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'members', memberId, 'private', 'contact'), {
      phone: cleanPhone,
      email: '',
      address: '',
      notes: '',
      updatedBy: userUid,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setNewVolName('');
      setNewVolPhone('');
      setPanelFeedback({ kind: 'ok', text: `নতুন স্বেচ্ছাসেবক "${cleanName}" যুক্ত হয়েছে।` });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `members/${memberId}`);
    } finally {
      setAddingVol(false);
    }
  }

  async function handleAddDonation(e: React.FormEvent) {
    e.preventDefault();
    if (!userUid) return;

    const cleanDonor = sanitizeText(donDonor, 120) || 'বেনামী দাতা';
    const numericAmount = Number(donAmount);
    const cleanPurpose = sanitizeText(donPurpose, 300) || 'সাধারণ তহবিল';
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setPanelFeedback({ kind: 'err', text: 'দানের সঠিক পরিমাণ লিখুন।' });
      return;
    }

    const month = /^\d{4}-\d{2}-\d{2}$/.test(donDate)
      ? donDate.slice(0, 7)
      : currentMonth;

    setAddingDon(true);
    setPanelFeedback(null);
    const docId = generateDocId('don');

    try {
      await setDoc(doc(collection(db, 'contributions'), docId), {
        memberId: 'external',
        memberName: cleanDonor,
        month,
        type: 'donation',
        amount: numericAmount,
        status: 'paid',
        paymentMethod: 'cash',
        receiptNo: /^\d{4}-\d{2}-\d{2}$/.test(donDate)
          ? donDate
          : `DON-${Math.floor(100 + Math.random() * 900)}`,
        note: cleanPurpose,
        isPublicTransparency: true,
        recordedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setDonDonor('');
      setDonAmount('');
      setDonPurpose('');
      setPanelFeedback({
        kind: 'ok',
        text: `${cleanDonor}-এর ${formatTaka(numericAmount)} এককালীন দান সংরক্ষিত হয়েছে।`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `contributions/${docId}`);
    } finally {
      setAddingDon(false);
    }
  }

  async function handleAddProject(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || !userUid) return;

    const cleanTitle = sanitizeText(projTitle, 160);
    const cleanDesc = sanitizeText(projDesc, 800);
    if (!cleanTitle || !cleanDesc) return;

    setAddingProj(true);
    setPanelFeedback(null);
    const docId = generateDocId('proj');

    try {
      await setDoc(doc(collection(db, 'projects'), docId), {
        title: cleanTitle,
        description: cleanDesc,
        status: projType,
        targetBudget: 30000,
        spentAmount: 0,
        beneficiariesCount: 50,
        location: 'বাংলাদেশ',
        startDate: getTodayYMD(),
        imageKey: projType === 'upcoming' ? 'winter' : 'food',
        isPublic: true,
        createdBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setProjTitle('');
      setProjDesc('');
      setPanelFeedback({ kind: 'ok', text: `নতুন প্রজেক্ট "${cleanTitle}" যুক্ত হয়েছে।` });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `projects/${docId}`);
    } finally {
      setAddingProj(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Role Note */}
      <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-[#0F5132]/10 text-[#0F5132] shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#18221D]">অ্যাডমিন / ক্যাশিয়ার প্যানেল</h2>
            <p className="text-xs text-[#4F5E56] mt-0.5">
              <span>{EFFECTIVE_ROLE_LABELS[effectiveRole]}</span>
              {userEmail && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono">{userEmail}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F1F5F3] rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubTab('quickForms')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'quickForms'
                ? 'bg-white text-[#18221D] shadow-xs'
                : 'text-[#4F5E56] hover:text-[#18221D]'
            }`}
          >
            দ্রুত এন্ট্রি ফর্ম
          </button>
          <button
            type="button"
            onClick={() => setSubTab('collections')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'collections'
                ? 'bg-white text-[#18221D] shadow-xs'
                : 'text-[#4F5E56] hover:text-[#18221D]'
            }`}
          >
            চাঁদা ও বকেয়া খতিয়ান
          </button>
          <button
            type="button"
            onClick={() => setSubTab('expenses')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'expenses'
                ? 'bg-white text-[#18221D] shadow-xs'
                : 'text-[#4F5E56] hover:text-[#18221D]'
            }`}
          >
            খরচের হিসাব
          </button>
          <button
            type="button"
            onClick={() => setSubTab('members')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'members'
                ? 'bg-white text-[#18221D] shadow-xs'
                : 'text-[#4F5E56] hover:text-[#18221D]'
            }`}
          >
            সদস্য, কমিটি ও রোল
          </button>
        </div>
      </section>

      {subTab === 'quickForms' && (
        <div className="space-y-6">
          <div className="bg-[#FFFBEB] border border-[#FDE68A] text-[#78350F] rounded-xl px-4 py-3 text-xs sm:text-sm">
            শুধুমাত্র অনুমোদিত <strong>অ্যাডমিন</strong> এবং <strong>ক্যাশিয়ার</strong> এই প্যানেল থেকে মাসিক চাঁদা আদায়, বকেয়া হিসাব, এককালীন দান, স্বেচ্ছাসেবক এবং প্রজেক্ট এডিট করতে পারবেন।
          </div>

          {panelFeedback && (
            <div
              className={`px-4 py-3 rounded-xl border text-xs font-medium ${
                panelFeedback.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-[#157347]'
                  : 'bg-red-50 border-red-200 text-[#DC2626]'
              }`}
            >
              {panelFeedback.text}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 1. মাসিক চাঁদা আদায় ও হিসাব এডিট করুন */}
            <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
              <h3 className="text-base font-bold text-[#18221D] mb-4">
                মাসিক চাঁদা আদায় ও হিসাব এডিট করুন
              </h3>
              <form onSubmit={handleSaveMonthlyCollection} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                      স্বেচ্ছাসেবক
                    </label>
                    <select
                      required
                      value={editVolId}
                      onChange={(e) => setEditVolId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.designation})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                      মাস
                    </label>
                    <select
                      required
                      value={editMonth}
                      onChange={(e) => setEditMonth(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
                    >
                      {monthOptions.map((ym) => (
                        <option key={ym} value={ym}>
                          {formatMonthBn(ym)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                      মাসিক ধার্য চাঁদা (টাকা)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      disabled={!isAdmin}
                      value={editExpectedAmount}
                      onChange={(e) => setEditExpectedAmount(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white disabled:bg-[#F3F6F4] font-mono tabular-nums focus:outline-none focus:border-[#0F5132]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                      আদায়কৃত টাকা (টাকা)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={editPaidAmount}
                      onChange={(e) => setEditPaidAmount(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono tabular-nums focus:outline-none focus:border-[#0F5132]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingMonthly || members.length === 0}
                  className="px-4 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {savingMonthly ? 'আপডেট হচ্ছে...' : 'মাসিক হিসাব আপডেট করুন'}
                </button>
              </form>
            </section>

            {/* 2. নতুন এককালীন দান এন্ট্রি করুন */}
            <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
              <h3 className="text-base font-bold text-[#18221D] mb-4">
                নতুন এককালীন দান এন্ট্রি করুন
              </h3>
              <form onSubmit={handleAddDonation} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                      দাতার নাম
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={donDonor}
                      onChange={(e) => setDonDonor(e.target.value)}
                      placeholder="দাতার নাম বা বেনামী"
                      className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                      পরিমাণ (টাকা)
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={donAmount}
                      onChange={(e) => setDonAmount(e.target.value)}
                      placeholder="1000"
                      className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono tabular-nums focus:outline-none focus:border-[#0F5132]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                      খাত / প্রজেক্ট
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={300}
                      value={donPurpose}
                      onChange={(e) => setDonPurpose(e.target.value)}
                      placeholder="যেমন: শীতবস্ত্র / সাধারণ তহবিল"
                      className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                      তারিখ
                    </label>
                    <input
                      type="date"
                      required
                      value={donDate}
                      onChange={(e) => setDonDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono focus:outline-none focus:border-[#0F5132]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={addingDon}
                  className="px-4 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {addingDon ? 'সংরক্ষণ হচ্ছে...' : 'দান সংরক্ষণ করুন'}
                </button>
              </form>
            </section>

            {/* 3. নতুন স্বেচ্ছাসেবক যুক্ত করুন (Admin only) */}
            <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
              <h3 className="text-base font-bold text-[#18221D] mb-4">
                নতুন স্বেচ্ছাসেবক যুক্ত করুন
              </h3>
              {isAdmin ? (
                <form onSubmit={handleAddVolunteer} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                        স্বেচ্ছাসেবকের নাম
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={newVolName}
                        onChange={(e) => setNewVolName(e.target.value)}
                        placeholder="যেমন: মো. তারেক রহমান"
                        className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                        মোবাইল নম্বর
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={30}
                        value={newVolPhone}
                        onChange={(e) => setNewVolPhone(e.target.value)}
                        placeholder="017xxxxxxxx"
                        className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono focus:outline-none focus:border-[#0F5132]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                        মাসিক চাঁদা (৳)
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={newVolFee}
                        onChange={(e) => setNewVolFee(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono tabular-nums focus:outline-none focus:border-[#0F5132]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={addingVol}
                    className="px-4 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {addingVol ? 'যুক্ত হচ্ছে...' : 'স্বেচ্ছাসেবক যুক্ত করুন'}
                  </button>
                </form>
              ) : (
                <p className="text-xs text-[#4F5E56]">
                  নতুন স্বেচ্ছাসেবক নিবন্ধনের অনুমতি শুধুমাত্র অ্যাডমিনের জন্য সংরক্ষিত।
                </p>
              )}
            </section>

            {/* 4. চলমান বা সামনের প্রজেক্ট যুক্ত করুন (Admin only) */}
            <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
              <h3 className="text-base font-bold text-[#18221D] mb-4">
                চলমান বা সামনের প্রজেক্ট যুক্ত করুন
              </h3>
              {isAdmin ? (
                <form onSubmit={handleAddProject} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                        প্রজেক্টের ধরন
                      </label>
                      <select
                        value={projType}
                        onChange={(e) => setProjType(e.target.value as ProjectStatus)}
                        className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
                      >
                        <option value="ongoing">চলমান প্রজেক্ট</option>
                        <option value="upcoming">সামনের প্রজেক্ট</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                        প্রজেক্টের নাম
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={160}
                        value={projTitle}
                        onChange={(e) => setProjTitle(e.target.value)}
                        placeholder="প্রজেক্টের শিরোনাম"
                        className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                      বিস্তারিত বিবরণ
                    </label>
                    <textarea
                      rows={2}
                      required
                      maxLength={800}
                      value={projDesc}
                      onChange={(e) => setProjDesc(e.target.value)}
                      placeholder="প্রজেক্টের লক্ষ্য ও কার্যক্রম..."
                      className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={addingProj}
                    className="px-4 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {addingProj ? 'যুক্ত হচ্ছে...' : 'প্রজেক্ট যুক্ত করুন'}
                  </button>
                </form>
              ) : (
                <p className="text-xs text-[#4F5E56]">
                  নতুন প্রজেক্ট প্রকাশের অনুমতি শুধুমাত্র অ্যাডমিনের জন্য সংরক্ষিত।
                </p>
              )}
            </section>
          </div>
        </div>
      )}

      {subTab === 'collections' && (
        <ContributionsSection
          effectiveRole={effectiveRole}
          userUid={userUid}
          members={members}
          contributions={contributions}
          loading={loading}
        />
      )}

      {subTab === 'expenses' && (
        <ExpensesSection
          effectiveRole={effectiveRole}
          userUid={userUid}
          expenses={expenses}
          projects={projects}
          loading={loading}
        />
      )}

      {subTab === 'members' && (
        <MembersSection
          effectiveRole={effectiveRole}
          userUid={userUid}
          members={members}
          staffRoles={staffRoles}
          loading={loading}
        />
      )}
    </div>
  );
}
