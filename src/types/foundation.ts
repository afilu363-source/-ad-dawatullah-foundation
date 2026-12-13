import type { Timestamp } from 'firebase/firestore';

export type MemberRoleType = 'admin' | 'cashier' | 'volunteer' | 'member';
export type StaffRoleType = 'admin' | 'cashier';
export type EffectiveRole = 'admin' | 'cashier' | 'viewer';

export type ContributionType = 'monthly' | 'donation';
export type ContributionStatus = 'paid' | 'due';
export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'bank' | 'none';

export type ExpenseCategory = 'relief' | 'education' | 'medical' | 'event' | 'admin';
export type ProjectStatus = 'ongoing' | 'upcoming' | 'completed';
export type ProjectImageKey = 'food' | 'education' | 'winter' | 'custom';

export interface Member {
  id: string;
  name: string;
  designation: string;
  roleType: MemberRoleType;
  monthlyFee: number;
  joinedMonth: string; // YYYY-MM
  isActive: boolean;
  isPublicRoster: true;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemberPrivateContact {
  phone: string;
  email: string;
  address: string;
  notes: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface Contribution {
  id: string;
  memberId: string;
  memberName: string;
  month: string; // YYYY-MM
  type: ContributionType;
  amount: number;
  status: ContributionStatus;
  paymentMethod: PaymentMethod;
  receiptNo: string;
  note: string;
  isPublicTransparency: true;
  recordedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  projectId: string;
  amount: number;
  expenseDate: string; // YYYY-MM-DD
  voucherNo: string;
  note: string;
  isPublicTransparency: true;
  recordedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  status: ProjectStatus;
  targetBudget: number;
  spentAmount: number;
  beneficiariesCount: number;
  location: string;
  startDate: string; // YYYY-MM-DD
  imageKey: ProjectImageKey;
  isPublic: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StaffRole {
  id: string; // lowercase email
  email: string;
  name: string;
  role: StaffRoleType;
  active: boolean;
  assignedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ActiveTab = 'overview' | 'volunteers' | 'donations' | 'projects' | 'adminPanel';
