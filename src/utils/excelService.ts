import * as XLSX from 'xlsx';
import {
  Vehicle,
  Appointment,
  User,
  EVChecklistInspection,
  IssueDiagnosisJob,
  AddonProduct,
  CSATRating,
  AuditLog,
  OrganizationSettings,
} from '../types';

export interface FullBackupPayload {
  vehicles: Vehicle[];
  appointments: Appointment[];
  users: User[];
  checklists: EVChecklistInspection[];
  jobs: IssueDiagnosisJob[];
  addons: AddonProduct[];
  ratings: CSATRating[];
  auditLogs: AuditLog[];
  settings?: OrganizationSettings;
}

/**
 * Generates and downloads an Excel (.xlsx) file containing all system tables.
 */
export function exportDatabaseToExcel(
  data: FullBackupPayload,
  customFilename?: string
): { success: boolean; filename: string; totalRecords: number } {
  try {
    const wb = XLSX.utils.book_new();

    // 1. Vehicles Sheet
    const vehicleRows = data.vehicles.map((v) => ({
      'รหัส (ID)': v.id,
      'ทะเบียนรถ': v.licensePlate,
      'จังหวัด': v.province,
      'ชื่อเจ้าของรถ': v.customerName,
      'เบอร์โทร': v.phone,
      'อีเมล': v.email || '',
      'ยี่ห้อ (Brand)': v.brand,
      'รุ่น (Model)': v.model,
      'สี': v.color,
      'ปีจดทะเบียน': v.year,
      'เลขตัวถัง (VIN)': v.vin,
      'เลขมอเตอร์/เครื่อง': v.motorNumber,
      'ความจุแบตเตอรี่ (kWh)': v.batteryCapacityKWh,
      'สุขภาพแบต SOH (%)': v.batterySohPercent,
      'เลขไมล์ปัจจุบัน (กม.)': v.currentMileageKm,
      'เช็คระยะล่าสุด': v.lastServiceDate || '',
      'ไมล์ที่เช็คล่าสุด': v.lastServiceMileageKm || '',
      'กำหนดเช็คถัดไป': v.nextServiceDueDate,
      'ไมล์กำหนดเช็คถัดไป': v.nextServiceDueMileageKm,
      'หมายเหตุ': v.notes || '',
    }));
    const wsVehicles = XLSX.utils.json_to_sheet(vehicleRows);
    XLSX.utils.book_append_sheet(wb, wsVehicles, 'Vehicles');

    // 2. Appointments Sheet
    const appointmentRows = data.appointments.map((a) => ({
      'รหัสการนัด (ID)': a.id,
      'ทะเบียนรถ': a.licensePlate,
      'รุ่นรถ': a.carModel,
      'ชื่อลูกค้า': a.customerName,
      'เบอร์โทร': a.phone,
      'วันที่นัด': a.date,
      'เวลานัด': a.time,
      'ประเภทการเข้ารับบริการ': a.serviceType,
      'สถานะ': a.status,
      'เลขไมล์วันนัด (กม.)': a.currentMileageKm,
      'เป้าหมายระยะ (กม.)': a.targetMileageKm,
      'ค่าบริการรวม (บาท)': a.totalCost,
      'ช่างผู้ดูแล': a.technicianName || '',
      'หมายเหตุ': a.notes || '',
      'วันที่สร้าง': a.createdAt,
    }));
    const wsAppointments = XLSX.utils.json_to_sheet(appointmentRows);
    XLSX.utils.book_append_sheet(wb, wsAppointments, 'Appointments');

    // 3. Staff Users Sheet
    const userRows = data.users.map((u) => ({
      'User ID': u.id,
      'Username': u.username,
      'ชื่อ-นามสกุล': u.name,
      'ตำแหน่ง': u.position,
      'เบอร์โทร': u.phone || '',
      'บทบาทสิทธิ์ (Role)': u.role,
      'วันที่ลงทะเบียน': u.registeredAt || '',
    }));
    const wsUsers = XLSX.utils.json_to_sheet(userRows);
    XLSX.utils.book_append_sheet(wb, wsUsers, 'StaffUsers');

    // 4. Addon Services Sheet
    const addonRows = data.addons.map((ad) => ({
      'รหัสบริการ': ad.code,
      'ชื่อบริการเสริม': ad.name,
      'หมวดหมู่': ad.category,
      'ราคา (บาท)': ad.price,
      'เวลาโดยประมาณ (นาที)': ad.estimatedDurationMin,
      'สถานะเปิดใช้': ad.isActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน',
      'รายละเอียด': ad.description,
    }));
    const wsAddons = XLSX.utils.json_to_sheet(addonRows);
    XLSX.utils.book_append_sheet(wb, wsAddons, 'AddonServices');

    // 5. EV Inspections Sheet
    const inspectionRows = data.checklists.map((c) => ({
      'รหัสใบตรวจ': c.id,
      'ทะเบียนรถ': c.licensePlate,
      'ชื่อลูกค้า': c.customerName,
      'รุ่นรถ': c.carModel,
      'เลขไมล์': c.mileageKm,
      'วันที่ตรวจ': c.inspectionDate,
      'ผู้ตรวจเช็ค': c.inspectorName,
      'ผลประเมินรวม': c.overallStatus,
      'ข้อเสนอแนะ': c.recommendations || '',
    }));
    const wsInspections = XLSX.utils.json_to_sheet(inspectionRows);
    XLSX.utils.book_append_sheet(wb, wsInspections, 'EV_Inspections');

    // 6. CSAT Reviews Sheet
    const csatRows = data.ratings.map((r) => ({
      'รหัสประเมิน': r.id,
      'ทะเบียนรถ': r.licensePlate,
      'ลูกค้า': r.customerName,
      'เบอร์โทร': r.phone,
      'คะแนนเฉลี่ย (1-5)': r.averageRating,
      'ข้อร้องเรียน': r.isComplaint ? 'ใช่' : 'ไม่ใช่',
      'สถานะข้อร้องเรียน': r.complaintStatus || '-',
      'ความคิดเห็น': r.comment,
      'วันที่บันทึก': r.createdAt,
    }));
    const wsCSAT = XLSX.utils.json_to_sheet(csatRows);
    XLSX.utils.book_append_sheet(wb, wsCSAT, 'CSATReviews');

    // 7. Audit Log Sheet
    const auditRows = data.auditLogs.slice(0, 500).map((l) => ({
      'วันเวลา': l.timestamp,
      'ผู้ดำเนินการ': l.userName,
      'บทบาท': l.userRole,
      'โมดูล': l.module,
      'การกระทำ': l.action,
      'เป้าหมาย': l.targetSummary,
      'รายละเอียด': l.details,
    }));
    const wsAudit = XLSX.utils.json_to_sheet(auditRows);
    XLSX.utils.book_append_sheet(wb, wsAudit, 'AuditTrail');

    // Generate filename
    const nowStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = customFilename?.trim()
      ? customFilename.endsWith('.xlsx')
        ? customFilename
        : `${customFilename}.xlsx`
      : `EV_CRM_FullBackup_${nowStr}.xlsx`;

    // Download in browser
    XLSX.writeFile(wb, filename);

    const totalRecords =
      data.vehicles.length +
      data.appointments.length +
      data.users.length +
      data.addons.length +
      data.checklists.length;

    return { success: true, filename, totalRecords };
  } catch (error) {
    console.error('Error exporting to Excel:', error);
    return { success: false, filename: '', totalRecords: 0 };
  }
}

/**
 * Reads an uploaded Excel file (.xlsx or .csv) and parses Vehicles and Appointments.
 */
export async function parseExcelImportFile(file: File): Promise<{
  success: boolean;
  importedVehicles: Partial<Vehicle>[];
  importedAppointments: Partial<Appointment>[];
  rawSheetNames: string[];
  message: string;
}> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const wb = XLSX.read(arrayBuffer, { type: 'array' });
    const rawSheetNames = wb.SheetNames;

    const importedVehicles: Partial<Vehicle>[] = [];
    const importedAppointments: Partial<Appointment>[] = [];

    // Check each sheet
    for (const sheetName of wb.SheetNames) {
      const sheet = wb.Sheets[sheetName];
      const rows: any[] = XLSX.utils.sheet_to_json(sheet);

      if (!rows || rows.length === 0) continue;

      const firstRow = rows[0];
      const keys = Object.keys(firstRow).map((k) => k.toLowerCase());

      // If it looks like Vehicles sheet
      const isVehicleSheet =
        sheetName.toLowerCase().includes('vehicle') ||
        keys.some((k) => k.includes('ทะเบียน') || k.includes('licenseplate') || k.includes('vin'));

      if (isVehicleSheet) {
        for (const row of rows) {
          const plate =
            row['ทะเบียนรถ'] ||
            row['licensePlate'] ||
            row['LicensePlate'] ||
            row['ทะเบียน'] ||
            row['Plate'];

          if (plate) {
            importedVehicles.push({
              licensePlate: String(plate).trim(),
              province: row['จังหวัด'] || row['province'] || 'กรุงเทพมหานคร',
              customerName: row['ชื่อเจ้าของรถ'] || row['customerName'] || row['CustomerName'] || 'ลูกค้า EV',
              phone: String(row['เบอร์โทร'] || row['phone'] || row['Phone'] || '-'),
              email: row['อีเมล'] || row['email'] || '',
              brand: row['ยี่ห้อ (Brand)'] || row['brand'] || row['Brand'] || 'BYD',
              model: row['รุ่น (Model)'] || row['model'] || row['Model'] || 'EV Standard',
              color: row['สี'] || row['color'] || 'ขาว',
              year: Number(row['ปีจดทะเบียน'] || row['year']) || new Date().getFullYear(),
              vin: row['เลขตัวถัง (VIN)'] || row['vin'] || `EV${Date.now().toString().slice(-6)}`,
              motorNumber: row['เลขมอเตอร์/เครื่อง'] || row['motorNumber'] || '',
              batteryCapacityKWh: Number(row['ความจุแบตเตอรี่ (kWh)'] || row['batteryCapacityKWh']) || 60,
              batterySohPercent: Number(row['สุขภาพแบต SOH (%)'] || row['batterySohPercent']) || 99,
              currentMileageKm: Number(row['เลขไมล์ปัจจุบัน (กม.)'] || row['currentMileageKm']) || 10000,
              notes: row['หมายเหตุ'] || row['notes'] || '',
            });
          }
        }
      }

      // If it looks like Appointments sheet
      const isAppointmentSheet =
        sheetName.toLowerCase().includes('appointment') ||
        keys.some((k) => k.includes('วันที่นัด') || k.includes('date') || k.includes('นัดหมาย'));

      if (isAppointmentSheet) {
        for (const row of rows) {
          const plate =
            row['ทะเบียนรถ'] ||
            row['licensePlate'] ||
            row['LicensePlate'] ||
            row['ทะเบียน'];
          const date = row['วันที่นัด'] || row['date'] || row['Date'];

          if (plate && date) {
            importedAppointments.push({
              licensePlate: String(plate).trim(),
              carModel: row['รุ่นรถ'] || row['carModel'] || 'EV Car',
              customerName: row['ชื่อลูกค้า'] || row['customerName'] || 'ลูกค้า EV',
              phone: String(row['เบอร์โทร'] || row['phone'] || '-'),
              date: String(date).trim(),
              time: String(row['เวลานัด'] || row['time'] || '09:30'),
              serviceType: (row['ประเภทการเข้ารับบริการ'] || row['serviceType'] || 'periodic_10k') as any,
              status: (row['สถานะ'] || row['status'] || 'scheduled') as any,
              currentMileageKm: Number(row['เลขไมล์วันนัด (กม.)'] || row['currentMileageKm']) || 10000,
              targetMileageKm: Number(row['เป้าหมายระยะ (กม.)'] || row['targetMileageKm']) || 20000,
              notes: row['หมายเหตุ'] || row['notes'] || '',
            });
          }
        }
      }
    }

    return {
      success: true,
      importedVehicles,
      importedAppointments,
      rawSheetNames,
      message: `อ่านข้อมูลสำเร็จ พบข้อมูลรถยนต์ ${importedVehicles.length} รายการ และนัดหมาย ${importedAppointments.length} รายการ`,
    };
  } catch (error: any) {
    console.error('Error parsing Excel import:', error);
    return {
      success: false,
      importedVehicles: [],
      importedAppointments: [],
      rawSheetNames: [],
      message: error?.message || 'ไม่สามารถเปิดอ่านไฟล์ Excel ได้ โปรดตรวจสอบรูปแบบไฟล์',
    };
  }
}
