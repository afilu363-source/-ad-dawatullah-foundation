import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { getCurrentMonthYM, getTodayYMD } from './formatters';

export async function seedInitialFoundationData(adminUid: string): Promise<void> {
  const batch = writeBatch(db);
  const currentMonth = getCurrentMonthYM();
  const today = getTodayYMD();

  // 3 Admins + 1 Cashier + 2 Volunteers = 6 founding records
  const members = [
    {
      id: 'mem_seed_admin_1',
      name: 'মাওলানা আব্দুল্লাহ আল মামুন',
      designation: 'সভাপতি ও প্রধান অ্যাডমিন',
      roleType: 'admin' as const,
      monthlyFee: 1000,
    },
    {
      id: 'mem_seed_admin_2',
      name: 'হাফেজ সাইফুল ইসলাম',
      designation: 'সহ-সভাপতি ও অ্যাডমিন',
      roleType: 'admin' as const,
      monthlyFee: 1000,
    },
    {
      id: 'mem_seed_admin_3',
      name: 'মুফতি মাহমুদুল হাসান',
      designation: 'সাধারণ সম্পাদক ও অ্যাডমিন',
      roleType: 'admin' as const,
      monthlyFee: 1000,
    },
    {
      id: 'mem_seed_cashier_1',
      name: 'মোঃ রাশেদুল ইসলাম',
      designation: 'কোষাধ্যক্ষ (ক্যাশিয়ার)',
      roleType: 'cashier' as const,
      monthlyFee: 500,
    },
    {
      id: 'mem_seed_vol_1',
      name: 'তানভীর আহমেদ',
      designation: 'সক্রিয় স্বেচ্ছাসেবক',
      roleType: 'volunteer' as const,
      monthlyFee: 300,
    },
    {
      id: 'mem_seed_vol_2',
      name: 'আরিফুল ইসলাম',
      designation: 'মাঠ পর্যায়ের স্বেচ্ছাসেবক',
      roleType: 'volunteer' as const,
      monthlyFee: 300,
    },
  ];

  for (const m of members) {
    batch.set(doc(db, 'members', m.id), {
      name: m.name,
      designation: m.designation,
      roleType: m.roleType,
      monthlyFee: m.monthlyFee,
      joinedMonth: currentMonth,
      isActive: true,
      isPublicRoster: true,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 2 Initial Projects
  batch.set(doc(db, 'projects', 'proj_seed_food'), {
    title: 'অসহায় পরিবারের মাঝে মাসিক খাদ্য সহায়তা',
    description:
      'দুস্থ ও স্বল্প আয়ের পরিবারের জন্য চাল, ডাল, তেল ও নিত্যপ্রয়োজনীয় খাদ্যসামগ্রী বিতরণ কার্যক্রম।',
    status: 'ongoing',
    targetBudget: 50000,
    spentAmount: 18500,
    beneficiariesCount: 45,
    location: 'মিরপুর ও মোহাম্মদপুর অঞ্চল',
    startDate: today,
    imageKey: 'food',
    isPublic: true,
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'projects', 'proj_seed_winter'), {
    title: 'শীতবস্ত্র ও কম্বল বিতরণ কর্মসূচি',
    description:
      'আসন্ন শীত মৌসুমে ছিন্নমূল ও দরিদ্র মানুষের মাঝে মানসম্মত কম্বল ও শীতবস্ত্র পৌঁছে দেওয়ার উদ্যোগ।',
    status: 'upcoming',
    targetBudget: 40000,
    spentAmount: 0,
    beneficiariesCount: 120,
    location: 'উত্তরাঞ্চল ও শহরের আশ্রয়কেন্দ্র',
    startDate: today,
    imageKey: 'winter',
    isPublic: true,
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 2 Initial Contributions (1 monthly paid + 1 one-time donation)
  batch.set(doc(db, 'contributions', 'contrib_seed_01'), {
    memberId: 'mem_seed_admin_1',
    memberName: 'মাওলানা আব্দুল্লাহ আল মামুন',
    month: currentMonth,
    type: 'monthly',
    amount: 1000,
    status: 'paid',
    paymentMethod: 'cash',
    receiptNo: 'ADU-1001',
    note: 'চলতি মাসের চাঁদা আদায়',
    isPublicTransparency: true,
    recordedBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'contributions', 'contrib_seed_02'), {
    memberId: 'external',
    memberName: 'আলহাজ্ব আব্দুর রহমান (শুভাকাঙ্ক্ষী)',
    month: currentMonth,
    type: 'donation',
    amount: 5000,
    status: 'paid',
    paymentMethod: 'bkash',
    receiptNo: 'DON-201',
    note: 'এককালীন মানবিক সহায়তা দান',
    isPublicTransparency: true,
    recordedBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_seed_foundation');
  }
}
