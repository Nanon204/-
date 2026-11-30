import React from 'react';
import {
  Zap,
  LogOut,
  RefreshCw,
  FileSpreadsheet,
  CheckCircle2,
  Menu,
  Sun,
  Moon,
  Plus,
  ShieldCheck,
  Package,
  ClipboardCheck,
  Award,
  Wrench,
  FileText,
} from 'lucide-react';
import { User, Role, OrganizationSettings } from '../types';

interface NavbarProps {
  currentUser: User;
  onLogout: () => void;
  onSwitchUser: (user: User) => void;
  allUsers: User[];
  settings: OrganizationSettings;
  isSyncing: boolean;
  onManualSync: () => void;
  syncMessage: string | null;
  onToggleMobileMenu?: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  currentTab?: string;
  onNavigateTab: (tabId: string) => void;
  onQuickActionModal: (
    target: 'appointments' | 'ev_checklist' | 'parts_claims' | 'issue_diagnosis'
  ) => void;
  onOpenMaintenanceOrder: () => void;
  onOpenMonthlyReport: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  onLogout,
  settings,
  isSyncing,
  onManualSync,
  syncMessage,
  onToggleMobileMenu,
  theme,
  onToggleTheme,
  currentTab,
  onNavigateTab,
  onQuickActionModal,
  onOpenMaintenanceOrder,
  onOpenMonthlyReport,
}) => {
  const getRoleBadge = (role: Role) => {
    switch (role) {
      case 'admin':
        return {
          bg: 'bg-purple-500/15 border-purple-500/30 text-purple-300',
          label: 'ADMIN (ผู้ดูแลระบบสูงสุด)',
        };
      case 'manager':
        return {
          bg: 'bg-amber-500/15 border-amber-500/30 text-amber-300',
          label: 'MANAGER (หัวหน้างาน)',
        };
      case 'staff':
        return {
          bg: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300',
          label: 'STAFF (ช่าง/เจ้าหน้าที่)',
        };
    }
  };

  const badge = getRoleBadge(currentUser.role);

  return (
    <header className="sticky top-0 z-40 shrink-0 bg-zinc-900/95 backdrop-blur-md border-b border-zinc-800 shadow-sm">
      {/* Row 1: Brand, Google Sheets Sync, Theme Toggle & User Session */}
      <div className="px-4 lg:px-6 py-2 flex items-center justify-between gap-4">
        {/* Brand & Organization Info */}
        <div className="flex items-center gap-3 min-w-0">
          {onToggleMobileMenu && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              className="lg:hidden p-2 rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
              title="เปิดเมนูนำทาง"
              aria-label="เปิดเมนูนำทาง"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div className="flex-shrink-0">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt="Logo"
                className="w-9 h-9 object-contain rounded-xl border border-zinc-700 bg-zinc-950 p-1"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 border border-emerald-400/30">
                <Zap className="w-4 h-4 fill-white text-white" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-zinc-100 truncate tracking-tight">
              {settings.name || 'ระบบบริหารจัดการศูนย์รถยนต์'}
            </h1>
            <p className="text-[11px] text-zinc-400 truncate hidden sm:block">
              {settings.branch || 'ระบบบริหารจัดการศูนย์รถยนต์ครบวงจร'}
            </p>
          </div>
        </div>

        {/* Right Actions: Google Sheets, Theme Toggle, User & Logout */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Google Sheets Status & Sync Button */}
          <div className="hidden md:flex items-center gap-2 bg-zinc-950/70 border border-zinc-800 rounded-xl px-2.5 py-1">
            <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="text-left text-[11px]">
              <div className="flex items-center gap-1 font-medium text-zinc-200 whitespace-nowrap">
                <span>Google Sheets Web App</span>
                {settings.googleSheetWebAppUrl ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <span className="text-[10px] text-amber-400">(Local Active)</span>
                )}
              </div>
              <span className="text-[10px] text-zinc-400 whitespace-nowrap block">
                {syncMessage ||
                  (settings.lastSyncTime
                    ? `ซิงค์ล่าสุด ${new Date(settings.lastSyncTime).toLocaleTimeString('th-TH')}`
                    : 'พร้อมใช้งาน')}
              </span>
            </div>
            <button
              type="button"
              onClick={onManualSync}
              disabled={isSyncing}
              title="กดเพื่อซิงค์ข้อมูลกับ Google Sheets Web App ทันที"
              className="p-1 rounded-lg text-zinc-400 hover:text-emerald-400 hover:bg-zinc-800 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-emerald-400' : ''}`} />
            </button>
          </div>

          {/* THEME TOGGLE */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'}
            title={theme === 'dark' ? 'เปลี่ยนเป็นโหมดสว่าง (Light Mode)' : 'เปลี่ยนเป็นโหมดมืด (Dark Mode)'}
            className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-zinc-700 text-zinc-200 hover:text-amber-400 transition-all cursor-pointer flex items-center justify-center shadow-inner"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-500" />
            )}
          </button>

          {/* Current User Info */}
          <div className="flex items-center gap-2.5 pl-2.5 border-l border-zinc-800">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-bold text-zinc-100 whitespace-nowrap">{currentUser.name}</div>
              <div className="flex items-center justify-end gap-1.5 mt-0.5">
                <span className={`inline-block px-2 py-0.5 rounded text-[9px] font-bold border whitespace-nowrap ${badge.bg}`}>
                  {badge.label}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              title="ออกจากระบบ (Sign Out)"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ออกระบบ</span>
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Fixed Quick Action Bar (Moved from Dashboard Command Bar) */}
      <nav
        aria-label="ทางลัดการทำงานหลัก"
        className="px-4 lg:px-6 py-1.5 border-t border-zinc-800/80 bg-zinc-950/60 flex items-center gap-2 overflow-x-auto"
      >
        <button
          type="button"
          onClick={() => onQuickActionModal('appointments')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>นัดหมายเช็คระยะ</span>
        </button>

        <button
          type="button"
          onClick={() => onQuickActionModal('ev_checklist')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            currentTab === 'ev_checklist'
              ? 'bg-zinc-800 text-cyan-300 border-cyan-500/50'
              : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-200 border-zinc-800'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
          <span>ตรวจเช็คมาตรฐาน</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('parts_inventory')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            currentTab === 'parts_inventory'
              ? 'bg-zinc-800 text-teal-300 border-teal-500/50'
              : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-200 border-zinc-800'
          }`}
        >
          <Package className="w-3.5 h-3.5 text-teal-400" />
          <span>คลังอะไหล่</span>
        </button>

        <button
          type="button"
          onClick={() => onQuickActionModal('parts_claims')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            currentTab === 'parts_claims'
              ? 'bg-zinc-800 text-amber-300 border-amber-500/50'
              : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-200 border-zinc-800'
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5 text-amber-400" />
          <span>เคลมอะไหล่</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('staff_kpi')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            currentTab === 'staff_kpi'
              ? 'bg-zinc-800 text-purple-300 border-purple-500/50'
              : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-200 border-zinc-800'
          }`}
        >
          <Award className="w-3.5 h-3.5 text-purple-400" />
          <span>KPI พนักงาน</span>
        </button>

        <button
          type="button"
          onClick={onOpenMaintenanceOrder}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-950 hover:bg-zinc-800 text-indigo-400 border border-indigo-500/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>เปิดใบซ่อมบำรุงเช็คระยะ</span>
        </button>

        <button
          type="button"
          onClick={onOpenMonthlyReport}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-950 hover:bg-zinc-800 text-emerald-400 border border-emerald-500/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>รายงานประจำเดือน (PDF)</span>
        </button>
      </nav>
    </header>
  );
};
