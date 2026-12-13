import { useState } from 'react';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Eye, EyeOff, Lock, Plus, Shield, Trash2, UserPlus } from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  MEMBER_ROLE_LABELS,
  formatCount,
  formatMonthBn,
  formatTaka,
  generateDocId,
  getCurrentMonthYM,
  sanitizeText,
} from '../lib/formatters';
import type {
  EffectiveRole,
  Member,
  MemberPrivateContact,
  MemberRoleType,
  StaffRole,
  StaffRoleType,
} from '../types/foundation';

interface MembersSectionProps {
  effectiveRole: EffectiveRole;
  userUid: string | null;
  members: Member[];
  staffRoles: StaffRole[];
  loading: boolean;
}

export function MembersSection({
  effectiveRole,
  userUid,
  members,
  staffRoles,
  loading,
}: MembersSectionProps) {
  const isAdmin = effectiveRole === 'admin';
  const canViewContacts = effectiveRole === 'admin' || effectiveRole === 'cashier';

  // Add Member Form (Admin)
  const [showAddMember, setShowAddMember] = useState(false);
  const [name, setName] = useState('');
  const [designation, setDesignation] = useState('');
  const [roleType, setRoleType] = useState<MemberRoleType>('member');
  const [monthlyFee, setMonthlyFee] = useState('500');
  const [joinedMonth, setJoinedMonth] = useState(getCurrentMonthYM());
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submittingMember, setSubmittingMember] = useState(false);
  const [memberFeedback, setMemberFeedback] = useState<string | null>(null);

  // Isolated PII Contact Cache (Admin / Cashier on-demand)
  const [openContacts, setOpenContacts] = useState<Record<string, MemberPrivateContact | null>>({});
  const [loadingContactId, setLoadingContactId] = useState<string | null>(null);

  // Staff Role Assignment (Admin)
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<StaffRoleType>('cashier');
  const [submittingStaff, setSubmittingStaff] = useState(false);
  const [staffFeedback, setStaffFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || !userUid) return;

    const cleanName = sanitizeText(name, 120);
    const cleanDesignation = sanitizeText(designation, 120);
    if (!cleanName || !cleanDesignation) return;

    setSubmittingMember(true);
    setMemberFeedback(null);
    const memberId = generateDocId('mem');
    const batch = writeBatch(db);

    batch.set(doc(db, 'members', memberId), {
      name: cleanName,
      designation: cleanDesignation,
      roleType,
      monthlyFee: Math.max(0, Number(monthlyFee) || 0),
      joinedMonth,
      isActive: true,
      isPublicRoster: true,
      createdBy: userUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'members', memberId, 'private', 'contact'), {
      phone: sanitizeText(phone, 30),
      email: sanitizeText(email, 128),
      address: sanitizeText(address, 240),
      notes: sanitizeText(notes, 400),
      updatedBy: userUid,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setName('');
      setDesignation('');
      setPhone('');
      setEmail('');
      setAddress('');
      setNotes('');
      setShowAddMember(false);
      setMemberFeedback('নতুন সদস্য সফলভাবে নিবন্ধিত হয়েছে।');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `members/${memberId}`);
    } finally {
      setSubmittingMember(false);
    }
  }

  async function handleToggleActive(member: Member) {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'members', member.id), {
        isActive: !member.isActive,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `members/${member.id}`);
    }
  }

  async function handleDeleteMember(member: Member) {
    if (!isAdmin) return;
    try {
      // Delete private contact doc if present, then parent member doc
      await deleteDoc(doc(db, 'members', member.id, 'private', 'contact')).catch(() => undefined);
      await deleteDoc(doc(db, 'members', member.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `members/${member.id}`);
    }
  }

  async function handleToggleContact(memberId: string) {
    if (!canViewContacts) return;
    if (memberId in openContacts) {
      setOpenContacts((prev) => {
        const next = { ...prev };
        delete next[memberId];
        return next;
      });
      return;
    }

    setLoadingContactId(memberId);
    const path = `members/${memberId}/private/contact`;
    try {
      const snap = await getDoc(doc(db, 'members', memberId, 'private', 'contact'));
      setOpenContacts((prev) => ({
        ...prev,
        [memberId]: snap.exists() ? (snap.data() as MemberPrivateContact) : null,
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    } finally {
      setLoadingContactId(null);
    }
  }

  async function handleAssignStaffRole(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || !userUid) return;

    const normalizedEmail = staffEmail.trim().toLowerCase();
    const cleanName = sanitizeText(staffName, 120);
    if (!/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(normalizedEmail)) {
      setStaffFeedback({ kind: 'err', text: 'সঠিক ইমেইল ঠিকানা লিখুন।' });
      return;
    }
    if (!cleanName) {
      setStaffFeedback({ kind: 'err', text: 'দায়িত্বপ্রাপ্ত ব্যক্তির নাম লিখুন।' });
      return;
    }

    setSubmittingStaff(true);
    setStaffFeedback(null);
    try {
      await setDoc(doc(db, 'staff_roles', normalizedEmail), {
        email: normalizedEmail,
        name: cleanName,
        role: staffRole,
        active: true,
        assignedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStaffEmail('');
      setStaffName('');
      setStaffFeedback({
        kind: 'ok',
        text: `${normalizedEmail}-কে ${staffRole === 'admin' ? 'অ্যাডমিন' : 'ক্যাশিয়ার'} অনুমোদন দেওয়া হয়েছে।`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `staff_roles/${normalizedEmail}`);
    } finally {
      setSubmittingStaff(false);
    }
  }

  async function handleRemoveStaffRole(roleDoc: StaffRole) {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'staff_roles', roleDoc.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `staff_roles/${roleDoc.id}`);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Add Button */}
      <div className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#18221D]">ফাউন্ডেশনের দায়িত্বশীল ও সদস্যবৃন্দ</h2>
          <p className="text-xs text-[#4F5E56] mt-0.5 tabular-nums">
            মোট তালিকাভুক্ত সদস্য: {formatCount(members.length)} জন
            <span aria-hidden="true"> · </span>
            সক্রিয়: {formatCount(members.filter((m) => m.isActive).length)} জন
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowAddMember((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0A3622] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            {showAddMember ? 'ফর্ম বন্ধ করুন' : 'নতুন সদস্য যুক্ত করুন'}
          </button>
        )}
      </div>

      {memberFeedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-[#157347] text-xs font-medium px-4 py-3 rounded-xl">
          {memberFeedback}
        </div>
      )}

      {/* Admin Add Member Form */}
      {isAdmin && showAddMember && (
        <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
          <h3 className="text-base font-bold text-[#18221D] mb-4">নতুন সদস্য নিবন্ধন</h3>
          <form onSubmit={handleAddMember} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">পূর্ণ নাম *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: মোঃ ইব্রাহিম খলিল"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">পদবি *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="যেমন: কার্যকরী সদস্য / স্বেচ্ছাসেবক"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">ভূমিকা</label>
              <select
                value={roleType}
                onChange={(e) => setRoleType(e.target.value as MemberRoleType)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              >
                <option value="member">সাধারণ সদস্য</option>
                <option value="volunteer">স্বেচ্ছাসেবক</option>
                <option value="cashier">ক্যাশিয়ার / কোষাধ্যক্ষ</option>
                <option value="admin">অ্যাডমিন / পরিচালক</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                মাসিক নির্ধারিত চাঁদা (৳)
              </label>
              <input
                type="number"
                min={0}
                max={1000000}
                value={monthlyFee}
                onChange={(e) => setMonthlyFee(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono tabular-nums focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                যোগদানের মাস
              </label>
              <input
                type="month"
                required
                value={joinedMonth}
                onChange={(e) => setJoinedMonth(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                মোবাইল নম্বর (গোপন)
              </label>
              <input
                type="text"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                ইমেইল (গোপন)
              </label>
              <input
                type="email"
                maxLength={128}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="member@example.com"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                ঠিকানা (গোপন)
              </label>
              <input
                type="text"
                maxLength={240}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="এলাকা ও শহরের ঠিকানা"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">নোট</label>
              <input
                type="text"
                maxLength={400}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ঐচ্ছিক তথ্য"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={submittingMember}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {submittingMember ? 'সংরক্ষণ হচ্ছে...' : 'সদস্য সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Member Cards Grid */}
      {loading ? (
        <div className="bg-white border border-[#DCE4DF] rounded-xl p-10 text-center text-sm text-[#4F5E56]">
          সদস্য তালিকা লোড হচ্ছে...
        </div>
      ) : members.length === 0 ? (
        <div className="bg-white border border-[#DCE4DF] rounded-xl p-10 text-center text-sm text-[#4F5E56]">
          এখনো কোনো সদস্য নিবন্ধিত হয়নি।
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {members.map((member) => {
            const contact = openContacts[member.id];
            const isContactOpen = member.id in openContacts;
            const roleColor =
              member.roleType === 'admin'
                ? 'text-[#0F5132]'
                : member.roleType === 'cashier'
                  ? 'text-[#B45309]'
                  : 'text-[#4F5E56]';

            return (
              <article
                key={member.id}
                className="bg-white border border-[#DCE4DF] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                    <span className={`font-bold ${roleColor}`}>
                      {MEMBER_ROLE_LABELS[member.roleType]}
                    </span>
                    <span className={member.isActive ? 'text-[#157347]' : 'text-[#DC2626]'}>
                      {member.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-[#18221D]">{member.name}</h3>
                  <p className="text-xs text-[#4F5E56] mt-0.5">{member.designation}</p>

                  <div className="mt-3 pt-3 border-t border-[#EEF2EF] flex items-center justify-between text-xs text-[#4F5E56]">
                    <span>
                      মাসিক চাঁদা:{' '}
                      <strong className="font-mono tabular-nums text-[#18221D]">
                        {formatTaka(member.monthlyFee)}
                      </strong>
                    </span>
                    <span className="tabular-nums">{formatMonthBn(member.joinedMonth)}</span>
                  </div>

                  {canViewContacts && isContactOpen && (
                    <div className="mt-3 pt-3 border-t border-[#EEF2EF] text-xs space-y-1 text-[#35443D]">
                      {contact ? (
                        <>
                          <p>
                            ফোন: <span className="font-mono">{contact.phone || '—'}</span>
                          </p>
                          <p>ইমেইল: {contact.email || '—'}</p>
                          <p>ঠিকানা: {contact.address || '—'}</p>
                        </>
                      ) : (
                        <p className="text-[#4F5E56]">ব্যক্তিগত যোগাযোগ তথ্য সংরক্ষিত নেই।</p>
                      )}
                    </div>
                  )}
                </div>

                {canViewContacts && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EEF2EF]">
                    <button
                      type="button"
                      disabled={loadingContactId === member.id}
                      onClick={() => handleToggleContact(member.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F5132] hover:underline cursor-pointer"
                    >
                      {isContactOpen ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> যোগাযোগ লুকান
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />{' '}
                          {loadingContactId === member.id ? 'লোড হচ্ছে...' : 'গোপন যোগাযোগ'}
                        </>
                      )}
                    </button>

                    {isAdmin && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(member)}
                          className="text-xs font-medium text-[#35443D] hover:text-[#0F5132] cursor-pointer"
                        >
                          {member.isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMember(member)}
                          aria-label="সদস্য মুছুন"
                          className="p-1 text-[#DC2626] hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Admin Staff Role Management (Cashier / Admin Google Accounts) */}
      {isAdmin && (
        <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
          <div className="flex items-start gap-3 mb-4">
            <div className="p-2 rounded-lg bg-[#0F5132]/10 text-[#0F5132] shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#18221D]">
                অ্যাডমিন ও ক্যাশিয়ার অনুমোদন তালিকা
              </h3>
              <p className="text-xs text-[#4F5E56] mt-0.5">
                এখানে যুক্ত Google ইমেইলগুলো লগইন করলে স্বয়ংক্রিয়ভাবে ক্যাশিয়ার বা অ্যাডমিন প্যানেলের সুবিধা পাবে। প্রধান অ্যাডমিন (<span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span>) সর্বদা সক্রিয়।
              </p>
            </div>
          </div>

          <form onSubmit={handleAssignStaffRole} className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-5">
            <input
              type="text"
              required
              maxLength={120}
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="দায়িত্বপ্রাপ্তের নাম"
              className="px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
            />
            <input
              type="email"
              required
              maxLength={128}
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="Google ইমেইল ঠিকানা"
              className="px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
            />
            <select
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value as StaffRoleType)}
              className="px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
            >
              <option value="cashier">ক্যাশিয়ার (আদায় ও ব্যয়)</option>
              <option value="admin">সহ-অ্যাডমিন (পূর্ণ নিয়ন্ত্রণ)</option>
            </select>
            <button
              type="submit"
              disabled={submittingStaff}
              className="px-4 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submittingStaff ? 'যুক্ত হচ্ছে...' : 'অনুমোদন দিন'}
            </button>
          </form>

          {staffFeedback && (
            <p
              className={`text-xs font-medium mb-4 ${
                staffFeedback.kind === 'ok' ? 'text-[#157347]' : 'text-[#DC2626]'
              }`}
            >
              {staffFeedback.text}
            </p>
          )}

          <div className="divide-y divide-[#EEF2EF] border-t border-[#E2E8E4]">
            <div className="py-3 flex items-center justify-between gap-4 text-sm">
              <div>
                <p className="font-semibold text-[#18221D]">মূল অ্যাডমিন অ্যাকাউন্ট</p>
                <p className="text-xs text-[#4F5E56] font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5132]">
                <Lock className="w-3.5 h-3.5" /> প্রধান অ্যাডমিন
              </span>
            </div>

            {staffRoles.map((sr) => (
              <div key={sr.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div>
                  <p className="font-semibold text-[#18221D]">{sr.name}</p>
                  <p className="text-xs text-[#4F5E56]">
                    <span className="font-mono">{sr.email}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-semibold text-[#0F5132]">
                      {sr.role === 'admin' ? 'অ্যাডমিন' : 'ক্যাশিয়ার'}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveStaffRole(sr)}
                  className="text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
                >
                  অনুমোদন বাতিল
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
