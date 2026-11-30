/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Vehicle,
  Appointment,
  EVChecklistInspection,
  IssueDiagnosisJob,
  AddonProduct,
  CSATRating,
  AuditLog,
  ModulePermissions,
  OrganizationSettings,
  User,
  LineOASettings,
  LineNotificationLog,
  Role,
  CarBrandItem,
  ModuleContent,
  CSATCriterion,
  InspectionStandardItem,
  PartInventoryItem,
  PartClaimRecord,
  VehicleMaintenanceRecord,
  MaintenanceOrder,
  StaffKPIRecord,
  PartUsageMovement,
  TechnicianMaintenanceJob,
  TechnicianJobStatus,
  LineCSATSurveyInvite,
} from './types';
import {
  INITIAL_USERS,
  INITIAL_MODULE_PERMISSIONS,
  INITIAL_SETTINGS,
  INITIAL_ADDONS,
  INITIAL_VEHICLES,
  INITIAL_APPOINTMENTS,
  INITIAL_CHECKLISTS,
  INITIAL_ISSUE_JOBS,
  INITIAL_CSAT_REVIEWS,
  INITIAL_AUDIT_LOGS,
  INITIAL_LINE_SETTINGS,
  INITIAL_LINE_LOGS,
  INITIAL_CAR_BRANDS,
  INITIAL_MODULE_CONTENTS,
  INITIAL_CSAT_CRITERIA,
  INITIAL_INSPECTION_ITEMS,
  INITIAL_PARTS_INVENTORY,
  INITIAL_PART_CLAIMS,
  INITIAL_VEHICLE_RECORDS,
  INITIAL_MAINTENANCE_ORDERS,
  INITIAL_STAFF_KPI_RECORDS,
  INITIAL_PART_USAGE_MOVEMENTS,
  INITIAL_TECHNICIAN_JOBS,
  INITIAL_LINE_CSAT_INVITES,
  getLocalData,
  setLocalData,
  syncToGoogleSheets,
} from './utils/storage';
import {
  appendAppointmentStatusHistory,
  transitionTechnicianJobStatus,
  toggleTechnicianTaskStep,
  createLineCsatSurveyInvite,
  parseCsatSurveyQueryParam,
  formatLineCsatSurveyMessage,
  TECHNICIAN_JOB_STATUS_LABELS,
  mergeSupportedBrandsCatalog,
  appendDiagnosisStatusHistory,
} from './utils/evServiceLogic';
import { LoginModal } from './components/LoginModal';
import { AdminApprovalModal } from './components/AdminApprovalModal';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { VehicleDatabaseView } from './components/VehicleDatabaseView';
import { AppointmentCalendarView } from './components/AppointmentCalendarView';
import { EVChecklistView } from './components/EVChecklistView';
import { IssueDiagnosisView } from './components/IssueDiagnosisView';
import { TechnicianMaintenanceView } from './components/TechnicianMaintenanceView';
import { AddonServicesView } from './components/AddonServicesView';
import { CSATView } from './components/CSATView';
import { LineCsatCustomerSurvey } from './components/LineCsatCustomerSurvey';
import { AuditLogView } from './components/AuditLogView';
import { PermissionsManagerView } from './components/PermissionsManagerView';
import { SettingsView } from './components/SettingsView';
import { LineNotificationView } from './components/LineNotificationView';
import { ReportDailySummaryView } from './components/ReportDailySummaryView';
import { PartsInventoryView } from './components/PartsInventoryView';
import { PartUsageAnalysisView } from './components/PartUsageAnalysisView';
import { PartsClaimView } from './components/PartsClaimView';
import { MaintenanceOrderModal } from './components/MaintenanceOrderModal';
import { MonthlyReportModal } from './components/MonthlyReportModal';
import { StaffKPIView } from './components/StaffKPIView';

export default function App() {
  // Theme Mode State (Dark / Light)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('ev_theme') as 'dark' | 'light') || 'dark';
  });

  useEffect(() => {
    if (theme === 'light') {
      document.documentElement.classList.add('light');
    } else {
      document.documentElement.classList.remove('light');
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem('ev_theme', next);
      return next;
    });
  };

  // Authentication State
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    return getLocalData<User | null>('ev_current_user', null);
  });

  // Persistent User Directory (Supports new staff registrations & deletions)
  const [allUsers, setAllUsers] = useState<User[]>(() =>
    getLocalData<User[]>('ev_users', INITIAL_USERS)
  );

  // Core Data States with LocalStorage Persistence
  const [vehicles, setVehicles] = useState<Vehicle[]>(() =>
    getLocalData<Vehicle[]>('ev_vehicles', INITIAL_VEHICLES)
  );
  const [appointments, setAppointments] = useState<Appointment[]>(() =>
    getLocalData<Appointment[]>('ev_appointments', INITIAL_APPOINTMENTS)
  );
  const [checklists, setChecklists] = useState<EVChecklistInspection[]>(() =>
    getLocalData<EVChecklistInspection[]>('ev_checklists', INITIAL_CHECKLISTS)
  );
  const [jobs, setJobs] = useState<IssueDiagnosisJob[]>(() => {
    const saved = getLocalData<IssueDiagnosisJob[]>('ev_jobs', INITIAL_ISSUE_JOBS);
    if (saved.length > 0) {
      const existingIds = new Set(saved.map((j) => j.id));
      const missingSeeds = INITIAL_ISSUE_JOBS.filter(
        (j) => (j.id === 'job-3' || j.id === 'job-4') && !existingIds.has(j.id)
      );
      if (missingSeeds.length > 0 && existingIds.has('job-1')) {
        const merged = [...saved, ...missingSeeds];
        setLocalData('ev_jobs', merged);
        return merged;
      }
    }
    return saved;
  });
  const [addons, setAddons] = useState<AddonProduct[]>(() =>
    getLocalData<AddonProduct[]>('ev_addons', INITIAL_ADDONS)
  );
  const [ratings, setRatings] = useState<CSATRating[]>(() =>
    getLocalData<CSATRating[]>('ev_ratings', INITIAL_CSAT_REVIEWS)
  );
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() =>
    getLocalData<AuditLog[]>('ev_audit_logs', INITIAL_AUDIT_LOGS)
  );
  const [permissionsMatrix, setPermissionsMatrix] = useState<ModulePermissions[]>(() => {
    const saved = getLocalData<ModulePermissions[]>('ev_permissions_matrix', INITIAL_MODULE_PERMISSIONS);
    const existingIds = new Set(saved.map((p) => p.moduleId));
    const missing = INITIAL_MODULE_PERMISSIONS.filter((p) => !existingIds.has(p.moduleId));
    const merged = missing.length > 0 ? [...saved, ...missing] : saved;
    if (missing.length > 0) setLocalData('ev_permissions_matrix', merged);
    return merged;
  });
  const [settings, setSettings] = useState<OrganizationSettings>(() =>
    getLocalData<OrganizationSettings>('ev_settings', INITIAL_SETTINGS)
  );

  // LINE Official Account States
  const [lineSettings, setLineSettings] = useState<LineOASettings>(() =>
    getLocalData<LineOASettings>('ev_line_settings', INITIAL_LINE_SETTINGS)
  );
  const [lineLogs, setLineLogs] = useState<LineNotificationLog[]>(() =>
    getLocalData<LineNotificationLog[]>('ev_line_logs', INITIAL_LINE_LOGS)
  );

  // Car Brands, Module Contents, CSAT Criteria, Inspection Standards
  const [supportedBrands, setSupportedBrands] = useState<CarBrandItem[]>(() => {
    const saved = getLocalData<CarBrandItem[]>('ev_car_brands', INITIAL_CAR_BRANDS);
    const merged = mergeSupportedBrandsCatalog(saved, INITIAL_CAR_BRANDS);
    const needsBackfill =
      merged.length !== saved.length ||
      merged.some((b, idx) => (b.models?.length || 0) !== (saved[idx]?.models?.length || 0));
    if (needsBackfill) {
      setLocalData('ev_car_brands', merged);
    }
    return merged;
  });
  const [moduleContents, setModuleContents] = useState<ModuleContent[]>(() => {
    const saved = getLocalData<ModuleContent[]>('ev_module_contents', INITIAL_MODULE_CONTENTS);
    const existingIds = new Set(saved.map((m) => m.moduleId));
    const missing = INITIAL_MODULE_CONTENTS.filter((m) => !existingIds.has(m.moduleId));
    const merged = (missing.length > 0 ? [...saved, ...missing] : saved).map((m) =>
      m.moduleId === 'ev_checklist' && m.moduleName.includes('รถยนต์ไฟฟ้า')
        ? { ...m, moduleName: 'บันทึกการตรวจสอบเช็คมาตรฐานรถยนต์' }
        : m
    );
    if (missing.length > 0) setLocalData('ev_module_contents', merged);
    return merged;
  });
  const [csatCriteria, setCsatCriteria] = useState<CSATCriterion[]>(() =>
    getLocalData<CSATCriterion[]>('ev_csat_criteria', INITIAL_CSAT_CRITERIA)
  );
  const [inspectionStandards, setInspectionStandards] = useState<InspectionStandardItem[]>(() => {
    const saved = getLocalData<InspectionStandardItem[]>('ev_inspection_standards', INITIAL_INSPECTION_ITEMS);
    const normalized = saved.map((item) => ({
      ...item,
      vehicleType: item.vehicleType || ('EV' as const),
    }));
    const hasIce = normalized.some((i) => i.vehicleType === 'ICE');
    const hasHybrid = normalized.some((i) => i.vehicleType === 'HYBRID');
    const additions = INITIAL_INSPECTION_ITEMS.filter(
      (i) => (i.vehicleType === 'ICE' && !hasIce) || (i.vehicleType === 'HYBRID' && !hasHybrid)
    );
    const merged = additions.length > 0 ? [...normalized, ...additions] : normalized;
    if (additions.length > 0) setLocalData('ev_inspection_standards', merged);
    return merged;
  });

  // Parts Inventory, Parts Claims, Vehicle Maintenance Records & Maintenance Orders
  const [partsInventory, setPartsInventory] = useState<PartInventoryItem[]>(() =>
    getLocalData<PartInventoryItem[]>('ev_parts_inventory', INITIAL_PARTS_INVENTORY)
  );
  const [partClaims, setPartClaims] = useState<PartClaimRecord[]>(() =>
    getLocalData<PartClaimRecord[]>('ev_part_claims', INITIAL_PART_CLAIMS)
  );
  const [vehicleRecords, setVehicleRecords] = useState<VehicleMaintenanceRecord[]>(() =>
    getLocalData<VehicleMaintenanceRecord[]>('ev_vehicle_records', INITIAL_VEHICLE_RECORDS)
  );
  const [maintenanceOrders, setMaintenanceOrders] = useState<MaintenanceOrder[]>(() =>
    getLocalData<MaintenanceOrder[]>('ev_maintenance_orders', INITIAL_MAINTENANCE_ORDERS)
  );
  const [staffKpis, setStaffKpis] = useState<StaffKPIRecord[]>(() =>
    getLocalData<StaffKPIRecord[]>('ev_staff_kpis', INITIAL_STAFF_KPI_RECORDS)
  );
  const [partUsageMovements, setPartUsageMovements] = useState<PartUsageMovement[]>(() => {
    const saved = getLocalData<PartUsageMovement[]>('ev_part_usage_movements', INITIAL_PART_USAGE_MOVEMENTS);
    if (saved.length > 0) {
      const existingIds = new Set(saved.map((m) => m.id));
      const missingQ4Seeds = INITIAL_PART_USAGE_MOVEMENTS.filter(
        (m) => /^pmv-1[1-9]$/.test(m.id) && !existingIds.has(m.id)
      );
      if (missingQ4Seeds.length > 0) {
        const merged = [...saved, ...missingQ4Seeds];
        setLocalData('ev_part_usage_movements', merged);
        return merged;
      }
    }
    return saved;
  });
  const [technicianJobs, setTechnicianJobs] = useState<TechnicianMaintenanceJob[]>(() =>
    getLocalData<TechnicianMaintenanceJob[]>('ev_technician_jobs', INITIAL_TECHNICIAN_JOBS)
  );
  const [lineCsatInvites, setLineCsatInvites] = useState<LineCSATSurveyInvite[]>(() =>
    getLocalData<LineCSATSurveyInvite[]>('ev_line_csat_invites', INITIAL_LINE_CSAT_INVITES)
  );
  const [standaloneSurveyToken, setStandaloneSurveyToken] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseCsatSurveyQueryParam(window.location.search) : null
  );
  const [lineCsatModalState, setLineCsatModalState] = useState<{
    isOpen: boolean;
    invite: LineCSATSurveyInvite | null;
  }>({ isOpen: false, invite: null });

  // Navigation State
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Cross-module instant modal open & Maintenance Order modal state
  const [pendingModalOpen, setPendingModalOpen] = useState<{
    target: 'appointments' | 'ev_checklist' | 'parts_claims' | 'issue_diagnosis';
    nonce: number;
  } | null>(null);
  const [isMaintenanceOrderModalOpen, setIsMaintenanceOrderModalOpen] = useState(false);
  const [isMonthlyReportOpen, setIsMonthlyReportOpen] = useState(false);
  const [maintenanceOrderAppointment, setMaintenanceOrderAppointment] =
    useState<Appointment | null>(null);
  const [maintenanceOrderVehicle, setMaintenanceOrderVehicle] = useState<Vehicle | null>(null);

  // Cross-module vehicle prefill state
  const [prefilledVehicle, setPrefilledVehicle] = useState<Vehicle | null>(null);

  // Google Sheets Web App Synchronization Status
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  // Admin Approval Modal State
  const [approvalModalState, setApprovalModalState] = useState<{
    isOpen: boolean;
    actionType: 'delete' | 'edit';
    title: string;
    description: string;
    onConfirmed: (reason: string, supervisor: string) => void;
  }>({
    isOpen: false,
    actionType: 'delete',
    title: '',
    description: '',
    onConfirmed: () => {},
  });

  // Save to LocalStorage helpers
  const saveAndSync = (
    updatedVehicles = vehicles,
    updatedAppointments = appointments,
    updatedChecklists = checklists,
    updatedJobs = jobs,
    updatedAddons = addons,
    updatedRatings = ratings,
    updatedLogs = auditLogs,
    updatedSettings = settings
  ) => {
    setLocalData('ev_vehicles', updatedVehicles);
    setLocalData('ev_appointments', updatedAppointments);
    setLocalData('ev_checklists', updatedChecklists);
    setLocalData('ev_jobs', updatedJobs);
    setLocalData('ev_addons', updatedAddons);
    setLocalData('ev_ratings', updatedRatings);
    setLocalData('ev_audit_logs', updatedLogs);
    setLocalData('ev_settings', updatedSettings);

    // If Google Sheets Web App URL is present and auto-sync enabled, trigger background sync
    if (updatedSettings.googleSheetWebAppUrl && updatedSettings.autoSyncGoogleSheets) {
      syncToGoogleSheets(updatedSettings.googleSheetWebAppUrl, {
        vehicles: updatedVehicles,
        appointments: updatedAppointments,
        checklists: updatedChecklists,
        jobs: updatedJobs,
        addons: updatedAddons,
        csat: updatedRatings,
        auditLogs: updatedLogs,
        settings: updatedSettings,
        lineLogs,
        users: allUsers,
      }).then((res) => {
        if (res.success) {
          setSyncMessage('ซิงค์กับ Google Sheets สำเร็จ');
          setTimeout(() => setSyncMessage(null), 3000);
        }
      });
    }
  };

  // Helper to log audit trail
  const appendAuditLog = (
    action: AuditLog['action'],
    module: string,
    targetId: string,
    targetSummary: string,
    details: string
  ) => {
    const newLog: AuditLog = {
      id: `log-${Date.now()}`,
      timestamp: new Date().toLocaleString('th-TH', { hour12: false }),
      userId: currentUser?.id || 'sys',
      userName: currentUser?.name || 'ระบบส่วนกลาง',
      userRole: currentUser?.role || 'admin',
      action,
      module,
      targetId,
      targetSummary,
      details,
    };
    const updated = [newLog, ...auditLogs];
    setAuditLogs(updated);
    setLocalData('ev_audit_logs', updated);
  };

  // User Registration & Authentication Handlers
  const handleLogin = (user: User) => {
    setCurrentUser(user);
    setLocalData('ev_current_user', user);
    appendAuditLog('admin_approval', 'ระบบเข้าสู่ระบบ', user.id, user.name, `เข้าสู่ระบบด้วยสิทธิ์ ${user.role}`);
  };

  const handleLogout = () => {
    if (currentUser) {
      appendAuditLog('admin_approval', 'ระบบเข้าสู่ระบบ', currentUser.id, currentUser.name, 'ออกจากระบบ (Logout)');
    }
    setCurrentUser(null);
    setLocalData('ev_current_user', null);
  };

  const handleSwitchUser = (user: User) => {
    setCurrentUser(user);
    setLocalData('ev_current_user', user);
    appendAuditLog('admin_approval', 'ระบบเข้าสู่ระบบ', user.id, user.name, `สลับบทบาทเป็น ${user.role}`);

    const currentModulePerm = permissionsMatrix.find((p) => p.moduleId === currentTab);
    if (currentModulePerm && currentModulePerm[user.role]?.includes('hide')) {
      setCurrentTab('dashboard');
    }
  };

  const handleRegisterUser = (newUser: User) => {
    const updated = [newUser, ...allUsers];
    setAllUsers(updated);
    setLocalData('ev_users', updated);
    appendAuditLog(
      'create',
      'สมัครสมาชิกพนักงาน',
      newUser.id,
      `${newUser.name} (@${newUser.username})`,
      `ลงทะเบียนพนักงานใหม่ ตำแหน่ง: ${newUser.position} กำหนดสิทธิ์เริ่มต้น: staff`
    );
  };

  const handleUpdateUserRole = (userId: string, newRole: Role) => {
    const updated = allUsers.map((u) => (u.id === userId ? { ...u, role: newRole } : u));
    setAllUsers(updated);
    setLocalData('ev_users', updated);

    if (currentUser && currentUser.id === userId) {
      const updatedCurrent = { ...currentUser, role: newRole };
      setCurrentUser(updatedCurrent);
      setLocalData('ev_current_user', updatedCurrent);
    }

    const targetUser = allUsers.find((u) => u.id === userId);
    appendAuditLog(
      'admin_approval',
      'กำหนดสิทธิ์พนักงาน',
      userId,
      targetUser?.name || userId,
      `Admin ปรับเปลี่ยนบทบาทพนักงานเป็น ${newRole.toUpperCase()}`
    );
  };

  const handleEditUser = (user: User) => {
    const updated = allUsers.map((u) => (u.id === user.id ? user : u));
    setAllUsers(updated);
    setLocalData('ev_users', updated);
    if (currentUser && currentUser.id === user.id) {
      setCurrentUser(user);
      setLocalData('ev_current_user', user);
    }
    appendAuditLog('update', 'จัดการรายชื่อพนักงาน', user.id, user.name, `แก้ไขข้อมูลและข้อจำกัดสิทธิ์พนักงาน`);
  };

  const handleDeleteUser = (userId: string) => {
    const target = allUsers.find((u) => u.id === userId);
    const updated = allUsers.filter((u) => u.id !== userId);
    setAllUsers(updated);
    setLocalData('ev_users', updated);
    appendAuditLog('delete', 'จัดการรายชื่อพนักงาน', userId, target?.name || userId, `Admin ลบบัญชีพนักงานออกจากระบบ`);
  };

  // Supported Brands handler
  const handleSaveSupportedBrands = (newBrands: CarBrandItem[]) => {
    setSupportedBrands(newBrands);
    setLocalData('ev_car_brands', newBrands);
    appendAuditLog('update', 'ยี่ห้อรถที่เปิดให้บริการ', 'brands-list', `${newBrands.filter((b) => b.enabled).length} ยี่ห้อ`, 'อัปเดตรายการยี่ห้อรถที่เปิดให้บริการ');
  };

  // Module Content handler
  const handleSaveModuleContents = (newContents: ModuleContent[]) => {
    setModuleContents(newContents);
    setLocalData('ev_module_contents', newContents);
    appendAuditLog('update', 'เนื้อหาและชื่อโมดูล', 'module-cms', 'CMS Update', 'อัปเดตชื่อโมดูลและบทความหน้าเว็บ');
  };

  // CSAT Criteria handler
  const handleSaveCsatCriteria = (newCriteria: CSATCriterion[]) => {
    setCsatCriteria(newCriteria);
    setLocalData('ev_csat_criteria', newCriteria);
    appendAuditLog('update', 'เกณฑ์ประเมิน CSAT', 'csat-criteria', `${newCriteria.length} เกณฑ์`, 'อัปเดตเกณฑ์การประเมินความพึงพอใจ 1-5 ดาว');
  };

  // Inspection Standards handler
  const handleSaveInspectionStandards = (newStandards: InspectionStandardItem[]) => {
    setInspectionStandards(newStandards);
    setLocalData('ev_inspection_standards', newStandards);
    appendAuditLog('update', 'มาตรฐานตรวจเช็ค EV', 'inspection-standards', `${newStandards.length} ข้อ`, 'อัปเดตรายการตรวจเช็คมาตรฐาน EV');
  };

  // Import Excel Data Handler
  const handleImportExcelData = (imported: {
    vehicles: Partial<Vehicle>[];
    appointments: Partial<Appointment>[];
  }) => {
    if (imported.vehicles.length > 0) {
      const mergedVehicles = [...vehicles];
      imported.vehicles.forEach((v) => {
        if (!v.licensePlate) return;
        const idx = mergedVehicles.findIndex(
          (old) => old.licensePlate.trim().toLowerCase() === v.licensePlate!.trim().toLowerCase()
        );
        const fullVeh: Vehicle = {
          id: v.id || `veh-imp-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          licensePlate: v.licensePlate,
          province: v.province || 'กรุงเทพมหานคร',
          customerName: v.customerName || 'ลูกค้า EV',
          phone: v.phone || '-',
          email: v.email || '',
          brand: v.brand || 'BYD',
          model: v.model || 'Standard EV',
          color: v.color || 'ขาว',
          year: v.year || new Date().getFullYear(),
          vin: v.vin || `EV${Date.now().toString().slice(-8)}`,
          motorNumber: v.motorNumber || `EM-${Math.floor(Math.random() * 90000 + 10000)}`,
          batteryCapacityKWh: v.batteryCapacityKWh || 60,
          batterySohPercent: v.batterySohPercent || 99.5,
          currentMileageKm: v.currentMileageKm || 10000,
          nextServiceDueDate: v.nextServiceDueDate || new Date().toISOString().split('T')[0],
          nextServiceDueMileageKm: v.nextServiceDueMileageKm || 20000,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        if (idx >= 0) {
          mergedVehicles[idx] = { ...mergedVehicles[idx], ...fullVeh };
        } else {
          mergedVehicles.push(fullVeh);
        }
      });
      setVehicles(mergedVehicles);
      setLocalData('ev_vehicles', mergedVehicles);
    }

    if (imported.appointments.length > 0) {
      const newApps: Appointment[] = imported.appointments.map((a, i) => ({
        id: a.id || `app-imp-${Date.now()}-${i}`,
        vehicleId: a.vehicleId || `veh-${Date.now()}`,
        licensePlate: a.licensePlate || '1กก 9999',
        customerName: a.customerName || 'ลูกค้า EV',
        phone: a.phone || '-',
        carModel: a.carModel || 'EV Model',
        date: a.date || new Date().toISOString().split('T')[0],
        time: a.time || '10:00',
        serviceType: a.serviceType || 'periodic_10k',
        status: a.status || 'scheduled',
        currentMileageKm: a.currentMileageKm || 10000,
        targetMileageKm: a.targetMileageKm || 20000,
        addonServiceIds: a.addonServiceIds || [],
        totalCost: a.totalCost || 0,
        notes: a.notes || 'นำเข้าจากไฟล์ Excel',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }));
      const updatedAppointments = [...appointments, ...newApps];
      setAppointments(updatedAppointments);
      setLocalData('ev_appointments', updatedAppointments);
    }

    appendAuditLog(
      'create',
      'นำเข้าข้อมูล Excel',
      `imp-${Date.now()}`,
      `รถ ${imported.vehicles.length} คัน, นัดหมาย ${imported.appointments.length} รายการ`,
      'นำเข้าข้อมูลจากไฟล์ Excel/CSV สำเร็จ'
    );
  };

  // LINE Official Account Handlers
  const handleSaveLineSettings = (newSettings: LineOASettings) => {
    setLineSettings(newSettings);
    setLocalData('ev_line_settings', newSettings);
    appendAuditLog('update', 'LINE Official Account', 'line-settings', newSettings.lineOfficialId, 'อัปเดตการตั้งค่า LINE OA API Token');
  };

  const handleSendLineNotification = (log: LineNotificationLog) => {
    const updated = [log, ...lineLogs];
    setLineLogs(updated);
    setLocalData('ev_line_logs', updated);
    appendAuditLog('create', 'LINE Official Account', log.id, `${log.recipientName} (${log.licensePlate})`, `ส่งการแจ้งเตือน LINE: ${log.notificationType}`);
  };

  // Manual Trigger: Google Sheets Web App Synchronization
  const handleManualSync = async () => {
    if (!settings.googleSheetWebAppUrl) {
      setSyncMessage('กรุณาระบุ Web App URL ในหน้าตั้งค่า');
      setTimeout(() => setSyncMessage(null), 4000);
      return;
    }
    setIsSyncing(true);
    setSyncMessage('กำลังส่งข้อมูลไปยัง Google Sheets...');
    const result = await syncToGoogleSheets(settings.googleSheetWebAppUrl, {
      vehicles,
      appointments,
      checklists,
      jobs,
      addons,
      csat: ratings,
      auditLogs,
      settings,
      lineLogs,
      users: allUsers,
    });
    setIsSyncing(false);
    setSyncMessage(result.message);
    const updatedSettings = { ...settings, lastSyncTime: new Date().toISOString() };
    setSettings(updatedSettings);
    setLocalData('ev_settings', updatedSettings);
    appendAuditLog('sync', 'Google Sheets Web App', 'sync-manual', 'ซิงค์ข้อมูลทั้งหมด', result.message);
    setTimeout(() => setSyncMessage(null), 4000);
  };

  // Vehicle Database Handlers
  const handleSaveVehicle = (vehicle: Vehicle) => {
    const exists = vehicles.some((v) => v.id === vehicle.id);
    let updated: Vehicle[];
    if (exists) {
      updated = vehicles.map((v) => (v.id === vehicle.id ? vehicle : v));
      appendAuditLog('update', 'ฐานข้อมูลรถยนต์ลูกค้า', vehicle.id, `${vehicle.licensePlate} (${vehicle.brand})`, 'แก้ไขข้อมูลรถยนต์');
    } else {
      updated = [vehicle, ...vehicles];
      appendAuditLog('create', 'ฐานข้อมูลรถยนต์ลูกค้า', vehicle.id, `${vehicle.licensePlate} (${vehicle.brand})`, 'ลงทะเบียนรถยนต์คันใหม่');
    }
    setVehicles(updated);
    saveAndSync(updated);
  };

  const handleRequestDeleteVehicle = (vehicle: Vehicle) => {
    setApprovalModalState({
      isOpen: true,
      actionType: 'delete',
      title: `ยืนยันการลบข้อมูลรถยนต์: ${vehicle.licensePlate}`,
      description: `การลบข้อมูลรถ ${vehicle.brand} ${vehicle.model} (เจ้าของ: ${vehicle.customerName}) ต้องได้รับการยืนยันโดยผู้ดูแลระบบ พร้อมระบุเหตุผล`,
      onConfirmed: (reason, supervisor) => {
        const updated = vehicles.filter((v) => v.id !== vehicle.id);
        setVehicles(updated);
        saveAndSync(updated);
        appendAuditLog('delete', 'ฐานข้อมูลรถยนต์ลูกค้า', vehicle.id, vehicle.licensePlate, `ลบข้อมูลรถ โดยอนุมัติโดย: ${supervisor} เหตุผล: ${reason}`);
      },
    });
  };

  const handleRequestEditVehicle = (vehicle: Vehicle) => {
    setApprovalModalState({
      isOpen: true,
      actionType: 'edit',
      title: `ขออนุมัติแก้ไขข้อมูลรถยนต์: ${vehicle.licensePlate}`,
      description: `สำหรับผู้ใช้ทั่วไป การแก้ไขข้อมูลรถยนต์ต้องได้รับการยืนยันโดยผู้ดูแลระบบและบันทึกประวัติการตรวจสอบ`,
      onConfirmed: (reason, supervisor) => {
        appendAuditLog('update', 'ฐานข้อมูลรถยนต์ลูกค้า', vehicle.id, vehicle.licensePlate, `ขออนุมัติแก้ไขข้อมูลรถ อนุมัติโดย: ${supervisor} เหตุผล: ${reason}`);
      },
    });
  };

  const handleBookAppointmentForCar = (vehicle: Vehicle) => {
    setPrefilledVehicle(vehicle);
    setCurrentTab('appointments');
  };

  const handleOpenChecklistForCar = (vehicle: Vehicle) => {
    setPrefilledVehicle(vehicle);
    setCurrentTab('ev_checklist');
  };

  const handleQuickNavigateAndOpen = (
    target: 'appointments' | 'ev_checklist' | 'parts_claims' | 'issue_diagnosis'
  ) => {
    setCurrentTab(target);
    setPendingModalOpen({ target, nonce: Date.now() });
  };

  const handleOpenMaintenanceOrder = (
    appointment: Appointment | null = null,
    vehicle: Vehicle | null = null
  ) => {
    setMaintenanceOrderAppointment(appointment);
    setMaintenanceOrderVehicle(vehicle);
    setIsMaintenanceOrderModalOpen(true);
  };

  const handleSaveMaintenanceOrder = (order: MaintenanceOrder) => {
    const exists = maintenanceOrders.some((o) => o.id === order.id);
    const updated = exists
      ? maintenanceOrders.map((o) => (o.id === order.id ? order : o))
      : [order, ...maintenanceOrders];
    setMaintenanceOrders(updated);
    setLocalData('ev_maintenance_orders', updated);
    appendAuditLog(
      exists ? 'update' : 'create',
      'ใบซ่อมบำรุงเช็คระยะ',
      order.id,
      `${order.orderNumber} (${order.licensePlate})`,
      exists ? 'แก้ไขใบซ่อมบำรุงเช็คระยะ' : 'เปิดใบซ่อมบำรุงเช็คระยะใหม่'
    );
  };

  // Staff KPI Handler
  const handleSaveStaffKpi = (record: StaffKPIRecord) => {
    const exists = staffKpis.some((k) => k.id === record.id);
    const updated = exists
      ? staffKpis.map((k) => (k.id === record.id ? record : k))
      : [record, ...staffKpis];
    setStaffKpis(updated);
    setLocalData('ev_staff_kpis', updated);
    const staffUser = allUsers.find((u) => u.id === record.userId);
    appendAuditLog(
      exists ? 'update' : 'create',
      'ระบบ KPI พนักงาน',
      record.id,
      `${staffUser?.name || record.userId} (${record.monthKey})`,
      exists ? 'อัปเดตผลการประเมิน KPI พนักงาน' : 'บันทึกเป้าหมายและผลการประเมิน KPI พนักงานใหม่'
    );
  };

  // Appointment Calendar Handlers
  const handleSaveAppointment = (appointment: Appointment) => {
    const exists = appointments.some((a) => a.id === appointment.id);
    let updated: Appointment[];
    if (exists) {
      updated = appointments.map((a) => (a.id === appointment.id ? appointment : a));
      appendAuditLog('update', 'นัดหมายเช็คระยะ', appointment.id, `${appointment.licensePlate} (${appointment.date})`, 'แก้ไขข้อมูลนัดหมาย');
    } else {
      updated = [appointment, ...appointments];
      appendAuditLog('create', 'นัดหมายเช็คระยะ', appointment.id, `${appointment.licensePlate} (${appointment.date})`, `สร้างนัดหมายเช็คระยะ ประเภท: ${appointment.serviceType}`);
    }
    setAppointments(updated);
    saveAndSync(vehicles, updated);
  };

  const handleUpdateAppointmentStatus = (
    appointmentId: string,
    newStatus: Appointment['status']
  ) => {
    const actor = currentUser
      ? { id: currentUser.id, name: currentUser.name, role: currentUser.role }
      : { name: 'เจ้าหน้าที่ศูนย์บริการ' };
    const updated = appointments.map((a) =>
      a.id === appointmentId ? appendAppointmentStatusHistory(a, newStatus, actor) : a
    );
    setAppointments(updated);
    saveAndSync(vehicles, updated);
    const target = appointments.find((a) => a.id === appointmentId);
    appendAuditLog('update', 'นัดหมายเช็คระยะ', appointmentId, target?.licensePlate || '', `อัปเดตสถานะนัดหมายเป็น: ${newStatus}`);
  };

  // EV Checklist Handlers
  const handleSaveChecklist = (checklist: EVChecklistInspection) => {
    const updated = [checklist, ...checklists];
    setChecklists(updated);
    saveAndSync(vehicles, appointments, updated);
    appendAuditLog('create', 'ตรวจเช็คมาตรฐาน EV', checklist.id, `${checklist.licensePlate} (${checklist.overallStatus})`, `บันทึกใบตรวจเช็คมาตรฐาน EV 24 จุด`);
  };

  // Issue Diagnosis Job Handlers
  const handleSaveJob = (job: IssueDiagnosisJob) => {
    const exists = jobs.some((j) => j.id === job.id);
    let updated: IssueDiagnosisJob[];
    if (exists) {
      updated = jobs.map((j) => (j.id === job.id ? job : j));
      appendAuditLog('update', 'ตรวจเช็คแก้ไขปัญหา', job.id, job.licensePlate, 'แก้ไขงานตรวจเช็คปัญหา');
    } else {
      updated = [job, ...jobs];
      appendAuditLog('create', 'ตรวจเช็คแก้ไขปัญหา', job.id, job.licensePlate, `เปิดใบงานตรวจเช็คอาการ: ${job.symptomReported}`);
    }
    setJobs(updated);
    saveAndSync(vehicles, appointments, checklists, updated);
  };

  const handleUpdateJobStatus = (
    jobId: string,
    status: IssueDiagnosisJob['status'],
    note?: string
  ) => {
    const actorName = currentUser?.name || 'ช่างเทคนิค';
    const updated = jobs.map((j) =>
      j.id === jobId ? appendDiagnosisStatusHistory(j, status, actorName, note) : j
    );
    setJobs(updated);
    saveAndSync(vehicles, appointments, checklists, updated);
    const target = jobs.find((j) => j.id === jobId);
    appendAuditLog(
      'update',
      'ตรวจเช็คแก้ไขปัญหา',
      jobId,
      target?.licensePlate || '',
      `อัปเดตสถานะงานซ่อมเป็น: ${status}${note ? ` (${note})` : ''}`
    );
  };

  const handleDeleteJob = (jobId: string) => {
    const target = jobs.find((j) => j.id === jobId);
    const updated = jobs.filter((j) => j.id !== jobId);
    setJobs(updated);
    saveAndSync(vehicles, appointments, checklists, updated);
    appendAuditLog(
      'delete',
      'ตรวจเช็คแก้ไขปัญหา',
      jobId,
      target ? `${target.jobNumber} (${target.licensePlate})` : jobId,
      'ลบใบงานตรวจเช็คแก้ไขปัญหา'
    );
  };

  // Addon Services Handlers
  const handleSaveAddon = (addon: AddonProduct) => {
    const exists = addons.some((a) => a.id === addon.id);
    let updated: AddonProduct[];
    if (exists) {
      updated = addons.map((a) => (a.id === addon.id ? addon : a));
      appendAuditLog('update', 'บริการเสริม & ดูแลรถ', addon.id, addon.name, 'แก้ไขบริการเสริม');
    } else {
      updated = [...addons, addon];
      appendAuditLog('create', 'บริการเสริม & ดูแลรถ', addon.id, addon.name, `เพิ่มบริการเสริมใหม่ ราคา ฿${addon.price}`);
    }
    setAddons(updated);
    saveAndSync(vehicles, appointments, checklists, jobs, updated);
  };

  const handleRequestDeleteAddon = (addon: AddonProduct) => {
    setApprovalModalState({
      isOpen: true,
      actionType: 'delete',
      title: `ยืนยันการลบบริการเสริม: ${addon.name}`,
      description: `การลบบริการเสริมนี้ต้องได้รับอนุญาตโดย Admin เท่านั้น`,
      onConfirmed: (reason, supervisor) => {
        const updated = addons.filter((a) => a.id !== addon.id);
        setAddons(updated);
        saveAndSync(vehicles, appointments, checklists, jobs, updated);
        appendAuditLog('delete', 'บริการเสริม & ดูแลรถ', addon.id, addon.name, `ลบบริการเสริม อนุมัติโดย: ${supervisor}`);
      },
    });
  };

  // CSAT Rating Handlers
  const handleSaveRating = (rating: CSATRating) => {
    const updated = [rating, ...ratings];
    setRatings(updated);
    saveAndSync(vehicles, appointments, checklists, jobs, addons, updated);
    appendAuditLog('create', 'ความพึงพอใจ & ร้องเรียน', rating.id, `${rating.licensePlate} (${rating.averageRating}★)`, `บันทึกผลการประเมิน CSAT`);
  };

  const handleUpdateComplaintStatus = (
    ratingId: string,
    status: NonNullable<CSATRating['complaintStatus']>,
    resolutionNote?: string
  ) => {
    const updated = ratings.map((r) =>
      r.id === ratingId ? { ...r, complaintStatus: status, resolutionNote } : r
    );
    setRatings(updated);
    saveAndSync(vehicles, appointments, checklists, jobs, addons, updated);
    appendAuditLog('update', 'ความพึงพอใจ & ร้องเรียน', ratingId, 'ข้อร้องเรียน', `อัปเดตสถานะข้อร้องเรียนเป็น: ${status}`);
  };

  // RBAC Matrix Handler
  const handleSavePermissionsMatrix = (newMatrix: ModulePermissions[]) => {
    setPermissionsMatrix(newMatrix);
    setLocalData('ev_permissions_matrix', newMatrix);
    appendAuditLog('update', 'กำหนดสิทธิ์พนักงาน (RBAC)', 'matrix', 'สิทธิ์ 10 โมดูล', 'อัปเดตตารางสิทธิ์การใช้งานพนักงาน');
  };

  // Settings Handler
  const handleSaveSettings = (newSettings: OrganizationSettings) => {
    setSettings(newSettings);
    saveAndSync(vehicles, appointments, checklists, jobs, addons, ratings, auditLogs, newSettings);
    appendAuditLog('update', 'ตั้งค่าระบบ & Google Sheets', 'settings', newSettings.name, 'อัปเดตการตั้งค่าองค์กรและโลโก้');
  };

  // Reset Database to Empty Initial State Handler
  const handleResetDatabaseToEmpty = () => {
    const emptySettings: OrganizationSettings = {
      name: 'EV Service Center',
      branch: '',
      phone: '',
      address: '',
      logoUrl: '',
      evWarrantyBrandSupport: [],
      googleSheetWebAppUrl: '',
      autoSyncGoogleSheets: false,
      lastSyncTime: undefined,
      backupFolderPath: 'C:/EV_Backups/Auto_Daily/',
      autoBackupEnabled: false,
      autoBackupTime: '18:00',
      lastBackupDate: undefined,
    };

    const emptyLineSettings: LineOASettings = {
      channelId: '',
      channelAccessToken: '',
      channelSecret: '',
      lineOfficialId: '',
      autoSendAppointmentReminder: false,
      autoSendInspectionCompleted: false,
      welcomeMessage: '',
      reminderLeadHours: 24,
      isConnected: false,
    };

    // Wipe all database record collections to empty arrays []
    setVehicles([]);
    setLocalData('ev_vehicles', []);

    setAppointments([]);
    setLocalData('ev_appointments', []);

    setChecklists([]);
    setLocalData('ev_checklists', []);

    setJobs([]);
    setLocalData('ev_jobs', []);

    setAddons([]);
    setLocalData('ev_addons', []);

    setRatings([]);
    setLocalData('ev_ratings', []);

    setAuditLogs([]);
    setLocalData('ev_audit_logs', []);

    setLineLogs([]);
    setLocalData('ev_line_logs', []);

    setPartsInventory([]);
    setLocalData('ev_parts_inventory', []);

    setPartClaims([]);
    setLocalData('ev_part_claims', []);

    setVehicleRecords([]);
    setLocalData('ev_vehicle_records', []);

    setMaintenanceOrders([]);
    setLocalData('ev_maintenance_orders', []);

    setStaffKpis([]);
    setLocalData('ev_staff_kpis', []);

    setPartUsageMovements([]);
    setLocalData('ev_part_usage_movements', []);

    setTechnicianJobs([]);
    setLocalData('ev_technician_jobs', []);

    setLineCsatInvites([]);
    setLocalData('ev_line_csat_invites', []);

    // Reset organization & LINE integration settings to blank defaults
    setSettings(emptySettings);
    setLocalData('ev_settings', emptySettings);

    setLineSettings(emptyLineSettings);
    setLocalData('ev_line_settings', emptyLineSettings);

    // Clear transient modal / cross-module prefill state
    setPrefilledVehicle(null);
    setPendingModalOpen(null);
    setIsMaintenanceOrderModalOpen(false);
    setMaintenanceOrderAppointment(null);
    setMaintenanceOrderVehicle(null);
    setSyncMessage(null);
  };

  // Parts Inventory Handlers
  const handleSavePart = (part: PartInventoryItem) => {
    const exists = partsInventory.some((p) => p.id === part.id);
    const updated = exists
      ? partsInventory.map((p) => (p.id === part.id ? part : p))
      : [part, ...partsInventory];
    setPartsInventory(updated);
    setLocalData('ev_parts_inventory', updated);
    appendAuditLog(
      exists ? 'update' : 'create',
      'คลังอะไหล่ & สต๊อกอะไหล่',
      part.id,
      `${part.partNumber} - ${part.name}`,
      exists ? `แก้ไขข้อมูลอะไหล่ (${part.brand} ${part.model})` : `เพิ่มอะไหล่ใหม่เข้าคลัง (${part.stockQty} ${part.unit})`
    );
  };

  const handleDeletePart = (partId: string) => {
    const target = partsInventory.find((p) => p.id === partId);
    const updated = partsInventory.filter((p) => p.id !== partId);
    setPartsInventory(updated);
    setLocalData('ev_parts_inventory', updated);
    appendAuditLog('delete', 'คลังอะไหล่ & สต๊อกอะไหล่', partId, target?.name || partId, 'ลบรายการอะไหล่ออกจากสต๊อก');
  };

  const handleAdjustPartStock = (partId: string, delta: number) => {
    const target = partsInventory.find((p) => p.id === partId);
    if (!target) return;
    const actualUsed = delta < 0 ? Math.min(target.stockQty, Math.abs(delta)) : 0;
    const newQty = Math.max(0, target.stockQty + delta);
    const updated = partsInventory.map((p) =>
      p.id === partId ? { ...p, stockQty: newQty, updatedAt: new Date().toISOString().split('T')[0] } : p
    );
    setPartsInventory(updated);
    setLocalData('ev_parts_inventory', updated);

    if (actualUsed > 0) {
      const movement: PartUsageMovement = {
        id: `pmv-${Date.now()}`,
        partId: target.id,
        partNumber: target.partNumber,
        partName: target.name,
        brand: target.brand,
        date: new Date().toISOString().split('T')[0],
        qty: actualUsed,
        unitCost: target.costPrice,
        unitPrice: target.sellingPrice,
        source: 'inventory_adjust',
        actorName: currentUser?.name || 'Staff',
      };
      const nextMovements = [movement, ...partUsageMovements];
      setPartUsageMovements(nextMovements);
      setLocalData('ev_part_usage_movements', nextMovements);
    }

    appendAuditLog(
      'update',
      'คลังอะไหล่ & สต๊อกอะไหล่',
      partId,
      target.partNumber,
      `ปรับจำนวนสต๊อก ${delta > 0 ? `+${delta}` : delta} (คงเหลือ ${newQty} ${target.unit})`
    );
  };

  const handleUpdatePartMinStock = (partId: string, nextMinStock: number) => {
    const target = partsInventory.find((p) => p.id === partId);
    if (!target) return;
    const safeMin = Math.max(0, Math.round(nextMinStock));
    const updated = partsInventory.map((p) =>
      p.id === partId
        ? { ...p, minStockAlert: safeMin, updatedAt: new Date().toISOString().split('T')[0] }
        : p
    );
    setPartsInventory(updated);
    setLocalData('ev_parts_inventory', updated);
    appendAuditLog(
      'update',
      'วิเคราะห์การใช้อะไหล่',
      partId,
      `${target.partNumber} - ${target.name}`,
      `ปรับจุดสั่งซื้อขั้นต่ำ (Min Alert) จาก ${target.minStockAlert} เป็น ${safeMin} ${target.unit}`
    );
  };

  const handleBulkUpdatePartMinStock = (
    updates: Array<{ partId: string; nextMinStock: number }>
  ) => {
    if (updates.length === 0) return;
    const map = new Map(updates.map((u) => [u.partId, Math.max(0, Math.round(u.nextMinStock))]));
    const today = new Date().toISOString().split('T')[0];
    const updated = partsInventory.map((p) =>
      map.has(p.id) ? { ...p, minStockAlert: map.get(p.id)!, updatedAt: today } : p
    );
    setPartsInventory(updated);
    setLocalData('ev_parts_inventory', updated);
    appendAuditLog(
      'update',
      'วิเคราะห์การใช้อะไหล่',
      'bulk-min-stock',
      `ปรับจุดสั่งซื้อแนะนำ ${updates.length} รายการ`,
      `ฝ่ายจัดซื้อปรับจุดสั่งซื้อขั้นต่ำตามคำแนะนำไตรมาสรวม ${updates.length} รายการ`
    );
  };

  const handleRestockPart = (partId: string, qtyToAdd: number) => {
    const safeAdd = Math.max(1, Math.round(qtyToAdd));
    handleAdjustPartStock(partId, safeAdd);
  };

  // Technician Maintenance Job Status Handlers
  const handleSaveTechnicianJob = (job: TechnicianMaintenanceJob) => {
    const exists = technicianJobs.some((j) => j.id === job.id);
    const updated = exists
      ? technicianJobs.map((j) => (j.id === job.id ? job : j))
      : [job, ...technicianJobs];
    setTechnicianJobs(updated);
    setLocalData('ev_technician_jobs', updated);
    appendAuditLog(
      exists ? 'update' : 'create',
      'สถานะงานซ่อมบำรุง (ช่างเทคนิค)',
      job.id,
      `${job.jobCode} (${job.licensePlate})`,
      exists ? `อัปเดตรายละเอียดงานซ่อม ${job.carModel}` : `เปิดใบงานซ่อมบำรุงใหม่ (${job.bayCode})`
    );
  };

  const handleTransitionTechnicianJobStatus = (
    jobId: string,
    nextStatus: TechnicianJobStatus,
    note?: string
  ) => {
    const actor = currentUser
      ? { name: currentUser.name, role: currentUser.role }
      : { name: 'ช่างเทคนิค' };
    const updated = technicianJobs.map((j) =>
      j.id === jobId ? transitionTechnicianJobStatus(j, nextStatus, actor, note) : j
    );
    setTechnicianJobs(updated);
    setLocalData('ev_technician_jobs', updated);
    const target = updated.find((j) => j.id === jobId);
    if (target) {
      appendAuditLog(
        'update',
        'สถานะงานซ่อมบำรุง (ช่างเทคนิค)',
        target.id,
        `${target.jobCode} (${target.licensePlate})`,
        `เปลี่ยนสถานะงานช่างเป็น: ${TECHNICIAN_JOB_STATUS_LABELS[nextStatus]}${note ? ` (${note})` : ''}`
      );
    }
  };

  const handleToggleTechnicianTask = (jobId: string, taskId: string) => {
    const actorName = currentUser?.name || 'ช่างเทคนิค';
    const updated = technicianJobs.map((j) =>
      j.id === jobId ? toggleTechnicianTaskStep(j, taskId, actorName) : j
    );
    setTechnicianJobs(updated);
    setLocalData('ev_technician_jobs', updated);
  };

  const handleNotifyTechnicianJobViaLine = (job: TechnicianMaintenanceJob) => {
    const statusLabel = TECHNICIAN_JOB_STATUS_LABELS[job.status];
    const log: LineNotificationLog = {
      id: `line-log-${Date.now()}`,
      timestamp: new Date().toLocaleString('th-TH', { hour12: false }),
      recipientPhone: job.phone,
      recipientName: job.customerName,
      licensePlate: job.licensePlate,
      notificationType: job.status === 'ready_for_pickup' || job.status === 'completed'
        ? 'inspection_completed'
        : 'urgent_repair_update',
      messagePreview: `🔧 อัปเดตสถานะงานซ่อม ${job.jobCode} (${job.licensePlate}): ${statusLabel}`,
      status: 'sent',
      sentBy: currentUser?.name || 'ช่างเทคนิค',
    };
    handleSendLineNotification(log);

    const updated = technicianJobs.map((j) =>
      j.id === job.id ? { ...j, customerNotifiedViaLine: true, updatedAt: new Date().toISOString() } : j
    );
    setTechnicianJobs(updated);
    setLocalData('ev_technician_jobs', updated);
  };

  const handleConsumeInventoryPartForTechJob = (partId: string, qty: number, jobCode: string) => {
    const target = partsInventory.find((p) => p.id === partId);
    if (!target) return;
    const actualUsed = Math.min(target.stockQty, Math.max(1, qty));
    const newQty = Math.max(0, target.stockQty - actualUsed);
    const updatedParts = partsInventory.map((p) =>
      p.id === partId ? { ...p, stockQty: newQty, updatedAt: new Date().toISOString().split('T')[0] } : p
    );
    setPartsInventory(updatedParts);
    setLocalData('ev_parts_inventory', updatedParts);

    if (actualUsed > 0) {
      const movement: PartUsageMovement = {
        id: `pmv-${Date.now()}`,
        partId: target.id,
        partNumber: target.partNumber,
        partName: target.name,
        brand: target.brand,
        date: new Date().toISOString().split('T')[0],
        qty: actualUsed,
        unitCost: target.costPrice,
        unitPrice: target.sellingPrice,
        source: 'technician_job',
        referenceCode: jobCode,
        actorName: currentUser?.name || 'ช่างเทคนิค',
      };
      const nextMovements = [movement, ...partUsageMovements];
      setPartUsageMovements(nextMovements);
      setLocalData('ev_part_usage_movements', nextMovements);
    }
  };

  // LINE OA CSAT Handlers
  const handleCreateLineCsatInvite = (params: {
    licensePlate: string;
    customerName: string;
    phone: string;
    carModel: string;
    appointmentId?: string;
  }): LineCSATSurveyInvite => {
    const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://evprocare.app';
    const invite = createLineCsatSurveyInvite({
      ...params,
      sentBy: currentUser?.name || 'เจ้าหน้าที่ศูนย์บริการ',
      originUrl,
    });
    const updatedInvites = [invite, ...lineCsatInvites];
    setLineCsatInvites(updatedInvites);
    setLocalData('ev_line_csat_invites', updatedInvites);

    const formatted = formatLineCsatSurveyMessage(
      invite,
      settings.name,
      lineSettings.lineOfficialId || '@evprocare'
    );
    const log: LineNotificationLog = {
      id: `line-log-${Date.now()}`,
      timestamp: new Date().toLocaleString('th-TH', { hour12: false }),
      recipientPhone: invite.phone,
      recipientName: invite.customerName,
      licensePlate: invite.licensePlate,
      notificationType: 'csat_survey_invite',
      messagePreview: formatted.title,
      status: 'sent',
      sentBy: currentUser?.name || 'เจ้าหน้าที่ศูนย์บริการ',
    };
    handleSendLineNotification(log);
    return invite;
  };

  const handleSubmitLineCsatSurvey = (rating: CSATRating, inviteId?: string) => {
    const updatedRatings = [rating, ...ratings];
    setRatings(updatedRatings);
    saveAndSync(vehicles, appointments, checklists, jobs, addons, updatedRatings);

    const matchedInviteId =
      inviteId ||
      lineCsatInvites.find((inv) => inv.token === rating.lineSurveyToken)?.id;

    if (matchedInviteId) {
      const updatedInvites = lineCsatInvites.map((inv) =>
        inv.id === matchedInviteId
          ? {
              ...inv,
              status: 'completed' as const,
              completedAt: new Date().toISOString(),
              ratingId: rating.id,
            }
          : inv
      );
      setLineCsatInvites(updatedInvites);
      setLocalData('ev_line_csat_invites', updatedInvites);
    }

    appendAuditLog(
      'create',
      'CSAT & LINE OA',
      rating.id,
      `${rating.licensePlate} (${rating.averageRating}★)`,
      `ลูกค้าส่งแบบสอบถามความพึงพอใจผ่าน LINE OA (${rating.lineDisplayName || rating.customerName})`
    );
  };

  // Parts Claims Handlers
  const handleSaveClaim = (claim: PartClaimRecord) => {
    const exists = partClaims.some((c) => c.id === claim.id);
    const updated = exists
      ? partClaims.map((c) => (c.id === claim.id ? claim : c))
      : [claim, ...partClaims];
    setPartClaims(updated);
    setLocalData('ev_part_claims', updated);
    appendAuditLog(
      exists ? 'update' : 'create',
      'ระบบเคลมอะไหล่',
      claim.id,
      `${claim.claimNumber} (${claim.licensePlate})`,
      exists ? `แก้ไขใบเคลมอะไหล่ ${claim.partName}` : `เปิดใบเคลมอะไหล่ ${claim.partName}`
    );
  };

  const handleUpdateClaimStatus = (claimId: string, status: PartClaimRecord['status']) => {
    const target = partClaims.find((c) => c.id === claimId);
    const updated = partClaims.map((c) =>
      c.id === claimId ? { ...c, status, updatedAt: new Date().toISOString().split('T')[0] } : c
    );
    setPartClaims(updated);
    setLocalData('ev_part_claims', updated);
    appendAuditLog('update', 'ระบบเคลมอะไหล่', claimId, target?.claimNumber || claimId, `อัปเดตสถานะเคลมเป็น: ${status}`);
  };

  const handleDeleteClaim = (claimId: string) => {
    const target = partClaims.find((c) => c.id === claimId);
    const updated = partClaims.filter((c) => c.id !== claimId);
    setPartClaims(updated);
    setLocalData('ev_part_claims', updated);
    appendAuditLog('delete', 'ระบบเคลมอะไหล่', claimId, target?.claimNumber || claimId, 'ลบรายการใบเคลมอะไหล่');
  };

  // Vehicle Maintenance & Part Replacement Record Handlers
  const handleSaveVehicleRecord = (rec: VehicleMaintenanceRecord, deductStockPartId?: string) => {
    const updated = [rec, ...vehicleRecords];
    setVehicleRecords(updated);
    setLocalData('ev_vehicle_records', updated);

    // Optionally deduct stock from partsInventory
    if (deductStockPartId) {
      const part = partsInventory.find((p) => p.id === deductStockPartId);
      if (part) {
        const nextQty = Math.max(0, part.stockQty - (rec.qty || 1));
        const updatedParts = partsInventory.map((p) =>
          p.id === deductStockPartId
            ? { ...p, stockQty: nextQty, updatedAt: new Date().toISOString().split('T')[0] }
            : p
        );
        setPartsInventory(updatedParts);
        setLocalData('ev_parts_inventory', updatedParts);
      }
    }

    // Also update vehicle mileage & next service schedule if provided
    const targetVeh = vehicles.find((v) => v.id === rec.vehicleId);
    if (targetVeh) {
      const updatedVehicle: Vehicle = {
        ...targetVeh,
        currentMileageKm: Math.max(targetVeh.currentMileageKm, rec.mileageKm),
        nextServiceDueDate: rec.nextDueDate || targetVeh.nextServiceDueDate,
        nextServiceDueMileageKm: rec.nextDueMileageKm || targetVeh.nextServiceDueMileageKm,
        updatedAt: new Date().toISOString(),
      };
      const updatedVehicles = vehicles.map((v) => (v.id === targetVeh.id ? updatedVehicle : v));
      setVehicles(updatedVehicles);
      setLocalData('ev_vehicles', updatedVehicles);
    }

    appendAuditLog(
      'create',
      'ฐานข้อมูลรถยนต์ลูกค้า',
      rec.id,
      `${rec.licensePlate} - ${rec.title}`,
      rec.recordType === 'maintenance' ? 'บันทึกประวัติซ่อมบำรุงรถลูกค้า' : 'บันทึกประวัติเปลี่ยนอะไหล่รถลูกค้า'
    );
  };

  const handleDeleteVehicleRecord = (recordId: string) => {
    const target = vehicleRecords.find((r) => r.id === recordId);
    const updated = vehicleRecords.filter((r) => r.id !== recordId);
    setVehicleRecords(updated);
    setLocalData('ev_vehicle_records', updated);
    appendAuditLog('delete', 'ฐานข้อมูลรถยนต์ลูกค้า', recordId, target?.title || recordId, 'ลบประวัติซ่อมบำรุง/เปลี่ยนอะไหล่');
  };

  // Standalone LINE OA Customer CSAT Survey Route (?csat_survey=<token>)
  if (standaloneSurveyToken) {
    const matchedInvite =
      lineCsatInvites.find((inv) => inv.token === standaloneSurveyToken) || null;
    return (
      <div className={theme === 'light' ? 'light' : ''}>
        <LineCsatCustomerSurvey
          mode="standalone"
          invite={matchedInvite}
          token={standaloneSurveyToken}
          csatCriteria={csatCriteria}
          vehicles={vehicles}
          settings={settings}
          lineSettings={lineSettings}
          onSubmitSurvey={handleSubmitLineCsatSurvey}
          onClose={() => {
            setStandaloneSurveyToken(null);
            if (typeof window !== 'undefined') {
              const url = new URL(window.location.href);
              url.searchParams.delete('csat_survey');
              window.history.replaceState({}, '', url.toString());
            }
          }}
        />
      </div>
    );
  }

  // If not logged in, render strict login modal
  if (!currentUser) {
    return (
      <LoginModal
        onLogin={handleLogin}
        onRegisterUser={handleRegisterUser}
        allUsers={allUsers}
        orgName={settings.name}
        settings={settings}
      />
    );
  }

  const currentModuleContent = moduleContents.find((m) => m.moduleId === currentTab);

  return (
    <div
      className={`h-screen overflow-hidden bg-zinc-950 text-zinc-100 flex flex-col font-sans selection:bg-emerald-500/30 selection:text-emerald-200 ${
        theme === 'light' ? 'light' : ''
      }`}
    >
      {/* Fixed Top Navigation Bar with Sun/Moon theme toggle and Quick Actions */}
      <Navbar
        currentUser={currentUser}
        onLogout={handleLogout}
        onSwitchUser={handleSwitchUser}
        allUsers={allUsers}
        settings={settings}
        isSyncing={isSyncing}
        onManualSync={handleManualSync}
        syncMessage={syncMessage}
        onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        currentTab={currentTab}
        onNavigateTab={setCurrentTab}
        onQuickActionModal={handleQuickNavigateAndOpen}
        onOpenMaintenanceOrder={() => handleOpenMaintenanceOrder(null, null)}
        onOpenMonthlyReport={() => setIsMonthlyReportOpen(true)}
      />

      <div className="flex-1 flex overflow-hidden relative">
        {/* Module Navigation Sidebar with RBAC visibility */}
        <Sidebar
          currentTab={currentTab}
          onSelectTab={setCurrentTab}
          userRole={currentUser.role}
          permissionsMatrix={permissionsMatrix}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
          moduleContents={moduleContents}
        />

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-zinc-950">
          <div className="max-w-7xl mx-auto space-y-6">
            {currentTab === 'dashboard' && (
              <DashboardView
                vehicles={vehicles}
                appointments={appointments}
                checklists={checklists}
                jobs={jobs}
                addons={addons}
                ratings={ratings}
                partsInventory={partsInventory}
                partClaims={partClaims}
                vehicleRecords={vehicleRecords}
                onNavigateTab={setCurrentTab}
                onQuickActionModal={handleQuickNavigateAndOpen}
                onOpenMaintenanceOrder={handleOpenMaintenanceOrder}
                onUpdateAppointmentStatus={handleUpdateAppointmentStatus}
                onUpdateJobStatus={handleUpdateJobStatus}
                onBookAppointmentForCar={handleBookAppointmentForCar}
                onOpenChecklistForCar={handleOpenChecklistForCar}
                settings={settings}
                currentUser={currentUser}
                theme={theme}
              />
            )}

            {currentTab === 'vehicle_db' && (
              <VehicleDatabaseView
                vehicles={vehicles}
                onSaveVehicle={handleSaveVehicle}
                onRequestDeleteVehicle={handleRequestDeleteVehicle}
                onRequestEditVehicle={handleRequestEditVehicle}
                onBookAppointmentForCar={handleBookAppointmentForCar}
                onOpenChecklistForCar={handleOpenChecklistForCar}
                currentUser={currentUser}
                permissionsMatrix={permissionsMatrix}
                appointments={appointments}
                checklists={checklists}
                ratings={ratings}
                supportedBrands={supportedBrands}
                jobs={jobs}
                vehicleRecords={vehicleRecords}
                onSaveVehicleRecord={handleSaveVehicleRecord}
                onDeleteVehicleRecord={handleDeleteVehicleRecord}
                partClaims={partClaims}
                partsInventory={partsInventory}
                onSaveClaim={handleSaveClaim}
              />
            )}

            {currentTab === 'appointments' && (
              <AppointmentCalendarView
                appointments={appointments}
                vehicles={vehicles}
                addons={addons}
                partsInventory={partsInventory}
                onSaveAppointment={handleSaveAppointment}
                onSaveVehicle={handleSaveVehicle}
                onUpdateStatus={handleUpdateAppointmentStatus}
                currentUser={currentUser}
                permissionsMatrix={permissionsMatrix}
                prefilledVehicle={prefilledVehicle}
                onClearPrefilledVehicle={() => setPrefilledVehicle(null)}
                supportedBrands={supportedBrands}
                autoOpenModalNonce={
                  pendingModalOpen?.target === 'appointments' ? pendingModalOpen.nonce : null
                }
                onConsumeAutoOpenModal={() => setPendingModalOpen(null)}
                onOpenMaintenanceOrder={(app) => handleOpenMaintenanceOrder(app, null)}
              />
            )}

            {currentTab === 'line_notifications' && (
              <LineNotificationView
                appointments={appointments}
                vehicles={vehicles}
                lineSettings={lineSettings}
                onSaveLineSettings={handleSaveLineSettings}
                notificationLogs={lineLogs}
                onAddNotificationLog={handleSendLineNotification}
                currentUser={currentUser}
                permissionsMatrix={permissionsMatrix}
                onCreateLineCsatInvite={handleCreateLineCsatInvite}
                onOpenLineSurveyModal={(invite) =>
                  setLineCsatModalState({ isOpen: true, invite: invite || null })
                }
              />
            )}

            {currentTab === 'ev_checklist' && (
              <EVChecklistView
                checklists={checklists}
                vehicles={vehicles}
                onSaveChecklist={handleSaveChecklist}
                currentUser={currentUser}
                permissionsMatrix={permissionsMatrix}
                prefilledVehicle={prefilledVehicle}
                inspectionStandards={inspectionStandards}
                onSaveInspectionStandards={handleSaveInspectionStandards}
                settings={settings}
                supportedBrands={supportedBrands}
                autoOpenModalNonce={
                  pendingModalOpen?.target === 'ev_checklist' ? pendingModalOpen.nonce : null
                }
                onConsumeAutoOpenModal={() => setPendingModalOpen(null)}
              />
            )}

            {currentTab === 'issue_diagnosis' && (
              <IssueDiagnosisView
                jobs={jobs}
                vehicles={vehicles}
                supportedBrands={supportedBrands}
                partsInventory={partsInventory}
                allUsers={allUsers}
                settings={settings}
                onSaveJob={handleSaveJob}
                onUpdateJobStatus={handleUpdateJobStatus}
                onDeleteJob={handleDeleteJob}
                currentUser={currentUser}
                permissionsMatrix={permissionsMatrix}
                autoOpenModalNonce={
                  pendingModalOpen?.target === 'issue_diagnosis' ? pendingModalOpen.nonce : null
                }
                onConsumeAutoOpenModal={() => setPendingModalOpen(null)}
              />
            )}

            {currentTab === 'technician_status' && (
              <TechnicianMaintenanceView
                jobs={technicianJobs}
                vehicles={vehicles}
                appointments={appointments}
                partsInventory={partsInventory}
                allUsers={allUsers}
                currentUser={currentUser}
                permissionsMatrix={permissionsMatrix}
                onSaveJob={handleSaveTechnicianJob}
                onTransitionStatus={handleTransitionTechnicianJobStatus}
                onToggleTask={handleToggleTechnicianTask}
                onNotifyCustomerViaLine={handleNotifyTechnicianJobViaLine}
                onConsumeInventoryPart={handleConsumeInventoryPartForTechJob}
              />
            )}

            {currentTab === 'parts_inventory' && (
              <PartsInventoryView
                parts={partsInventory}
                onSavePart={handleSavePart}
                onDeletePart={handleDeletePart}
                onAdjustStock={handleAdjustPartStock}
                currentUser={currentUser}
                permissionsMatrix={permissionsMatrix}
                supportedBrands={supportedBrands}
                vehicleRecords={vehicleRecords}
                maintenanceOrders={maintenanceOrders}
                jobs={jobs}
                partUsageMovements={partUsageMovements}
                theme={theme}
              />
            )}

            {currentTab === 'part_usage_analysis' && (
              <PartUsageAnalysisView
                parts={partsInventory}
                vehicleRecords={vehicleRecords}
                maintenanceOrders={maintenanceOrders}
                jobs={jobs}
                partUsageMovements={partUsageMovements}
                supportedBrands={supportedBrands}
                currentUser={currentUser}
                permissionsMatrix={permissionsMatrix}
                onUpdatePartMinStock={handleUpdatePartMinStock}
                onBulkUpdatePartMinStock={handleBulkUpdatePartMinStock}
                onRestockPart={handleRestockPart}
                theme={theme}
              />
            )}

            {currentTab === 'parts_claims' && (
              <PartsClaimView
                claims={partClaims}
                vehicles={vehicles}
                partsInventory={partsInventory}
                onSaveClaim={handleSaveClaim}
                onUpdateClaimStatus={handleUpdateClaimStatus}
                onDeleteClaim={handleDeleteClaim}
                currentUser={currentUser}
                permissionsMatrix={permissionsMatrix}
                settings={settings}
                supportedBrands={supportedBrands}
                autoOpenModalNonce={
                  pendingModalOpen?.target === 'parts_claims' ? pendingModalOpen.nonce : null
                }
                onConsumeAutoOpenModal={() => setPendingModalOpen(null)}
              />
            )}

            {currentTab === 'addon_services' && (
              <AddonServicesView
                addons={addons}
                onSaveAddon={handleSaveAddon}
                onRequestDeleteAddon={handleRequestDeleteAddon}
                currentUser={currentUser}
                permissionsMatrix={permissionsMatrix}
              />
            )}

            {currentTab === 'daily_report' && (
              <ReportDailySummaryView
                appointments={appointments}
                vehicles={vehicles}
                checklists={checklists}
                ratings={ratings}
                settings={settings}
                currentUser={currentUser}
                moduleContent={currentModuleContent}
              />
            )}

            {currentTab === 'csat' && (
              <CSATView
                ratings={ratings}
                vehicles={vehicles}
                onSaveRating={handleSaveRating}
                onUpdateComplaintStatus={handleUpdateComplaintStatus}
                currentUser={currentUser}
                permissionsMatrix={permissionsMatrix}
                csatCriteria={csatCriteria}
                onSaveCsatCriteria={handleSaveCsatCriteria}
                lineCsatInvites={lineCsatInvites}
                lineSettings={lineSettings}
                appointments={appointments}
                onCreateLineCsatInvite={handleCreateLineCsatInvite}
                onOpenLineSurveyModal={(invite) =>
                  setLineCsatModalState({ isOpen: true, invite: invite || null })
                }
              />
            )}

            {currentTab === 'staff_kpi' && (
              <StaffKPIView
                allUsers={allUsers}
                currentUser={currentUser}
                permissionsMatrix={permissionsMatrix}
                staffKpis={staffKpis}
                onSaveStaffKpi={handleSaveStaffKpi}
                appointments={appointments}
                checklists={checklists}
                jobs={jobs}
                maintenanceOrders={maintenanceOrders}
                technicianJobs={technicianJobs}
                vehicleRecords={vehicleRecords}
                partClaims={partClaims}
                ratings={ratings}
                auditLogs={auditLogs}
                settings={settings}
                theme={theme}
              />
            )}

            {currentTab === 'audit_log' && (
              <AuditLogView logs={auditLogs} currentUser={currentUser} users={allUsers} />
            )}

            {currentTab === 'permissions_mgr' && (
              <PermissionsManagerView
                permissionsMatrix={permissionsMatrix}
                onSaveMatrix={handleSavePermissionsMatrix}
                currentUser={currentUser}
                allUsers={allUsers}
                onUpdateUserRole={handleUpdateUserRole}
                onEditUser={handleEditUser}
                onDeleteUser={handleDeleteUser}
                supportedBrands={supportedBrands}
                onSaveSupportedBrands={handleSaveSupportedBrands}
                moduleContents={moduleContents}
                onSaveModuleContents={handleSaveModuleContents}
                inspectionStandards={inspectionStandards}
                onSaveInspectionStandards={handleSaveInspectionStandards}
              />
            )}

            {currentTab === 'settings' && (
              <SettingsView
                settings={settings}
                onSaveSettings={handleSaveSettings}
                onResetDatabaseToEmpty={handleResetDatabaseToEmpty}
                onFullSyncGoogleSheets={handleManualSync}
                isSyncing={isSyncing}
                currentUser={currentUser}
                vehicles={vehicles}
                appointments={appointments}
                allUsers={allUsers}
                addons={addons}
                checklists={checklists}
                jobs={jobs}
                ratings={ratings}
                auditLogs={auditLogs}
                onImportData={handleImportExcelData}
              />
            )}
          </div>
        </main>
      </div>

      {/* Admin Supervisor Authorization Modal */}
      <AdminApprovalModal
        isOpen={approvalModalState.isOpen}
        onClose={() => setApprovalModalState((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={approvalModalState.onConfirmed}
        actionType={approvalModalState.actionType}
        title={approvalModalState.title}
        description={approvalModalState.description}
        currentUser={currentUser}
      />

      {/* Maintenance Service Order System Modal (เปิดใบซ่อมบำรุงเช็คระยะ + ตัวอย่าง + ปริ้น) */}
      <MaintenanceOrderModal
        isOpen={isMaintenanceOrderModalOpen}
        onClose={() => {
          setIsMaintenanceOrderModalOpen(false);
          setMaintenanceOrderAppointment(null);
          setMaintenanceOrderVehicle(null);
        }}
        orders={maintenanceOrders}
        onSaveOrder={handleSaveMaintenanceOrder}
        vehicles={vehicles}
        partsInventory={partsInventory}
        settings={settings}
        currentUser={currentUser}
        initialAppointment={maintenanceOrderAppointment}
        initialVehicle={maintenanceOrderVehicle}
      />

      {/* Printable Monthly Performance Report PDF Modal (Accessible from Fixed Header) */}
      <MonthlyReportModal
        isOpen={isMonthlyReportOpen}
        onClose={() => setIsMonthlyReportOpen(false)}
        appointments={appointments}
        jobs={jobs}
        vehicleRecords={vehicleRecords}
        ratings={ratings}
        partClaims={partClaims}
        vehicles={vehicles}
        settings={settings}
        currentUser={currentUser}
      />

      {/* Interactive Customer LINE OA CSAT Survey Modal */}
      {lineCsatModalState.isOpen && (
        <LineCsatCustomerSurvey
          mode="modal"
          invite={lineCsatModalState.invite}
          csatCriteria={csatCriteria}
          vehicles={vehicles}
          settings={settings}
          lineSettings={lineSettings}
          onSubmitSurvey={handleSubmitLineCsatSurvey}
          onClose={() => setLineCsatModalState({ isOpen: false, invite: null })}
        />
      )}
    </div>
  );
}
