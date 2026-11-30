import React, { useState, useMemo } from 'react';
import {
  Wrench,
  Plus,
  Search,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Car,
  User as UserIcon,
  MessageSquare,
  ChevronRight,
  Layers,
  LayoutGrid,
  Table2,
  MapPin,
  Package,
  ShieldCheck,
  History,
  ArrowRight,
  X,
  CheckSquare,
  Square,
  RotateCcw,
} from 'lucide-react';
import {
  TechnicianMaintenanceJob,
  TechnicianJobStatus,
  TechnicianServiceCategory,
  TechnicianJobPartItem,
  Vehicle,
  Appointment,
  PartInventoryItem,
  User as AppUser,
  ModulePermissions,
  VehiclePowertrainType,
} from '../types';
import {
  TECH_SERVICE_BAYS,
  TECHNICIAN_JOB_WORKFLOW_STEPS,
  TECHNICIAN_JOB_STATUS_LABELS,
  TECHNICIAN_SERVICE_CATEGORY_LABELS,
  getTechnicianJobStatusBadgeMeta,
  getNextTechnicianJobStatus,
  getDefaultTasksForServiceCategory,
  calculateTechnicianJobProgress,
  calculateTechnicianWorkshopSummary,
  hasPermission,
  normalizePlate,
  inferVehiclePowertrain,
} from '../utils/evServiceLogic';

interface TechnicianMaintenanceViewProps {
  jobs: TechnicianMaintenanceJob[];
  vehicles: Vehicle[];
  appointments: Appointment[];
  partsInventory: PartInventoryItem[];
  allUsers: AppUser[];
  currentUser: AppUser;
  permissionsMatrix: ModulePermissions[];
  onSaveJob: (job: TechnicianMaintenanceJob) => void;
  onTransitionStatus: (
    jobId: string,
    nextStatus: TechnicianJobStatus,
    note?: string
  ) => void;
  onToggleTask: (jobId: string, taskId: string) => void;
  onNotifyCustomerViaLine?: (job: TechnicianMaintenanceJob) => void;
  onConsumeInventoryPart?: (partId: string, qty: number, jobCode: string) => void;
}

const PRIORITY_META: Record<
  TechnicianMaintenanceJob['priority'],
  { label: string; className: string }
> = {
  normal: {
    label: 'ปกติ',
    className: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  },
  high: {
    label: 'เร่งด่วน',
    className: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  urgent: {
    label: 'ด่วนมาก (VIP/นัดรับวันนี้)',
    className: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  vip: {
    label: 'VIP พิเศษ',
    className: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  },
};

const PART_STATUS_LABEL: Record<TechnicianJobPartItem['status'], string> = {
  requested: 'รอเบิกคลัง',
  issued: 'เบิกออกแล้ว',
  installed: 'ติดตั้งเรียบร้อย',
};

export const TechnicianMaintenanceView: React.FC<TechnicianMaintenanceViewProps> = ({
  jobs,
  vehicles,
  appointments,
  partsInventory,
  allUsers,
  currentUser,
  permissionsMatrix,
  onSaveJob,
  onTransitionStatus,
  onToggleTask,
  onNotifyCustomerViaLine,
  onConsumeInventoryPart,
}) => {
  const [viewMode, setViewMode] = useState<'board' | 'table' | 'bays'>('board');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TechnicianJobStatus>('ALL');
  const [techFilter, setTechFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TechnicianMaintenanceJob['priority']>('ALL');

  // Create Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createError, setCreateError] = useState('');
  const [formPlate, setFormPlate] = useState('');
  const [formCustomerName, setFormCustomerName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formBrand, setFormBrand] = useState('BYD');
  const [formCarModel, setFormCarModel] = useState('');
  const [formVehicleType, setFormVehicleType] = useState<VehiclePowertrainType>('EV');
  const [formAppointmentId, setFormAppointmentId] = useState<string | undefined>(undefined);
  const [formCategory, setFormCategory] = useState<TechnicianServiceCategory>('periodic_maintenance');
  const [formBay, setFormBay] = useState<string>(TECH_SERVICE_BAYS[0]);
  const [formTechName, setFormTechName] = useState<string>(currentUser.name);
  const [formPriority, setFormPriority] = useState<TechnicianMaintenanceJob['priority']>('normal');
  const [formEstimatedReady, setFormEstimatedReady] = useState<string>(() => {
    const today = new Date().toISOString().split('T')[0];
    return `${today} 16:30`;
  });
  const [formSymptom, setFormSymptom] = useState('');

  // Detail Modal State
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [selectedPartToAdd, setSelectedPartToAdd] = useState<string>('');
  const [partQtyToAdd, setPartQtyToAdd] = useState<number>(1);
  const [inlineToast, setInlineToast] = useState<string | null>(null);

  const canSave = hasPermission(currentUser.role, 'technician_status', 'save', permissionsMatrix);
  const canEdit = hasPermission(currentUser.role, 'technician_status', 'edit', permissionsMatrix);

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) || null,
    [jobs, selectedJobId]
  );

  const technicianOptions = useMemo(() => {
    const set = new Set<string>();
    allUsers.forEach((u) => set.add(u.name));
    jobs.forEach((j) => j.assignedTechnicianName && set.add(j.assignedTechnicianName));
    set.add('ช่างสมหมาย (EV Certified)');
    set.add('ช่างวิทวัส (Tesla Specialist)');
    set.add('ช่างณัฐพงษ์');
    return Array.from(set);
  }, [allUsers, jobs]);

  const summary = useMemo(() => calculateTechnicianWorkshopSummary(jobs), [jobs]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return jobs.filter((j) => {
      if (statusFilter !== 'ALL' && j.status !== statusFilter) return false;
      if (techFilter !== 'ALL' && j.assignedTechnicianName !== techFilter) return false;
      if (priorityFilter !== 'ALL' && j.priority !== priorityFilter) return false;
      if (q) {
        const hay = `${j.jobCode} ${j.licensePlate} ${j.customerName} ${j.carModel} ${j.assignedTechnicianName} ${j.symptomSummary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jobs, searchQuery, statusFilter, techFilter, priorityFilter]);

  const kanbanColumns = useMemo(() => {
    return [
      {
        id: 'col-queued',
        title: 'รอคิวเข้าช่องซ่อม',
        statuses: ['queued'] as TechnicianJobStatus[],
        accent: 'border-slate-500/40 text-slate-300',
      },
      {
        id: 'col-inspect',
        title: 'กำลังตรวจเช็ค / วินิจฉัย',
        statuses: ['inspecting'] as TechnicianJobStatus[],
        accent: 'border-amber-500/40 text-amber-300',
      },
      {
        id: 'col-parts-hold',
        title: 'รออะไหล่ / พักงาน',
        statuses: ['waiting_parts', 'on_hold'] as TechnicianJobStatus[],
        accent: 'border-rose-500/40 text-rose-300',
      },
      {
        id: 'col-repairing',
        title: 'กำลังซ่อมบำรุง',
        statuses: ['repairing'] as TechnicianJobStatus[],
        accent: 'border-purple-500/40 text-purple-300',
      },
      {
        id: 'col-qc-ready',
        title: 'ทดสอบ QC & พร้อมส่งมอบ',
        statuses: ['qc_testing', 'ready_for_pickup'] as TechnicianJobStatus[],
        accent: 'border-cyan-500/40 text-cyan-300',
      },
      {
        id: 'col-completed',
        title: 'ส่งมอบเรียบร้อย',
        statuses: ['completed'] as TechnicianJobStatus[],
        accent: 'border-emerald-500/40 text-emerald-300',
      },
    ];
  }, []);

  const showToast = (msg: string) => {
    setInlineToast(msg);
    setTimeout(() => setInlineToast(null), 3500);
  };

  const handlePlateLookupChange = (val: string) => {
    setFormPlate(val);
    const norm = normalizePlate(val);
    if (!norm) {
      setFormAppointmentId(undefined);
      return;
    }
    const matchedVeh = vehicles.find((v) => normalizePlate(v.licensePlate) === norm);
    const matchedApp = appointments.find(
      (a) => normalizePlate(a.licensePlate) === norm && a.status !== 'cancelled'
    );

    if (matchedVeh) {
      setFormCustomerName(matchedVeh.customerName);
      setFormPhone(matchedVeh.phone);
      setFormBrand(matchedVeh.brand);
      setFormCarModel(`${matchedVeh.brand} ${matchedVeh.model}`.trim());
      setFormVehicleType(inferVehiclePowertrain(matchedVeh));
    }
    if (matchedApp) {
      setFormAppointmentId(matchedApp.id);
      if (!matchedVeh) {
        setFormCustomerName(matchedApp.customerName);
        setFormPhone(matchedApp.phone);
        setFormCarModel(matchedApp.carModel);
      }
      if (matchedApp.technicianName) {
        setFormTechName(matchedApp.technicianName);
      }
    }
  };

  const handleOpenCreateModal = () => {
    setCreateError('');
    setFormPlate('');
    setFormCustomerName('');
    setFormPhone('');
    setFormBrand('BYD');
    setFormCarModel('');
    setFormVehicleType('EV');
    setFormAppointmentId(undefined);
    setFormCategory('periodic_maintenance');
    setFormBay(TECH_SERVICE_BAYS[0]);
    setFormTechName(currentUser.name);
    setFormPriority('normal');
    setFormSymptom('');
    setIsCreateOpen(true);
  };

  const handleCreateJob = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (!formPlate.trim() || !formSymptom.trim()) {
      setCreateError('กรุณาระบุหมายเลขทะเบียนรถและรายละเอียดอาการ/งานที่ต้องทำ');
      return;
    }

    const nowIso = new Date().toISOString();
    const jobNum = `TECH-${new Date().getFullYear()}-${String(jobs.length + 105).padStart(3, '0')}`;
    const newJob: TechnicianMaintenanceJob = {
      id: `tjob-${Date.now()}`,
      jobCode: jobNum,
      appointmentId: formAppointmentId,
      licensePlate: formPlate.trim(),
      customerName: formCustomerName.trim() || 'ลูกค้าศูนย์บริการ',
      phone: formPhone.trim() || '-',
      brand: formBrand.trim() || 'EV',
      carModel: formCarModel.trim() || formBrand.trim(),
      vehicleType: formVehicleType,
      serviceCategory: formCategory,
      bayCode: formBay,
      assignedTechnicianName: formTechName,
      priority: formPriority,
      status: 'queued',
      symptomSummary: formSymptom.trim(),
      tasks: getDefaultTasksForServiceCategory(formCategory, formVehicleType),
      partsUsed: [],
      estimatedReadyAt: formEstimatedReady,
      statusHistory: [
        {
          id: `th-${Date.now()}`,
          toStatus: 'queued',
          changedAt: nowIso,
          changedByName: currentUser.name,
          changedByRole: currentUser.role,
          note: 'เปิดใบงานซ่อมบำรุงเข้าคิวช่องซ่อม',
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    onSaveJob(newJob);
    setIsCreateOpen(false);
    setSelectedJobId(newJob.id);
    showToast(`เปิดใบงาน ${newJob.jobCode} (${newJob.licensePlate}) เรียบร้อยแล้ว`);
  };

  const handleAddTaskToSelected = () => {
    if (!selectedJob || !newTaskTitle.trim()) return;
    const updated: TechnicianMaintenanceJob = {
      ...selectedJob,
      tasks: [
        ...selectedJob.tasks,
        {
          id: `task-${Date.now()}`,
          title: newTaskTitle.trim(),
          done: false,
        },
      ],
      updatedAt: new Date().toISOString(),
    };
    onSaveJob(updated);
    setNewTaskTitle('');
  };

  const handleAddPartToSelected = () => {
    if (!selectedJob || !selectedPartToAdd) return;
    const invPart = partsInventory.find((p) => p.id === selectedPartToAdd);
    if (!invPart) return;
    const qty = Math.max(1, Number(partQtyToAdd) || 1);
    const nextItem: TechnicianJobPartItem = {
      id: `tp-${Date.now()}`,
      partId: invPart.id,
      partNumber: invPart.partNumber,
      partName: invPart.name,
      qty,
      unit: invPart.unit,
      status: 'requested',
    };
    onSaveJob({
      ...selectedJob,
      partsUsed: [...selectedJob.partsUsed, nextItem],
      updatedAt: new Date().toISOString(),
    });
    setSelectedPartToAdd('');
    setPartQtyToAdd(1);
    showToast(`เพิ่มรายการขอเบิกอะไหล่ "${invPart.name}" แล้ว`);
  };

  const handleCyclePartStatus = (partItemId: string) => {
    if (!selectedJob) return;
    let issuedNow: TechnicianJobPartItem | null = null;
    const updatedParts = selectedJob.partsUsed.map((p) => {
      if (p.id !== partItemId) return p;
      const nextStatus: TechnicianJobPartItem['status'] =
        p.status === 'requested'
          ? 'issued'
          : p.status === 'issued'
          ? 'installed'
          : 'installed';
      if (p.status === 'requested' && nextStatus === 'issued') {
        issuedNow = { ...p, status: nextStatus };
      }
      return { ...p, status: nextStatus };
    });

    onSaveJob({
      ...selectedJob,
      partsUsed: updatedParts,
      updatedAt: new Date().toISOString(),
    });

    if (issuedNow && (issuedNow as TechnicianJobPartItem).partId && onConsumeInventoryPart) {
      const item = issuedNow as TechnicianJobPartItem;
      onConsumeInventoryPart(item.partId!, item.qty, selectedJob.jobCode);
      showToast(`ตัดสต๊อก ${item.partName} จำนวน ${item.qty} ${item.unit} เรียบร้อย`);
    }
  };

  const handleChangeBayOrTech = (updates: Partial<TechnicianMaintenanceJob>) => {
    if (!selectedJob) return;
    onSaveJob({
      ...selectedJob,
      ...updates,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-zinc-100">
              ระบบสถานะงานซ่อมบำรุงของช่างเทคนิค (Workshop Maintenance Status)
            </h2>
            <p className="text-xs text-zinc-400">
              ติดตามงานซ่อมบำรุงเต็มระบบ ตั้งแต่รับรถเข้าช่องซ่อม ตรวจเช็ค เบิกอะไหล่ ทดสอบ QC จนถึงแจ้งลูกค้ารับรถผ่าน LINE OA
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'board'
                  ? 'bg-emerald-600 text-white font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>กระดานสถานะ</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-emerald-600 text-white font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>ตารางงาน</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('bays')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'bays'
                  ? 'bg-emerald-600 text-white font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>ช่องซ่อม & ภาระงานช่าง</span>
            </button>
          </div>

          {(canSave || canEdit) && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>เปิดใบงานช่างใหม่</span>
            </button>
          )}
        </div>
      </div>

      {inlineToast && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{inlineToast}</span>
          </div>
          <button type="button" onClick={() => setInlineToast(null)} className="text-emerald-300 hover:text-white cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Workshop Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800">
          <span className="text-[11px] text-zinc-400">งานทั้งหมดในระบบ</span>
          <div className="text-xl font-black text-zinc-100 mt-1 tabular-nums">{summary.total}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800">
          <span className="text-[11px] text-zinc-400">รอรับเข้าช่องซ่อม</span>
          <div className="text-xl font-black text-slate-300 mt-1 tabular-nums">{summary.queued}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800">
          <span className="text-[11px] text-zinc-400">กำลังตรวจเช็ค / ซ่อม</span>
          <div className="text-xl font-black text-purple-400 mt-1 tabular-nums">{summary.inProgress}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800">
          <span className="text-[11px] text-zinc-400">รออะไหล่ / พักงาน</span>
          <div className="text-xl font-black text-rose-400 mt-1 tabular-nums">{summary.waitingOrHold}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800">
          <span className="text-[11px] text-zinc-400">ทดสอบ QC / พร้อมส่งมอบ</span>
          <div className="text-xl font-black text-cyan-400 mt-1 tabular-nums">{summary.qcOrReady}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800">
          <span className="text-[11px] text-zinc-400">ส่งมอบเสร็จสิ้น</span>
          <div className="text-xl font-black text-emerald-400 mt-1 tabular-nums">{summary.completed}</div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาเลขใบงาน, ทะเบียนรถ, รุ่นรถ, ช่างผู้รับผิดชอบ..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="กรองตามสถานะงานช่าง"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TechnicianJobStatus)}
            className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="ALL">ทุกสถานะงาน</option>
            {(Object.keys(TECHNICIAN_JOB_STATUS_LABELS) as TechnicianJobStatus[]).map((st) => (
              <option key={st} value={st}>
                {TECHNICIAN_JOB_STATUS_LABELS[st]}
              </option>
            ))}
          </select>

          <select
            aria-label="กรองตามช่างเทคนิค"
            value={techFilter}
            onChange={(e) => setTechFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="ALL">ช่างเทคนิคทุกคน</option>
            {technicianOptions.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="กรองตามระดับความเร่งด่วน"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as any)}
            className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="ALL">ทุกระดับความสำคัญ</option>
            <option value="urgent">ด่วนมาก (VIP/นัดรับวันนี้)</option>
            <option value="high">เร่งด่วน</option>
            <option value="normal">ปกติ</option>
          </select>

          {(searchQuery || statusFilter !== 'ALL' || techFilter !== 'ALL' || priorityFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('ALL');
                setTechFilter('ALL');
                setPriorityFilter('ALL');
              }}
              className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ล้างตัวกรอง</span>
            </button>
          )}
        </div>
      </div>

      {/* VIEW 1: KANBAN STATUS BOARD */}
      {viewMode === 'board' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {kanbanColumns.map((col) => {
            const colJobs = filteredJobs.filter((j) => col.statuses.includes(j.status));
            return (
              <div
                key={col.id}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-col space-y-3"
              >
                <div className={`flex items-center justify-between pb-2.5 border-b ${col.accent}`}>
                  <h3 className="text-xs font-bold tracking-wide">{col.title}</h3>
                  <span className="text-xs font-bold tabular-nums px-2 py-0.5 rounded-md bg-zinc-950 border border-zinc-800">
                    {colJobs.length}
                  </span>
                </div>

                {colJobs.length === 0 ? (
                  <div className="py-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-xl">
                    ไม่มีงานในสถานะนี้
                  </div>
                ) : (
                  <div className="space-y-3">
                    {colJobs.map((job) => {
                      const badgeMeta = getTechnicianJobStatusBadgeMeta(job.status);
                      const progress = calculateTechnicianJobProgress(job);
                      const nextStatus = getNextTechnicianJobStatus(job.status);
                      const pri = PRIORITY_META[job.priority];

                      return (
                        <div
                          key={job.id}
                          className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800 hover:border-emerald-500/40 transition-colors space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono text-[11px] font-bold text-emerald-400">
                                  {job.jobCode}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-xs font-bold text-zinc-100">
                                  {job.licensePlate}
                                </span>
                              </div>
                              <div className="text-xs font-semibold text-zinc-200 mt-1">
                                {job.carModel}
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${badgeMeta.className}`}
                            >
                              {badgeMeta.label}
                            </span>
                          </div>

                          <p className="text-[11px] text-zinc-400 line-clamp-2">
                            {job.symptomSummary}
                          </p>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                            <span className="flex items-center gap-1 truncate">
                              <UserIcon className="w-3 h-3 text-emerald-400 shrink-0" />
                              <span className="truncate">{job.assignedTechnicianName}</span>
                            </span>
                            <span className="flex items-center gap-1 text-cyan-400 shrink-0">
                              <MapPin className="w-3 h-3" />
                              <span>{job.bayCode.split(' ')[0]} {job.bayCode.split(' ')[1]}</span>
                            </span>
                          </div>

                          {/* Task Progress Bar */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="text-zinc-400">
                                ขั้นตอนงาน ({progress.completedTasks}/{progress.totalTasks})
                              </span>
                              <span className="font-bold text-emerald-400 tabular-nums">
                                {progress.progressPercent}%
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                              <div
                                className="h-full bg-emerald-500 transition-all duration-300"
                                style={{ width: `${progress.progressPercent}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-800/80">
                            <div className="flex items-center gap-1.5">
                              <span className={`px-1.5 py-0.5 rounded border text-[10px] ${pri.className}`}>
                                {pri.label}
                              </span>
                              {job.customerNotifiedViaLine && (
                                <span className="text-[10px] text-emerald-400 flex items-center gap-0.5">
                                  <MessageSquare className="w-3 h-3" />
                                  <span>LINE แล้ว</span>
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {(canEdit || canSave) && nextStatus && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onTransitionStatus(job.id, nextStatus);
                                    showToast(
                                      `อัปเดต ${job.licensePlate} เป็น "${TECHNICIAN_JOB_STATUS_LABELS[nextStatus]}"`
                                    );
                                  }}
                                  className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                                  title={`เลื่อนเป็น: ${TECHNICIAN_JOB_STATUS_LABELS[nextStatus]}`}
                                >
                                  <span>ขั้นถัดไป</span>
                                  <ChevronRight className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedJobId(job.id)}
                                className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                จัดการงาน
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 2: TABLE VIEW */}
      {viewMode === 'table' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-lg">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/70 text-[11px] font-semibold text-zinc-400">
                  <th className="py-3 px-4">เลขใบงาน / ทะเบียน</th>
                  <th className="py-3 px-4">รถยนต์ & ประเภทงาน</th>
                  <th className="py-3 px-4">ช่องซ่อม (Bay)</th>
                  <th className="py-3 px-4">ช่างเทคนิคผู้รับผิดชอบ</th>
                  <th className="py-3 px-4 text-center">ความคืบหน้า</th>
                  <th className="py-3 px-4 text-center">สถานะปัจจุบัน</th>
                  <th className="py-3 px-4">กำหนดส่งมอบ</th>
                  <th className="py-3 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 text-xs">
                {filteredJobs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-zinc-500">
                      ไม่พบรายการงานซ่อมบำรุงที่ตรงกับเงื่อนไข
                    </td>
                  </tr>
                ) : (
                  filteredJobs.map((job) => {
                    const badgeMeta = getTechnicianJobStatusBadgeMeta(job.status);
                    const progress = calculateTechnicianJobProgress(job);
                    const nextStatus = getNextTechnicianJobStatus(job.status);
                    return (
                      <tr key={job.id} className="hover:bg-zinc-950/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-emerald-400 text-[11px]">{job.jobCode}</div>
                          <div className="font-bold text-zinc-100 mt-0.5">{job.licensePlate}</div>
                          <div className="text-[11px] text-zinc-400">{job.customerName}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-zinc-200">{job.carModel}</div>
                          <div className="text-[11px] text-zinc-400 mt-0.5">
                            {TECHNICIAN_SERVICE_CATEGORY_LABELS[job.serviceCategory]}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-cyan-300 font-medium">{job.bayCode}</td>
                        <td className="py-3 px-4 text-zinc-200">{job.assignedTechnicianName}</td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex flex-col items-center gap-1 min-w-[80px]">
                            <span className="font-bold text-emerald-400 tabular-nums">
                              {progress.progressPercent}% ({progress.completedTasks}/{progress.totalTasks})
                            </span>
                            <div className="w-20 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                              <div
                                className="h-full bg-emerald-500"
                                style={{ width: `${progress.progressPercent}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`inline-block px-2.5 py-1 rounded-md text-[11px] font-semibold border ${badgeMeta.className}`}>
                            {badgeMeta.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-zinc-300 tabular-nums">{job.estimatedReadyAt}</td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {(canEdit || canSave) && nextStatus && (
                              <button
                                type="button"
                                onClick={() => onTransitionStatus(job.id, nextStatus)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                เลื่อนขั้น
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedJobId(job.id)}
                              className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              รายละเอียด
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: BAYS & TECHNICIAN WORKLOAD */}
      {viewMode === 'bays' && (
        <div className="space-y-6">
          {/* 4 Service Bays Occupancy */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {TECH_SERVICE_BAYS.map((bay) => {
              const activeJob = summary.bayOccupancy[bay];
              const badgeMeta = activeJob ? getTechnicianJobStatusBadgeMeta(activeJob.status) : null;
              return (
                <div
                  key={bay}
                  className={`p-4 rounded-2xl border space-y-3 ${
                    activeJob
                      ? 'bg-zinc-900 border-emerald-500/40 shadow-lg'
                      : 'bg-zinc-900/60 border-zinc-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-zinc-100 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-cyan-400" />
                      <span>{bay}</span>
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                        activeJob
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      }`}
                    >
                      {activeJob ? 'กำลังใช้งาน' : 'ว่างพร้อมรับรถ'}
                    </span>
                  </div>

                  {activeJob && badgeMeta ? (
                    <div className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-zinc-100">{activeJob.licensePlate}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] border ${badgeMeta.className}`}>
                          {badgeMeta.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-300 font-medium">{activeJob.carModel}</div>
                      <div className="text-[11px] text-zinc-400">ช่าง: {activeJob.assignedTechnicianName}</div>
                      <button
                        type="button"
                        onClick={() => setSelectedJobId(activeJob.id)}
                        className="w-full py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-semibold cursor-pointer"
                      >
                        เปิดหน้างานในช่องซ่อม
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 text-center text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-xl">
                      ช่องซ่อมว่างพร้อมรับรถเข้าตรวจเช็ค
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Technician Workload Table */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-lg">
            <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-400" />
                <span>สรุปภาระงานของช่างเทคนิคแต่ละคน (Technician Workload)</span>
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-950/70 text-[11px] font-semibold text-zinc-400">
                    <th className="py-3 px-4">ชื่อช่างเทคนิค</th>
                    <th className="py-3 px-4 text-center">งานที่ถืออยู่ (Active)</th>
                    <th className="py-3 px-4 text-center">งานรออะไหล่</th>
                    <th className="py-3 px-4 text-center">งานเสร็จสิ้น</th>
                    <th className="py-3 px-4 text-center">งานทั้งหมด</th>
                    <th className="py-3 px-4 text-center">ความคืบหน้าเฉลี่ย</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80 text-xs">
                  {summary.technicianWorkloads.map((w) => (
                    <tr key={w.technicianName} className="hover:bg-zinc-950/50">
                      <td className="py-3 px-4 font-semibold text-zinc-100">{w.technicianName}</td>
                      <td className="py-3 px-4 text-center font-bold text-purple-400 tabular-nums">{w.activeJobs}</td>
                      <td className="py-3 px-4 text-center font-bold text-rose-400 tabular-nums">{w.waitingPartsJobs}</td>
                      <td className="py-3 px-4 text-center font-bold text-emerald-400 tabular-nums">{w.completedJobs}</td>
                      <td className="py-3 px-4 text-center font-bold text-zinc-200 tabular-nums">{w.totalJobs}</td>
                      <td className="py-3 px-4 text-center font-bold text-cyan-400 tabular-nums">{w.avgProgress}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* CREATE NEW TECHNICIAN JOB MODAL */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden">
            <div className="shrink-0 flex items-center justify-between p-5 border-b border-zinc-800 bg-zinc-950/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  <Wrench className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">เปิดใบงานซ่อมบำรุงช่างเทคนิคใหม่</h3>
                  <p className="text-[11px] text-zinc-400">
                    คีย์ทะเบียนรถเพื่อดึงข้อมูลลูกค้าและสร้างรายการขั้นตอนงานมาตรฐานอัตโนมัติ
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่างสร้างใบงานช่าง"
                onClick={() => setIsCreateOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateJob} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {createError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-300 font-medium mb-1">หมายเลขทะเบียนรถ *</label>
                  <input
                    type="text"
                    required
                    value={formPlate}
                    onChange={(e) => handlePlateLookupChange(e.target.value)}
                    placeholder="เช่น 1กก 9999"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-medium mb-1">ยี่ห้อและรุ่นรถ</label>
                  <input
                    type="text"
                    value={formCarModel}
                    onChange={(e) => setFormCarModel(e.target.value)}
                    placeholder="เช่น BYD Seal AWD"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-zinc-300 font-medium mb-1">ชื่อลูกค้า</label>
                  <input
                    type="text"
                    value={formCustomerName}
                    onChange={(e) => setFormCustomerName(e.target.value)}
                    placeholder="ชื่อ-นามสกุลลูกค้า"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-medium mb-1">เบอร์โทรศัพท์</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="08x-xxx-xxxx"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-medium mb-1">ประเภทระบบขับเคลื่อน</label>
                  <select
                    value={formVehicleType}
                    onChange={(e) => setFormVehicleType(e.target.value as VehiclePowertrainType)}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="EV">รถไฟฟ้า (EV)</option>
                    <option value="HYBRID">รถไฮบริด (Hybrid)</option>
                    <option value="ICE">รถน้ำมัน (ICE)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-300 font-medium mb-1">ประเภทงานซ่อมบำรุง</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as TechnicianServiceCategory)}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  >
                    {(Object.keys(TECHNICIAN_SERVICE_CATEGORY_LABELS) as TechnicianServiceCategory[]).map(
                      (cat) => (
                        <option key={cat} value={cat}>
                          {TECHNICIAN_SERVICE_CATEGORY_LABELS[cat]}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-300 font-medium mb-1">ช่องซ่อม (Service Bay)</label>
                  <select
                    value={formBay}
                    onChange={(e) => setFormBay(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  >
                    {TECH_SERVICE_BAYS.map((bay) => (
                      <option key={bay} value={bay}>
                        {bay}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-zinc-300 font-medium mb-1">ช่างผู้รับผิดชอบ</label>
                  <select
                    value={formTechName}
                    onChange={(e) => setFormTechName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  >
                    {technicianOptions.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-300 font-medium mb-1">ระดับความเร่งด่วน</label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="normal">ปกติ</option>
                    <option value="high">เร่งด่วน</option>
                    <option value="urgent">ด่วนมาก (VIP/นัดรับวันนี้)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-300 font-medium mb-1">กำหนดเวลาแล้วเสร็จ</label>
                  <input
                    type="text"
                    value={formEstimatedReady}
                    onChange={(e) => setFormEstimatedReady(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-300 font-medium mb-1">
                  อาการ / รายละเอียดงานที่ต้องตรวจซ่อม *
                </label>
                <textarea
                  rows={3}
                  required
                  value={formSymptom}
                  onChange={(e) => setFormSymptom(e.target.value)}
                  placeholder="ระบุรายการเช็คระยะ อาการผิดปกติ หรือรหัส DTC ที่ต้องดำเนินการ..."
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 rounded-xl text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                >
                  สร้างใบงานซ่อมบำรุง
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* JOB DETAIL & WORKFLOW CONTROL MODAL */}
      {selectedJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 border-b border-zinc-800 bg-zinc-950/70">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-emerald-400">{selectedJob.jobCode}</span>
                  <span className="px-2.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-100">
                    {selectedJob.licensePlate}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-xs font-semibold border ${
                      getTechnicianJobStatusBadgeMeta(selectedJob.status).className
                    }`}
                  >
                    {getTechnicianJobStatusBadgeMeta(selectedJob.status).label}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-1">
                  {selectedJob.carModel} • ลูกค้า: {selectedJob.customerName} ({selectedJob.phone})
                </p>
              </div>

              <div className="flex items-center gap-2">
                {onNotifyCustomerViaLine && (
                  <button
                    type="button"
                    onClick={() => {
                      onNotifyCustomerViaLine(selectedJob);
                      showToast(`ส่งแจ้งเตือนสถานะรถ ${selectedJob.licensePlate} ผ่าน LINE OA แล้ว`);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#06C755]/20 hover:bg-[#06C755]/30 text-[#06C755] border border-[#06C755]/40 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>แจ้งลูกค้าผ่าน LINE OA</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-label="ปิดรายละเอียดงานซ่อมบำรุง"
                  onClick={() => setSelectedJobId(null)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Visual Workflow Progress Timeline */}
              <div className="p-4 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-zinc-200">ขั้นตอนการซ่อมบำรุงมาตรฐาน (Workshop Lifecycle)</span>
                  <span className="text-emerald-400 font-bold tabular-nums">
                    ความคืบหน้าขั้นตอนย่อย {calculateTechnicianJobProgress(selectedJob).progressPercent}%
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  {TECHNICIAN_JOB_WORKFLOW_STEPS.map((step, idx) => {
                    const currentIdx = TECHNICIAN_JOB_WORKFLOW_STEPS.findIndex(
                      (s) => s.id === selectedJob.status
                    );
                    const isCompleted = currentIdx > idx || selectedJob.status === 'completed';
                    const isCurrent = step.id === selectedJob.status;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        disabled={!(canEdit || canSave)}
                        onClick={() => {
                          onTransitionStatus(selectedJob.id, step.id, statusNote);
                          setStatusNote('');
                          showToast(`เปลี่ยนสถานะเป็น "${step.label}"`);
                        }}
                        className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                          isCurrent
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 ring-1 ring-emerald-500/30'
                            : isCompleted
                            ? 'bg-zinc-900 border-emerald-500/30 text-emerald-400'
                            : 'bg-zinc-900/50 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300'
                        }`}
                      >
                        <div className="text-[10px] font-bold">ขั้น {idx + 1}</div>
                        <div className="text-[11px] font-semibold mt-0.5 truncate">{step.shortLabel}</div>
                      </button>
                    );
                  })}
                </div>

                {(canEdit || canSave) && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-zinc-800/80">
                    <input
                      type="text"
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="หมายเหตุการเปลี่ยนสถานะ (ถ้ามี) เช่น รออะไหล่เข้าบ่ายนี้ / ทดสอบขับผ่าน..."
                      className="flex-1 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                    />
                    <select
                      aria-label="เลือกเปลี่ยนสถานะงานช่างโดยตรง"
                      value={selectedJob.status}
                      onChange={(e) => {
                        const next = e.target.value as TechnicianJobStatus;
                        onTransitionStatus(selectedJob.id, next, statusNote);
                        setStatusNote('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-200 text-xs cursor-pointer"
                    >
                      {(Object.keys(TECHNICIAN_JOB_STATUS_LABELS) as TechnicianJobStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {TECHNICIAN_JOB_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                    {getNextTechnicianJobStatus(selectedJob.status) && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = getNextTechnicianJobStatus(selectedJob.status)!;
                          onTransitionStatus(selectedJob.id, next, statusNote);
                          setStatusNote('');
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <span>
                          เลื่อนเป็น: {TECHNICIAN_JOB_STATUS_LABELS[getNextTechnicianJobStatus(selectedJob.status)!]}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Assignment & Bay Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-zinc-950/70 border border-zinc-800">
                  <label className="text-[11px] text-zinc-400 block mb-1">ช่องซ่อม (Service Bay)</label>
                  <select
                    value={selectedJob.bayCode}
                    disabled={!(canEdit || canSave)}
                    onChange={(e) => handleChangeBayOrTech({ bayCode: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs"
                  >
                    {TECH_SERVICE_BAYS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="p-3 rounded-xl bg-zinc-950/70 border border-zinc-800">
                  <label className="text-[11px] text-zinc-400 block mb-1">ช่างผู้รับผิดชอบ</label>
                  <select
                    value={selectedJob.assignedTechnicianName}
                    disabled={!(canEdit || canSave)}
                    onChange={(e) => handleChangeBayOrTech({ assignedTechnicianName: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs"
                  >
                    {technicianOptions.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="p-3 rounded-xl bg-zinc-950/70 border border-zinc-800 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-zinc-400 block">การตรวจรับรองคุณภาพ QC</span>
                    <span
                      className={`text-xs font-bold mt-1 inline-flex items-center gap-1 ${
                        selectedJob.qcPassed ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4" />
                      {selectedJob.qcPassed
                        ? `ผ่าน QC (${selectedJob.qcInspectorName || 'หัวหน้าช่าง'})`
                        : 'รอตรวจรับรอง QC'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Tasks Checklist & Parts Requisition Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Interactive Task Steps */}
                <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-zinc-100 flex items-center gap-1.5">
                      <CheckSquare className="w-4 h-4 text-emerald-400" />
                      <span>รายการขั้นตอนการทำงานของช่าง ({selectedJob.tasks.length})</span>
                    </h4>
                  </div>

                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {selectedJob.tasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        disabled={!(canEdit || canSave)}
                        onClick={() => onToggleTask(selectedJob.id, task.id)}
                        className={`w-full p-2.5 rounded-xl border text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                          task.done
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        {task.done ? (
                          <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
                        )}
                        <div className="flex-1">
                          <div className={task.done ? 'line-through opacity-80' : 'font-medium'}>
                            {task.title}
                          </div>
                          {task.done && task.completedBy && (
                            <div className="text-[10px] text-emerald-400 mt-0.5">
                              เสร็จโดย {task.completedBy}
                            </div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>

                  {(canEdit || canSave) && (
                    <div className="flex items-center gap-2 pt-2 border-t border-zinc-800">
                      <input
                        type="text"
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        placeholder="เพิ่มขั้นตอนงานย่อย..."
                        className="flex-1 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={handleAddTaskToSelected}
                        className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold cursor-pointer"
                      >
                        + เพิ่ม
                      </button>
                    </div>
                  )}
                </div>

                {/* Parts Requisition */}
                <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-3">
                  <h4 className="font-bold text-zinc-100 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-cyan-400" />
                    <span>การเบิกอะไหล่สำหรับงานซ่อม ({selectedJob.partsUsed.length})</span>
                  </h4>

                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {selectedJob.partsUsed.length === 0 ? (
                      <div className="py-6 text-center text-zinc-500 border border-dashed border-zinc-800 rounded-xl">
                        ยังไม่มีการขอเบิกอะไหล่สำหรับใบงานนี้
                      </div>
                    ) : (
                      selectedJob.partsUsed.map((part) => (
                        <div
                          key={part.id}
                          className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-zinc-200 truncate">{part.partName}</div>
                            <div className="text-[10px] text-zinc-400 font-mono">
                              {part.partNumber || '-'} • จำนวน {part.qty} {part.unit}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={part.status === 'installed' || !(canEdit || canSave)}
                            onClick={() => handleCyclePartStatus(part.id)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border shrink-0 cursor-pointer ${
                              part.status === 'installed'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : part.status === 'issued'
                                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30 hover:bg-cyan-500/25'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
                            }`}
                          >
                            {PART_STATUS_LABEL[part.status]}
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  {(canEdit || canSave) && (
                    <div className="flex items-center gap-2 pt-2 border-t border-zinc-800">
                      <select
                        value={selectedPartToAdd}
                        onChange={(e) => setSelectedPartToAdd(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs"
                      >
                        <option value="">-- เลือกอะไหล่จากคลัง --</option>
                        {partsInventory.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.partNumber} · {p.name} (คงเหลือ {p.stockQty})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={partQtyToAdd}
                        onChange={(e) => setPartQtyToAdd(Number(e.target.value) || 1)}
                        className="w-14 px-2 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs text-center"
                      />
                      <button
                        type="button"
                        onClick={handleAddPartToSelected}
                        className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold cursor-pointer whitespace-nowrap"
                      >
                        + เบิกอะไหล่
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Status History Log */}
              <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-2.5">
                <h4 className="font-bold text-zinc-100 flex items-center gap-1.5">
                  <History className="w-4 h-4 text-cyan-400" />
                  <span>ประวัติการเปลี่ยนสถานะงานซ่อมบำรุง ({selectedJob.statusHistory.length})</span>
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {[...selectedJob.statusHistory].reverse().map((h) => (
                    <div
                      key={h.id}
                      className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] space-y-1"
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        {h.fromStatus ? (
                          <>
                            <span className="text-zinc-400">{TECHNICIAN_JOB_STATUS_LABELS[h.fromStatus]}</span>
                            <ArrowRight className="w-3 h-3 text-zinc-500" />
                          </>
                        ) : (
                          <span className="text-zinc-500">เริ่มต้น:</span>
                        )}
                        <span className="text-emerald-400">{TECHNICIAN_JOB_STATUS_LABELS[h.toStatus]}</span>
                      </div>
                      <div className="text-[10px] text-zinc-400 flex items-center justify-between gap-2">
                        <span>โดย {h.changedByName}</span>
                        <span className="tabular-nums">
                          {new Date(h.changedAt).toLocaleString('th-TH', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </span>
                      </div>
                      {h.note && <p className="text-[10px] text-zinc-300">{h.note}</p>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
