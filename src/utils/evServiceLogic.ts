import {
  PermissionAction,
  Role,
  User,
  ModulePermissions,
  CSATRating,
  CSATCriterion,
  Appointment,
  AppointmentStatusHistoryEntry,
  Vehicle,
  AddonProduct,
  PartInventoryItem,
  PartUsageMovement,
  CarBrandItem,
  CarBrandModelItem,
  VehiclePowertrainType,
  MaintenanceOrder,
  PartClaimRecord,
  IssueDiagnosisJob,
  DiagnosisCheckStep,
  DiagnosisStatusHistoryEntry,
  VehicleMaintenanceRecord,
  TechnicianJobStatus,
  TechnicianServiceCategory,
  TechnicianMaintenanceJob,
  TechnicianTaskStep,
  LineCSATSurveyInvite,
} from '../types';

/**
 * Calculates next periodic maintenance for an EV.
 * Policy: Every 6 months OR +10,000 kilometers from last service/current mileage.
 */
export function calculateNextMaintenance(
  currentMileageKm: number,
  baseDate: Date = new Date(),
  lastServiceMileageKm?: number
): { nextDueDate: string; nextDueMileageKm: number; milestoneLabel: string } {
  // Add 6 calendar months
  const nextDate = new Date(baseDate);
  nextDate.setMonth(nextDate.getMonth() + 6);
  const nextDueDate = nextDate.toISOString().split('T')[0];

  // Target mileage: baseline + 10,000 km, or round to next 10,000 km boundary
  const refMileage = lastServiceMileageKm && lastServiceMileageKm > 0 ? lastServiceMileageKm : currentMileageKm;
  const nextDueMileageKm = Math.ceil((refMileage + 1) / 10000) * 10000;

  const milestoneLabel = `เช็คระยะ ${nextDueMileageKm.toLocaleString()} กม. หรือครบ 6 เดือน`;

  return {
    nextDueDate,
    nextDueMileageKm,
    milestoneLabel,
  };
}

/**
 * Normalizes a Thai vehicle license plate for robust search comparison.
 * e.g., " 1กก 9999 " -> "1กก9999"
 */
export function normalizePlate(plate: string): string {
  if (!plate) return '';
  return plate.replace(/\s+/g, '').toLowerCase().trim();
}

/**
 * Checks whether a given role has permission for a specific action in a module.
 */
export function hasPermission(
  role: Role,
  moduleId: string,
  action: PermissionAction,
  matrix: ModulePermissions[]
): boolean {
  // Admin always has full access unless explicitly configured
  const modulePerm = matrix.find((m) => m.moduleId === moduleId);
  if (!modulePerm) {
    return role === 'admin';
  }

  const roleActions = modulePerm[role] || [];
  if (roleActions.includes('hide')) {
    return false;
  }
  return roleActions.includes(action);
}

/**
 * Calculates weighted CSAT score from ratings.
 */
export function calculateCSATMetrics(ratings: CSATRating[]): {
  averageScore: number;
  totalReviews: number;
  complaintCount: number;
  satisfactionRate: number; // percentage >= 4 stars
} {
  if (ratings.length === 0) {
    return {
      averageScore: 0,
      totalReviews: 0,
      complaintCount: 0,
      satisfactionRate: 0,
    };
  }

  const totalReviews = ratings.length;
  const complaintCount = ratings.filter((r) => r.isComplaint).length;
  const totalScore = ratings.reduce((sum, r) => sum + r.averageRating, 0);
  const happyCount = ratings.filter((r) => r.averageRating >= 4).length;

  return {
    averageScore: Math.round((totalScore / totalReviews) * 10) / 10,
    totalReviews,
    complaintCount,
    satisfactionRate: Math.round((happyCount / totalReviews) * 100),
  };
}

/**
 * Groups appointments by date string YYYY-MM-DD for fast calendar lookups.
 */
export function groupAppointmentsByDate(appointments: Appointment[]): Record<string, Appointment[]> {
  const map: Record<string, Appointment[]> = {};
  for (const app of appointments) {
    if (!map[app.date]) {
      map[app.date] = [];
    }
    map[app.date].push(app);
  }
  return map;
}

/**
 * Calculates monthly and yearly statistics of EV service entries.
 */
export function calculateServiceStats(appointments: Appointment[], targetYear: number = new Date().getFullYear()) {
  const monthlyCounts = Array(12).fill(0);
  const monthlyCompleted = Array(12).fill(0);
  let yearlyTotal = 0;
  let yearlyCompleted = 0;

  for (const app of appointments) {
    const parts = app.date.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1; // 0-indexed

      if (year === targetYear && month >= 0 && month < 12) {
        monthlyCounts[month] += 1;
        yearlyTotal += 1;
        if (app.status === 'completed') {
          monthlyCompleted[month] += 1;
          yearlyCompleted += 1;
        }
      }
    }
  }

  return {
    year: targetYear,
    monthlyCounts,
    monthlyCompleted,
    yearlyTotal,
    yearlyCompleted,
  };
}

/**
 * Upserts a vehicle into the vehicles array, preventing duplicate plate numbers.
 * Matches normalized license plate. If matched, updates existing vehicle in-place.
 */
export function upsertVehicleRecord(
  vehicles: Vehicle[],
  vehicleData: Partial<Vehicle> & { licensePlate: string }
): { updatedList: Vehicle[]; savedVehicle: Vehicle; isUpdate: boolean } {
  const normPlate = normalizePlate(vehicleData.licensePlate);
  const existingIndex = vehicles.findIndex((v) => normalizePlate(v.licensePlate) === normPlate);

  const nowIso = new Date().toISOString();

  if (existingIndex >= 0) {
    const existing = vehicles[existingIndex];
    const merged: Vehicle = {
      ...existing,
      ...vehicleData,
      id: existing.id, // keep stable ID
      licensePlate: vehicleData.licensePlate.trim(),
      updatedAt: nowIso,
    };
    const updatedList = [...vehicles];
    updatedList[existingIndex] = merged;
    return { updatedList, savedVehicle: merged, isUpdate: true };
  } else {
    const vehicleType: VehiclePowertrainType =
      vehicleData.vehicleType ||
      (vehicleData.batteryCapacityKWh === 0 && vehicleData.batterySohPercent === 0 ? 'ICE' : 'EV');
    const isIce = vehicleType === 'ICE';
    const newVehicle: Vehicle = {
      id: vehicleData.id || `v-${Date.now()}`,
      licensePlate: vehicleData.licensePlate.trim(),
      province: vehicleData.province || 'กรุงเทพมหานคร',
      customerName: vehicleData.customerName || 'ลูกค้าศูนย์บริการ',
      phone: vehicleData.phone || '-',
      email: vehicleData.email || '',
      brand: vehicleData.brand || 'BYD',
      model: vehicleData.model || (isIce ? 'Standard' : 'EV Standard'),
      vehicleType,
      fuelType:
        vehicleData.fuelType ||
        (vehicleType === 'EV' ? 'ไฟฟ้าล้วน 100%' : vehicleType === 'HYBRID' ? 'เบนซิน-ไฮบริด' : 'เบนซิน'),
      engineDisplacementCc: vehicleData.engineDisplacementCc,
      color: vehicleData.color || 'ขาว',
      year: vehicleData.year || new Date().getFullYear(),
      vin: vehicleData.vin || `${isIce ? 'VIN' : 'EV'}${Date.now().toString().slice(-8)}`,
      motorNumber: vehicleData.motorNumber || `${isIce ? 'ENG' : 'EM'}-${Date.now().toString().slice(-6)}`,
      batteryCapacityKWh: isIce
        ? 0
        : vehicleData.batteryCapacityKWh !== undefined
        ? vehicleData.batteryCapacityKWh
        : vehicleType === 'HYBRID'
        ? 1.6
        : 60,
      batterySohPercent: isIce
        ? 0
        : vehicleData.batterySohPercent !== undefined
        ? vehicleData.batterySohPercent
        : 100,
      currentMileageKm: vehicleData.currentMileageKm || 0,
      lastServiceDate: vehicleData.lastServiceDate,
      lastServiceMileageKm: vehicleData.lastServiceMileageKm,
      nextServiceDueDate: vehicleData.nextServiceDueDate || new Date().toISOString().split('T')[0],
      nextServiceDueMileageKm: vehicleData.nextServiceDueMileageKm || 10000,
      notes: vehicleData.notes || '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    return { updatedList: [newVehicle, ...vehicles], savedVehicle: newVehicle, isUpdate: false };
  }
}

/**
 * Generates formatted LINE Official Account notification text and Flex structure for appointments.
 */
export function formatLineAppointmentAlert(
  appointment: Appointment,
  serviceCenterName: string = 'ศูนย์บริการรถยนต์ไฟฟ้า EV PRO Care'
): { title: string; bodyText: string; flexSummary: string } {
  const dateFormatted = new Date(appointment.date).toLocaleDateString('th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const title = `🔔 แจ้งเตือนนัดหมายเช็คระยะ EV (${appointment.licensePlate})`;

  const bodyText = [
    `เรียน คุณ${appointment.customerName}`,
    `ศูนย์บริการ ${serviceCenterName} ขอแจ้งเตือนนัดหมายการเข้ารับบริการเช็คระยะของท่าน:`,
    `🚗 ทะเบียน: ${appointment.licensePlate} (${appointment.carModel})`,
    `📅 วันที่: ${dateFormatted}`,
    `⏰ เวลา: ${appointment.time} น.`,
    `🔧 รายการ: เช็คระยะ ${appointment.targetMileageKm.toLocaleString()} กม. หรือ 6 เดือน`,
    appointment.notes ? `📝 อาการ/หมายเหตุ: ${appointment.notes}` : '',
    `📍 กรุณานำรถเข้าศูนย์บริการก่อนเวลานัด 15 นาที`,
    `สอบถามเพิ่มเติม โทร 02-789-9999 หรือตอบกลับข้อความนี้`,
  ].filter(Boolean).join('\n');

  const flexSummary = `นัดหมาย ${appointment.licensePlate} วันที่ ${appointment.date} เวลา ${appointment.time} น.`;

  return { title, bodyText, flexSummary };
}

export const SERVICE_TYPE_BASE_PRICING: Record<
  Appointment['serviceType'],
  { label: string; baseFee: number; recommendedKeywords: string[] }
> = {
  periodic_6m: {
    label: 'เช็คระยะ 6 เดือน (มาตรฐาน 24 จุด)',
    baseFee: 850,
    recommendedKeywords: ['กรองแอร์', 'filter', 'ปัดน้ำฝน', 'wiper', 'เบรก', 'brake'],
  },
  periodic_10k: {
    label: 'เช็คระยะ 10,000 กม. (เช็คระยะ + สลับยาง/ถ่วงล้อ)',
    baseFee: 1200,
    recommendedKeywords: ['กรองแอร์', 'filter', 'น้ำมันเกียร์', 'gear', 'หล่อเย็น', 'coolant'],
  },
  periodic_1y: {
    label: 'เช็คระยะ 1 ปี (Major Inspection)',
    baseFee: 1800,
    recommendedKeywords: ['กรองแอร์', 'filter', 'หล่อเย็น', 'coolant', 'น้ำมันเบรก', 'brake', 'เกียร์'],
  },
  battery_diagnostic: {
    label: 'ตรวจวิเคราะห์แบตเตอรี่ HV & BMS Deep Scan',
    baseFee: 1500,
    recommendedKeywords: ['หล่อเย็น', 'coolant', 'bms', 'hv', 'sensor', 'ฟิวส์'],
  },
  urgent_repair: {
    label: 'ตรวจเช็คอาการเสียและซ่อมบำรุงเร่งด่วน',
    baseFee: 600,
    recommendedKeywords: ['ลูกปืน', 'ช่วงล่าง', 'เซนเซอร์', 'sensor', 'คอมเพรสเซอร์', 'โช้ค'],
  },
  addon_only: {
    label: 'เฉพาะบริการเสริมดูแลรถยนต์ (ไม่มีค่าตรวจเช็คพื้นฐาน)',
    baseFee: 0,
    recommendedKeywords: [],
  },
};

export interface CostEstimatePartItem {
  part: PartInventoryItem;
  qty: number;
  lineTotal: number;
  isExactModelMatch: boolean;
  isRecommendedForService: boolean;
}

export interface ServiceCostEstimateResult {
  serviceType: Appointment['serviceType'];
  baseServiceLabel: string;
  baseServiceFee: number;
  matchedParts: CostEstimatePartItem[];
  partsTotal: number;
  addonsTotal: number;
  grandTotal: number;
}

/**
 * Calculates expected service cost based on service type, vehicle brand/model/year,
 * parts inventory pricing, and selected add-on products.
 */
export function calculateServiceCostEstimate(params: {
  serviceType: Appointment['serviceType'];
  brand?: string;
  model?: string;
  year?: number;
  partsInventory: PartInventoryItem[];
  addons: AddonProduct[];
  selectedAddonIds: string[];
  selectedPartQuantities?: Record<string, number>;
}): ServiceCostEstimateResult {
  const {
    serviceType,
    brand = '',
    model = '',
    year,
    partsInventory,
    addons,
    selectedAddonIds,
    selectedPartQuantities,
  } = params;

  const pkg = SERVICE_TYPE_BASE_PRICING[serviceType] || SERVICE_TYPE_BASE_PRICING.periodic_10k;
  const brandLower = brand.trim().toLowerCase();
  const modelLower = model.trim().toLowerCase();

  // Score & filter inventory parts compatible with this vehicle
  const compatibleParts = partsInventory
    .filter((p) => {
      const pBrand = (p.brand || '').trim().toLowerCase();
      const pModel = (p.model || '').trim().toLowerCase();
      const brandMatches =
        !brandLower ||
        pBrand === 'all' ||
        pBrand === 'ทุกยี่ห้อ' ||
        pBrand === brandLower ||
        pBrand.includes(brandLower) ||
        brandLower.includes(pBrand);
      const yearMatches =
        !year || (!p.yearFrom && !p.yearTo) || (year >= (p.yearFrom || 0) && year <= (p.yearTo || 9999));
      const modelMatches =
        !modelLower ||
        !pModel ||
        pModel === 'all' ||
        pModel === 'ทุกรุ่น' ||
        pModel.includes(modelLower) ||
        modelLower.includes(pModel) ||
        modelLower.split(/\s+/).some((tok) => tok.length >= 2 && pModel.includes(tok));

      return brandMatches && yearMatches && (modelMatches || pBrand === 'all' || pBrand === 'ทุกยี่ห้อ');
    })
    .map((p) => {
      const pModel = (p.model || '').trim().toLowerCase();
      const isExactModelMatch =
        !!modelLower &&
        !!pModel &&
        pModel !== 'all' &&
        (pModel.includes(modelLower) || modelLower.includes(pModel));
      const hay = `${p.name} ${p.category} ${p.partNumber}`.toLowerCase();
      const isRecommendedForService =
        pkg.recommendedKeywords.length > 0 &&
        pkg.recommendedKeywords.some((kw) => hay.includes(kw));

      // Default qty = 1 for recommended parts when selectedPartQuantities is not explicitly overridden
      const defaultQty = selectedPartQuantities
        ? selectedPartQuantities[p.id] ?? 0
        : isRecommendedForService
        ? 1
        : 0;

      return {
        part: p,
        qty: defaultQty,
        lineTotal: defaultQty * (p.sellingPrice || 0),
        isExactModelMatch,
        isRecommendedForService,
      };
    })
    .sort((a, b) => {
      if (a.isRecommendedForService !== b.isRecommendedForService) {
        return a.isRecommendedForService ? -1 : 1;
      }
      if (a.isExactModelMatch !== b.isExactModelMatch) {
        return a.isExactModelMatch ? -1 : 1;
      }
      return a.part.name.localeCompare(b.part.name);
    });

  const partsTotal = compatibleParts.reduce((sum, item) => sum + item.lineTotal, 0);
  const addonsTotal = selectedAddonIds.reduce((sum, id) => {
    const found = addons.find((a) => a.id === id);
    return sum + (found ? found.price : 0);
  }, 0);

  return {
    serviceType,
    baseServiceLabel: pkg.label,
    baseServiceFee: pkg.baseFee,
    matchedParts: compatibleParts,
    partsTotal,
    addonsTotal,
    grandTotal: pkg.baseFee + partsTotal + addonsTotal,
  };
}

const CANONICAL_POWERTRAIN_ORDER: VehiclePowertrainType[] = ['ICE', 'HYBRID', 'EV'];

/**
 * Resolves the allowed powertrain categories ('ICE' | 'HYBRID' | 'EV') for a CarBrandItem
 * configured in "Supported Car Brands" (RBAC).
 */
export function getBrandSupportedPowertrains(brand: CarBrandItem): VehiclePowertrainType[] {
  if (brand.supportedPowertrains && brand.supportedPowertrains.length > 0) {
    const unique = new Set<VehiclePowertrainType>(brand.supportedPowertrains);
    const ordered = CANONICAL_POWERTRAIN_ORDER.filter((t) => unique.has(t));
    if (ordered.length > 0) return ordered;
  }

  switch (brand.category) {
    case 'EV':
      return ['EV'];
    case 'ICE':
      return ['ICE', 'HYBRID'];
    case 'HYBRID':
      return ['HYBRID'];
    default:
      return ['EV'];
  }
}

/**
 * Finds the matching CarBrandItem from Supported Car Brands given a vehicle's brand or carModel string.
 */
export function findMatchingCarBrand(
  text: string,
  brands: CarBrandItem[]
): CarBrandItem | undefined {
  const q = (text || '').trim().toLowerCase();
  if (!q || brands.length === 0) return undefined;

  const stripParen = (s: string) => s.replace(/\s*\([^)]*\)\s*/g, ' ').trim().toLowerCase();

  // 1. Exact full name match
  const exact = brands.find((b) => b.name.trim().toLowerCase() === q);
  if (exact) return exact;

  // 2. Exact base-name match (ignoring parenthetical Thai/suffix like "Honda (ฮอนด้า)" -> "honda")
  const qBase = stripParen(q);
  const baseExact = brands.find((b) => stripParen(b.name) === qBase && qBase.length > 0);
  if (baseExact) return baseExact;

  // 3. Longest base-name inclusion match (e.g. "BYD Seal Performance" -> "BYD", "GAC Aion Y Plus" -> "GAC AION")
  const candidates = brands
    .map((b) => ({ brand: b, base: stripParen(b.name), full: b.name.trim().toLowerCase() }))
    .filter((c) => c.base.length >= 2)
    .sort((a, b) => b.base.length - a.base.length);

  const contained = candidates.find(
    (c) => q.includes(c.full) || q.includes(c.base) || c.base.includes(qBase)
  );
  return contained?.brand;
}

export const EMPLOYEE_POSITIONS = [
  'ผู้จัดการ',
  'ผู้ช่วยผู้จัดการ',
  'ช่างเทคนิค',
  'CRO/CRM',
  'SA',
] as const;

export type EmployeePosition = (typeof EMPLOYEE_POSITIONS)[number];

export const POWERTRAIN_LABELS: Record<VehiclePowertrainType, string> = {
  ICE: 'รถน้ำมัน',
  HYBRID: 'รถไฮบริด',
  EV: 'รถไฟฟ้า',
};

export interface BrandCategoryFormState {
  enabledBrands: CarBrandItem[];
  enabledCategories: VehiclePowertrainType[];
  matchedBrand: CarBrandItem | undefined;
  allowedBrandCategories: VehiclePowertrainType[];
  resolvedPowertrain: VehiclePowertrainType;
}

/**
 * Filters enabled Supported Car Brands by powertrain category.
 */
export function getBrandsForPowertrain(
  brands: CarBrandItem[] | undefined,
  category?: VehiclePowertrainType | 'ALL'
): CarBrandItem[] {
  const enabled = (brands || []).filter((b) => b.enabled);
  if (!category || category === 'ALL') return enabled;
  return enabled.filter((b) => getBrandSupportedPowertrains(b).includes(category));
}

/**
 * Computes enabled categories & allowed brand categories from "Supported Car Brands"
 * so appointment & vehicle registration forms adapt dynamically to enabled categories.
 */
export function getBrandCategoryFormState(
  brands: CarBrandItem[] | undefined,
  selectedBrandName: string,
  requestedType?: VehiclePowertrainType
): BrandCategoryFormState {
  const enabledBrands = (brands || []).filter((b) => b.enabled);

  const categorySet = new Set<VehiclePowertrainType>();
  for (const b of enabledBrands) {
    for (const p of getBrandSupportedPowertrains(b)) {
      categorySet.add(p);
    }
  }
  const enabledCategories =
    categorySet.size > 0
      ? CANONICAL_POWERTRAIN_ORDER.filter((t) => categorySet.has(t))
      : (['EV'] as VehiclePowertrainType[]);

  const matchedBrand = findMatchingCarBrand(selectedBrandName, enabledBrands);
  const allowedBrandCategories = matchedBrand
    ? getBrandSupportedPowertrains(matchedBrand)
    : enabledCategories;

  const resolvedPowertrain: VehiclePowertrainType =
    requestedType && allowedBrandCategories.includes(requestedType)
      ? requestedType
      : allowedBrandCategories[0] || enabledCategories[0] || 'EV';

  return {
    enabledBrands,
    enabledCategories,
    matchedBrand,
    allowedBrandCategories,
    resolvedPowertrain,
  };
}

/**
 * Infers the VehiclePowertrainType for an existing Vehicle record, respecting explicit vehicleType
 * or falling back to brand configuration + battery telemetry.
 */
export function inferVehiclePowertrain(
  vehicle: Partial<Vehicle>,
  brands?: CarBrandItem[]
): VehiclePowertrainType {
  if (vehicle.vehicleType) {
    return vehicle.vehicleType;
  }
  const matched =
    brands && brands.length > 0 && vehicle.brand
      ? findMatchingCarBrand(vehicle.brand, brands)
      : undefined;
  if (matched) {
    const allowed = getBrandSupportedPowertrains(matched);
    if (allowed.length === 1) return allowed[0];
    if (allowed.includes('HYBRID') && (vehicle.batteryCapacityKWh || 0) > 0 && (vehicle.batteryCapacityKWh || 0) < 25) {
      return 'HYBRID';
    }
    if (allowed.includes('ICE')) return 'ICE';
    return allowed[0];
  }
  if (vehicle.batteryCapacityKWh === 0 && vehicle.batterySohPercent === 0) {
    return 'ICE';
  }
  return 'EV';
}

export type TimelineStepState = 'completed' | 'current' | 'upcoming' | 'terminal_error';

export interface LifecycleStep<T extends string = string> {
  id: T;
  label: string;
  shortLabel: string;
  state: TimelineStepState;
  stepNumber: number;
}

export interface ServiceLifecycleTimelineResult<T extends string = string> {
  steps: LifecycleStep<T>[];
  progressPercent: number;
  isTerminalError: boolean;
  currentStepIndex: number;
  totalSteps: number;
  currentStepLabel: string;
  summaryText: string;
}

const MAINTENANCE_ORDER_LINEAR_STEPS: Array<{
  id: Exclude<MaintenanceOrder['status'], 'cancelled'>;
  label: string;
  shortLabel: string;
}> = [
  { id: 'open', label: 'เปิดใบซ่อมบำรุง', shortLabel: 'เปิดใบงาน' },
  { id: 'in_progress', label: 'กำลังตรวจเช็ค/ซ่อม', shortLabel: 'กำลังซ่อม' },
  { id: 'completed', label: 'ซ่อมบำรุงเสร็จสิ้น', shortLabel: 'เสร็จสิ้น' },
];

export function getMaintenanceOrderTimeline(
  status: MaintenanceOrder['status']
): ServiceLifecycleTimelineResult<MaintenanceOrder['status']> {
  if (status === 'cancelled') {
    const steps: LifecycleStep<MaintenanceOrder['status']>[] = [
      {
        id: 'open',
        label: 'เปิดใบซ่อมบำรุง',
        shortLabel: 'เปิดใบงาน',
        state: 'completed',
        stepNumber: 1,
      },
      {
        id: 'cancelled',
        label: 'ยกเลิกใบงาน',
        shortLabel: 'ยกเลิก',
        state: 'terminal_error',
        stepNumber: 2,
      },
    ];
    return {
      steps,
      progressPercent: 100,
      isTerminalError: true,
      currentStepIndex: 1,
      totalSteps: steps.length,
      currentStepLabel: 'ยกเลิกใบงาน',
      summaryText: 'ยกเลิก',
    };
  }

  const activeIdx = Math.max(
    0,
    MAINTENANCE_ORDER_LINEAR_STEPS.findIndex((s) => s.id === status)
  );
  const totalSteps = MAINTENANCE_ORDER_LINEAR_STEPS.length;
  const isAllComplete = status === 'completed';

  const steps: LifecycleStep<MaintenanceOrder['status']>[] = MAINTENANCE_ORDER_LINEAR_STEPS.map(
    (step, idx) => {
      let state: TimelineStepState = 'upcoming';
      if (isAllComplete || idx < activeIdx) {
        state = 'completed';
      } else if (idx === activeIdx) {
        state = 'current';
      }
      return {
        id: step.id,
        label: step.label,
        shortLabel: step.shortLabel,
        state,
        stepNumber: idx + 1,
      };
    }
  );

  const progressPercent = Math.round(((activeIdx + 1) / totalSteps) * 100);
  const currentStepLabel = MAINTENANCE_ORDER_LINEAR_STEPS[activeIdx].label;

  return {
    steps,
    progressPercent,
    isTerminalError: false,
    currentStepIndex: activeIdx,
    totalSteps,
    currentStepLabel,
    summaryText: `${activeIdx + 1}/${totalSteps}`,
  };
}

const PART_CLAIM_LINEAR_STEPS: Array<{
  id: Exclude<PartClaimRecord['status'], 'rejected'>;
  label: string;
  shortLabel: string;
}> = [
  { id: 'draft', label: 'ร่างเอกสาร', shortLabel: 'ร่าง' },
  { id: 'submitted', label: 'ยื่นเรื่องเคลม', shortLabel: 'ยื่นเคลม' },
  { id: 'approved', label: 'อนุมัติเคลม', shortLabel: 'อนุมัติ' },
  { id: 'parts_arrived', label: 'อะไหล่มาถึง', shortLabel: 'อะไหล่ถึง' },
  { id: 'completed', label: 'เปลี่ยนเคลมเสร็จสิ้น', shortLabel: 'เสร็จสิ้น' },
];

export function getPartClaimTimeline(
  status: PartClaimRecord['status']
): ServiceLifecycleTimelineResult<PartClaimRecord['status']> {
  if (status === 'rejected') {
    const steps: LifecycleStep<PartClaimRecord['status']>[] = [
      {
        id: 'draft',
        label: 'ร่างเอกสาร',
        shortLabel: 'ร่าง',
        state: 'completed',
        stepNumber: 1,
      },
      {
        id: 'submitted',
        label: 'ยื่นเรื่องเคลม',
        shortLabel: 'ยื่นเคลม',
        state: 'completed',
        stepNumber: 2,
      },
      {
        id: 'rejected',
        label: 'ไม่อนุมัติเคลม',
        shortLabel: 'ไม่อนุมัติ',
        state: 'terminal_error',
        stepNumber: 3,
      },
    ];
    return {
      steps,
      progressPercent: 100,
      isTerminalError: true,
      currentStepIndex: 2,
      totalSteps: steps.length,
      currentStepLabel: 'ไม่อนุมัติเคลม',
      summaryText: 'ไม่อนุมัติ',
    };
  }

  const activeIdx = Math.max(
    0,
    PART_CLAIM_LINEAR_STEPS.findIndex((s) => s.id === status)
  );
  const totalSteps = PART_CLAIM_LINEAR_STEPS.length;
  const isAllComplete = status === 'completed';

  const steps: LifecycleStep<PartClaimRecord['status']>[] = PART_CLAIM_LINEAR_STEPS.map(
    (step, idx) => {
      let state: TimelineStepState = 'upcoming';
      if (isAllComplete || idx < activeIdx) {
        state = 'completed';
      } else if (idx === activeIdx) {
        state = 'current';
      }
      return {
        id: step.id,
        label: step.label,
        shortLabel: step.shortLabel,
        state,
        stepNumber: idx + 1,
      };
    }
  );

  const progressPercent = Math.round(((activeIdx + 1) / totalSteps) * 100);
  const currentStepLabel = PART_CLAIM_LINEAR_STEPS[activeIdx].label;

  return {
    steps,
    progressPercent,
    isTerminalError: false,
    currentStepIndex: activeIdx,
    totalSteps,
    currentStepLabel,
    summaryText: `${activeIdx + 1}/${totalSteps}`,
  };
}

export type StatusBadgeTone = 'blue' | 'amber' | 'purple' | 'emerald' | 'rose' | 'cyan' | 'slate';

export interface StatusBadgeMeta {
  label: string;
  tone: StatusBadgeTone;
  isAnimated: boolean;
  animationClass: string;
  className: string;
  calendarCellClassName: string;
  selectAccentClassName: string;
}

const BADGE_BASE_CLASSES =
  'transition-[background-color,border-color,color,box-shadow] duration-300 ease-out whitespace-nowrap shrink-0';

export function getAppointmentStatusBadgeMeta(status: Appointment['status']): StatusBadgeMeta {
  switch (status) {
    case 'scheduled':
      return {
        label: 'นัดหมายล่วงหน้า',
        tone: 'blue',
        isAnimated: false,
        animationClass: '',
        className: `${BADGE_BASE_CLASSES} bg-blue-500/15 text-blue-400 border-blue-500/30`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-blue-500/10 border-blue-500/25 text-blue-300`,
        selectAccentClassName: 'text-blue-300 border-blue-500/30',
      };
    case 'checked_in':
      return {
        label: 'เช็คอินแล้ว',
        tone: 'amber',
        isAnimated: true,
        animationClass: 'status-badge-pulse-amber',
        className: `${BADGE_BASE_CLASSES} bg-amber-500/15 text-amber-400 border-amber-500/30 status-badge-pulse-amber`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-amber-500/15 border-amber-500/30 text-amber-300 status-badge-pulse-amber`,
        selectAccentClassName: 'text-amber-300 border-amber-500/35',
      };
    case 'in_progress':
      return {
        label: 'กำลังดำเนินการ',
        tone: 'purple',
        isAnimated: true,
        animationClass: 'status-badge-pulse-purple',
        className: `${BADGE_BASE_CLASSES} bg-purple-500/15 text-purple-400 border-purple-500/30 status-badge-pulse-purple`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-purple-500/15 border-purple-500/30 text-purple-300 status-badge-pulse-purple`,
        selectAccentClassName: 'text-purple-300 border-purple-500/35',
      };
    case 'completed':
      return {
        label: 'เสร็จสิ้น',
        tone: 'emerald',
        isAnimated: false,
        animationClass: '',
        className: `${BADGE_BASE_CLASSES} bg-emerald-500/15 text-emerald-400 border-emerald-500/30`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-emerald-500/10 border-emerald-500/25 text-emerald-300`,
        selectAccentClassName: 'text-emerald-300 border-emerald-500/30',
      };
    case 'cancelled':
      return {
        label: 'ยกเลิก',
        tone: 'rose',
        isAnimated: false,
        animationClass: '',
        className: `${BADGE_BASE_CLASSES} bg-rose-500/15 text-rose-400 border-rose-500/30`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-rose-500/10 border-rose-500/25 text-rose-300`,
        selectAccentClassName: 'text-rose-300 border-rose-500/30',
      };
  }
}

export function getDiagnosisJobStatusBadgeMeta(status: IssueDiagnosisJob['status']): StatusBadgeMeta {
  switch (status) {
    case 'pending':
      return {
        label: 'รอดำเนินการ',
        tone: 'slate',
        isAnimated: false,
        animationClass: '',
        className: `${BADGE_BASE_CLASSES} bg-slate-500/15 text-slate-300 border-slate-500/30`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-slate-500/15 text-slate-300 border-slate-500/30`,
        selectAccentClassName: 'text-slate-200 border-slate-700',
      };
    case 'diagnosing':
      return {
        label: 'กำลังวินิจฉัย/สแกน DTC',
        tone: 'amber',
        isAnimated: true,
        animationClass: 'status-badge-pulse-amber',
        className: `${BADGE_BASE_CLASSES} bg-amber-500/15 text-amber-400 border-amber-500/30 status-badge-pulse-amber`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-amber-500/15 text-amber-400 border-amber-500/30 status-badge-pulse-amber`,
        selectAccentClassName: 'text-amber-300 border-amber-500/35',
      };
    case 'waiting_parts':
      return {
        label: 'รออะไหล่',
        tone: 'rose',
        isAnimated: true,
        animationClass: 'status-badge-pulse-rose',
        className: `${BADGE_BASE_CLASSES} bg-rose-500/15 text-rose-400 border-rose-500/30 status-badge-pulse-rose`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-rose-500/15 text-rose-400 border-rose-500/30 status-badge-pulse-rose`,
        selectAccentClassName: 'text-rose-300 border-rose-500/35',
      };
    case 'testing':
      return {
        label: 'ทดสอบระบบหลังซ่อม',
        tone: 'cyan',
        isAnimated: true,
        animationClass: 'status-badge-pulse-cyan',
        className: `${BADGE_BASE_CLASSES} bg-cyan-500/15 text-cyan-400 border-cyan-500/30 status-badge-pulse-cyan`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-cyan-500/15 text-cyan-400 border-cyan-500/30 status-badge-pulse-cyan`,
        selectAccentClassName: 'text-cyan-300 border-cyan-500/35',
      };
    case 'completed':
      return {
        label: 'ซ่อมเสร็จสิ้น',
        tone: 'emerald',
        isAnimated: false,
        animationClass: '',
        className: `${BADGE_BASE_CLASSES} bg-emerald-500/15 text-emerald-400 border-emerald-500/30`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-emerald-500/15 text-emerald-400 border-emerald-500/30`,
        selectAccentClassName: 'text-emerald-300 border-emerald-500/30',
      };
  }
}

// ============================================================================
// 1. Parts Inventory Monthly Usage Trend (Recharts Analytics)
// ============================================================================

const THAI_MONTH_ABBR = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

export interface MonthlyPartUsagePoint {
  monthKey: string; // YYYY-MM
  label: string; // e.g. "พ.ย. 69"
  unitsUsed: number;
  usageValue: number;
  transactionsCount: number;
  topPartName: string;
}

export interface MonthlyPartUsageTrendResult {
  series: MonthlyPartUsagePoint[];
  totalUnitsUsed: number;
  totalUsageValue: number;
  totalTransactions: number;
  peakMonthLabel: string;
  peakMonthUnits: number;
  topUsedPartLabel: string;
  momChangePct: number | null;
}

export function calculateMonthlyPartUsageTrend(params: {
  vehicleRecords?: VehicleMaintenanceRecord[];
  maintenanceOrders?: MaintenanceOrder[];
  jobs?: IssueDiagnosisJob[];
  partUsageMovements?: PartUsageMovement[];
  partsInventory?: PartInventoryItem[];
  monthsCount?: number;
  referenceDate?: Date;
  brandFilter?: string;
  vehicleTypeFilter?: VehiclePowertrainType | 'ALL';
}): MonthlyPartUsageTrendResult {
  const {
    vehicleRecords = [],
    maintenanceOrders = [],
    jobs = [],
    partUsageMovements = [],
    partsInventory = [],
    monthsCount = 6,
    referenceDate = new Date(),
    brandFilter = 'ALL',
    vehicleTypeFilter = 'ALL',
  } = params;

  const normalizedBrandFilter = brandFilter.trim().toLowerCase();
  const hasBrandFilter = normalizedBrandFilter !== '' && normalizedBrandFilter !== 'all';

  const matchesPartFilter = (opts: {
    partId?: string;
    partNumber?: string;
    partName?: string;
    brandHint?: string;
  }): boolean => {
    const invItem = partsInventory.find(
      (p) =>
        (opts.partId && p.id === opts.partId) ||
        (opts.partNumber &&
          p.partNumber.trim().toLowerCase() === opts.partNumber.trim().toLowerCase()) ||
        (opts.partName &&
          p.name.trim().toLowerCase() === opts.partName.trim().toLowerCase())
    );

    if (vehicleTypeFilter !== 'ALL') {
      if (invItem && invItem.vehicleType !== 'ALL' && invItem.vehicleType !== vehicleTypeFilter) {
        return false;
      }
    }

    if (hasBrandFilter) {
      const candidateBrand = (opts.brandHint || invItem?.brand || opts.partName || '').toLowerCase();
      const baseFilter = normalizedBrandFilter.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
      if (
        !candidateBrand.includes(normalizedBrandFilter) &&
        (!baseFilter || !candidateBrand.includes(baseFilter))
      ) {
        return false;
      }
    }

    return true;
  };

  // Build ordered month buckets ending at referenceDate
  const buckets: Array<{
    monthKey: string;
    label: string;
    unitsUsed: number;
    usageValue: number;
    transactionsCount: number;
    partCounts: Record<string, number>;
  }> = [];
  const bucketMap = new Map<string, (typeof buckets)[number]>();

  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth();

  for (let offset = monthsCount - 1; offset >= 0; offset--) {
    const d = new Date(refYear, refMonth - offset, 1);
    const y = d.getFullYear();
    const m = d.getMonth();
    const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
    const thaiYearShort = String(y + 543).slice(-2);
    const bucket = {
      monthKey,
      label: `${THAI_MONTH_ABBR[m]} ${thaiYearShort}`,
      unitsUsed: 0,
      usageValue: 0,
      transactionsCount: 0,
      partCounts: {} as Record<string, number>,
    };
    buckets.push(bucket);
    bucketMap.set(monthKey, bucket);
  }

  const globalPartCounts: Record<string, number> = {};

  const recordUsage = (dateStr: string | undefined, partLabel: string, qty: number, value: number) => {
    if (!dateStr || !/^\d{4}-\d{2}/.test(dateStr)) return;
    const key = dateStr.slice(0, 7);
    const bucket = bucketMap.get(key);
    if (!bucket) return;
    const safeQty = Math.max(0, Number(qty) || 0);
    const safeVal = Math.max(0, Number(value) || 0);
    if (safeQty === 0) return;

    bucket.unitsUsed += safeQty;
    bucket.usageValue += safeVal;
    bucket.transactionsCount += 1;
    const cleanLabel = partLabel.trim() || 'อะไหล่ทั่วไป';
    bucket.partCounts[cleanLabel] = (bucket.partCounts[cleanLabel] || 0) + safeQty;
    globalPartCounts[cleanLabel] = (globalPartCounts[cleanLabel] || 0) + safeQty;
  };

  // 1. Vehicle Maintenance Part Replacement Records
  for (const rec of vehicleRecords) {
    if (rec.recordType !== 'part_replacement') continue;
    if (
      !matchesPartFilter({
        partNumber: rec.partNumber,
        partName: rec.title,
      })
    ) {
      continue;
    }
    recordUsage(rec.date, rec.title, rec.qty || 1, rec.cost || 0);
  }

  // 2. Maintenance Orders (itemType === 'part', non-cancelled)
  for (const ord of maintenanceOrders) {
    if (ord.status === 'cancelled') continue;
    for (const it of ord.items || []) {
      if (it.itemType !== 'part') continue;
      if (
        !matchesPartFilter({
          partId: it.partId,
          partNumber: it.partNumber,
          partName: it.description,
          brandHint: ord.brand,
        })
      ) {
        continue;
      }
      recordUsage(
        ord.orderDate,
        it.description,
        it.qty || 1,
        (it.qty || 1) * (it.unitPrice || 0)
      );
    }
  }

  // 3. Issue Diagnosis Jobs (partsReplaced)
  for (const job of jobs) {
    for (const p of job.partsReplaced || []) {
      if (
        !matchesPartFilter({
          partName: p.name,
          brandHint: job.carModel,
        })
      ) {
        continue;
      }
      recordUsage(
        job.completedAt || job.createdAt,
        p.name,
        p.qty || 1,
        (p.qty || 1) * (p.unitPrice || 0)
      );
    }
  }

  // 4. Direct Stock-out / Technician Issue Movements
  for (const mv of partUsageMovements) {
    if (
      !matchesPartFilter({
        partId: mv.partId,
        partNumber: mv.partNumber,
        partName: mv.partName,
        brandHint: mv.brand,
      })
    ) {
      continue;
    }
    recordUsage(
      mv.date,
      mv.partName,
      mv.qty || 1,
      (mv.qty || 1) * (mv.unitPrice || mv.unitCost || 0)
    );
  }

  const series: MonthlyPartUsagePoint[] = buckets.map((b) => {
    const topEntry = Object.entries(b.partCounts).sort((a, c) => c[1] - a[1])[0];
    return {
      monthKey: b.monthKey,
      label: b.label,
      unitsUsed: b.unitsUsed,
      usageValue: Math.round(b.usageValue),
      transactionsCount: b.transactionsCount,
      topPartName: topEntry ? topEntry[0] : '-',
    };
  });

  const totalUnitsUsed = series.reduce((sum, s) => sum + s.unitsUsed, 0);
  const totalUsageValue = series.reduce((sum, s) => sum + s.usageValue, 0);
  const totalTransactions = series.reduce((sum, s) => sum + s.transactionsCount, 0);

  const peakBucket = series.reduce<MonthlyPartUsagePoint | null>(
    (best, curr) => (!best || curr.unitsUsed > best.unitsUsed ? curr : best),
    null
  );

  const topGlobalEntry = Object.entries(globalPartCounts).sort((a, b) => b[1] - a[1])[0];

  let momChangePct: number | null = null;
  if (series.length >= 2) {
    const prev = series[series.length - 2].unitsUsed;
    const curr = series[series.length - 1].unitsUsed;
    if (prev > 0) {
      momChangePct = Math.round(((curr - prev) / prev) * 1000) / 10;
    } else if (curr > 0) {
      momChangePct = 100;
    } else {
      momChangePct = 0;
    }
  }

  return {
    series,
    totalUnitsUsed,
    totalUsageValue,
    totalTransactions,
    peakMonthLabel: peakBucket && peakBucket.unitsUsed > 0 ? peakBucket.label : '-',
    peakMonthUnits: peakBucket?.unitsUsed || 0,
    topUsedPartLabel: topGlobalEntry ? `${topGlobalEntry[0]} (${topGlobalEntry[1]})` : '-',
    momChangePct,
  };
}

// ============================================================================
// 2. Appointment Status History Helpers
// ============================================================================

export function getAppointmentStatusHistory(
  appointment: Appointment
): AppointmentStatusHistoryEntry[] {
  if (appointment.statusHistory && appointment.statusHistory.length > 0) {
    return [...appointment.statusHistory];
  }
  return [
    {
      id: `hist-init-${appointment.id}`,
      toStatus: appointment.status,
      changedAt: appointment.updatedAt || appointment.createdAt || new Date().toISOString(),
      changedByName: appointment.technicianName || 'เจ้าหน้าที่ศูนย์บริการ',
      note: 'บันทึกนัดหมายเข้าระบบ',
    },
  ];
}

export function appendAppointmentStatusHistory(
  appointment: Appointment,
  nextStatus: Appointment['status'],
  actor: { id?: string; name: string; role?: Role },
  note?: string,
  changedAtIso: string = new Date().toISOString()
): Appointment {
  const existingHistory = getAppointmentStatusHistory(appointment);
  if (appointment.status === nextStatus && !note) {
    return {
      ...appointment,
      statusHistory: existingHistory,
    };
  }

  const newEntry: AppointmentStatusHistoryEntry = {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fromStatus: appointment.status,
    toStatus: nextStatus,
    changedAt: changedAtIso,
    changedByUserId: actor.id,
    changedByName: actor.name,
    changedByRole: actor.role,
    note: note?.trim() || undefined,
  };

  return {
    ...appointment,
    status: nextStatus,
    updatedAt: changedAtIso,
    statusHistory: [...existingHistory, newEntry],
  };
}

// ============================================================================
// 3. Full Technician Maintenance Job Status System
// ============================================================================

export const TECH_SERVICE_BAYS = [
  'Bay 1 (EV High-Voltage)',
  'Bay 2 (EV / Hybrid Lift)',
  'Bay 3 (ICE & Chassis)',
  'Bay 4 (Detailing & QC)',
] as const;

export const TECHNICIAN_JOB_WORKFLOW_STEPS: Array<{
  id: TechnicianJobStatus;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  { id: 'queued', label: 'รอรับเข้าช่องซ่อม', shortLabel: 'รอคิว', description: 'รถเช็คอินแล้ว รอเข้าช่องซ่อม' },
  { id: 'inspecting', label: 'กำลังตรวจเช็ค', shortLabel: 'ตรวจเช็ค', description: 'ช่างกำลังตรวจสอบสภาพและสแกนระบบ' },
  { id: 'waiting_parts', label: 'รอเบิก/รออะไหล่', shortLabel: 'รออะไหล่', description: 'รอจัดส่งหรือเบิกอะไหล่จากคลัง' },
  { id: 'repairing', label: 'กำลังซ่อมบำรุง', shortLabel: 'กำลังซ่อม', description: 'ช่างกำลังดำเนินการซ่อม/เปลี่ยนอะไหล่' },
  { id: 'qc_testing', label: 'ทดสอบคุณภาพ QC', shortLabel: 'ทดสอบ QC', description: 'ตรวจสอบความปลอดภัยและทดลองขับ' },
  { id: 'ready_for_pickup', label: 'พร้อมส่งมอบลูกค้า', shortLabel: 'พร้อมส่งมอบ', description: 'งานซ่อมผ่าน QC พร้อมส่งมอบรถ' },
  { id: 'completed', label: 'ส่งมอบเรียบร้อย', shortLabel: 'เสร็จสิ้น', description: 'ลูกค้าตรวจรับรถและปิดใบงานแล้ว' },
];

export const TECHNICIAN_JOB_STATUS_LABELS: Record<TechnicianJobStatus, string> = {
  queued: 'รอรับเข้าช่องซ่อม',
  inspecting: 'กำลังตรวจเช็ค',
  waiting_parts: 'รอเบิก/รออะไหล่',
  repairing: 'กำลังซ่อมบำรุง',
  qc_testing: 'ทดสอบคุณภาพ QC',
  ready_for_pickup: 'พร้อมส่งมอบลูกค้า',
  completed: 'ส่งมอบเรียบร้อย',
  on_hold: 'พักงานชั่วคราว',
};

export const TECHNICIAN_SERVICE_CATEGORY_LABELS: Record<TechnicianServiceCategory, string> = {
  periodic_maintenance: 'เช็คระยะตามรอบ (PM)',
  ev_hv_repair: 'ระบบไฟฟ้าแรงดันสูง / แบต HV',
  diagnostic_repair: 'ตรวจวิเคราะห์ & ซ่อมอาการเสีย',
  body_detailing: 'ดูแลสีรถ / ล้างแอร์ / เคลือบแก้ว',
  warranty_claim: 'งานเคลมอะไหล่รับประกัน',
};

export function getTechnicianJobStatusBadgeMeta(status: TechnicianJobStatus): StatusBadgeMeta {
  switch (status) {
    case 'queued':
      return {
        label: TECHNICIAN_JOB_STATUS_LABELS.queued,
        tone: 'slate',
        isAnimated: false,
        animationClass: '',
        className: `${BADGE_BASE_CLASSES} bg-slate-500/15 text-slate-300 border-slate-500/30`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-slate-500/15 text-slate-300 border-slate-500/30`,
        selectAccentClassName: 'text-slate-200 border-slate-700',
      };
    case 'inspecting':
      return {
        label: TECHNICIAN_JOB_STATUS_LABELS.inspecting,
        tone: 'amber',
        isAnimated: true,
        animationClass: 'status-badge-pulse-amber',
        className: `${BADGE_BASE_CLASSES} bg-amber-500/15 text-amber-300 border-amber-500/30 status-badge-pulse-amber`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-amber-500/15 text-amber-300 border-amber-500/30 status-badge-pulse-amber`,
        selectAccentClassName: 'text-amber-300 border-amber-500/35',
      };
    case 'waiting_parts':
      return {
        label: TECHNICIAN_JOB_STATUS_LABELS.waiting_parts,
        tone: 'rose',
        isAnimated: true,
        animationClass: 'status-badge-pulse-rose',
        className: `${BADGE_BASE_CLASSES} bg-rose-500/15 text-rose-300 border-rose-500/30 status-badge-pulse-rose`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-rose-500/15 text-rose-300 border-rose-500/30 status-badge-pulse-rose`,
        selectAccentClassName: 'text-rose-300 border-rose-500/35',
      };
    case 'repairing':
      return {
        label: TECHNICIAN_JOB_STATUS_LABELS.repairing,
        tone: 'purple',
        isAnimated: true,
        animationClass: 'status-badge-pulse-purple',
        className: `${BADGE_BASE_CLASSES} bg-purple-500/15 text-purple-300 border-purple-500/30 status-badge-pulse-purple`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-purple-500/15 text-purple-300 border-purple-500/30 status-badge-pulse-purple`,
        selectAccentClassName: 'text-purple-300 border-purple-500/35',
      };
    case 'qc_testing':
      return {
        label: TECHNICIAN_JOB_STATUS_LABELS.qc_testing,
        tone: 'cyan',
        isAnimated: true,
        animationClass: 'status-badge-pulse-cyan',
        className: `${BADGE_BASE_CLASSES} bg-cyan-500/15 text-cyan-300 border-cyan-500/30 status-badge-pulse-cyan`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-cyan-500/15 text-cyan-300 border-cyan-500/30 status-badge-pulse-cyan`,
        selectAccentClassName: 'text-cyan-300 border-cyan-500/35',
      };
    case 'ready_for_pickup':
      return {
        label: TECHNICIAN_JOB_STATUS_LABELS.ready_for_pickup,
        tone: 'blue',
        isAnimated: false,
        animationClass: '',
        className: `${BADGE_BASE_CLASSES} bg-blue-500/15 text-blue-300 border-blue-500/30`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-blue-500/15 text-blue-300 border-blue-500/30`,
        selectAccentClassName: 'text-blue-300 border-blue-500/35',
      };
    case 'completed':
      return {
        label: TECHNICIAN_JOB_STATUS_LABELS.completed,
        tone: 'emerald',
        isAnimated: false,
        animationClass: '',
        className: `${BADGE_BASE_CLASSES} bg-emerald-500/15 text-emerald-300 border-emerald-500/30`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-emerald-500/15 text-emerald-300 border-emerald-500/30`,
        selectAccentClassName: 'text-emerald-300 border-emerald-500/35',
      };
    case 'on_hold':
      return {
        label: TECHNICIAN_JOB_STATUS_LABELS.on_hold,
        tone: 'amber',
        isAnimated: false,
        animationClass: '',
        className: `${BADGE_BASE_CLASSES} bg-amber-500/15 text-amber-300 border-amber-500/30`,
        calendarCellClassName: `${BADGE_BASE_CLASSES} bg-amber-500/15 text-amber-300 border-amber-500/30`,
        selectAccentClassName: 'text-amber-300 border-amber-500/35',
      };
  }
}

export function getNextTechnicianJobStatus(
  status: TechnicianJobStatus
): TechnicianJobStatus | null {
  switch (status) {
    case 'queued':
      return 'inspecting';
    case 'inspecting':
      return 'repairing';
    case 'waiting_parts':
      return 'repairing';
    case 'on_hold':
      return 'repairing';
    case 'repairing':
      return 'qc_testing';
    case 'qc_testing':
      return 'ready_for_pickup';
    case 'ready_for_pickup':
      return 'completed';
    case 'completed':
      return null;
  }
}

export function getDefaultTasksForServiceCategory(
  category: TechnicianServiceCategory,
  vehicleType: VehiclePowertrainType
): TechnicianTaskStep[] {
  const mk = (idx: number, title: string): TechnicianTaskStep => ({
    id: `task-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    title,
    done: false,
  });

  if (category === 'ev_hv_repair') {
    return [
      mk(1, 'ตัดระบบไฟฟ้าแรงดันสูง (HV Isolation & Lockout/Tagout)'),
      mk(2, 'สแกนค่า BMS Cell Balance & Insulation Resistance'),
      mk(3, 'ดำเนินการซ่อมบำรุง/เปลี่ยนชิ้นส่วนระบบแรงดันสูง'),
      mk(4, 'ทดสอบอัดประจุไฟ AC/DC และตรวจความเรียบร้อย (QC)'),
    ];
  }
  if (category === 'periodic_maintenance') {
    return [
      mk(1, vehicleType === 'EV' ? 'ตรวจเช็คแบตเตอรี่ HV SOH & พอร์ตชาร์จ' : 'ตรวจเช็คเครื่องยนต์ น้ำมันเครื่อง และสายพาน'),
      mk(2, 'ตรวจสอบระบบเบรก ช่วงล่าง และสลับยางตามระยะ'),
      mk(3, 'เปลี่ยนไส้กรองแอร์ / ของเหลวตามรอบกำหนด'),
      mk(4, 'รีเซ็ตหน้าจอแจ้งเตือนระยะและทดสอบขับ (QC)'),
    ];
  }
  if (category === 'warranty_claim') {
    return [
      mk(1, 'บันทึกภาพและหมายเลข S/N อะไหล่เดิมก่อนถอด'),
      mk(2, 'ถอดเปลี่ยนอะไหล่ชุดเคลมใหม่ตามมาตรฐานโรงงาน'),
      mk(3, 'ทดสอบการทำงานและการ Calibrate ระบบหลังเปลี่ยน'),
      mk(4, 'ตรวจเช็คความเรียบร้อยพร้อมส่งมอบ (QC)'),
    ];
  }
  if (category === 'body_detailing') {
    return [
      mk(1, 'ตรวจเช็คสภาพผิวสี/ห้องโดยสารก่อนเริ่มงาน'),
      mk(2, 'ดำเนินการล้างทำความสะอาด/อบโอโซน/เคลือบป้องกัน'),
      mk(3, 'ตรวจสอบคุณภาพความเงางามและความสะอาดขั้นสุดท้าย'),
    ];
  }
  return [
    mk(1, 'สแกนรหัสข้อบกพร่อง OBD / วิเคราะห์อาการลูกค้าแจ้ง'),
    mk(2, 'ตรวจเช็คจุดบกพร่องเชิงลึกและแจ้งรายการอะไหล่'),
    mk(3, 'ดำเนินการซ่อมแก้ไขตามอาการที่พบ'),
    mk(4, 'ทดสอบขับจริงและยืนยันอาการหายขาด (QC)'),
  ];
}

export function calculateTechnicianJobProgress(job: TechnicianMaintenanceJob): {
  completedTasks: number;
  totalTasks: number;
  progressPercent: number;
} {
  if (job.status === 'completed') {
    return {
      completedTasks: job.tasks.length,
      totalTasks: job.tasks.length,
      progressPercent: 100,
    };
  }

  const totalTasks = job.tasks.length;
  const completedTasks = job.tasks.filter((t) => t.done).length;

  if (totalTasks > 0) {
    const taskPct = Math.round((completedTasks / totalTasks) * 100);
    return { completedTasks, totalTasks, progressPercent: taskPct };
  }

  const stageFallback: Record<TechnicianJobStatus, number> = {
    queued: 10,
    inspecting: 25,
    waiting_parts: 40,
    on_hold: 35,
    repairing: 65,
    qc_testing: 85,
    ready_for_pickup: 95,
    completed: 100,
  };
  return {
    completedTasks: 0,
    totalTasks: 0,
    progressPercent: stageFallback[job.status] ?? 0,
  };
}

export function transitionTechnicianJobStatus(
  job: TechnicianMaintenanceJob,
  nextStatus: TechnicianJobStatus,
  actor: { name: string; role?: Role },
  note?: string,
  options?: { qcPassed?: boolean; nowIso?: string }
): TechnicianMaintenanceJob {
  const nowIso = options?.nowIso || new Date().toISOString();
  const entry = {
    id: `th-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fromStatus: job.status,
    toStatus: nextStatus,
    changedAt: nowIso,
    changedByName: actor.name,
    changedByRole: actor.role,
    note: note?.trim() || undefined,
  };

  const shouldStart =
    !job.startedAt &&
    (nextStatus === 'inspecting' || nextStatus === 'repairing' || nextStatus === 'qc_testing');
  const shouldComplete = nextStatus === 'completed';

  return {
    ...job,
    status: nextStatus,
    startedAt: shouldStart ? nowIso : job.startedAt,
    completedAt: shouldComplete ? nowIso : nextStatus === 'ready_for_pickup' ? job.completedAt : undefined,
    qcInspectorName:
      nextStatus === 'ready_for_pickup' || nextStatus === 'completed'
        ? job.qcInspectorName || actor.name
        : job.qcInspectorName,
    qcPassed:
      options?.qcPassed !== undefined
        ? options.qcPassed
        : nextStatus === 'ready_for_pickup' || nextStatus === 'completed'
        ? true
        : job.qcPassed,
    statusHistory: [...(job.statusHistory || []), entry],
    updatedAt: nowIso,
  };
}

export function toggleTechnicianTaskStep(
  job: TechnicianMaintenanceJob,
  taskId: string,
  actorName: string,
  nowIso: string = new Date().toISOString()
): TechnicianMaintenanceJob {
  const tasks = job.tasks.map((t) => {
    if (t.id !== taskId) return t;
    const nextDone = !t.done;
    return {
      ...t,
      done: nextDone,
      completedBy: nextDone ? actorName : undefined,
      completedAt: nextDone ? nowIso : undefined,
    };
  });
  return {
    ...job,
    tasks,
    updatedAt: nowIso,
  };
}

export interface TechnicianWorkloadItem {
  technicianName: string;
  totalJobs: number;
  activeJobs: number;
  completedJobs: number;
  waitingPartsJobs: number;
  avgProgress: number;
}

export function calculateTechnicianWorkshopSummary(jobs: TechnicianMaintenanceJob[]): {
  total: number;
  queued: number;
  inProgress: number;
  waitingOrHold: number;
  qcOrReady: number;
  completed: number;
  bayOccupancy: Record<string, TechnicianMaintenanceJob | null>;
  technicianWorkloads: TechnicianWorkloadItem[];
} {
  const queued = jobs.filter((j) => j.status === 'queued').length;
  const inProgress = jobs.filter((j) => j.status === 'inspecting' || j.status === 'repairing').length;
  const waitingOrHold = jobs.filter((j) => j.status === 'waiting_parts' || j.status === 'on_hold').length;
  const qcOrReady = jobs.filter((j) => j.status === 'qc_testing' || j.status === 'ready_for_pickup').length;
  const completed = jobs.filter((j) => j.status === 'completed').length;

  const bayOccupancy: Record<string, TechnicianMaintenanceJob | null> = {};
  for (const bay of TECH_SERVICE_BAYS) {
    bayOccupancy[bay] =
      jobs.find(
        (j) =>
          j.bayCode === bay &&
          j.status !== 'completed' &&
          j.status !== 'queued' &&
          j.status !== 'ready_for_pickup'
      ) || null;
  }

  const techMap = new Map<string, TechnicianMaintenanceJob[]>();
  for (const j of jobs) {
    const key = j.assignedTechnicianName || 'ไม่ระบุช่าง';
    const arr = techMap.get(key) || [];
    arr.push(j);
    techMap.set(key, arr);
  }

  const technicianWorkloads: TechnicianWorkloadItem[] = Array.from(techMap.entries())
    .map(([technicianName, list]) => {
      const completedJobs = list.filter((j) => j.status === 'completed').length;
      const waitingPartsJobs = list.filter((j) => j.status === 'waiting_parts').length;
      const activeJobs = list.filter((j) => j.status !== 'completed').length;
      const totalPct = list.reduce(
        (sum, j) => sum + calculateTechnicianJobProgress(j).progressPercent,
        0
      );
      return {
        technicianName,
        totalJobs: list.length,
        activeJobs,
        completedJobs,
        waitingPartsJobs,
        avgProgress: list.length > 0 ? Math.round(totalPct / list.length) : 0,
      };
    })
    .sort((a, b) => b.activeJobs - a.activeJobs || b.totalJobs - a.totalJobs);

  return {
    total: jobs.length,
    queued,
    inProgress,
    waitingOrHold,
    qcOrReady,
    completed,
    bayOccupancy,
    technicianWorkloads,
  };
}

// ============================================================================
// 4. CSAT & Feedback Linked with LINE OA Helpers
// ============================================================================

export function createLineCsatSurveyInvite(params: {
  licensePlate: string;
  customerName: string;
  phone: string;
  carModel: string;
  appointmentId?: string;
  sentBy: string;
  originUrl?: string;
  now?: Date;
}): LineCSATSurveyInvite {
  const now = params.now || new Date();
  const plateClean = normalizePlate(params.licensePlate).toUpperCase().slice(0, 6) || 'EV';
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  const token = `CSAT-${now.getFullYear()}-${plateClean}-${rand}`;
  const baseOrigin = params.originUrl || 'https://evprocare.app';
  const surveyUrl = `${baseOrigin.replace(/\/$/, '')}/?csat_survey=${encodeURIComponent(token)}`;

  return {
    id: `lcsat-${now.getTime()}-${rand.toLowerCase()}`,
    token,
    licensePlate: params.licensePlate.trim(),
    customerName: params.customerName.trim() || 'ลูกค้าศูนย์บริการ',
    phone: params.phone.trim() || '-',
    carModel: params.carModel.trim() || 'รถยนต์ลูกค้า',
    appointmentId: params.appointmentId,
    sentAt: now.toISOString(),
    sentBy: params.sentBy,
    status: 'sent',
    surveyUrl,
  };
}

export function formatLineCsatSurveyMessage(
  invite: LineCSATSurveyInvite,
  serviceCenterName: string = 'EV PRO Care Center',
  lineOfficialId: string = '@evprocare'
): { title: string; bodyText: string } {
  const title = `⭐ แบบสอบถามความพึงพอใจหลังรับบริการ (${invite.licensePlate})`;
  const bodyText = [
    `เรียน คุณ${invite.customerName}`,
    `ขอบคุณที่ไว้วางใจนำรถ ${invite.carModel} ทะเบียน ${invite.licensePlate} เข้ารับบริการที่ ${serviceCenterName}`,
    `ขอเชิญท่านร่วมให้คะแนนความพึงพอใจผ่าน LINE OA (${lineOfficialId}) เพื่อพัฒนาบริการของเรา:`,
    `🔗 ลิงก์แบบสอบถาม: ${invite.surveyUrl}`,
    `ใช้เวลาเพียง 30 วินาที ขอบพระคุณครับ`,
  ].join('\n');

  return { title, bodyText };
}

export function parseCsatSurveyQueryParam(search: string): string | null {
  if (!search) return null;
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const token = params.get('csat_survey');
  return token && token.trim().length > 0 ? token.trim() : null;
}

export function buildCsatRatingFromLineSubmission(params: {
  invite?: LineCSATSurveyInvite | null;
  licensePlate: string;
  customerName: string;
  phone: string;
  lineDisplayName?: string;
  scores: Record<string, number>;
  criteria: CSATCriterion[];
  comment: string;
  isComplaint: boolean;
  complaintCategory?: CSATRating['complaintCategory'];
  now?: Date;
}): CSATRating {
  const now = params.now || new Date();
  const activeIds = params.criteria.filter((c) => c.isActive).map((c) => c.id);
  const scoreValues =
    activeIds.length > 0
      ? activeIds.map((id) => Math.min(5, Math.max(1, Number(params.scores[id]) || 5)))
      : Object.values(params.scores).map((v) => Math.min(5, Math.max(1, Number(v) || 5)));

  const avg =
    scoreValues.length > 0
      ? Math.round((scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length) * 10) / 10
      : 5.0;

  return {
    id: `csat-line-${now.getTime()}`,
    appointmentId: params.invite?.appointmentId,
    licensePlate: (params.invite?.licensePlate || params.licensePlate).trim(),
    customerName: (params.invite?.customerName || params.customerName).trim() || 'ลูกค้า LINE OA',
    phone: (params.invite?.phone || params.phone).trim() || '-',
    ratingScores: params.scores,
    ratingServiceQuality: scoreValues[0] || 5,
    ratingTechnicianKnowledge: scoreValues[1] || 5,
    ratingSpeedAndTimeliness: scoreValues[2] || 5,
    ratingFacilityCleanliness: scoreValues[3] || 5,
    ratingStaffHospitality: scoreValues[4] || 5,
    averageRating: avg,
    comment: params.comment.trim(),
    isComplaint: params.isComplaint,
    complaintCategory: params.isComplaint ? params.complaintCategory || 'other' : undefined,
    complaintStatus: params.isComplaint ? 'pending' : undefined,
    source: 'line_oa',
    lineSurveyToken: params.invite?.token,
    lineDisplayName: params.lineDisplayName?.trim() || `${params.customerName.trim() || 'ลูกค้า'} (LINE)`,
    submittedViaLineAt: now.toISOString(),
    createdAt: now.toISOString().split('T')[0],
  };
}

// ============================================================================
// 5. Market Car Brand Models & Production Years Helpers
// ============================================================================

/**
 * Merges saved Supported Car Brands (from LocalStorage) with the market catalog
 * so existing user sessions automatically receive default market models & years
 * while preserving user enabled/disabled toggles, powertrains, and custom additions.
 */
export function mergeSupportedBrandsCatalog(
  savedBrands: CarBrandItem[] | undefined,
  catalogBrands: CarBrandItem[]
): CarBrandItem[] {
  if (!savedBrands || savedBrands.length === 0) {
    return catalogBrands.map((b) => ({
      ...b,
      models: b.models ? [...b.models] : [],
    }));
  }

  const catalogById = new Map<string, CarBrandItem>(catalogBrands.map((b) => [b.id, b]));

  const merged = savedBrands.map((saved) => {
    const matchedCatalog =
      catalogById.get(saved.id) || findMatchingCarBrand(saved.name, catalogBrands);
    if (!matchedCatalog) {
      return {
        ...saved,
        models: saved.models || [],
      };
    }

    const catalogModels = matchedCatalog.models || [];
    if (!saved.models || saved.models.length === 0) {
      return {
        ...saved,
        models: catalogModels.map((item) => ({ ...item })),
      };
    }

    const existingIds = new Set(saved.models.map((m) => m.id));
    const existingNames = new Set(saved.models.map((m) => m.name.trim().toLowerCase()));
    const missingCatalogModels = catalogModels.filter(
      (cm) => !existingIds.has(cm.id) && !existingNames.has(cm.name.trim().toLowerCase())
    );

    return {
      ...saved,
      models:
        missingCatalogModels.length > 0
          ? [...saved.models, ...missingCatalogModels]
          : saved.models,
    };
  });

  // Append any brand newly introduced in catalogBrands that does not exist yet
  const savedIds = new Set(savedBrands.map((b) => b.id));
  const missingBrands = catalogBrands.filter(
    (cb) => !savedIds.has(cb.id) && !findMatchingCarBrand(cb.name, savedBrands)
  );

  return missingBrands.length > 0 ? [...merged, ...missingBrands] : merged;
}

/**
 * Returns active models for a given brand name, optionally filtered by powertrain
 * (and always respecting the brand's configured supportedPowertrains unless includeDisabled=true).
 */
export function getModelsForBrand(
  brands: CarBrandItem[] | undefined,
  brandName: string,
  powertrainFilter?: VehiclePowertrainType | 'ALL',
  options?: { includeDisabledModels?: boolean; allowDisabledBrand?: boolean }
): CarBrandModelItem[] {
  if (!brands || brands.length === 0 || !brandName.trim()) return [];
  const pool = options?.allowDisabledBrand ? brands : brands.filter((b) => b.enabled);
  const matchedBrand = findMatchingCarBrand(brandName, pool);
  if (!matchedBrand || !matchedBrand.models) return [];

  const allowedPowertrains = getBrandSupportedPowertrains(matchedBrand);
  return matchedBrand.models.filter((m) => {
    if (!options?.includeDisabledModels && m.enabled === false) return false;
    if (powertrainFilter && powertrainFilter !== 'ALL') {
      return m.powertrain === powertrainFilter;
    }
    return allowedPowertrains.includes(m.powertrain) || matchedBrand.models!.length > 0;
  });
}

/**
 * Returns sorted (newest-first) production years covered by a selected brand + model,
 * or the full union of production years for the brand when no specific model is matched.
 */
export function getProductionYearsForModel(
  brands: CarBrandItem[] | undefined,
  brandName: string,
  modelName?: string,
  fallbackStart: number = 2012,
  fallbackEnd: number = 2026
): number[] {
  const models = getModelsForBrand(brands, brandName, 'ALL', {
    allowDisabledBrand: true,
  });

  const cleanModel = (modelName || '').trim().toLowerCase();
  let matchedModels = models;

  if (cleanModel && models.length > 0) {
    const exact = models.filter((m) => m.name.trim().toLowerCase() === cleanModel);
    if (exact.length > 0) {
      matchedModels = exact;
    } else {
      const partial = models.filter(
        (m) =>
          cleanModel.includes(m.name.trim().toLowerCase()) ||
          m.name.trim().toLowerCase().includes(cleanModel)
      );
      if (partial.length > 0) {
        matchedModels = partial;
      }
    }
  }

  if (matchedModels.length === 0) {
    const start = Math.min(fallbackStart, fallbackEnd);
    const end = Math.max(fallbackStart, fallbackEnd);
    const arr: number[] = [];
    for (let y = end; y >= start; y--) arr.push(y);
    return arr;
  }

  const yearSet = new Set<number>();
  for (const mdl of matchedModels) {
    const s = Math.max(1990, Math.min(mdl.yearFrom, mdl.yearTo));
    const e = Math.min(2035, Math.max(mdl.yearFrom, mdl.yearTo));
    for (let y = s; y <= e; y++) {
      yearSet.add(y);
    }
  }
  return Array.from(yearSet).sort((a, b) => b - a);
}

// ============================================================================
// 6. Part Usage Analysis & Procurement Reorder Optimization (Quarterly Recharts)
// ============================================================================

export interface QuarterRangeInfo {
  quarterKey: string; // e.g. "2026-Q4"
  year: number;
  quarter: 1 | 2 | 3 | 4;
  label: string; // e.g. "ไตรมาส 4/2569 (ต.ค.–ธ.ค. 2569)"
  shortLabel: string; // e.g. "Q4/2569"
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  elapsedMonths: number; // 1..3 elapsed months in quarter relative to reference date
}

export type PartUsageReorderStatus = 'critical' | 'reorder_soon' | 'optimal' | 'overstock';

export interface PartUsageProcurementRow {
  partId: string;
  partNumber: string;
  partName: string;
  brand: string;
  model: string;
  category: string;
  vehicleType: VehiclePowertrainType | 'ALL';
  unit: string;
  inInventory: boolean;
  consumedQty: number;
  consumedValue: number;
  transactionsCount: number;
  avgMonthlyUsage: number;
  stockQty: number;
  minStockAlert: number;
  costPrice: number;
  sellingPrice: number;
  supplier: string;
  location: string;
  recommendedMinLevel: number;
  targetMaxLevel: number;
  daysOfSupply: number;
  suggestedReorderQty: number;
  suggestedReorderCost: number;
  reorderStatus: PartUsageReorderStatus;
  needsMinAlertAdjustment: boolean;
  lastUsedDate?: string;
}

export interface PartUsageAnalysisSummary {
  totalUnitsConsumed: number;
  totalConsumedValue: number;
  activeConsumedSkus: number;
  totalTrackedSkus: number;
  criticalCount: number;
  reorderSoonCount: number;
  optimalCount: number;
  overstockCount: number;
  minAlertAdjustmentCount: number;
  totalSuggestedOrderQty: number;
  totalSuggestedOrderCost: number;
  topPartName: string;
  topPartQty: number;
}

export interface PartUsageAnalysisResult {
  quarter: QuarterRangeInfo;
  rows: PartUsageProcurementRow[];
  topConsumedChartData: Array<{
    partId: string;
    partNumber: string;
    partName: string;
    shortLabel: string;
    brand: string;
    consumedQty: number;
    stockQty: number;
    recommendedMinLevel: number;
    minStockAlert: number;
    consumedValue: number;
    avgMonthlyUsage: number;
    daysOfSupply: number;
    reorderStatus: PartUsageReorderStatus;
  }>;
  summary: PartUsageAnalysisSummary;
}

const QUARTER_THAI_SPAN: Record<1 | 2 | 3 | 4, string> = {
  1: 'ม.ค.–มี.ค.',
  2: 'เม.ย.–มิ.ย.',
  3: 'ก.ค.–ก.ย.',
  4: 'ต.ค.–ธ.ค.',
};

export function getQuarterInfoForDate(
  targetDate: Date = new Date(),
  referenceDate: Date = targetDate
): QuarterRangeInfo {
  const year = targetDate.getFullYear();
  const monthIdx = targetDate.getMonth(); // 0..11
  const quarter = (Math.floor(monthIdx / 3) + 1) as 1 | 2 | 3 | 4;
  const startMonth = (quarter - 1) * 3; // 0, 3, 6, 9
  const endMonth = startMonth + 2; // 2, 5, 8, 11
  const lastDay = new Date(year, endMonth + 1, 0).getDate();

  const startDate = `${year}-${String(startMonth + 1).padStart(2, '0')}-01`;
  const endDate = `${year}-${String(endMonth + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const thaiYear = year + 543;
  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth();
  const refQuarter = (Math.floor(refMonth / 3) + 1) as 1 | 2 | 3 | 4;

  let elapsedMonths = 3;
  if (year > refYear || (year === refYear && quarter > refQuarter)) {
    elapsedMonths = 1;
  } else if (year === refYear && quarter === refQuarter) {
    elapsedMonths = Math.max(1, (refMonth - startMonth) + 1);
  }

  return {
    quarterKey: `${year}-Q${quarter}`,
    year,
    quarter,
    label: `ไตรมาส ${quarter}/${thaiYear} (${QUARTER_THAI_SPAN[quarter]} ${thaiYear})`,
    shortLabel: `Q${quarter}/${thaiYear}`,
    startDate,
    endDate,
    elapsedMonths,
  };
}

export function getAvailableQuarters(
  referenceDate: Date = new Date(),
  count: number = 4
): QuarterRangeInfo[] {
  const list: QuarterRangeInfo[] = [];
  const refYear = referenceDate.getFullYear();
  const refQuarterStartMonth = Math.floor(referenceDate.getMonth() / 3) * 3;

  for (let i = 0; i < count; i++) {
    const d = new Date(refYear, refQuarterStartMonth - i * 3, 1);
    list.push(getQuarterInfoForDate(d, referenceDate));
  }
  return list;
}

export function calculateQuarterPartUsageAnalysis(params: {
  partsInventory?: PartInventoryItem[];
  vehicleRecords?: VehicleMaintenanceRecord[];
  maintenanceOrders?: MaintenanceOrder[];
  jobs?: IssueDiagnosisJob[];
  partUsageMovements?: PartUsageMovement[];
  referenceDate?: Date;
  quarterInfo?: QuarterRangeInfo;
  brandFilter?: string;
  vehicleTypeFilter?: VehiclePowertrainType | 'ALL';
  categoryFilter?: string;
  searchQuery?: string;
  topN?: number;
}): PartUsageAnalysisResult {
  const {
    partsInventory = [],
    vehicleRecords = [],
    maintenanceOrders = [],
    jobs = [],
    partUsageMovements = [],
    referenceDate = new Date(),
    quarterInfo = getQuarterInfoForDate(referenceDate, referenceDate),
    brandFilter = 'ALL',
    vehicleTypeFilter = 'ALL',
    categoryFilter = 'ALL',
    searchQuery = '',
    topN = 8,
  } = params;

  const isDateInQuarter = (dateStr?: string): string | null => {
    if (!dateStr) return null;
    const ymd = dateStr.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
    if (ymd < quarterInfo.startDate || ymd > quarterInfo.endDate) return null;
    return ymd;
  };

  interface UsageAcc {
    partId: string;
    partNumber: string;
    partName: string;
    brand: string;
    model: string;
    category: string;
    vehicleType: VehiclePowertrainType | 'ALL';
    unit: string;
    inInventory: boolean;
    consumedQty: number;
    consumedValue: number;
    transactionsCount: number;
    stockQty: number;
    minStockAlert: number;
    costPrice: number;
    sellingPrice: number;
    supplier: string;
    location: string;
    lastUsedDate?: string;
  }

  const accMap = new Map<string, UsageAcc>();

  const findInventoryMatch = (opts: {
    partId?: string;
    partNumber?: string;
    partName?: string;
  }): PartInventoryItem | undefined => {
    if (opts.partId) {
      const byId = partsInventory.find((p) => p.id === opts.partId);
      if (byId) return byId;
    }
    if (opts.partNumber) {
      const normNum = opts.partNumber.trim().toLowerCase();
      if (normNum) {
        const byNum = partsInventory.find((p) => p.partNumber.trim().toLowerCase() === normNum);
        if (byNum) return byNum;
      }
    }
    if (opts.partName) {
      const normName = opts.partName.trim().toLowerCase();
      if (normName) {
        const byName = partsInventory.find((p) => p.name.trim().toLowerCase() === normName);
        if (byName) return byName;
      }
    }
    return undefined;
  };

  // Seed all inventory items first so procurement sees slow/overstock items too
  for (const inv of partsInventory) {
    accMap.set(inv.id, {
      partId: inv.id,
      partNumber: inv.partNumber,
      partName: inv.name,
      brand: inv.brand,
      model: inv.model,
      category: inv.category,
      vehicleType: inv.vehicleType,
      unit: inv.unit,
      inInventory: true,
      consumedQty: 0,
      consumedValue: 0,
      transactionsCount: 0,
      stockQty: inv.stockQty,
      minStockAlert: inv.minStockAlert,
      costPrice: inv.costPrice,
      sellingPrice: inv.sellingPrice,
      supplier: inv.supplier,
      location: inv.location,
    });
  }

  const addConsumption = (opts: {
    date?: string;
    partId?: string;
    partNumber?: string;
    partName: string;
    brandHint?: string;
    unit?: string;
    qty: number;
    unitPrice?: number;
    totalValue?: number;
  }) => {
    const ymd = isDateInQuarter(opts.date);
    if (!ymd) return;
    const safeQty = Math.max(0, Number(opts.qty) || 0);
    if (safeQty <= 0) return;

    const inv = findInventoryMatch({
      partId: opts.partId,
      partNumber: opts.partNumber,
      partName: opts.partName,
    });

    const key = inv
      ? inv.id
      : `adhoc:${(opts.partNumber || opts.partName).trim().toLowerCase()}`;

    let entry = accMap.get(key);
    if (!entry) {
      const unitP = Number(opts.unitPrice) || 0;
      entry = {
        partId: key,
        partNumber: opts.partNumber?.trim() || 'NON-SKU',
        partName: opts.partName.trim() || 'อะไหล่นอกคลัง',
        brand: opts.brandHint?.trim() || '-',
        model: '-',
        category: 'อะไหล่นอกคลัง / เบิกเฉพาะงาน',
        vehicleType: 'ALL',
        unit: opts.unit || 'ชิ้น',
        inInventory: false,
        consumedQty: 0,
        consumedValue: 0,
        transactionsCount: 0,
        stockQty: 0,
        minStockAlert: 0,
        costPrice: Math.round(unitP * 0.65),
        sellingPrice: unitP,
        supplier: '-',
        location: '-',
      };
      accMap.set(key, entry);
    }

    const lineValue =
      opts.totalValue !== undefined
        ? Math.max(0, Number(opts.totalValue) || 0)
        : safeQty * (Number(opts.unitPrice) || entry.sellingPrice || entry.costPrice || 0);

    entry.consumedQty += safeQty;
    entry.consumedValue += lineValue;
    entry.transactionsCount += 1;
    if (!entry.lastUsedDate || ymd > entry.lastUsedDate) {
      entry.lastUsedDate = ymd;
    }
  };

  // 1. Direct Inventory & Technician Movements
  for (const mv of partUsageMovements) {
    addConsumption({
      date: mv.date,
      partId: mv.partId,
      partNumber: mv.partNumber,
      partName: mv.partName,
      brandHint: mv.brand,
      qty: mv.qty || 1,
      unitPrice: mv.unitPrice || mv.unitCost,
    });
  }

  // 2. Maintenance Orders (itemType === 'part', non-cancelled)
  for (const ord of maintenanceOrders) {
    if (ord.status === 'cancelled') continue;
    for (const it of ord.items || []) {
      if (it.itemType !== 'part') continue;
      addConsumption({
        date: ord.orderDate,
        partId: it.partId,
        partNumber: it.partNumber,
        partName: it.description,
        brandHint: ord.brand,
        unit: it.unit,
        qty: it.qty || 1,
        unitPrice: it.unitPrice,
      });
    }
  }

  // 3. Vehicle Maintenance Part Replacement Records
  for (const rec of vehicleRecords) {
    if (rec.recordType !== 'part_replacement') continue;
    addConsumption({
      date: rec.date,
      partNumber: rec.partNumber,
      partName: rec.title,
      unit: rec.unit,
      qty: rec.qty || 1,
      totalValue: rec.cost,
    });
  }

  // 4. Issue Diagnosis Jobs (partsReplaced)
  for (const job of jobs) {
    for (const p of job.partsReplaced || []) {
      addConsumption({
        date: job.completedAt || job.createdAt,
        partName: p.name,
        brandHint: job.carModel,
        qty: p.qty || 1,
        unitPrice: p.unitPrice,
      });
    }
  }

  const normalizedBrandFilter = brandFilter.trim().toLowerCase();
  const hasBrandFilter = normalizedBrandFilter !== '' && normalizedBrandFilter !== 'all';
  const baseBrandFilter = normalizedBrandFilter.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  const qLower = searchQuery.trim().toLowerCase();

  const allRows: PartUsageProcurementRow[] = [];

  for (const acc of accMap.values()) {
    // Apply filters
    if (vehicleTypeFilter !== 'ALL' && acc.vehicleType !== 'ALL' && acc.vehicleType !== vehicleTypeFilter) {
      continue;
    }
    if (hasBrandFilter) {
      const bLower = (acc.brand || '').toLowerCase();
      if (!bLower.includes(normalizedBrandFilter) && (!baseBrandFilter || !bLower.includes(baseBrandFilter))) {
        continue;
      }
    }
    if (categoryFilter !== 'ALL' && acc.category !== categoryFilter) {
      continue;
    }
    if (qLower) {
      const hay = `${acc.partNumber} ${acc.partName} ${acc.brand} ${acc.model} ${acc.category} ${acc.supplier}`.toLowerCase();
      if (!hay.includes(qLower)) continue;
    }

    const avgMonthlyUsage =
      Math.round((acc.consumedQty / Math.max(1, quarterInfo.elapsedMonths)) * 10) / 10;

    // Procurement Reorder Optimization Formulas:
    // - Safety Min Stock Alert: cover ~1.5 months of quarterly burn rate (minimum 2 units if consumed > 0)
    // - Optimal Max Target Stock: cover ~3.0 months of quarterly burn rate
    const recommendedMinLevel =
      acc.consumedQty > 0
        ? Math.max(2, Math.ceil(avgMonthlyUsage * 1.5))
        : Math.max(1, acc.minStockAlert);

    const targetMaxLevel =
      acc.consumedQty > 0
        ? Math.max(recommendedMinLevel * 2, Math.ceil(avgMonthlyUsage * 3))
        : Math.max(recommendedMinLevel, acc.stockQty);

    const dailyRate = avgMonthlyUsage / 30;
    const daysOfSupply =
      dailyRate > 0 ? Math.round(acc.stockQty / dailyRate) : acc.stockQty > 0 ? 999 : 0;

    let reorderStatus: PartUsageReorderStatus = 'optimal';
    if (
      acc.stockQty <= 0 ||
      (acc.consumedQty > 0 && (acc.stockQty < recommendedMinLevel * 0.5 || daysOfSupply <= 14))
    ) {
      reorderStatus = 'critical';
    } else if (acc.stockQty <= recommendedMinLevel || (acc.consumedQty > 0 && daysOfSupply <= 35)) {
      reorderStatus = 'reorder_soon';
    } else if (
      (acc.consumedQty === 0 && acc.stockQty >= 12) ||
      (acc.consumedQty > 0 && daysOfSupply > 150)
    ) {
      reorderStatus = 'overstock';
    }

    const suggestedReorderQty =
      reorderStatus === 'critical' || reorderStatus === 'reorder_soon'
        ? Math.max(1, targetMaxLevel - acc.stockQty)
        : 0;
    const suggestedReorderCost = Math.round(suggestedReorderQty * (acc.costPrice || 0));

    const needsMinAlertAdjustment =
      acc.inInventory && acc.consumedQty > 0 && recommendedMinLevel !== acc.minStockAlert;

    allRows.push({
      ...acc,
      consumedValue: Math.round(acc.consumedValue),
      avgMonthlyUsage,
      recommendedMinLevel,
      targetMaxLevel,
      daysOfSupply,
      suggestedReorderQty,
      suggestedReorderCost,
      reorderStatus,
      needsMinAlertAdjustment,
    });
  }

  // Sort by highest quarterly consumed qty, then consumed value, then reorder urgency
  const urgencyRank: Record<PartUsageReorderStatus, number> = {
    critical: 0,
    reorder_soon: 1,
    optimal: 2,
    overstock: 3,
  };
  allRows.sort((a, b) => {
    if (b.consumedQty !== a.consumedQty) return b.consumedQty - a.consumedQty;
    if (b.consumedValue !== a.consumedValue) return b.consumedValue - a.consumedValue;
    return urgencyRank[a.reorderStatus] - urgencyRank[b.reorderStatus];
  });

  const consumedRows = allRows.filter((r) => r.consumedQty > 0);
  const chartSource = consumedRows.length > 0 ? consumedRows : allRows;
  const chartSlice = topN > 0 ? chartSource.slice(0, topN) : chartSource;

  const topConsumedChartData = chartSlice.map((r) => ({
    partId: r.partId,
    partNumber: r.partNumber,
    partName: r.partName,
    shortLabel:
      r.partName.length > 18 ? `${r.partNumber} (${r.partName.slice(0, 14)}…)` : r.partName,
    brand: r.brand,
    consumedQty: r.consumedQty,
    stockQty: r.stockQty,
    recommendedMinLevel: r.recommendedMinLevel,
    minStockAlert: r.minStockAlert,
    consumedValue: r.consumedValue,
    avgMonthlyUsage: r.avgMonthlyUsage,
    daysOfSupply: r.daysOfSupply,
    reorderStatus: r.reorderStatus,
  }));

  const topRow = consumedRows[0];

  const summary: PartUsageAnalysisSummary = {
    totalUnitsConsumed: allRows.reduce((s, r) => s + r.consumedQty, 0),
    totalConsumedValue: allRows.reduce((s, r) => s + r.consumedValue, 0),
    activeConsumedSkus: consumedRows.length,
    totalTrackedSkus: allRows.length,
    criticalCount: allRows.filter((r) => r.reorderStatus === 'critical').length,
    reorderSoonCount: allRows.filter((r) => r.reorderStatus === 'reorder_soon').length,
    optimalCount: allRows.filter((r) => r.reorderStatus === 'optimal').length,
    overstockCount: allRows.filter((r) => r.reorderStatus === 'overstock').length,
    minAlertAdjustmentCount: allRows.filter((r) => r.needsMinAlertAdjustment).length,
    totalSuggestedOrderQty: allRows.reduce((s, r) => s + r.suggestedReorderQty, 0),
    totalSuggestedOrderCost: allRows.reduce((s, r) => s + r.suggestedReorderCost, 0),
    topPartName: topRow ? topRow.partName : '-',
    topPartQty: topRow ? topRow.consumedQty : 0,
  };

  return {
    quarter: quarterInfo,
    rows: allRows,
    topConsumedChartData,
    summary,
  };
}

// ============================================================================
// 7. Full-System Issue Diagnosis Helpers (EV, HYBRID, ICE + Supported Brands)
// ============================================================================

export const DIAGNOSIS_SYSTEM_CATEGORIES: Record<VehiclePowertrainType, string[]> = {
  EV: [
    'แบตเตอรี่แรงดันสูง (HV Battery & BMS)',
    'ระบบชาร์จไฟ (OBC / AC-DC Charge Port)',
    'มอเตอร์ขับเคลื่อนและอินเวอร์เตอร์ (E-Motor & MCU)',
    'ระบบระบายความร้อนแบตเตอรี่และแอร์ไฟฟ้า',
    'ระบบเบรก Regen ช่วงล่าง และแบตเตอรี่ 12V',
    'ระบบอิเล็กทรอนิกส์ ADAS และซอฟต์แวร์',
  ],
  HYBRID: [
    'แบตเตอรี่ไฮบริดและระบบระบายความร้อนแบต (HV Hybrid)',
    'อินเวอร์เตอร์ / คอนเวอร์เตอร์ (Inverter & MG1/MG2)',
    'เครื่องยนต์สันดาปและระบบจุดระเบิด (Hybrid Engine)',
    'เกียร์ไฮบริด (e-CVT / Transaxle)',
    'ระบบเบรกไฟฟ้าและ Regenerative Braking',
    'ช่วงล่าง ระบบปรับอากาศ และแบตเตอรี่เสริม 12V',
  ],
  ICE: [
    'เครื่องยนต์และระบบหล่อลื่น (Engine & Oil)',
    'ระบบเชื้อเพลิงและจุดระเบิด (Fuel & Ignition)',
    'เกียร์อัตโนมัติ / ธรรมดา และระบบส่งกำลัง',
    'ระบบระบายความร้อนหม้อน้ำและแอร์ (Cooling & A/C)',
    'ระบบเบรก ช่วงล่าง และพวงมาลัย',
    'ระบบไฟชาร์จ ไดชาร์จ แบตเตอรี่ 12V และกล่อง ECU',
  ],
};

export const DIAGNOSIS_SYMPTOM_PRESETS: Record<VehiclePowertrainType, string[]> = {
  EV: [
    'ชาร์จ DC ช้า หรือชาร์จไฟไม่เข้า',
    'หน้าจอเตือนระบบ HV / แรงดันฉนวนต่ำ',
    'แอร์ไม่เย็น / พัดลมระบายความร้อนแบตดัง',
    'มีเสียงหอนหรือสั่นจากชุดมอเตอร์-ช่วงล่าง',
  ],
  HYBRID: [
    'ไฟเตือน Check Hybrid System โชว์หน้าปัด',
    'เครื่องยนต์สั่นกระตุกช่วงตัดต่อ EV-เครื่องยนต์',
    'พัดลมระบายความร้อนแบตไฮบริดทำงานหนัก/มีเสียงดัง',
    'อัตราสิ้นเปลืองน้ำมันสูงขึ้น แบตไฮบริดชาร์จไม่เข้า',
  ],
  ICE: [
    'ไฟรูปเครื่องยนต์ (Check Engine) โชว์ / รอบเดินเบาสั่น',
    'สตาร์ทติดยาก / กำลังเครื่องตกเร่งไม่ขึ้น',
    'ความร้อนขึ้นสูง / น้ำยาหล่อเย็นหาย',
    'เกียร์เปลี่ยนกระตุก / ช่วงล่างและเบรกมีเสียงดัง',
  ],
};

export const DIAGNOSIS_DTC_HINTS: Record<VehiclePowertrainType, string> = {
  EV: 'เช่น P0A80, P0C73, P0AA6 (หรือ No Active DTC)',
  HYBRID: 'เช่น P0A80, P0A7F, P3000, P0420 (หรือ No Active DTC)',
  ICE: 'เช่น P0300, P0171, P0420, P0700 (หรือ No Active DTC)',
};

export const DIAGNOSIS_PRIORITY_META: Record<
  NonNullable<IssueDiagnosisJob['priority']>,
  { label: string; className: string }
> = {
  normal: {
    label: 'ปกติ',
    className: 'bg-slate-800/80 text-slate-300 border-slate-700',
  },
  high: {
    label: 'เร่งด่วน',
    className: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  urgent: {
    label: 'ฉุกเฉิน / รอรับด่วน',
    className: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  },
};

export function getDefaultDiagnosticSteps(
  vehicleType: VehiclePowertrainType
): DiagnosisCheckStep[] {
  switch (vehicleType) {
    case 'HYBRID':
      return [
        { id: 'dstep-1', label: 'สแกน OBD-II / Hybrid ECU และอ่านรหัส DTC', result: 'pending' },
        { id: 'dstep-2', label: 'ตรวจค่า Cell Balance & SOH แบตเตอรี่ไฮบริด + พัดลมระบาย', result: 'pending' },
        { id: 'dstep-3', label: 'ตรวจอินเวอร์เตอร์ น้ำยาหล่อเย็นแยก และเครื่องยนต์/เกียร์ e-CVT', result: 'pending' },
        { id: 'dstep-4', label: 'ทดสอบวิ่งจริง (Road Test) การสลับโหมด EV–เครื่องยนต์ & เบรก Regen', result: 'pending' },
      ];
    case 'ICE':
      return [
        { id: 'dstep-1', label: 'สแกน OBD-II อ่านค่า Live Data ECU เครื่องยนต์และเกียร์', result: 'pending' },
        { id: 'dstep-2', label: 'ตรวจระบบจุดระเบิด เชื้อเพลิง แรงดันน้ำมัน และไส้กรอง', result: 'pending' },
        { id: 'dstep-3', label: 'ตรวจระบบระบายความร้อน รอยรั่วซึม และแรงดันแบตเตอรี่ 12V/ไดชาร์จ', result: 'pending' },
        { id: 'dstep-4', label: 'ทดสอบเดินเบาและการขับขี่จริง (Road Test) หลังแก้ไข', result: 'pending' },
      ];
    case 'EV':
    default:
      return [
        { id: 'dstep-1', label: 'สแกน VCU / BMS / MCU อ่านรหัส DTC และประวัติ Fault', result: 'pending' },
        { id: 'dstep-2', label: 'วัดค่าความเป็นฉนวนไฟฟ้า HV (Insulation Test) และแรงดันเซลล์แบตเตอรี่', result: 'pending' },
        { id: 'dstep-3', label: 'ตรวจระบบระบายความร้อนแบตเตอรี่ อินเวอร์เตอร์ และพอร์ตชาร์จ AC/DC', result: 'pending' },
        { id: 'dstep-4', label: 'ทดสอบระบบขับเคลื่อน ชาร์จไฟจริง และเคลียร์โค้ดก่อนส่งมอบ', result: 'pending' },
      ];
  }
}

export function inferDiagnosisJobPowertrain(
  job: Partial<IssueDiagnosisJob>,
  vehicles: Vehicle[] = [],
  brands: CarBrandItem[] = []
): VehiclePowertrainType {
  if (job.vehicleType) return job.vehicleType;

  const normPlate = job.licensePlate ? normalizePlate(job.licensePlate) : '';
  if (normPlate && vehicles.length > 0) {
    const matchedVeh = vehicles.find((v) => normalizePlate(v.licensePlate) === normPlate);
    if (matchedVeh) {
      return inferVehiclePowertrain(matchedVeh, brands);
    }
  }

  const text = `${job.brand || ''} ${job.carModel || ''} ${job.symptomReported || ''}`.toLowerCase();
  if (/hybrid|hev|phev|e:hev|e-power|dm-i|ไฮบริด/.test(text)) {
    return 'HYBRID';
  }
  if (brands.length > 0 && (job.brand || job.carModel)) {
    const matchedBrand = findMatchingCarBrand(job.brand || job.carModel || '', brands);
    if (matchedBrand) {
      const allowed = getBrandSupportedPowertrains(matchedBrand);
      if (allowed.length === 1) return allowed[0];
      if (matchedBrand.category === 'ICE') return 'ICE';
    }
  }
  if (/ดีเซล|เบนซิน|น้ำมันเครื่อง|หัวเทียน|revo|d-max|ranger|civic|altis|vios/.test(text)) {
    return 'ICE';
  }
  return 'EV';
}

const DIAGNOSIS_WORKFLOW_STEPS: Array<{
  id: IssueDiagnosisJob['status'];
  label: string;
  shortLabel: string;
}> = [
  { id: 'pending', label: 'รับแจ้งอาการ', shortLabel: 'รับเรื่อง' },
  { id: 'diagnosing', label: 'วินิจฉัย/สแกน', shortLabel: 'วินิจฉัย' },
  { id: 'waiting_parts', label: 'รอเบิกอะไหล่', shortLabel: 'รออะไหล่' },
  { id: 'testing', label: 'ทดสอบหลังซ่อม', shortLabel: 'ทดสอบ' },
  { id: 'completed', label: 'ซ่อมเสร็จสิ้น', shortLabel: 'เสร็จสิ้น' },
];

export function getDiagnosisJobLifecycleTimeline(
  status: IssueDiagnosisJob['status']
): ServiceLifecycleTimelineResult<IssueDiagnosisJob['status']> {
  const activeIdx = Math.max(
    0,
    DIAGNOSIS_WORKFLOW_STEPS.findIndex((s) => s.id === status)
  );
  const totalSteps = DIAGNOSIS_WORKFLOW_STEPS.length;
  const isAllComplete = status === 'completed';

  const steps: LifecycleStep<IssueDiagnosisJob['status']>[] = DIAGNOSIS_WORKFLOW_STEPS.map(
    (step, idx) => {
      let state: TimelineStepState = 'upcoming';
      if (isAllComplete || idx < activeIdx) {
        state = 'completed';
      } else if (idx === activeIdx) {
        state = 'current';
      }
      return {
        id: step.id,
        label: step.label,
        shortLabel: step.shortLabel,
        state,
        stepNumber: idx + 1,
      };
    }
  );

  return {
    steps,
    progressPercent: Math.round(((activeIdx + 1) / totalSteps) * 100),
    isTerminalError: false,
    currentStepIndex: activeIdx,
    totalSteps,
    currentStepLabel: DIAGNOSIS_WORKFLOW_STEPS[activeIdx].label,
    summaryText: `${activeIdx + 1}/${totalSteps}`,
  };
}

export function getDiagnosisJobStatusHistory(
  job: IssueDiagnosisJob
): DiagnosisStatusHistoryEntry[] {
  if (job.statusHistory && job.statusHistory.length > 0) {
    return [...job.statusHistory];
  }
  return [
    {
      id: `jhist-init-${job.id}`,
      toStatus: job.status,
      changedAt: job.updatedAt || job.createdAt || new Date().toISOString(),
      changedByName: job.technician || 'ช่างผู้รับผิดชอบงาน',
      note: 'เปิดใบงานตรวจเช็คแก้ไขปัญหา',
    },
  ];
}

export function appendDiagnosisStatusHistory(
  job: IssueDiagnosisJob,
  nextStatus: IssueDiagnosisJob['status'],
  actorName: string,
  note?: string,
  now: Date = new Date()
): IssueDiagnosisJob {
  const nowIso = now.toISOString();
  const baseHistory: DiagnosisStatusHistoryEntry[] =
    job.statusHistory && job.statusHistory.length > 0
      ? [...job.statusHistory]
      : [
          {
            id: `jhist-init-${job.id}`,
            toStatus: job.status,
            changedAt: job.updatedAt || job.createdAt || nowIso,
            changedByName: job.technician || 'เจ้าหน้าที่รับรถ',
            note: 'เปิดใบงานตรวจเช็คแก้ไขปัญหา',
          },
        ];

  if (job.status === nextStatus && !note) {
    return {
      ...job,
      statusHistory: baseHistory,
    };
  }

  const entry: DiagnosisStatusHistoryEntry = {
    id: `jhist-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    fromStatus: job.status,
    toStatus: nextStatus,
    changedAt: nowIso,
    changedByName: actorName || 'ช่างเทคนิค',
    note: note?.trim() || undefined,
  };

  return {
    ...job,
    status: nextStatus,
    updatedAt: nowIso,
    completedAt: nextStatus === 'completed' ? nowIso.split('T')[0] : job.completedAt,
    statusHistory: [...baseHistory, entry],
  };
}

export function filterDiagnosisJobs(
  jobs: IssueDiagnosisJob[],
  filters: {
    searchQuery?: string;
    statusFilter?: string;
    powertrainFilter?: 'ALL' | VehiclePowertrainType;
    brandFilter?: string;
    priorityFilter?: 'ALL' | NonNullable<IssueDiagnosisJob['priority']>;
    dateFilter?: string;
    licensePlateFilter?: string;
  },
  vehicles: Vehicle[] = [],
  brands: CarBrandItem[] = []
): IssueDiagnosisJob[] {
  const q = (filters.searchQuery || '').trim().toLowerCase();
  const statusF = filters.statusFilter || 'all';
  const ptF = filters.powertrainFilter || 'ALL';
  const brandF = (filters.brandFilter || 'ALL').trim();
  const prioF = filters.priorityFilter || 'ALL';
  const dateF = (filters.dateFilter || '').trim();
  const plateNormF = normalizePlate(filters.licensePlateFilter || '');

  const stripParen = (s: string) => s.replace(/\s*\([^)]*\)\s*/g, ' ').trim().toLowerCase();
  const brandFBase = stripParen(brandF);

  return jobs.filter((job) => {
    if (statusF !== 'all' && job.status !== statusF) return false;

    if (dateF) {
      const createdDay = (job.createdAt || '').slice(0, 10);
      if (createdDay !== dateF) return false;
    }

    if (plateNormF) {
      if (!normalizePlate(job.licensePlate).includes(plateNormF)) return false;
    }

    const pt = inferDiagnosisJobPowertrain(job, vehicles, brands);
    if (ptF !== 'ALL' && pt !== ptF) return false;

    if (prioF !== 'ALL' && (job.priority || 'normal') !== prioF) return false;

    if (brandF !== 'ALL' && brandF !== '') {
      const matchedJobBrand = findMatchingCarBrand(job.brand || job.carModel || '', brands);
      const jobBrandStr = (matchedJobBrand?.name || job.brand || job.carModel || '').toLowerCase();
      const jobBrandBase = stripParen(jobBrandStr);
      const targetBrand = brands.find((b) => b.id === brandF || b.name === brandF);
      const targetName = (targetBrand?.name || brandF).toLowerCase();
      const targetBase = stripParen(targetName);

      const matchesBrand =
        (targetBrand && matchedJobBrand && targetBrand.id === matchedJobBrand.id) ||
        jobBrandStr.includes(targetName) ||
        (targetBase.length >= 2 && jobBrandBase.includes(targetBase)) ||
        (brandFBase.length >= 2 && jobBrandStr.includes(brandFBase));

      if (!matchesBrand) return false;
    }

    if (q) {
      const hay = [
        job.jobNumber,
        job.licensePlate,
        job.customerName,
        job.brand || '',
        job.model || '',
        job.carModel,
        job.symptomReported,
        job.troubleCodes || '',
        job.technician,
        job.systemCategory || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

export function summarizeDiagnosisJobs(
  jobs: IssueDiagnosisJob[],
  vehicles: Vehicle[] = [],
  brands: CarBrandItem[] = []
) {
  let evCount = 0;
  let hybridCount = 0;
  let iceCount = 0;
  let openCount = 0;
  let completedCount = 0;
  let urgentCount = 0;
  let totalRevenue = 0;

  for (const job of jobs) {
    const pt = inferDiagnosisJobPowertrain(job, vehicles, brands);
    if (pt === 'EV') evCount++;
    else if (pt === 'HYBRID') hybridCount++;
    else iceCount++;

    if (job.status === 'completed') completedCount++;
    else openCount++;

    if ((job.priority === 'urgent' || job.priority === 'high') && job.status !== 'completed') {
      urgentCount++;
    }
    totalRevenue += (job.totalLaborCost || 0) + (job.totalPartsCost || 0);
  }

  return {
    total: jobs.length,
    openCount,
    completedCount,
    urgentCount,
    evCount,
    hybridCount,
    iceCount,
    totalRevenue,
  };
}

// ============================================================================
// 8. Staff Monthly Efficiency Helpers (StaffKPIView Profile Cards)
// ============================================================================

export function matchesStaffUserName(
  text: string | undefined,
  user: Pick<User, 'name' | 'username'>
): boolean {
  if (!text) return false;
  const t = text.trim().toLowerCase();
  const full = user.name.trim().toLowerCase();
  const baseName = full.replace(/\s*\([^)]*\)\s*/g, '').trim();
  const firstToken = baseName.split(/\s+/)[0] || '';
  const uname = user.username.trim().toLowerCase();
  return (
    t === full ||
    (baseName.length >= 2 && t.includes(baseName)) ||
    (firstToken.length >= 3 && t.includes(firstToken)) ||
    (uname.length >= 3 && t.includes(uname))
  );
}

export interface StaffMonthlyEfficiencyResult {
  monthKey: string;
  assignedTasks: number;
  completedTasks: number;
  efficiencyPercent: number;
  hasAssignedTasks: boolean;
}

export function calculateStaffMonthlyEfficiency(params: {
  user: Pick<User, 'id' | 'name' | 'username'>;
  monthKey?: string;
  technicianJobs?: TechnicianMaintenanceJob[];
  maintenanceOrders?: MaintenanceOrder[];
  jobs?: IssueDiagnosisJob[];
  appointments?: Appointment[];
}): StaffMonthlyEfficiencyResult {
  const {
    user,
    monthKey = new Date().toISOString().slice(0, 7),
    technicianJobs = [],
    maintenanceOrders = [],
    jobs = [],
    appointments = [],
  } = params;

  const isInMonth = (dateStr?: string) => Boolean(dateStr && dateStr.startsWith(monthKey));

  let assignedTasks = 0;
  let completedTasks = 0;

  // 1. Technician maintenance jobs (count granular checklist tasks when present)
  for (const tJob of technicianJobs) {
    const jobMonthSource = tJob.scheduledDate || tJob.createdAt || tJob.updatedAt;
    if (!isInMonth(jobMonthSource)) continue;
    const isAssigned =
      (tJob.assignedTechnicianId && tJob.assignedTechnicianId === user.id) ||
      matchesStaffUserName(tJob.assignedTechnicianName, user);
    if (!isAssigned) continue;

    if (tJob.tasks && tJob.tasks.length > 0) {
      assignedTasks += tJob.tasks.length;
      completedTasks += tJob.tasks.filter((task) => task.done).length;
    } else {
      assignedTasks += 1;
      if (tJob.status === 'completed' || tJob.status === 'ready_for_pickup') {
        completedTasks += 1;
      }
    }
  }

  // 2. Maintenance orders in the current month (excluding cancelled)
  for (const order of maintenanceOrders) {
    if (order.status === 'cancelled') continue;
    if (!isInMonth(order.orderDate || order.createdAt)) continue;
    const isAssigned =
      matchesStaffUserName(order.technicianName, user) ||
      matchesStaffUserName(order.advisorName, user);
    if (!isAssigned) continue;

    assignedTasks += 1;
    if (order.status === 'completed') {
      completedTasks += 1;
    }
  }

  // 3. Issue diagnosis jobs in the current month
  for (const job of jobs) {
    if (!isInMonth(job.createdAt || job.updatedAt)) continue;
    if (!matchesStaffUserName(job.technician, user)) continue;

    assignedTasks += 1;
    if (job.status === 'completed') {
      completedTasks += 1;
    }
  }

  // 4. Appointments assigned to staff in the current month (excluding cancelled)
  for (const app of appointments) {
    if (app.status === 'cancelled') continue;
    if (!isInMonth(app.date)) continue;
    if (!matchesStaffUserName(app.technicianName, user)) continue;

    assignedTasks += 1;
    if (app.status === 'completed') {
      completedTasks += 1;
    }
  }

  const efficiencyPercent =
    assignedTasks > 0
      ? Math.max(0, Math.min(100, Math.round((completedTasks / assignedTasks) * 100)))
      : 0;

  return {
    monthKey,
    assignedTasks,
    completedTasks,
    efficiencyPercent,
    hasAssignedTasks: assignedTasks > 0,
  };
}




