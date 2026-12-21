import React, { useState, useEffect } from 'react';
import {
  Home,
  Users,
  Search,
  ShieldCheck,
  LogOut,
  MessageSquare,
  UserCircle,
  Shield,
  Sparkles,
  BookOpen,
  Bookmark,
  Clock,
  BarChart3,
  Sun,
  Moon,
  Menu,
  X,
  TrainFront,
} from 'lucide-react';
import Dashboard from './components/Dashboard';
import Matchmaker from './components/Matchmaker';
import AdvancedRuleChecker from './components/AdvancedRuleChecker';
import SearchFilter from './components/SearchFilter';
import ArchitectureDocs from './components/ArchitectureDocs';
import OnboardingForm from './components/OnboardingForm';
import ChatList from './components/ChatList';
import UserProfile from './components/UserProfile';
import AdminPanel from './components/AdminPanel';
import AISuggestions from './components/AISuggestions';
import RailwayRuleGuide from './components/RailwayRuleGuide';
import NotificationsCenter from './components/NotificationsCenter';
import SavedMatches from './components/SavedMatches';
import TransferHistory from './components/TransferHistory';
import ZoneDemandHeatmap from './components/ZoneDemandHeatmap';
import AIChatbot from './components/AIChatbot';
import { UserProvider, useUser } from './context/UserContext';

function AppContent() {
  const { user, loading, logout } = useUser();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('darkMode') === 'true');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('darkMode', String(darkMode));
  }, [darkMode]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="text-slate-500 font-medium">Loading RailMatch Pro...</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 flex items-center justify-center p-4">
        <OnboardingForm onComplete={() => setActiveTab('dashboard')} />
      </div>
    );
  }

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: Home },
    { id: 'matchmaker', label: 'AI Matchmaker', icon: Users },
    { id: 'search', label: 'Search & Filter', icon: Search },
    { id: 'chats', label: 'Messages & Requests', icon: MessageSquare },
    { id: 'saved', label: 'Saved Matches', icon: Bookmark },
    { id: 'rules', label: 'Eligibility Checker', icon: ShieldCheck },
    { id: 'guide', label: 'Rule Guide (IREM)', icon: BookOpen },
    { id: 'suggestions', label: 'AI Insights', icon: Sparkles },
    { id: 'heatmap', label: 'Zone Analytics', icon: BarChart3 },
    { id: 'history', label: 'Transfer History', icon: Clock },
    { id: 'profile', label: 'My Profile', icon: UserCircle },
    ...(user.role === 'admin' ? [{ id: 'admin', label: 'Admin Console', icon: Shield }] : []),
  ];

  const handleNavigate = (tab: string) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 font-sans text-slate-900 dark:text-slate-100 transition-colors duration-200 overflow-hidden">
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-30 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar (Responsive Drawer on mobile) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-300 flex flex-col shrink-0 transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2.5 text-white font-black text-lg tracking-tight">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg">
                <TrainFront size={18} />
              </div>
              RailMatch Pro
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Indian Railways Transfer Portal</div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white p-1"
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 py-3 overflow-y-auto custom-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-5 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? 'text-white bg-blue-600/20 border-r-4 border-blue-500'
                    : 'hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Icon size={17} className={active ? 'text-blue-400' : 'text-slate-500'} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2">
          <div className="px-2">
            <div className="text-xs font-bold text-slate-300 truncate">{user.name}</div>
            <div className="text-[11px] text-slate-500">{user.hrmsId} {user.role === 'admin' ? '• ADMIN' : ''}</div>
          </div>
          <button
            onClick={logout}
            className="flex items-center gap-3 px-3 py-2 text-sm font-medium hover:text-rose-400 hover:bg-rose-500/10 transition-colors w-full rounded-lg text-slate-400"
          >
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Area */}
      <main className="flex-1 overflow-auto flex flex-col min-w-0">
        <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 py-3 flex justify-between items-center sticky top-0 z-20 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300"
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-800 dark:text-white truncate">
              {navItems.find((i) => i.id === activeTab)?.label || 'RailMatch Pro'}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => setDarkMode((d) => !d)}
              className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-yellow-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              aria-label="Toggle dark mode"
            >
              {darkMode ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <NotificationsCenter />

            {user.isVerified ? (
              <div className="hidden sm:flex items-center gap-1.5 bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-xl text-xs font-bold border border-emerald-200">
                <ShieldCheck size={13} /> {user.hrmsId}
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-1.5 bg-amber-50 text-amber-700 px-3 py-1.5 rounded-xl text-xs font-bold border border-amber-200">
                <Shield size={13} /> Pending
              </div>
            )}

            <button
              onClick={() => handleNavigate('profile')}
              className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 border-2 border-white shadow flex items-center justify-center text-white text-xs font-black"
              title="My Profile"
            >
              {(user.name || 'U').substring(0, 2).toUpperCase()}
            </button>
          </div>
        </header>

        <div className="p-4 sm:p-8 flex-1 max-w-7xl mx-auto w-full">
          {activeTab === 'dashboard' && <Dashboard onNavigate={handleNavigate} />}
          {activeTab === 'profile' && <UserProfile />}
          {activeTab === 'matchmaker' && <Matchmaker onNavigate={handleNavigate} />}
          {activeTab === 'saved' && <SavedMatches />}
          {activeTab === 'suggestions' && <AISuggestions onNavigate={handleNavigate} />}
          {activeTab === 'history' && <TransferHistory />}
          {activeTab === 'heatmap' && <ZoneDemandHeatmap />}
          {activeTab === 'rules' && <AdvancedRuleChecker />}
          {activeTab === 'guide' && <RailwayRuleGuide />}
          {activeTab === 'search' && <SearchFilter onNavigate={handleNavigate} />}
          {activeTab === 'chats' && <ChatList />}
          {activeTab === 'admin' && <AdminPanel />}
          {activeTab === 'architecture' && <ArchitectureDocs />}
        </div>
      </main>

      <AIChatbot />
    </div>
  );
}

export default function App() {
  return (
    <UserProvider>
      <AppContent />
    </UserProvider>
  );
}
