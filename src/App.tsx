import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { LogIn, LogOut } from 'lucide-react';
import { AdminCashierPanel } from './components/AdminCashierPanel';
import { AuthModal } from './components/AuthModal';
import { DonationsSection } from './components/DonationsSection';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewSection } from './components/OverviewSection';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ProjectsSection } from './components/ProjectsSection';
import { SplashOverlay } from './components/SplashOverlay';
import { VolunteersDueSection } from './components/VolunteersDueSection';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  handleFirestoreError,
  testConnection,
} from './lib/firebase';
import { sanitizeText } from './lib/formatters';
import { seedInitialFoundationData } from './lib/seedData';
import type {
  ActiveTab,
  Contribution,
  EffectiveRole,
  Expense,
  Member,
  Project,
  StaffRole,
} from './types/foundation';

const PUBLIC_NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'overview', label: 'হোম ও দায়িত্বশীল' },
  { id: 'volunteers', label: 'স্বেচ্ছাসেবক ও বকেয়া' },
  { id: 'donations', label: 'এককালীন দান গ্রহণ' },
  { id: 'projects', label: 'প্রজেক্টসমূহ' },
];

function FoundationApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [effectiveRole, setEffectiveRole] = useState<EffectiveRole>('viewer');

  const [members, setMembers] = useState<Member[]>([]);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [staffRoles, setStaffRoles] = useState<StaffRole[]>([]);

  const [loadingData, setLoadingData] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    void testConnection();
  }, []);

  // Auth & Role Resolution Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (!user || !user.emailVerified || !user.email) {
        setEffectiveRole('viewer');
        setActiveTab((prev) => (prev === 'adminPanel' ? 'overview' : prev));
        setAuthReady(true);
        return;
      }

      const emailLower = user.email.toLowerCase();

      // Ensure user profile doc exists without self-assigned roles
      try {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          await setDoc(userRef, {
            uid: user.uid,
            displayName: sanitizeText(user.displayName || user.email.split('@')[0], 120),
            photoUrl: sanitizeText(user.photoURL || '', 500),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.warn('User profile sync skipped:', err);
      }

      // Resolve server-verified role
      if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL) {
        setEffectiveRole('admin');
        setAuthReady(true);
        return;
      }

      try {
        const roleSnap = await getDoc(doc(db, 'staff_roles', emailLower));
        if (roleSnap.exists()) {
          const data = roleSnap.data() as Omit<StaffRole, 'id'>;
          if (data.active && (data.role === 'admin' || data.role === 'cashier')) {
            setEffectiveRole(data.role);
          } else {
            setEffectiveRole('viewer');
            setActiveTab((prev) => (prev === 'adminPanel' ? 'overview' : prev));
          }
        } else {
          setEffectiveRole('viewer');
          setActiveTab((prev) => (prev === 'adminPanel' ? 'overview' : prev));
        }
      } catch {
        setEffectiveRole('viewer');
        setActiveTab((prev) => (prev === 'adminPanel' ? 'overview' : prev));
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  // Public transparency live listeners (bounded & strictly matching security rules)
  useEffect(() => {
    if (!authReady) return;

    setLoadingData(true);
    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 4) {
        setLoadingData(false);
      }
    };

    const unsubMembers = onSnapshot(
      query(collection(db, 'members'), where('isPublicRoster', '==', true), limit(150)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Member, 'id'>),
        }));
        list.sort((a, b) => a.name.localeCompare(b.name, 'bn'));
        setMembers(list);
        markLoaded();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'members');
        } catch (e) {
          setFatalError(e as Error);
        }
      }
    );

    const unsubContributions = onSnapshot(
      query(collection(db, 'contributions'), where('isPublicTransparency', '==', true), limit(250)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Contribution, 'id'>),
        }));
        list.sort((a, b) => {
          const monthCmp = b.month.localeCompare(a.month);
          if (monthCmp !== 0) return monthCmp;
          return (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0);
        });
        setContributions(list);
        markLoaded();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'contributions');
        } catch (e) {
          setFatalError(e as Error);
        }
      }
    );

    const unsubExpenses = onSnapshot(
      query(collection(db, 'expenses'), where('isPublicTransparency', '==', true), limit(250)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Expense, 'id'>),
        }));
        list.sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
        setExpenses(list);
        markLoaded();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'expenses');
        } catch (e) {
          setFatalError(e as Error);
        }
      }
    );

    const unsubProjects = onSnapshot(
      query(collection(db, 'projects'), where('isPublic', '==', true), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Project, 'id'>),
        }));
        list.sort((a, b) => b.startDate.localeCompare(a.startDate));
        setProjects(list);
        markLoaded();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'projects');
        } catch (e) {
          setFatalError(e as Error);
        }
      }
    );

    return () => {
      unsubMembers();
      unsubContributions();
      unsubExpenses();
      unsubProjects();
    };
  }, [authReady]);

  // Admin-only staff_roles listener
  useEffect(() => {
    if (!authReady || effectiveRole !== 'admin') {
      setStaffRoles([]);
      return;
    }

    const unsubRoles = onSnapshot(
      query(collection(db, 'staff_roles'), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StaffRole, 'id'>),
        }));
        setStaffRoles(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'staff_roles');
        } catch (e) {
          setFatalError(e as Error);
        }
      }
    );

    return unsubRoles;
  }, [authReady, effectiveRole]);

  async function handleLogout() {
    await signOut(auth);
  }

  async function handleSeedSampleData() {
    if (effectiveRole !== 'admin' || !currentUser?.uid) return;
    setSeeding(true);
    try {
      await seedInitialFoundationData(currentUser.uid);
    } finally {
      setSeeding(false);
    }
  }

  const canAccessPanel = effectiveRole === 'admin' || effectiveRole === 'cashier';
  const navItems: { id: ActiveTab; label: string }[] = canAccessPanel
    ? [...PUBLIC_NAV_ITEMS, { id: 'adminPanel', label: 'অ্যাডমিন / ক্যাশিয়ার প্যানেল' }]
    : PUBLIC_NAV_ITEMS;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#18221D]">
      <SplashOverlay />

      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#DCE4DF]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="text-base sm:text-lg font-bold tracking-tight text-[#0F5132] whitespace-nowrap shrink-0 cursor-pointer"
          >
            আদ দাওয়াত উল্লাহ ফাউন্ডেশন
          </button>

          {/* Zone 2: Single-Line Nav Links */}
          <nav
            aria-label="প্রধান নেভিগেশন"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#0F5132] text-[#0F5132] font-semibold'
                      : 'border-transparent text-[#4F5E56] hover:text-[#18221D]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#DCE4DF] text-xs font-semibold text-[#18221D] hover:bg-[#F1F5F3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                লগআউট
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0A3622] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                অ্যাডমিন / ক্যাশিয়ার লগইন
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Non-Sticky Tab Navigation */}
      <nav
        aria-label="মোবাইল নেভিগেশন"
        className="md:hidden bg-white border-b border-[#DCE4DF] px-4 py-2.5 flex items-center gap-2 overflow-x-auto"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F5132] text-white'
                  : 'bg-[#F1F5F3] text-[#35443D] hover:bg-[#E4ECE7]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === 'overview' && (
          <OverviewSection
            effectiveRole={effectiveRole}
            userEmail={currentUser?.email ?? null}
            members={members}
            contributions={contributions}
            projects={projects}
            loading={loadingData}
            seeding={seeding}
            onSeedSampleData={handleSeedSampleData}
            onOpenLogin={() => setAuthModalOpen(true)}
          />
        )}

        {activeTab === 'volunteers' && (
          <VolunteersDueSection
            effectiveRole={effectiveRole}
            userUid={currentUser?.uid ?? null}
            members={members}
            contributions={contributions}
            loading={loadingData}
          />
        )}

        {activeTab === 'donations' && (
          <DonationsSection
            effectiveRole={effectiveRole}
            userUid={currentUser?.uid ?? null}
            contributions={contributions}
            loading={loadingData}
          />
        )}

        {activeTab === 'projects' && (
          <ProjectsSection
            effectiveRole={effectiveRole}
            userUid={currentUser?.uid ?? null}
            projects={projects}
            loading={loadingData}
          />
        )}

        {activeTab === 'adminPanel' && canAccessPanel && (
          <AdminCashierPanel
            effectiveRole={effectiveRole}
            userUid={currentUser?.uid ?? null}
            userEmail={currentUser?.email ?? null}
            members={members}
            contributions={contributions}
            expenses={expenses}
            projects={projects}
            staffRoles={staffRoles}
            loading={loadingData}
          />
        )}
      </main>

      <footer className="border-t border-[#DCE4DF] bg-white py-5 px-4 sm:px-6 mt-auto">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#4F5E56]">
          <p>আদ দাওয়াত উল্লাহ ফাউন্ডেশন · মানবতার সেবায় আল্লাহর সন্তুষ্টির আশায়</p>
          <p>সদস্য, চাঁদা ও মানবিক প্রকল্পের স্বচ্ছ হিসাব ব্যবস্থাপনা</p>
        </div>
      </footer>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={currentUser}
        effectiveRole={effectiveRole}
      />
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FoundationApp />
    </ErrorBoundary>
  );
}
