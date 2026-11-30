/**
 * Google Apps Script (Code.gs) template for the Google Sheets Web App backend.
 * The user can copy this directly into Google Sheets -> Extensions -> Apps Script.
 */

export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * =========================================================================
 * EV Care CRM & Appointment System - Google Apps Script Web App Backend
 * ระบบจัดการฐานข้อมูลนัดหมายและลูกค้าสัมพันธ์รถยนต์ไฟฟ้าผ่าน Google Sheets
 * =========================================================================
 * 
 * วิธีการติดตั้ง (Installation Steps):
 * 1. เปิด Google Sheet เปล่า แล้วไปที่เมนู Extensions (ส่วนขยาย) > Apps Script
 * 2. ลบโค้ดเดิมทั้งหมดออก แล้ววางโค้ดชุดนี้ลงไป
 * 3. กดไอคอนแผ่นดิสก์เพื่อ Save โครงการ
 * 4. คลิกปุ่ม "Deploy" (การทำให้ใช้งานได้) สีน้ำเงินมุมขวาบน > "New deployment"
 * 5. เลือกประเภท "Web app" (เว็บแอปพลิเคชัน)
 * 6. ตั้งค่า:
 *    - Description: EV Care CRM Backend
 *    - Execute as: "Me" (ฉัน - บัญชี Google ของคุณ)
 *    - Who has access: "Anyone" (ทุกคน)
 * 7. กด "Deploy" และคัดลอก "Web App URL" (ลงท้ายด้วย /exec)
 * 8. นำ URL มากรอกในเมนู "ตั้งค่าระบบ & Google Sheets" ของระบบ EV Care CRM
 */

// ชื่อแท็บชีตต่างๆ ในระบบ
const SHEETS = {
  VEHICLES: 'EV_Vehicles',
  APPOINTMENTS: 'EV_Appointments',
  CHECKLISTS: 'EV_Checklists',
  JOBS: 'EV_IssueJobs',
  ADDONS: 'EV_AddonServices',
  CSAT: 'EV_CSATReviews',
  AUDIT: 'EV_AuditLogs',
  SETTINGS: 'EV_Settings'
};

// จัดการคำขอ GET (อ่านข้อมูล)
function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureAllSheetsExist(ss);

    const action = (e && e.parameter && e.parameter.action) || 'getAll';

    let result = {};
    if (action === 'getAll') {
      result = {
        vehicles: getSheetDataAsObjects(ss.getSheetByName(SHEETS.VEHICLES)),
        appointments: getSheetDataAsObjects(ss.getSheetByName(SHEETS.APPOINTMENTS)),
        checklists: getSheetDataAsObjects(ss.getSheetByName(SHEETS.CHECKLISTS)),
        jobs: getSheetDataAsObjects(ss.getSheetByName(SHEETS.JOBS)),
        addons: getSheetDataAsObjects(ss.getSheetByName(SHEETS.ADDONS)),
        csat: getSheetDataAsObjects(ss.getSheetByName(SHEETS.CSAT)),
        auditLogs: getSheetDataAsObjects(ss.getSheetByName(SHEETS.AUDIT)),
        settings: getSheetDataAsObjects(ss.getSheetByName(SHEETS.SETTINGS))
      };
    } else if (action === 'ping') {
      result = { status: 'ok', timestamp: new Date().toISOString(), message: 'EV Care Google Sheets Web App is connected!' };
    }

    return ContentService
      .createTextOutput(JSON.stringify({ success: true, data: result }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// จัดการคำขอ POST (บันทึก / อัปเดต / ซิงค์ข้อมูล)
function doPost(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    ensureAllSheetsExist(ss);

    const postData = JSON.parse(e.postData.contents);
    const action = postData.action;
    const payload = postData.payload;

    if (action === 'syncAll') {
      // ซิงค์บันทึกทุกตาราง
      if (payload.vehicles) overwriteSheetData(ss.getSheetByName(SHEETS.VEHICLES), payload.vehicles);
      if (payload.appointments) overwriteSheetData(ss.getSheetByName(SHEETS.APPOINTMENTS), payload.appointments);
      if (payload.checklists) overwriteSheetData(ss.getSheetByName(SHEETS.CHECKLISTS), payload.checklists);
      if (payload.jobs) overwriteSheetData(ss.getSheetByName(SHEETS.JOBS), payload.jobs);
      if (payload.addons) overwriteSheetData(ss.getSheetByName(SHEETS.ADDONS), payload.addons);
      if (payload.csat) overwriteSheetData(ss.getSheetByName(SHEETS.CSAT), payload.csat);
      if (payload.auditLogs) overwriteSheetData(ss.getSheetByName(SHEETS.AUDIT), payload.auditLogs);
      if (payload.settings) overwriteSheetData(ss.getSheetByName(SHEETS.SETTINGS), [payload.settings]);
    } else if (action === 'saveRecord') {
      const sheetName = SHEETS[postData.table] || postData.table;
      upsertRecord(ss.getSheetByName(sheetName), payload);
    }

    return ContentService
      .createTextOutput(JSON.stringify({ 
        success: true, 
        message: 'Saved to Google Sheets successfully', 
        syncedAt: new Date().toISOString() 
      }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// สร้างชีตอัตโนมัติหากยังไม่มี
function ensureAllSheetsExist(ss) {
  const defaultHeaders = {
    [SHEETS.VEHICLES]: ['id', 'licensePlate', 'province', 'customerName', 'phone', 'email', 'brand', 'model', 'color', 'year', 'vin', 'motorNumber', 'batteryCapacityKWh', 'batterySohPercent', 'currentMileageKm', 'lastServiceDate', 'lastServiceMileageKm', 'nextServiceDueDate', 'nextServiceDueMileageKm', 'notes', 'createdAt', 'updatedAt'],
    [SHEETS.APPOINTMENTS]: ['id', 'vehicleId', 'licensePlate', 'customerName', 'phone', 'carModel', 'date', 'time', 'serviceType', 'status', 'currentMileageKm', 'targetMileageKm', 'addonServiceIds', 'totalCost', 'notes', 'technicianName', 'createdAt', 'updatedAt'],
    [SHEETS.CHECKLISTS]: ['id', 'appointmentId', 'licensePlate', 'customerName', 'carModel', 'mileageKm', 'inspectionDate', 'inspectorName', 'inspectorRole', 'overallStatus', 'items', 'recommendations', 'createdAt'],
    [SHEETS.JOBS]: ['id', 'jobNumber', 'licensePlate', 'customerName', 'phone', 'carModel', 'symptomReported', 'initialDiagnosis', 'troubleCodes', 'actionTaken', 'partsReplaced', 'technician', 'status', 'totalLaborCost', 'totalPartsCost', 'createdAt', 'completedAt'],
    [SHEETS.ADDONS]: ['id', 'code', 'name', 'category', 'description', 'price', 'estimatedDurationMin', 'isActive', 'canEditAdminOnly'],
    [SHEETS.CSAT]: ['id', 'appointmentId', 'licensePlate', 'customerName', 'phone', 'ratingServiceQuality', 'ratingTechnicianKnowledge', 'ratingSpeedAndTimeliness', 'ratingFacilityCleanliness', 'ratingStaffHospitality', 'averageRating', 'comment', 'isComplaint', 'complaintCategory', 'complaintStatus', 'resolutionNote', 'createdAt'],
    [SHEETS.AUDIT]: ['id', 'timestamp', 'userId', 'userName', 'userRole', 'action', 'module', 'targetId', 'targetSummary', 'details'],
    [SHEETS.SETTINGS]: ['name', 'branch', 'phone', 'address', 'logoUrl', 'googleSheetWebAppUrl', 'autoSyncGoogleSheets', 'lastSyncTime']
  };

  Object.keys(defaultHeaders).forEach(sheetName => {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      sheet.appendRow(defaultHeaders[sheetName]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, defaultHeaders[sheetName].length).setFontWeight('bold').setBackground('#0284c7').setFontColor('#ffffff');
    }
  });
}

// ฟังก์ชันแปลงข้อมูล Sheet เป็น JSON Array
function getSheetDataAsObjects(sheet) {
  if (!sheet) return [];
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return [];

  const headers = rows[0];
  const data = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const item = {};
    headers.forEach((header, index) => {
      let val = row[index];
      // ลองแปลงฟิลด์ที่เป็น JSON string
      if (typeof val === 'string' && (val.startsWith('{') || val.startsWith('['))) {
        try { val = JSON.parse(val); } catch(e) {}
      }
      item[header] = val;
    });
    data.push(item);
  }
  return data;
}

// ฟังก์ชันเขียนทับข้อมูลในชีต
function overwriteSheetData(sheet, items) {
  if (!sheet) return;
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).clearContent();
  }
  if (!items || items.length === 0) return;

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const rowsToAdd = items.map(item => {
    return headers.map(header => {
      let val = item[header];
      if (typeof val === 'object' && val !== null) {
        val = JSON.stringify(val);
      }
      return val !== undefined ? val : '';
    });
  });

  if (rowsToAdd.length > 0) {
    sheet.getRange(2, 1, rowsToAdd.length, headers.length).setValues(rowsToAdd);
  }
}

// อัปเดตหรือเพิ่มแถว
function upsertRecord(sheet, record) {
  if (!sheet || !record || !record.id) return;
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const idColIndex = headers.indexOf('id');
  if (idColIndex === -1) return;

  const data = sheet.getDataRange().getValues();
  let foundRow = -1;
  for (let r = 1; r < data.length; r++) {
    if (data[r][idColIndex] == record.id) {
      foundRow = r + 1;
      break;
    }
  }

  const rowData = headers.map(header => {
    let val = record[header];
    if (typeof val === 'object' && val !== null) val = JSON.stringify(val);
    return val !== undefined ? val : '';
  });

  if (foundRow > 0) {
    sheet.getRange(foundRow, 1, 1, headers.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }
}
`;
