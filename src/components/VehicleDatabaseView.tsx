import React, { useState, useMemo, useEffect } from 'react';
import {
  Car,
  Search,
  Plus,
  BatteryCharging,
  Gauge,
  Calendar,
  Phone,
  Mail,
  User,
  Shield,
  Trash2,
  Edit3,
  CalendarClock,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  FileText,
  ChevronRight,
  Info,
  X,
  FileCheck,
  Star,
  Clock,
  Check,
  ShieldCheck,
  History,
  RotateCcw,
  Wrench,
  Package,
  ClipboardCheck,
  CalendarPlus,
  Copy,
  Fuel,
  Zap,
  Layers,
} from 'lucide-react';
import {
  Vehicle,
  User as AppUser,
  ModulePermissions,
  Appointment,
  EVChecklistInspection,
  CSATRating,
  CarBrandItem,
  IssueDiagnosisJob,
  VehicleMaintenanceRecord,
  PartClaimRecord,
  PartInventoryItem,
  VehiclePowertrainType,
} from '../types';
import {
  normalizePlate,
  calculateNextMaintenance,
  hasPermission,
  POWERTRAIN_LABELS,
  getBrandCategoryFormState,
  inferVehiclePowertrain,
  getModelsForBrand,
  getProductionYearsForModel,
} from '../utils/evServiceLogic';
import { ServiceLifecycleTimeline } from './ServiceLifecycleTimeline';

interface VehicleDatabaseViewProps {
  vehicles: Vehicle[];
  onSaveVehicle: (vehicle: Vehicle) => void;
  onRequestDeleteVehicle: (vehicle: Vehicle) => void;
  onRequestEditVehicle: (vehicle: Vehicle) => void;
  onBookAppointmentForCar: (vehicle: Vehicle) => void;
  onOpenChecklistForCar: (vehicle: Vehicle) => void;
  currentUser: AppUser;
  permissionsMatrix: ModulePermissions[];
  appointments?: Appointment[];
  checklists?: EVChecklistInspection[];
  ratings?: CSATRating[];
  supportedBrands?: CarBrandItem[];
  jobs?: IssueDiagnosisJob[];
  vehicleRecords?: VehicleMaintenanceRecord[];
  onSaveVehicleRecord?: (rec: VehicleMaintenanceRecord, deductStockPartId?: string) => void;
  onDeleteVehicleRecord?: (id: string) => void;
  partClaims?: PartClaimRecord[];
  partsInventory?: PartInventoryItem[];
  onSaveClaim?: (claim: PartClaimRecord) => void;
}

type HistorySubTab = 'all' | 'maintenance' | 'parts' | 'claims' | 'service_other';

const CLAIM_STATUS_LABELS: Record<PartClaimRecord['status'], string> = {
  draft: 'ร่างเอกสาร',
  submitted: 'ยื่นเรื่องเคลมแล้ว',
  approved: 'อนุมัติเคลมแล้ว',
  parts_arrived: 'อะไหล่ทดแทนมาถึง',
  completed: 'เปลี่ยนเคลมเสร็จสิ้น',
  rejected: 'ไม่อนุมัติเคลม',
};

const CLAIM_TYPE_LABELS: Record<PartClaimRecord['claimType'], string> = {
  warranty_manufacturer: 'เคลมรับประกันศูนย์ / ผู้ผลิต',
  supplier_defect: 'เคลมอะไหล่ชำรุดจากซัพพลายเออร์',
  goodwill: 'เคลมดูแลพิเศษ (Goodwill)',
  insurance: 'เคลมประกันภัยรถยนต์',
};

export const VehicleDatabaseView: React.FC<VehicleDatabaseViewProps> = ({
  vehicles,
  onSaveVehicle,
  onRequestDeleteVehicle,
  onRequestEditVehicle,
  onBookAppointmentForCar,
  onOpenChecklistForCar,
  currentUser,
  permissionsMatrix,
  appointments = [],
  checklists = [],
  ratings = [],
  supportedBrands = [],
  jobs = [],
  vehicleRecords = [],
  onSaveVehicleRecord,
  onDeleteVehicleRecord,
  partClaims = [],
  partsInventory = [],
  onSaveClaim,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [historyTab, setHistoryTab] = useState<HistorySubTab>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopyText = async (text: string, key: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(textarea);
      }
    }
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  // Record Modal State (ซ่อมบำรุง / เปลี่ยนอะไหล่ / เคลม)
  const [recordModalMode, setRecordModalMode] = useState<'maintenance' | 'part_replacement' | 'claim' | null>(null);
  const [selectedInventoryPartId, setSelectedInventoryPartId] = useState<string>('');
  const [deductStock, setDeductStock] = useState<boolean>(true);
  const [recordForm, setRecordForm] = useState({
    date: new Date().toISOString().split('T')[0],
    mileageKm: 0,
    title: '',
    partNumber: '',
    qty: 1,
    unit: 'ชิ้น',
    details: '',
    technicianName: currentUser.name,
    cost: 0,
    warrantyMonths: 6,
    nextDueMileageKm: 0,
    nextDueDate: '',
    nextRecommendation: '',
    // Claim-specific fields
    claimType: 'warranty_manufacturer' as PartClaimRecord['claimType'],
    serialNumberOld: '',
    serialNumberNew: '',
    supplierOrManufacturer: '',
    claimStatus: 'submitted' as PartClaimRecord['status'],
  });

  const brandOptions = useMemo(() => {
    if (supportedBrands && supportedBrands.length > 0) {
      const active = supportedBrands.filter((b) => b.enabled).map((b) => b.name);
      return active.length > 0 ? active : ['BYD', 'Tesla', 'MG', 'Toyota', 'Honda'];
    }
    return ['BYD', 'Tesla', 'MG', 'ORA', 'Volvo', 'Porsche', 'Neta', 'Deepal', 'AION', 'Toyota', 'Honda'];
  }, [supportedBrands]);

  const [vehicleFormError, setVehicleFormError] = useState('');

  // Form State
  const [formData, setFormData] = useState<Partial<Vehicle>>({
    licensePlate: '',
    province: 'กรุงเทพมหานคร',
    customerName: '',
    phone: '',
    email: '',
    brand: brandOptions[0] || 'BYD',
    model: '',
    vehicleType: 'EV',
    fuelType: 'ไฟฟ้าล้วน 100%',
    engineDisplacementCc: 1500,
    color: '',
    year: new Date().getFullYear(),
    vin: '',
    motorNumber: '',
    batteryCapacityKWh: 60,
    batterySohPercent: 100,
    currentMileageKm: 1000,
    notes: '',
  });

  const brandCategoryState = useMemo(
    () => getBrandCategoryFormState(supportedBrands, formData.brand || '', formData.vehicleType),
    [supportedBrands, formData.brand, formData.vehicleType]
  );
  const enabledBrandItems = brandCategoryState.enabledBrands;
  const enabledCategories = brandCategoryState.enabledCategories;
  const allowedBrandCategories = brandCategoryState.allowedBrandCategories;
  const activePowertrain = brandCategoryState.resolvedPowertrain;

  const [isCustomModelEntry, setIsCustomModelEntry] = useState(false);

  const availableModels = useMemo(
    () =>
      getModelsForBrand(supportedBrands, formData.brand || '', activePowertrain, {
        allowDisabledBrand: Boolean(editingVehicle),
      }),
    [supportedBrands, formData.brand, activePowertrain, editingVehicle]
  );

  const availableYears = useMemo(
    () =>
      getProductionYearsForModel(supportedBrands, formData.brand || '', formData.model || ''),
    [supportedBrands, formData.brand, formData.model]
  );

  const canEdit = hasPermission(currentUser.role, 'vehicle_db', 'edit', permissionsMatrix);
  const canSave = hasPermission(currentUser.role, 'vehicle_db', 'save', permissionsMatrix);

  // Filter vehicles when searching (matches plate, customer, phone, brand, model, VIN, motor#)
  const filteredVehicles = useMemo(() => {
    const trimmed = searchTerm.trim();
    if (!trimmed) return vehicles;
    const norm = normalizePlate(trimmed);
    const lower = trimmed.toLowerCase();
    const digits = trimmed.replace(/\D/g, '');
    return vehicles.filter(
      (v) =>
        normalizePlate(v.licensePlate).includes(norm) ||
        v.licensePlate.toLowerCase().includes(lower) ||
        v.customerName.toLowerCase().includes(lower) ||
        v.brand.toLowerCase().includes(lower) ||
        v.model.toLowerCase().includes(lower) ||
        (v.vin || '').toLowerCase().includes(lower) ||
        (v.motorNumber || '').toLowerCase().includes(lower) ||
        (v.province || '').toLowerCase().includes(lower) ||
        (digits.length > 0 && v.phone.replace(/\D/g, '').includes(digits))
    );
  }, [vehicles, searchTerm]);

  const displayedVehicles = searchTerm.trim() ? filteredVehicles : vehicles;

  // Actual Service History for the selected vehicle
  const vehicleAppointments = useMemo(() => {
    if (!selectedVehicle) return [];
    const norm = normalizePlate(selectedVehicle.licensePlate);
    return appointments.filter((a) => normalizePlate(a.licensePlate) === norm);
  }, [appointments, selectedVehicle]);

  const vehicleChecklists = useMemo(() => {
    if (!selectedVehicle) return [];
    const norm = normalizePlate(selectedVehicle.licensePlate);
    return checklists.filter((c) => normalizePlate(c.licensePlate) === norm);
  }, [checklists, selectedVehicle]);

  const vehicleRatings = useMemo(() => {
    if (!selectedVehicle) return [];
    const norm = normalizePlate(selectedVehicle.licensePlate);
    return ratings.filter((r) => normalizePlate(r.licensePlate) === norm);
  }, [ratings, selectedVehicle]);

  const vehicleJobs = useMemo(() => {
    if (!selectedVehicle) return [];
    const norm = normalizePlate(selectedVehicle.licensePlate);
    return jobs.filter((j) => normalizePlate(j.licensePlate) === norm);
  }, [jobs, selectedVehicle]);

  const vehicleMaintenanceRecords = useMemo(() => {
    if (!selectedVehicle) return [];
    const norm = normalizePlate(selectedVehicle.licensePlate);
    return vehicleRecords
      .filter((r) => r.recordType === 'maintenance' && normalizePlate(r.licensePlate) === norm)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [vehicleRecords, selectedVehicle]);

  const vehiclePartReplacementRecords = useMemo(() => {
    if (!selectedVehicle) return [];
    const norm = normalizePlate(selectedVehicle.licensePlate);
    return vehicleRecords
      .filter((r) => r.recordType === 'part_replacement' && normalizePlate(r.licensePlate) === norm)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [vehicleRecords, selectedVehicle]);

  const vehicleJobReplacedParts = useMemo(() => {
    return vehicleJobs.flatMap((j) =>
      (j.partsReplaced || []).map((p, idx) => ({
        id: `${j.id}-part-${idx}`,
        date: j.completedAt || j.createdAt,
        jobNumber: j.jobNumber,
        name: p.name,
        qty: p.qty,
        unitPrice: p.unitPrice,
        technician: j.technician,
      }))
    );
  }, [vehicleJobs]);

  const vehicleClaims = useMemo(() => {
    if (!selectedVehicle) return [];
    const norm = normalizePlate(selectedVehicle.licensePlate);
    return partClaims
      .filter((c) => normalizePlate(c.licensePlate) === norm)
      .sort((a, b) => b.claimDate.localeCompare(a.claimDate));
  }, [partClaims, selectedVehicle]);

  // Keep selectedVehicle synced with latest vehicles prop updates (e.g. mileage updated)
  const activeVehicle = useMemo(() => {
    if (!selectedVehicle) return null;
    return vehicles.find((v) => v.id === selectedVehicle.id) || selectedVehicle;
  }, [vehicles, selectedVehicle]);

  useEffect(() => {
    if (selectedVehicle) {
      const updated = vehicles.find((v) => v.id === selectedVehicle.id);
      if (updated && updated !== selectedVehicle) {
        setSelectedVehicle(updated);
      }
    }
  }, [vehicles, selectedVehicle]);

  // Latest next maintenance recommendation from records
  const latestNextPlan = useMemo(() => {
    if (!activeVehicle) return null;
    const norm = normalizePlate(activeVehicle.licensePlate);
    const recsWithNext = vehicleRecords
      .filter(
        (r) =>
          normalizePlate(r.licensePlate) === norm &&
          (r.nextRecommendation || r.nextDueDate || r.nextDueMileageKm)
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    const latest = recsWithNext[0];
    return {
      nextDueDate: latest?.nextDueDate || activeVehicle.nextServiceDueDate,
      nextDueMileageKm: latest?.nextDueMileageKm || activeVehicle.nextServiceDueMileageKm,
      nextRecommendation:
        latest?.nextRecommendation ||
        'ตรวจเช็คระยะตามกำหนด 6 เดือน หรือ 10,000 กม. และตรวจสอบระบบหล่อเย็น / กรองแอร์',
      sourceDate: latest?.date,
    };
  }, [vehicleRecords, activeVehicle]);

  const handleOpenRecordModal = (mode: 'maintenance' | 'part_replacement' | 'claim') => {
    if (!activeVehicle) return;
    const nextMaint = calculateNextMaintenance(activeVehicle.currentMileageKm);
    setSelectedInventoryPartId('');
    setDeductStock(true);
    setRecordForm({
      date: new Date().toISOString().split('T')[0],
      mileageKm: activeVehicle.currentMileageKm,
      title: '',
      partNumber: '',
      qty: 1,
      unit: 'ชิ้น',
      details: '',
      technicianName: currentUser.name,
      cost: 0,
      warrantyMonths: 6,
      nextDueMileageKm: nextMaint.nextDueMileageKm,
      nextDueDate: nextMaint.nextDueDate,
      nextRecommendation: '',
      claimType: 'warranty_manufacturer',
      serialNumberOld: '',
      serialNumberNew: '',
      supplierOrManufacturer: `${activeVehicle.brand} Warranty Center`,
      claimStatus: 'submitted',
    });
    setRecordModalMode(mode);
  };

  const handleSelectInventoryPart = (partId: string) => {
    setSelectedInventoryPartId(partId);
    const part = partsInventory.find((p) => p.id === partId);
    if (part) {
      setRecordForm((prev) => ({
        ...prev,
        title: part.name,
        partNumber: part.partNumber,
        unit: part.unit,
        cost: part.sellingPrice * (prev.qty || 1),
        supplierOrManufacturer: part.supplier || prev.supplierOrManufacturer,
      }));
    }
  };

  const handleSubmitRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVehicle || !recordModalMode) return;

    if (recordModalMode === 'claim') {
      if (!recordForm.title.trim() || !recordForm.details.trim()) {
        alert('กรุณากรอกชื่ออะไหล่และอาการเสีย/สาเหตุที่ขอเคลม');
        return;
      }
      if (onSaveClaim) {
        const newClaim: PartClaimRecord = {
          id: `clm-${Date.now()}`,
          claimNumber: `CLM-${new Date().getFullYear()}-${String(partClaims.length + 1).padStart(3, '0')}`,
          licensePlate: activeVehicle.licensePlate,
          customerName: activeVehicle.customerName,
          phone: activeVehicle.phone,
          brand: activeVehicle.brand,
          model: activeVehicle.model,
          year: activeVehicle.year,
          partId: selectedInventoryPartId || undefined,
          partNumber: recordForm.partNumber.trim() || 'N/A',
          partName: recordForm.title.trim(),
          qty: Number(recordForm.qty) || 1,
          claimType: recordForm.claimType,
          claimDate: recordForm.date,
          symptomOrReason: recordForm.details.trim(),
          serialNumberOld: recordForm.serialNumberOld.trim() || undefined,
          serialNumberNew: recordForm.serialNumberNew.trim() || undefined,
          supplierOrManufacturer: recordForm.supplierOrManufacturer.trim() || activeVehicle.brand,
          status: recordForm.claimStatus,
          estimatedCost: Number(recordForm.cost) || 0,
          technicianName: recordForm.technicianName.trim() || currentUser.name,
          notes: recordForm.nextRecommendation.trim() || undefined,
          createdAt: new Date().toISOString().split('T')[0],
          updatedAt: new Date().toISOString().split('T')[0],
        };
        onSaveClaim(newClaim);
        setHistoryTab('claims');
      }
      setRecordModalMode(null);
      return;
    }

    if (!recordForm.title.trim()) {
      alert(recordModalMode === 'maintenance' ? 'กรุณาระบุหัวข้อการซ่อมบำรุง' : 'กรุณาระบุชื่ออะไหล่ที่เปลี่ยน');
      return;
    }

    if (onSaveVehicleRecord) {
      const rec: VehicleMaintenanceRecord = {
        id: `vmr-${Date.now()}`,
        vehicleId: activeVehicle.id,
        licensePlate: activeVehicle.licensePlate,
        recordType: recordModalMode,
        date: recordForm.date,
        mileageKm: Number(recordForm.mileageKm) || activeVehicle.currentMileageKm,
        title: recordForm.title.trim(),
        partNumber: recordModalMode === 'part_replacement' ? recordForm.partNumber.trim() || undefined : undefined,
        qty: recordModalMode === 'part_replacement' ? Number(recordForm.qty) || 1 : undefined,
        unit: recordModalMode === 'part_replacement' ? recordForm.unit.trim() || 'ชิ้น' : undefined,
        details: recordForm.details.trim() || '-',
        technicianName: recordForm.technicianName.trim() || currentUser.name,
        cost: Number(recordForm.cost) || 0,
        warrantyMonths: recordModalMode === 'part_replacement' ? Number(recordForm.warrantyMonths) || 0 : undefined,
        nextDueMileageKm: Number(recordForm.nextDueMileageKm) || undefined,
        nextDueDate: recordForm.nextDueDate || undefined,
        nextRecommendation: recordForm.nextRecommendation.trim() || undefined,
        createdAt: new Date().toISOString().split('T')[0],
      };
      onSaveVehicleRecord(
        rec,
        recordModalMode === 'part_replacement' && deductStock && selectedInventoryPartId
          ? selectedInventoryPartId
          : undefined
      );
      setHistoryTab(recordModalMode === 'maintenance' ? 'maintenance' : 'parts');
    }
    setRecordModalMode(null);
  };

  const handleSearchChange = (val: string) => {
    setSearchTerm(val);
    const norm = normalizePlate(val);
    if (!norm) {
      setSelectedVehicle(null);
      return;
    }
    const found = vehicles.find((v) => normalizePlate(v.licensePlate) === norm);
    if (found) {
      setSelectedVehicle(found);
    } else if (selectedVehicle && normalizePlate(selectedVehicle.licensePlate) !== norm) {
      setSelectedVehicle(null);
    }
  };

  const handleSelectCar = (veh: Vehicle) => {
    setSelectedVehicle(veh);
    setSearchTerm(veh.licensePlate);
  };

  const applyPowertrainToFormData = (
    prev: Partial<Vehicle>,
    nextType: VehiclePowertrainType,
    keepExistingNumbers: boolean
  ): Partial<Vehicle> => {
    const nextVin =
      !keepExistingNumbers && prev.vin
        ? nextType === 'ICE'
          ? prev.vin.replace(/^EV(\d+)$/, 'VIN$1')
          : prev.vin.replace(/^VIN(\d+)$/, 'EV$1')
        : prev.vin;
    const nextMotor =
      !keepExistingNumbers && prev.motorNumber
        ? nextType === 'ICE'
          ? prev.motorNumber.replace(/^EM-/, 'ENG-')
          : prev.motorNumber.replace(/^ENG-/, 'EM-')
        : prev.motorNumber;

    if (nextType === 'ICE') {
      return {
        ...prev,
        vehicleType: 'ICE',
        fuelType:
          prev.fuelType === 'เบนซิน' || prev.fuelType === 'ดีเซล' || prev.fuelType === 'แก๊สโซฮอล์ E20'
            ? prev.fuelType
            : 'เบนซิน',
        engineDisplacementCc: prev.engineDisplacementCc || 1500,
        vin: nextVin,
        motorNumber: nextMotor,
        batteryCapacityKWh: 0,
        batterySohPercent: 0,
      };
    }
    if (nextType === 'HYBRID') {
      return {
        ...prev,
        vehicleType: 'HYBRID',
        fuelType: 'เบนซิน-ไฮบริด',
        engineDisplacementCc: prev.engineDisplacementCc || 2000,
        vin: nextVin,
        motorNumber: nextMotor,
        batteryCapacityKWh:
          keepExistingNumbers && (prev.batteryCapacityKWh || 0) > 0
            ? prev.batteryCapacityKWh
            : 1.8,
        batterySohPercent:
          keepExistingNumbers && (prev.batterySohPercent || 0) > 0
            ? prev.batterySohPercent
            : 96.5,
      };
    }
    return {
      ...prev,
      vin: nextVin,
      motorNumber: nextMotor,
      vehicleType: 'EV',
      fuelType: 'ไฟฟ้าล้วน 100%',
      batteryCapacityKWh:
        keepExistingNumbers && (prev.batteryCapacityKWh || 0) >= 10
          ? prev.batteryCapacityKWh
          : 61.4,
      batterySohPercent:
        keepExistingNumbers && (prev.batterySohPercent || 0) > 0
          ? prev.batterySohPercent
          : 99.8,
    };
  };

  const handleFormBrandChange = (newBrand: string) => {
    const nextState = getBrandCategoryFormState(supportedBrands, newBrand, formData.vehicleType);
    const nextModels = getModelsForBrand(supportedBrands, newBrand, nextState.resolvedPowertrain);
    const firstModel = nextModels[0];
    setIsCustomModelEntry(false);
    setFormData((prev) => {
      const nextBase = applyPowertrainToFormData(
        {
          ...prev,
          brand: newBrand,
          model: editingVehicle ? prev.model : firstModel?.name || '',
          year:
            !editingVehicle && firstModel
              ? Math.min(firstModel.yearTo, Math.max(firstModel.yearFrom, Number(prev.year) || firstModel.yearTo))
              : prev.year,
        },
        nextState.resolvedPowertrain,
        Boolean(editingVehicle)
      );
      return nextBase;
    });
  };

  const handleFormPowertrainChange = (nextType: VehiclePowertrainType) => {
    const nextModels = getModelsForBrand(supportedBrands, formData.brand || '', nextType);
    const firstModel = nextModels[0];
    setIsCustomModelEntry(false);
    setFormData((prev) =>
      applyPowertrainToFormData(
        {
          ...prev,
          model: editingVehicle ? prev.model : firstModel?.name || prev.model,
          year:
            !editingVehicle && firstModel
              ? Math.min(firstModel.yearTo, Math.max(firstModel.yearFrom, Number(prev.year) || firstModel.yearTo))
              : prev.year,
        },
        nextType,
        Boolean(editingVehicle)
      )
    );
  };

  const handleOpenAddModal = () => {
    setEditingVehicle(null);
    setVehicleFormError('');
    setIsCustomModelEntry(false);
    const maintenance = calculateNextMaintenance(1000);
    const defaultBrand = brandOptions[0] || 'BYD';
    const initState = getBrandCategoryFormState(supportedBrands, defaultBrand);
    const initType = initState.resolvedPowertrain;
    const isIce = initType === 'ICE';
    const initModels = getModelsForBrand(supportedBrands, defaultBrand, initType);
    const initModel = initModels[0];

    setFormData({
      licensePlate: '',
      province: 'กรุงเทพมหานคร',
      customerName: '',
      phone: '',
      email: '',
      brand: defaultBrand,
      model: initModel?.name || '',
      vehicleType: initType,
      fuelType:
        initType === 'EV' ? 'ไฟฟ้าล้วน 100%' : initType === 'HYBRID' ? 'เบนซิน-ไฮบริด' : 'เบนซิน',
      engineDisplacementCc: 1500,
      color: 'ขาว',
      year: initModel ? initModel.yearTo : new Date().getFullYear(),
      vin: `${isIce ? 'VIN' : 'EV'}${Date.now().toString().slice(-8)}`,
      motorNumber: `${isIce ? 'ENG' : 'EM'}-${Math.floor(Math.random() * 90000 + 10000)}`,
      batteryCapacityKWh: isIce ? 0 : initType === 'HYBRID' ? 1.8 : 61.4,
      batterySohPercent: isIce ? 0 : 99.8,
      currentMileageKm: 1000,
      nextServiceDueDate: maintenance.nextDueDate,
      nextServiceDueMileageKm: maintenance.nextDueMileageKm,
      notes: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (veh: Vehicle) => {
    if (currentUser.role !== 'admin') {
      onRequestEditVehicle(veh);
      return;
    }
    setEditingVehicle(veh);
    setVehicleFormError('');
    const inferredType = inferVehiclePowertrain(veh, supportedBrands);
    const catalogForVeh = getModelsForBrand(supportedBrands, veh.brand, inferredType, {
      allowDisabledBrand: true,
    });
    const matchesCatalog = catalogForVeh.some(
      (m) => m.name.trim().toLowerCase() === (veh.model || '').trim().toLowerCase()
    );
    setIsCustomModelEntry(Boolean(veh.model) && catalogForVeh.length > 0 && !matchesCatalog);
    setFormData({
      ...veh,
      vehicleType: inferredType,
      fuelType:
        veh.fuelType ||
        (inferredType === 'EV' ? 'ไฟฟ้าล้วน 100%' : inferredType === 'HYBRID' ? 'เบนซิน-ไฮบริด' : 'เบนซิน'),
      engineDisplacementCc: veh.engineDisplacementCc || 1500,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setVehicleFormError('');
    if (!formData.licensePlate?.trim() || !formData.customerName?.trim() || !formData.phone?.trim()) {
      setVehicleFormError('กรุณากรอกทะเบียนรถ ชื่อลูกค้า และเบอร์โทรศัพท์');
      return;
    }

    const isIce = activePowertrain === 'ICE';
    const payload: Vehicle = {
      id: editingVehicle ? editingVehicle.id : `veh-${Date.now()}`,
      licensePlate: formData.licensePlate.trim(),
      province: formData.province || 'กรุงเทพมหานคร',
      customerName: formData.customerName.trim(),
      phone: formData.phone.trim(),
      email: formData.email?.trim() || '',
      brand: formData.brand || brandOptions[0] || 'BYD',
      model: formData.model?.trim() || (isIce ? 'Standard' : 'EV Standard'),
      vehicleType: activePowertrain,
      fuelType:
        formData.fuelType ||
        (activePowertrain === 'EV'
          ? 'ไฟฟ้าล้วน 100%'
          : activePowertrain === 'HYBRID'
          ? 'เบนซิน-ไฮบริด'
          : 'เบนซิน'),
      engineDisplacementCc:
        activePowertrain !== 'EV' ? Number(formData.engineDisplacementCc) || 1500 : undefined,
      color: formData.color?.trim() || 'ขาว',
      year: Number(formData.year) || new Date().getFullYear(),
      vin: formData.vin?.trim() || `${isIce ? 'VIN' : 'EV'}${Date.now().toString().slice(-8)}`,
      motorNumber:
        formData.motorNumber?.trim() || `${isIce ? 'ENG' : 'EM'}-${Date.now().toString().slice(-6)}`,
      batteryCapacityKWh: isIce ? 0 : Number(formData.batteryCapacityKWh) || 60,
      batterySohPercent: isIce ? 0 : Number(formData.batterySohPercent) || 100,
      currentMileageKm: Number(formData.currentMileageKm) || 0,
      nextServiceDueDate: formData.nextServiceDueDate || new Date().toISOString().split('T')[0],
      nextServiceDueMileageKm: Number(formData.nextServiceDueMileageKm) || 10000,
      notes: formData.notes || '',
      createdAt: editingVehicle ? editingVehicle.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    onSaveVehicle(payload);
    setSelectedVehicle(payload);
    setSearchTerm(payload.licensePlate);
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Search Control Bar */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <Car className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-zinc-100">
                  ระบบฐานข้อมูลรถยนต์ลูกค้า (Vehicle Database)
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  {selectedVehicle ? 'รายละเอียดรถรายคัน' : `ตารางข้อมูล (${displayedVehicles.length} คัน)`}
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                แสดงข้อมูลรถยนต์ลูกค้าเป็นตาราง ค้นหาได้ทันทีจากทะเบียน ชื่อลูกค้า ยี่ห้อ หรือเลขตัวถัง (VIN) พร้อมปุ่มคัดลอกข้อมูลในแถวเดียว
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {selectedVehicle && (
              <button
                type="button"
                onClick={() => {
                  setSelectedVehicle(null);
                  setSearchTerm('');
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>กลับสู่ตารางข้อมูลรถ</span>
              </button>
            )}

            {canSave && (
              <button
                type="button"
                onClick={handleOpenAddModal}
                className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-emerald-900/30 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>ลงทะเบียนรถยนต์คันใหม่</span>
              </button>
            )}
          </div>
        </div>

        {/* Search Input Bar (คีย์ทะเบียนรถยนต์) */}
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
            <Search className="w-5 h-5" />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="พิมพ์ทะเบียนรถ, ชื่อลูกค้า, เบอร์โทร, ยี่ห้อ/รุ่น, VIN หรือเลขเครื่อง เพื่อกรองแถวในตารางทันที..."
            className="w-full pl-11 pr-10 py-2.5 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-sm font-medium focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-colors"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedVehicle(null);
              }}
              aria-label="ล้างคำค้นหา"
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {!selectedVehicle ? (
        /* ================== VEHICLE DIRECTORY TABLE VIEW (รูปแบบแถว/ตาราง) ================== */
        <div className="space-y-4">
          {/* Compact Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="px-4 py-3 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between">
              <span className="text-xs text-zinc-400 font-medium">รถยนต์ในฐานข้อมูล</span>
              <span className="text-lg font-black text-emerald-400 font-mono tabular-nums">
                {vehicles.length} คัน
              </span>
            </div>
            <div className="px-4 py-3 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between">
              <span className="text-xs text-zinc-400 font-medium">ประวัติการนัดหมายทั้งหมด</span>
              <span className="text-lg font-black text-teal-400 font-mono tabular-nums">
                {appointments.length} รายการ
              </span>
            </div>
            <div className="px-4 py-3 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between">
              <span className="text-xs text-zinc-400 font-medium">ใบตรวจเช็คมาตรฐานรถยนต์</span>
              <span className="text-lg font-black text-cyan-400 font-mono tabular-nums">
                {checklists.length} ใบ
              </span>
            </div>
          </div>

          {/* Responsive Data Table */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-lg">
            <div className="px-5 py-3 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-bold text-zinc-200">
                ตารางข้อมูลรถยนต์ลูกค้า ({displayedVehicles.length} จาก {vehicles.length} คัน)
              </div>
              <span className="text-[11px] text-zinc-400">
                คลิกที่ทะเบียนรถ หรือปุ่ม &quot;ดูประวัติ&quot; เพื่อเปิดดูประวัติการซ่อมบำรุงและเช็คระยะทั้งหมด
              </span>
            </div>

            {displayedVehicles.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Car className="w-10 h-10 text-zinc-600 mx-auto" />
                <div className="text-sm font-bold text-zinc-200">
                  {searchTerm.trim()
                    ? `ไม่พบข้อมูลรถยนต์ที่ตรงกับ "${searchTerm}"`
                    : 'ยังไม่มีข้อมูลรถยนต์ลูกค้าในระบบ'}
                </div>
                <p className="text-xs text-zinc-400">
                  {searchTerm.trim()
                    ? 'ลองเปลี่ยนคำค้นหา หรือล้างคำค้นหาเพื่อแสดงรถทุกคันในตาราง'
                    : 'เริ่มต้นลงทะเบียนรถยนต์ลูกค้าคันแรกเพื่อจัดเก็บประวัติการเช็คระยะ'}
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  {searchTerm.trim() && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 cursor-pointer"
                    >
                      แสดงรถทั้งหมด
                    </button>
                  )}
                  {canSave && (
                    <button
                      type="button"
                      onClick={handleOpenAddModal}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                    >
                      ลงทะเบียนรถยนต์คันใหม่
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-zinc-950 border-b border-zinc-800 text-[11px] uppercase tracking-wide text-zinc-400">
                    <tr>
                      <th className="py-3 px-3 font-semibold whitespace-nowrap">ทะเบียนรถ / จังหวัด</th>
                      <th className="py-3 px-3 font-semibold whitespace-nowrap">ยี่ห้อ · รุ่น · ปี</th>
                      <th className="py-3 px-3 font-semibold whitespace-nowrap">ลูกค้า / เบอร์โทร</th>
                      <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">เลขไมล์ / SOH</th>
                      <th className="py-3 px-3 font-semibold whitespace-nowrap">เลขตัวถัง (VIN) / เลขเครื่อง</th>
                      <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">จัดการ & คัดลอก</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800 text-xs">
                    {displayedVehicles.map((veh) => {
                      const vinText = veh.vin || 'EV-NOT-REGISTERED';
                      const motorText = veh.motorNumber || 'EM-NOT-REGISTERED';
                      const summaryText = `ทะเบียน: ${veh.licensePlate} (${veh.brand} ${veh.model}) | เลขตัวถัง (VIN): ${vinText} | เลขเครื่องยนต์/มอเตอร์: ${motorText}`;
                      const isCopiedCard = copiedKey === `card-${veh.id}`;
                      const isCopiedVin = copiedKey === `vin-${veh.id}`;
                      const isCopiedMotor = copiedKey === `motor-${veh.id}`;

                      return (
                        <tr
                          key={veh.id}
                          className="hover:bg-zinc-950/70 transition-colors"
                        >
                          {/* ทะเบียนรถ / จังหวัด */}
                          <td className="py-3 px-3 align-middle whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleSelectCar(veh)}
                              className="text-left group cursor-pointer"
                            >
                              <div className="font-mono font-bold text-sm text-emerald-400 group-hover:underline">
                                {veh.licensePlate}
                              </div>
                              <div className="text-[11px] text-zinc-400">{veh.province}</div>
                            </button>
                          </td>

                          {/* ยี่ห้อ รุ่น ปี */}
                          <td className="py-3 px-3 align-middle max-w-[200px]">
                            <div className="font-semibold text-zinc-100 truncate" title={`${veh.brand} ${veh.model}`}>
                              {veh.brand} {veh.model}
                            </div>
                            <div className="text-[11px] text-zinc-400 font-mono tabular-nums truncate">
                              {inferVehiclePowertrain(veh, supportedBrands) === 'ICE'
                                ? `สี ${veh.color} · ปี ${veh.year} · ${veh.fuelType || 'น้ำมัน'}${veh.engineDisplacementCc ? ` ${veh.engineDisplacementCc}cc` : ''}`
                                : `สี ${veh.color} · ปี ${veh.year} · ${veh.batteryCapacityKWh} kWh`}
                            </div>
                          </td>

                          {/* ลูกค้า / เบอร์โทร */}
                          <td className="py-3 px-3 align-middle whitespace-nowrap">
                            <div className="font-medium text-zinc-200">
                              {veh.customerName}
                            </div>
                            <div className="text-[11px] text-zinc-400 font-mono tabular-nums">
                              {veh.phone}
                            </div>
                          </td>

                          {/* เลขไมล์ / SOH */}
                          <td className="py-3 px-3 align-middle text-right whitespace-nowrap font-mono tabular-nums">
                            <div className="font-semibold text-zinc-100">
                              {veh.currentMileageKm.toLocaleString()} กม.
                            </div>
                            {inferVehiclePowertrain(veh, supportedBrands) === 'ICE' ? (
                              <div className="text-[11px] font-bold text-amber-400">
                                {POWERTRAIN_LABELS.ICE}
                              </div>
                            ) : (
                              <div
                                className={`text-[11px] font-bold ${
                                  veh.batterySohPercent >= 90
                                    ? 'text-emerald-400'
                                    : veh.batterySohPercent >= 80
                                      ? 'text-amber-400'
                                      : 'text-rose-400'
                                }`}
                              >
                                SOH {veh.batterySohPercent}%
                              </div>
                            )}
                          </td>

                          {/* VIN + Motor Number with 1-click Copy */}
                          <td className="py-3 px-3 align-middle">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] text-zinc-200 max-w-[135px] truncate" title={vinText}>
                                  {vinText}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(vinText, `vin-${veh.id}`)}
                                  title="คัดลอกเลขตัวถัง (VIN)"
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors ${
                                    isCopiedVin
                                      ? 'bg-emerald-600 text-white border-emerald-500'
                                      : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-300 border-zinc-800'
                                  }`}
                                >
                                  {isCopiedVin ? <Check className="w-2.5 h-2.5" /> : <Copy className="w-2.5 h-2.5" />}
                                  <span>{isCopiedVin ? 'คัดลอกแล้ว' : 'VIN'}</span>
                                </button>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] text-zinc-400 max-w-[135px] truncate" title={motorText}>
                                  {motorText}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(motorText, `motor-${veh.id}`)}
                                  title="คัดลอกเลขเครื่องยนต์/มอเตอร์"
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors ${
                                    isCopiedMotor
                                      ? 'bg-emerald-600 text-white border-emerald-500'
                                      : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-300 border-zinc-800'
                                  }`}
                                >
                                  {isCopiedMotor ? <Check className="w-2.5 h-2.5" /> : <Copy className="w-2.5 h-2.5" />}
                                  <span>{isCopiedMotor ? 'คัดลอกแล้ว' : 'เลขเครื่อง'}</span>
                                </button>
                              </div>
                            </div>
                          </td>

                          {/* Row Actions */}
                          <td className="py-3 px-3 align-middle text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleCopyText(summaryText, `card-${veh.id}`)}
                                title="คัดลอกข้อมูลทะเบียน, VIN และเลขเครื่องยนต์"
                                className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                  isCopiedCard
                                    ? 'bg-emerald-600 text-white border-emerald-500'
                                    : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-200 border-zinc-800'
                                }`}
                              >
                                {isCopiedCard ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>คัดลอกแล้ว</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3 text-cyan-400" />
                                    <span>คัดลอกข้อมูล</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSelectCar(veh)}
                                className="flex items-center gap-0.5 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <span>ดูประวัติ</span>
                                <ChevronRight className="w-3 h-3" />
                              </button>

                              <button
                                type="button"
                                onClick={() => onBookAppointmentForCar(veh)}
                                title="เปิดนัดหมายเช็คระยะสำหรับรถคันนี้"
                                className="p-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-cyan-400 border border-zinc-800 transition-colors cursor-pointer"
                              >
                                <Calendar className="w-3.5 h-3.5" />
                              </button>

                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(veh)}
                                  title="แก้ไขข้อมูลรถ"
                                  className="p-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {currentUser.role === 'admin' && (
                                <button
                                  type="button"
                                  onClick={() => onRequestDeleteVehicle(veh)}
                                  title="ลบข้อมูลรถยนต์"
                                  className="p-1.5 rounded-lg bg-zinc-950 hover:bg-rose-500/15 text-rose-400 border border-zinc-800 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : selectedVehicle ? (
        /* ================== ACTIVE VEHICLE PROFILE & REAL SERVICE HISTORY ================== */
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Main Car Profile Card */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-6">
            {/* Header: Plate + Model + Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-800">
              <div className="flex items-center gap-4">
                <div className="px-5 py-2.5 rounded-2xl bg-zinc-950 border-2 border-zinc-700 shadow-inner text-center min-w-[130px]">
                  <div className="text-xl font-black text-zinc-100 tracking-wider font-mono">
                    {selectedVehicle.licensePlate}
                  </div>
                  <div className="text-[11px] text-zinc-400 font-medium">
                    {selectedVehicle.province}
                  </div>
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-1">
                    {selectedVehicle.brand} · {POWERTRAIN_LABELS[inferVehiclePowertrain(selectedVehicle, supportedBrands)]}
                  </div>
                  <h3 className="text-xl font-bold text-zinc-100">
                    {selectedVehicle.brand} {selectedVehicle.model}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    สี {selectedVehicle.color} • ปีจดทะเบียน {selectedVehicle.year}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onBookAppointmentForCar(selectedVehicle)}
                  className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-900/30 transition-all cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>เปิดนัดหมาย</span>
                </button>

                <button
                  onClick={() => onOpenChecklistForCar(selectedVehicle)}
                  className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white shadow-md shadow-cyan-900/30 transition-all cursor-pointer"
                >
                  <FileCheck className="w-3.5 h-3.5" />
                  <span>ตรวจเช็คมาตรฐาน</span>
                </button>

                <button
                  onClick={() => handleOpenEditModal(selectedVehicle)}
                  className="p-2 rounded-xl text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-colors cursor-pointer"
                  title="แก้ไขข้อมูลรถ"
                >
                  <Edit3 className="w-4 h-4" />
                </button>

                {currentUser.role === 'admin' && (
                  <button
                    onClick={() => onRequestDeleteVehicle(selectedVehicle)}
                    className="p-2 rounded-xl text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 border border-rose-500/30 transition-colors cursor-pointer"
                    title="ลบข้อมูลรถยนต์"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Spec Matrix Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {inferVehiclePowertrain(selectedVehicle, supportedBrands) === 'ICE' ? (
                <div className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800">
                  <span className="text-[11px] text-zinc-400 flex items-center gap-1">
                    <Fuel className="w-3.5 h-3.5 text-amber-400" />
                    <span>ประเภทเครื่องยนต์</span>
                  </span>
                  <div className="text-lg font-black text-amber-400 mt-1">
                    {selectedVehicle.fuelType || 'เบนซิน'}
                  </div>
                  <span className="text-[10px] text-zinc-500">
                    {POWERTRAIN_LABELS.ICE}
                    {selectedVehicle.engineDisplacementCc
                      ? ` · ${selectedVehicle.engineDisplacementCc.toLocaleString()} cc`
                      : ''}
                  </span>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800">
                  <span className="text-[11px] text-zinc-400 flex items-center gap-1">
                    <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      {inferVehiclePowertrain(selectedVehicle, supportedBrands) === 'HYBRID'
                        ? 'แบตเตอรี่ Hybrid (SOH)'
                        : 'สุขภาพแบต (SOH)'}
                    </span>
                  </span>
                  <div className="text-lg font-black text-emerald-400 mt-1">
                    {selectedVehicle.batterySohPercent}%
                  </div>
                  <span className="text-[10px] text-zinc-500">
                    ความจุ {selectedVehicle.batteryCapacityKWh} kWh
                  </span>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800">
                <span className="text-[11px] text-zinc-400 flex items-center gap-1">
                  <Gauge className="w-3.5 h-3.5 text-teal-400" />
                  <span>เลขไมล์ปัจจุบัน</span>
                </span>
                <div className="text-lg font-black text-zinc-100 mt-1 font-mono">
                  {selectedVehicle.currentMileageKm.toLocaleString()} กม.
                </div>
                <span className="text-[10px] text-zinc-500">อัปเดตจากการเข้ารับบริการ</span>
              </div>

              <div className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800">
                <span className="text-[11px] text-zinc-400 flex items-center gap-1">
                  <CalendarClock className="w-3.5 h-3.5 text-amber-400" />
                  <span>กำหนดเช็คระยะถัดไป</span>
                </span>
                <div className="text-sm font-bold text-amber-300 mt-1">
                  {new Date(selectedVehicle.nextServiceDueDate).toLocaleDateString('th-TH')}
                </div>
                <span className="text-[10px] text-zinc-500">
                  เป้าหมาย {selectedVehicle.nextServiceDueMileageKm.toLocaleString()} กม.
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800">
                <span className="text-[11px] text-zinc-400 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-indigo-400" />
                  <span>เจ้าของรถ & โทร</span>
                </span>
                <div className="text-sm font-bold text-zinc-100 mt-1 truncate">
                  {selectedVehicle.customerName}
                </div>
                <span className="text-[10px] text-emerald-400 font-mono">
                  {selectedVehicle.phone}
                </span>
              </div>
            </div>

            {/* Identifiers: VIN & Motor # with One-Click Copy Data Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-zinc-950/60 border border-zinc-800 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-zinc-400 text-[10px] uppercase font-semibold">
                    เลขตัวถัง (VIN Chassis Number):
                  </span>
                  <div className="font-mono text-zinc-200 font-medium mt-0.5 truncate">
                    {selectedVehicle.vin || 'EV-NOT-REGISTERED'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      selectedVehicle.vin || 'EV-NOT-REGISTERED',
                      `active-vin-${selectedVehicle.id}`
                    )
                  }
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    copiedKey === `active-vin-${selectedVehicle.id}`
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border-zinc-700'
                  }`}
                >
                  {copiedKey === `active-vin-${selectedVehicle.id}` ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>คัดลอกแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-cyan-400" />
                      <span>คัดลอกข้อมูล</span>
                    </>
                  )}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-zinc-400 text-[10px] uppercase font-semibold">
                    หมายเลขมอเตอร์ไฟฟ้า / เครื่องยนต์:
                  </span>
                  <div className="font-mono text-zinc-200 font-medium mt-0.5 truncate">
                    {selectedVehicle.motorNumber || 'EM-NOT-REGISTERED'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      selectedVehicle.motorNumber || 'EM-NOT-REGISTERED',
                      `active-motor-${selectedVehicle.id}`
                    )
                  }
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    copiedKey === `active-motor-${selectedVehicle.id}`
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border-zinc-700'
                  }`}
                >
                  {copiedKey === `active-motor-${selectedVehicle.id}` ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>คัดลอกแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-cyan-400" />
                      <span>คัดลอกข้อมูล</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* ================== ACTUAL SERVICE HISTORY (ซ่อมบำรุง / เปลี่ยนอะไหล่ / เคลม / ประวัติศูนย์) ================== */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-6">
            {/* Header & Quick Add Actions */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-teal-500/15 text-teal-400 border border-teal-500/30">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-zinc-100">
                    สมุดประวัติการบำรุงรักษารถยนต์ (ซ่อมบำรุง • เปลี่ยนอะไหล่ • เคลม)
                  </h3>
                  <p className="text-xs text-zinc-400">
                    บันทึกข้อมูลการซ่อมบำรุง เปลี่ยนอะไหล่ และเคลมสำหรับทะเบียน{' '}
                    <span className="font-mono font-bold text-zinc-200">{selectedVehicle.licensePlate}</span>{' '}
                    เพื่อวางแผนการบำรุงในรอบถัดไป
                  </p>
                </div>
              </div>

              {canSave && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenRecordModal('maintenance')}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>+ ซ่อมบำรุง</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenRecordModal('part_replacement')}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white transition-colors cursor-pointer"
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>+ เปลี่ยนอะไหล่</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenRecordModal('claim')}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white transition-colors cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>+ แจ้งเคลม</span>
                  </button>
                </div>
              )}
            </div>

            {/* Next Maintenance Plan Banner */}
            {latestNextPlan && (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400 shrink-0 mt-0.5">
                    <CalendarPlus className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-emerald-300">
                      แผนการบำรุงรักษารอบถัดไป (Next Maintenance Reminder)
                    </div>
                    <p className="text-xs text-zinc-200 leading-relaxed">
                      {latestNextPlan.nextRecommendation}
                    </p>
                  </div>
                </div>
                <div className="sm:text-right shrink-0 space-y-0.5 border-t sm:border-t-0 pt-2 sm:pt-0 border-emerald-500/20">
                  <div className="text-xs font-bold text-amber-300 font-mono tabular-nums">
                    กำหนด: {new Date(latestNextPlan.nextDueDate).toLocaleDateString('th-TH')}
                  </div>
                  <div className="text-[11px] text-zinc-300 font-mono tabular-nums">
                    ที่เลขไมล์ {latestNextPlan.nextDueMileageKm.toLocaleString()} กม.
                  </div>
                </div>
              </div>
            )}

            {/* Sub-Tabs Filter */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-zinc-950 border border-zinc-800 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setHistoryTab('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  historyTab === 'all'
                    ? 'bg-zinc-800 text-zinc-100 border border-zinc-700'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                ทั้งหมด
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab('maintenance')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  historyTab === 'maintenance'
                    ? 'bg-emerald-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>ซ่อมบำรุง ({vehicleMaintenanceRecords.length + vehicleJobs.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab('parts')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  historyTab === 'parts'
                    ? 'bg-cyan-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>
                  เปลี่ยนอะไหล่ ({vehiclePartReplacementRecords.length + vehicleJobReplacedParts.length})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab('claims')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  historyTab === 'claims'
                    ? 'bg-amber-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>เคลม ({vehicleClaims.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab('service_other')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  historyTab === 'service_other'
                    ? 'bg-indigo-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  นัดหมาย & ตรวจเช็ค & CSAT (
                  {vehicleAppointments.length + vehicleChecklists.length + vehicleRatings.length})
                </span>
              </button>
            </div>

            {/* TOPIC 1: ซ่อมบำรุง (Maintenance) */}
            {(historyTab === 'all' || historyTab === 'maintenance') && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-2">
                    <Wrench className="w-4 h-4" />
                    <span>
                      1. ประวัติการซ่อมบำรุง ({vehicleMaintenanceRecords.length + vehicleJobs.length} รายการ)
                    </span>
                  </h4>
                  {canSave && (
                    <button
                      type="button"
                      onClick={() => handleOpenRecordModal('maintenance')}
                      className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                    >
                      + เพิ่มบันทึกซ่อมบำรุง
                    </button>
                  )}
                </div>

                {vehicleMaintenanceRecords.length === 0 && vehicleJobs.length === 0 ? (
                  <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800/80 text-center text-zinc-500 text-xs">
                    ยังไม่มีบันทึกประวัติการซ่อมบำรุงสำหรับรถคันนี้
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {vehicleMaintenanceRecords.map((rec) => (
                      <div
                        key={rec.id}
                        className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-zinc-100 text-sm">{rec.title}</span>
                            <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                              • วันที่ {rec.date} • ไมล์ {rec.mileageKm.toLocaleString()} กม.
                            </span>
                          </div>
                          <p className="text-zinc-300 leading-relaxed">{rec.details}</p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                            <span>ช่างผู้ดูแล: {rec.technicianName}</span>
                            {rec.nextDueDate && (
                              <span className="text-amber-300 font-mono">
                                • รอบถัดไป: {rec.nextDueDate} (
                                {rec.nextDueMileageKm ? `${rec.nextDueMileageKm.toLocaleString()} กม.` : '-'})
                              </span>
                            )}
                          </div>
                          {rec.nextRecommendation && (
                            <div className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2.5 py-1.5 mt-1">
                              คำแนะนำรอบหน้า: {rec.nextRecommendation}
                            </div>
                          )}
                        </div>
                        <div className="flex sm:flex-col items-end justify-between gap-2 shrink-0">
                          <span className="font-mono tabular-nums font-bold text-emerald-400 text-sm">
                            ฿{rec.cost.toLocaleString()}
                          </span>
                          {canEdit && onDeleteVehicleRecord && (
                            <button
                              type="button"
                              onClick={() => onDeleteVehicleRecord(rec.id)}
                              className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                              title="ลบบันทึก"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}

                    {vehicleJobs.map((job) => (
                      <div
                        key={job.id}
                        className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-cyan-400">{job.jobNumber}</span>
                            <span className="font-bold text-zinc-100">{job.symptomReported}</span>
                          </div>
                          <div className="text-zinc-300">
                            การแก้ไข: {job.actionTaken || job.initialDiagnosis}
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            วันที่: {job.createdAt} • ช่าง: {job.technician} • สถานะ: {job.status}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-mono tabular-nums font-bold text-emerald-400">
                            ฿{(job.totalLaborCost + job.totalPartsCost).toLocaleString()}
                          </span>
                          <div className="text-[10px] text-zinc-500">งานแก้ไขปัญหา</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TOPIC 2: เปลี่ยนอะไหล่ (Parts Replacement) */}
            {(historyTab === 'all' || historyTab === 'parts') && (
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-2">
                    <Package className="w-4 h-4" />
                    <span>
                      2. ประวัติการเปลี่ยนอะไหล่ (
                      {vehiclePartReplacementRecords.length + vehicleJobReplacedParts.length} รายการ)
                    </span>
                  </h4>
                  {canSave && (
                    <button
                      type="button"
                      onClick={() => handleOpenRecordModal('part_replacement')}
                      className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                    >
                      + บันทึกเปลี่ยนอะไหล่
                    </button>
                  )}
                </div>

                {vehiclePartReplacementRecords.length === 0 && vehicleJobReplacedParts.length === 0 ? (
                  <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800/80 text-center text-zinc-500 text-xs">
                    ยังไม่มีบันทึกประวัติการเปลี่ยนอะไหล่สำหรับรถคันนี้
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {vehiclePartReplacementRecords.map((rec) => (
                      <div
                        key={rec.id}
                        className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {rec.partNumber && (
                              <span className="font-mono font-bold text-cyan-400">{rec.partNumber}</span>
                            )}
                            <span className="font-bold text-zinc-100 text-sm">{rec.title}</span>
                            <span className="text-[11px] text-zinc-300 font-mono">
                              จำนวน {rec.qty || 1} {rec.unit || 'ชิ้น'}
                            </span>
                          </div>
                          <p className="text-zinc-400">{rec.details}</p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                            <span>วันที่เปลี่ยน: {rec.date}</span>
                            <span>• ไมล์: {rec.mileageKm.toLocaleString()} กม.</span>
                            <span>• ช่าง: {rec.technicianName}</span>
                            {rec.warrantyMonths ? (
                              <span className="text-emerald-400">
                                • รับประกัน {rec.warrantyMonths} เดือน
                              </span>
                            ) : null}
                          </div>
                          {(rec.nextDueDate || rec.nextRecommendation) && (
                            <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5 mt-1">
                              เปลี่ยนรอบถัดไป: {rec.nextDueDate || '-'}{' '}
                              {rec.nextDueMileageKm ? `/ ${rec.nextDueMileageKm.toLocaleString()} กม.` : ''}
                              {rec.nextRecommendation ? ` — ${rec.nextRecommendation}` : ''}
                            </div>
                          )}
                        </div>
                        <div className="flex sm:flex-col items-end justify-between gap-2 shrink-0">
                          <span className="font-mono tabular-nums font-bold text-cyan-400 text-sm">
                            ฿{rec.cost.toLocaleString()}
                          </span>
                          {canEdit && onDeleteVehicleRecord && (
                            <button
                              type="button"
                              onClick={() => onDeleteVehicleRecord(rec.id)}
                              className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                              title="ลบบันทึก"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}

                    {vehicleJobReplacedParts.map((jp) => (
                      <div
                        key={jp.id}
                        className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-zinc-400">{jp.jobNumber}</span>
                            <span className="font-bold text-zinc-100">{jp.name}</span>
                            <span className="text-zinc-400 font-mono">x{jp.qty}</span>
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            วันที่: {jp.date} • ช่าง: {jp.technician}
                          </div>
                        </div>
                        <div className="font-mono tabular-nums font-bold text-cyan-400">
                          ฿{(jp.qty * jp.unitPrice).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TOPIC 3: เคลม (Claims) */}
            {(historyTab === 'all' || historyTab === 'claims') && (
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4" />
                    <span>3. ประวัติการเคลมอะไหล่ ({vehicleClaims.length} รายการ)</span>
                  </h4>
                  {canSave && (
                    <button
                      type="button"
                      onClick={() => handleOpenRecordModal('claim')}
                      className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                    >
                      + แจ้งเคลมอะไหล่
                    </button>
                  )}
                </div>

                {vehicleClaims.length === 0 ? (
                  <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800/80 text-center text-zinc-500 text-xs">
                    ยังไม่มีประวัติการเคลมอะไหล่สำหรับรถคันนี้
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {vehicleClaims.map((clm) => (
                      <div
                        key={clm.id}
                        className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-amber-400">{clm.claimNumber}</span>
                            <span className="font-bold text-zinc-100 text-sm">{clm.partName}</span>
                            <span className="text-[11px] font-mono text-zinc-400">
                              ({clm.partNumber}) x{clm.qty}
                            </span>
                          </div>
                          <p className="text-zinc-300">สาเหตุ/อาการ: {clm.symptomOrReason}</p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                            <span>ประเภท: {CLAIM_TYPE_LABELS[clm.claimType]}</span>
                            <span>• วันที่แจ้ง: {clm.claimDate}</span>
                            <span>• ผู้รับเคลม: {clm.supplierOrManufacturer}</span>
                            {clm.serialNumberOld && (
                              <span className="font-mono">• S/N เดิม: {clm.serialNumberOld}</span>
                            )}
                            {clm.serialNumberNew && (
                              <span className="font-mono text-emerald-400">
                                • S/N ใหม่: {clm.serialNumberNew}
                              </span>
                            )}
                          </div>
                          <ServiceLifecycleTimeline
                            type="part_claim"
                            status={clm.status}
                            variant="compact"
                            showStepLabels
                            className="max-w-lg pt-1.5"
                          />
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <div
                            className={`text-xs font-bold ${
                              clm.status === 'completed'
                                ? 'text-emerald-400'
                                : clm.status === 'rejected'
                                ? 'text-rose-400'
                                : 'text-amber-400'
                            }`}
                          >
                            {CLAIM_STATUS_LABELS[clm.status]}
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-zinc-400">
                            มูลค่า ฿{clm.estimatedCost.toLocaleString()}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Existing Sections: Appointments, Checklists, CSAT */}
            {(historyTab === 'all' || historyTab === 'service_other') && (
              <>
                {/* Section: Actual Appointments History */}
                <div className="space-y-3 pt-1">
                  <h4 className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-emerald-400" />
                    <span>ประวัตินัดหมายเข้าเช็คระยะ ({vehicleAppointments.length} ครั้ง)</span>
                  </h4>

                  {vehicleAppointments.length === 0 ? (
                    <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800/80 text-center text-zinc-500 text-xs">
                      ยังไม่มีประวัตินัดหมายสำหรับรถคันนี้
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {vehicleAppointments.map((app) => (
                        <div
                          key={app.id}
                          className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-zinc-100">
                                {app.serviceType === 'periodic_6m'
                                  ? 'เช็คระยะ 6 เดือน'
                                  : app.serviceType === 'periodic_1y'
                                  ? 'เช็คระยะทุก 1 ปี'
                                  : app.serviceType === 'periodic_10k'
                                  ? 'เช็คระยะ 10,000 กม.'
                                  : app.serviceType === 'battery_diagnostic'
                                  ? 'ตรวจวัดสุขภาพแบตเตอรี่ HV'
                                  : 'งานซ่อมบำรุง'}
                              </span>
                              <span
                                className={`text-[11px] font-bold ${
                                  app.status === 'completed'
                                    ? 'text-emerald-400'
                                    : app.status === 'in_progress'
                                    ? 'text-purple-400'
                                    : 'text-blue-400'
                                }`}
                              >
                                • {app.status === 'completed' ? 'เสร็จสิ้น' : app.status}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-400 flex items-center gap-2">
                              <span>
                                วันที่: {app.date} ({app.time} น.)
                              </span>
                              <span>•</span>
                              <span className="font-mono tabular-nums">
                                เลขไมล์บริการ: {app.currentMileageKm?.toLocaleString()} กม.
                              </span>
                            </div>
                          </div>

                          <div className="text-right">
                            <span className="font-mono tabular-nums font-bold text-emerald-400">
                              ฿{app.totalCost?.toLocaleString() || 0}
                            </span>
                            {app.notes && (
                              <div className="text-[10px] text-zinc-500 max-w-[200px] truncate">
                                {app.notes}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Section: Actual Inspection Checklists History */}
                <div className="space-y-3 pt-2">
                  <h4 className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-cyan-400" />
                    <span>ประวัติใบรายงานผลตรวจเช็คมาตรฐาน ({vehicleChecklists.length} ฉบับ)</span>
                  </h4>

                  {vehicleChecklists.length === 0 ? (
                    <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800/80 text-center text-zinc-500 text-xs">
                      ยังไม่มีใบตรวจเช็คมาตรฐานสำหรับรถคันนี้
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {vehicleChecklists.map((chk) => (
                        <div
                          key={chk.id}
                          className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-zinc-100">
                                ตรวจเช็คมาตรฐาน {chk.vehicleType || 'EV'} ({chk.items?.length || 0} จุด)
                              </span>
                              <span
                                className={`text-[11px] font-bold ${
                                  chk.overallStatus === 'passed' ? 'text-emerald-400' : 'text-amber-400'
                                }`}
                              >
                                • {chk.overallStatus === 'passed' ? 'ผ่านเกณฑ์มาตรฐาน' : 'เฝ้าระวัง'}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              ตรวจวันที่: {chk.inspectionDate} โดย {chk.inspectorName} ({chk.inspectorRole})
                            </div>
                          </div>

                          <div className="text-right">
                            <span className="text-[11px] text-cyan-300 font-mono">
                              {chk.items?.length || 0} จุดตรวจสอบ
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Section: Actual Customer CSAT & Feedback History */}
                <div className="space-y-3 pt-2">
                  <h4 className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-2">
                    <Star className="w-4 h-4 text-amber-400" />
                    <span>ประวัติความพึงพอใจลูกค้า CSAT ({vehicleRatings.length} รายการ)</span>
                  </h4>

                  {vehicleRatings.length === 0 ? (
                    <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800/80 text-center text-zinc-500 text-xs">
                      ยังไม่มีบันทึกผลประเมินความพึงพอใจสำหรับรถคันนี้
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {vehicleRatings.map((rat) => (
                        <div
                          key={rat.id}
                          className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-amber-400">
                                {rat.averageRating} / 5.0 ดาว
                              </span>
                              {rat.isComplaint && (
                                <span className="text-[11px] font-bold text-rose-400">• ข้อร้องเรียน</span>
                              )}
                            </div>
                            <div className="text-[11px] text-zinc-300 italic">
                              "{rat.comment || 'ไม่มีข้อคิดเห็นเพิ่มเติม'}"
                            </div>
                          </div>

                          <div className="text-right text-[11px] text-zinc-500">
                            วันที่: {rat.createdAt}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {/* Modal: Add or Edit Vehicle */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden my-6 animate-in fade-in">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-b border-zinc-800 bg-zinc-950/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  <Car className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">
                    {editingVehicle
                      ? 'แก้ไขข้อมูลรถยนต์ลูกค้า'
                      : `ลงทะเบียน${
                          activePowertrain === 'ICE'
                            ? 'รถยนต์น้ำมัน'
                            : activePowertrain === 'HYBRID'
                            ? 'รถยนต์ไฮบริด'
                            : 'รถยนต์ไฟฟ้า'
                        }รายการใหม่`}
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    ปรับแบบฟอร์มตามหมวดหมู่ที่เปิดให้บริการ ({enabledCategories.map((c) => POWERTRAIN_LABELS[c]).join(' · ')})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="ปิดหน้าต่างลงทะเบียนรถ"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {vehicleFormError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{vehicleFormError}</span>
                </div>
              )}

              {/* Supported Car Brands Category Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-zinc-950/80 border border-zinc-800">
                <div>
                  <div className="text-xs font-semibold text-zinc-200">
                    หมวดหมู่รถยนต์ที่รองรับ ({formData.brand || 'ยี่ห้อรถ'})
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    อิงจากการตั้งค่า Supported Car Brands: {allowedBrandCategories.map((c) => POWERTRAIN_LABELS[c]).join(', ')}
                  </div>
                </div>
                <div
                  className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 p-1 rounded-xl text-[11px]"
                  role="group"
                  aria-label="หมวดหมู่รถยนต์ที่รองรับสำหรับทะเบียนรถ"
                >
                  {allowedBrandCategories.includes('ICE') && (
                    <button
                      type="button"
                      onClick={() => handleFormPowertrainChange('ICE')}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        activePowertrain === 'ICE'
                          ? 'bg-amber-600 text-white shadow-sm'
                          : 'text-zinc-400 hover:text-amber-300'
                      }`}
                    >
                      <Fuel className="w-3 h-3" />
                      <span>รถน้ำมัน</span>
                    </button>
                  )}
                  {allowedBrandCategories.includes('HYBRID') && (
                    <button
                      type="button"
                      onClick={() => handleFormPowertrainChange('HYBRID')}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        activePowertrain === 'HYBRID'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-zinc-400 hover:text-emerald-300'
                      }`}
                    >
                      <Layers className="w-3 h-3" />
                      <span>รถไฮบริด</span>
                    </button>
                  )}
                  {allowedBrandCategories.includes('EV') && (
                    <button
                      type="button"
                      onClick={() => handleFormPowertrainChange('EV')}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        activePowertrain === 'EV'
                          ? 'bg-cyan-600 text-white shadow-sm'
                          : 'text-zinc-400 hover:text-cyan-300'
                      }`}
                    >
                      <Zap className="w-3 h-3" />
                      <span>รถไฟฟ้า</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Plate & Province */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    ทะเบียนรถยนต์ *
                  </label>
                  <input
                    type="text"
                    value={formData.licensePlate}
                    onChange={(e) => setFormData({ ...formData, licensePlate: e.target.value })}
                    placeholder="เช่น 1กก 9999"
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-bold uppercase focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    จังหวัด *
                  </label>
                  <input
                    type="text"
                    value={formData.province}
                    onChange={(e) => setFormData({ ...formData, province: e.target.value })}
                    placeholder="กรุงเทพมหานคร"
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
              </div>

              {/* Owner Info */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    ชื่อ-นามสกุล ลูกค้า *
                  </label>
                  <input
                    type="text"
                    value={formData.customerName}
                    onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                    placeholder="เช่น สมชาย ใจดี"
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    เบอร์โทรศัพท์ *
                  </label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="081-234-5678"
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    อีเมล
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="somchai@email.com"
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Brand, Model, Year, Color */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="veh-reg-brand"
                      className="block text-xs font-medium text-zinc-300 mb-1"
                    >
                      ยี่ห้อรถ (Supported Car Brands)
                    </label>
                    <select
                      id="veh-reg-brand"
                      value={formData.brand}
                      onChange={(e) => handleFormBrandChange(e.target.value)}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer"
                    >
                      {enabledBrandItems.length > 0
                        ? enabledBrandItems.map((b) => (
                            <option key={b.id} value={b.name}>
                              {b.name}
                            </option>
                          ))
                        : brandOptions.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="veh-reg-model"
                      className="block text-xs font-medium text-zinc-300 mb-1"
                    >
                      รุ่น (Model · {availableModels.length} รุ่น)
                    </label>
                    {availableModels.length > 0 && !isCustomModelEntry ? (
                      <select
                        id="veh-reg-model"
                        value={
                          availableModels.some((m) => m.name === formData.model)
                            ? formData.model
                            : ''
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '__custom__') {
                            setIsCustomModelEntry(true);
                            setFormData({ ...formData, model: '' });
                            return;
                          }
                          const chosen = availableModels.find((m) => m.name === val);
                          setFormData((prev) => ({
                            ...prev,
                            model: val,
                            year: chosen
                              ? Math.min(
                                  chosen.yearTo,
                                  Math.max(chosen.yearFrom, Number(prev.year) || chosen.yearTo)
                                )
                              : prev.year,
                          }));
                        }}
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer"
                      >
                        <option value="">-- เลือกรุ่นรถยนต์ --</option>
                        {availableModels.map((m) => (
                          <option key={m.id} value={m.name}>
                            {m.name} ({m.yearFrom}–{m.yearTo})
                          </option>
                        ))}
                        <option value="__custom__">+ ระบุรุ่นอื่นเอง...</option>
                      </select>
                    ) : (
                      <div className="space-y-1">
                        <input
                          id="veh-reg-model"
                          type="text"
                          value={formData.model}
                          onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                          placeholder={
                            activePowertrain === 'ICE'
                              ? 'เช่น Civic, D-Max, Ranger'
                              : activePowertrain === 'HYBRID'
                              ? 'เช่น Camry Hybrid, CR-V e:HEV'
                              : 'เช่น Seal AWD, Model Y, AION Y Plus'
                          }
                          className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                        />
                        {availableModels.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsCustomModelEntry(false);
                              setFormData((prev) => ({
                                ...prev,
                                model: availableModels[0]?.name || '',
                              }));
                            }}
                            className="text-[10px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
                          >
                            ← เลือกจากรายการรุ่นมาตรฐาน ({availableModels.length})
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="veh-reg-year"
                      className="block text-xs font-medium text-zinc-300 mb-1"
                    >
                      ปีที่ผลิต / จดทะเบียน
                    </label>
                    <select
                      id="veh-reg-year"
                      value={formData.year}
                      onChange={(e) =>
                        setFormData({ ...formData, year: parseInt(e.target.value, 10) || 2024 })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500 cursor-pointer"
                    >
                      {formData.year && !availableYears.includes(Number(formData.year)) && (
                        <option value={formData.year}>
                          {formData.year} (พ.ศ. {Number(formData.year) + 543})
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
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      สี
                    </label>
                    <input
                      type="text"
                      value={formData.color}
                      onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                      placeholder="เช่น ดำ, ขาว, เทา"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* VIN & Motor/Engine Identifier */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    เลขตัวถัง (VIN)
                  </label>
                  <input
                    type="text"
                    value={formData.vin}
                    onChange={(e) => setFormData({ ...formData, vin: e.target.value })}
                    placeholder="17 หลัก หรือรหัสตัวถัง"
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    {activePowertrain === 'ICE'
                      ? 'หมายเลขเครื่องยนต์ (Engine No.)'
                      : activePowertrain === 'HYBRID'
                      ? 'หมายเลขเครื่องยนต์ / มอเตอร์ไฮบริด'
                      : 'หมายเลขมอเตอร์ไฟฟ้า (Motor No.)'}
                  </label>
                  <input
                    type="text"
                    value={formData.motorNumber}
                    onChange={(e) => setFormData({ ...formData, motorNumber: e.target.value })}
                    placeholder={activePowertrain === 'ICE' ? 'เช่น ENG-4JJ3-8821' : 'เช่น EM-88921'}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Dynamic Technical Specs & Mileage */}
              {activePowertrain === 'ICE' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      ประเภทเชื้อเพลิง
                    </label>
                    <select
                      value={formData.fuelType || 'เบนซิน'}
                      onChange={(e) => setFormData({ ...formData, fuelType: e.target.value })}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                    >
                      <option value="เบนซิน">เบนซิน (Gasoline)</option>
                      <option value="ดีเซล">ดีเซล (Diesel)</option>
                      <option value="แก๊สโซฮอล์ E20">แก๊สโซฮอล์ E20 / E85</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      ขนาดเครื่องยนต์ (cc)
                    </label>
                    <input
                      type="number"
                      step="100"
                      value={formData.engineDisplacementCc ?? 1500}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          engineDisplacementCc: parseInt(e.target.value) || 1500,
                        })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      เลขไมล์ปัจจุบัน (กม.)
                    </label>
                    <input
                      type="number"
                      value={formData.currentMileageKm}
                      onChange={(e) => {
                        const km = parseInt(e.target.value) || 0;
                        const maintenance = calculateNextMaintenance(km);
                        setFormData({
                          ...formData,
                          currentMileageKm: km,
                          nextServiceDueDate: maintenance.nextDueDate,
                          nextServiceDueMileageKm: maintenance.nextDueMileageKm,
                        });
                      }}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              ) : activePowertrain === 'HYBRID' ? (
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      ความจุแบต Hybrid (kWh)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={formData.batteryCapacityKWh}
                      onChange={(e) =>
                        setFormData({ ...formData, batteryCapacityKWh: parseFloat(e.target.value) || 1.8 })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      สุขภาพแบต HV SOH (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={formData.batterySohPercent}
                      onChange={(e) =>
                        setFormData({ ...formData, batterySohPercent: parseFloat(e.target.value) || 96.5 })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      ขนาดเครื่องยนต์ (cc)
                    </label>
                    <input
                      type="number"
                      step="100"
                      value={formData.engineDisplacementCc ?? 2000}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          engineDisplacementCc: parseInt(e.target.value) || 2000,
                        })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      เลขไมล์ปัจจุบัน (กม.)
                    </label>
                    <input
                      type="number"
                      value={formData.currentMileageKm}
                      onChange={(e) => {
                        const km = parseInt(e.target.value) || 0;
                        const maintenance = calculateNextMaintenance(km);
                        setFormData({
                          ...formData,
                          currentMileageKm: km,
                          nextServiceDueDate: maintenance.nextDueDate,
                          nextServiceDueMileageKm: maintenance.nextDueMileageKm,
                        });
                      }}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      ความจุแบตเตอรี่ (kWh)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={formData.batteryCapacityKWh}
                      onChange={(e) =>
                        setFormData({ ...formData, batteryCapacityKWh: parseFloat(e.target.value) || 60 })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      สุขภาพแบต SOH (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={formData.batterySohPercent}
                      onChange={(e) =>
                        setFormData({ ...formData, batterySohPercent: parseFloat(e.target.value) || 100 })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      เลขไมล์ปัจจุบัน (กม.)
                    </label>
                    <input
                      type="number"
                      value={formData.currentMileageKm}
                      onChange={(e) => {
                        const km = parseInt(e.target.value) || 0;
                        const maintenance = calculateNextMaintenance(km);
                        setFormData({
                          ...formData,
                          currentMileageKm: km,
                          nextServiceDueDate: maintenance.nextDueDate,
                          nextServiceDueMileageKm: maintenance.nextDueMileageKm,
                        });
                      }}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 rounded-xl cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-md shadow-emerald-900/30 cursor-pointer"
                >
                  {editingVehicle ? 'บันทึกการแก้ไข' : 'ลงทะเบียนรถยนต์'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Record Maintenance / Part Replacement / Claim for Selected Vehicle */}
      {recordModalMode && activeVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in">
            <div className="flex items-center justify-between p-5 border-b border-zinc-800 bg-zinc-950/60 shrink-0">
              <div className="flex items-center gap-2.5">
                <div
                  className={`p-2 rounded-xl border ${
                    recordModalMode === 'maintenance'
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : recordModalMode === 'part_replacement'
                      ? 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
                      : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                  }`}
                >
                  {recordModalMode === 'maintenance' ? (
                    <Wrench className="w-5 h-5" />
                  ) : recordModalMode === 'part_replacement' ? (
                    <Package className="w-5 h-5" />
                  ) : (
                    <ClipboardCheck className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">
                    {recordModalMode === 'maintenance'
                      ? 'บันทึกข้อมูลการซ่อมบำรุงรถลูกค้า'
                      : recordModalMode === 'part_replacement'
                      ? 'บันทึกข้อมูลการเปลี่ยนอะไหล่'
                      : 'บันทึกแจ้งเคลมอะไหล่'}
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    ทะเบียน {activeVehicle.licensePlate} • {activeVehicle.brand} {activeVehicle.model}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRecordModalMode(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitRecord} className="p-6 space-y-4 overflow-y-auto flex-1">
              {/* Optional Inventory Part Selector for Part Replacement or Claim */}
              {(recordModalMode === 'part_replacement' || recordModalMode === 'claim') &&
                partsInventory.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                    <label className="block text-xs font-semibold text-cyan-300">
                      ดึงข้อมูลอะไหล่จากคลังอะไหล่ (ไม่บังคับ)
                    </label>
                    <select
                      value={selectedInventoryPartId}
                      onChange={(e) => handleSelectInventoryPart(e.target.value)}
                      className="w-full px-3 py-2 bg-zinc-900 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-cyan-500"
                    >
                      <option value="">-- พิมพ์ชื่ออะไหล่เอง หรือเลือกจากคลังสต๊อก --</option>
                      {partsInventory.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.partNumber}] {p.name} — {p.brand} {p.model} (คงเหลือ {p.stockQty} {p.unit} / ฿
                          {p.sellingPrice.toLocaleString()})
                        </option>
                      ))}
                    </select>
                    {recordModalMode === 'part_replacement' && selectedInventoryPartId && (
                      <label className="flex items-center gap-2 text-xs text-zinc-300 pt-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={deductStock}
                          onChange={(e) => setDeductStock(e.target.checked)}
                          className="rounded border-zinc-700 accent-cyan-500"
                        />
                        <span>ตัดสต๊อกออกจากคลังอะไหล่อัตโนมัติตามจำนวนที่เปลี่ยน</span>
                      </label>
                    )}
                  </div>
                )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    วันที่ดำเนินการ *
                  </label>
                  <input
                    type="date"
                    value={recordForm.date}
                    onChange={(e) => setRecordForm({ ...recordForm, date: e.target.value })}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                {recordModalMode === 'claim' ? (
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      ประเภทการเคลม
                    </label>
                    <select
                      value={recordForm.claimType}
                      onChange={(e) =>
                        setRecordForm({
                          ...recordForm,
                          claimType: e.target.value as PartClaimRecord['claimType'],
                        })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-amber-500"
                    >
                      <option value="warranty_manufacturer">เคลมรับประกันศูนย์ / ผู้ผลิต</option>
                      <option value="supplier_defect">เคลมอะไหล่ชำรุดจากซัพพลายเออร์</option>
                      <option value="goodwill">เคลมดูแลพิเศษ (Goodwill)</option>
                      <option value="insurance">เคลมประกันภัยรถยนต์</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      เลขไมล์ขณะเข้ารับบริการ (กม.) *
                    </label>
                    <input
                      type="number"
                      value={recordForm.mileageKm}
                      onChange={(e) => {
                        const km = parseInt(e.target.value) || 0;
                        const next = calculateNextMaintenance(km);
                        setRecordForm({
                          ...recordForm,
                          mileageKm: km,
                          nextDueMileageKm: next.nextDueMileageKm,
                          nextDueDate: next.nextDueDate,
                        });
                      }}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  {recordModalMode === 'maintenance'
                    ? 'หัวข้องานซ่อมบำรุง *'
                    : 'ชื่ออะไหล่ *'}
                </label>
                <input
                  type="text"
                  value={recordForm.title}
                  onChange={(e) => setRecordForm({ ...recordForm, title: e.target.value })}
                  placeholder={
                    recordModalMode === 'maintenance'
                      ? 'เช่น เช็คระยะ 20,000 กม., ตั้งศูนย์ถ่วงล้อ, ล้างคอยล์ร้อน EV'
                      : 'เช่น กรองแอร์ PM2.5, น้ำยาหล่อเย็นแบตเตอรี่, เซนเซอร์ TPMS'
                  }
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              {(recordModalMode === 'part_replacement' || recordModalMode === 'claim') && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      รหัสอะไหล่ (Part No.)
                    </label>
                    <input
                      type="text"
                      value={recordForm.partNumber}
                      onChange={(e) => setRecordForm({ ...recordForm, partNumber: e.target.value })}
                      placeholder="เช่น BYD-SEAL-FLT01"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">จำนวน</label>
                    <input
                      type="number"
                      min={1}
                      value={recordForm.qty}
                      onChange={(e) =>
                        setRecordForm({ ...recordForm, qty: Math.max(1, parseInt(e.target.value) || 1) })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  {recordModalMode === 'part_replacement' ? (
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        รับประกันอะไหล่ (เดือน)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={recordForm.warrantyMonths}
                        onChange={(e) =>
                          setRecordForm({
                            ...recordForm,
                            warrantyMonths: Math.max(0, parseInt(e.target.value) || 0),
                          })
                        }
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        สถานะเคลม
                      </label>
                      <select
                        value={recordForm.claimStatus}
                        onChange={(e) =>
                          setRecordForm({
                            ...recordForm,
                            claimStatus: e.target.value as PartClaimRecord['status'],
                          })
                        }
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-amber-500"
                      >
                        <option value="draft">ร่างเอกสาร</option>
                        <option value="submitted">ยื่นเรื่องเคลมแล้ว</option>
                        <option value="approved">อนุมัติเคลมแล้ว</option>
                        <option value="parts_arrived">อะไหล่ทดแทนมาถึง</option>
                        <option value="completed">เปลี่ยนเคลมเสร็จสิ้น</option>
                      </select>
                    </div>
                  )}
                </div>
              )}

              {recordModalMode === 'claim' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      บริษัท/ผู้รับเคลม
                    </label>
                    <input
                      type="text"
                      value={recordForm.supplierOrManufacturer}
                      onChange={(e) =>
                        setRecordForm({ ...recordForm, supplierOrManufacturer: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      S/N อะไหล่เดิม (ถอดออก)
                    </label>
                    <input
                      type="text"
                      value={recordForm.serialNumberOld}
                      onChange={(e) =>
                        setRecordForm({ ...recordForm, serialNumberOld: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1">
                      S/N อะไหล่ใหม่ (ติดตั้ง)
                    </label>
                    <input
                      type="text"
                      value={recordForm.serialNumberNew}
                      onChange={(e) =>
                        setRecordForm({ ...recordForm, serialNumberNew: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  {recordModalMode === 'claim'
                    ? 'อาการเสีย / สาเหตุที่ขอเคลม *'
                    : 'รายละเอียดการดำเนินการ'}
                </label>
                <textarea
                  rows={2}
                  value={recordForm.details}
                  onChange={(e) => setRecordForm({ ...recordForm, details: e.target.value })}
                  placeholder={
                    recordModalMode === 'claim'
                      ? 'ระบุอาการชำรุด รหัสปัญหา (DTC) หรือสาเหตุที่ขอเคลม...'
                      : 'รายละเอียดการตรวจเช็ค ซ่อมบำรุง หรือเปลี่ยนอะไหล่...'
                  }
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                  required={recordModalMode === 'claim'}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    ช่างผู้รับผิดชอบ / ผู้บันทึก
                  </label>
                  <input
                    type="text"
                    value={recordForm.technicianName}
                    onChange={(e) => setRecordForm({ ...recordForm, technicianName: e.target.value })}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    {recordModalMode === 'claim' ? 'มูลค่าประเมินเคลม (บาท)' : 'ค่าใช้จ่ายรวม (บาท)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={recordForm.cost}
                    onChange={(e) =>
                      setRecordForm({ ...recordForm, cost: Math.max(0, parseFloat(e.target.value) || 0) })
                    }
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Next Maintenance Planning Fields */}
              {recordModalMode !== 'claim' && (
                <div className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 space-y-3">
                  <div className="text-xs font-bold text-emerald-400">
                    วางแผนการบำรุงรักษาในรอบถัดไป (ช่วยเตือนรอบเช็คครั้งหน้า)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                        วันที่แนะนำเข้าเช็ครอบถัดไป
                      </label>
                      <input
                        type="date"
                        value={recordForm.nextDueDate}
                        onChange={(e) => setRecordForm({ ...recordForm, nextDueDate: e.target.value })}
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                        เลขไมล์แนะนำรอบถัดไป (กม.)
                      </label>
                      <input
                        type="number"
                        value={recordForm.nextDueMileageKm}
                        onChange={(e) =>
                          setRecordForm({
                            ...recordForm,
                            nextDueMileageKm: parseInt(e.target.value) || 0,
                          })
                        }
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                      บันทึกคำแนะนำสำหรับช่าง/ลูกค้าในรอบถัดไป
                    </label>
                    <input
                      type="text"
                      value={recordForm.nextRecommendation}
                      onChange={(e) =>
                        setRecordForm({ ...recordForm, nextRecommendation: e.target.value })
                      }
                      placeholder="เช่น รอบหน้าควรเปลี่ยนน้ำมันเบรก DOT4 LV และตรวจสอบผ้าเบรกหลัง"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setRecordModalMode(null)}
                  className="px-4 py-2 text-xs font-medium text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 rounded-xl cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-md shadow-emerald-900/30 cursor-pointer"
                >
                  บันทึกข้อมูลลงฐานข้อมูลรถ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
