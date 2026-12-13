import { useMemo, useState } from 'react';
import { collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Calendar, MapPin, Plus, Sprout, Trash2, Users } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  PROJECT_IMAGES,
  PROJECT_STATUS_LABELS,
  formatCount,
  formatDateBn,
  formatTaka,
  generateDocId,
  getTodayYMD,
  sanitizeText,
} from '../lib/formatters';
import type {
  EffectiveRole,
  Project,
  ProjectImageKey,
  ProjectStatus,
} from '../types/foundation';

interface ProjectsSectionProps {
  effectiveRole: EffectiveRole;
  userUid: string | null;
  projects: Project[];
  loading: boolean;
}

export function ProjectsSection({
  effectiveRole,
  userUid,
  projects,
  loading,
}: ProjectsSectionProps) {
  const isAdmin = effectiveRole === 'admin';
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  // Admin creation form
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('ongoing');
  const [targetBudget, setTargetBudget] = useState('25000');
  const [spentAmount, setSpentAmount] = useState('0');
  const [beneficiariesCount, setBeneficiariesCount] = useState('50');
  const [location, setLocation] = useState('');
  const [startDate, setStartDate] = useState(getTodayYMD());
  const [imageKey, setImageKey] = useState<ProjectImageKey>('food');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const ongoingProjects = useMemo(
    () => projects.filter((p) => p.status === 'ongoing'),
    [projects]
  );
  const upcomingProjects = useMemo(
    () => projects.filter((p) => p.status === 'upcoming'),
    [projects]
  );
  const completedProjects = useMemo(
    () => projects.filter((p) => p.status === 'completed'),
    [projects]
  );

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || !userUid) return;

    const cleanTitle = sanitizeText(title, 160);
    const cleanDesc = sanitizeText(description, 800);
    const cleanLoc = sanitizeText(location, 120) || 'বাংলাদেশ';
    if (!cleanTitle || !cleanDesc) return;

    setSubmitting(true);
    setFeedback(null);
    const docId = generateDocId('proj');

    try {
      await setDoc(doc(collection(db, 'projects'), docId), {
        title: cleanTitle,
        description: cleanDesc,
        status,
        targetBudget: Math.max(0, Number(targetBudget) || 0),
        spentAmount: Math.max(0, Number(spentAmount) || 0),
        beneficiariesCount: Math.max(0, Number(beneficiariesCount) || 0),
        location: cleanLoc,
        startDate,
        imageKey,
        isPublic: true,
        createdBy: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setDescription('');
      setLocation('');
      setShowForm(false);
      setFeedback('নতুন প্রজেক্ট সফলভাবে যুক্ত হয়েছে।');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `projects/${docId}`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(project: Project, nextStatus: ProjectStatus) {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'projects', project.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `projects/${project.id}`);
    }
  }

  async function handleDeleteProject(project: Project) {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'projects', project.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `projects/${project.id}`);
    }
  }

  function renderProjectGrid(items: Project[], emptyText: string) {
    if (loading) {
      return <p className="text-sm text-[#4F5E56] py-4">প্রজেক্ট লোড হচ্ছে...</p>;
    }
    if (items.length === 0) {
      return <p className="text-sm text-[#4F5E56] py-4">{emptyText}</p>;
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pt-4">
        {items.map((project) => {
          const progress =
            project.targetBudget > 0
              ? Math.min(100, Math.round((project.spentAmount / project.targetBudget) * 100))
              : 0;
          const imgSrc = PROJECT_IMAGES[project.imageKey] ?? PROJECT_IMAGES.food;
          const hasErr = Boolean(imgErrors[project.id]);
          const statusColor =
            project.status === 'ongoing'
              ? 'text-[#0F5132]'
              : project.status === 'upcoming'
                ? 'text-[#5B21B6]'
                : 'text-[#4F5E56]';

          return (
            <article
              key={project.id}
              className="bg-[#FCFDFC] border border-[#DCE4DF] rounded-xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="aspect-[4/3] w-full bg-[#EEF2EF] overflow-hidden">
                  {!hasErr ? (
                    <img
                      src={imgSrc}
                      alt={project.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setImgErrors((prev) => ({ ...prev, [project.id]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-[#0F5132]">
                      <Sprout className="w-8 h-8 mb-2" />
                      <span className="text-xs font-medium">{project.title}</span>
                    </div>
                  )}
                </div>

                <div className="p-5">
                  <div className="flex items-center justify-between gap-2 mb-1.5 text-xs">
                    <span className={`font-bold ${statusColor}`}>
                      {PROJECT_STATUS_LABELS[project.status]}
                    </span>
                    <span className="text-[#4F5E56] tabular-nums inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatDateBn(project.startDate)}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-[#18221D] leading-snug mb-2">
                    {project.title}
                  </h3>
                  <p className="text-xs text-[#4F5E56] leading-relaxed mb-4">
                    {project.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#35443D] mb-4">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#0F5132]" />
                      {project.location}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Users className="w-3.5 h-3.5 text-[#0F5132]" />
                      উপকারভোগী: {formatCount(project.beneficiariesCount)} জন
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#4F5E56]">
                        ব্যয়:{' '}
                        <strong className="font-mono tabular-nums text-[#18221D]">
                          {formatTaka(project.spentAmount)}
                        </strong>
                      </span>
                      <span className="text-[#4F5E56]">
                        বাজেট:{' '}
                        <strong className="font-mono tabular-nums text-[#18221D]">
                          {formatTaka(project.targetBudget)}
                        </strong>
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#E6ECE8] overflow-hidden">
                      <div
                        className="h-full bg-[#0F5132] rounded-full"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {isAdmin && (
                <div className="px-5 py-3 bg-[#F9FBFA] border-t border-[#E2E8E4] flex items-center justify-between gap-2">
                  <select
                    aria-label="প্রজেক্টের ধরন পরিবর্তন"
                    value={project.status}
                    onChange={(e) =>
                      handleStatusChange(project, e.target.value as ProjectStatus)
                    }
                    className="px-2.5 py-1.5 text-xs font-medium border border-[#CBD5CF] rounded-md bg-white focus:outline-none focus:border-[#0F5132]"
                  >
                    <option value="ongoing">চলমান প্রজেক্ট</option>
                    <option value="upcoming">সামনের প্রজেক্ট</option>
                    <option value="completed">সম্পন্ন প্রজেক্ট</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleDeleteProject(project)}
                    aria-label="প্রজেক্ট মুছুন"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] hover:bg-red-50 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    মুছুন
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {isAdmin && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0A3622] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {showForm ? 'ফর্ম বন্ধ করুন' : 'নতুন প্রজেক্ট যুক্ত করুন'}
          </button>
        </div>
      )}

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-[#157347] text-xs font-medium px-4 py-3 rounded-xl">
          {feedback}
        </div>
      )}

      {isAdmin && showForm && (
        <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
          <h3 className="text-base font-bold text-[#18221D] mb-4">
            চলমান বা সামনের প্রজেক্ট যুক্ত করুন
          </h3>
          <form onSubmit={handleCreateProject} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                প্রজেক্টের ধরন
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              >
                <option value="ongoing">চলমান প্রজেক্ট</option>
                <option value="upcoming">সামনের প্রজেক্ট</option>
                <option value="completed">সম্পন্ন প্রজেক্ট</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                প্রজেক্টের নাম *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="প্রজেক্টের শিরোনাম"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">
                বিস্তারিত বিবরণ *
              </label>
              <textarea
                rows={2}
                required
                maxLength={800}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="প্রজেক্টের লক্ষ্য ও কার্যক্রম..."
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">এলাকা / স্থান</label>
              <input
                type="text"
                maxLength={120}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="যেমন: মিরপুর, ঢাকা"
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">শুরুর তারিখ</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">ছবির ধরন</label>
              <select
                value={imageKey}
                onChange={(e) => setImageKey(e.target.value as ProjectImageKey)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white focus:outline-none focus:border-[#0F5132]"
              >
                <option value="food">খাদ্য ও ত্রাণ সহায়তা</option>
                <option value="education">শিক্ষা ও বই বিতরণ</option>
                <option value="winter">শীতবস্ত্র ও কম্বল</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">লক্ষ্য বাজেট (৳)</label>
              <input
                type="number"
                min={0}
                value={targetBudget}
                onChange={(e) => setTargetBudget(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono tabular-nums focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">বর্তমান ব্যয় (৳)</label>
              <input
                type="number"
                min={0}
                value={spentAmount}
                onChange={(e) => setSpentAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono tabular-nums focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18221D] mb-1.5">উপকারভোগী সংখ্যা</label>
              <input
                type="number"
                min={0}
                value={beneficiariesCount}
                onChange={(e) => setBeneficiariesCount(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5CF] rounded-lg bg-white font-mono tabular-nums focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0A3622] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'সংরক্ষণ হচ্ছে...' : 'প্রজেক্ট যুক্ত করুন'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* চলমান প্রজেক্ট */}
      <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
        <div className="flex items-center justify-between pb-3 border-b border-[#E2E8E4]">
          <h2 className="text-lg font-bold text-[#18221D]">চলমান প্রজেক্ট</h2>
          <span className="text-xs text-[#4F5E56] tabular-nums">
            মোট {formatCount(ongoingProjects.length)}টি
          </span>
        </div>
        {renderProjectGrid(ongoingProjects, 'বর্তমানে কোনো চলমান প্রজেক্ট নেই।')}
      </section>

      {/* সামনের প্রজেক্ট */}
      <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
        <div className="flex items-center justify-between pb-3 border-b border-[#E2E8E4]">
          <h2 className="text-lg font-bold text-[#18221D]">সামনের প্রজেক্ট</h2>
          <span className="text-xs text-[#4F5E56] tabular-nums">
            মোট {formatCount(upcomingProjects.length)}টি
          </span>
        </div>
        {renderProjectGrid(upcomingProjects, 'আসন্ন কোনো প্রজেক্ট এখনো যুক্ত করা হয়নি।')}
      </section>

      {/* সম্পন্ন প্রজেক্ট (যদি থাকে) */}
      {completedProjects.length > 0 && (
        <section className="bg-white border border-[#DCE4DF] rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8E4]">
            <h2 className="text-lg font-bold text-[#18221D]">সম্পন্ন প্রজেক্ট</h2>
            <span className="text-xs text-[#4F5E56] tabular-nums">
              মোট {formatCount(completedProjects.length)}টি
            </span>
          </div>
          {renderProjectGrid(completedProjects, '')}
        </section>
      )}
    </div>
  );
}
