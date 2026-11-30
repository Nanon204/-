import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Wrench,
  Plus,
  CheckCircle2,
  Clock,
  Car,
  User,
  Phone,
  FileText,
  X,
  Search,
  Zap,
  Fuel,
  BatteryCharging,
  AlertTriangle,
  Printer,
  Edit2,
  Trash2,
  Package,
  ClipboardList,
  ArrowRight,
  RotateCcw,
  History,
  Gauge,
  Calendar,
} from 'lucide-react';
import {
  IssueDiagnosisJob,
  DiagnosisCheckStep,
  Vehicle,
  User as AppUser,
  ModulePermissions,
  CarBrandItem,
  PartInventoryItem,
  OrganizationSettings,
  VehiclePowertrainType,
} from '../types';
import {
  normalizePlate,
  hasPermission,
  getDiagnosisJobStatusBadgeMeta,
  getDiagnosisJobStatusHistory,
  getBrandSupportedPowertrains,
  findMatchingCarBrand,
  getModelsForBrand,
  getProductionYearsForModel,
  inferVehiclePowertrain,
  POWERTRAIN_LABELS,
  DIAGNOSIS_SYSTEM_CATEGORIES,
  DIAGNOSIS_SYMPTOM_PRESETS,
  DIAGNOSIS_DTC_HINTS,
  DIAGNOSIS_PRIORITY_META,
  getDefaultDiagnosticSteps,
  inferDiagnosisJobPowertrain,
  filterDiagnosisJobs,
  summarizeDiagnosisJobs,
} from '../utils/evServiceLogic';
import { ServiceLifecycleTimeline } from './ServiceLifecycleTimeline';

interface IssueDiagnosisViewProps {
  jobs: IssueDiagnosisJob[];
  vehicles: Vehicle[];
  supportedBrands?: CarBrandItem[];
  partsInventory?: PartInventoryItem[];
  allUsers?: AppUser[];
  settings?: OrganizationSettings;
  onSaveJob: (job: IssueDiagnosisJob) => void;
  onUpdateJobStatus: (jobId: string, status: IssueDiagnosisJob['status'], note?: string) => void;
  onDeleteJob?: (jobId: string) => void;
  currentUser: AppUser;
  permissionsMatrix: ModulePermissions[];
  autoOpenModalNonce?: number | null;
  onConsumeAutoOpenModal?: () => void;
}

const POWERTRAIN_BADGE_STYLES: Record<
  VehiclePowertrainType,
  { label: string; short: string; badgeClass: string; activeBtnClass: string }
> = {
  EV: {
    label: 'รถไฟฟ้า (EV)',
    short: 'รถไฟฟ้า EV',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
    activeBtnClass: 'bg-cyan-600/20 text-cyan-200 border-cyan-500 ring-1 ring-cyan-500/40',
  },
  HYBRID: {
    label: 'รถไฮบริด (Hybrid)',
    short: 'รถไฮบริด Hybrid',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
    activeBtnClass: 'bg-purple-600/20 text-purple-200 border-purple-500 ring-1 ring-purple-500/40',
  },
  ICE: {
    label: 'รถน้ำมัน (ICE)',
    short: 'รถน้ำมัน ICE',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    activeBtnClass: 'bg-amber-600/20 text-amber-200 border-amber-500 ring-1 ring-amber-500/40',
  },
};

const renderPowertrainIcon = (pt: VehiclePowertrainType, className = 'w-3.5 h-3.5') => {
  if (pt === 'EV') return <Zap className={className} />;
  if (pt === 'HYBRID') return <BatteryCharging className={className} />;
  return <Fuel className={className} />;
};

const NEXT_STATUS_MAP: Partial<Record<IssueDiagnosisJob['status'], { next: IssueDiagnosisJob['status']; label: string }>> = {
  pending: { next: 'diagnosing', label: 'เริ่มวินิจฉัย' },
  diagnosing: { next: 'waiting_parts', label: 'ส่งรออะไหล่' },
  waiting_parts: { next: 'testing', label: 'ทดสอบหลังซ่อม' },
  testing: { next: 'completed', label: 'ปิดงานซ่อมเสร็จสิ้น' },
};

export const IssueDiagnosisView: React.FC<IssueDiagnosisViewProps> = ({
  jobs,
  vehicles,
  supportedBrands = [],
  partsInventory = [],
  allUsers = [],
  settings,
  onSaveJob,
  onUpdateJobStatus,
  onDeleteJob,
  currentUser,
  permissionsMatrix,
  autoOpenModalNonce,
  onConsumeAutoOpenModal,
}) => {
  const [selectedJob, setSelectedJob] = useState<IssueDiagnosisJob | null>(jobs[0] || null);
  const activeSelectedJob = selectedJob
    ? jobs.find((j) => j.id === selectedJob.id) || jobs[0] || null
    : jobs[0] || null;

  // Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterBrandId, setFilterBrandId] = useState<string>('ALL');
  const [filterPowertrain, setFilterPowertrain] = useState<'ALL' | VehiclePowertrainType>('ALL');
  const [filterPriority, setFilterPriority] = useState<'ALL' | NonNullable<IssueDiagnosisJob['priority']>>('ALL');
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterPlate, setFilterPlate] = useState<string>('');

  // Status History Popover State
  const [openHistoryTarget, setOpenHistoryTarget] = useState<{
    key: string;
    job: IssueDiagnosisJob;
  } | null>(null);
  const [historyPopoverCoords, setHistoryPopoverCoords] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const historyPopoverContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openHistoryTarget) return;
    const handlePointerDown = (event: MouseEvent) => {
      const targetEl = event.target as HTMLElement | null;
      if (targetEl?.closest('[data-history-trigger="true"]')) return;
      if (
        historyPopoverContainerRef.current &&
        !historyPopoverContainerRef.current.contains(event.target as Node)
      ) {
        setOpenHistoryTarget(null);
        setHistoryPopoverCoords(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenHistoryTarget(null);
        setHistoryPopoverCoords(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openHistoryTarget]);

  const handleToggleHistoryPopover = (
    e: React.MouseEvent<HTMLButtonElement>,
    targetKey: string,
    job: IssueDiagnosisJob
  ) => {
    e.stopPropagation();
    if (openHistoryTarget?.key === targetKey) {
      setOpenHistoryTarget(null);
      setHistoryPopoverCoords(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const popoverWidth = Math.min(320, window.innerWidth - 24);
    const estimatedHeight = 290;
    const showAbove = rect.bottom + estimatedHeight > window.innerHeight - 16;
    const computedTop = showAbove
      ? Math.max(12, rect.top - estimatedHeight - 6)
      : Math.min(window.innerHeight - estimatedHeight - 12, rect.bottom + 6);
    const computedLeft = Math.max(
      12,
      Math.min(window.innerWidth - popoverWidth - 12, rect.right - popoverWidth)
    );
    setHistoryPopoverCoords({
      top: computedTop,
      left: computedLeft,
      width: popoverWidth,
    });
    setOpenHistoryTarget({ key: targetKey, job });
  };

  // Create / Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [printPreviewJob, setPrintPreviewJob] = useState<IssueDiagnosisJob | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Form Fields
  const [plateInput, setPlateInput] = useState('');
  const [matchedVehicle, setMatchedVehicle] = useState<Vehicle | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedBrandName, setSelectedBrandName] = useState('');
  const [formVehicleType, setFormVehicleType] = useState<VehiclePowertrainType>('EV');
  const [formModel, setFormModel] = useState('');
  const [customModelMode, setCustomModelMode] = useState(false);
  const [formYear, setFormYear] = useState<number>(new Date().getFullYear());
  const [mileageKm, setMileageKm] = useState<number>(0);
  const [systemCategory, setSystemCategory] = useState<string>(DIAGNOSIS_SYSTEM_CATEGORIES.EV[0]);
  const [priority, setPriority] = useState<NonNullable<IssueDiagnosisJob['priority']>>('normal');
  const [symptom, setSymptom] = useState('');
  const [initialDiagnosis, setInitialDiagnosis] = useState('');
  const [troubleCodes, setTroubleCodes] = useState('');
  const [actionTaken, setActionTaken] = useState('');
  const [technician, setTechnician] = useState(currentUser.name);
  const [customTechMode, setCustomTechMode] = useState(false);
  const [laborCost, setLaborCost] = useState<number>(600);
  const [parts, setParts] = useState<
    { partId?: string; partNumber?: string; name: string; qty: number; unitPrice: number }[]
  >([{ name: '', qty: 1, unitPrice: 0 }]);
  const [diagnosticChecklist, setDiagnosticChecklist] = useState<DiagnosisCheckStep[]>(
    getDefaultDiagnosticSteps('EV')
  );
  const [selectedInventoryPartId, setSelectedInventoryPartId] = useState('');

  const canSave = hasPermission(currentUser.role, 'issue_diagnosis', 'save', permissionsMatrix);
  const canEdit = hasPermission(currentUser.role, 'issue_diagnosis', 'edit', permissionsMatrix);

  const enabledBrands = useMemo(
    () => (supportedBrands || []).filter((b) => b.enabled),
    [supportedBrands]
  );

  const selectedFilterBrand = useMemo(
    () => enabledBrands.find((b) => b.id === filterBrandId) || null,
    [enabledBrands, filterBrandId]
  );

  const allowedFilterPowertrains: VehiclePowertrainType[] = useMemo(() => {
    if (!selectedFilterBrand) return ['EV', 'HYBRID', 'ICE'];
    return getBrandSupportedPowertrains(selectedFilterBrand);
  }, [selectedFilterBrand]);

  // Modal Brand & Cascading Powertrain / Models / Years
  const matchedModalBrandObj = useMemo(() => {
    if (!selectedBrandName) return undefined;
    return (
      findMatchingCarBrand(selectedBrandName, enabledBrands) ||
      findMatchingCarBrand(selectedBrandName, supportedBrands)
    );
  }, [selectedBrandName, enabledBrands, supportedBrands]);

  const allowedModalPowertrains: VehiclePowertrainType[] = useMemo(() => {
    if (matchedModalBrandObj) {
      return getBrandSupportedPowertrains(matchedModalBrandObj);
    }
    if (enabledBrands.length > 0) {
      const set = new Set<VehiclePowertrainType>();
      enabledBrands.forEach((b) => getBrandSupportedPowertrains(b).forEach((p) => set.add(p)));
      const ordered = (['EV', 'HYBRID', 'ICE'] as VehiclePowertrainType[]).filter((p) => set.has(p));
      if (ordered.length > 0) return ordered;
    }
    return ['EV', 'HYBRID', 'ICE'];
  }, [matchedModalBrandObj, enabledBrands]);

  const availableModels = useMemo(() => {
    if (!selectedBrandName) return [];
    const byPt = getModelsForBrand(supportedBrands, selectedBrandName, formVehicleType, {
      allowDisabledBrand: true,
    });
    if (byPt.length > 0) return byPt;
    return getModelsForBrand(supportedBrands, selectedBrandName, 'ALL', {
      allowDisabledBrand: true,
    });
  }, [supportedBrands, selectedBrandName, formVehicleType]);

  const availableYears = useMemo(() => {
    if (!selectedBrandName) {
      const curr = new Date().getFullYear();
      return Array.from({ length: 16 }, (_, idx) => curr - idx);
    }
    return getProductionYearsForModel(supportedBrands, selectedBrandName, formModel, 2012, 2026);
  }, [supportedBrands, selectedBrandName, formModel]);

  const technicianChoices = useMemo(() => {
    const names = new Set<string>();
    allUsers.forEach((u) => {
      if (u.name?.trim()) names.add(u.name.trim());
    });
    if (currentUser.name?.trim()) names.add(currentUser.name.trim());
    jobs.forEach((j) => {
      if (j.technician?.trim()) names.add(j.technician.trim());
    });
    return Array.from(names);
  }, [allUsers, currentUser.name, jobs]);

  const compatibleInventoryParts = useMemo(() => {
    const brandLower = selectedBrandName.trim().toLowerCase();
    const baseBrand = brandLower.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    return partsInventory.filter((p) => {
      const ptOk = p.vehicleType === 'ALL' || p.vehicleType === formVehicleType;
      if (!brandLower) return ptOk;
      const pBrand = (p.brand || '').trim().toLowerCase();
      const brandOk =
        pBrand === 'all' ||
        pBrand === 'ทุกยี่ห้อ' ||
        pBrand.includes(brandLower) ||
        (baseBrand.length >= 2 && pBrand.includes(baseBrand));
      return ptOk && brandOk;
    });
  }, [partsInventory, selectedBrandName, formVehicleType]);

  // Summary & Filtered list
  const summary = useMemo(
    () => summarizeDiagnosisJobs(jobs, vehicles, supportedBrands),
    [jobs, vehicles, supportedBrands]
  );

  const filteredJobs = useMemo(
    () =>
      filterDiagnosisJobs(
        jobs,
        {
          searchQuery,
          statusFilter: filterStatus,
          powertrainFilter: filterPowertrain,
          brandFilter: filterBrandId,
          priorityFilter: filterPriority,
          dateFilter: filterDate,
          licensePlateFilter: filterPlate,
        },
        vehicles,
        supportedBrands
      ),
    [
      jobs,
      searchQuery,
      filterStatus,
      filterPowertrain,
      filterBrandId,
      filterPriority,
      filterDate,
      filterPlate,
      vehicles,
      supportedBrands,
    ]
  );

  const resetAndOpenCreateModal = () => {
    const defaultBrand =
      selectedFilterBrand ||
      (filterPowertrain !== 'ALL'
        ? enabledBrands.find((b) => getBrandSupportedPowertrains(b).includes(filterPowertrain))
        : undefined) ||
      enabledBrands[0];

    const initialBrandName = defaultBrand ? defaultBrand.name : '';
    const allowedPts = defaultBrand
      ? getBrandSupportedPowertrains(defaultBrand)
      : (['EV', 'HYBRID', 'ICE'] as VehiclePowertrainType[]);
    const initialPt =
      filterPowertrain !== 'ALL' && allowedPts.includes(filterPowertrain)
        ? filterPowertrain
        : allowedPts[0];

    const initialModels = initialBrandName
      ? getModelsForBrand(supportedBrands, initialBrandName, initialPt, { allowDisabledBrand: true })
      : [];
    const firstModel = initialModels[0]?.name || '';
    const years = initialBrandName
      ? getProductionYearsForModel(supportedBrands, initialBrandName, firstModel, 2012, 2026)
      : [2026];

    setEditingJobId(null);
    setFormError(null);
    setPlateInput('');
    setMatchedVehicle(null);
    setCustomerName('');
    setPhone('');
    setSelectedBrandName(initialBrandName);
    setFormVehicleType(initialPt);
    setFormModel(firstModel);
    setCustomModelMode(initialModels.length === 0);
    setFormYear(years[0] || new Date().getFullYear());
    setMileageKm(0);
    setSystemCategory(DIAGNOSIS_SYSTEM_CATEGORIES[initialPt][0]);
    setPriority('normal');
    setSymptom('');
    setInitialDiagnosis('');
    setTroubleCodes('');
    setActionTaken('');
    setTechnician(currentUser.name);
    setCustomTechMode(false);
    setLaborCost(600);
    setParts([{ name: '', qty: 1, unitPrice: 0 }]);
    setSelectedInventoryPartId('');
    setDiagnosticChecklist(getDefaultDiagnosticSteps(initialPt));
    setIsModalOpen(true);
  };

  const openEditModal = (job: IssueDiagnosisJob) => {
    const pt = inferDiagnosisJobPowertrain(job, vehicles, supportedBrands);
    const matchedBrand = findMatchingCarBrand(job.brand || job.carModel || '', supportedBrands);
    const resolvedBrandName = job.brand || matchedBrand?.name || '';
    const models = resolvedBrandName
      ? getModelsForBrand(supportedBrands, resolvedBrandName, pt, { allowDisabledBrand: true })
      : [];
    const resolvedModel =
      job.model ||
      (matchedBrand
        ? job.carModel.replace(matchedBrand.name, '').trim()
        : job.carModel);
    const isListedModel = models.some(
      (m) => m.name.trim().toLowerCase() === (resolvedModel || '').trim().toLowerCase()
    );

    setEditingJobId(job.id);
    setFormError(null);
    setPlateInput(job.licensePlate);
    const foundVeh = vehicles.find(
      (v) => normalizePlate(v.licensePlate) === normalizePlate(job.licensePlate)
    );
    setMatchedVehicle(foundVeh || null);
    setCustomerName(job.customerName);
    setPhone(job.phone);
    setSelectedBrandName(resolvedBrandName);
    setFormVehicleType(pt);
    setFormModel(resolvedModel || '');
    setCustomModelMode(Boolean(resolvedModel) && !isListedModel);
    setFormYear(job.year || foundVeh?.year || new Date().getFullYear());
    setMileageKm(job.mileageKm ?? foundVeh?.currentMileageKm ?? 0);
    setSystemCategory(job.systemCategory || DIAGNOSIS_SYSTEM_CATEGORIES[pt][0]);
    setPriority(job.priority || 'normal');
    setSymptom(job.symptomReported);
    setInitialDiagnosis(job.initialDiagnosis || '');
    setTroubleCodes(job.troubleCodes || '');
    setActionTaken(job.actionTaken || '');
    setTechnician(job.technician || currentUser.name);
    setCustomTechMode(!technicianChoices.includes(job.technician || currentUser.name));
    setLaborCost(job.totalLaborCost || 0);
    setParts(
      job.partsReplaced && job.partsReplaced.length > 0
        ? job.partsReplaced.map((p) => ({ ...p }))
        : [{ name: '', qty: 1, unitPrice: 0 }]
    );
    setSelectedInventoryPartId('');
    setDiagnosticChecklist(
      job.diagnosticChecklist && job.diagnosticChecklist.length > 0
        ? job.diagnosticChecklist.map((c) => ({ ...c }))
        : getDefaultDiagnosticSteps(pt)
    );
    setIsModalOpen(true);
  };

  React.useEffect(() => {
    if (autoOpenModalNonce) {
      resetAndOpenCreateModal();
      if (onConsumeAutoOpenModal) onConsumeAutoOpenModal();
    }
  }, [autoOpenModalNonce]);

  const handleFilterBrandChange = (brandId: string) => {
    setFilterBrandId(brandId);
    if (brandId === 'ALL') return;
    const bObj = enabledBrands.find((b) => b.id === brandId);
    if (bObj) {
      const allowed = getBrandSupportedPowertrains(bObj);
      if (filterPowertrain !== 'ALL' && !allowed.includes(filterPowertrain)) {
        setFilterPowertrain(allowed[0]);
      }
    }
  };

  const handlePlateChange = (val: string) => {
    setPlateInput(val);
    const norm = normalizePlate(val);
    const found = vehicles.find((v) => normalizePlate(v.licensePlate) === norm);
    setMatchedVehicle(found || null);

    if (found) {
      setCustomerName(found.customerName);
      setPhone(found.phone);
      const matchedB =
        findMatchingCarBrand(found.brand, enabledBrands) ||
        findMatchingCarBrand(found.brand, supportedBrands);
      const bName = matchedB ? matchedB.name : found.brand;
      const inferredPt = inferVehiclePowertrain(found, supportedBrands);
      const allowedPts = matchedB
        ? getBrandSupportedPowertrains(matchedB)
        : (['EV', 'HYBRID', 'ICE'] as VehiclePowertrainType[]);
      const nextPt = allowedPts.includes(inferredPt) ? inferredPt : allowedPts[0];

      setSelectedBrandName(bName);
      setFormVehicleType(nextPt);
      const models = getModelsForBrand(supportedBrands, bName, nextPt, { allowDisabledBrand: true });
      const exactModel = models.find(
        (m) => m.name.trim().toLowerCase() === (found.model || '').trim().toLowerCase()
      );
      setFormModel(exactModel ? exactModel.name : found.model || '');
      setCustomModelMode(Boolean(found.model) && !exactModel);
      setFormYear(found.year || new Date().getFullYear());
      setMileageKm(found.currentMileageKm || 0);
      setSystemCategory(DIAGNOSIS_SYSTEM_CATEGORIES[nextPt][0]);
      if (!editingJobId) {
        setDiagnosticChecklist(getDefaultDiagnosticSteps(nextPt));
      }
    }
  };

  const handleModalBrandChange = (nextBrandName: string) => {
    setSelectedBrandName(nextBrandName);
    const bObj =
      findMatchingCarBrand(nextBrandName, enabledBrands) ||
      findMatchingCarBrand(nextBrandName, supportedBrands);
    const allowedPts = bObj
      ? getBrandSupportedPowertrains(bObj)
      : (['EV', 'HYBRID', 'ICE'] as VehiclePowertrainType[]);
    const nextPt = allowedPts.includes(formVehicleType) ? formVehicleType : allowedPts[0];
    if (nextPt !== formVehicleType) {
      setFormVehicleType(nextPt);
      setSystemCategory(DIAGNOSIS_SYSTEM_CATEGORIES[nextPt][0]);
      if (!editingJobId) {
        setDiagnosticChecklist(getDefaultDiagnosticSteps(nextPt));
      }
    }
    const models = nextBrandName
      ? getModelsForBrand(supportedBrands, nextBrandName, nextPt, { allowDisabledBrand: true })
      : [];
    if (models.length > 0) {
      setFormModel(models[0].name);
      setCustomModelMode(false);
      const yrs = getProductionYearsForModel(supportedBrands, nextBrandName, models[0].name, 2012, 2026);
      if (yrs.length > 0) setFormYear(yrs[0]);
    } else {
      setFormModel('');
      setCustomModelMode(true);
    }
  };

  const handleModalPowertrainChange = (nextPt: VehiclePowertrainType) => {
    if (!allowedModalPowertrains.includes(nextPt)) return;
    setFormVehicleType(nextPt);
    setSystemCategory(DIAGNOSIS_SYSTEM_CATEGORIES[nextPt][0]);
    if (!editingJobId) {
      setDiagnosticChecklist(getDefaultDiagnosticSteps(nextPt));
    }
    if (selectedBrandName) {
      const models = getModelsForBrand(supportedBrands, selectedBrandName, nextPt, {
        allowDisabledBrand: true,
      });
      if (models.length > 0) {
        const keepCurrent = models.some(
          (m) => m.name.trim().toLowerCase() === formModel.trim().toLowerCase()
        );
        if (!keepCurrent) {
          setFormModel(models[0].name);
          setCustomModelMode(false);
          const yrs = getProductionYearsForModel(
            supportedBrands,
            selectedBrandName,
            models[0].name,
            2012,
            2026
          );
          if (yrs.length > 0) setFormYear(yrs[0]);
        }
      }
    }
  };

  const handleModelSelectChange = (val: string) => {
    if (val === '__custom__') {
      setCustomModelMode(true);
      setFormModel('');
      return;
    }
    setCustomModelMode(false);
    setFormModel(val);
    if (selectedBrandName) {
      const yrs = getProductionYearsForModel(supportedBrands, selectedBrandName, val, 2012, 2026);
      if (yrs.length > 0 && !yrs.includes(formYear)) {
        setFormYear(yrs[0]);
      }
    }
  };

  const handleAddPartRow = () => {
    setParts((prev) => [...prev, { name: '', qty: 1, unitPrice: 0 }]);
  };

  const handleAddInventoryPart = (partId: string) => {
    setSelectedInventoryPartId(partId);
    if (!partId) return;
    const found = partsInventory.find((p) => p.id === partId);
    if (!found) return;
    setParts((prev) => {
      const withoutBlankOnly =
        prev.length === 1 && !prev[0].name.trim() && !prev[0].partId ? [] : prev;
      const existingIdx = withoutBlankOnly.findIndex((p) => p.partId === found.id);
      if (existingIdx >= 0) {
        return withoutBlankOnly.map((p, idx) =>
          idx === existingIdx ? { ...p, qty: (p.qty || 1) + 1 } : p
        );
      }
      return [
        ...withoutBlankOnly,
        {
          partId: found.id,
          partNumber: found.partNumber,
          name: `${found.name} (${found.partNumber})`,
          qty: 1,
          unitPrice: found.sellingPrice || 0,
        },
      ];
    });
    setSelectedInventoryPartId('');
  };

  const handleRemovePartRow = (idx: number) => {
    setParts((prev) => prev.filter((_, i) => i !== idx));
  };

  const handlePartChange = (idx: number, field: string, val: string | number) => {
    setParts((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: val };
      return copy;
    });
  };

  const handleChecklistStepResult = (
    stepId: string,
    result: DiagnosisCheckStep['result']
  ) => {
    setDiagnosticChecklist((prev) =>
      prev.map((s) => (s.id === stepId ? { ...s, result } : s))
    );
  };

  const handleInlineChecklistToggle = (
    job: IssueDiagnosisJob,
    stepId: string,
    nextResult: DiagnosisCheckStep['result']
  ) => {
    if (!canSave && !canEdit) return;
    const baseSteps =
      job.diagnosticChecklist && job.diagnosticChecklist.length > 0
        ? job.diagnosticChecklist
        : getDefaultDiagnosticSteps(inferDiagnosisJobPowertrain(job, vehicles, supportedBrands));
    const updatedSteps = baseSteps.map((s) =>
      s.id === stepId ? { ...s, result: nextResult } : s
    );
    const updatedJob: IssueDiagnosisJob = {
      ...job,
      diagnosticChecklist: updatedSteps,
      updatedAt: new Date().toISOString(),
    };
    onSaveJob(updatedJob);
    setSelectedJob(updatedJob);
  };

  const calculatePartsCost = () => {
    return parts.reduce((sum, p) => sum + (Number(p.qty) || 0) * (Number(p.unitPrice) || 0), 0);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!plateInput.trim()) {
      setFormError('กรุณากรอกหมายเลขทะเบียนรถยนต์');
      return;
    }
    if (!selectedBrandName.trim()) {
      setFormError('กรุณาเลือกยี่ห้อรถที่เปิดให้บริการ');
      return;
    }
    if (!symptom.trim()) {
      setFormError('กรุณาระบุอาการที่ลูกค้าแจ้ง');
      return;
    }

    const validParts = parts
      .filter((p) => p.name.trim() !== '')
      .map((p) => ({
        ...p,
        qty: Math.max(1, Number(p.qty) || 1),
        unitPrice: Math.max(0, Number(p.unitPrice) || 0),
      }));
    const partsCost = validParts.reduce((sum, p) => sum + p.qty * p.unitPrice, 0);
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.split('T')[0];

    const displayCarModel = [selectedBrandName.trim(), formModel.trim()]
      .filter(Boolean)
      .join(' ');

    const existingJob = editingJobId ? jobs.find((j) => j.id === editingJobId) : undefined;

    const currentYear = new Date().getFullYear();
    const maxYearSeq = jobs.reduce((max, j) => {
      const match = j.jobNumber.match(/^JOB-(\d{4})-(\d+)$/);
      if (match && Number(match[1]) === currentYear) {
        return Math.max(max, Number(match[2]) || 0);
      }
      return max;
    }, 0);
    const nextJobNumber = `JOB-${currentYear}-${String(Math.max(maxYearSeq, jobs.length) + 1).padStart(4, '0')}`;

    const savedJob: IssueDiagnosisJob = existingJob
      ? {
          ...existingJob,
          vehicleId: matchedVehicle?.id || existingJob.vehicleId,
          vehicleType: formVehicleType,
          licensePlate: plateInput.trim(),
          customerName: customerName.trim() || matchedVehicle?.customerName || 'ลูกค้าศูนย์บริการ',
          phone: phone.trim() || matchedVehicle?.phone || '-',
          brand: selectedBrandName.trim(),
          model: formModel.trim() || undefined,
          year: formYear || undefined,
          mileageKm: Number(mileageKm) || 0,
          carModel: displayCarModel || existingJob.carModel,
          systemCategory,
          priority,
          symptomReported: symptom.trim(),
          initialDiagnosis: initialDiagnosis.trim(),
          troubleCodes: troubleCodes.trim(),
          actionTaken: actionTaken.trim(),
          partsReplaced: validParts,
          diagnosticChecklist,
          technician: technician.trim() || currentUser.name,
          totalLaborCost: Math.max(0, Number(laborCost) || 0),
          totalPartsCost: partsCost,
          updatedAt: nowIso,
        }
      : {
          id: `job-${Date.now()}`,
          jobNumber: nextJobNumber,
          vehicleId: matchedVehicle?.id,
          vehicleType: formVehicleType,
          licensePlate: plateInput.trim(),
          customerName: customerName.trim() || matchedVehicle?.customerName || 'ลูกค้าศูนย์บริการ',
          phone: phone.trim() || matchedVehicle?.phone || '-',
          brand: selectedBrandName.trim(),
          model: formModel.trim() || undefined,
          year: formYear || undefined,
          mileageKm: Number(mileageKm) || 0,
          carModel: displayCarModel || 'รถยนต์ลูกค้า',
          systemCategory,
          priority,
          symptomReported: symptom.trim(),
          initialDiagnosis: initialDiagnosis.trim(),
          troubleCodes: troubleCodes.trim(),
          actionTaken: actionTaken.trim(),
          partsReplaced: validParts,
          diagnosticChecklist,
          statusHistory: [
            {
              id: `jhist-init-${Date.now()}`,
              toStatus: 'pending',
              changedAt: nowIso,
              changedByName: currentUser.name,
              note: `เปิดใบงานตรวจเช็คแก้ไขปัญหา (${POWERTRAIN_LABELS[formVehicleType]})`,
            },
          ],
          technician: technician.trim() || currentUser.name,
          status: 'pending',
          totalLaborCost: Math.max(0, Number(laborCost) || 0),
          totalPartsCost: partsCost,
          createdAt: todayStr,
          updatedAt: nowIso,
        };

    onSaveJob(savedJob);
    setSelectedJob(savedJob);
    setIsModalOpen(false);
  };

  const getStatusBadge = (st: IssueDiagnosisJob['status']) => getDiagnosisJobStatusBadgeMeta(st);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    filterStatus !== 'all' ||
    filterBrandId !== 'ALL' ||
    filterPowertrain !== 'ALL' ||
    filterPriority !== 'ALL' ||
    filterDate !== '' ||
    filterPlate.trim() !== '';

  const clearAllFilters = () => {
    setSearchQuery('');
    setFilterStatus('all');
    setFilterBrandId('ALL');
    setFilterPowertrain('ALL');
    setFilterPriority('ALL');
    setFilterDate('');
    setFilterPlate('');
  };

  return (
    <div className="space-y-5">
      {/* Header & Primary Action */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <div className="flex items-start sm:items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-100">
              ระบบตรวจเช็คงานแก้ไขปัญหาและบันทึกข้อมูล (Issue Diagnosis)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              รองรับการตรวจวิเคราะห์และซ่อมบำรุงครบวงจร ทั้งรถไฟฟ้า (EV), รถไฮบริด (Hybrid) และรถน้ำมัน (ICE) อ้างอิงยี่ห้อรถที่เปิดบริการ
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {canSave && (
            <button
              type="button"
              onClick={resetAndOpenCreateModal}
              className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-md shadow-emerald-600/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>เปิดใบงานตรวจเช็คแก้ไขปัญหา</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>ใบงานทั้งหมด</span>
            <ClipboardList className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-2xl font-bold text-slate-100 mt-1">{summary.total}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            มูลค่างานรวม {summary.totalRevenue.toLocaleString()} บาท
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>กำลังดำเนินการซ่อม</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-400 mt-1">{summary.openCount}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            งานเร่งด่วน/ฉุกเฉิน {summary.urgentCount} ใบงาน
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>ซ่อมเสร็จสิ้น</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{summary.completedCount}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            พร้อมส่งมอบคืนลูกค้า
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
            <span>แยกตามระบบขับเคลื่อน</span>
            <Car className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <span className="px-2 py-0.5 rounded-md border bg-cyan-500/15 text-cyan-300 border-cyan-500/30">
              EV {summary.evCount}
            </span>
            <span className="px-2 py-0.5 rounded-md border bg-purple-500/15 text-purple-300 border-purple-500/30">
              Hybrid {summary.hybridCount}
            </span>
            <span className="px-2 py-0.5 rounded-md border bg-amber-500/15 text-amber-300 border-amber-500/30">
              ICE {summary.iceCount}
            </span>
          </div>
        </div>
      </div>

      {/* Filter Bar Linked to Supported Car Brands & Powertrains */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
        {/* Row 1: Powertrain Quick Switcher + Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 shrink-0" role="group" aria-label="กรองตามประเภทระบบขับเคลื่อน">
            <button
              type="button"
              onClick={() => setFilterPowertrain('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                filterPowertrain === 'ALL'
                  ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/50'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              ทุกประเภท ({jobs.length})
            </button>
            {(['EV', 'HYBRID', 'ICE'] as VehiclePowertrainType[]).map((pt) => {
              const isAllowedByBrand = allowedFilterPowertrains.includes(pt);
              const count = pt === 'EV' ? summary.evCount : pt === 'HYBRID' ? summary.hybridCount : summary.iceCount;
              const isActive = filterPowertrain === pt;
              return (
                <button
                  key={pt}
                  type="button"
                  disabled={!isAllowedByBrand}
                  onClick={() => setFilterPowertrain(pt)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed ${
                    isActive
                      ? POWERTRAIN_BADGE_STYLES[pt].activeBtnClass
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {renderPowertrainIcon(pt)}
                  <span>{POWERTRAIN_BADGE_STYLES[pt].label}</span>
                  <span className="text-[10px] opacity-80">({count})</span>
                </button>
              );
            })}
          </div>

          <div className="relative flex-1 min-w-[260px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="ค้นหาใบงานตรวจเช็คแก้ไขปัญหา"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหา ทะเบียน / รหัส DTC / ลูกค้า / รุ่นรถ..."
              className="w-full pl-8 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Row 2: License Plate, Date, Status, Supported Car Brand, Priority & Reset */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-slate-800/70">
          <div className="relative min-w-[170px]">
            <Car className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="กรองตามหมายเลขทะเบียนรถ"
              value={filterPlate}
              onChange={(e) => setFilterPlate(e.target.value)}
              placeholder="กรองเลขทะเบียนรถ..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="relative">
            <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="date"
              aria-label="กรองตามวันที่ใบงาน"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              title="กรองตามวันที่เปิดใบงาน"
              className="pl-8 pr-2.5 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
            />
          </div>

          <select
            aria-label="กรองตามสถานะใบงาน"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="all">ทุกสถานะงานซ่อม</option>
            <option value="pending">รอดำเนินการ</option>
            <option value="diagnosing">กำลังวินิจฉัย</option>
            <option value="waiting_parts">รออะไหล่</option>
            <option value="testing">ทดสอบระบบหลังซ่อม</option>
            <option value="completed">ซ่อมเสร็จสิ้น</option>
          </select>

          <select
            aria-label="กรองตามยี่ห้อรถที่เปิดบริการ"
            value={filterBrandId}
            onChange={(e) => handleFilterBrandChange(e.target.value)}
            className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="ALL">ทุกยี่ห้อที่เปิดบริการ ({enabledBrands.length})</option>
            {enabledBrands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({getBrandSupportedPowertrains(b).map((p) => POWERTRAIN_LABELS[p]).join('/')})
              </option>
            ))}
          </select>

          <select
            aria-label="กรองตามความเร่งด่วน"
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value as typeof filterPriority)}
            className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="ALL">ทุกระดับความด่วน</option>
            <option value="urgent">ฉุกเฉิน / รอรับด่วน</option>
            <option value="high">เร่งด่วน</option>
            <option value="normal">ปกติ</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>ล้างตัวกรอง</span>
            </button>
          )}
        </div>
      </div>

      {/* Grid: List + Detail Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Side: Job Cards List */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400 px-1 font-medium">
            <span>ใบสั่งซ่อมตรวจเช็ค ({filteredJobs.length} ใบ)</span>
            {selectedFilterBrand && (
              <span className="text-[11px] text-emerald-400">
                ยี่ห้อ: {selectedFilterBrand.name}
              </span>
            )}
          </div>

          {filteredJobs.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
              <Wrench className="w-10 h-10 mx-auto text-slate-700" />
              <p className="text-xs text-slate-400">
                ไม่พบใบงานตรวจเช็คแก้ไขปัญหาที่ตรงกับเงื่อนไขการค้นหา
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                >
                  แสดงใบงานทั้งหมด
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[720px] overflow-y-auto pr-1">
              {filteredJobs.map((job) => {
                const isSelected = activeSelectedJob?.id === job.id;
                const badge = getStatusBadge(job.status);
                const pt = inferDiagnosisJobPowertrain(job, vehicles, supportedBrands);
                const ptStyle = POWERTRAIN_BADGE_STYLES[pt];
                const prio = job.priority || 'normal';

                const isCardHistoryOpen = openHistoryTarget?.key === `card-${job.id}`;

                return (
                  <div
                    key={job.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedJob(job)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedJob(job);
                      }
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-slate-800/80 border-emerald-500 shadow-md ring-1 ring-emerald-500/30'
                        : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-amber-400">
                            {job.jobNumber}
                          </span>
                          <span className="inline-flex px-2 py-0.5 rounded bg-slate-950 border border-slate-700 font-bold text-xs text-slate-100">
                            {job.licensePlate}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${ptStyle.badgeClass}`}
                          >
                            {renderPowertrainIcon(pt, 'w-3 h-3')}
                            <span>{ptStyle.short}</span>
                          </span>
                          {prio !== 'normal' && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${DIAGNOSIS_PRIORITY_META[prio].className}`}
                            >
                              {DIAGNOSIS_PRIORITY_META[prio].label}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-slate-200 mt-1.5 truncate">
                          {job.carModel}
                          {job.year ? ` (${job.year})` : ''}
                        </div>
                        <p className="text-[11px] text-slate-400 line-clamp-1 mt-1">
                          {job.symptomReported}
                        </p>
                      </div>

                      <div className="inline-flex items-center gap-1 shrink-0">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${badge.className}`}>
                          {badge.label}
                        </span>
                        <button
                          type="button"
                          data-history-trigger="true"
                          onClick={(e) => handleToggleHistoryPopover(e, `card-${job.id}`, job)}
                          aria-label={`ประวัติสถานะ ${job.jobNumber}`}
                          aria-expanded={isCardHistoryOpen}
                          title="ดูประวัติการเปลี่ยนสถานะ"
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            isCardHistoryOpen
                              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                              : 'bg-slate-950 text-slate-400 hover:text-cyan-300 border-slate-700 hover:border-cyan-500/40'
                          }`}
                        >
                          <History className="w-3 h-3" />
                          <span>History</span>
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 gap-2">
                      <span className="truncate">ช่าง: {job.technician} · {job.createdAt}</span>
                      <span className="text-emerald-400 font-semibold whitespace-nowrap font-mono tabular-nums">
                        รวม {(job.totalLaborCost + job.totalPartsCost).toLocaleString()} บาท
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Side: Detailed Repair Job Order */}
        <div className="lg:col-span-7">
          {activeSelectedJob ? (
            (() => {
              const activeBadge = getStatusBadge(activeSelectedJob.status);
              const pt = inferDiagnosisJobPowertrain(activeSelectedJob, vehicles, supportedBrands);
              const ptStyle = POWERTRAIN_BADGE_STYLES[pt];
              const nextTransition = NEXT_STATUS_MAP[activeSelectedJob.status];
              const checkSteps =
                activeSelectedJob.diagnosticChecklist && activeSelectedJob.diagnosticChecklist.length > 0
                  ? activeSelectedJob.diagnosticChecklist
                  : getDefaultDiagnosticSteps(pt);
              const prio = activeSelectedJob.priority || 'normal';
              const isDetailHistoryOpen = openHistoryTarget?.key === `detail-${activeSelectedJob.id}`;

              return (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
                  {/* Header */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-800">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <span className="font-mono text-xs font-bold text-amber-400">
                          {activeSelectedJob.jobNumber}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${ptStyle.badgeClass}`}
                        >
                          {renderPowertrainIcon(pt, 'w-3 h-3')}
                          <span>{ptStyle.label}</span>
                        </span>
                        <div className="inline-flex items-center gap-1">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${activeBadge.className}`}>
                            {activeBadge.label}
                          </span>
                          <button
                            type="button"
                            data-history-trigger="true"
                            onClick={(e) =>
                              handleToggleHistoryPopover(
                                e,
                                `detail-${activeSelectedJob.id}`,
                                activeSelectedJob
                              )
                            }
                            aria-label={`ประวัติสถานะรายละเอียด ${activeSelectedJob.jobNumber}`}
                            aria-expanded={isDetailHistoryOpen}
                            title="ดูประวัติการเปลี่ยนสถานะ"
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              isDetailHistoryOpen
                                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                                : 'bg-slate-950 text-slate-400 hover:text-cyan-300 border-slate-700 hover:border-cyan-500/40'
                            }`}
                          >
                            <History className="w-3 h-3" />
                            <span>History</span>
                          </button>
                        </div>
                        {prio !== 'normal' && (
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${DIAGNOSIS_PRIORITY_META[prio].className}`}
                          >
                            {DIAGNOSIS_PRIORITY_META[prio].label}
                          </span>
                        )}
                      </div>

                      <h3 className="text-base sm:text-lg font-bold text-slate-100">
                        ใบงานตรวจเช็คแก้ไขปัญหา: {activeSelectedJob.licensePlate} ({activeSelectedJob.carModel}
                        {activeSelectedJob.year ? ` ปี ${activeSelectedJob.year}` : ''})
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-slate-500" />
                          {activeSelectedJob.customerName}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-slate-500" />
                          {activeSelectedJob.phone}
                        </span>
                        {activeSelectedJob.mileageKm ? (
                          <span className="inline-flex items-center gap-1">
                            <Gauge className="w-3.5 h-3.5 text-slate-500" />
                            {activeSelectedJob.mileageKm.toLocaleString()} กม.
                          </span>
                        ) : null}
                        <span>เปิดงาน: {activeSelectedJob.createdAt}</span>
                      </div>
                    </div>

                    {/* Toolbar Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {(canSave || canEdit) && (
                        <button
                          type="button"
                          onClick={() => openEditModal(activeSelectedJob)}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-xl text-xs font-medium cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-amber-400" />
                          <span>แก้ไขใบงาน</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPrintPreviewJob(activeSelectedJob)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-xl text-xs font-medium cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-cyan-400" />
                        <span>พิมพ์ใบงาน</span>
                      </button>
                      {onDeleteJob && canEdit && (
                        confirmDeleteId === activeSelectedJob.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteJob(activeSelectedJob.id);
                                setConfirmDeleteId(null);
                                setSelectedJob(null);
                              }}
                              className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
                            >
                              ยืนยันลบ
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 bg-slate-800 text-slate-300 rounded-xl text-xs cursor-pointer"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            aria-label={`ลบใบงาน ${activeSelectedJob.jobNumber}`}
                            onClick={() => setConfirmDeleteId(activeSelectedJob.id)}
                            className="p-1.5 bg-slate-950 hover:bg-rose-500/15 border border-slate-800 hover:border-rose-500/35 text-slate-400 hover:text-rose-400 rounded-xl cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Lifecycle Progress Timeline & Status Controls */}
                  <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-300">
                        ความคืบหน้างานตรวจเช็คและซ่อมบำรุง
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`ปรับสถานะใบงาน ${activeSelectedJob.jobNumber}`}
                          value={activeSelectedJob.status}
                          onChange={(e) =>
                            onUpdateJobStatus(
                              activeSelectedJob.id,
                              e.target.value as IssueDiagnosisJob['status']
                            )
                          }
                          className={`px-2.5 py-1.5 bg-slate-900 border rounded-xl text-xs font-medium transition-colors duration-300 ease-out focus:outline-none focus:border-emerald-500 cursor-pointer ${activeBadge.selectAccentClassName}`}
                        >
                          <option value="pending">รอดำเนินการ</option>
                          <option value="diagnosing">กำลังวินิจฉัย</option>
                          <option value="waiting_parts">รออะไหล่</option>
                          <option value="testing">ทดสอบระบบหลังซ่อม</option>
                          <option value="completed">ซ่อมเสร็จสิ้น</option>
                        </select>

                        {nextTransition && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateJobStatus(activeSelectedJob.id, nextTransition.next)
                            }
                            className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <span>{nextTransition.label}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <ServiceLifecycleTimeline
                      type="issue_diagnosis"
                      status={activeSelectedJob.status}
                      variant="full"
                      onSelectStatus={(nextSt) => onUpdateJobStatus(activeSelectedJob.id, nextSt)}
                    />
                  </div>

                  {/* Symptom & DTC Codes */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-rose-400 uppercase tracking-wider">
                          อาการที่ลูกค้าแจ้ง (Symptom)
                        </span>
                        {activeSelectedJob.systemCategory && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 truncate max-w-[180px]">
                            {activeSelectedJob.systemCategory}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed">
                        {activeSelectedJob.symptomReported}
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                      <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider block">
                        รหัสความผิดปกติ DTC / OBD-II
                      </span>
                      <p className="text-xs font-mono font-bold text-cyan-300 mt-1">
                        {activeSelectedJob.troubleCodes || 'ไม่มีรหัส Fault Codes (No Active DTC)'}
                      </p>
                      <span className="text-[11px] text-slate-400 block pt-1">
                        ช่างผู้รับผิดชอบ: <strong className="text-slate-200">{activeSelectedJob.technician}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Diagnostic Notes & Actions */}
                  <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
                    <div>
                      <span className="text-[11px] font-semibold text-slate-400 block">
                        ผลการวินิจฉัยของช่างเทคนิค:
                      </span>
                      <p className="text-xs text-slate-200 mt-0.5 leading-relaxed">
                        {activeSelectedJob.initialDiagnosis || '-'}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-slate-800">
                      <span className="text-[11px] font-semibold text-emerald-400 block">
                        การดำเนินการแก้ไขปัญหา (Action Taken):
                      </span>
                      <p className="text-xs text-slate-200 mt-0.5 leading-relaxed">
                        {activeSelectedJob.actionTaken || 'อยู่ระหว่างดำเนินการ'}
                      </p>
                    </div>
                  </div>

                  {/* Diagnostic Verification Checkpoints */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        ขั้นตอนตรวจเช็คเชิงเทคนิค ({POWERTRAIN_LABELS[pt]})
                      </h4>
                      <span className="text-[11px] text-slate-400">
                        ปกติ {checkSteps.filter((c) => c.result === 'normal').length}/{checkSteps.length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {checkSteps.map((step) => (
                        <div
                          key={step.id}
                          className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs text-slate-200 font-medium">{step.label}</div>
                            {step.note && (
                              <div className="text-[11px] text-amber-400 mt-0.5">{step.note}</div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {(
                              [
                                { val: 'pending', label: 'รอตรวจ', cls: 'bg-slate-800 text-slate-300 border-slate-700' },
                                { val: 'normal', label: 'ปกติ', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
                                { val: 'abnormal', label: 'พบปัญหา', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.val}
                                type="button"
                                disabled={!canSave && !canEdit}
                                onClick={() =>
                                  handleInlineChecklistToggle(activeSelectedJob, step.id, opt.val)
                                }
                                className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-all cursor-pointer disabled:cursor-not-allowed ${
                                  step.result === opt.val
                                    ? opt.cls
                                    : 'bg-slate-900 text-slate-500 border-slate-800 hover:text-slate-300'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Parts Replaced & Cost Breakdown */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      รายการอะไหล่และค่าแรงที่เปลี่ยน
                    </h4>
                    {activeSelectedJob.partsReplaced && activeSelectedJob.partsReplaced.length > 0 ? (
                      <div className="border border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-800 text-xs">
                        <div className="bg-slate-950 px-3 py-2 font-semibold text-slate-400 flex justify-between">
                          <span>รายการอะไหล่</span>
                          <div className="flex gap-8">
                            <span>จำนวน</span>
                            <span>รวม (บาท)</span>
                          </div>
                        </div>
                        {activeSelectedJob.partsReplaced.map((part, i) => (
                          <div key={i} className="px-3 py-2 flex justify-between text-slate-300 bg-slate-900/60">
                            <span className="truncate pr-3">
                              {part.name}
                              {part.partNumber ? (
                                <span className="ml-2 text-[10px] font-mono text-cyan-400">
                                  [{part.partNumber}]
                                </span>
                              ) : null}
                            </span>
                            <div className="flex gap-8 shrink-0">
                              <span>{part.qty}</span>
                              <span className="font-mono">{(part.qty * part.unitPrice).toLocaleString()}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 italic">ไม่มีการเบิกอะไหล่ในงานนี้</p>
                    )}

                    {/* Total Cost Summary */}
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
                      <div className="space-y-0.5">
                        <span className="text-slate-400">ค่าแรงช่าง: {activeSelectedJob.totalLaborCost.toLocaleString()} บาท</span>
                        <span className="text-slate-400 block">ค่าอะไหล่รวม: {activeSelectedJob.totalPartsCost.toLocaleString()} บาท</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 block">ยอดรวมทั้งสิ้น</span>
                        <span className="text-base font-bold text-emerald-400">
                          {(activeSelectedJob.totalLaborCost + activeSelectedJob.totalPartsCost).toLocaleString()} บาท
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Status Change History */}
                  {activeSelectedJob.statusHistory && activeSelectedJob.statusHistory.length > 0 && (
                    <div className="pt-3 border-t border-slate-800 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                        <History className="w-3.5 h-3.5 text-slate-500" />
                        <span>ประวัติการปรับสถานะงานซ่อม</span>
                      </div>
                      <div className="space-y-1.5">
                        {activeSelectedJob.statusHistory.map((h) => (
                          <div
                            key={h.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-950/60 border border-slate-800/80 rounded-lg px-3 py-1.5"
                          >
                            <span className="text-slate-200">
                              {h.fromStatus ? `${getStatusBadge(h.fromStatus).label} → ` : ''}
                              <strong className="text-emerald-400">{getStatusBadge(h.toStatus).label}</strong>
                              {h.note ? ` (${h.note})` : ''}
                            </span>
                            <span className="text-slate-400">
                              โดย {h.changedByName} •{' '}
                              {new Date(h.changedAt).toLocaleString('th-TH', {
                                dateStyle: 'short',
                                timeStyle: 'short',
                              })}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-500">
              <Wrench className="w-12 h-12 mx-auto text-slate-700 mb-3" />
              <p className="text-sm font-medium text-slate-400">กรุณาเลือกรายการใบสั่งซ่อมจากรายการด้านซ้าย</p>
            </div>
          )}
        </div>
      </div>

      {/* Redesigned Modal: เปิดใบงานตรวจเช็คแก้ไขปัญหา */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="issue-diagnosis-modal-title"
            className="w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-6 animate-in fade-in"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-800 bg-slate-950/70">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="issue-diagnosis-modal-title" className="text-base font-bold text-slate-100">
                    {editingJobId
                      ? 'แก้ไขใบงานตรวจเช็คแก้ไขปัญหา'
                      : 'เปิดใบงานตรวจเช็คแก้ไขปัญหา'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    รองรับรถไฟฟ้า (EV), รถไฮบริด (Hybrid) และรถน้ำมัน (ICE) โดยอ้างอิงจากยี่ห้อรถที่เปิดให้บริการ
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่างเปิดใบงานตรวจเช็คแก้ไขปัญหา"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[78vh] overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Section 1: ข้อมูลรถและลูกค้า */}
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                    <Car className="w-4 h-4" />
                    <span>1. ข้อมูลรถยนต์และลูกค้า (เชื่อมโยงยี่ห้อรถที่เปิดบริการ)</span>
                  </div>
                  {matchedVehicle && (
                    <span className="text-[11px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-lg">
                      ✓ พบข้อมูลรถในระบบ: {matchedVehicle.brand} {matchedVehicle.model}
                    </span>
                  )}
                </div>

                {/* Row 1: Plate, Customer, Phone */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="diag-plate-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
                      คีย์ทะเบียนรถยนต์ *
                    </label>
                    <input
                      id="diag-plate-input"
                      list="diag-registered-plates"
                      type="text"
                      value={plateInput}
                      onChange={(e) => handlePlateChange(e.target.value)}
                      placeholder="เช่น 1กก 9999"
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs font-bold uppercase focus:outline-none focus:border-emerald-500"
                      required
                    />
                    <datalist id="diag-registered-plates">
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.licensePlate}>
                          {v.brand} {v.model} - {v.customerName}
                        </option>
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label htmlFor="diag-customer-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
                      ชื่อลูกค้า / เจ้าของรถ
                    </label>
                    <input
                      id="diag-customer-input"
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="เช่น คุณสมชาย ใจดี"
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label htmlFor="diag-phone-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
                      เบอร์โทรติดต่อ
                    </label>
                    <input
                      id="diag-phone-input"
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="08x-xxx-xxxx"
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Row 2: Supported Car Brand & Powertrain Type */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="diag-brand-select" className="block text-xs font-semibold text-slate-300 mb-1.5">
                      ยี่ห้อรถที่เปิดบริการ *
                    </label>
                    <select
                      id="diag-brand-select"
                      value={selectedBrandName}
                      onChange={(e) => handleModalBrandChange(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer"
                      required
                    >
                      <option value="">-- เลือกยี่ห้อรถที่เปิดบริการ --</option>
                      {selectedBrandName &&
                        !enabledBrands.some((b) => b.name === selectedBrandName) && (
                          <option value={selectedBrandName}>
                            {selectedBrandName} (จากทะเบียนรถ)
                          </option>
                        )}
                      {enabledBrands.map((b) => (
                        <option key={b.id} value={b.name}>
                          {b.name} ({getBrandSupportedPowertrains(b).map((p) => POWERTRAIN_LABELS[p]).join(', ')})
                        </option>
                      ))}
                    </select>
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      {matchedModalBrandObj
                        ? `รองรับ: ${allowedModalPowertrains.map((p) => POWERTRAIN_LABELS[p]).join(' / ')}`
                        : `เปิดบริการทั้งหมด ${enabledBrands.length} ยี่ห้อ`}
                    </span>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-300 mb-1.5">
                      ประเภทระบบขับเคลื่อน *
                    </span>
                    <div className="grid grid-cols-3 gap-2" role="group" aria-label="เลือกประเภทระบบขับเคลื่อน">
                      {(['EV', 'HYBRID', 'ICE'] as VehiclePowertrainType[]).map((pt) => {
                        const isAllowed = allowedModalPowertrains.includes(pt);
                        const isSelected = formVehicleType === pt;
                        return (
                          <button
                            key={pt}
                            type="button"
                            disabled={!isAllowed}
                            aria-pressed={isSelected}
                            onClick={() => handleModalPowertrainChange(pt)}
                            className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                              isSelected
                                ? POWERTRAIN_BADGE_STYLES[pt].activeBtnClass
                                : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                            }`}
                          >
                            {renderPowertrainIcon(pt)}
                            <span>{POWERTRAIN_LABELS[pt]}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Row 3: Model, Production Year, Mileage */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="diag-model-select" className="block text-xs font-semibold text-slate-300 mb-1.5">
                      รุ่นรถยนต์ ({POWERTRAIN_LABELS[formVehicleType]})
                    </label>
                    {!customModelMode && availableModels.length > 0 ? (
                      <select
                        id="diag-model-select"
                        value={formModel}
                        onChange={(e) => handleModelSelectChange(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer"
                      >
                        <option value="">-- เลือกรุ่นรถ --</option>
                        {availableModels.map((m) => (
                          <option key={m.id} value={m.name}>
                            {m.name} ({m.yearFrom}–{m.yearTo})
                          </option>
                        ))}
                        <option value="__custom__">+ ระบุรุ่นอื่นเอง...</option>
                      </select>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <input
                          id="diag-model-select"
                          type="text"
                          value={formModel}
                          onChange={(e) => setFormModel(e.target.value)}
                          placeholder="ระบุรุ่นรถยนต์..."
                          className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                        />
                        {availableModels.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCustomModelMode(false);
                              setFormModel(availableModels[0].name);
                            }}
                            className="px-2 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-[11px] whitespace-nowrap cursor-pointer"
                          >
                            รายการ
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="diag-year-select" className="block text-xs font-semibold text-slate-300 mb-1.5">
                      ปีที่ผลิต
                    </label>
                    <select
                      id="diag-year-select"
                      value={formYear}
                      onChange={(e) => setFormYear(parseInt(e.target.value, 10) || new Date().getFullYear())}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer"
                    >
                      {!availableYears.includes(formYear) && (
                        <option value={formYear}>
                          {formYear} (พ.ศ. {formYear + 543})
                        </option>
                      )}
                      {availableYears.map((y) => (
                        <option key={y} value={y}>
                          {y} (พ.ศ. {y + 543})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="diag-mileage-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
                      เลขไมล์ปัจจุบัน (กม.)
                    </label>
                    <input
                      id="diag-mileage-input"
                      type="number"
                      min={0}
                      value={mileageKm}
                      onChange={(e) => setMileageKm(parseInt(e.target.value, 10) || 0)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: อาการและการตรวจวิเคราะห์ */}
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-400 pb-2 border-b border-slate-800/80">
                  <ClipboardList className="w-4 h-4" />
                  <span>2. อาการผิดปกติ รหัส DTC และแนวทางแก้ไข ({POWERTRAIN_LABELS[formVehicleType]})</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="diag-syscat-select" className="block text-xs font-semibold text-slate-300 mb-1.5">
                      หมวดระบบที่มีปัญหา
                    </label>
                    <select
                      id="diag-syscat-select"
                      value={systemCategory}
                      onChange={(e) => setSystemCategory(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer"
                    >
                      {DIAGNOSIS_SYSTEM_CATEGORIES[formVehicleType].map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="diag-priority-select" className="block text-xs font-semibold text-slate-300 mb-1.5">
                      ระดับความเร่งด่วน
                    </label>
                    <select
                      id="diag-priority-select"
                      value={priority}
                      onChange={(e) =>
                        setPriority(e.target.value as NonNullable<IssueDiagnosisJob['priority']>)
                      }
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer"
                    >
                      <option value="normal">ปกติ</option>
                      <option value="high">เร่งด่วน</option>
                      <option value="urgent">ฉุกเฉิน / รอรับด่วน</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="diag-tech-select" className="block text-xs font-semibold text-slate-300 mb-1.5">
                      ช่างผู้รับผิดชอบงาน
                    </label>
                    {!customTechMode ? (
                      <select
                        id="diag-tech-select"
                        value={technician}
                        onChange={(e) => {
                          if (e.target.value === '__custom__') {
                            setCustomTechMode(true);
                            setTechnician('');
                          } else {
                            setTechnician(e.target.value);
                          }
                        }}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer"
                      >
                        {technicianChoices.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                        <option value="__custom__">+ ระบุชื่อช่างอื่น...</option>
                      </select>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <input
                          id="diag-tech-select"
                          type="text"
                          value={technician}
                          onChange={(e) => setTechnician(e.target.value)}
                          placeholder="ระบุชื่อช่างผู้รับผิดชอบ..."
                          className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setCustomTechMode(false);
                            setTechnician(currentUser.name);
                          }}
                          className="px-2 py-2 bg-slate-800 text-slate-300 rounded-xl text-[11px] cursor-pointer"
                        >
                          เลือก
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Symptom + Presets */}
                <div>
                  <label htmlFor="diag-symptom-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    อาการที่ลูกค้าแจ้ง (Symptom Reported) *
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {DIAGNOSIS_SYMPTOM_PRESETS[formVehicleType].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setSymptom((prev) =>
                            prev.trim() ? `${prev.trim()}, ${preset}` : preset
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-300 transition-colors cursor-pointer"
                      >
                        + {preset}
                      </button>
                    ))}
                  </div>
                  <textarea
                    id="diag-symptom-input"
                    rows={2}
                    value={symptom}
                    onChange={(e) => setSymptom(e.target.value)}
                    placeholder="ระบุอาการผิดปกติที่ลูกค้าแจ้ง..."
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500 resize-none"
                    required
                  />
                </div>

                {/* DTC & Initial Diagnosis */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="diag-dtc-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
                      รหัสข้อบกพร่อง DTC / OBD-II
                    </label>
                    <input
                      id="diag-dtc-input"
                      type="text"
                      value={troubleCodes}
                      onChange={(e) => setTroubleCodes(e.target.value)}
                      placeholder={DIAGNOSIS_DTC_HINTS[formVehicleType]}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="diag-init-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
                      ผลการวินิจฉัยเบื้องต้น (Initial Diagnosis)
                    </label>
                    <input
                      id="diag-init-input"
                      type="text"
                      value={initialDiagnosis}
                      onChange={(e) => setInitialDiagnosis(e.target.value)}
                      placeholder="สรุปสาเหตุที่ตรวจพบจากการวิเคราะห์..."
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="diag-action-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    แนวทาง / การดำเนินการแก้ไขปัญหา (Action Taken)
                  </label>
                  <textarea
                    id="diag-action-input"
                    rows={2}
                    value={actionTaken}
                    onChange={(e) => setActionTaken(e.target.value)}
                    placeholder="ระบุขั้นตอนการตรวจสอบ ซ่อมบำรุง หรือทดสอบหลังซ่อม..."
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500 resize-none"
                  />
                </div>

                {/* Diagnostic Checkpoints inside Form */}
                <div className="space-y-2 pt-1">
                  <span className="block text-xs font-semibold text-slate-300">
                    รายการตรวจสอบมาตรฐานระบบ {POWERTRAIN_LABELS[formVehicleType]}:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {diagnosticChecklist.map((step) => (
                      <div
                        key={step.id}
                        className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2"
                      >
                        <span className="text-[11px] text-slate-300 leading-snug">{step.label}</span>
                        <select
                          aria-label={`ผลตรวจ: ${step.label}`}
                          value={step.result}
                          onChange={(e) =>
                            handleChecklistStepResult(
                              step.id,
                              e.target.value as DiagnosisCheckStep['result']
                            )
                          }
                          className="px-2 py-1 bg-slate-950 border border-slate-700 rounded-lg text-[11px] text-slate-200 cursor-pointer shrink-0"
                        >
                          <option value="pending">รอตรวจ</option>
                          <option value="normal">ปกติ</option>
                          <option value="abnormal">พบปัญหา</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Section 3: อะไหล่และสรุปค่าใช้จ่าย */}
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                  <div className="flex items-center gap-2 text-xs font-bold text-cyan-400">
                    <Package className="w-4 h-4" />
                    <span>3. รายการอะไหล่ที่เปลี่ยนและประมาณการค่าบริการ</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {compatibleInventoryParts.length > 0 && (
                      <select
                        aria-label="เลือกอะไหล่จากคลังสต๊อก"
                        value={selectedInventoryPartId}
                        onChange={(e) => handleAddInventoryPart(e.target.value)}
                        className="px-2.5 py-1 bg-slate-900 border border-slate-700 rounded-lg text-[11px] text-cyan-300 focus:outline-none cursor-pointer max-w-[230px]"
                      >
                        <option value="">+ เบิกอะไหล่จากคลัง ({compatibleInventoryParts.length})</option>
                        {compatibleInventoryParts.map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            {inv.name} (คงเหลือ {inv.stockQty} • {inv.sellingPrice.toLocaleString()}บ.)
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={handleAddPartRow}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/35 text-[11px] text-emerald-300 font-semibold cursor-pointer"
                    >
                      + เพิ่มรายการอะไหล่เอง
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {parts.map((p, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        aria-label={`ชื่ออะไหล่รายการที่ ${idx + 1}`}
                        placeholder="ชื่ออะไหล่ / อุปกรณ์"
                        value={p.name}
                        onChange={(e) => handlePartChange(idx, 'name', e.target.value)}
                        className="col-span-12 sm:col-span-6 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200"
                      />
                      <input
                        type="number"
                        aria-label={`จำนวนอะไหล่รายการที่ ${idx + 1}`}
                        min={1}
                        placeholder="จำนวน"
                        value={p.qty}
                        onChange={(e) => handlePartChange(idx, 'qty', parseInt(e.target.value, 10) || 1)}
                        className="col-span-4 sm:col-span-2 px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 text-center"
                      />
                      <input
                        type="number"
                        aria-label={`ราคาต่อหน่วยรายการที่ ${idx + 1}`}
                        min={0}
                        placeholder="ราคา/หน่วย"
                        value={p.unitPrice}
                        onChange={(e) =>
                          handlePartChange(idx, 'unitPrice', parseFloat(e.target.value) || 0)
                        }
                        className="col-span-6 sm:col-span-3 px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 text-right"
                      />
                      <div className="col-span-2 sm:col-span-1 flex justify-end">
                        {parts.length > 1 && (
                          <button
                            type="button"
                            aria-label={`ลบอะไหล่รายการที่ ${idx + 1}`}
                            onClick={() => handleRemovePartRow(idx)}
                            className="p-1.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Labor & Grand Total Bar */}
                <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <label htmlFor="diag-labor-input" className="text-xs font-semibold text-slate-300 whitespace-nowrap">
                      ค่าแรงช่าง (บาท):
                    </label>
                    <input
                      id="diag-labor-input"
                      type="number"
                      min={0}
                      value={laborCost}
                      onChange={(e) => setLaborCost(parseFloat(e.target.value) || 0)}
                      className="w-32 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-slate-100 text-xs font-semibold text-right focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <span className="text-slate-400">
                      ค่าอะไหล่: <strong className="text-slate-200">{calculatePartsCost().toLocaleString()}</strong> บาท
                    </span>
                    <span className="text-emerald-400 font-bold text-sm">
                      ยอดประเมินรวม: {((Number(laborCost) || 0) + calculatePartsCost()).toLocaleString()} บาท
                    </span>
                  </div>
                </div>
              </div>

              {/* Submit / Cancel Buttons */}
              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-slate-100 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
                >
                  {editingJobId ? 'บันทึกการแก้ไขใบงาน' : 'บันทึกใบงานตรวจเช็คแก้ไขปัญหา'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Print Preview Modal */}
      {printPreviewJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-3xl bg-white text-slate-900 rounded-2xl shadow-2xl overflow-hidden my-6">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-100 border-b border-slate-200 print:hidden">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-800">
                <FileText className="w-4 h-4 text-emerald-600" />
                <span>ตัวอย่างก่อนพิมพ์ใบงานตรวจเช็คแก้ไขปัญหา ({printPreviewJob.jobNumber})</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>สั่งพิมพ์ / PDF</span>
                </button>
                <button
                  type="button"
                  aria-label="ปิดตัวอย่างก่อนพิมพ์"
                  onClick={() => setPrintPreviewJob(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-8 space-y-5 text-xs">
              <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {settings?.name || 'ศูนย์บริการรถยนต์ครบวงจร'}
                  </h2>
                  <p className="text-slate-600">
                    {settings?.branch || ''} {settings?.phone ? `• โทร: ${settings.phone}` : ''}
                  </p>
                  <p className="text-slate-500">{settings?.address || ''}</p>
                </div>
                <div className="text-right">
                  <div className="text-base font-bold text-emerald-700">ใบงานตรวจเช็คแก้ไขปัญหา</div>
                  <div className="font-mono font-bold text-slate-800">{printPreviewJob.jobNumber}</div>
                  <div className="text-slate-500">วันที่: {printPreviewJob.createdAt}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="space-y-1">
                  <div><strong>ทะเบียนรถ:</strong> {printPreviewJob.licensePlate}</div>
                  <div><strong>ยี่ห้อ / รุ่น:</strong> {printPreviewJob.carModel} {printPreviewJob.year ? `(${printPreviewJob.year})` : ''}</div>
                  <div>
                    <strong>ระบบขับเคลื่อน:</strong>{' '}
                    {POWERTRAIN_LABELS[inferDiagnosisJobPowertrain(printPreviewJob, vehicles, supportedBrands)]}
                  </div>
                </div>
                <div className="space-y-1">
                  <div><strong>ลูกค้า:</strong> {printPreviewJob.customerName}</div>
                  <div><strong>เบอร์โทร:</strong> {printPreviewJob.phone}</div>
                  <div><strong>ช่างผู้รับผิดชอบ:</strong> {printPreviewJob.technician}</div>
                </div>
              </div>

              <div className="space-y-2">
                <div><strong>อาการที่ลูกค้าแจ้ง:</strong> {printPreviewJob.symptomReported}</div>
                <div><strong>รหัสความผิดปกติ (DTC):</strong> {printPreviewJob.troubleCodes || '-'}</div>
                <div><strong>ผลการวินิจฉัย:</strong> {printPreviewJob.initialDiagnosis || '-'}</div>
                <div><strong>การดำเนินการแก้ไข:</strong> {printPreviewJob.actionTaken || '-'}</div>
              </div>

              {printPreviewJob.partsReplaced.length > 0 && (
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 px-3 py-2 text-left">รายการอะไหล่</th>
                      <th className="border border-slate-300 px-3 py-2 text-center">จำนวน</th>
                      <th className="border border-slate-300 px-3 py-2 text-right">ราคา/หน่วย</th>
                      <th className="border border-slate-300 px-3 py-2 text-right">รวม (บาท)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printPreviewJob.partsReplaced.map((p, idx) => (
                      <tr key={idx}>
                        <td className="border border-slate-300 px-3 py-1.5">{p.name}</td>
                        <td className="border border-slate-300 px-3 py-1.5 text-center">{p.qty}</td>
                        <td className="border border-slate-300 px-3 py-1.5 text-right">{p.unitPrice.toLocaleString()}</td>
                        <td className="border border-slate-300 px-3 py-1.5 text-right">
                          {(p.qty * p.unitPrice).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              <div className="flex justify-end border-t border-slate-200 pt-3">
                <div className="w-64 space-y-1 text-right">
                  <div>ค่าแรงช่าง: {printPreviewJob.totalLaborCost.toLocaleString()} บาท</div>
                  <div>ค่าอะไหล่รวม: {printPreviewJob.totalPartsCost.toLocaleString()} บาท</div>
                  <div className="text-sm font-bold text-emerald-700 pt-1 border-t border-slate-300">
                    ยอดรวมสุทธิ: {(printPreviewJob.totalLaborCost + printPreviewJob.totalPartsCost).toLocaleString()} บาท
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Status History Popover */}
      {openHistoryTarget && historyPopoverCoords && (
        <div
          ref={historyPopoverContainerRef}
          role="dialog"
          aria-label={`ประวัติการเปลี่ยนสถานะ ${openHistoryTarget.job.jobNumber}`}
          style={{
            top: `${historyPopoverCoords.top}px`,
            left: `${historyPopoverCoords.left}px`,
            width: `${historyPopoverCoords.width}px`,
          }}
          className="fixed z-50 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-3.5 text-left space-y-2.5"
        >
          {(() => {
            const historyEntries = getDiagnosisJobStatusHistory(openHistoryTarget.job);
            return (
              <>
                <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                    <History className="w-3.5 h-3.5 text-cyan-400" />
                    <span>
                      ประวัติสถานะ {openHistoryTarget.job.jobNumber} ({historyEntries.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenHistoryTarget(null);
                      setHistoryPopoverCoords(null);
                    }}
                    aria-label="ปิดประวัติสถานะ"
                    className="p-0.5 rounded text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {[...historyEntries].reverse().map((entry, hIdx) => {
                    const toMeta = getStatusBadge(entry.toStatus);
                    const fromMeta = entry.fromStatus ? getStatusBadge(entry.fromStatus) : null;
                    return (
                      <div
                        key={entry.id || hIdx}
                        className="p-2.5 rounded-lg bg-slate-950/90 border border-slate-800 space-y-1 text-[11px]"
                      >
                        <div className="flex flex-wrap items-center gap-1 font-semibold">
                          {fromMeta ? (
                            <>
                              <span className="text-slate-400">{fromMeta.label}</span>
                              <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                            </>
                          ) : (
                            <span className="text-slate-500">เริ่มต้น:</span>
                          )}
                          <span className="text-emerald-400">{toMeta.label}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          ผู้ดำเนินการ: <strong className="text-slate-200">{entry.changedByName}</strong>
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                          {new Date(entry.changedAt).toLocaleString('th-TH', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </div>
                        {entry.note && (
                          <p className="text-[10px] text-slate-300 bg-slate-900/90 px-2 py-1 rounded border border-slate-800">
                            {entry.note}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
};
