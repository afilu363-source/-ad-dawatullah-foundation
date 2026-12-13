import type {
  ContributionStatus,
  ContributionType,
  EffectiveRole,
  ExpenseCategory,
  MemberRoleType,
  PaymentMethod,
  ProjectImageKey,
  ProjectStatus,
} from '../types/foundation';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBengaliDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => BN_DIGITS[Number(digit)] ?? digit);
}

export function formatTaka(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const formatted = safe.toLocaleString('en-IN');
  return `৳ ${toBengaliDigits(formatted)}`;
}

export function formatCount(count: number): string {
  const safe = Number.isFinite(count) ? Math.round(count) : 0;
  return toBengaliDigits(safe.toLocaleString('en-IN'));
}

const BN_MONTHS: Record<string, string> = {
  '01': 'জানুয়ারি',
  '02': 'ফেব্রুয়ারি',
  '03': 'মার্চ',
  '04': 'এপ্রিল',
  '05': 'মে',
  '06': 'জুন',
  '07': 'জুলাই',
  '08': 'আগস্ট',
  '09': 'সেপ্টেম্বর',
  '10': 'অক্টোবর',
  '11': 'নভেম্বর',
  '12': 'ডিসেম্বর',
};

export function formatMonthBn(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [year, month] = ym.split('-');
  return `${BN_MONTHS[month] ?? month} ${toBengaliDigits(year)}`;
}

export function formatDateBn(ymd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
  const [year, month, day] = ymd.split('-');
  return `${toBengaliDigits(Number(day))} ${BN_MONTHS[month] ?? month}, ${toBengaliDigits(year)}`;
}

export function getCurrentMonthYM(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function sanitizeText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export const MEMBER_ROLE_LABELS: Record<MemberRoleType, string> = {
  admin: 'অ্যাডমিন / পরিচালক',
  cashier: 'ক্যাশিয়ার / কোষাধ্যক্ষ',
  volunteer: 'স্বেচ্ছাসেবক',
  member: 'সাধারণ সদস্য',
};

export const EFFECTIVE_ROLE_LABELS: Record<EffectiveRole, string> = {
  admin: 'অ্যাডমিন প্যানেল (পূর্ণ নিয়ন্ত্রণ)',
  cashier: 'ক্যাশিয়ার প্যানেল (আদায় ও ব্যয় এন্ট্রি)',
  viewer: 'স্বেচ্ছাসেবক / সাধারণ সদস্য (শুধু দেখা যাবে)',
};

export const CONTRIBUTION_TYPE_LABELS: Record<ContributionType, string> = {
  monthly: 'মাসিক চাঁদা',
  donation: 'বিশেষ অনুদান',
};

export const CONTRIBUTION_STATUS_LABELS: Record<ContributionStatus, string> = {
  paid: 'পরিশোধিত',
  due: 'বকেয়া',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'নগদ (হাতে)',
  bkash: 'বিকাশ',
  nagad: 'নগদ (অ্যাপ)',
  bank: 'ব্যাংক ট্রান্সফার',
  none: 'অনির্ধারিত',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  relief: 'ত্রাণ ও খাদ্য সহায়তা',
  education: 'শিক্ষা ও উপকরণ',
  medical: 'চিকিৎসা সহায়তা',
  event: 'দাওয়াহ ও সামাজিক অনুষ্ঠান',
  admin: 'দাপ্তরিক ও পরিচালনা',
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  ongoing: 'চলমান প্রকল্প',
  upcoming: 'আসন্ন প্রকল্প',
  completed: 'সম্পন্ন প্রকল্প',
};

export const PROJECT_IMAGES: Record<ProjectImageKey, string> = {
  food: '/src/assets/images/project_food_ration_aid_1797042261120.jpg',
  education: '/src/assets/images/project_education_books_kit_1797042261511.jpg',
  winter: '/src/assets/images/project_winter_blanket_relief_1797042260124.jpg',
  custom: '/src/assets/images/project_food_ration_aid_1797042261120.jpg',
};

export const FOUNDATION_LOGO_URL = '/src/assets/images/foundation_logo_emblem_1797042259064.jpg';
