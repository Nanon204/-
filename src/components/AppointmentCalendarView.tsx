import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  Car,
  User,
  Phone,
  Mail,
  Plus,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  BarChart3,
  CheckCircle2,
  AlertTriangle,
  FileCheck,
  CalendarDays,
  Shield,
  Layers,
  Search,
  X,
  Gauge,
  BatteryCharging,
  Info,
  Edit2,
  Calculator,
  Wrench,
  Package,
  Fuel,
  Zap,
  History,
  ArrowRight,
} from 'lucide-react';
import {
  Appointment,
  Vehicle,
  AddonProduct,
  User as AppUser,
  ModulePermissions,
  CarBrandItem,
  PartInventoryItem,
  VehiclePowertrainType,
} from '../types';
import {
  normalizePlate,
  calculateNextMaintenance,
  calculateServiceStats,
  hasPermission,
  upsertVehicleRecord,
  calculateServiceCostEstimate,
  SERVICE_TYPE_BASE_PRICING,
  getAppointmentStatusBadgeMeta,
  POWERTRAIN_LABELS,
  getBrandCategoryFormState,
  inferVehiclePowertrain,
  getAppointmentStatusHistory,
  getModelsForBrand,
  getProductionYearsForModel,
} from '../utils/evServiceLogic';

interface AppointmentCalendarViewProps {
  appointments: Appointment[];
  vehicles: Vehicle[];
  addons: AddonProduct[];
  partsInventory?: PartInventoryItem[];
  onSaveAppointment: (appointment: Appointment) => void;
  onSaveVehicle?: (vehicle: Vehicle) => void;
  onUpdateStatus: (appointmentId: string, newStatus: Appointment['status']) => void;
  currentUser: AppUser;
  permissionsMatrix: ModulePermissions[];
  prefilledVehicle?: Vehicle | null;
  onClearPrefilledVehicle?: () => void;
  supportedBrands?: CarBrandItem[];
  autoOpenModalNonce?: number | null;
  onConsumeAutoOpenModal?: () => void;
  onOpenMaintenanceOrder?: (appointment: Appointment) => void;
}

export const AppointmentCalendarView: React.FC<AppointmentCalendarViewProps> = ({
  appointments,
  vehicles,
  addons,
  partsInventory = [],
  onSaveAppointment,
  onSaveVehicle,
  onUpdateStatus,
  currentUser,
  permissionsMatrix,
  prefilledVehicle,
  onClearPrefilledVehicle,
  supportedBrands,
  autoOpenModalNonce,
  onConsumeAutoOpenModal,
  onOpenMaintenanceOrder,
}) => {
  // Calendar navigation state
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedDayDateStr, setSelectedDayDateStr] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  });
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'calendar' | 'stats' | 'estimator'>('calendar');
  const [openHistoryAppId, setOpenHistoryAppId] = useState<string | null>(null);
  const [historyPopoverCoords, setHistoryPopoverCoords] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const historyPopoverContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openHistoryAppId) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        historyPopoverContainerRef.current &&
        !historyPopoverContainerRef.current.contains(e.target as Node)
      ) {
        setOpenHistoryAppId(null);
        setHistoryPopoverCoords(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenHistoryAppId(null);
        setHistoryPopoverCoords(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openHistoryAppId]);

  const brandOptions = useMemo(() => {
    if (supportedBrands && supportedBrands.length > 0) {
      const active = supportedBrands.filter((b) => b.enabled).map((b) => b.name);
      return active.length > 0 ? active : ['BYD', 'Tesla', 'MG', 'Toyota', 'Honda'];
    }
    return ['BYD', 'Tesla', 'MG', 'ORA', 'Volvo', 'Porsche', 'Neta', 'Deepal', 'AION', 'Toyota', 'Honda'];
  }, [supportedBrands]);

  // Keyed Plate State in Booking Form (แทนการใช้ Dropdown!)
  const [keyedPlate, setKeyedPlate] = useState('');
  const [matchedVehicle, setMatchedVehicle] = useState<Vehicle | null>(null);
  const [showFullVehicleForm, setShowFullVehicleForm] = useState(false);
  const [modalError, setModalError] = useState('');

  // Vehicle Full Registration Fields (Seamlessly unified with Vehicle DB & Supported Car Brands)
  const [regProvince, setRegProvince] = useState('กรุงเทพมหานคร');
  const [regCustomerName, setRegCustomerName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regBrand, setRegBrand] = useState(() => brandOptions[0] || 'BYD');
  const [regVehicleType, setRegVehicleType] = useState<VehiclePowertrainType>('EV');
  const [regFuelType, setRegFuelType] = useState('ไฟฟ้าล้วน 100%');
  const [regEngineDisplacementCc, setRegEngineDisplacementCc] = useState<number>(1500);
  const [regModel, setRegModel] = useState('');
  const [regColor, setRegColor] = useState('ขาว');
  const [regYear, setRegYear] = useState<number>(new Date().getFullYear());
  const [regVin, setRegVin] = useState('');
  const [regMotorNumber, setRegMotorNumber] = useState('');
  const [regBatteryCapacity, setRegBatteryCapacity] = useState<number>(60);
  const [regBatterySoh, setRegBatterySoh] = useState<number>(99.5);

  const brandCategoryState = useMemo(
    () => getBrandCategoryFormState(supportedBrands, regBrand, regVehicleType),
    [supportedBrands, regBrand, regVehicleType]
  );
  const enabledBrandItems = brandCategoryState.enabledBrands;
  const enabledCategories = brandCategoryState.enabledCategories;
  const allowedBrandCategories = brandCategoryState.allowedBrandCategories;
  const activePowertrain = brandCategoryState.resolvedPowertrain;

  const [isCustomRegModel, setIsCustomRegModel] = useState(false);
  const [isCustomEstModel, setIsCustomEstModel] = useState(false);

  const regAvailableModels = useMemo(
    () =>
      getModelsForBrand(supportedBrands, regBrand, activePowertrain, {
        allowDisabledBrand: Boolean(matchedVehicle),
      }),
    [supportedBrands, regBrand, activePowertrain, matchedVehicle]
  );

  const regAvailableYears = useMemo(
    () => getProductionYearsForModel(supportedBrands, regBrand, regModel),
    [supportedBrands, regBrand, regModel]
  );

  // Appointment Form Fields
  const [appointmentDate, setAppointmentDate] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  });
  const [appointmentTime, setAppointmentTime] = useState('09:30');
  const [serviceType, setServiceType] = useState<Appointment['serviceType']>('periodic_10k');
  const [currentMileageKm, setCurrentMileageKm] = useState<number>(10000);
  const [targetMileageKm, setTargetMileageKm] = useState<number>(20000);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [technicianName, setTechnicianName] = useState('ช่างสมหมาย (EV Certified)');

  // Cost Estimator State (Shared for both Booking Modal & Standalone Estimator Tab)
  const [selectedPartQuantities, setSelectedPartQuantities] = useState<Record<string, number> | undefined>(
    undefined
  );
  const [includeServicePackageInTotal, setIncludeServicePackageInTotal] = useState(true);
  const [estVehicleId, setEstVehicleId] = useState<string>('');
  const [estBrand, setEstBrand] = useState<string>('BYD');
  const [estModel, setEstModel] = useState<string>('Seal');
  const [estYear, setEstYear] = useState<number>(2024);

  const estAvailableModels = useMemo(
    () =>
      getModelsForBrand(supportedBrands, estBrand, 'ALL', {
        allowDisabledBrand: true,
      }),
    [supportedBrands, estBrand]
  );

  const estAvailableYears = useMemo(
    () => getProductionYearsForModel(supportedBrands, estBrand, estModel),
    [supportedBrands, estBrand, estModel]
  );
  const [estServiceType, setEstServiceType] = useState<Appointment['serviceType']>('periodic_10k');
  const [estAddonIds, setEstAddonIds] = useState<string[]>([]);
  const [estPartQuantities, setEstPartQuantities] = useState<Record<string, number> | undefined>(
    undefined
  );

  const canSave = hasPermission(currentUser.role, 'appointments', 'save', permissionsMatrix);

  const applyPowertrainDefaults = (
    nextType: VehiclePowertrainType,
    isExistingVehicle: boolean = false
  ) => {
    setRegVehicleType(nextType);
    if (!isExistingVehicle) {
      setRegVin((prev) =>
        nextType === 'ICE' ? prev.replace(/^EV(\d+)$/, 'VIN$1') : prev.replace(/^VIN(\d+)$/, 'EV$1')
      );
      setRegMotorNumber((prev) =>
        nextType === 'ICE' ? prev.replace(/^EM-/, 'ENG-') : prev.replace(/^ENG-/, 'EM-')
      );
    }
    if (nextType === 'ICE') {
      setRegFuelType((prev) =>
        prev === 'เบนซิน' || prev === 'ดีเซล' || prev === 'แก๊สโซฮอล์ E20' ? prev : 'เบนซิน'
      );
      if (serviceType === 'battery_diagnostic') {
        setServiceType('periodic_10k');
      }
      if (!isExistingVehicle) {
        setRegBatteryCapacity(0);
        setRegBatterySoh(0);
      }
    } else if (nextType === 'HYBRID') {
      setRegFuelType('เบนซิน-ไฮบริด');
      if (!isExistingVehicle) {
        setRegBatteryCapacity((prev) => (prev === 0 || prev >= 25 ? 1.8 : prev));
        setRegBatterySoh((prev) => (prev === 0 ? 96.5 : prev));
      }
    } else {
      setRegFuelType('ไฟฟ้าล้วน 100%');
      if (!isExistingVehicle) {
        setRegBatteryCapacity((prev) => (prev === 0 || prev < 10 ? 61.4 : prev));
        setRegBatterySoh((prev) => (prev === 0 ? 99.5 : prev));
      }
    }
  };

  const handleRegBrandChange = (newBrand: string) => {
    setRegBrand(newBrand);
    const nextState = getBrandCategoryFormState(supportedBrands, newBrand, regVehicleType);
    applyPowertrainDefaults(nextState.resolvedPowertrain, Boolean(matchedVehicle));
    if (!matchedVehicle) {
      setIsCustomRegModel(false);
      const nextModels = getModelsForBrand(
        supportedBrands,
        newBrand,
        nextState.resolvedPowertrain
      );
      const firstModel = nextModels[0];
      if (firstModel) {
        setRegModel(firstModel.name);
        setRegYear(firstModel.yearTo);
      } else {
        setRegModel('');
      }
    }
  };

  const handleRegVehicleTypeChange = (nextType: VehiclePowertrainType) => {
    applyPowertrainDefaults(nextType, Boolean(matchedVehicle));
    if (!matchedVehicle) {
      setIsCustomRegModel(false);
      const nextModels = getModelsForBrand(supportedBrands, regBrand, nextType);
      const firstModel = nextModels[0];
      if (firstModel) {
        setRegModel(firstModel.name);
        setRegYear(firstModel.yearTo);
      }
    }
  };

  // If prefilledVehicle passed from another tab
  React.useEffect(() => {
    if (prefilledVehicle) {
      applyVehicleToForm(prefilledVehicle);
      setAppointmentDate(prefilledVehicle.nextServiceDueDate || new Date().toISOString().split('T')[0]);
      setIsNewModalOpen(true);
      if (onClearPrefilledVehicle) onClearPrefilledVehicle();
    }
  }, [prefilledVehicle]);

  React.useEffect(() => {
    if (autoOpenModalNonce) {
      handleOpenNewModal();
      if (onConsumeAutoOpenModal) onConsumeAutoOpenModal();
    }
  }, [autoOpenModalNonce]);

  const applyVehicleToForm = (veh: Vehicle) => {
    const inferredType = inferVehiclePowertrain(veh, supportedBrands);
    setKeyedPlate(veh.licensePlate);
    setMatchedVehicle(veh);
    setRegProvince(veh.province || 'กรุงเทพมหานคร');
    setRegCustomerName(veh.customerName);
    setRegPhone(veh.phone);
    setRegEmail(veh.email || '');
    setRegBrand(veh.brand || brandOptions[0] || 'BYD');
    setRegVehicleType(inferredType);
    setRegFuelType(
      veh.fuelType ||
        (inferredType === 'EV' ? 'ไฟฟ้าล้วน 100%' : inferredType === 'HYBRID' ? 'เบนซิน-ไฮบริด' : 'เบนซิน')
    );
    setRegEngineDisplacementCc(veh.engineDisplacementCc || 1500);
    setRegModel(veh.model || '');
    setRegColor(veh.color || 'ขาว');
    setRegYear(veh.year || new Date().getFullYear());
    setRegVin(veh.vin || '');
    setRegMotorNumber(veh.motorNumber || '');
    setRegBatteryCapacity(inferredType === 'ICE' ? 0 : veh.batteryCapacityKWh || 60);
    setRegBatterySoh(inferredType === 'ICE' ? 0 : veh.batterySohPercent || 99.5);
    setCurrentMileageKm(veh.currentMileageKm);
    setTargetMileageKm(veh.nextServiceDueMileageKm || veh.currentMileageKm + 10000);
    if (inferredType === 'ICE' && serviceType === 'battery_diagnostic') {
      setServiceType('periodic_10k');
    }
  };

  // Live lookup whenever keyedPlate changes
  const handleKeyedPlateChange = (val: string) => {
    setKeyedPlate(val);
    setModalError('');
    const norm = normalizePlate(val);
    if (!norm) {
      setMatchedVehicle(null);
      return;
    }
    const found = vehicles.find((v) => normalizePlate(v.licensePlate) === norm);
    if (found) {
      applyVehicleToForm(found);
      setShowFullVehicleForm(false);
    } else {
      setMatchedVehicle(null);
      // Generate default sample identifiers matching active powertrain
      const isIce = activePowertrain === 'ICE';
      if (!regVin) setRegVin(`${isIce ? 'VIN' : 'EV'}${Date.now().toString().slice(-8)}`);
      if (!regMotorNumber) {
        setRegMotorNumber(`${isIce ? 'ENG' : 'EM'}-${Math.floor(Math.random() * 90000 + 10000)}`);
      }
      setShowFullVehicleForm(true);
    }
  };

  // Calendar Calculations
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth(); // 0-indexed

  const monthNames = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
  ];

  // Days in month
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0 is Sunday

  // Index appointments by date YYYY-MM-DD
  const appointmentsByDate = useMemo(() => {
    const map: Record<string, Appointment[]> = {};
    for (const app of appointments) {
      if (!map[app.date]) map[app.date] = [];
      map[app.date].push(app);
    }
    return map;
  }, [appointments]);

  // Cars booked on the currently selected day
  const selectedDayAppointments = useMemo(() => {
    return appointmentsByDate[selectedDayDateStr] || [];
  }, [appointmentsByDate, selectedDayDateStr]);

  // Year & Monthly Stats
  const stats = useMemo(() => {
    return calculateServiceStats(appointments, year);
  }, [appointments, year]);

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleOpenNewModal = (forDateStr?: string) => {
    if (forDateStr) {
      setAppointmentDate(forDateStr);
    }
    const defaultBrand = brandOptions[0] || 'BYD';
    const initialState = getBrandCategoryFormState(supportedBrands, defaultBrand);
    const initType = initialState.resolvedPowertrain;
    const isIce = initType === 'ICE';
    const initModels = getModelsForBrand(supportedBrands, defaultBrand, initType);
    const initModel = initModels[0];

    setModalError('');
    setKeyedPlate('');
    setMatchedVehicle(null);
    setShowFullVehicleForm(false);
    setIsCustomRegModel(false);
    setRegCustomerName('');
    setRegPhone('');
    setRegEmail('');
    setRegBrand(defaultBrand);
    setRegVehicleType(initType);
    setRegFuelType(initType === 'EV' ? 'ไฟฟ้าล้วน 100%' : initType === 'HYBRID' ? 'เบนซิน-ไฮบริด' : 'เบนซิน');
    setRegEngineDisplacementCc(1500);
    setRegModel(initModel?.name || '');
    setRegYear(initModel ? initModel.yearTo : new Date().getFullYear());
    setRegColor('ขาว');
    setRegVin(`${isIce ? 'VIN' : 'EV'}${Date.now().toString().slice(-8)}`);
    setRegMotorNumber(`${isIce ? 'ENG' : 'EM'}-${Math.floor(Math.random() * 90000 + 10000)}`);
    setRegBatteryCapacity(isIce ? 0 : initType === 'HYBRID' ? 1.8 : 61.4);
    setRegBatterySoh(isIce ? 0 : 99.8);
    setServiceType('periodic_10k');
    setCurrentMileageKm(10000);
    setTargetMileageKm(20000);
    setSelectedAddonIds([]);
    setSelectedPartQuantities(undefined);
    setNotes('');
    setIsNewModalOpen(true);
  };

  const handleToggleAddon = (id: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const modalCostEstimate = useMemo(() => {
    return calculateServiceCostEstimate({
      serviceType,
      brand: regBrand,
      model: regModel,
      year: regYear,
      partsInventory,
      addons,
      selectedAddonIds,
      selectedPartQuantities,
    });
  }, [serviceType, regBrand, regModel, regYear, partsInventory, addons, selectedAddonIds, selectedPartQuantities]);

  const standaloneCostEstimate = useMemo(() => {
    return calculateServiceCostEstimate({
      serviceType: estServiceType,
      brand: estBrand,
      model: estModel,
      year: estYear,
      partsInventory,
      addons,
      selectedAddonIds: estAddonIds,
      selectedPartQuantities: estPartQuantities,
    });
  }, [estServiceType, estBrand, estModel, estYear, partsInventory, addons, estAddonIds, estPartQuantities]);

  const calculateTotalCost = () => {
    if (includeServicePackageInTotal) {
      return modalCostEstimate.grandTotal;
    }
    return modalCostEstimate.addonsTotal;
  };

  const handleSubmitAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    if (!keyedPlate.trim()) {
      setModalError('กรุณากรอกทะเบียนรถยนต์ (คีย์ทะเบียนรถ)');
      return;
    }

    if (!regCustomerName.trim() || !regPhone.trim()) {
      setModalError('กรุณากรอกชื่อลูกค้าและเบอร์โทรศัพท์ติดต่อ');
      return;
    }

    const isIce = activePowertrain === 'ICE';
    // 1. Unified Vehicle Persistence with Duplicate Prevention
    const vehiclePayload: Partial<Vehicle> & { licensePlate: string } = {
      id: matchedVehicle ? matchedVehicle.id : undefined,
      licensePlate: keyedPlate.trim(),
      province: regProvince || 'กรุงเทพมหานคร',
      customerName: regCustomerName.trim(),
      phone: regPhone.trim(),
      email: regEmail.trim(),
      brand: regBrand || brandOptions[0] || 'BYD',
      model: regModel.trim() || (isIce ? 'Standard' : 'EV Standard'),
      vehicleType: activePowertrain,
      fuelType: regFuelType,
      engineDisplacementCc:
        activePowertrain !== 'EV' ? Number(regEngineDisplacementCc) || 1500 : undefined,
      color: regColor.trim() || 'ขาว',
      year: Number(regYear) || new Date().getFullYear(),
      vin: regVin.trim() || `${isIce ? 'VIN' : 'EV'}${Date.now().toString().slice(-8)}`,
      motorNumber:
        regMotorNumber.trim() || `${isIce ? 'ENG' : 'EM'}-${Date.now().toString().slice(-6)}`,
      batteryCapacityKWh: isIce ? 0 : Number(regBatteryCapacity) || 60,
      batterySohPercent: isIce ? 0 : Number(regBatterySoh) || 100,
      currentMileageKm: Number(currentMileageKm) || 0,
      lastServiceDate: matchedVehicle?.lastServiceDate,
      lastServiceMileageKm: matchedVehicle?.lastServiceMileageKm,
      nextServiceDueDate: appointmentDate,
      nextServiceDueMileageKm: Number(targetMileageKm) || Number(currentMileageKm) + 10000,
      notes: notes.trim(),
    };

    const { savedVehicle } = upsertVehicleRecord(vehicles, vehiclePayload);
    if (onSaveVehicle) {
      onSaveVehicle(savedVehicle);
    }

    // 2. Create the Appointment linked to the saved vehicle
    const newApp: Appointment = {
      id: `app-${Date.now()}`,
      vehicleId: savedVehicle.id,
      licensePlate: savedVehicle.licensePlate,
      customerName: savedVehicle.customerName,
      phone: savedVehicle.phone,
      carModel: `${savedVehicle.brand} ${savedVehicle.model}`,
      date: appointmentDate,
      time: appointmentTime,
      serviceType: isIce && serviceType === 'battery_diagnostic' ? 'periodic_10k' : serviceType,
      status: 'scheduled',
      currentMileageKm: Number(currentMileageKm) || 0,
      targetMileageKm: Number(targetMileageKm) || 0,
      addonServiceIds: selectedAddonIds,
      totalCost: calculateTotalCost(),
      notes: notes.trim(),
      technicianName,
      statusHistory: [
        {
          id: `hist-${Date.now()}`,
          toStatus: 'scheduled',
          changedAt: new Date().toISOString(),
          changedByUserId: currentUser.id,
          changedByName: currentUser.name,
          changedByRole: currentUser.role,
          note: 'สร้างนัดหมายเช็คระยะใหม่',
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    onSaveAppointment(newApp);
    setSelectedDayDateStr(appointmentDate);
    setIsNewModalOpen(false);
  };

  const getServiceTypeBadge = (type: Appointment['serviceType']) => {
    switch (type) {
      case 'periodic_6m':
        return { label: 'เช็คระยะ 6 เดือน', color: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' };
      case 'periodic_10k':
        return { label: 'เช็คระยะ 10,000 กม.', color: 'bg-teal-500/15 text-teal-400 border-teal-500/30' };
      case 'periodic_1y':
        return { label: 'เช็คระยะทุก 1 ปี', color: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' };
      case 'battery_diagnostic':
        return { label: 'ตรวจวัดสุขภาพแบตเตอรี่ HV', color: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30' };
      case 'urgent_repair':
        return { label: 'งานแก้ไขปัญหาเร่งด่วน', color: 'bg-amber-500/15 text-amber-400 border-amber-500/30' };
      case 'addon_only':
        return { label: 'บริการเสริมดูแลรถ', color: 'bg-purple-500/15 text-purple-400 border-purple-500/30' };
    }
  };

  const getStatusBadge = (st: Appointment['status']) => getAppointmentStatusBadgeMeta(st);

  return (
    <div className="space-y-6">
      {/* Top Banner & Tab Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-zinc-800 border border-emerald-500/30 text-emerald-400">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-zinc-100">
                ระบบนัดหมายเข้าเช็คระยะ ทุก 6 เดือน หรือ 10,000 กิโลเมตร
              </h2>
              <p className="text-xs text-zinc-400">
                แสดงผลปฏิทินรายวัน-รายเดือน พร้อมระบบลงทะเบียนรถและป้องกันข้อมูลซ้ำซ้อน
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Toggle between Calendar, Statistics, and Estimator View */}
          <div className="flex flex-wrap items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
            <button
              onClick={() => setActiveTab('calendar')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'calendar'
                  ? 'bg-zinc-800 text-emerald-400 shadow-sm border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>ปฏิทินนัดหมาย</span>
            </button>
            <button
              onClick={() => setActiveTab('stats')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'stats'
                  ? 'bg-zinc-800 text-emerald-400 shadow-sm border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>สถิติรายเดือน/รายปี</span>
            </button>
            <button
              onClick={() => setActiveTab('estimator')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'estimator'
                  ? 'bg-zinc-800 text-cyan-400 shadow-sm border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>ประเมินค่าบริการ</span>
            </button>
          </div>

          {canSave && (
            <button
              onClick={() => handleOpenNewModal()}
              className="flex items-center gap-2 px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-emerald-950/40 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>สร้างนัดหมายเช็คระยะใหม่</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === 'calendar' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Side: Calendar Grid */}
          <div className="lg:col-span-8 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
            {/* Month & Year Navigation Header */}
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-3">
                <h3 className="text-base font-bold text-zinc-100">
                  {monthNames[month]} {year + 543} ({year})
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  รวม {appointments.filter((a) => a.date.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`)).length} คันในเดือนนี้
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={handlePrevMonth}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="เดือนก่อนหน้า"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setCurrentDate(new Date())}
                  className="px-2.5 py-1 text-xs text-zinc-300 hover:text-white bg-zinc-800 rounded-lg cursor-pointer"
                >
                  วันนี้
                </button>
                <button
                  onClick={handleNextMonth}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="เดือนถัดไป"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Days of Week Header */}
            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-zinc-400">
              <span className="text-rose-400 py-1">อา.</span>
              <span className="py-1">จ.</span>
              <span className="py-1">อ.</span>
              <span className="py-1">พ.</span>
              <span className="py-1">พฤ.</span>
              <span className="py-1">ศ.</span>
              <span className="text-teal-400 py-1">ส.</span>
            </div>

            {/* Calendar Days Matrix */}
            <div className="grid grid-cols-7 gap-1.5">
              {/* Empty padding cells for first week */}
              {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                <div key={`empty-${i}`} className="h-20 rounded-xl bg-zinc-950/30 border border-transparent" />
              ))}

              {/* Real day cells */}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const dayNum = i + 1;
                const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                const dayApps = appointmentsByDate[dateStr] || [];
                const isSelected = selectedDayDateStr === dateStr;
                const isToday = new Date().toISOString().split('T')[0] === dateStr;

                return (
                  <div
                    key={dateStr}
                    onClick={() => setSelectedDayDateStr(dateStr)}
                    className={`h-22 p-2 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-zinc-800/90 border-emerald-500 shadow-lg shadow-emerald-500/10 ring-2 ring-emerald-500/30'
                        : isToday
                        ? 'bg-zinc-800/60 border-cyan-500/40 hover:border-cyan-400'
                        : 'bg-zinc-950/70 border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-bold w-5 h-5 flex items-center justify-center rounded-full ${
                          isToday
                            ? 'bg-cyan-500 text-zinc-950 font-black'
                            : isSelected
                            ? 'bg-emerald-500 text-zinc-950 font-black'
                            : 'text-zinc-300'
                        }`}
                      >
                        {dayNum}
                      </span>

                      {dayApps.length > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          {dayApps.length} คัน
                        </span>
                      )}
                    </div>

                    {/* Preview pills in cell */}
                    <div className="space-y-0.5 overflow-hidden">
                      {dayApps.slice(0, 2).map((a) => {
                        const cellBadge = getStatusBadge(a.status);
                        return (
                          <div
                            key={a.id}
                            className={`text-[9px] px-1 py-0.2 rounded truncate border ${cellBadge.calendarCellClassName}`}
                          >
                            {a.licensePlate} ({a.time})
                          </div>
                        );
                      })}
                      {dayApps.length > 2 && (
                        <div className="text-[9px] text-zinc-500 pl-1 font-medium">
                          +{dayApps.length - 2} เพิ่มเติม...
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Side: Day Details & Vehicles Booked List */}
          <div className="lg:col-span-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div>
                <span className="text-[11px] text-zinc-400">รายการรถยนต์ที่เข้าใช้บริการ</span>
                <h4 className="text-sm font-bold text-zinc-100 flex items-center gap-1.5 mt-0.5">
                  <CalendarIcon className="w-4 h-4 text-emerald-400" />
                  <span>
                    วันที่ {new Date(selectedDayDateStr).toLocaleDateString('th-TH', { dateStyle: 'full' })}
                  </span>
                </h4>
              </div>
              <button
                onClick={() => handleOpenNewModal(selectedDayDateStr)}
                className="p-1.5 rounded-lg bg-emerald-600/10 text-emerald-400 hover:bg-emerald-600/20 border border-emerald-500/20 transition-colors"
                title="เพิ่มนัดหมายวันนี้"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {/* List of vehicles on this day */}
            <div className="flex-1 overflow-y-auto space-y-3 py-3 max-h-[560px] pr-1">
              {selectedDayAppointments.length === 0 ? (
                <div className="p-8 text-center bg-zinc-950/50 border border-dashed border-zinc-800 rounded-xl text-zinc-500 my-auto">
                  <Car className="w-8 h-8 mx-auto text-zinc-700 mb-2" />
                  <p className="text-xs font-medium text-zinc-400">ยังไม่มีรถยนต์นัดหมายในวันนี้</p>
                  <p className="text-[11px] text-zinc-500 mt-1">คลิกปุ่ม "+" ด้านบนเพื่อเพิ่มนัดหมาย</p>
                </div>
              ) : (
                selectedDayAppointments.map((app, appIdx) => {
                  const sBadge = getServiceTypeBadge(app.serviceType);
                  const stBadge = getStatusBadge(app.status);
                  const statusHistory = getAppointmentStatusHistory(app);
                  const isHistoryOpen = openHistoryAppId === app.id;
                  const openUpward =
                    appIdx > 0 && appIdx >= selectedDayAppointments.length - 1;

                  return (
                    <div
                      key={app.id}
                      className="p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-2.5 hover:border-zinc-700 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 font-bold text-xs text-zinc-100">
                            <span>{app.licensePlate}</span>
                          </div>
                          <div className="text-xs font-semibold text-zinc-200 mt-1">
                            {app.carModel}
                          </div>
                          <div className="text-[11px] text-zinc-400 flex items-center gap-1 mt-0.5">
                            <User className="w-3 h-3 text-zinc-500" />
                            <span>{app.customerName}</span>
                            <span className="text-zinc-600">•</span>
                            <Phone className="w-3 h-3 text-zinc-500" />
                            <span>{app.phone}</span>
                          </div>
                        </div>

                        <div
                          className="text-right relative"
                          ref={isHistoryOpen ? historyPopoverContainerRef : undefined}
                        >
                          <span className="text-xs font-bold text-emerald-400 flex items-center justify-end gap-1">
                            <Clock className="w-3 h-3" />
                            {app.time} น.
                          </span>
                          <div className="inline-flex items-center justify-end gap-1 mt-1">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-medium border ${stBadge.className}`}
                            >
                              {stBadge.label}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (openHistoryAppId === app.id) {
                                  setOpenHistoryAppId(null);
                                  setHistoryPopoverCoords(null);
                                  return;
                                }
                                const rect = e.currentTarget.getBoundingClientRect();
                                const popoverWidth = Math.min(320, window.innerWidth - 24);
                                const estimatedHeight = 290;
                                const showAbove =
                                  openUpward ||
                                  rect.bottom + estimatedHeight > window.innerHeight - 16;
                                const computedTop = showAbove
                                  ? Math.max(12, rect.top - estimatedHeight - 6)
                                  : Math.min(
                                      window.innerHeight - estimatedHeight - 12,
                                      rect.bottom + 6
                                    );
                                const computedLeft = Math.max(
                                  12,
                                  Math.min(
                                    window.innerWidth - popoverWidth - 12,
                                    rect.right - popoverWidth
                                  )
                                );
                                setHistoryPopoverCoords({
                                  top: computedTop,
                                  left: computedLeft,
                                  width: popoverWidth,
                                });
                                setOpenHistoryAppId(app.id);
                              }}
                              aria-label={`ประวัติสถานะ ${app.licensePlate}`}
                              aria-expanded={isHistoryOpen}
                              title="ดูประวัติการเปลี่ยนสถานะ"
                              className={`p-1 rounded-md border transition-colors cursor-pointer ${
                                isHistoryOpen
                                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                                  : 'bg-zinc-900 text-zinc-400 hover:text-cyan-300 border-zinc-700/80 hover:border-cyan-500/40'
                              }`}
                            >
                              <History className="w-3 h-3" />
                            </button>
                          </div>

                          {isHistoryOpen && historyPopoverCoords && (
                            <div
                              role="dialog"
                              aria-label={`ประวัติการเปลี่ยนสถานะ ${app.licensePlate}`}
                              style={{
                                top: `${historyPopoverCoords.top}px`,
                                left: `${historyPopoverCoords.left}px`,
                                width: `${historyPopoverCoords.width}px`,
                              }}
                              className="fixed z-50 bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl p-3 text-left space-y-2.5"
                            >
                              <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                                <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-100">
                                  <History className="w-3.5 h-3.5 text-cyan-400" />
                                  <span>ประวัติสถานะ ({statusHistory.length})</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenHistoryAppId(null);
                                    setHistoryPopoverCoords(null);
                                  }}
                                  aria-label="ปิดประวัติสถานะ"
                                  className="p-0.5 rounded text-zinc-400 hover:text-zinc-200 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                {[...statusHistory].reverse().map((entry, hIdx) => {
                                  const toMeta = getStatusBadge(entry.toStatus);
                                  const fromMeta = entry.fromStatus
                                    ? getStatusBadge(entry.fromStatus)
                                    : null;
                                  return (
                                    <div
                                      key={entry.id || hIdx}
                                      className="p-2 rounded-lg bg-zinc-950/90 border border-zinc-800/80 space-y-1 text-[11px]"
                                    >
                                      <div className="flex flex-wrap items-center gap-1 font-semibold">
                                        {fromMeta ? (
                                          <>
                                            <span className="text-zinc-400">{fromMeta.label}</span>
                                            <ArrowRight className="w-3 h-3 text-zinc-500 shrink-0" />
                                          </>
                                        ) : (
                                          <span className="text-zinc-500">เริ่มต้น:</span>
                                        )}
                                        <span className="text-emerald-400">{toMeta.label}</span>
                                      </div>
                                      <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-400">
                                        <span className="truncate">
                                          โดย: <strong className="text-zinc-200">{entry.changedByName}</strong>
                                          {entry.changedByRole ? ` (${entry.changedByRole})` : ''}
                                        </span>
                                      </div>
                                      <div className="text-[10px] text-zinc-500 tabular-nums">
                                        {new Date(entry.changedAt).toLocaleString('th-TH', {
                                          dateStyle: 'short',
                                          timeStyle: 'short',
                                        })}
                                      </div>
                                      {entry.note && (
                                        <p className="text-[10px] text-zinc-300 bg-zinc-900/80 px-2 py-1 rounded border border-zinc-800/70">
                                          {entry.note}
                                        </p>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Service Type & Target Mileage */}
                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-zinc-800/80">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-medium border ${sBadge.color}`}>
                          {sBadge.label}
                        </span>
                        <span className="text-zinc-400">
                          เป้าหมาย {app.targetMileageKm.toLocaleString()} กม.
                        </span>
                      </div>

                      {/* Status changing dropdown & Open Maintenance Order */}
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[10px] text-zinc-500 whitespace-nowrap shrink-0">ปรับสถานะ:</span>
                        <div className="flex items-center gap-1.5">
                          {onOpenMaintenanceOrder && (
                            <button
                              type="button"
                              onClick={() => onOpenMaintenanceOrder(app)}
                              className="px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[10px] font-semibold text-emerald-400 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              title="เปิดใบซ่อมบำรุงเช็คระยะ & ปริ้น"
                            >
                              <Wrench className="w-3 h-3" />
                              <span>เปิดใบซ่อมบำรุง</span>
                            </button>
                          )}
                          <select
                            aria-label={`ปรับสถานะนัดหมาย ${app.licensePlate}`}
                            value={app.status}
                            onChange={(e) => onUpdateStatus(app.id, e.target.value as Appointment['status'])}
                            className={`text-[11px] bg-zinc-900 border rounded-lg px-2 py-1 transition-colors duration-300 ease-out focus:outline-none focus:border-emerald-500 cursor-pointer ${stBadge.selectAccentClassName}`}
                          >
                            <option value="scheduled">นัดหมายล่วงหน้า</option>
                            <option value="checked_in">เช็คอินเข้าศูนย์</option>
                            <option value="in_progress">กำลังตรวจเช็ค</option>
                            <option value="completed">เสร็จสิ้นพร้อมส่งมอบ</option>
                            <option value="cancelled">ยกเลิก</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : activeTab === 'stats' ? (
        /* Statistics Tab: Monthly & Yearly Breakdown */
        <div className="space-y-6">
          {/* Yearly Top Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 shadow-md">
              <span className="text-xs text-zinc-400 block">ยอดนัดหมายรวมทั้งปี {stats.year + 543}</span>
              <div className="text-2xl font-black text-zinc-100 mt-1">
                {stats.yearlyTotal.toLocaleString()} <span className="text-xs font-normal text-zinc-400">คัน</span>
              </div>
              <span className="text-[11px] text-emerald-400 mt-1 inline-block">
                รถยนต์ไฟฟ้ามาตรฐานศูนย์บริการ
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 shadow-md">
              <span className="text-xs text-zinc-400 block">งานเช็คระยะที่เสร็จสิ้นแล้ว</span>
              <div className="text-2xl font-black text-emerald-400 mt-1">
                {stats.yearlyCompleted.toLocaleString()} <span className="text-xs font-normal text-zinc-400">คัน</span>
              </div>
              <span className="text-[11px] text-zinc-400 mt-1 inline-block">
                ความสำเร็จ {stats.yearlyTotal > 0 ? Math.round((stats.yearlyCompleted / stats.yearlyTotal) * 100) : 0}%
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 shadow-md">
              <span className="text-xs text-zinc-400 block">รอบเช็คระยะเฉลี่ย</span>
              <div className="text-2xl font-black text-teal-400 mt-1">
                ทุก 6 เดือน
              </div>
              <span className="text-[11px] text-zinc-400 mt-1 inline-block">
                หรือ 10,000 กิโลเมตร
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 shadow-md">
              <span className="text-xs text-zinc-400 block">นัดหมายในเดือนปัจจุบัน</span>
              <div className="text-2xl font-black text-cyan-400 mt-1">
                {stats.monthlyCounts[month]} <span className="text-xs font-normal text-zinc-400">คัน</span>
              </div>
              <span className="text-[11px] text-emerald-400 mt-1 inline-block">
                เสร็จสิ้นแล้ว {stats.monthlyCompleted[month]} คัน
              </span>
            </div>
          </div>

          {/* Monthly Intake Bar Chart */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-emerald-400" />
                  <span>สถิติจำนวนรถยนต์ไฟฟ้าที่เข้ามารับบริการรายเดือน (ปี {stats.year + 543})</span>
                </h3>
                <p className="text-xs text-zinc-400">
                  กราฟแสดงปริมาณการเข้าเช็คระยะในแต่ละเดือนตลอดทั้งปี
                </p>
              </div>
            </div>

            {/* Visual Bar Chart */}
            <div className="pt-6 pb-2">
              <div className="grid grid-cols-12 gap-2 h-44 items-end">
                {stats.monthlyCounts.map((count, idx) => {
                  const maxCount = Math.max(...stats.monthlyCounts, 5);
                  const heightPercent = Math.max((count / maxCount) * 100, 6);
                  const isCurrentMonth = idx === month;

                  return (
                    <div key={idx} className="flex flex-col items-center gap-2 h-full justify-end group">
                      <span className="text-[11px] font-bold text-zinc-300 group-hover:text-emerald-400 transition-colors">
                        {count > 0 ? count : '-'}
                      </span>
                      <div className="w-full bg-zinc-950/80 rounded-t-lg h-36 flex items-end p-1">
                        <div
                          style={{ height: `${heightPercent}%` }}
                          className={`w-full rounded-t-md transition-all duration-300 ${
                            isCurrentMonth
                              ? 'bg-gradient-to-t from-emerald-600 to-teal-400 shadow-md shadow-emerald-500/20'
                              : 'bg-gradient-to-t from-zinc-700 to-zinc-500 group-hover:from-emerald-700 group-hover:to-teal-500'
                          }`}
                        />
                      </div>
                      <span
                        className={`text-[10px] truncate max-w-full ${
                          isCurrentMonth ? 'font-bold text-emerald-400' : 'text-zinc-400'
                        }`}
                      >
                        {monthNames[idx].slice(0, 3)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Service Cost Estimator Utility Tab */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div>
                <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-cyan-400" />
                  <span>Service Cost Estimator (ประเมินค่าบริการและอะไหล่ตามรุ่นรถ)</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  คำนวณค่าใช้จ่ายคาดการณ์จากประเภทงานบริการและราคาอะไหล่ปัจจุบันในคลังสต๊อกสำหรับรุ่นรถลูกค้า
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-zinc-300 font-semibold mb-1">
                  เลือกรถลูกค้าจากฐานข้อมูล (หรือกำหนดสเปกด้านข้าง)
                </label>
                <select
                  value={estVehicleId}
                  onChange={(e) => {
                    const v = vehicles.find((item) => item.id === e.target.value);
                    setEstVehicleId(e.target.value);
                    if (v) {
                      setEstBrand(v.brand);
                      setEstModel(v.model);
                      setEstYear(v.year);
                      setEstPartQuantities(undefined);
                    }
                  }}
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                >
                  <option value="">-- กำหนดรุ่นรถด้วยตนเอง --</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.licensePlate} · {v.brand} {v.model} ({v.year}) - {v.customerName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-zinc-300 font-semibold mb-1">ประเภทบริการที่ประเมิน</label>
                <select
                  value={estServiceType}
                  onChange={(e) => {
                    setEstServiceType(e.target.value as Appointment['serviceType']);
                    setEstPartQuantities(undefined);
                  }}
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                >
                  {Object.entries(SERVICE_TYPE_BASE_PRICING).map(([k, val]) => (
                    <option key={k} value={k}>
                      {val.label} (฿{val.baseFee.toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-zinc-300 font-semibold mb-1">ยี่ห้อรถ</label>
                <select
                  value={estBrand}
                  onChange={(e) => {
                    const chosen = e.target.value;
                    setEstBrand(chosen);
                    setIsCustomEstModel(false);
                    const nextModels = getModelsForBrand(supportedBrands, chosen, 'ALL', {
                      allowDisabledBrand: true,
                    });
                    if (nextModels[0]) {
                      setEstModel(nextModels[0].name);
                      setEstYear(nextModels[0].yearTo);
                    }
                    setEstPartQuantities(undefined);
                  }}
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                  {brandOptions.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                  {estBrand && !brandOptions.includes(estBrand) && (
                    <option value={estBrand}>{estBrand}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-zinc-300 font-semibold mb-1">
                  รุ่นรถ (Model · {estAvailableModels.length} รุ่น)
                </label>
                {estAvailableModels.length > 0 && !isCustomEstModel ? (
                  <select
                    value={estAvailableModels.some((m) => m.name === estModel) ? estModel : ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__custom__') {
                        setIsCustomEstModel(true);
                        setEstModel('');
                        return;
                      }
                      const chosen = estAvailableModels.find((m) => m.name === val);
                      setEstModel(val);
                      if (chosen) {
                        setEstYear((prev) =>
                          Math.min(chosen.yearTo, Math.max(chosen.yearFrom, prev))
                        );
                      }
                      setEstPartQuantities(undefined);
                    }}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="">-- เลือกรุ่นรถ --</option>
                    {estAvailableModels.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name} ({m.yearFrom}–{m.yearTo})
                      </option>
                    ))}
                    <option value="__custom__">+ ระบุรุ่นอื่นเอง...</option>
                  </select>
                ) : (
                  <div className="space-y-1">
                    <input
                      type="text"
                      value={estModel}
                      onChange={(e) => {
                        setEstModel(e.target.value);
                        setEstPartQuantities(undefined);
                      }}
                      placeholder="เช่น Seal, Model Y, Atto 3"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                    {estAvailableModels.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomEstModel(false);
                          setEstModel(estAvailableModels[0]?.name || '');
                        }}
                        className="text-[10px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
                      >
                        ← เลือกรุ่นมาตรฐาน
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-zinc-300 font-semibold mb-1">ปีรถ (ค.ศ.)</label>
                <select
                  value={estYear}
                  onChange={(e) => setEstYear(parseInt(e.target.value, 10) || 2024)}
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                  {estYear && !estAvailableYears.includes(estYear) && (
                    <option value={estYear}>
                      {estYear} (พ.ศ. {estYear + 543})
                    </option>
                  )}
                  {estAvailableYears.map((y) => (
                    <option key={y} value={y}>
                      {y} (พ.ศ. {y + 543})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Matched Parts from Inventory */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-zinc-200 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-teal-400" />
                  <span>อะไหล่ในคลังที่รองรับรุ่น {estBrand} {estModel}</span>
                </span>
                <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                  พบ {standaloneCostEstimate.matchedParts.length} รายการ
                </span>
              </div>

              {standaloneCostEstimate.matchedParts.length === 0 ? (
                <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400 text-center">
                  ไม่พบอะไหล่เฉพาะรุ่นในคลังสำหรับ {estBrand} {estModel} (คำนวณจากค่าบริการพื้นฐาน)
                </div>
              ) : (
                <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-xl bg-zinc-950 max-h-60 overflow-y-auto">
                  {standaloneCostEstimate.matchedParts.map((item) => (
                    <div
                      key={item.part.id}
                      className="p-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-zinc-200 truncate">
                          {item.part.name}
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono tabular-nums">
                          {item.part.partNumber} · คงเหลือ {item.part.stockQty} {item.part.unit} · ฿
                          {item.part.sellingPrice.toLocaleString()}/{item.part.unit}
                          {item.isRecommendedForService ? ' · แนะนำตามรอบ' : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setEstPartQuantities((prev) => {
                              const baseMap = prev || Object.fromEntries(
                                standaloneCostEstimate.matchedParts.map((m) => [m.part.id, m.qty])
                              );
                              return {
                                ...baseMap,
                                [item.part.id]: Math.max(0, (baseMap[item.part.id] ?? item.qty) - 1),
                              };
                            })
                          }
                          className="w-6 h-6 rounded-lg bg-zinc-800 text-zinc-200 font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-6 text-center font-mono tabular-nums font-bold text-zinc-100">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setEstPartQuantities((prev) => {
                              const baseMap = prev || Object.fromEntries(
                                standaloneCostEstimate.matchedParts.map((m) => [m.part.id, m.qty])
                              );
                              return {
                                ...baseMap,
                                [item.part.id]: (baseMap[item.part.id] ?? item.qty) + 1,
                              };
                            })
                          }
                          className="w-6 h-6 rounded-lg bg-zinc-800 text-zinc-200 font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Add-ons in Estimator */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-zinc-200">บริการเสริมเพิ่มเติม (Add-ons)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                {addons.filter((a) => a.isActive).map((addon) => {
                  const checked = estAddonIds.includes(addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() =>
                        setEstAddonIds((prev) =>
                          prev.includes(addon.id) ? prev.filter((x) => x !== addon.id) : [...prev, addon.id]
                        )
                      }
                      className={`p-2.5 rounded-xl border text-left flex items-center justify-between text-xs cursor-pointer ${
                        checked
                          ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                      }`}
                    >
                      <span className="truncate">{addon.name}</span>
                      <span className="font-mono tabular-nums font-bold shrink-0 ml-2">
                        ฿{addon.price.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Summary Card */}
          <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="pb-3 border-b border-zinc-800">
                <div className="text-xs text-zinc-400">สรุปใบเสนอราคาเบื้องต้น</div>
                <h4 className="text-base font-bold text-zinc-100 mt-0.5">
                  {estBrand} {estModel} (ปี {estYear})
                </h4>
                <div className="text-xs text-cyan-400 mt-0.5">
                  {standaloneCostEstimate.baseServiceLabel}
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-400">ค่าบริการตรวจเช็คมาตรฐาน / ค่าแรง</span>
                  <span className="font-mono tabular-nums font-semibold text-zinc-100">
                    ฿{standaloneCostEstimate.baseServiceFee.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">
                    ค่าอะไหล่จากคลัง ({standaloneCostEstimate.matchedParts.filter((p) => p.qty > 0).length} รายการ)
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-teal-400">
                    ฿{standaloneCostEstimate.partsTotal.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">บริการเสริม ({estAddonIds.length} รายการ)</span>
                  <span className="font-mono tabular-nums font-semibold text-indigo-400">
                    ฿{standaloneCostEstimate.addonsTotal.toLocaleString()}
                  </span>
                </div>
                <div className="pt-3 border-t border-zinc-800 flex items-baseline justify-between">
                  <span className="text-sm font-bold text-zinc-100">ประมาณการรวมสุทธิ</span>
                  <span className="text-2xl font-black text-emerald-400 font-mono tabular-nums">
                    ฿{standaloneCostEstimate.grandTotal.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {canSave && (
              <button
                type="button"
                onClick={() => {
                  const matchedVeh = vehicles.find((v) => v.id === estVehicleId);
                  if (matchedVeh) {
                    applyVehicleToForm(matchedVeh);
                  } else {
                    setRegBrand(estBrand);
                    setRegModel(estModel);
                    setRegYear(estYear);
                  }
                  setServiceType(estServiceType);
                  setSelectedAddonIds(estAddonIds);
                  setSelectedPartQuantities(estPartQuantities);
                  setIncludeServicePackageInTotal(true);
                  setIsNewModalOpen(true);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>นำยอดประมาณการนี้ไปสร้างนัดหมาย</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Booking Modal with REDESIGNED STREAMLINED LAYOUT */}
      {isNewModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="appt-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-3 sm:p-5"
        >
          <div className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
            {/* Clean Header + Compact Step Strip */}
            <div className="shrink-0 border-b border-zinc-800 bg-zinc-950/90 px-6 py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                    <CalendarDays className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 id="appt-modal-title" className="text-base font-bold text-zinc-100">
                        บันทึกนัดหมายเข้าเช็คระยะ
                        {activePowertrain === 'ICE'
                          ? 'รถยนต์น้ำมัน'
                          : activePowertrain === 'HYBRID'
                          ? 'รถยนต์ไฮบริด'
                          : 'รถยนต์ไฟฟ้า'}{' '}
                        &amp; ลงทะเบียนข้อมูล
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          activePowertrain === 'ICE'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : activePowertrain === 'HYBRID'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                        }`}
                      >
                        {POWERTRAIN_LABELS[activePowertrain]}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
                      เปิดให้บริการตามหมวดหมู่: {enabledCategories.map((c) => POWERTRAIN_LABELS[c]).join(' · ')}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  aria-label="ปิดหน้าต่างบันทึกนัดหมาย"
                  className="p-2 rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Compact 3-Step Indicator */}
              <div className="mt-3.5 pt-3 border-t border-zinc-800/80 grid grid-cols-3 gap-2 text-[11px]">
                <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-[10px] font-mono shrink-0">
                    1
                  </span>
                  <span className="truncate">ทะเบียน &amp; ข้อมูลรถ</span>
                </div>
                <div className="flex items-center gap-2 text-cyan-400 font-semibold">
                  <span className="w-5 h-5 rounded-full bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-[10px] font-mono shrink-0">
                    2
                  </span>
                  <span className="truncate">วันเวลา &amp; แพ็กเกจเช็คระยะ</span>
                </div>
                <div className="flex items-center gap-2 text-zinc-300 font-semibold">
                  <span className="w-5 h-5 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-[10px] font-mono shrink-0">
                    3
                  </span>
                  <span className="truncate">ประมาณการค่าใช้จ่าย &amp; ยืนยัน</span>
                </div>
              </div>
            </div>

            {/* Scrollable Body */}
            <form onSubmit={handleSubmitAppointment} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-zinc-900">
                {modalError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>{modalError}</span>
                  </div>
                )}

                {/* STEP 1: KEYED LICENSE PLATE + CUSTOMER & VEHICLE PROFILE */}
                <section className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label
                      htmlFor="appt-keyed-plate"
                      className="text-xs font-bold text-zinc-100 flex items-center gap-2"
                    >
                      <Search className="w-4 h-4 text-emerald-400" />
                      <span>1. ค้นหาทะเบียนรถ / ลงทะเบียนรถใหม่ *</span>
                    </label>
                    <span className="text-[11px] text-zinc-400">
                      พิมพ์เลขทะเบียนเพื่อเชื่อมประวัติอัตโนมัติและป้องกันข้อมูลซ้ำ
                    </span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div className="lg:col-span-5">
                      <input
                        id="appt-keyed-plate"
                        type="text"
                        value={keyedPlate}
                        onChange={(e) => handleKeyedPlateChange(e.target.value)}
                        placeholder="ระบุเลขทะเบียน เช่น 1กก 9999 หรือ 3ขข 5555..."
                        className="w-full px-4 py-2.5 bg-zinc-950 border border-zinc-700 rounded-xl text-zinc-100 text-sm font-bold uppercase tracking-wider focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                        required
                        autoFocus
                      />
                    </div>

                    <div className="lg:col-span-7">
                      {matchedVehicle ? (
                        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>พบรถในฐานข้อมูล (Auto-Linked)</span>
                            </div>
                            <div className="text-xs text-zinc-200 font-semibold truncate mt-0.5">
                              {matchedVehicle.brand} {matchedVehicle.model} ({matchedVehicle.color}) ·{' '}
                              {regCustomerName || matchedVehicle.customerName} ({regPhone || matchedVehicle.phone})
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowFullVehicleForm(!showFullVehicleForm)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-zinc-900 hover:bg-zinc-800 text-emerald-400 border border-zinc-700 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>{showFullVehicleForm ? 'ย่อรายละเอียดรถ' : 'แก้ไขสเปกรถคันนี้'}</span>
                          </button>
                        </div>
                      ) : keyedPlate.trim() ? (
                        <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                          <span>
                            ยังไม่พบทะเบียน &quot;{keyedPlate}&quot; — กรอกข้อมูลด้านล่างเพื่อลงทะเบียนรถใหม่พร้อมนัดหมาย
                          </span>
                        </div>
                      ) : (
                        <div className="px-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-400 text-xs flex items-center gap-2">
                          <Car className="w-4 h-4 shrink-0 text-zinc-500" />
                          <span>กรอกเลขทะเบียนรถลูกค้าเพื่อดึงข้อมูลรุ่นรถ เจ้าของรถ และประวัติบริการล่าสุด</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Expandable Vehicle & Owner Registration Fields (Hairline divided, single elevation) */}
                  {(showFullVehicleForm || !matchedVehicle) && (
                    <div className="pt-4 border-t border-zinc-800 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-zinc-200">
                          <Car className="w-4 h-4 text-emerald-400" />
                          <span>ข้อมูลผู้ครอบครอง &amp; สเปกรถยนต์ ({POWERTRAIN_LABELS[activePowertrain]})</span>
                        </div>

                        {/* Dynamic Category Switcher filtered by Supported Car Brands */}
                        <div
                          className="inline-flex items-center gap-1 bg-zinc-950 border border-zinc-800 p-1 rounded-xl text-[11px]"
                          role="group"
                          aria-label="หมวดหมู่รถยนต์ที่รองรับ"
                        >
                          {allowedBrandCategories.includes('ICE') && (
                            <button
                              type="button"
                              onClick={() => handleRegVehicleTypeChange('ICE')}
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
                              onClick={() => handleRegVehicleTypeChange('HYBRID')}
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
                              onClick={() => handleRegVehicleTypeChange('EV')}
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

                      {/* Owner Information Row */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                            ชื่อ-นามสกุล เจ้าของรถ *
                          </label>
                          <input
                            type="text"
                            value={regCustomerName}
                            onChange={(e) => setRegCustomerName(e.target.value)}
                            placeholder="คุณสมชาย ใจดี"
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                            เบอร์โทรศัพท์ติดต่อ *
                          </label>
                          <input
                            type="tel"
                            value={regPhone}
                            onChange={(e) => setRegPhone(e.target.value)}
                            placeholder="081-234-5678"
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                            อีเมลลูกค้า
                          </label>
                          <input
                            type="email"
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            placeholder="customer@email.com"
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>

                      {/* Brand / Model / Year / Color / Province */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        <div className="lg:col-span-2">
                          <label
                            htmlFor="appt-reg-brand"
                            className="block text-[11px] font-medium text-zinc-300 mb-1"
                          >
                            ยี่ห้อรถ (Supported Car Brands)
                          </label>
                          <select
                            id="appt-reg-brand"
                            value={regBrand}
                            onChange={(e) => handleRegBrandChange(e.target.value)}
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer"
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

                        <div className="lg:col-span-1">
                          <label
                            htmlFor="appt-reg-model"
                            className="block text-[11px] font-medium text-zinc-300 mb-1"
                          >
                            รุ่นรถ ({regAvailableModels.length})
                          </label>
                          {regAvailableModels.length > 0 && !isCustomRegModel ? (
                            <select
                              id="appt-reg-model"
                              value={
                                regAvailableModels.some((m) => m.name === regModel) ? regModel : ''
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === '__custom__') {
                                  setIsCustomRegModel(true);
                                  setRegModel('');
                                  return;
                                }
                                const chosen = regAvailableModels.find((m) => m.name === val);
                                setRegModel(val);
                                if (chosen) {
                                  setRegYear((prev) =>
                                    Math.min(chosen.yearTo, Math.max(chosen.yearFrom, prev))
                                  );
                                }
                              }}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer"
                            >
                              <option value="">-- เลือกรุ่น --</option>
                              {regAvailableModels.map((m) => (
                                <option key={m.id} value={m.name}>
                                  {m.name} ({m.yearFrom}–{m.yearTo})
                                </option>
                              ))}
                              <option value="__custom__">+ ระบุรุ่นอื่นเอง...</option>
                            </select>
                          ) : (
                            <div className="space-y-1">
                              <input
                                id="appt-reg-model"
                                type="text"
                                value={regModel}
                                onChange={(e) => setRegModel(e.target.value)}
                                placeholder={
                                  activePowertrain === 'ICE'
                                    ? 'เช่น Civic, D-Max'
                                    : activePowertrain === 'HYBRID'
                                    ? 'เช่น CR-V e:HEV'
                                    : 'เช่น Seal, Model Y'
                                }
                                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                              />
                              {regAvailableModels.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsCustomRegModel(false);
                                    setRegModel(regAvailableModels[0]?.name || '');
                                  }}
                                  className="text-[10px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
                                >
                                  ← เลือกรุ่นมาตรฐาน
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="appt-reg-year"
                            className="block text-[11px] font-medium text-zinc-300 mb-1"
                          >
                            ปีที่ผลิต (ค.ศ.)
                          </label>
                          <select
                            id="appt-reg-year"
                            value={regYear}
                            onChange={(e) => setRegYear(parseInt(e.target.value, 10) || 2024)}
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500 cursor-pointer"
                          >
                            {regYear && !regAvailableYears.includes(regYear) && (
                              <option value={regYear}>
                                {regYear} (พ.ศ. {regYear + 543})
                              </option>
                            )}
                            {regAvailableYears.map((y) => (
                              <option key={y} value={y}>
                                {y} (พ.ศ. {y + 543})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              สีรถ
                            </label>
                            <input
                              type="text"
                              value={regColor}
                              onChange={(e) => setRegColor(e.target.value)}
                              placeholder="ขาว / ดำ"
                              className="w-full px-2.5 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              จังหวัด
                            </label>
                            <input
                              type="text"
                              value={regProvince}
                              onChange={(e) => setRegProvince(e.target.value)}
                              className="w-full px-2.5 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Powertrain-Specific Technical Specs */}
                      {activePowertrain === 'ICE' ? (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              ประเภทเชื้อเพลิง
                            </label>
                            <select
                              value={regFuelType}
                              onChange={(e) => setRegFuelType(e.target.value)}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                            >
                              <option value="เบนซิน">เบนซิน (Gasoline)</option>
                              <option value="ดีเซล">ดีเซล (Diesel)</option>
                              <option value="แก๊สโซฮอล์ E20">แก๊สโซฮอล์ E20 / E85</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              ขนาดเครื่องยนต์ (cc)
                            </label>
                            <input
                              type="number"
                              step="100"
                              value={regEngineDisplacementCc}
                              onChange={(e) => setRegEngineDisplacementCc(parseInt(e.target.value) || 1500)}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              เลขตัวถัง (VIN)
                            </label>
                            <input
                              type="text"
                              value={regVin}
                              onChange={(e) => setRegVin(e.target.value)}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              เลขเครื่องยนต์ (Engine No.)
                            </label>
                            <input
                              type="text"
                              value={regMotorNumber}
                              onChange={(e) => setRegMotorNumber(e.target.value)}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                        </div>
                      ) : activePowertrain === 'HYBRID' ? (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              แบต Hybrid (kWh)
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              value={regBatteryCapacity}
                              onChange={(e) => setRegBatteryCapacity(parseFloat(e.target.value) || 1.8)}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              HV SOH (%)
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              max={100}
                              value={regBatterySoh}
                              onChange={(e) => setRegBatterySoh(parseFloat(e.target.value) || 96.5)}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              เครื่องยนต์ (cc)
                            </label>
                            <input
                              type="number"
                              step="100"
                              value={regEngineDisplacementCc}
                              onChange={(e) => setRegEngineDisplacementCc(parseInt(e.target.value) || 2000)}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              เลขตัวถัง (VIN)
                            </label>
                            <input
                              type="text"
                              value={regVin}
                              onChange={(e) => setRegVin(e.target.value)}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              เลขเครื่องยนต์ / มอเตอร์
                            </label>
                            <input
                              type="text"
                              value={regMotorNumber}
                              onChange={(e) => setRegMotorNumber(e.target.value)}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              ความจุแบต HV (kWh)
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              value={regBatteryCapacity}
                              onChange={(e) => setRegBatteryCapacity(parseFloat(e.target.value) || 60)}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              สุขภาพแบต SOH (%)
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              max={100}
                              value={regBatterySoh}
                              onChange={(e) => setRegBatterySoh(parseFloat(e.target.value) || 100)}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              เลขตัวถัง (VIN)
                            </label>
                            <input
                              type="text"
                              value={regVin}
                              onChange={(e) => setRegVin(e.target.value)}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                              เลขมอเตอร์ไฟฟ้า
                            </label>
                            <input
                              type="text"
                              value={regMotorNumber}
                              onChange={(e) => setRegMotorNumber(e.target.value)}
                              className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* STEP 2 & STEP 3: TWO-COLUMN DESKTOP WORKSPACE */}
                <div className="pt-5 border-t border-zinc-800 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left Column (7/12): Schedule, Mileage, Add-ons, Technician & Notes */}
                  <div className="lg:col-span-7 space-y-5">
                    <div>
                      <div className="text-xs font-bold text-zinc-100 mb-3 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-cyan-400" />
                        <span>2. กำหนดวันเวลา &amp; ประเภทการเช็คระยะ</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                            วันที่นัดหมาย *
                          </label>
                          <input
                            type="date"
                            value={appointmentDate}
                            onChange={(e) => setAppointmentDate(e.target.value)}
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                            เวลานัดหมาย *
                          </label>
                          <input
                            type="time"
                            value={appointmentTime}
                            onChange={(e) => setAppointmentTime(e.target.value)}
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                            ประเภทบริการ ({POWERTRAIN_LABELS[activePowertrain]})
                          </label>
                          <select
                            value={serviceType}
                            onChange={(e) => setServiceType(e.target.value as Appointment['serviceType'])}
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer"
                          >
                            <option value="periodic_10k">เช็คระยะทุก 10,000 กม.</option>
                            <option value="periodic_6m">เช็คระยะทุก 6 เดือน</option>
                            <option value="periodic_1y">เช็คระยะทุก 1 ปี (1 Year Checkup)</option>
                            {activePowertrain !== 'ICE' && (
                              <option value="battery_diagnostic">
                                {activePowertrain === 'HYBRID'
                                  ? 'ตรวจสุขภาพแบตเตอรี่ Hybrid HV & BMS'
                                  : 'ตรวจสุขภาพแบตเตอรี่ HV & BMS'}
                              </option>
                            )}
                            <option value="urgent_repair">ตรวจเช็คงานแก้ไขปัญหา/ซ่อม</option>
                            <option value="addon_only">เฉพาะบริการเสริมดูแลรถ</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                            เลขไมล์ ณ วันที่นัด (กม.)
                          </label>
                          <input
                            type="number"
                            value={currentMileageKm}
                            onChange={(e) => {
                              const km = parseInt(e.target.value) || 0;
                              setCurrentMileageKm(km);
                              setTargetMileageKm(Math.ceil((km + 1) / 10000) * 10000);
                            }}
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs font-mono tabular-nums focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-emerald-400 mb-1">
                            เป้าหมายระยะที่เช็ค (+10,000 กม.)
                          </label>
                          <input
                            type="number"
                            value={targetMileageKm}
                            onChange={(e) => setTargetMileageKm(parseInt(e.target.value) || 0)}
                            className="w-full px-3 py-2 bg-zinc-950 border border-emerald-500/40 rounded-xl text-emerald-300 text-xs font-mono tabular-nums font-bold focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Add-on Services Selection */}
                    <div className="pt-4 border-t border-zinc-800/80">
                      <div className="flex items-center justify-between text-xs font-semibold text-zinc-300 mb-2.5">
                        <span className="flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                          <span>บริการเสริมที่ต้องการรับเพิ่มเติม (Add-on Services)</span>
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-emerald-400">
                          เลือกแล้ว {selectedAddonIds.length} รายการ
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                        {addons.filter((a) => a.isActive).map((addon) => {
                          const isChecked = selectedAddonIds.includes(addon.id);
                          return (
                            <div
                              key={addon.id}
                              onClick={() => handleToggleAddon(addon.id)}
                              className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                                isChecked
                                  ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-200'
                                  : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {}}
                                  className="rounded text-emerald-600 focus:ring-emerald-500 bg-zinc-900 border-zinc-700 pointer-events-none"
                                />
                                <span className="text-xs truncate">{addon.name}</span>
                              </div>
                              <span className="text-xs font-mono tabular-nums font-bold text-emerald-400 shrink-0 ml-2">
                                ฿{addon.price.toLocaleString()}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Technician & Special Notes */}
                    <div className="pt-4 border-t border-zinc-800/80 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                          ช่างผู้รับผิดชอบงาน
                        </label>
                        <input
                          type="text"
                          value={technicianName}
                          onChange={(e) => setTechnicianName(e.target.value)}
                          placeholder="เช่น ช่างสมหมาย (EV Certified)"
                          className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                          หมายเหตุ / อาการที่ลูกค้าแจ้งพิเศษ
                        </label>
                        <input
                          type="text"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="เช่น ตรวจสอบเสียงช่วงล่าง, ชาร์จ AC ไม่เข้า"
                          className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Right Column (5/12): Live Service Cost Estimator Summary Panel */}
                  <div className="lg:col-span-5">
                    <div className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-4">
                      <div className="flex items-start justify-between gap-2 pb-3 border-b border-zinc-800">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-400">
                            <Calculator className="w-4 h-4" />
                            <span>3. สรุปประมาณการค่าบริการและอะไหล่</span>
                          </div>
                          <p className="text-[11px] text-zinc-400 mt-0.5">
                            รุ่น {regBrand || '-'} {regModel || 'มาตรฐาน'} · ปี {regYear}
                          </p>
                        </div>
                      </div>

                      {/* Compatible Parts Quick Toggles */}
                      {modalCostEstimate.matchedParts.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-[11px] font-semibold text-zinc-300">
                            อะไหล่แนะนำตามรุ่นรถ (คลิกเพื่อเพิ่ม/ตัดรายการ)
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {modalCostEstimate.matchedParts.slice(0, 4).map((mp) => (
                              <button
                                key={mp.part.id}
                                type="button"
                                onClick={() =>
                                  setSelectedPartQuantities((prev) => {
                                    const baseMap =
                                      prev ||
                                      Object.fromEntries(
                                        modalCostEstimate.matchedParts.map((m) => [m.part.id, m.qty])
                                      );
                                    const curr = baseMap[mp.part.id] ?? mp.qty;
                                    return { ...baseMap, [mp.part.id]: curr > 0 ? 0 : 1 };
                                  })
                                }
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-mono border cursor-pointer transition-colors ${
                                  mp.qty > 0
                                    ? 'bg-teal-950/60 border-teal-500/50 text-teal-300'
                                    : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                                }`}
                              >
                                {mp.qty > 0 ? '✓ ' : '+ '}
                                {mp.part.name} (฿{mp.part.sellingPrice.toLocaleString()})
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Line Item Cost Breakdown */}
                      <div className="space-y-2.5 pt-2 border-t border-zinc-800 text-xs">
                        <div className="flex items-center justify-between text-zinc-300">
                          <span>ค่าบริการพื้นฐานตามประเภทงาน</span>
                          <span className="font-mono tabular-nums font-semibold text-zinc-100">
                            ฿{modalCostEstimate.baseServiceFee.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-zinc-300">
                          <span>
                            อะไหล่แนะนำ ({modalCostEstimate.matchedParts.filter((p) => p.qty > 0).length} ชิ้น)
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-teal-400">
                            ฿{modalCostEstimate.partsTotal.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-zinc-300">
                          <span>บริการเสริม ({selectedAddonIds.length} รายการ)</span>
                          <span className="font-mono tabular-nums font-semibold text-indigo-400">
                            ฿{modalCostEstimate.addonsTotal.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <label className="flex items-center gap-2 p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeServicePackageInTotal}
                          onChange={(e) => setIncludeServicePackageInTotal(e.target.checked)}
                          className="rounded border-zinc-700 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span>รวมค่าแพ็กเกจ + อะไหล่ในยอดนัดหมายนี้</span>
                      </label>

                      <div className="pt-3 border-t border-zinc-800 flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-300">ยอดรวมประมาณการสุทธิ</span>
                        <span className="text-xl font-mono tabular-nums font-black text-emerald-400">
                          ฿{calculateTotalCost().toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sticky Footer Action Bar */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 border-t border-zinc-800 bg-zinc-950/90">
                <div className="text-[11px] text-zinc-400 font-mono tabular-nums">
                  ทะเบียน:{' '}
                  <strong className="text-zinc-200">{keyedPlate.trim() || '-'}</strong> · นัดหมาย:{' '}
                  <strong className="text-zinc-200">
                    {appointmentDate} {appointmentTime} น.
                  </strong>
                </div>
                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => setIsNewModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-md shadow-emerald-950/40 transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>ยืนยันบันทึกนัดหมาย &amp; ลงทะเบียนรถ</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
