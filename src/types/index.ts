export type Role = 'admin' | 'manager' | 'staff';

export type PermissionAction = 'edit' | 'view' | 'hide' | 'save';

export interface ModulePermissions {
  moduleId: string;
  moduleName: string;
  admin: PermissionAction[];
  manager: PermissionAction[];
  staff: PermissionAction[];
}

export interface ModuleContent {
  moduleId: string;
  moduleName: string;
  title: string;
  subtitle: string;
  description: string;
}

export interface CarBrandModelItem {
  id: string;
  name: string;
  powertrain: VehiclePowertrainType;
  yearFrom: number;
  yearTo: number;
  enabled?: boolean;
}

export interface CarBrandItem {
  id: string;
  name: string;
  category: 'EV' | 'ICE' | 'HYBRID';
  supportedPowertrains?: VehiclePowertrainType[];
  enabled: boolean;
  models?: CarBrandModelItem[];
}

export interface CSATCriterion {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
}

export type VehiclePowertrainType = 'EV' | 'ICE' | 'HYBRID';

export interface InspectionStandardItem {
  id: string;
  vehicleType?: VehiclePowertrainType; // 'EV' | 'ICE' | 'HYBRID' (default 'EV')
  category: string;
  name: string;
  description?: string;
  standardValue?: string;
}

export interface User {
  id: string;
  username: string;
  password?: string;
  name: string;
  phone?: string;
  role: Role;
  position: string;
  avatar?: string;
  registeredAt?: string;
  restrictedModules?: string[]; // กำหนดข้อจำกัดสิทธิ์พนักงานเฉพาะบุคคล
}

export interface LineOASettings {
  channelId: string;
  channelAccessToken: string;
  channelSecret: string;
  lineOfficialId: string; // e.g. "@evprocare"
  autoSendAppointmentReminder: boolean;
  autoSendInspectionCompleted: boolean;
  welcomeMessage: string;
  reminderLeadHours: number; // e.g. 24 hours before
  isConnected: boolean;
}

export interface LineNotificationLog {
  id: string;
  timestamp: string;
  recipientPhone: string;
  recipientName: string;
  licensePlate: string;
  notificationType:
    | 'appointment_reminder'
    | 'inspection_completed'
    | 'urgent_repair_update'
    | 'battery_report'
    | 'csat_survey_invite';
  messagePreview: string;
  status: 'sent' | 'failed' | 'queued';
  sentBy: string;
}

export interface Vehicle {
  id: string;
  licensePlate: string; // ทะเบียนรถ e.g. "1กก 9999"
  province: string; // จังหวัด
  customerName: string; // ชื่อเจ้าของรถ
  phone: string; // เบอร์โทร
  email: string; // อีเมล
  brand: string; // ยี่ห้อ e.g. "BYD", "Tesla", "MG", "Toyota"
  model: string; // รุ่น e.g. "Seal Performance AWD"
  vehicleType?: VehiclePowertrainType; // 'EV' | 'ICE' | 'HYBRID'
  fuelType?: string; // ประเภทเชื้อเพลิง เช่น ไฟฟ้าล้วน, เบนซิน, ดีเซล, เบนซิน-ไฮบริด
  engineDisplacementCc?: number; // ขนาดความจุกระบอกสูบ (cc) สำหรับ ICE/Hybrid
  color: string;
  year: number;
  vin: string; // เลขตัวถัง
  motorNumber: string; // เลขมอเตอร์ไฟฟ้า / เครื่องยนต์
  batteryCapacityKWh: number; // ความจุแบตเตอรี่ (kWh)
  batterySohPercent: number; // State of Health (%)
  currentMileageKm: number; // เลขไมล์ปัจจุบัน
  lastServiceDate?: string; // วันที่เข้าเช็คล่าสุด YYYY-MM-DD
  lastServiceMileageKm?: number; // เลขไมล์ที่เข้าเช็คล่าสุด
  nextServiceDueDate: string; // กำหนดเช็คระยะครั้งถัดไป (ทุก 6 เดือน หรือ 1 ปี)
  nextServiceDueMileageKm: number; // กำหนดเช็คระยะครั้งถัดไป (+10,000 km)
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentStatusHistoryEntry {
  id: string;
  fromStatus?: Appointment['status'];
  toStatus: Appointment['status'];
  changedAt: string;
  changedByUserId?: string;
  changedByName: string;
  changedByRole?: Role;
  note?: string;
}

export interface Appointment {
  id: string;
  vehicleId: string;
  licensePlate: string;
  customerName: string;
  phone: string;
  carModel: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  serviceType: 'periodic_6m' | 'periodic_10k' | 'periodic_1y' | 'urgent_repair' | 'battery_diagnostic' | 'addon_only';
  status: 'scheduled' | 'checked_in' | 'in_progress' | 'completed' | 'cancelled';
  statusHistory?: AppointmentStatusHistoryEntry[];
  currentMileageKm: number;
  targetMileageKm: number;
  addonServiceIds: string[];
  totalCost: number;
  notes?: string;
  technicianName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EVChecklistInspection {
  id: string;
  appointmentId?: string;
  vehicleType?: VehiclePowertrainType; // 'EV' | 'ICE' | 'HYBRID' (default 'EV')
  licensePlate: string;
  customerName: string;
  carModel: string;
  mileageKm: number;
  inspectionDate: string;
  inspectorName: string;
  inspectorRole: string;
  overallStatus: 'passed' | 'warning' | 'failed';
  items: {
    category: string;
    name: string;
    status: 'pass' | 'warn' | 'fail' | 'na';
    value?: string;
    note?: string;
  }[];
  recommendations?: string;
  createdAt: string;
}

export interface DiagnosisCheckStep {
  id: string;
  label: string;
  result: 'pending' | 'normal' | 'abnormal';
  note?: string;
}

export interface DiagnosisStatusHistoryEntry {
  id: string;
  fromStatus?: IssueDiagnosisJob['status'];
  toStatus: IssueDiagnosisJob['status'];
  changedAt: string;
  changedByName: string;
  note?: string;
}

export interface IssueDiagnosisJob {
  id: string;
  jobNumber: string;
  vehicleId?: string;
  vehicleType?: VehiclePowertrainType; // 'EV' | 'HYBRID' | 'ICE'
  licensePlate: string;
  customerName: string;
  phone: string;
  brand?: string;
  model?: string;
  year?: number;
  mileageKm?: number;
  carModel: string;
  systemCategory?: string;
  priority?: 'normal' | 'high' | 'urgent';
  symptomReported: string; // อาการที่ลูกค้าแจ้ง
  initialDiagnosis: string; // การวินิจฉัยเบื้องต้น
  troubleCodes?: string; // รหัส DTC เช่น P0A80, B1102
  actionTaken: string; // การแก้ไขปัญหา
  partsReplaced: {
    partId?: string;
    partNumber?: string;
    name: string;
    qty: number;
    unitPrice: number;
  }[];
  diagnosticChecklist?: DiagnosisCheckStep[];
  statusHistory?: DiagnosisStatusHistoryEntry[];
  technician: string;
  status: 'pending' | 'diagnosing' | 'waiting_parts' | 'testing' | 'completed';
  totalLaborCost: number;
  totalPartsCost: number;
  estimatedReadyDate?: string;
  createdAt: string;
  updatedAt?: string;
  completedAt?: string;
}

export interface AddonProduct {
  id: string;
  code: string;
  name: string;
  category: 'cleaning' | 'protection' | 'hvac' | 'detailing' | 'accessories';
  description: string;
  price: number;
  estimatedDurationMin: number;
  isActive: boolean;
  canEditAdminOnly: boolean;
  imageUrl?: string;
}

export interface CSATRating {
  id: string;
  appointmentId?: string;
  licensePlate: string;
  customerName: string;
  phone: string;
  ratingScores?: Record<string, number>; // Dynamic criterionId -> 1..5
  ratingServiceQuality: number; // 1-5 fallback
  ratingTechnicianKnowledge: number; // 1-5 fallback
  ratingSpeedAndTimeliness: number; // 1-5 fallback
  ratingFacilityCleanliness: number; // 1-5 fallback
  ratingStaffHospitality: number; // 1-5 fallback
  averageRating: number;
  comment: string;
  isComplaint: boolean;
  complaintCategory?: 'delay' | 'technician_issue' | 'pricing' | 'cleanliness' | 'other';
  complaintStatus?: 'pending' | 'investigating' | 'resolved';
  resolutionNote?: string;
  source?: 'staff_portal' | 'line_oa';
  lineSurveyToken?: string;
  lineDisplayName?: string;
  submittedViaLineAt?: string;
  createdAt: string;
}

export interface LineCSATSurveyInvite {
  id: string;
  token: string;
  licensePlate: string;
  customerName: string;
  phone: string;
  carModel: string;
  appointmentId?: string;
  sentAt: string;
  sentBy: string;
  status: 'sent' | 'completed';
  surveyUrl: string;
  completedAt?: string;
  ratingId?: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: Role;
  action: 'create' | 'update' | 'delete' | 'sync' | 'admin_approval';
  module: string;
  targetId: string;
  targetSummary: string;
  details: string;
  ipAddress?: string;
}

export interface OrganizationSettings {
  name: string; // ชื่อหน่วยงาน / ศูนย์บริการ
  branch: string;
  phone: string;
  address: string;
  logoUrl: string; // URL หรือ Base64 SVG/PNG
  evWarrantyBrandSupport: string[];
  googleSheetWebAppUrl: string; // Web App Script Deployment URL
  autoSyncGoogleSheets: boolean;
  lastSyncTime?: string;
  // Excel Backup Settings
  backupFolderPath?: string;
  autoBackupEnabled?: boolean;
  autoBackupTime?: string; // e.g. "18:00"
  lastBackupDate?: string;
}

// คลังอะไหล่ / สต๊อกอะไหล่ (กำหนดตาม ยี่ห้อ, รุ่น, ปี)
export interface PartInventoryItem {
  id: string;
  partNumber: string; // รหัสอะไหล่ / SKU
  name: string; // ชื่ออะไหล่
  category: string; // หมวดหมู่อะไหล่
  vehicleType: VehiclePowertrainType | 'ALL';
  brand: string; // ยี่ห้อรถ e.g. "BYD", "Tesla", "Toyota", "Honda"
  model: string; // รุ่นรถ e.g. "Seal", "Model Y", "Camry Hybrid"
  yearFrom: number; // ปีเริ่มต้น e.g. 2022
  yearTo: number; // ปีสิ้นสุด e.g. 2025
  stockQty: number; // จำนวนคงเหลือ
  minStockAlert: number; // จุดแจ้งเตือนขั้นต่ำ
  unit: string; // หน่วยนับ เช่น ชิ้น, ชุด, ลิตร
  costPrice: number; // ราคาทุน
  sellingPrice: number; // ราคาขาย/เบิกใช้
  location: string; // ตำแหน่งชั้นวาง เช่น A-01
  supplier: string; // ซัพพลายเออร์
  notes?: string;
  updatedAt: string;
}

// ระบบเคลมอะไหล่ (Parts Claim)
export interface PartClaimRecord {
  id: string;
  claimNumber: string; // เลขที่ใบเคลม เช่น CLM-2026-001
  licensePlate: string; // ทะเบียนรถลูกค้า
  customerName: string;
  phone: string;
  brand: string;
  model: string;
  year: number;
  partId?: string; // เชื่อมโยงกับคลังอะไหล่ (ถ้ามี)
  partNumber: string;
  partName: string;
  qty: number;
  claimType: 'warranty_manufacturer' | 'supplier_defect' | 'goodwill' | 'insurance';
  claimDate: string; // YYYY-MM-DD
  symptomOrReason: string; // อาการเสีย / สาเหตุที่ขอเคลม
  serialNumberOld?: string; // S/N อะไหล่เดิมที่ถอด
  serialNumberNew?: string; // S/N อะไหล่ใหม่ที่ติดตั้ง
  supplierOrManufacturer: string; // บริษัทผู้รับเคลม
  status: 'draft' | 'submitted' | 'approved' | 'parts_arrived' | 'completed' | 'rejected';
  estimatedCost: number;
  technicianName: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

// บันทึกประวัติการซ่อมบำรุง / เปลี่ยนอะไหล่ ในระบบฐานข้อมูลรถยนต์
export interface VehicleMaintenanceRecord {
  id: string;
  vehicleId: string;
  licensePlate: string;
  recordType: 'maintenance' | 'part_replacement';
  date: string; // YYYY-MM-DD
  mileageKm: number;
  title: string; // หัวข้องานซ่อม หรือ ชื่ออะไหล่ที่เปลี่ยน
  partNumber?: string;
  qty?: number;
  unit?: string;
  details: string; // รายละเอียดการดำเนินการ
  technicianName: string;
  cost: number;
  warrantyMonths?: number; // รับประกันอะไหล่ (เดือน)
  nextDueMileageKm?: number; // รอบถัดไป (กม.)
  nextDueDate?: string; // รอบถัดไป (วันที่)
  nextRecommendation?: string; // คำแนะนำสำหรับการบำรุงรักษาในรอบถัดไป
  createdAt: string;
}

// ใบสั่งซ่อมบำรุงและเช็คระยะ (Maintenance & Periodic Checkup Order)
export interface MaintenanceOrderItem {
  id: string;
  partId?: string;
  partNumber?: string;
  description: string;
  itemType: 'service' | 'part';
  qty: number;
  unit: string;
  unitPrice: number;
}

export interface MaintenanceOrder {
  id: string;
  orderNumber: string; // e.g. MO-2026-001
  appointmentId?: string;
  vehicleId?: string;
  licensePlate: string;
  customerName: string;
  phone: string;
  brand: string;
  model: string;
  year: number;
  vin?: string;
  serviceType: Appointment['serviceType'];
  orderDate: string; // YYYY-MM-DD
  estimatedCompletionTime?: string;
  currentMileageKm: number;
  nextServiceDueMileageKm: number;
  technicianName: string;
  advisorName: string;
  items: MaintenanceOrderItem[];
  discount: number;
  includeVat: boolean;
  totalAmount: number;
  status: 'open' | 'in_progress' | 'completed' | 'cancelled';
  notes?: string;
  recommendations?: string;
  createdAt: string;
  updatedAt: string;
}

// ระบบ KPI ของพนักงานทุกตำแหน่งที่ลงทะเบียนในระบบ
export interface StaffKPIRecord {
  id: string;
  userId: string;
  monthKey: string; // YYYY-MM e.g. "2026-11"
  targetJobsCount: number; // เป้าหมายจำนวนงานต่อเดือน
  targetRevenue: number; // เป้าหมายยอดบริการ/รายได้ต่อเดือน (บาท)
  attendanceScore: number; // ความตรงต่อเวลาและวินัย (0-100)
  qualityScore: number; // คุณภาพงาน / มาตรฐานความถูกต้อง (0-100)
  serviceScore: number; // การบริการลูกค้าและประสานงานทีม (0-100)
  weightActivity: number; // น้ำหนักผลงานจริง (%)
  weightAttendance: number; // น้ำหนักความตรงต่อเวลา (%)
  weightQuality: number; // น้ำหนักคุณภาพงาน (%)
  weightService: number; // น้ำหนักการบริการ (%)
  evaluatorName?: string;
  notes?: string;
  updatedAt: string;
}

// ประวัติการเบิกจ่าย / ใช้อะไหล่รายเดือนสำหรับวิเคราะห์แนวโน้มสต๊อกแบบเรียลไทม์
export interface PartUsageMovement {
  id: string;
  partId: string;
  partNumber: string;
  partName: string;
  brand: string;
  vehicleType?: VehiclePowertrainType | 'ALL';
  qty: number;
  unitCost?: number;
  unitPrice: number;
  date: string; // YYYY-MM-DD
  source: 'inventory_issue' | 'inventory_adjust' | 'maintenance_order' | 'technician_job';
  referenceCode?: string;
  actorName?: string;
  recordedBy?: string;
}

// ระบบสถานะงานซ่อมบำรุงของช่างเทคนิคแบบเต็มระบบ
export type TechnicianJobStatus =
  | 'queued'
  | 'inspecting'
  | 'waiting_parts'
  | 'repairing'
  | 'qc_testing'
  | 'ready_for_pickup'
  | 'completed'
  | 'on_hold';

export type TechnicianServiceCategory =
  | 'periodic_maintenance'
  | 'ev_hv_repair'
  | 'diagnostic_repair'
  | 'body_detailing'
  | 'warranty_claim';

export interface TechnicianTaskStep {
  id: string;
  title: string;
  done: boolean;
  completedBy?: string;
  completedAt?: string;
}

export interface TechnicianJobPartItem {
  id: string;
  partId?: string;
  partNumber?: string;
  partName: string;
  qty: number;
  unit: string;
  unitPrice?: number;
  status: 'requested' | 'issued' | 'installed';
}

export interface TechnicianStatusHistoryEntry {
  id: string;
  fromStatus?: TechnicianJobStatus;
  toStatus: TechnicianJobStatus;
  changedAt: string;
  changedByName: string;
  changedByRole?: Role;
  note?: string;
}

export interface TechnicianMaintenanceJob {
  id: string;
  jobCode: string; // e.g. TMJ-2026-001
  appointmentId?: string;
  maintenanceOrderId?: string;
  vehicleId?: string;
  licensePlate: string;
  customerName: string;
  phone: string;
  carModel: string;
  brand: string;
  vehicleType: VehiclePowertrainType;
  serviceCategory: TechnicianServiceCategory;
  symptomSummary: string;
  bayCode: string;
  assignedTechnicianId?: string;
  assignedTechnicianName: string;
  priority: 'normal' | 'high' | 'urgent' | 'vip';
  status: TechnicianJobStatus;
  estimatedDurationMin?: number;
  startedAt?: string;
  estimatedReadyAt: string;
  scheduledDate?: string; // YYYY-MM-DD
  completedAt?: string;
  tasks: TechnicianTaskStep[];
  partsUsed: TechnicianJobPartItem[];
  technicianNotes?: string;
  qcInspectorName?: string;
  qcPassed?: boolean;
  customerNotifiedViaLine?: boolean;
  statusHistory: TechnicianStatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

