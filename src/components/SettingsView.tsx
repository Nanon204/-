import React, { useState, useEffect } from 'react';
import {
  Settings,
  Image as ImageIcon,
  Building,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Copy,
  ExternalLink,
  RefreshCw,
  Save,
  Zap,
  Upload,
  Download,
  Folder,
  Clock,
  Calendar,
  FileText,
  Database,
  ArrowDownToLine,
  Layers,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  OrganizationSettings,
  User as AppUser,
  Vehicle,
  Appointment,
  AddonProduct,
  EVChecklistInspection,
  IssueDiagnosisJob,
  CSATRating,
  AuditLog,
} from '../types';
import { GOOGLE_APPS_SCRIPT_CODE } from '../utils/googleSheetsTemplate';
import { testGoogleSheetsConnection } from '../utils/storage';
import { exportDatabaseToExcel, parseExcelImportFile } from '../utils/excelService';

interface SettingsViewProps {
  settings: OrganizationSettings;
  onSaveSettings: (settings: OrganizationSettings) => void;
  onResetDatabaseToEmpty?: () => void;
  onFullSyncGoogleSheets: () => void;
  isSyncing: boolean;
  currentUser: AppUser;
  vehicles?: Vehicle[];
  appointments?: Appointment[];
  allUsers?: AppUser[];
  addons?: AddonProduct[];
  checklists?: EVChecklistInspection[];
  jobs?: IssueDiagnosisJob[];
  ratings?: CSATRating[];
  auditLogs?: AuditLog[];
  onImportData?: (imported: { vehicles: Partial<Vehicle>[]; appointments: Partial<Appointment>[] }) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaveSettings,
  onResetDatabaseToEmpty,
  onFullSyncGoogleSheets,
  isSyncing,
  currentUser,
  vehicles = [],
  appointments = [],
  allUsers = [],
  addons = [],
  checklists = [],
  jobs = [],
  ratings = [],
  auditLogs = [],
  onImportData,
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'sheets' | 'backup' | 'import'>('profile');
  const [formData, setFormData] = useState<OrganizationSettings>(settings);
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);

  // Sync formData whenever parent settings change (e.g. after Reset to Initial Empty State)
  useEffect(() => {
    setFormData(settings);
  }, [settings]);

  // Excel Import state
  const [importingFile, setImportingFile] = useState(false);
  const [importSummary, setImportSummary] = useState<string | null>(null);
  const [parsedData, setParsedData] = useState<{
    vehicles: Partial<Vehicle>[];
    appointments: Partial<Appointment>[];
  } | null>(null);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 3000);
  };

  const handleTestConnection = async () => {
    setTestingConnection(true);
    setTestResult(null);
    const res = await testGoogleSheetsConnection(formData.googleSheetWebAppUrl);
    setTestingConnection(false);
    setTestResult(res);
  };

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    onSaveSettings(formData);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleConfirmResetDatabase = () => {
    onResetDatabaseToEmpty?.();
    setIsResetConfirmOpen(false);
    setTestResult(null);
    setParsedData(null);
    setImportSummary(null);
    setSaveSuccess(false);
    setResetSuccess(true);
    setTimeout(() => setResetSuccess(false), 5000);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setFormData((prev) => ({ ...prev, logoUrl: reader.result as string }));
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Export full database to Excel workbook
  const handleExportExcel = () => {
    exportDatabaseToExcel({
      vehicles,
      appointments,
      users: allUsers,
      addons,
      checklists,
      jobs,
      ratings,
      auditLogs,
      settings: formData,
    });
    setFormData((prev) => ({
      ...prev,
      lastBackupDate: new Date().toLocaleString('th-TH'),
    }));
    onSaveSettings({
      ...formData,
      lastBackupDate: new Date().toLocaleString('th-TH'),
    });
  };

  // Import Excel / CSV File
  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportingFile(true);
    setImportSummary(null);
    setParsedData(null);

    try {
      const result = await parseExcelImportFile(file);
      setImportSummary(result.message);
      setParsedData({
        vehicles: result.importedVehicles,
        appointments: result.importedAppointments,
      });
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาดในการอ่านไฟล์: ${err?.message || err}`);
    } finally {
      setImportingFile(false);
    }
  };

  const handleConfirmImport = () => {
    if (!parsedData || !onImportData) return;
    onImportData(parsedData);
    alert(`นำเข้าข้อมูลเรียบร้อยแล้ว: รถยนต์ ${parsedData.vehicles.length} คัน, นัดหมาย ${parsedData.appointments.length} รายการ`);
    setParsedData(null);
    setImportSummary(null);
  };

  return (
    <div className="space-y-6">
      {/* Title & Global Save */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-400">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-zinc-100">
                  ตั้งค่าระบบ โลโก้ Google Sheets และสำรองข้อมูล Excel
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/10 text-purple-300 border border-purple-500/20">
                  เฉพาะ Admin เท่านั้น
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                แก้ไขชื่อศูนย์บริการ โลโก้หน้าเว็บ เชื่อมต่อ Google Sheets Web App สำรองข้อมูล Excel ประจำวัน และนำเข้าไฟล์
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Sub Navigation */}
          <div className="flex flex-wrap items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
            <button
              onClick={() => setActiveTab('profile')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'profile'
                  ? 'bg-zinc-800 text-emerald-400 border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ข้อมูลศูนย์ & โลโก้
            </button>
            <button
              onClick={() => setActiveTab('sheets')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'sheets'
                  ? 'bg-zinc-800 text-emerald-400 border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Google Sheets
            </button>
            <button
              onClick={() => setActiveTab('backup')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'backup'
                  ? 'bg-zinc-800 text-emerald-400 border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              สำรองข้อมูล Excel
            </button>
            <button
              onClick={() => setActiveTab('import')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'import'
                  ? 'bg-zinc-800 text-emerald-400 border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              นำเข้าไฟล์ Excel
            </button>
          </div>

          {onResetDatabaseToEmpty && (
            <button
              type="button"
              onClick={() => setIsResetConfirmOpen(true)}
              className="flex items-center gap-2 px-4 py-2 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/40 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>รีเซ็ตค่าเริ่มต้น</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSave()}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-emerald-900/30 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>บันทึกการตั้งค่า</span>
          </button>
        </div>
      </div>

      {saveSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>บันทึกการตั้งค่าระบบเรียบร้อยแล้ว</span>
        </div>
      )}

      {resetSuccess && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-rose-400 shrink-0" />
          <span>ล้างข้อมูลในฐานข้อมูลทั้งหมดเป็นค่าเริ่มต้นที่ว่างเปล่าเรียบร้อยแล้ว</span>
        </div>
      )}

      {/* ================== TAB 1: PROFILE & LOGO ================== */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2 pb-3 border-b border-zinc-800">
                <Building className="w-4 h-4 text-emerald-400" />
                <span>ข้อมูลหน่วยงานและศูนย์บริการ (Organization Profile)</span>
              </h3>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  ชื่อหน่วยงาน / ศูนย์บริการ EV *
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  ชื่อสาขา / แผนกบริการ
                </label>
                <input
                  type="text"
                  value={formData.branch}
                  onChange={(e) => setFormData({ ...formData, branch: e.target.value })}
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    เบอร์โทรศัพท์ติดต่อ
                  </label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    ที่อยู่ / สถานที่ตั้ง
                  </label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2 pb-3 border-b border-zinc-800">
                <ImageIcon className="w-4 h-4 text-emerald-400" />
                <span>โลโก้ศูนย์บริการ (Logo & Branding)</span>
              </h3>

              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-2xl bg-zinc-950 border border-zinc-750 flex items-center justify-center overflow-hidden shrink-0">
                  {formData.logoUrl ? (
                    <img
                      src={formData.logoUrl}
                      alt="Center Logo"
                      className="w-full h-full object-contain p-2"
                    />
                  ) : (
                    <Zap className="w-10 h-10 text-emerald-400" />
                  )}
                </div>

                <div className="space-y-2 flex-1">
                  <label className="block text-xs font-semibold text-zinc-300">
                    อัปโหลดรูปภาพโลโก้ใหม่ (PNG, SVG, JPG)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="block w-full text-xs text-zinc-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-zinc-800 file:text-zinc-200 hover:file:bg-zinc-700 cursor-pointer"
                  />
                  <p className="text-[11px] text-zinc-400">
                    โลโก้นี้จะแสดงบนแถบหัวเว็บ, หน้าต่างเข้าสู่ระบบ และหัวกระดาษรายงานสั่งพิมพ์ A4
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  หรือระบุ URL รูปภาพโลโก้โดยตรง:
                </label>
                <input
                  type="url"
                  value={formData.logoUrl}
                  onChange={(e) => setFormData({ ...formData, logoUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================== TAB 2: GOOGLE SHEETS ================== */}
      {activeTab === 'sheets' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2 pb-3 border-b border-zinc-800">
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                <span>การเชื่อมต่อ Google Sheets Web App</span>
              </h3>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Google Sheet Web App URL (Exec Endpoint) *
                </label>
                <input
                  type="url"
                  value={formData.googleSheetWebAppUrl}
                  onChange={(e) => setFormData({ ...formData, googleSheetWebAppUrl: e.target.value })}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testingConnection}
                  className="flex items-center gap-1.5 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold rounded-xl border border-zinc-700 transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testingConnection ? 'animate-spin' : ''}`} />
                  <span>ทดสอบการเชื่อมต่อ</span>
                </button>

                <button
                  type="button"
                  onClick={onFullSyncGoogleSheets}
                  disabled={isSyncing}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-xl shadow-md transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>ซิงค์ข้อมูลทั้งหมดทันที</span>
                </button>
              </div>

              {testResult && (
                <div
                  className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
                    testResult.success
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  }`}
                >
                  {testResult.success ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                  )}
                  <span>{testResult.message}</span>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
                <div>
                  <h4 className="text-xs font-bold text-zinc-200">
                    โค้ด Google Apps Script (Code.gs) พร้อมใช้งาน
                  </h4>
                  <p className="text-[11px] text-zinc-400">
                    คัดลอกโค้ดนี้ไปวางใน Google Sheet &gt; Extensions &gt; Apps Script
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-xl shadow-md transition-all cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedCode ? 'คัดลอกแล้ว!' : 'คัดลอกโค้ด .gs'}</span>
                </button>
              </div>

              <pre className="p-3 bg-zinc-950 border border-zinc-800 rounded-xl text-[10px] text-zinc-300 font-mono max-h-48 overflow-y-auto leading-relaxed">
                {GOOGLE_APPS_SCRIPT_CODE}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* ================== TAB 3: EXCEL BACKUP & AUTO-SCHEDULE ================== */}
      {activeTab === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Export Excel Workbook */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2 pb-3 border-b border-zinc-800">
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                <span>สำรองข้อมูลระบบเป็นไฟล์ Excel (.xlsx) ทันที</span>
              </h3>

              <p className="text-xs text-zinc-400 leading-relaxed">
                ส่งออกข้อมูลทั้งระบบเป็นสมุดงาน Excel ที่สมบูรณ์แบบ แยก 7 แผ่นงาน (Vehicles, Appointments, Staff, Addons, Inspections, CSAT, Audit Trail) สามารถเปิดด้วย Microsoft Excel หรือ Google Sheets ได้ทันที
              </p>

              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs">
                <div>
                  <span className="text-zinc-400 text-[11px] block">ข้อมูลรถยนต์:</span>
                  <span className="font-bold text-emerald-400 font-mono">{vehicles.length} คัน</span>
                </div>
                <div>
                  <span className="text-zinc-400 text-[11px] block">คิวนัดหมาย:</span>
                  <span className="font-bold text-emerald-400 font-mono">{appointments.length} รายการ</span>
                </div>
                <div>
                  <span className="text-zinc-400 text-[11px] block">ใบตรวจเช็ค EV:</span>
                  <span className="font-bold text-cyan-400 font-mono">{checklists.length} ใบ</span>
                </div>
                <div>
                  <span className="text-zinc-400 text-[11px] block">แบบประเมิน CSAT:</span>
                  <span className="font-bold text-amber-400 font-mono">{ratings.length} ชุด</span>
                </div>
              </div>

              {formData.lastBackupDate && (
                <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-zinc-500" />
                  <span>สำรองข้อมูลล่าสุดเมื่อ: {formData.lastBackupDate}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleExportExcel}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-emerald-950/40 transition-all cursor-pointer"
              >
                <ArrowDownToLine className="w-4 h-4" />
                <span>ดาวน์โหลดไฟล์สำรองข้อมูล Excel (.xlsx)</span>
              </button>
            </div>
          </div>

          {/* Right: Daily Auto-Backup Schedule & Folder Path */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2 pb-3 border-b border-zinc-800">
                <Clock className="w-4 h-4 text-cyan-400" />
                <span>กำหนดเวลาสำรองข้อมูลประจำวันอัตโนมัติ (Auto-Backup Schedule)</span>
              </h3>

              <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.autoBackupEnabled || false}
                    onChange={(e) =>
                      setFormData({ ...formData, autoBackupEnabled: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-zinc-900 border-zinc-700"
                  />
                  <span className="text-xs font-bold text-zinc-200">
                    เปิดใช้งานการสำรองข้อมูลอัตโนมัติประจำวัน (Daily Scheduled Backup)
                  </span>
                </label>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    เวลาที่ต้องการสำรองข้อมูลประจำวัน
                  </label>
                  <input
                    type="time"
                    value={formData.autoBackupTime || '18:00'}
                    onChange={(e) =>
                      setFormData({ ...formData, autoBackupTime: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-zinc-900 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500 font-mono"
                  />
                  <p className="text-[10px] text-zinc-400 mt-1">
                    ระบบจะทำการรวบรวมข้อมูลและสำรองไฟล์ Excel อัตโนมัติในเวลาที่กำหนด
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1 flex items-center gap-1.5">
                    <Folder className="w-3.5 h-3.5 text-amber-400" />
                    <span>โฟลเดอร์สำหรับจัดเก็บไฟล์สำรองข้อมูลอัตโนมัติ (Folder Path)</span>
                  </label>
                  <input
                    type="text"
                    value={formData.backupFolderPath || 'C:/EV_Backups/Auto_Daily/'}
                    onChange={(e) =>
                      setFormData({ ...formData, backupFolderPath: e.target.value })
                    }
                    placeholder="เช่น C:/EV_Backups/Auto_Daily/ หรือ /var/backups/ev_crm/"
                    className="w-full px-3 py-2 bg-zinc-900 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                  <p className="text-[10px] text-zinc-400 mt-1">
                    กำหนดตำแหน่งจัดเก็บไฟล์สำรองข้อมูลในเครื่องแม่ข่ายหรือระบบจัดเก็บข้อมูลของศูนย์
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-zinc-950/60 border border-zinc-800 text-[11px] text-zinc-400 space-y-1">
                <span className="font-semibold text-emerald-400 block">รูปแบบชื่อไฟล์สำรองอัตโนมัติ:</span>
                <span className="font-mono text-zinc-300">
                  {formData.backupFolderPath || 'C:/EV_Backups/Auto_Daily/'}EV_CRM_Backup_YYYY-MM-DD.xlsx
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================== TAB 4: IMPORT EXCEL / CSV ================== */}
      {activeTab === 'import' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-6">
          <div className="pb-4 border-b border-zinc-800">
            <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
              <Upload className="w-4 h-4 text-teal-400" />
              <span>นำเข้าข้อมูลรถยนต์และนัดหมายจากไฟล์ Excel (.xlsx) หรือ .csv</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              อัปโหลดไฟล์ตารางข้อมูลเพื่อนำเข้ารายชื่อรถยนต์และรายการนัดหมายเข้าสู่ฐานข้อมูลระบบในขั้นตอนเดียว
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-zinc-950 border-2 border-dashed border-zinc-750 text-center space-y-3">
            <FileSpreadsheet className="w-10 h-10 text-emerald-400 mx-auto" />
            <div>
              <span className="text-xs font-bold text-zinc-200 block">
                เลือกไฟล์ Excel (.xlsx, .xls) หรือ CSV จากเครื่องคอมพิวเตอร์ของคุณ
              </span>
              <p className="text-[11px] text-zinc-400 mt-1">
                ระบบจะวิเคราะห์คอลัมน์ ทะเบียนรถ, ชื่อลูกค้า, เบอร์โทร, ยี่ห้อ, รุ่น และวันนัดหมายให้อัตโนมัติ
              </p>
            </div>

            <input
              type="file"
              accept=".xlsx, .xls, .csv"
              onChange={handleFileImport}
              disabled={importingFile}
              className="block w-full max-w-sm mx-auto text-xs text-zinc-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-emerald-600 file:text-white hover:file:bg-emerald-500 cursor-pointer"
            />
          </div>

          {importSummary && (
            <div className="p-4 rounded-xl bg-zinc-950 border border-emerald-500/30 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>ตรวจสอบไฟล์สำเร็จ:</span>
              </div>
              <p className="text-xs text-zinc-300 font-mono">{importSummary}</p>

              {parsedData && (parsedData.vehicles.length > 0 || parsedData.appointments.length > 0) && (
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-md transition-all cursor-pointer flex items-center gap-2"
                >
                  <Database className="w-4 h-4" />
                  <span>ยืนยันนำเข้าข้อมูลเข้าสู่ฐานข้อมูล (Import to Database)</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {/* Confirmation Modal for Resetting All Database Records to Empty */}
      {isResetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between bg-rose-500/10">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">
                    ยืนยันการรีเซ็ตค่าเริ่มต้น (ล้างฐานข้อมูลทั้งหมด)
                  </h3>
                  <p className="text-[11px] text-rose-400 font-semibold">
                    การดำเนินการนี้ไม่สามารถย้อนกลับได้
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-zinc-300 leading-relaxed">
              <p>
                การกด <span className="font-bold text-rose-400">&quot;รีเซ็ตค่าเริ่มต้น&quot;</span> จะทำการล้างและลบข้อมูลในฐานข้อมูลทั้งหมดให้เป็นค่าเริ่มต้นที่ว่างเปล่า (0 รายการ) ได้แก่:
              </p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-[11px] text-zinc-400">
                <li className="flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>ฐานข้อมูลรถยนต์ลูกค้า ({vehicles.length} คัน)</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>นัดหมายเช็คระยะ ({appointments.length} รายการ)</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>ใบตรวจเช็คมาตรฐาน ({checklists.length} ใบ)</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>งานวิเคราะห์และซ่อมบำรุง ({jobs.length} งาน)</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>บริการเสริมและโปรโมชั่น ({addons.length} รายการ)</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>ประเมิน CSAT ({ratings.length} รายการ)</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>คลังอะไหล่, เคลมอะไหล่ &amp; ใบซ่อม</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>ประวัติ LINE OA, Audit Log &amp; ตั้งค่าเว็บ</span>
                </li>
              </ul>
              <p className="text-[11px] text-zinc-400">
                หมายเหตุ: บัญชีผู้ใช้งานปัจจุบัน ({currentUser.name}) สิทธิ์การเข้าถึง (RBAC) ยี่ห้อรถยนต์ และรายการมาตรฐานการตรวจเช็คจะยังคงถูกเก็บรักษาไว้เพื่อให้สามารถเริ่มต้นบันทึกข้อมูลจริงได้ทันที
              </p>
            </div>

            <div className="px-6 py-4 border-t border-zinc-800 bg-zinc-950/60 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-colors cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmResetDatabase}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow-md transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ยืนยันล้างข้อมูลทั้งหมด</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
