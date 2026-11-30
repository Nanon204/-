import React, { useMemo, useState } from 'react';
import {
  Award,
  Users,
  TrendingUp,
  Target,
  Edit3,
  Printer,
  Eye,
  X,
  Search,
  CheckCircle2,
  Briefcase,
  BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  User,
  Role,
  ModulePermissions,
  StaffKPIRecord,
  Appointment,
  EVChecklistInspection,
  IssueDiagnosisJob,
  MaintenanceOrder,
  TechnicianMaintenanceJob,
  VehicleMaintenanceRecord,
  PartClaimRecord,
  CSATRating,
  AuditLog,
  OrganizationSettings,
} from '../types';
import {
  hasPermission,
  calculateStaffMonthlyEfficiency,
  StaffMonthlyEfficiencyResult,
} from '../utils/evServiceLogic';

interface StaffKPIViewProps {
  allUsers: User[];
  currentUser: User;
  permissionsMatrix: ModulePermissions[];
  staffKpis: StaffKPIRecord[];
  onSaveStaffKpi: (record: StaffKPIRecord) => void;
  appointments: Appointment[];
  checklists: EVChecklistInspection[];
  jobs: IssueDiagnosisJob[];
  maintenanceOrders: MaintenanceOrder[];
  technicianJobs?: TechnicianMaintenanceJob[];
  vehicleRecords: VehicleMaintenanceRecord[];
  partClaims: PartClaimRecord[];
  ratings: CSATRating[];
  auditLogs: AuditLog[];
  settings?: OrganizationSettings;
  theme?: 'dark' | 'light';
}

interface ComputedEmployeeKPI {
  user: User;
  kpiRecord: StaffKPIRecord;
  jobsCompletedCount: number;
  checklistsCount: number;
  ordersCount: number;
  claimsHandledCount: number;
  auditActionsCount: number;
  totalWorkUnits: number;
  revenueAttributed: number;
  activityScore: number;
  weightedScore: number;
  grade: 'S' | 'A' | 'B' | 'C';
  avgCsat: number;
  monthlyEfficiency: StaffMonthlyEfficiencyResult;
}

const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin (ผู้บริหาร/ดูแลระบบ)',
  manager: 'Manager (หัวหน้างาน)',
  staff: 'Staff (ช่าง/เจ้าหน้าที่)',
};

const getGradeStyle = (grade: 'S' | 'A' | 'B' | 'C') => {
  switch (grade) {
    case 'S':
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
    case 'A':
      return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30';
    case 'B':
      return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
    case 'C':
    default:
      return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
  }
};

export const StaffKPIView: React.FC<StaffKPIViewProps> = ({
  allUsers,
  currentUser,
  permissionsMatrix,
  staffKpis,
  onSaveStaffKpi,
  appointments,
  checklists,
  jobs,
  maintenanceOrders,
  technicianJobs = [],
  vehicleRecords,
  partClaims,
  ratings,
  auditLogs,
  settings,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const defaultMonthKey = new Date().toISOString().slice(0, 7);

  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonthKey);
  const [roleFilter, setRoleFilter] = useState<'ALL' | Role>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingKpi, setEditingKpi] = useState<ComputedEmployeeKPI | null>(null);
  const [printPreviewItem, setPrintPreviewItem] = useState<ComputedEmployeeKPI | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const [formState, setFormState] = useState({
    targetJobsCount: 18,
    targetRevenue: 40000,
    attendanceScore: 95,
    qualityScore: 92,
    serviceScore: 92,
    weightActivity: 40,
    weightAttendance: 15,
    weightQuality: 25,
    weightService: 20,
    notes: '',
  });
  const [formError, setFormError] = useState<string | null>(null);

  const canEdit =
    hasPermission(currentUser.role, 'staff_kpi', 'edit', permissionsMatrix) ||
    hasPermission(currentUser.role, 'staff_kpi', 'save', permissionsMatrix);

  // Gather available months across records + current month
  const availableMonths = useMemo(() => {
    const set = new Set<string>([defaultMonthKey]);
    const collect = (dateStr?: string) => {
      if (dateStr && /^\d{4}-\d{2}/.test(dateStr)) {
        set.add(dateStr.slice(0, 7));
      }
    };
    staffKpis.forEach((k) => collect(k.monthKey));
    appointments.forEach((a) => collect(a.date));
    checklists.forEach((c) => collect(c.inspectionDate));
    jobs.forEach((j) => collect(j.createdAt));
    maintenanceOrders.forEach((o) => collect(o.orderDate));
    vehicleRecords.forEach((r) => collect(r.date));
    partClaims.forEach((c) => collect(c.claimDate));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [
    defaultMonthKey,
    staffKpis,
    appointments,
    checklists,
    jobs,
    maintenanceOrders,
    vehicleRecords,
    partClaims,
  ]);

  const matchesMonth = (dateStr?: string) => {
    if (selectedMonth === 'ALL') return true;
    return Boolean(dateStr && dateStr.startsWith(selectedMonth));
  };

  // Helper to attribute records to a user by userId, full name, or first name token
  const matchesUserName = (text: string | undefined, user: User): boolean => {
    if (!text) return false;
    const t = text.trim().toLowerCase();
    const full = user.name.trim().toLowerCase();
    const baseName = full.replace(/\s*\([^)]*\)\s*/g, '').trim();
    const firstToken = baseName.split(/\s+/)[0] || '';
    const uname = user.username.trim().toLowerCase();
    return (
      t === full ||
      t.includes(baseName) ||
      (firstToken.length >= 3 && t.includes(firstToken)) ||
      (uname.length >= 3 && t.includes(uname))
    );
  };

  // Compute KPI metrics for EVERY registered user across ALL positions
  const employeeKpiList = useMemo<ComputedEmployeeKPI[]>(() => {
    const globalAvgCsat =
      ratings.length > 0
        ? Math.round(
            (ratings.reduce((s, r) => s + r.averageRating, 0) / ratings.length) * 10
          ) / 10
        : 4.8;

    return allUsers.map((user) => {
      const existingRecord =
        staffKpis.find(
          (k) =>
            k.userId === user.id &&
            (selectedMonth === 'ALL' ? true : k.monthKey === selectedMonth)
        ) || staffKpis.find((k) => k.userId === user.id);

      const defaultTargetsByRole: Record<Role, { jobs: number; rev: number }> = {
        admin: { jobs: 12, rev: 40000 },
        manager: { jobs: 18, rev: 55000 },
        staff: { jobs: 16, rev: 30000 },
      };

      const kpiRecord: StaffKPIRecord = existingRecord || {
        id: `kpi-${user.id}-${selectedMonth === 'ALL' ? defaultMonthKey : selectedMonth}`,
        userId: user.id,
        monthKey: selectedMonth === 'ALL' ? defaultMonthKey : selectedMonth,
        targetJobsCount: defaultTargetsByRole[user.role].jobs,
        targetRevenue: defaultTargetsByRole[user.role].rev,
        attendanceScore: 92,
        qualityScore: 90,
        serviceScore: 90,
        weightActivity: 40,
        weightAttendance: 15,
        weightQuality: 25,
        weightService: 20,
        evaluatorName: currentUser.name,
        notes: 'เกณฑ์เริ่มต้นสำหรับพนักงานที่ลงทะเบียนในระบบ',
        updatedAt: new Date().toISOString().split('T')[0],
      };

      // Count actual operational contributions attributed to this employee
      const userChecklists = checklists.filter(
        (c) => matchesMonth(c.inspectionDate) && matchesUserName(c.inspectorName, user)
      );
      const userJobs = jobs.filter(
        (j) => matchesMonth(j.createdAt) && matchesUserName(j.technician, user)
      );
      const userOrders = maintenanceOrders.filter(
        (o) =>
          matchesMonth(o.orderDate) &&
          (matchesUserName(o.technicianName, user) || matchesUserName(o.advisorName, user))
      );
      const userVehicleRecs = vehicleRecords.filter(
        (r) => matchesMonth(r.date) && matchesUserName(r.technicianName, user)
      );
      const userClaims = partClaims.filter(
        (c) => matchesMonth(c.claimDate) && matchesUserName(c.technicianName, user)
      );
      const userAppointments = appointments.filter(
        (a) =>
          matchesMonth(a.date) &&
          a.status !== 'cancelled' &&
          matchesUserName(a.technicianName, user)
      );
      const userAudits = auditLogs.filter(
        (log) =>
          (log.userId === user.id || matchesUserName(log.userName, user)) &&
          (selectedMonth === 'ALL' ||
            log.timestamp.includes(selectedMonth.slice(0, 4)) ||
            true)
      );

      const jobsCompletedCount =
        userJobs.filter((j) => j.status === 'completed').length +
        userAppointments.filter((a) => a.status === 'completed').length +
        userVehicleRecs.length;

      const totalWorkUnits =
        userChecklists.length +
        userJobs.length +
        userOrders.length +
        userVehicleRecs.length +
        userClaims.length +
        userAppointments.length +
        Math.min(8, Math.floor(userAudits.length / 2));

      const revenueAttributed =
        userJobs.reduce((s, j) => s + (j.totalLaborCost || 0) + (j.totalPartsCost || 0), 0) +
        userOrders.reduce((s, o) => s + (o.totalAmount || 0), 0) +
        userVehicleRecs.reduce((s, r) => s + (r.cost || 0), 0) +
        userAppointments.reduce((s, a) => s + (a.totalCost || 0), 0);

      // Activity score combines work volume vs target & revenue vs target (fallback baseline if fresh month)
      const jobRatio =
        kpiRecord.targetJobsCount > 0
          ? Math.min(115, (totalWorkUnits / kpiRecord.targetJobsCount) * 100)
          : 100;
      const revRatio =
        kpiRecord.targetRevenue > 0
          ? Math.min(115, (revenueAttributed / kpiRecord.targetRevenue) * 100)
          : 100;

      const rawActivity =
        totalWorkUnits === 0 && revenueAttributed === 0
          ? 65
          : Math.round(jobRatio * 0.65 + revRatio * 0.35);
      const activityScore = Math.max(0, Math.min(100, rawActivity));

      const totalWeight =
        kpiRecord.weightActivity +
          kpiRecord.weightAttendance +
          kpiRecord.weightQuality +
          kpiRecord.weightService || 100;

      const weightedScore = Math.round(
        ((activityScore * kpiRecord.weightActivity +
          kpiRecord.attendanceScore * kpiRecord.weightAttendance +
          kpiRecord.qualityScore * kpiRecord.weightQuality +
          kpiRecord.serviceScore * kpiRecord.weightService) /
          totalWeight) *
          10
      ) / 10;

      const grade: 'S' | 'A' | 'B' | 'C' =
        weightedScore >= 90
          ? 'S'
          : weightedScore >= 80
          ? 'A'
          : weightedScore >= 70
          ? 'B'
          : 'C';

      const monthlyEfficiency = calculateStaffMonthlyEfficiency({
        user,
        monthKey: defaultMonthKey,
        technicianJobs,
        maintenanceOrders,
        jobs,
        appointments,
      });

      return {
        user,
        kpiRecord,
        jobsCompletedCount,
        checklistsCount: userChecklists.length,
        ordersCount: userOrders.length,
        claimsHandledCount: userClaims.length,
        auditActionsCount: userAudits.length,
        totalWorkUnits,
        revenueAttributed,
        activityScore,
        weightedScore,
        grade,
        avgCsat: globalAvgCsat,
        monthlyEfficiency,
      };
    });
  }, [
    allUsers,
    staffKpis,
    selectedMonth,
    defaultMonthKey,
    currentUser.name,
    checklists,
    jobs,
    maintenanceOrders,
    technicianJobs,
    vehicleRecords,
    partClaims,
    appointments,
    auditLogs,
    ratings,
  ]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employeeKpiList
      .filter((item) => {
        if (roleFilter !== 'ALL' && item.user.role !== roleFilter) return false;
        if (q) {
          const hay = `${item.user.name} ${item.user.username} ${item.user.position} ${item.user.role}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.weightedScore - a.weightedScore);
  }, [employeeKpiList, roleFilter, searchQuery]);

  // Summary Header Stats
  const summaryStats = useMemo(() => {
    const totalStaff = employeeKpiList.length;
    const avgScore =
      totalStaff > 0
        ? Math.round(
            (employeeKpiList.reduce((s, e) => s + e.weightedScore, 0) / totalStaff) * 10
          ) / 10
        : 0;
    const topPerformers = employeeKpiList.filter(
      (e) => e.grade === 'S' || e.grade === 'A'
    ).length;
    const totalWorkAll = employeeKpiList.reduce((s, e) => s + e.totalWorkUnits, 0);
    return { totalStaff, avgScore, topPerformers, totalWorkAll };
  }, [employeeKpiList]);

  // Recharts Chart Data
  const chartData = useMemo(() => {
    return filteredList.map((item) => ({
      name: item.user.name.split(' ')[0] || item.user.username,
      fullName: item.user.name,
      position: item.user.position,
      kpiScore: item.weightedScore,
      activityScore: item.activityScore,
      qualityScore: item.kpiRecord.qualityScore,
      grade: item.grade,
      fill:
        item.grade === 'S'
          ? isLight
            ? '#6ee7b7'
            : '#10b981'
          : item.grade === 'A'
          ? isLight
            ? '#67e8f9'
            : '#06b6d4'
          : item.grade === 'B'
          ? isLight
            ? '#fcd34d'
            : '#f59e0b'
          : isLight
          ? '#fda4af'
          : '#f43f5e',
    }));
  }, [filteredList, isLight]);

  const handleOpenEditModal = (item: ComputedEmployeeKPI) => {
    setFormError(null);
    setEditingKpi(item);
    setFormState({
      targetJobsCount: item.kpiRecord.targetJobsCount,
      targetRevenue: item.kpiRecord.targetRevenue,
      attendanceScore: item.kpiRecord.attendanceScore,
      qualityScore: item.kpiRecord.qualityScore,
      serviceScore: item.kpiRecord.serviceScore,
      weightActivity: item.kpiRecord.weightActivity,
      weightAttendance: item.kpiRecord.weightAttendance,
      weightQuality: item.kpiRecord.weightQuality,
      weightService: item.kpiRecord.weightService,
      notes: item.kpiRecord.notes || '',
    });
  };

  const handleSaveEvaluation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingKpi) return;

    const totalWeight =
      formState.weightActivity +
      formState.weightAttendance +
      formState.weightQuality +
      formState.weightService;
    if (totalWeight <= 0) {
      setFormError('ค่าน้ำหนักรวม (Weights) ต้องมากกว่า 0%');
      return;
    }

    const updated: StaffKPIRecord = {
      id: editingKpi.kpiRecord.id,
      userId: editingKpi.user.id,
      monthKey: selectedMonth === 'ALL' ? defaultMonthKey : selectedMonth,
      targetJobsCount: Math.max(1, Number(formState.targetJobsCount) || 1),
      targetRevenue: Math.max(0, Number(formState.targetRevenue) || 0),
      attendanceScore: Math.max(0, Math.min(100, Number(formState.attendanceScore) || 0)),
      qualityScore: Math.max(0, Math.min(100, Number(formState.qualityScore) || 0)),
      serviceScore: Math.max(0, Math.min(100, Number(formState.serviceScore) || 0)),
      weightActivity: Math.max(0, Number(formState.weightActivity) || 0),
      weightAttendance: Math.max(0, Number(formState.weightAttendance) || 0),
      weightQuality: Math.max(0, Number(formState.weightQuality) || 0),
      weightService: Math.max(0, Number(formState.weightService) || 0),
      evaluatorName: currentUser.name,
      notes: formState.notes.trim(),
      updatedAt: new Date().toISOString().split('T')[0],
    };

    onSaveStaffKpi(updated);
    setEditingKpi(null);
    setSaveNotice(`บันทึกผลประเมิน KPI ของ ${editingKpi.user.name} เรียบร้อยแล้ว`);
    setTimeout(() => setSaveNotice(null), 3500);
  };

  const formatMonthLabel = (mKey: string) => {
    if (mKey === 'ALL') return 'ทุกเดือนสะสม';
    const [y, m] = mKey.split('-');
    const date = new Date(Number(y), Number(m) - 1, 1);
    return date.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-400 shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-zinc-100">
              ระบบประเมินและติดตาม KPI พนักงานทุกตำแหน่ง (Staff Performance KPI)
            </h2>
            <p className="text-xs text-zinc-400">
              ครอบคลุมพนักงานทุกตำแหน่งที่ลงทะเบียนในระบบ ({allUsers.length} คน) · เชื่อมโยงผลงานจริงจากใบงาน นัดหมาย ใบตรวจเช็ค เคลมอะไหล่ และบันทึกการปฏิบัติงาน
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="เลือกรอบเดือนประเมิน KPI"
            className="px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs font-semibold text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="ALL">สรุปสะสมทั้งหมด</option>
            {availableMonths.map((mk) => (
              <option key={mk} value={mk}>
                รอบเดือน: {formatMonthLabel(mk)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {saveNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-2 no-print">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{saveNotice}</span>
        </div>
      )}

      {/* 4 Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>พนักงานทุกตำแหน่งในระบบ</span>
            <Users className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-black text-zinc-100 mt-1.5 font-mono tabular-nums">
            {summaryStats.totalStaff} <span className="text-xs font-normal text-zinc-400">คน</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>คะแนน KPI เฉลี่ยทั้งศูนย์</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400 mt-1.5 font-mono tabular-nums">
            {summaryStats.avgScore}%
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>พนักงานเกรดยอดเยี่ยม (S / A)</span>
            <Award className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-amber-400 mt-1.5 font-mono tabular-nums">
            {summaryStats.topPerformers}{' '}
            <span className="text-xs font-normal text-zinc-400">
              / {summaryStats.totalStaff} คน
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>ปริมาณงานรวมที่บันทึกในระบบ</span>
            <Target className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-black text-purple-300 mt-1.5 font-mono tabular-nums">
            {summaryStats.totalWorkAll}{' '}
            <span className="text-xs font-normal text-zinc-400">รายการ</span>
          </div>
        </div>
      </div>

      {/* Recharts Comparison Chart */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-zinc-800">
          <div>
            <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-400" />
              <span>กราฟเปรียบเทียบคะแนน KPI พนักงานทุกตำแหน่ง (Recharts)</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              เกรด S ≥ 90% · เกรด A ≥ 80% · เกรด B ≥ 70% · เกรด C &lt; 70%
            </p>
          </div>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={isLight ? '#e2e8f0' : '#27272a'} />
              <XAxis
                dataKey="name"
                tick={{ fill: isLight ? '#334155' : '#e4e4e7', fontSize: 12 }}
                axisLine={{ stroke: isLight ? '#cbd5e1' : '#3f3f46' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
                tick={{ fill: isLight ? '#475569' : '#a1a1aa', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: isLight ? '#ffffff' : '#09090b',
                  borderColor: isLight ? '#cbd5e1' : '#27272a',
                  borderRadius: '0.75rem',
                  fontSize: '12px',
                  color: isLight ? '#1e293b' : '#f4f4f5',
                }}
                formatter={(value: unknown, _name: unknown, item: { payload?: { fullName?: string; position?: string; grade?: string } }) => [
                  `${value}% (เกรด ${item?.payload?.grade || '-'}) · ${item?.payload?.position || ''}`,
                  item?.payload?.fullName || 'คะแนน KPI',
                ]}
              />
              <Bar dataKey="kpiScore" radius={[8, 8, 0, 0]} maxBarSize={64} name="KPI Score">
                {chartData.map((entry, idx) => (
                  <Cell key={`cell-${idx}`} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Filter & Employee KPI Directory Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 no-print">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาชื่อพนักงาน, ชื่อผู้ใช้, หรือตำแหน่งงาน..."
              className="w-full pl-9 pr-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex flex-wrap items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs gap-1">
            {(['ALL', 'admin', 'manager', 'staff'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  roleFilter === r
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {r === 'ALL'
                  ? `ทุกตำแหน่ง (${employeeKpiList.length})`
                  : r === 'admin'
                  ? 'Admin'
                  : r === 'manager'
                  ? 'Manager'
                  : 'Staff'}
              </button>
            ))}
          </div>
        </div>

        {/* Staff Profile Cards with Dynamic Monthly Staff Efficiency Progress Bar */}
        {filteredList.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-zinc-200 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-400" />
                <span>โปรไฟล์พนักงานและประสิทธิภาพงานซ่อมเดือนปัจจุบัน (Staff Efficiency)</span>
              </span>
              <span className="text-[11px] text-zinc-400">
                คำนวณอัตโนมัติจากสัดส่วนงานซ่อมบำรุงที่เสร็จสิ้นเทียบกับงานที่ได้รับมอบหมายในเดือน {formatMonthLabel(defaultMonthKey)}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredList.map((item) => {
                const eff = item.monthlyEfficiency;
                const barFillClass =
                  !eff.hasAssignedTasks
                    ? 'bg-zinc-600'
                    : eff.efficiencyPercent >= 80
                    ? 'bg-emerald-500'
                    : eff.efficiencyPercent >= 50
                    ? 'bg-cyan-500'
                    : 'bg-amber-500';
                const effTextClass =
                  !eff.hasAssignedTasks
                    ? 'text-zinc-400'
                    : eff.efficiencyPercent >= 80
                    ? 'text-emerald-400'
                    : eff.efficiencyPercent >= 50
                    ? 'text-cyan-400'
                    : 'text-amber-400';

                return (
                  <div
                    key={`card-${item.user.id}`}
                    className="p-4 rounded-xl bg-zinc-950/75 border border-zinc-800 flex flex-col justify-between gap-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-sm font-black text-emerald-400 shrink-0">
                          {item.user.name.trim().charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-zinc-100 truncate">
                            {item.user.name}
                          </div>
                          <div className="text-[11px] text-emerald-400 truncate flex items-center gap-1 mt-0.5">
                            <Briefcase className="w-3 h-3 shrink-0" />
                            <span className="truncate">{item.user.position}</span>
                          </div>
                          <div className="text-[10px] text-zinc-500 font-mono mt-0.5 truncate">
                            @{item.user.username} · {ROLE_LABELS[item.user.role]}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end shrink-0">
                        <span
                          className={`inline-flex items-center justify-center px-2 py-0.5 rounded-lg text-[11px] font-black border ${getGradeStyle(
                            item.grade
                          )}`}
                        >
                          เกรด {item.grade}
                        </span>
                        <span className="text-xs font-mono tabular-nums font-bold text-zinc-200 mt-1">
                          KPI {item.weightedScore}%
                        </span>
                      </div>
                    </div>

                    {/* Dynamic Staff Efficiency Progress Bar */}
                    <div className="space-y-1.5 pt-2 border-t border-zinc-800/80">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-zinc-300">
                          Staff Efficiency (ประสิทธิภาพเดือนนี้)
                        </span>
                        <span className={`font-mono tabular-nums font-bold ${effTextClass}`}>
                          {eff.hasAssignedTasks
                            ? `${eff.completedTasks}/${eff.assignedTasks} งาน (${eff.efficiencyPercent}%)`
                            : `0/0 งาน (${eff.efficiencyPercent}%)`}
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`Staff Efficiency ${item.user.name}`}
                        aria-valuenow={eff.efficiencyPercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="w-full h-2.5 rounded-full bg-zinc-900 border border-zinc-800 overflow-hidden"
                      >
                        <div
                          style={{ width: `${eff.efficiencyPercent}%` }}
                          className={`h-full transition-all duration-500 ${barFillClass}`}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-zinc-500 font-mono tabular-nums">
                        <span>งานสะสมรอบที่เลือก: {item.totalWorkUnits} งาน</span>
                        <span>รายได้: ฿{item.revenueAttributed.toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-zinc-800/80">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(item)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 cursor-pointer whitespace-nowrap"
                        >
                          <Edit3 className="w-3 h-3 text-emerald-400" />
                          <span>ประเมิน / ตั้งเป้า</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPrintPreviewItem(item)}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-zinc-900 hover:bg-zinc-800 text-cyan-400 border border-zinc-800 cursor-pointer whitespace-nowrap"
                      >
                        <Eye className="w-3 h-3" />
                        <span>ใบสรุป A4</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="overflow-x-auto border border-zinc-800 rounded-xl">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead className="bg-zinc-950 text-zinc-400 border-b border-zinc-800">
              <tr>
                <th className="py-3 px-4 font-semibold">พนักงาน / ตำแหน่งที่ลงทะเบียน</th>
                <th className="py-3 px-4 font-semibold text-right">ผลงานจริง vs เป้าหมาย</th>
                <th className="py-3 px-4 font-semibold text-center">วินัย · คุณภาพ · บริการ</th>
                <th className="py-3 px-4 font-semibold text-center">คะแนน KPI รวม</th>
                <th className="py-3 px-4 font-semibold text-center">เกรด</th>
                <th className="py-3 px-4 font-semibold text-right">จัดการ / รายงาน</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-zinc-500">
                    ไม่พบข้อมูลพนักงานตามเงื่อนไขที่ค้นหา
                  </td>
                </tr>
              ) : (
                filteredList.map((item) => (
                  <tr key={item.user.id} className="hover:bg-zinc-950/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-zinc-100">{item.user.name}</div>
                      <div className="text-[11px] text-emerald-400 flex items-center gap-1 mt-0.5">
                        <Briefcase className="w-3 h-3 shrink-0" />
                        <span>{item.user.position}</span>
                      </div>
                      <div className="text-[10px] text-zinc-500 mt-0.5 font-mono">
                        @{item.user.username} · {ROLE_LABELS[item.user.role]}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      <div className="font-bold text-zinc-100">
                        {item.totalWorkUnits} / {item.kpiRecord.targetJobsCount} งาน (
                        {item.activityScore}%)
                      </div>
                      <div className="text-[11px] text-cyan-400">
                        ฿{item.revenueAttributed.toLocaleString()} / เป้า ฿
                        {item.kpiRecord.targetRevenue.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        ตรวจเช็ค {item.checklistsCount} · ใบซ่อม {item.ordersCount} · เคลม{' '}
                        {item.claimsHandledCount}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-center font-mono tabular-nums">
                      <div className="flex items-center justify-center gap-2 text-[11px]">
                        <span className="text-zinc-300">
                          วินัย <b>{item.kpiRecord.attendanceScore}</b>
                        </span>
                        <span className="text-zinc-600">·</span>
                        <span className="text-cyan-400">
                          คุณภาพ <b>{item.kpiRecord.qualityScore}</b>
                        </span>
                        <span className="text-zinc-600">·</span>
                        <span className="text-emerald-400">
                          บริการ <b>{item.kpiRecord.serviceScore}</b>
                        </span>
                      </div>
                      <div className="text-[10px] text-zinc-500 mt-0.5">
                        น้ำหนัก {item.kpiRecord.weightActivity}/{item.kpiRecord.weightAttendance}/
                        {item.kpiRecord.weightQuality}/{item.kpiRecord.weightService}%
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-center font-mono tabular-nums">
                      <div className="text-base font-black text-zinc-100">
                        {item.weightedScore}%
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-flex items-center justify-center w-8 h-8 rounded-xl text-xs font-black border ${getGradeStyle(
                          item.grade
                        )}`}
                      >
                        {item.grade}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(item)}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3 h-3 text-emerald-400" />
                            <span>ประเมิน / ตั้งเป้า</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPrintPreviewItem(item)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-zinc-950 hover:bg-zinc-800 text-cyan-400 border border-zinc-800 cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3 h-3" />
                          <span>ใบสรุป A4</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Evaluate & Target Modal */}
      {editingKpi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4 no-print">
          <div className="w-full max-w-xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in">
            <div className="flex items-center justify-between p-5 border-b border-zinc-800 bg-zinc-950/60">
              <div>
                <h3 className="text-sm font-bold text-zinc-100">
                  ประเมินและตั้งเป้าหมาย KPI: {editingKpi.user.name}
                </h3>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  ตำแหน่ง: {editingKpi.user.position} · รอบประเมิน:{' '}
                  {formatMonthLabel(selectedMonth)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingKpi(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEvaluation} className="p-6 space-y-4 text-xs">
              {formError && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">
                    เป้าหมายจำนวนงาน/เดือน (งาน)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={formState.targetJobsCount}
                    onChange={(e) =>
                      setFormState({ ...formState, targetJobsCount: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">
                    เป้าหมายยอดบริการ/เดือน (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={formState.targetRevenue}
                    onChange={(e) =>
                      setFormState({ ...formState, targetRevenue: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">
                    คะแนนวินัย/ตรงเวลา (0-100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formState.attendanceScore}
                    onChange={(e) =>
                      setFormState({ ...formState, attendanceScore: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">
                    คะแนนคุณภาพงาน (0-100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formState.qualityScore}
                    onChange={(e) =>
                      setFormState({ ...formState, qualityScore: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">
                    คะแนนบริการลูกค้า (0-100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formState.serviceScore}
                    onChange={(e) =>
                      setFormState({ ...formState, serviceScore: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 pt-1">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">น้ำหนักผลงาน %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formState.weightActivity}
                    onChange={(e) =>
                      setFormState({ ...formState, weightActivity: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">น้ำหนักวินัย %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formState.weightAttendance}
                    onChange={(e) =>
                      setFormState({ ...formState, weightAttendance: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">น้ำหนักคุณภาพ %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formState.weightQuality}
                    onChange={(e) =>
                      setFormState({ ...formState, weightQuality: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">น้ำหนักบริการ %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formState.weightService}
                    onChange={(e) =>
                      setFormState({ ...formState, weightService: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-300 font-semibold mb-1">
                  ความเห็นหัวหน้างาน / ข้อเสนอแนะการพัฒนา
                </label>
                <textarea
                  rows={2}
                  value={formState.notes}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setEditingKpi(null)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                >
                  บันทึกผลประเมิน KPI
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable A4 Employee KPI Report Modal */}
      {printPreviewItem && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/90 backdrop-blur-sm p-4 overflow-y-auto print-modal-root">
          <div className="w-full max-w-3xl bg-white text-zinc-900 rounded-2xl shadow-2xl overflow-hidden my-6 print-modal-sheet">
            <div className="flex items-center justify-between px-6 py-4 bg-zinc-900 text-zinc-100 border-b border-zinc-800 no-print">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-cyan-400" />
                <span className="text-sm font-bold">
                  ตัวอย่างใบประเมินผล KPI พนักงาน (A4) - {printPreviewItem.user.name}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>สั่งพิมพ์ / บันทึก PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewItem(null)}
                  className="p-2 text-zinc-400 hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-8 space-y-6 text-zinc-900 text-xs">
              <div className="flex items-start justify-between border-b-2 border-zinc-900 pb-4">
                <div>
                  <h1 className="text-lg font-black">
                    {settings?.name || 'ระบบบริหารจัดการศูนย์รถยนต์'}
                  </h1>
                  <p className="text-zinc-600">{settings?.branch || ''}</p>
                </div>
                <div className="text-right">
                  <div className="text-base font-black text-emerald-700">
                    ใบสรุปผลการประเมิน KPI พนักงาน
                  </div>
                  <div className="text-zinc-600">รอบประเมิน: {formatMonthLabel(selectedMonth)}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-zinc-50 p-4 rounded-xl border border-zinc-200">
                <div>
                  <div className="text-zinc-500">ชื่อ-นามสกุลพนักงาน</div>
                  <div className="font-bold text-sm">{printPreviewItem.user.name}</div>
                </div>
                <div>
                  <div className="text-zinc-500">ตำแหน่งงาน / บทบาท</div>
                  <div className="font-bold">{printPreviewItem.user.position}</div>
                </div>
                <div>
                  <div className="text-zinc-500">คะแนน KPI รวมสุทธิ</div>
                  <div className="font-black text-lg text-emerald-700 font-mono">
                    {printPreviewItem.weightedScore}% (เกรด {printPreviewItem.grade})
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">ผู้ประเมินล่าสุด</div>
                  <div className="font-semibold">
                    {printPreviewItem.kpiRecord.evaluatorName || currentUser.name}
                  </div>
                </div>
              </div>

              <table className="w-full border border-zinc-300 border-collapse">
                <thead>
                  <tr className="bg-zinc-100 border-b border-zinc-300">
                    <th className="p-2.5 text-left border-r border-zinc-300">ตัวชี้วัด (KPI Metric)</th>
                    <th className="p-2.5 text-right border-r border-zinc-300">น้ำหนัก</th>
                    <th className="p-2.5 text-right border-r border-zinc-300">ผลงาน/เป้าหมาย</th>
                    <th className="p-2.5 text-right">คะแนนที่ได้</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-300 font-mono">
                  <tr>
                    <td className="p-2.5 font-sans border-r border-zinc-300">
                      1. ปริมาณงานบริการจริง (ใบตรวจเช็ค/ซ่อม/นัดหมาย/เคลม)
                    </td>
                    <td className="p-2.5 text-right border-r border-zinc-300">
                      {printPreviewItem.kpiRecord.weightActivity}%
                    </td>
                    <td className="p-2.5 text-right border-r border-zinc-300">
                      {printPreviewItem.totalWorkUnits} / {printPreviewItem.kpiRecord.targetJobsCount} งาน
                    </td>
                    <td className="p-2.5 text-right font-bold">
                      {printPreviewItem.activityScore}%
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2.5 font-sans border-r border-zinc-300">
                      2. วินัยการทำงานและความตรงต่อเวลา
                    </td>
                    <td className="p-2.5 text-right border-r border-zinc-300">
                      {printPreviewItem.kpiRecord.weightAttendance}%
                    </td>
                    <td className="p-2.5 text-right border-r border-zinc-300">100%</td>
                    <td className="p-2.5 text-right font-bold">
                      {printPreviewItem.kpiRecord.attendanceScore}%
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2.5 font-sans border-r border-zinc-300">
                      3. คุณภาพและความถูกต้องตามมาตรฐานศูนย์บริการ
                    </td>
                    <td className="p-2.5 text-right border-r border-zinc-300">
                      {printPreviewItem.kpiRecord.weightQuality}%
                    </td>
                    <td className="p-2.5 text-right border-r border-zinc-300">100%</td>
                    <td className="p-2.5 text-right font-bold">
                      {printPreviewItem.kpiRecord.qualityScore}%
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2.5 font-sans border-r border-zinc-300">
                      4. การบริการลูกค้าและการประสานงานทีม
                    </td>
                    <td className="p-2.5 text-right border-r border-zinc-300">
                      {printPreviewItem.kpiRecord.weightService}%
                    </td>
                    <td className="p-2.5 text-right border-r border-zinc-300">
                      CSAT เฉลี่ย {printPreviewItem.avgCsat}/5
                    </td>
                    <td className="p-2.5 text-right font-bold">
                      {printPreviewItem.kpiRecord.serviceScore}%
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="p-3.5 rounded-xl border border-zinc-200 bg-zinc-50">
                <div className="font-bold text-zinc-700 mb-1">ความเห็นและข้อเสนอแนะเพิ่มเติม:</div>
                <div className="text-zinc-800">
                  {printPreviewItem.kpiRecord.notes || 'ปฏิบัติงานได้ตามมาตรฐานของศูนย์บริการ'}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-8 pt-8 text-center">
                <div className="space-y-8">
                  <div className="border-b border-zinc-400 mx-8 pb-1" />
                  <div>ลงชื่อผู้รับการประเมิน ({printPreviewItem.user.name})</div>
                </div>
                <div className="space-y-8">
                  <div className="border-b border-zinc-400 mx-8 pb-1" />
                  <div>
                    ลงชื่อผู้ประเมิน ({printPreviewItem.kpiRecord.evaluatorName || currentUser.name})
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
