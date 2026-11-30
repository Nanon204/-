import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateNextMaintenance,
  normalizePlate,
  hasPermission,
  calculateCSATMetrics,
  calculateServiceStats,
  upsertVehicleRecord,
  formatLineAppointmentAlert,
  getMaintenanceOrderTimeline,
  getPartClaimTimeline,
  getAppointmentStatusBadgeMeta,
  getDiagnosisJobStatusBadgeMeta,
  EMPLOYEE_POSITIONS,
  getBrandsForPowertrain,
  getBrandCategoryFormState,
  inferVehiclePowertrain,
  calculateMonthlyPartUsageTrend,
  getAppointmentStatusHistory,
  appendAppointmentStatusHistory,
  TECH_SERVICE_BAYS,
  getTechnicianJobStatusBadgeMeta,
  getNextTechnicianJobStatus,
  getDefaultTasksForServiceCategory,
  calculateTechnicianJobProgress,
  transitionTechnicianJobStatus,
  toggleTechnicianTaskStep,
  calculateTechnicianWorkshopSummary,
  createLineCsatSurveyInvite,
  formatLineCsatSurveyMessage,
  parseCsatSurveyQueryParam,
  buildCsatRatingFromLineSubmission,
  mergeSupportedBrandsCatalog,
  getModelsForBrand,
  getProductionYearsForModel,
  getQuarterInfoForDate,
  getAvailableQuarters,
  calculateQuarterPartUsageAnalysis,
  DIAGNOSIS_SYSTEM_CATEGORIES,
  getDefaultDiagnosticSteps,
  inferDiagnosisJobPowertrain,
  getDiagnosisJobLifecycleTimeline,
  getDiagnosisJobStatusHistory,
  appendDiagnosisStatusHistory,
  filterDiagnosisJobs,
  summarizeDiagnosisJobs,
  calculateStaffMonthlyEfficiency,
} from './evServiceLogic.ts';
import { MARKET_BRAND_MODELS, attachDefaultModelsToBrands } from './carCatalog.ts';
import {
  ModulePermissions,
  CSATRating,
  CSATCriterion,
  Appointment,
  Vehicle,
  IssueDiagnosisJob,
  CarBrandItem,
  PartInventoryItem,
  VehicleMaintenanceRecord,
  MaintenanceOrder,
  PartUsageMovement,
  TechnicianMaintenanceJob,
  User,
} from '../types/index.ts';

test('calculateNextMaintenance adds 6 months and rounds mileage to 10k km milestone', () => {
  const baseDate = new Date('2026-05-15T00:00:00Z');
  const result = calculateNextMaintenance(12500, baseDate);

  // Month + 6
  assert.equal(result.nextDueDate.startsWith('2026-11'), true);
  // 12,500 km -> next 10,000 milestone is 20,000 km
  assert.equal(result.nextDueMileageKm, 20000);
});

test('calculateNextMaintenance handles boundary mileage correctly', () => {
  const baseDate = new Date('2026-01-01T00:00:00Z');
  const result = calculateNextMaintenance(10000, baseDate);
  // At exactly 10,000, next milestone is 20,000
  assert.equal(result.nextDueMileageKm, 20000);
});

test('normalizePlate removes whitespaces and lowercases Thai plate text', () => {
  assert.equal(normalizePlate(' 1กก 9999 '), '1กก9999');
  assert.equal(normalizePlate('ขข 1234'), 'ขข1234');
  assert.equal(normalizePlate('EV-9021'), 'ev-9021');
  assert.equal(normalizePlate(''), '');
});

test('hasPermission enforces view/edit/hide/save permissions per role', () => {
  const matrix: ModulePermissions[] = [
    {
      moduleId: 'audit_log',
      moduleName: 'ตรวจสอบประวัติ',
      admin: ['view', 'edit', 'save'],
      manager: ['view'],
      staff: ['hide'],
    },
    {
      moduleId: 'addon_services',
      moduleName: 'บริการเสริม',
      admin: ['view', 'edit', 'save'],
      manager: ['view', 'save'],
      staff: ['view'],
    },
  ];

  // Admin has view/edit/save
  assert.equal(hasPermission('admin', 'audit_log', 'view', matrix), true);
  assert.equal(hasPermission('admin', 'audit_log', 'edit', matrix), true);

  // Manager has view, but not edit
  assert.equal(hasPermission('manager', 'audit_log', 'view', matrix), true);
  assert.equal(hasPermission('manager', 'audit_log', 'edit', matrix), false);

  // Staff has hide for audit_log
  assert.equal(hasPermission('staff', 'audit_log', 'view', matrix), false);

  // Staff has view for addon_services
  assert.equal(hasPermission('staff', 'addon_services', 'view', matrix), true);
  assert.equal(hasPermission('staff', 'addon_services', 'edit', matrix), false);
});

test('calculateCSATMetrics handles empty and populated ratings', () => {
  const empty = calculateCSATMetrics([]);
  assert.equal(empty.averageScore, 0);
  assert.equal(empty.totalReviews, 0);

  const ratings: CSATRating[] = [
    {
      id: '1',
      licensePlate: '1กก 9999',
      customerName: 'สมชาย',
      phone: '0811111111',
      ratingServiceQuality: 5,
      ratingTechnicianKnowledge: 5,
      ratingSpeedAndTimeliness: 5,
      ratingFacilityCleanliness: 5,
      ratingStaffHospitality: 5,
      averageRating: 5.0,
      comment: 'ยอดเยี่ยมมาก',
      isComplaint: false,
      createdAt: '2026-11-01',
    },
    {
      id: '2',
      licensePlate: '2ขข 8888',
      customerName: 'วิภา',
      phone: '0822222222',
      ratingServiceQuality: 3,
      ratingTechnicianKnowledge: 3,
      ratingSpeedAndTimeliness: 3,
      ratingFacilityCleanliness: 3,
      ratingStaffHospitality: 3,
      averageRating: 3.0,
      comment: 'รอนานนิดหน่อย',
      isComplaint: true,
      complaintStatus: 'pending',
      createdAt: '2026-11-02',
    },
  ];

  const metrics = calculateCSATMetrics(ratings);
  assert.equal(metrics.totalReviews, 2);
  assert.equal(metrics.averageScore, 4.0);
  assert.equal(metrics.complaintCount, 1);
  assert.equal(metrics.satisfactionRate, 50); // 1 out of 2 is >= 4
});

test('calculateServiceStats tallies counts for the specified year', () => {
  const appointments: Appointment[] = [
    {
      id: 'a1',
      vehicleId: 'v1',
      licensePlate: '1กก 9999',
      customerName: 'กิตติ',
      phone: '0812345678',
      carModel: 'BYD Seal',
      date: '2026-03-10',
      time: '10:00',
      serviceType: 'periodic_10k',
      status: 'completed',
      currentMileageKm: 10000,
      targetMileageKm: 10000,
      addonServiceIds: [],
      totalCost: 1500,
      createdAt: '2026-03-01',
      updatedAt: '2026-03-10',
    },
    {
      id: 'a2',
      vehicleId: 'v2',
      licensePlate: '3คค 7777',
      customerName: 'มาลี',
      phone: '0899999999',
      carModel: 'Tesla Model Y',
      date: '2026-03-15',
      time: '13:00',
      serviceType: 'periodic_6m',
      status: 'scheduled',
      currentMileageKm: 8000,
      targetMileageKm: 10000,
      addonServiceIds: [],
      totalCost: 0,
      createdAt: '2026-03-05',
      updatedAt: '2026-03-05',
    },
  ];

  const stats = calculateServiceStats(appointments, 2026);
  assert.equal(stats.yearlyTotal, 2);
  assert.equal(stats.yearlyCompleted, 1);
  assert.equal(stats.monthlyCounts[2], 2); // March is index 2
  assert.equal(stats.monthlyCompleted[2], 1);
});

test('upsertVehicleRecord prevents duplicate plate and updates existing record', () => {
  const existingVehicles: Vehicle[] = [
    {
      id: 'v1',
      licensePlate: '1กก 9999',
      province: 'กรุงเทพมหานคร',
      customerName: 'คุณวรปรัชญ์',
      phone: '0814458899',
      email: '',
      brand: 'BYD',
      model: 'Seal',
      color: 'ขาว',
      year: 2024,
      vin: 'LC0BYDSEAL',
      motorNumber: 'EM-1',
      batteryCapacityKWh: 82.5,
      batterySohPercent: 99,
      currentMileageKm: 18000,
      nextServiceDueDate: '2026-11-10',
      nextServiceDueMileageKm: 20000,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  // 1. Try upserting same plate with extra spaces and updated mileage
  const res1 = upsertVehicleRecord(existingVehicles, {
    licensePlate: ' 1กก 9999 ',
    currentMileageKm: 19500,
  });
  assert.equal(res1.isUpdate, true);
  assert.equal(res1.updatedList.length, 1); // No duplicate added!
  assert.equal(res1.savedVehicle.currentMileageKm, 19500);

  // 2. Try upserting new plate
  const res2 = upsertVehicleRecord(res1.updatedList, {
    licensePlate: '2ขข 1111',
    customerName: 'คุณสมศักดิ์',
  });
  assert.equal(res2.isUpdate, false);
  assert.equal(res2.updatedList.length, 2);
});

test('formatLineAppointmentAlert formats valid alert text with plate and date', () => {
  const app: Appointment = {
    id: 'a-test',
    vehicleId: 'v1',
    licensePlate: '1กก 9999',
    customerName: 'คุณวรปรัชญ์',
    phone: '0814458899',
    carModel: 'BYD Seal',
    date: '2026-11-15',
    time: '10:00',
    serviceType: 'periodic_10k',
    status: 'scheduled',
    currentMileageKm: 19000,
    targetMileageKm: 20000,
    addonServiceIds: [],
    totalCost: 0,
    notes: 'ตรวจฉนวน HV',
    createdAt: '2026-11-01',
    updatedAt: '2026-11-01',
  };

  const alert = formatLineAppointmentAlert(app, 'EV PRO Care Rama 9');
  assert.equal(alert.title.includes('1กก 9999'), true);
  assert.equal(alert.bodyText.includes('คุณวรปรัชญ์'), true);
  assert.equal(alert.bodyText.includes('20,000 กม.'), true);
  assert.equal(alert.bodyText.includes('EV PRO Care Rama 9'), true);
});

test('getMaintenanceOrderTimeline computes steps for linear and cancelled states', () => {
  const open = getMaintenanceOrderTimeline('open');
  assert.equal(open.steps.length, 3);
  assert.deepEqual(
    open.steps.map((s) => s.state),
    ['current', 'upcoming', 'upcoming']
  );
  assert.equal(open.summaryText, '1/3');
  assert.equal(open.isTerminalError, false);

  const inProgress = getMaintenanceOrderTimeline('in_progress');
  assert.deepEqual(
    inProgress.steps.map((s) => s.state),
    ['completed', 'current', 'upcoming']
  );
  assert.equal(inProgress.summaryText, '2/3');

  const completed = getMaintenanceOrderTimeline('completed');
  assert.deepEqual(
    completed.steps.map((s) => s.state),
    ['completed', 'completed', 'completed']
  );
  assert.equal(completed.progressPercent, 100);
  assert.equal(completed.summaryText, '3/3');

  const cancelled = getMaintenanceOrderTimeline('cancelled');
  assert.equal(cancelled.isTerminalError, true);
  assert.equal(cancelled.summaryText, 'ยกเลิก');
  assert.deepEqual(
    cancelled.steps.map((s) => [s.id, s.state]),
    [
      ['open', 'completed'],
      ['cancelled', 'terminal_error'],
    ]
  );
});

test('getPartClaimTimeline computes 5-step progress and rejected branch accurately', () => {
  const draft = getPartClaimTimeline('draft');
  assert.equal(draft.steps.length, 5);
  assert.deepEqual(
    draft.steps.map((s) => s.state),
    ['current', 'upcoming', 'upcoming', 'upcoming', 'upcoming']
  );
  assert.equal(draft.summaryText, '1/5');

  const submitted = getPartClaimTimeline('submitted');
  assert.deepEqual(
    submitted.steps.map((s) => s.state),
    ['completed', 'current', 'upcoming', 'upcoming', 'upcoming']
  );
  assert.equal(submitted.summaryText, '2/5');

  const approved = getPartClaimTimeline('approved');
  assert.deepEqual(
    approved.steps.map((s) => s.state),
    ['completed', 'completed', 'current', 'upcoming', 'upcoming']
  );
  assert.equal(approved.summaryText, '3/5');

  const arrived = getPartClaimTimeline('parts_arrived');
  assert.deepEqual(
    arrived.steps.map((s) => s.state),
    ['completed', 'completed', 'completed', 'current', 'upcoming']
  );
  assert.equal(arrived.summaryText, '4/5');

  const done = getPartClaimTimeline('completed');
  assert.deepEqual(
    done.steps.map((s) => s.state),
    ['completed', 'completed', 'completed', 'completed', 'completed']
  );
  assert.equal(done.progressPercent, 100);
  assert.equal(done.summaryText, '5/5');

  const rejected = getPartClaimTimeline('rejected');
  assert.equal(rejected.isTerminalError, true);
  assert.equal(rejected.summaryText, 'ไม่อนุมัติ');
  assert.deepEqual(
    rejected.steps.map((s) => [s.id, s.state]),
    [
      ['draft', 'completed'],
      ['submitted', 'completed'],
      ['rejected', 'terminal_error'],
    ]
  );
});

test('getAppointmentStatusBadgeMeta maps active vs settled statuses with transitions and subtle animations', () => {
  const expected: Record<Appointment['status'], { animated: boolean; tone: string }> = {
    scheduled: { animated: false, tone: 'blue' },
    checked_in: { animated: true, tone: 'amber' },
    in_progress: { animated: true, tone: 'purple' },
    completed: { animated: false, tone: 'emerald' },
    cancelled: { animated: false, tone: 'rose' },
  };

  for (const [status, spec] of Object.entries(expected) as Array<
    [Appointment['status'], { animated: boolean; tone: string }]
  >) {
    const meta = getAppointmentStatusBadgeMeta(status);
    assert.equal(meta.tone, spec.tone);
    assert.equal(meta.isAnimated, spec.animated);
    assert.ok(meta.label.length > 0);
    assert.ok(meta.className.includes('transition-'));
    assert.ok(meta.calendarCellClassName.includes('transition-'));
    if (spec.animated) {
      assert.ok(meta.animationClass.startsWith('status-badge-pulse-'));
      assert.ok(meta.className.includes(meta.animationClass));
    } else {
      assert.equal(meta.animationClass, '');
    }
  }
});

test('getDiagnosisJobStatusBadgeMeta maps all repair statuses with smooth transitions and subtle animations', () => {
  const expected: Record<IssueDiagnosisJob['status'], { animated: boolean; tone: string }> = {
    pending: { animated: false, tone: 'slate' },
    diagnosing: { animated: true, tone: 'amber' },
    waiting_parts: { animated: true, tone: 'rose' },
    testing: { animated: true, tone: 'cyan' },
    completed: { animated: false, tone: 'emerald' },
  };

  for (const [status, spec] of Object.entries(expected) as Array<
    [IssueDiagnosisJob['status'], { animated: boolean; tone: string }]
  >) {
    const meta = getDiagnosisJobStatusBadgeMeta(status);
    assert.equal(meta.tone, spec.tone);
    assert.equal(meta.isAnimated, spec.animated);
    assert.ok(meta.label.length > 0);
    assert.ok(meta.className.includes('transition-'));
    if (spec.animated) {
      assert.ok(meta.animationClass.startsWith('status-badge-pulse-'));
      assert.ok(meta.className.includes(meta.animationClass));
    } else {
      assert.equal(meta.animationClass, '');
    }
  }
});

test('EMPLOYEE_POSITIONS defines the exact 5 dropdown positions', () => {
  assert.deepEqual([...EMPLOYEE_POSITIONS], [
    'ผู้จัดการ',
    'ผู้ช่วยผู้จัดการ',
    'ช่างเทคนิค',
    'CRO/CRM',
    'SA',
  ]);
});

test('getBrandCategoryFormState adapts allowed categories and resolves powertrain based on Supported Car Brands', () => {
  const brands: CarBrandItem[] = [
    { id: 'b-aion', name: 'GAC AION', category: 'EV', supportedPowertrains: ['EV'], enabled: true },
    { id: 'b-honda', name: 'Honda (ฮอนด้า)', category: 'ICE', supportedPowertrains: ['ICE', 'HYBRID'], enabled: true },
    { id: 'b-isuzu', name: 'Isuzu (อีซูซุ)', category: 'ICE', supportedPowertrains: ['ICE'], enabled: true },
    { id: 'b-chev', name: 'Chevrolet (เชฟโรเลต)', category: 'ICE', supportedPowertrains: ['ICE'], enabled: false },
  ];

  // Disabled brands are excluded
  const allActive = getBrandsForPowertrain(brands, 'ALL');
  assert.equal(allActive.length, 3);
  assert.equal(allActive.some((b) => b.id === 'b-chev'), false);

  // GAC AION supports only EV
  const aionState = getBrandCategoryFormState(brands, 'GAC AION', 'ICE');
  assert.deepEqual(aionState.enabledCategories, ['ICE', 'HYBRID', 'EV']);
  assert.deepEqual(aionState.allowedBrandCategories, ['EV']);
  assert.equal(aionState.resolvedPowertrain, 'EV');

  // Honda supports ICE and HYBRID
  const hondaState = getBrandCategoryFormState(brands, 'Honda (ฮอนด้า)', 'EV');
  assert.deepEqual(hondaState.allowedBrandCategories, ['ICE', 'HYBRID']);
  assert.equal(hondaState.resolvedPowertrain, 'ICE');

  const hondaHybridState = getBrandCategoryFormState(brands, 'Honda (ฮอนด้า)', 'HYBRID');
  assert.equal(hondaHybridState.resolvedPowertrain, 'HYBRID');

  // Isuzu supports only ICE
  const isuzuState = getBrandCategoryFormState(brands, 'Isuzu (อีซูซุ)', 'HYBRID');
  assert.deepEqual(isuzuState.allowedBrandCategories, ['ICE']);
  assert.equal(isuzuState.resolvedPowertrain, 'ICE');

  // If EV brands are all disabled, EV category disappears from enabledCategories
  const iceOnlyBrands = brands.map((b) => (b.id === 'b-aion' ? { ...b, enabled: false } : b));
  const noEvState = getBrandCategoryFormState(iceOnlyBrands, 'Honda (ฮอนด้า)', 'EV');
  assert.deepEqual(noEvState.enabledCategories, ['ICE', 'HYBRID']);
  assert.deepEqual(getBrandsForPowertrain(iceOnlyBrands, 'EV'), []);
});

test('inferVehiclePowertrain and upsertVehicleRecord handle ICE vehicles without fake EV battery defaults', () => {
  const brands: CarBrandItem[] = [
    { id: 'b-isuzu', name: 'Isuzu (อีซูซุ)', category: 'ICE', supportedPowertrains: ['ICE'], enabled: true },
    { id: 'b-honda', name: 'Honda (ฮอนด้า)', category: 'ICE', supportedPowertrains: ['ICE', 'HYBRID'], enabled: true },
  ];

  assert.equal(inferVehiclePowertrain({ brand: 'Isuzu (อีซูซุ)' }, brands), 'ICE');
  assert.equal(
    inferVehiclePowertrain({ brand: 'Honda (ฮอนด้า)', batteryCapacityKWh: 1.5, batterySohPercent: 95 }, brands),
    'HYBRID'
  );

  const res = upsertVehicleRecord([], {
    licensePlate: '5กข 1234',
    brand: 'Isuzu (อีซูซุ)',
    model: 'D-Max',
    vehicleType: 'ICE',
  });
  assert.equal(res.savedVehicle.vehicleType, 'ICE');
  assert.equal(res.savedVehicle.batteryCapacityKWh, 0);
  assert.equal(res.savedVehicle.batterySohPercent, 0);
});

test('calculateMonthlyPartUsageTrend aggregates usage across records, orders, jobs, and movements with brand/powertrain filters', () => {
  const parts: PartInventoryItem[] = [
    {
      id: 'p1',
      partNumber: 'BYD-FLT-01',
      name: 'กรองแอร์ BYD',
      category: 'HVAC',
      vehicleType: 'EV',
      brand: 'BYD',
      model: 'Seal',
      yearFrom: 2023,
      yearTo: 2026,
      stockQty: 10,
      minStockAlert: 3,
      unit: 'ชิ้น',
      costPrice: 400,
      sellingPrice: 800,
      supplier: 'BYD Thailand',
      location: 'A1',
      updatedAt: '2026-11-01',
    },
    {
      id: 'p2',
      partNumber: 'HON-OIL-01',
      name: 'น้ำมันเครื่อง Honda',
      category: 'Fluids',
      vehicleType: 'ICE',
      brand: 'Honda (ฮอนด้า)',
      model: 'Civic',
      yearFrom: 2020,
      yearTo: 2026,
      stockQty: 12,
      minStockAlert: 4,
      unit: 'แกลลอน',
      costPrice: 800,
      sellingPrice: 1400,
      supplier: 'Honda Parts',
      location: 'B1',
      updatedAt: '2026-11-01',
    },
  ];

  const vehicleRecords: VehicleMaintenanceRecord[] = [
    {
      id: 'r1',
      vehicleId: 'v1',
      licensePlate: '1กก 9999',
      recordType: 'part_replacement',
      date: '2026-10-12',
      mileageKm: 20000,
      title: 'กรองแอร์ BYD',
      partNumber: 'BYD-FLT-01',
      qty: 2,
      details: 'เปลี่ยนกรองแอร์',
      technicianName: 'ช่างสมหมาย',
      cost: 1600,
      createdAt: '2026-10-12',
    },
  ];

  const maintenanceOrders: MaintenanceOrder[] = [
    {
      id: 'mo1',
      orderNumber: 'MO-1',
      vehicleId: 'v1',
      licensePlate: '1กก 9999',
      customerName: 'A',
      phone: '081',
      brand: 'BYD',
      model: 'Seal',
      year: 2024,
      serviceType: 'periodic_10k',
      orderDate: '2026-11-05',
      currentMileageKm: 20000,
      nextServiceDueMileageKm: 30000,
      technicianName: 'ช่างสมหมาย',
      advisorName: 'SA',
      items: [
        { id: 'i1', partId: 'p1', partNumber: 'BYD-FLT-01', description: 'กรองแอร์ BYD', itemType: 'part', qty: 3, unit: 'ชิ้น', unitPrice: 800 },
        { id: 'i2', description: 'ค่าแรง', itemType: 'service', qty: 1, unit: 'งาน', unitPrice: 500 },
      ],
      discount: 0,
      includeVat: false,
      totalAmount: 2900,
      status: 'completed',
      createdAt: '2026-11-05',
      updatedAt: '2026-11-05',
    },
  ];

  const movements: PartUsageMovement[] = [
    {
      id: 'mv1',
      partId: 'p2',
      partNumber: 'HON-OIL-01',
      partName: 'น้ำมันเครื่อง Honda',
      brand: 'Honda (ฮอนด้า)',
      date: '2026-11-10',
      qty: 1,
      unitPrice: 1400,
      source: 'inventory_adjust',
      actorName: 'Staff',
    },
  ];

  const jobs: IssueDiagnosisJob[] = [];

  const allRes = calculateMonthlyPartUsageTrend({
    vehicleRecords,
    maintenanceOrders,
    jobs,
    partUsageMovements: movements,
    partsInventory: parts,
    monthsCount: 6,
    referenceDate: new Date('2026-11-29T00:00:00Z'),
  });

  assert.equal(allRes.series.length, 6);
  assert.equal(allRes.totalUnitsUsed, 6);
  assert.equal(allRes.totalUsageValue, 5400);
  assert.equal(allRes.peakMonthUnits, 4);
  assert.equal(allRes.momChangePct, 100); // Oct=2 -> Nov=4 (+100%)
  assert.ok(allRes.topUsedPartLabel.includes('กรองแอร์ BYD'));

  const evByBrandRes = calculateMonthlyPartUsageTrend({
    vehicleRecords,
    maintenanceOrders,
    jobs,
    partUsageMovements: movements,
    partsInventory: parts,
    monthsCount: 6,
    referenceDate: new Date('2026-11-29T00:00:00Z'),
    brandFilter: 'BYD',
    vehicleTypeFilter: 'EV',
  });
  assert.equal(evByBrandRes.totalUnitsUsed, 5);
  assert.equal(evByBrandRes.totalUsageValue, 4000);
});

test('getAppointmentStatusHistory and appendAppointmentStatusHistory track transitions and actors', () => {
  const baseApp: Appointment = {
    id: 'app-h1',
    vehicleId: 'v-1',
    licensePlate: '1กก 9999',
    customerName: 'คุณวรปรัชญ์',
    phone: '081-445-8899',
    carModel: 'BYD Seal',
    date: '2026-11-10',
    time: '09:30',
    serviceType: 'periodic_10k',
    status: 'scheduled',
    currentMileageKm: 18000,
    targetMileageKm: 20000,
    addonServiceIds: [],
    totalCost: 0,
    notes: '',
    technicianName: 'ช่างสมหมาย',
    createdAt: '2026-11-01T09:00:00.000Z',
    updatedAt: '2026-11-01T09:00:00.000Z',
  };

  const initialHistory = getAppointmentStatusHistory(baseApp);
  assert.equal(initialHistory.length, 1);
  assert.equal(initialHistory[0].toStatus, 'scheduled');

  const checkedInApp = appendAppointmentStatusHistory(
    baseApp,
    'checked_in',
    { id: 'u-staff', name: 'ธนากร มั่นคง (Staff)', role: 'staff' },
    'ลูกค้านำรถมาถึงศูนย์บริการตรงเวลา',
    '2026-11-10T09:20:00.000Z'
  );
  assert.equal(checkedInApp.status, 'checked_in');
  assert.equal(checkedInApp.statusHistory?.length, 2);
  assert.equal(checkedInApp.statusHistory?.[1].fromStatus, 'scheduled');
  assert.equal(checkedInApp.statusHistory?.[1].toStatus, 'checked_in');
  assert.equal(checkedInApp.statusHistory?.[1].changedByName, 'ธนากร มั่นคง (Staff)');
  assert.equal(checkedInApp.statusHistory?.[1].changedByRole, 'staff');

  // Unchanged status without note does not create duplicate entry
  const unchanged = appendAppointmentStatusHistory(
    checkedInApp,
    'checked_in',
    { id: 'u-staff', name: 'ธนากร มั่นคง (Staff)', role: 'staff' }
  );
  assert.equal(unchanged.statusHistory?.length, 2);
});

test('technician maintenance job workflow helpers compute progress, transitions, tasks, and workshop summary', () => {
  const defaultTasks = getDefaultTasksForServiceCategory('ev_hv_repair', 'EV');
  assert.equal(defaultTasks.length, 4);

  const job: TechnicianMaintenanceJob = {
    id: 'tj-1',
    jobCode: 'TECH-2026-001',
    licensePlate: '1กก 9999',
    customerName: 'คุณวรปรัชญ์',
    phone: '081-445-8899',
    brand: 'BYD',
    carModel: 'Seal AWD',
    vehicleType: 'EV',
    serviceCategory: 'ev_hv_repair',
    bayCode: TECH_SERVICE_BAYS[0],
    assignedTechnicianName: 'ช่างสมหมาย',
    priority: 'urgent',
    status: 'queued',
    symptomSummary: 'ตรวจเช็คระบบหล่อเย็น HV',
    tasks: defaultTasks,
    partsUsed: [],
    estimatedReadyAt: '2026-11-29 16:30',
    statusHistory: [
      {
        id: 'th-0',
        toStatus: 'queued',
        changedAt: '2026-11-29T08:00:00.000Z',
        changedByName: 'SA กมลพร',
      },
    ],
    createdAt: '2026-11-29T08:00:00.000Z',
    updatedAt: '2026-11-29T08:00:00.000Z',
  };

  assert.equal(getNextTechnicianJobStatus('queued'), 'inspecting');
  assert.equal(getNextTechnicianJobStatus('qc_testing'), 'ready_for_pickup');
  assert.equal(getNextTechnicianJobStatus('completed'), null);
  assert.equal(getTechnicianJobStatusBadgeMeta('qc_testing').isAnimated, true);
  assert.equal(getTechnicianJobStatusBadgeMeta('completed').isAnimated, false);

  const afterTask1 = toggleTechnicianTaskStep(job, defaultTasks[0].id, 'ช่างสมหมาย');
  assert.equal(calculateTechnicianJobProgress(afterTask1).completedTasks, 1);
  assert.equal(calculateTechnicianJobProgress(afterTask1).progressPercent, 25);

  const inspectingJob = transitionTechnicianJobStatus(
    afterTask1,
    'inspecting',
    { name: 'ช่างสมหมาย', role: 'staff' },
    'นำรถขึ้นลิฟต์ช่องซ่อม Bay 1'
  );
  assert.equal(inspectingJob.status, 'inspecting');
  assert.ok(inspectingJob.startedAt);
  assert.equal(inspectingJob.statusHistory.length, 2);

  const completedJob = transitionTechnicianJobStatus(
    inspectingJob,
    'completed',
    { name: 'หัวหน้าช่าง', role: 'manager' }
  );
  assert.equal(completedJob.qcPassed, true);
  assert.ok(completedJob.completedAt);
  assert.equal(calculateTechnicianJobProgress(completedJob).progressPercent, 100);

  const summary = calculateTechnicianWorkshopSummary([inspectingJob, completedJob]);
  assert.equal(summary.total, 2);
  assert.equal(summary.inProgress, 1);
  assert.equal(summary.completed, 1);
  assert.equal(summary.bayOccupancy[TECH_SERVICE_BAYS[0]]?.id, inspectingJob.id);
  assert.equal(summary.technicianWorkloads[0].technicianName, 'ช่างสมหมาย');
});

test('LINE OA CSAT survey invite creation, URL parsing, and submission builder work end-to-end', () => {
  const invite = createLineCsatSurveyInvite({
    licensePlate: '1กก 9999',
    customerName: 'คุณวรปรัชญ์ เกียรติสกุล',
    phone: '081-445-8899',
    carModel: 'BYD Seal Performance AWD',
    appointmentId: 'app-1',
    sentBy: 'กมลพร สุขเกษม (Manager)',
    originUrl: 'https://crm.example.com/',
    now: new Date('2026-11-29T10:00:00Z'),
  });

  assert.equal(invite.status, 'sent');
  assert.ok(invite.token.startsWith('CSAT-2026-'));
  assert.ok(invite.surveyUrl.includes('?csat_survey='));

  const query = new URL(invite.surveyUrl).search;
  assert.equal(parseCsatSurveyQueryParam(query), invite.token);
  assert.equal(parseCsatSurveyQueryParam('?other=1'), null);

  const msg = formatLineCsatSurveyMessage(invite, 'ศูนย์บริการ EV Care', '@evprocare');
  assert.ok(msg.title.includes('1กก 9999'));
  assert.ok(msg.bodyText.includes(invite.surveyUrl));

  const criteria: CSATCriterion[] = [
    { id: 'c1', name: 'คุณภาพบริการ', description: '', isActive: true },
    { id: 'c2', name: 'ความรวดเร็ว', description: '', isActive: true },
    { id: 'c3', name: 'ปิดใช้งาน', description: '', isActive: false },
  ];

  const rating = buildCsatRatingFromLineSubmission({
    invite,
    licensePlate: invite.licensePlate,
    customerName: invite.customerName,
    phone: invite.phone,
    lineDisplayName: 'Woraprach (LINE)',
    scores: { c1: 5, c2: 4 },
    criteria,
    comment: 'บริการดีมากครับ สะดวกผ่าน LINE OA',
    isComplaint: false,
    now: new Date('2026-11-29T10:05:00Z'),
  });

  assert.equal(rating.source, 'line_oa');
  assert.equal(rating.lineSurveyToken, invite.token);
  assert.equal(rating.lineDisplayName, 'Woraprach (LINE)');
  assert.equal(rating.averageRating, 4.5);
  assert.equal(rating.isComplaint, false);
});

test('market brand models & production years catalog supports merging, powertrain filtering, and year ranges', () => {
  const savedLegacyBrands: CarBrandItem[] = [
    { id: 'b-toyota', name: 'Toyota (โตโยต้า)', category: 'ICE', supportedPowertrains: ['ICE', 'HYBRID'], enabled: true },
    { id: 'b-byd', name: 'BYD', category: 'EV', supportedPowertrains: ['EV'], enabled: true },
    { id: 'b-isuzu', name: 'Isuzu (อีซูซุ)', category: 'ICE', supportedPowertrains: ['ICE'], enabled: false },
  ];

  const defaultCatalog = attachDefaultModelsToBrands([
    { id: 'b-toyota', name: 'Toyota (โตโยต้า)', category: 'ICE', supportedPowertrains: ['ICE', 'HYBRID'], enabled: true },
    { id: 'b-byd', name: 'BYD', category: 'EV', supportedPowertrains: ['EV'], enabled: true },
    { id: 'b-isuzu', name: 'Isuzu (อีซูซุ)', category: 'ICE', supportedPowertrains: ['ICE'], enabled: true },
  ]);

  const merged = mergeSupportedBrandsCatalog(savedLegacyBrands, defaultCatalog);
  assert.equal(merged.length, 3);
  // Preserves user's disabled flag on Isuzu while hydrating models
  const isuzu = merged.find((b) => b.id === 'b-isuzu');
  assert.equal(isuzu?.enabled, false);
  assert.ok((isuzu?.models?.length || 0) >= 2);

  // Disabled brand returns no models unless allowDisabledBrand is true
  assert.deepEqual(getModelsForBrand(merged, 'Isuzu (อีซูซุ)'), []);
  assert.ok(getModelsForBrand(merged, 'Isuzu (อีซูซุ)', 'ALL', { allowDisabledBrand: true }).length >= 2);

  // Filter Toyota models by HYBRID vs ICE
  const toyotaHybridModels = getModelsForBrand(merged, 'Toyota (โตโยต้า)', 'HYBRID');
  assert.ok(toyotaHybridModels.some((m) => m.name === 'Camry Hybrid'));
  assert.equal(toyotaHybridModels.some((m) => m.name === 'Vios'), false);

  const viosYears = getProductionYearsForModel(merged, 'Toyota (โตโยต้า)', 'Vios');
  assert.equal(viosYears[0], 2022);
  assert.equal(viosYears[viosYears.length - 1], 2013);
  assert.equal(viosYears.length, 10);

  // Every default brand entry in MARKET_BRAND_MODELS has valid year bounds
  for (const [brandId, list] of Object.entries(MARKET_BRAND_MODELS)) {
    assert.ok(list.length > 0, `Expected models for ${brandId}`);
    for (const mdl of list) {
      assert.ok(mdl.yearFrom <= mdl.yearTo, `Invalid year range for ${brandId}:${mdl.name}`);
    }
  }
});

test('calculateQuarterPartUsageAnalysis aggregates quarterly consumption and optimizes procurement reorder levels', () => {
  const refDate = new Date('2026-11-30T10:00:00Z');
  const currentQuarter = getQuarterInfoForDate(refDate, refDate);
  assert.equal(currentQuarter.quarterKey, '2026-Q4');
  assert.equal(currentQuarter.startDate, '2026-10-01');
  assert.equal(currentQuarter.endDate, '2026-12-31');
  assert.equal(currentQuarter.elapsedMonths, 2); // Oct + Nov in Q4

  const quarters = getAvailableQuarters(refDate, 4);
  assert.deepEqual(
    quarters.map((q) => q.quarterKey),
    ['2026-Q4', '2026-Q3', '2026-Q2', '2026-Q1']
  );

  const inventory: PartInventoryItem[] = [
    {
      id: 'p-crit',
      partNumber: 'HON-5W30',
      name: 'น้ำมันเครื่อง 5W-30',
      category: 'Fluids',
      vehicleType: 'ICE',
      brand: 'Honda (ฮอนด้า)',
      model: 'Civic',
      yearFrom: 2020,
      yearTo: 2026,
      stockQty: 1,
      minStockAlert: 2,
      unit: 'แกลลอน',
      costPrice: 900,
      sellingPrice: 1450,
      location: 'B-01',
      supplier: 'Honda',
      updatedAt: '2026-11-10',
    },
    {
      id: 'p-opt',
      partNumber: 'BYD-FLT01',
      name: 'กรองแอร์ BYD Seal',
      category: 'HVAC',
      vehicleType: 'EV',
      brand: 'BYD',
      model: 'Seal',
      yearFrom: 2023,
      yearTo: 2026,
      stockQty: 6,
      minStockAlert: 5,
      unit: 'ชิ้น',
      costPrice: 480,
      sellingPrice: 890,
      location: 'A-01',
      supplier: 'BYD',
      updatedAt: '2026-11-10',
    },
    {
      id: 'p-over',
      partNumber: 'MG-SLOW',
      name: 'อะไหล่สำรองระยะยาว MG',
      category: 'Body',
      vehicleType: 'EV',
      brand: 'MG',
      model: 'MG4',
      yearFrom: 2022,
      yearTo: 2026,
      stockQty: 20,
      minStockAlert: 3,
      unit: 'ชิ้น',
      costPrice: 500,
      sellingPrice: 900,
      location: 'C-01',
      supplier: 'MG',
      updatedAt: '2026-11-10',
    },
  ];

  const movements: PartUsageMovement[] = [
    // In Q4 2026
    {
      id: 'mv-q4-1',
      partId: 'p-crit',
      partNumber: 'HON-5W30',
      partName: 'น้ำมันเครื่อง 5W-30',
      brand: 'Honda (ฮอนด้า)',
      date: '2026-10-15',
      qty: 6,
      unitCost: 900,
      unitPrice: 1450,
      source: 'inventory_adjust',
    },
    // In Q3 2026 (should be excluded from Q4 analysis!)
    {
      id: 'mv-q3-old',
      partId: 'p-over',
      partNumber: 'MG-SLOW',
      partName: 'อะไหล่สำรองระยะยาว MG',
      brand: 'MG',
      date: '2026-09-10',
      qty: 10,
      unitCost: 500,
      unitPrice: 900,
      source: 'inventory_adjust',
    },
  ];

  const orders: MaintenanceOrder[] = [
    {
      id: 'mo-q4-1',
      orderNumber: 'MO-Q4-1',
      licensePlate: '1กก 9999',
      customerName: 'A',
      phone: '081',
      brand: 'BYD',
      model: 'Seal',
      year: 2024,
      serviceType: 'periodic_10k',
      orderDate: '2026-11-10',
      currentMileageKm: 20000,
      nextServiceDueMileageKm: 30000,
      technicianName: 'Staff',
      advisorName: 'Manager',
      items: [
        { id: 'i1', partId: 'p-opt', partNumber: 'BYD-FLT01', description: 'กรองแอร์ BYD Seal', itemType: 'part', qty: 4, unit: 'ชิ้น', unitPrice: 890 },
      ],
      discount: 0,
      includeVat: false,
      totalAmount: 3560,
      status: 'completed',
      createdAt: '2026-11-10',
      updatedAt: '2026-11-10',
    },
  ];

  const vehicleRecords: VehicleMaintenanceRecord[] = [
    {
      id: 'vmr-q4-1',
      vehicleId: 'v-1',
      licensePlate: '2ขข 2222',
      recordType: 'part_replacement',
      date: '2026-11-18',
      mileageKm: 15000,
      title: 'น้ำมันเครื่อง 5W-30',
      partNumber: 'HON-5W30',
      qty: 2,
      unit: 'แกลลอน',
      details: 'เปลี่ยนถ่ายตามระยะ',
      technicianName: 'Staff',
      cost: 2900,
      createdAt: '2026-11-18',
    },
  ];

  const analysis = calculateQuarterPartUsageAnalysis({
    partsInventory: inventory,
    partUsageMovements: movements,
    maintenanceOrders: orders,
    vehicleRecords,
    jobs: [],
    referenceDate: refDate,
    quarterInfo: currentQuarter,
  });

  // Top consumed part in Q4 should be HON-5W30 (6 + 2 = 8 units)
  assert.equal(analysis.rows[0].partNumber, 'HON-5W30');
  assert.equal(analysis.rows[0].consumedQty, 8);
  assert.equal(analysis.rows[0].avgMonthlyUsage, 4); // 8 / 2 elapsed months
  assert.equal(analysis.rows[0].recommendedMinLevel, 6); // ceil(4 * 1.5)
  assert.equal(analysis.rows[0].reorderStatus, 'critical');
  assert.equal(analysis.rows[0].needsMinAlertAdjustment, true);
  assert.ok(analysis.rows[0].suggestedReorderQty > 0);

  // Second consumed part: BYD-FLT01 (4 units)
  assert.equal(analysis.rows[1].partNumber, 'BYD-FLT01');
  assert.equal(analysis.rows[1].consumedQty, 4);
  assert.equal(analysis.rows[1].reorderStatus, 'optimal');

  // MG-SLOW had 0 consumption in Q4 (only Q3) & stockQty=20 -> overstock
  const mgRow = analysis.rows.find((r) => r.partNumber === 'MG-SLOW');
  assert.equal(mgRow?.consumedQty, 0);
  assert.equal(mgRow?.reorderStatus, 'overstock');

  assert.equal(analysis.summary.totalUnitsConsumed, 12);
  assert.equal(analysis.summary.criticalCount, 1);
  assert.equal(analysis.summary.overstockCount, 1);
  assert.equal(analysis.topConsumedChartData.length, 2); // 2 consumed SKUs in Q4
});

test('Issue Diagnosis full-system helpers infer EV/HYBRID/ICE powertrains, filter by Supported Car Brands, and track status history', () => {
  const brands: CarBrandItem[] = [
    { id: 'b-byd', name: 'BYD', category: 'EV', supportedPowertrains: ['EV'], enabled: true },
    { id: 'b-toyota', name: 'Toyota (โตโยต้า)', category: 'ICE', supportedPowertrains: ['ICE', 'HYBRID'], enabled: true },
    { id: 'b-isuzu', name: 'Isuzu (อีซูซุ)', category: 'ICE', supportedPowertrains: ['ICE'], enabled: true },
  ];

  assert.equal(DIAGNOSIS_SYSTEM_CATEGORIES.EV.length >= 4, true);
  assert.equal(DIAGNOSIS_SYSTEM_CATEGORIES.HYBRID.length >= 4, true);
  assert.equal(DIAGNOSIS_SYSTEM_CATEGORIES.ICE.length >= 4, true);
  assert.equal(getDefaultDiagnosticSteps('HYBRID').length, 4);
  assert.equal(getDefaultDiagnosticSteps('ICE').length, 4);

  const jobs: IssueDiagnosisJob[] = [
    {
      id: 'j-ev',
      jobNumber: 'JOB-001',
      vehicleType: 'EV',
      licensePlate: '1กก 1111',
      customerName: 'A',
      phone: '081',
      brand: 'BYD',
      model: 'Seal',
      carModel: 'BYD Seal',
      priority: 'normal',
      symptomReported: 'ชาร์จไฟช้า',
      initialDiagnosis: '',
      actionTaken: '',
      partsReplaced: [],
      technician: 'ช่างเอ',
      status: 'pending',
      totalLaborCost: 500,
      totalPartsCost: 0,
      createdAt: '2026-11-28',
    },
    {
      id: 'j-hyb',
      jobNumber: 'JOB-002',
      licensePlate: '2ขข 2222',
      customerName: 'B',
      phone: '082',
      carModel: 'Toyota Camry Hybrid',
      priority: 'urgent',
      symptomReported: 'ไฟ Check Hybrid System โชว์',
      initialDiagnosis: '',
      actionTaken: '',
      partsReplaced: [],
      technician: 'ช่างบี',
      status: 'diagnosing',
      totalLaborCost: 900,
      totalPartsCost: 600,
      createdAt: '2026-11-29',
    },
    {
      id: 'j-ice',
      jobNumber: 'JOB-003',
      vehicleType: 'ICE',
      licensePlate: '3คค 3333',
      customerName: 'C',
      phone: '083',
      brand: 'Isuzu (อีซูซุ)',
      model: 'D-Max',
      carModel: 'Isuzu D-Max',
      priority: 'high',
      symptomReported: 'เครื่องยนต์สั่น',
      initialDiagnosis: '',
      actionTaken: '',
      partsReplaced: [],
      technician: 'ช่างซี',
      status: 'completed',
      totalLaborCost: 700,
      totalPartsCost: 1200,
      createdAt: '2026-11-30',
      completedAt: '2026-11-30',
    },
  ];

  // Inference works on both explicit vehicleType and legacy carModel strings
  assert.equal(inferDiagnosisJobPowertrain(jobs[0], [], brands), 'EV');
  assert.equal(inferDiagnosisJobPowertrain(jobs[1], [], brands), 'HYBRID');
  assert.equal(inferDiagnosisJobPowertrain(jobs[2], [], brands), 'ICE');

  // Filtering by powertrain and Supported Brand ID
  assert.equal(
    filterDiagnosisJobs(jobs, { powertrainFilter: 'HYBRID' }, [], brands).map((j) => j.id).join(','),
    'j-hyb'
  );
  assert.equal(
    filterDiagnosisJobs(jobs, { brandFilter: 'b-toyota' }, [], brands).map((j) => j.id).join(','),
    'j-hyb'
  );
  assert.equal(
    filterDiagnosisJobs(jobs, { brandFilter: 'b-isuzu' }, [], brands).map((j) => j.id).join(','),
    'j-ice'
  );

  const summary = summarizeDiagnosisJobs(jobs, [], brands);
  assert.equal(summary.total, 3);
  assert.equal(summary.evCount, 1);
  assert.equal(summary.hybridCount, 1);
  assert.equal(summary.iceCount, 1);
  assert.equal(summary.openCount, 2);
  assert.equal(summary.completedCount, 1);
  assert.equal(summary.urgentCount, 1);

  // Lifecycle timeline & status history transitions
  const tl = getDiagnosisJobLifecycleTimeline('waiting_parts');
  assert.equal(tl.summaryText, '3/5');
  assert.equal(tl.steps[2].state, 'current');

  const transitioned = appendDiagnosisStatusHistory(
    jobs[1],
    'completed',
    'หัวหน้าช่าง',
    'ทดสอบขับจริงผ่านปกติ',
    new Date('2026-11-30T10:00:00Z')
  );
  assert.equal(transitioned.status, 'completed');
  assert.equal(transitioned.completedAt, '2026-11-30');
  assert.equal(transitioned.statusHistory?.length, 2);
  assert.equal(transitioned.statusHistory?.[1].fromStatus, 'diagnosing');
  assert.equal(transitioned.statusHistory?.[1].toStatus, 'completed');
});

test('getDiagnosisJobStatusHistory returns synthetic fallback and filterDiagnosisJobs supports dateFilter and licensePlateFilter', () => {
  const jobs: IssueDiagnosisJob[] = [
    {
      id: 'j-1',
      jobNumber: 'JOB-2026-0010',
      vehicleType: 'EV',
      licensePlate: '1กก 9999',
      customerName: 'คุณวรปรัชญ์',
      phone: '081',
      brand: 'BYD',
      model: 'Seal',
      carModel: 'BYD Seal',
      symptomReported: 'ชาร์จ AC ช้า',
      initialDiagnosis: '',
      actionTaken: '',
      partsReplaced: [],
      technician: 'ธนากร มั่นคง (Staff)',
      status: 'diagnosing',
      totalLaborCost: 500,
      totalPartsCost: 0,
      createdAt: '2026-11-28',
    },
    {
      id: 'j-2',
      jobNumber: 'JOB-2026-0011',
      vehicleType: 'HYBRID',
      licensePlate: '3ขข 5555',
      customerName: 'คุณกานต์พิชชา',
      phone: '089',
      brand: 'Toyota',
      model: 'Camry Hybrid',
      carModel: 'Toyota Camry Hybrid',
      symptomReported: 'เตือนระบบไฮบริด',
      initialDiagnosis: '',
      actionTaken: '',
      partsReplaced: [],
      technician: 'ช่างวิทวัส',
      status: 'completed',
      totalLaborCost: 800,
      totalPartsCost: 400,
      createdAt: '2026-11-30',
      completedAt: '2026-11-30',
      statusHistory: [
        {
          id: 'h-1',
          toStatus: 'pending',
          changedAt: '2026-11-30T08:00:00.000Z',
          changedByName: 'กมลพร สุขเกษม',
        },
        {
          id: 'h-2',
          fromStatus: 'pending',
          toStatus: 'completed',
          changedAt: '2026-11-30T11:30:00.000Z',
          changedByName: 'ช่างวิทวัส',
        },
      ],
    },
  ];

  // Fallback synthetic entry for seed job without statusHistory
  const synthHist = getDiagnosisJobStatusHistory(jobs[0]);
  assert.equal(synthHist.length, 1);
  assert.equal(synthHist[0].toStatus, 'diagnosing');
  assert.equal(synthHist[0].changedByName, 'ธนากร มั่นคง (Staff)');

  // Populated statusHistory is preserved
  const fullHist = getDiagnosisJobStatusHistory(jobs[1]);
  assert.equal(fullHist.length, 2);
  assert.equal(fullHist[1].fromStatus, 'pending');
  assert.equal(fullHist[1].toStatus, 'completed');

  // Date filter
  assert.equal(
    filterDiagnosisJobs(jobs, { dateFilter: '2026-11-30' }).map((j) => j.id).join(','),
    'j-2'
  );
  // License plate filter (ignores whitespace)
  assert.equal(
    filterDiagnosisJobs(jobs, { licensePlateFilter: '1กก9999' }).map((j) => j.id).join(','),
    'j-1'
  );
  // Combined status + date + plate
  assert.equal(
    filterDiagnosisJobs(jobs, {
      statusFilter: 'completed',
      dateFilter: '2026-11-30',
      licensePlateFilter: '3ขข',
    }).length,
    1
  );
});

test('calculateStaffMonthlyEfficiency computes ratio of completed vs assigned maintenance tasks over current month', () => {
  const staffUser: User = {
    id: 'u-staff',
    username: 'staff',
    name: 'ธนากร มั่นคง (Staff)',
    role: 'staff',
    position: 'ช่างเทคนิค EV',
  };

  const idleUser: User = {
    id: 'u-idle',
    username: 'idle',
    name: 'พนักงานใหม่ ทดสอบ',
    role: 'staff',
    position: 'CRO/CRM',
  };

  const technicianJobs: TechnicianMaintenanceJob[] = [
    {
      id: 'tj-nov',
      jobCode: 'TECH-1',
      licensePlate: '1กก 9999',
      customerName: 'A',
      phone: '081',
      brand: 'BYD',
      carModel: 'BYD Seal',
      vehicleType: 'EV',
      serviceCategory: 'periodic_maintenance',
      symptomSummary: 'เช็คระยะ',
      bayCode: 'Bay 1',
      assignedTechnicianId: 'u-staff',
      assignedTechnicianName: 'ธนากร มั่นคง (Staff)',
      priority: 'normal',
      status: 'repairing',
      estimatedReadyAt: '2026-11-29 14:00',
      tasks: [
        { id: 't1', title: 'Step 1', done: true },
        { id: 't2', title: 'Step 2', done: true },
        { id: 't3', title: 'Step 3', done: false },
        { id: 't4', title: 'Step 4', done: false },
      ],
      partsUsed: [],
      statusHistory: [],
      createdAt: '2026-11-29T08:00:00.000Z',
      updatedAt: '2026-11-29T09:00:00.000Z',
    },
    // Prior month (October) - must be excluded from 2026-11 efficiency!
    {
      id: 'tj-oct',
      jobCode: 'TECH-0',
      licensePlate: '9กก 1111',
      customerName: 'Old',
      phone: '081',
      brand: 'BYD',
      carModel: 'BYD Seal',
      vehicleType: 'EV',
      serviceCategory: 'periodic_maintenance',
      symptomSummary: 'เช็คระยะเก่า',
      bayCode: 'Bay 1',
      assignedTechnicianId: 'u-staff',
      assignedTechnicianName: 'ธนากร มั่นคง (Staff)',
      priority: 'normal',
      status: 'completed',
      estimatedReadyAt: '2026-10-15 14:00',
      tasks: [{ id: 'to1', title: 'Old Step', done: true }],
      partsUsed: [],
      statusHistory: [],
      createdAt: '2026-10-15T08:00:00.000Z',
      updatedAt: '2026-10-15T14:00:00.000Z',
    },
  ];

  const maintenanceOrders: MaintenanceOrder[] = [
    {
      id: 'mo-1',
      orderNumber: 'MO-1',
      licensePlate: '1กก 9999',
      customerName: 'A',
      phone: '081',
      brand: 'BYD',
      model: 'Seal',
      year: 2024,
      serviceType: 'periodic_10k',
      orderDate: '2026-11-20',
      currentMileageKm: 10000,
      nextServiceDueMileageKm: 20000,
      technicianName: 'ธนากร มั่นคง (Staff)',
      advisorName: 'กมลพร',
      items: [],
      discount: 0,
      includeVat: false,
      totalAmount: 1500,
      status: 'completed',
      createdAt: '2026-11-20',
      updatedAt: '2026-11-20',
    },
    // Cancelled order must be excluded
    {
      id: 'mo-cancel',
      orderNumber: 'MO-2',
      licensePlate: '2ขข 2222',
      customerName: 'B',
      phone: '082',
      brand: 'MG',
      model: 'MG4',
      year: 2024,
      serviceType: 'periodic_10k',
      orderDate: '2026-11-21',
      currentMileageKm: 10000,
      nextServiceDueMileageKm: 20000,
      technicianName: 'ธนากร มั่นคง (Staff)',
      advisorName: 'กมลพร',
      items: [],
      discount: 0,
      includeVat: false,
      totalAmount: 0,
      status: 'cancelled',
      createdAt: '2026-11-21',
      updatedAt: '2026-11-21',
    },
  ];

  const diagnosisJobs: IssueDiagnosisJob[] = [
    {
      id: 'dj-1',
      jobNumber: 'JOB-1',
      licensePlate: '1กก 9999',
      customerName: 'A',
      phone: '081',
      carModel: 'BYD Seal',
      symptomReported: 'เสียงดัง',
      initialDiagnosis: '',
      actionTaken: '',
      partsReplaced: [],
      technician: 'ธนากร มั่นคง (Staff)',
      status: 'diagnosing',
      totalLaborCost: 500,
      totalPartsCost: 0,
      createdAt: '2026-11-22',
    },
  ];

  // Expected in 2026-11:
  // technicianJobs: 2/4 tasks
  // maintenanceOrders: 1/1 completed (cancelled excluded)
  // diagnosisJobs: 0/1 completed
  // Total = 3 completed / 6 assigned = 50%
  const eff = calculateStaffMonthlyEfficiency({
    user: staffUser,
    monthKey: '2026-11',
    technicianJobs,
    maintenanceOrders,
    jobs: diagnosisJobs,
    appointments: [],
  });

  assert.equal(eff.assignedTasks, 6);
  assert.equal(eff.completedTasks, 3);
  assert.equal(eff.efficiencyPercent, 50);
  assert.equal(eff.hasAssignedTasks, true);

  const idleEff = calculateStaffMonthlyEfficiency({
    user: idleUser,
    monthKey: '2026-11',
    technicianJobs,
    maintenanceOrders,
    jobs: diagnosisJobs,
    appointments: [],
  });
  assert.equal(idleEff.assignedTasks, 0);
  assert.equal(idleEff.completedTasks, 0);
  assert.equal(idleEff.efficiencyPercent, 0);
  assert.equal(idleEff.hasAssignedTasks, false);
});




