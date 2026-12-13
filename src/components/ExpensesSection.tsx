import { useMemo, useState } from 'react';
import { collection, deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Plus, Search, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  EXPENSE_CATEGORY_LABELS,
  formatCount,
  formatDateBn,
  formatTaka,
  generateDocId,
  getTodayYMD,
  sanitizeText,
} from '../lib/formatters';
import type { EffectiveRole, Expense, ExpenseCategory, Project } from '../types/foundation';

interface ExpensesSectionProps {
  effectiveRole: EffectiveRole;
  userUid: string | null;
  expenses: Expense[];
  projects: Project[];
  loading: boolean;
}

export function ExpensesSection({
  effectiveRole,
  userUid,
  expenses,
  projects,
  loading,
}: ExpensesSectionProps) {
  const canRecord = effectiveRole === 'admin' || effectiveRole === 'cashier';
  const isAdmin = effectiveRole === 'admin';

  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('relief');
  const [projectId, setProjectId] = useState('general');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(getTodayYMD());
  const [voucherNo, setVoucherNo] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const projectMap = useMemo(() => {
    const map: Record<string, string> = { general: 'সাধারণ তহবিল' };
    projects.forEach((p) => {
      map[p.id] = p.title;
    });
    return map;
  }, [projects]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (categoryFilter !== 'all' && exp.category !== categoryFilter) return false;
      if (
        q &&
        !exp.title.toLowerCase().includes(q) &&
        !exp.voucherNo.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [expenses, categoryFilter, searchTerm]);

  const totalFiltered = filtered.reduce((sum, e) => sum + e.amount, 0);

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!canRecord || !userUid) return;

    const cleanTitle = sanitizeText(title, 160);
    const numericAmount = Number(amount);
    if (!cleanTitle) {
      setFeedback({ kind: 'err', text: 'ব্যয়ের বিবরণ লিখুন।' });
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10000000) {
      setFeedback({ kind: 'err', text: 'সঠিক টাকার পরিমাণ লিখুন।' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    const docId = generateDocId('exp');

    try {
      await setDoc(doc(collection(db, 'expenses'), docId), {
        title: cleanTitle,
        category,
        projectId,
        amount: numericAmount,
        expenseDate,
        voucherNo: sanitizeText(voucherNo, 40),
        note: sanitizeText(note, 300),
        isPublicTransparency: true,
        recordedBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setAmount('');
      setVoucherNo('');
      setNote('');
      setFeedback({ kind: 'ok', text: 'খরচের হিসাব সফলভাবে যুক্ত হয়েছে।' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `expenses/${docId}`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteExpense(exp: Expense) {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'expenses', exp.id));
      setFeedback({ kind: 'ok', text: 'ব্যয়ের এন্ট্রি মুছে ফেলা হয়েছে।' });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `expenses/${exp.id}`);
    }
  }

  return (
    <div className="space-y-6">
      {canRecord && (
        <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
          <h2 className="text-lg font-bold text-[#18221D] mb-1">নতুন খরচ / ভাউচার এন্ট্রি</h2>
          <p className="text-xs text-[#4F5E56] mb-4">
            প্রকল্পভিত্তিক বা দাপ্তরিক ব্যয় স্বচ্ছভাবে নথিভুক্ত করুন।
          </p>

          <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                ব্যয়ের শিরোনাম / বিবরণ *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="যেমন: ৫০টি পরিবারের জন্য চাল ও ডাল ক্রয়"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">খাত</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              >
                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                সংশ্লিষ্ট প্রকল্প
              </label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              >
                <option value="general">সাধারণ তহবিল</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                টাকার পরিমাণ *
              </label>
              <input
                type="number"
                required
                min={1}
                max={10000000}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono tabular-nums focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">তারিখ *</label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                ভাউচার নম্বর
              </label>
              <input
                type="text"
                maxLength={40}
                value={voucherNo}
                onChange={(e) => setVoucherNo(e.target.value)}
                placeholder="যেমন: V-104"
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
                placeholder="ঐচ্ছিক বিবরণ"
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
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {submitting ? 'সংরক্ষণ হচ্ছে...' : 'খরচ যুক্ত করুন'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E2E8E4]">
          <div>
            <h2 className="text-lg font-bold text-[#18221D]">খরচের পূর্ণাঙ্গ হিসাব</h2>
            <p className="text-xs text-[#4F5E56] mt-1 tabular-nums">
              মোট এন্ট্রি: {formatCount(filtered.length)}টি
              <span aria-hidden="true"> · </span>
              সর্বমোট ব্যয়: <strong className="font-mono text-[#18221D]">{formatTaka(totalFiltered)}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#4F5E56] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ভাউচার বা বিবরণ খুঁজুন..."
                className="pl-9 pr-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white w-48 sm:w-56 focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | ExpenseCategory)}
              aria-label="খাত ফিল্টার"
              className="px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
            >
              <option value="all">সকল খাত</option>
              {Object.entries(EXPENSE_CATEGORY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-[#4F5E56]">হিসাব লোড হচ্ছে...</div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#4F5E56]">
            নির্বাচিত খাতে কোনো খরচের হিসাব নেই।
          </div>
        ) : (
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E8E4] text-xs text-[#4F5E56]">
                  <th className="py-3 pr-3 text-left font-semibold">বিবরণ ও প্রকল্প</th>
                  <th className="py-3 px-3 text-left font-semibold">খাত</th>
                  <th className="py-3 px-3 text-left font-semibold">তারিখ</th>
                  <th className="py-3 px-3 text-right font-semibold">পরিমাণ</th>
                  {isAdmin && <th className="py-3 pl-3 text-right font-semibold">কার্যক্রম</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF]">
                {filtered.map((exp) => (
                  <tr key={exp.id} className="hover:bg-[#F9FBFA]">
                    <td className="py-3.5 pr-3">
                      <p className="font-semibold text-[#18221D]">{exp.title}</p>
                      <p className="text-xs text-[#4F5E56] mt-0.5">
                        <span>{projectMap[exp.projectId] ?? 'সাধারণ তহবিল'}</span>
                        {exp.voucherNo && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono">ভাউচার #{exp.voucherNo}</span>
                          </>
                        )}
                        {exp.note && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{exp.note}</span>
                          </>
                        )}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#35443D] whitespace-nowrap">
                      {EXPENSE_CATEGORY_LABELS[exp.category]}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#4F5E56] whitespace-nowrap tabular-nums">
                      {formatDateBn(exp.expenseDate)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums font-bold text-[#18221D] whitespace-nowrap">
                      {formatTaka(exp.amount)}
                    </td>
                    {isAdmin && (
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp)}
                          aria-label="ব্যয় মুছুন"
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
