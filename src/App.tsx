import { useEffect, useState } from 'react';
import {
  Bell,
  BrainCircuit,
  Building2,
  ClipboardList,
  Factory,
  FileBarChart2,
  FileText,
  FlaskConical,
  Gauge,
  HelpCircle,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Shield,
  TrendingUp,
  Truck,
  Upload,
  Warehouse,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { apiFetch, setAuthToken } from './api.ts';
import { getFallbackDemoUser } from './demoFallback.ts';
import { BranchesModule } from './components/BranchesModule.tsx';
import { DashboardModule } from './components/DashboardModule.tsx';
import { DataUploadModule } from './components/DataUploadModule.tsx';
import { DecisionAssistantModule } from './components/DecisionAssistantModule.tsx';
import { DistributionModule } from './components/DistributionModule.tsx';
import { ForecastAccuracyModule } from './components/ForecastAccuracyModule.tsx';
import { ForecastingModule } from './components/ForecastingModule.tsx';
import { GuidedTour } from './components/GuidedTour.tsx';
import { HelpCenterModal } from './components/HelpCenterModal.tsx';
import { InventoryModule } from './components/InventoryModule.tsx';
import { LoginView } from './components/LoginView.tsx';
import { NotificationBell } from './components/NotificationBell.tsx';
import { NotificationsModule } from './components/NotificationsModule.tsx';
import {
  getOnboardingStatus,
  setOnboardingStatus,
  TOUR_STEPS,
} from './components/onboardingData.ts';
import { ProductionPlanModule } from './components/ProductionPlanModule.tsx';
import { ReportsModule } from './components/ReportsModule.tsx';
import { SmartReportsModule } from './components/SmartReportsModule.tsx';
import { UsersModule } from './components/UsersModule.tsx';
import { WelcomeModal } from './components/WelcomeModal.tsx';
import { WhatIfSimulatorModule } from './components/WhatIfSimulatorModule.tsx';
import type { AuthUser, MetaResponse, UserRole } from './types.ts';

interface NavItem {
  id: string;
  label: string;
  icon: typeof LayoutDashboard;
  accent: string;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, accent: 'text-[#DFECF3]', roles: ['admin', 'production_manager', 'branch_manager'] },
  { id: 'forecasting', label: 'Demand Forecasting', icon: TrendingUp, accent: 'text-[#B8CDBB]', roles: ['admin', 'production_manager', 'branch_manager'] },
  { id: 'accuracy', label: 'Accuracy Monitor', icon: Gauge, accent: 'text-[#E8F0E8]', roles: ['admin', 'production_manager', 'branch_manager'] },
  { id: 'what-if', label: 'What-if Simulator', icon: FlaskConical, accent: 'text-[#DFECF3]', roles: ['admin', 'production_manager', 'branch_manager'] },
  { id: 'assistant', label: 'AI Decision Assistant', icon: BrainCircuit, accent: 'text-[#B8CDBB]', roles: ['admin', 'production_manager', 'branch_manager'] },
  { id: 'notifications', label: 'Smart Notifications', icon: Bell, accent: 'text-[#E8F0E8]', roles: ['admin', 'production_manager', 'branch_manager'] },
  { id: 'planning', label: 'Production Planning', icon: ClipboardList, accent: 'text-[#DFECF3]', roles: ['admin', 'production_manager', 'branch_manager'] },
  { id: 'inventory', label: 'Inventory & Storage', icon: Warehouse, accent: 'text-[#B8CDBB]', roles: ['admin', 'production_manager', 'branch_manager'] },
  { id: 'branches', label: 'Branch Management', icon: Building2, accent: 'text-[#E8F0E8]', roles: ['admin', 'production_manager', 'branch_manager'] },
  { id: 'distribution', label: 'Smart Distribution', icon: Truck, accent: 'text-[#B8CDBB]', roles: ['admin', 'production_manager'] },
  { id: 'upload', label: 'Data Upload', icon: Upload, accent: 'text-[#DFECF3]', roles: ['admin', 'production_manager', 'branch_manager'] },
  { id: 'reports', label: 'Reports & Analytics', icon: FileBarChart2, accent: 'text-[#E8F0E8]', roles: ['admin', 'production_manager', 'branch_manager'] },
  { id: 'smart-reports', label: 'Smart Reports', icon: FileText, accent: 'text-[#DFECF3]', roles: ['admin', 'production_manager', 'branch_manager'] },
  { id: 'users', label: 'Access Control', icon: Shield, accent: 'text-[#B8CDBB]', roles: ['admin'] },
];

const ROLE_DISPLAY: Record<UserRole, string> = {
  admin: 'Admin',
  production_manager: 'Production Manager',
  branch_manager: 'Branch Manager',
};

export default function App() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [meta, setMeta] = useState<MetaResponse>({
    products: [],
    branches: [],
    datasetInfo: { demoRecords: 0, uploadedRecords: 0, hasDemoData: false },
  });
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStepIndex, setTourStepIndex] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const [notifRefreshSignal, setNotifRefreshSignal] = useState(0);

  async function enterDemoMode() {
    const [status, demo] = await Promise.all([
      apiFetch<{ needsSetup: boolean }>('/api/auth/status'),
      apiFetch<{ token: string; user: AuthUser }>('/api/auth/demo', { method: 'POST' }),
    ]);
    setNeedsSetup(status.needsSetup);
    setAuthToken(demo.token);
    setUser(demo.user);
    setShowLoginModal(false);
  }

  async function refreshMeta() {
    try {
      const res = await apiFetch<MetaResponse>('/api/meta');
      setMeta(res);
      setNotifRefreshSignal((n) => n + 1);
    } catch {
      // ignore if unauthenticated
    }
  }

  useEffect(() => {
    let active = true;
    setCheckingAuth(true);
    enterDemoMode()
      .catch(() => {
        if (active) {
          setAuthToken('demo-local-fallback-token');
          setUser(getFallbackDemoUser());
          setShowLoginModal(false);
        }
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user) {
      refreshMeta();
      if (getOnboardingStatus() === null) {
        setShowWelcome(true);
      }
    }
  }, [user]);

  async function handleOpenAuthScreen() {
    try {
      const status = await apiFetch<{ needsSetup: boolean }>('/api/auth/status');
      setNeedsSetup(status.needsSetup);
    } catch {
      // keep existing status
    }
    setShowLoginModal(true);
  }

  async function handleSignOutToDemo() {
    setActiveTab('dashboard');
    await enterDemoMode();
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#F7F5EF] flex items-center justify-center text-sm font-medium text-[#34483F]">
        Loading TrackFlow workspace...
      </div>
    );
  }

  if (showLoginModal || !user) {
    return (
      <LoginView
        needsSetup={needsSetup}
        onAuthenticated={(u) => {
          setUser(u);
          setShowLoginModal(false);
          setActiveTab('dashboard');
        }}
        onContinueDemo={enterDemoMode}
      />
    );
  }

  const allowedNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentNav = allowedNav.find((n) => n.id === activeTab) || allowedNav[0];
  const activeTourSteps = TOUR_STEPS.filter((step) => allowedNav.some((n) => n.id === step.tab));

  function startTour() {
    setShowWelcome(false);
    setHelpOpen(false);
    setMobileMenuOpen(false);
    if (activeTourSteps.length > 0) {
      setTourStepIndex(0);
      setActiveTab(activeTourSteps[0].tab);
      setTourOpen(true);
    }
  }

  function handleTourStepChange(nextIndex: number) {
    const clamped = Math.max(0, Math.min(activeTourSteps.length - 1, nextIndex));
    setTourStepIndex(clamped);
    setActiveTab(activeTourSteps[clamped].tab);
  }

  function handleSkipOnboarding() {
    setOnboardingStatus('skipped');
    setShowWelcome(false);
    setTourOpen(false);
  }

  function handleFinishTour() {
    setOnboardingStatus('completed');
    setTourOpen(false);
    setActiveTab('dashboard');
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen flex">
      {/* Desktop Deep Forest Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-gradient-to-b from-[#24342D] via-[#2D4037] to-[#34483F] text-[#E8F0E8] border-r border-[#202F28] shadow-xl">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
          <div className="w-9 h-9 rounded-xl bg-[#E8F0E8] text-[#34483F] flex items-center justify-center shadow-sm shrink-0">
            <Factory className="w-4 h-4" />
          </div>
          <span className="text-lg font-bold tracking-tight text-[#F7F5EF] whitespace-nowrap">TrackFlow</span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {allowedNav.map((item) => {
            const Icon = item.icon;
            const active = currentNav.id === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-all duration-150 cursor-pointer text-left ${
                  active
                    ? 'bg-[#E8F0E8] text-[#25352E] shadow-sm font-semibold'
                    : 'text-[#E8F0E8]/85 hover:bg-white/10 hover:text-white hover:translate-x-0.5'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#34483F]' : item.accent}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3 bg-black/15">
          <div className="text-xs">
            <div className="font-semibold text-[#F7F5EF] truncate">{user.name}</div>
            <div className="text-[#B8CDBB] truncate mt-0.5">
              {user.isDemo ? 'Open Demo Access · All Modules' : `${ROLE_DISPLAY[user.role]}${user.branch_name ? ` · ${user.branch_name}` : ''}`}
            </div>
          </div>
          {user.isDemo ? (
            <button
              onClick={handleOpenAuthScreen}
              className="tf-btn w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#F7F5EF] bg-white/10 hover:bg-white/18 border border-white/10 rounded-xl cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-[#DFECF3]" />
              <span>Admin Sign In</span>
            </button>
          ) : (
            <button
              onClick={handleSignOutToDemo}
              className="tf-btn w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#F7F5EF] bg-white/10 hover:bg-white/18 border border-white/10 rounded-xl cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-[#E8F0E8]" />
              <span>Return to Demo Mode</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#25352E]/60 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-gradient-to-b from-[#24342D] via-[#2D4037] to-[#34483F] text-[#E8F0E8] h-full border-r border-[#202F28] flex flex-col z-10 shadow-2xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#E8F0E8] text-[#34483F] flex items-center justify-center">
                  <Factory className="w-4 h-4" />
                </div>
                <span className="font-bold text-[#F7F5EF]">TrackFlow</span>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-[#E8F0E8] hover:text-white rounded-lg"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {allowedNav.map((item) => {
                const Icon = item.icon;
                const active = currentNav.id === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 text-sm font-medium rounded-xl cursor-pointer text-left ${
                      active
                        ? 'bg-[#E8F0E8] text-[#25352E] font-semibold'
                        : 'text-[#E8F0E8]/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#34483F]' : item.accent}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10">
              {user.isDemo ? (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleOpenAuthScreen();
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-[#F7F5EF] bg-white/10 hover:bg-white/18 rounded-xl"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#DFECF3]" />
                  <span>Admin Sign In</span>
                </button>
              ) : (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSignOutToDemo();
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-[#F7F5EF] bg-white/10 hover:bg-white/18 rounded-xl"
                >
                  <LogOut className="w-3.5 h-3.5 text-[#E8F0E8]" />
                  <span>Return to Demo Mode</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-16 bg-white/85 backdrop-blur-md border-b border-[#B8CDBB]/55 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2.5 text-[#34483F] hover:bg-[#E8F0E8] rounded-xl cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#34483F] truncate">
                TrackFlow / {currentNav.label}
              </div>
              <div className="text-xs text-[#34483F]/70 truncate">
                {meta.datasetInfo.hasDemoData ? 'Demo Data Included' : 'Custom Uploaded Dataset'} ·{' '}
                {meta.branches.length} {meta.branches.length === 1 ? 'Branch' : 'Branches'} ·{' '}
                {meta.products.length} Products
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <span className="hidden md:inline text-xs font-medium text-[#34483F]/75 whitespace-nowrap">
              {user.isDemo ? 'Demo Mode' : `${ROLE_DISPLAY[user.role]}${user.branch_name ? ` (${user.branch_name})` : ''}`}
            </span>
            <NotificationBell
              refreshSignal={notifRefreshSignal}
              onOpenCenter={() => setActiveTab('notifications')}
              onNotificationUpdated={() => setNotifRefreshSignal((n) => n + 1)}
            />
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="tf-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#34483F] bg-[#DFECF3] hover:bg-[#E8F0E8] border border-[#B8CDBB]/80 rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Help / How to Use</span>
              <span className="sm:hidden">Help</span>
            </button>
            <button
              onClick={() => setActiveTab('upload')}
              className="tf-btn px-3.5 sm:px-4 py-2 text-xs font-semibold text-[#F7F5EF] bg-[#34483F] hover:bg-[#25352E] rounded-xl shadow-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="hidden sm:inline">Upload Data</span>
              <span className="sm:hidden">Upload</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={currentNav.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {currentNav.id === 'dashboard' && (
                <DashboardModule onNavigate={setActiveTab} datasetInfo={meta.datasetInfo} isDemoSession={Boolean(user.isDemo)} />
              )}
              {currentNav.id === 'forecasting' && (
                <ForecastingModule products={meta.products} branches={meta.branches} user={user} />
              )}
              {currentNav.id === 'accuracy' && (
                <ForecastAccuracyModule products={meta.products} branches={meta.branches} user={user} />
              )}
              {currentNav.id === 'what-if' && (
                <WhatIfSimulatorModule products={meta.products} branches={meta.branches} user={user} />
              )}
              {currentNav.id === 'assistant' && (
                <DecisionAssistantModule onNavigate={setActiveTab} />
              )}
              {currentNav.id === 'notifications' && (
                <NotificationsModule
                  refreshSignal={notifRefreshSignal}
                  onNotificationUpdated={() => setNotifRefreshSignal((n) => n + 1)}
                />
              )}
              {currentNav.id === 'planning' && (
                <ProductionPlanModule branches={meta.branches} user={user} />
              )}
              {currentNav.id === 'inventory' && <InventoryModule />}
              {currentNav.id === 'branches' && (
                <BranchesModule user={user} onBranchesChanged={refreshMeta} />
              )}
              {currentNav.id === 'distribution' && <DistributionModule />}
              {currentNav.id === 'upload' && (
                <DataUploadModule
                  user={user}
                  datasetInfo={meta.datasetInfo}
                  onDataCommitted={refreshMeta}
                />
              )}
              {currentNav.id === 'reports' && <ReportsModule />}
              {currentNav.id === 'smart-reports' && <SmartReportsModule />}
              {currentNav.id === 'users' && (
                <UsersModule currentUser={user} branches={meta.branches} onSignInClick={handleOpenAuthScreen} />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <WelcomeModal
        open={showWelcome && !tourOpen && !helpOpen}
        onStartTour={startTour}
        onSkip={handleSkipOnboarding}
      />

      <GuidedTour
        open={tourOpen}
        steps={activeTourSteps}
        currentStepIndex={tourStepIndex}
        onStepChange={handleTourStepChange}
        onSkip={handleSkipOnboarding}
        onFinish={handleFinishTour}
      />

      <HelpCenterModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onRestartTour={startTour}
        onOpenWelcome={() => {
          setHelpOpen(false);
          setShowWelcome(true);
        }}
        onNavigateTab={(tab) => setActiveTab(tab)}
      />
    </div>
    </MotionConfig>
  );
}
