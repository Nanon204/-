import React from 'react';
import {
  LayoutDashboard,
  Car,
  CalendarClock,
  ShieldCheck,
  Wrench,
  Sparkles,
  HeartHandshake,
  MessageSquare,
  History,
  Users,
  Settings,
  ChevronRight,
  Shield,
  FileText,
  Package,
  ClipboardCheck,
  Award,
  Activity,
  BarChart3,
} from 'lucide-react';
import { Role, ModulePermissions, ModuleContent } from '../types';

interface SidebarProps {
  currentTab: string;
  onSelectTab: (tabId: string) => void;
  userRole: Role;
  permissionsMatrix: ModulePermissions[];
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  moduleContents?: ModuleContent[];
}

interface NavItem {
  id: string;
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  adminOnly?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  userRole,
  permissionsMatrix,
  isMobileOpen = false,
  onCloseMobile,
  moduleContents,
}) => {
  const getModuleName = (id: string, defaultName: string) => {
    if (!moduleContents) return defaultName;
    const found = moduleContents.find((m) => m.moduleId === id);
    return found ? found.moduleName : defaultName;
  };

  const navItems: NavItem[] = [
    {
      id: 'dashboard',
      name: getModuleName('dashboard', 'แดชบอร์ด & สถิติ'),
      icon: LayoutDashboard,
    },
    {
      id: 'vehicle_db',
      name: getModuleName('vehicle_db', 'ฐานข้อมูลรถยนต์ลูกค้า'),
      icon: Car,
    },
    {
      id: 'appointments',
      name: getModuleName('appointments', 'นัดหมายเช็คระยะ (6ด/10k/1ปี)'),
      icon: CalendarClock,
    },
    {
      id: 'line_notifications',
      name: getModuleName('line_notifications', 'แจ้งเตือน LINE Official'),
      icon: MessageSquare,
    },
    {
      id: 'ev_checklist',
      name: getModuleName('ev_checklist', 'บันทึกการตรวจสอบเช็คมาตรฐานรถยนต์'),
      icon: ShieldCheck,
    },
    {
      id: 'issue_diagnosis',
      name: getModuleName('issue_diagnosis', 'ตรวจเช็คแก้ไขปัญหา'),
      icon: Wrench,
    },
    {
      id: 'technician_status',
      name: getModuleName('technician_status', 'สถานะงานซ่อมบำรุง (ช่าง)'),
      icon: Activity,
    },
    {
      id: 'parts_inventory',
      name: getModuleName('parts_inventory', 'คลังอะไหล่ & สต๊อกอะไหล่'),
      icon: Package,
    },
    {
      id: 'part_usage_analysis',
      name: getModuleName('part_usage_analysis', 'วิเคราะห์การใช้อะไหล่'),
      icon: BarChart3,
    },
    {
      id: 'parts_claims',
      name: getModuleName('parts_claims', 'ระบบเคลมอะไหล่'),
      icon: ClipboardCheck,
    },
    {
      id: 'addon_services',
      name: getModuleName('addon_services', 'บริการเสริม & ดูแลรถ'),
      icon: Sparkles,
    },
    {
      id: 'daily_report',
      name: getModuleName('daily_report', 'รายงานประจำวัน & สั่งพิมพ์ A4'),
      icon: FileText,
    },
    {
      id: 'csat',
      name: getModuleName('csat', 'ความพึงพอใจ & ร้องเรียน'),
      icon: HeartHandshake,
    },
    {
      id: 'staff_kpi',
      name: getModuleName('staff_kpi', 'ระบบ KPI พนักงาน'),
      icon: Award,
    },
    {
      id: 'audit_log',
      name: getModuleName('audit_log', 'ประวัติการแก้ไขข้อมูล'),
      icon: History,
      adminOnly: true,
    },
    {
      id: 'permissions_mgr',
      name: getModuleName('permissions_mgr', 'กำหนดสิทธิ์พนักงาน (RBAC)'),
      icon: Users,
      adminOnly: true,
    },
    {
      id: 'settings',
      name: getModuleName('settings', 'ตั้งค่า & Google Sheets'),
      icon: Settings,
      adminOnly: true,
    },
  ];

  // Filter based on RBAC matrix: exclude if current role has 'hide'
  const visibleItems = navItems.filter((item) => {
    const perm = permissionsMatrix.find((p) => p.moduleId === item.id);
    if (!perm) return true;
    const actions = perm[userRole] || [];
    if (actions.includes('hide')) {
      return false;
    }
    return true;
  });

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-45 bg-zinc-950/70 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 lg:z-auto w-64 bg-zinc-900 border-r border-zinc-800 flex flex-col shrink-0 transition-transform duration-200 lg:translate-x-0 ${
          isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  if (onCloseMobile) onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all group cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-950/40 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      isActive ? 'text-white' : 'text-zinc-400 group-hover:text-emerald-400'
                    }`}
                  />
                  <span className="truncate">{item.name}</span>
                </div>

                <div className="flex items-center gap-1">
                  {item.badge && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-zinc-800 text-zinc-400 group-hover:text-zinc-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                  {item.adminOnly && (
                    <span title="เฉพาะผู้ดูแลระบบ (Admin Only)">
                      <Shield className={`w-3 h-3 ${isActive ? 'text-white/80' : 'text-purple-400'}`} />
                    </span>
                  )}
                  <ChevronRight
                    className={`w-3.5 h-3.5 transition-transform ${
                      isActive ? 'text-white translate-x-0.5' : 'text-zinc-600 group-hover:text-zinc-400'
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </nav>
      </aside>
    </>
  );
};
