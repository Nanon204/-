import React, { useState } from 'react';
import {
  MessageSquare,
  Send,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Car,
  User,
  Phone,
  Calendar,
  Sparkles,
  MapPin,
  ExternalLink,
  Shield,
  Smartphone,
  Save,
  RotateCcw,
  Check,
  Search,
  Star,
} from 'lucide-react';
import {
  Appointment,
  Vehicle,
  LineOASettings,
  LineNotificationLog,
  LineCSATSurveyInvite,
  User as AppUser,
  ModulePermissions,
} from '../types';
import { formatLineAppointmentAlert, hasPermission, normalizePlate } from '../utils/evServiceLogic';

interface LineNotificationViewProps {
  appointments: Appointment[];
  vehicles: Vehicle[];
  lineSettings: LineOASettings;
  onSaveLineSettings: (settings: LineOASettings) => void;
  notificationLogs: LineNotificationLog[];
  onAddNotificationLog: (log: LineNotificationLog) => void;
  currentUser: AppUser;
  permissionsMatrix: ModulePermissions[];
  onCreateLineCsatInvite?: (params: {
    licensePlate: string;
    customerName: string;
    phone: string;
    carModel: string;
    appointmentId?: string;
  }) => LineCSATSurveyInvite;
  onOpenLineSurveyModal?: (invite?: LineCSATSurveyInvite | null) => void;
}

export const LineNotificationView: React.FC<LineNotificationViewProps> = ({
  appointments,
  vehicles,
  lineSettings,
  onSaveLineSettings,
  notificationLogs,
  onAddNotificationLog,
  currentUser,
  permissionsMatrix,
  onCreateLineCsatInvite,
  onOpenLineSurveyModal,
}) => {
  const [settingsForm, setSettingsForm] = useState<LineOASettings>(lineSettings);
  const [plateSearch, setPlateSearch] = useState<string>(appointments[0]?.licensePlate || '');
  const [selectedAppId, setSelectedAppId] = useState<string>(appointments[0]?.id || '');
  const [customPhone, setCustomPhone] = useState('');
  const [sendSuccessToast, setSendSuccessToast] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'send' | 'settings' | 'history'>('send');
  const [lastCreatedCsatInvite, setLastCreatedCsatInvite] = useState<LineCSATSurveyInvite | null>(null);

  // Filter appointments by license plate search
  const filteredAppointments = React.useMemo(() => {
    const q = plateSearch.trim();
    if (!q) return appointments;
    const norm = normalizePlate(q);
    return appointments.filter(
      (a) =>
        normalizePlate(a.licensePlate).includes(norm) ||
        a.licensePlate.toLowerCase().includes(q.toLowerCase()) ||
        a.customerName.toLowerCase().includes(q.toLowerCase())
    );
  }, [appointments, plateSearch]);

  const selectedAppointment =
    appointments.find((a) => a.id === selectedAppId) ||
    filteredAppointments[0] ||
    appointments[0];

  const matchedVehicle = selectedAppointment
    ? vehicles.find((v) => normalizePlate(v.licensePlate) === normalizePlate(selectedAppointment.licensePlate))
    : null;

  const canEdit = hasPermission(currentUser.role, 'line_notifications', 'edit', permissionsMatrix);

  // Formatted Alert Details
  const alertData = selectedAppointment
    ? formatLineAppointmentAlert(selectedAppointment, 'EV PRO Care Center')
    : { title: '', bodyText: '', flexSummary: '' };

  const handleSendNotification = (type: LineNotificationLog['notificationType'] = 'appointment_reminder') => {
    if (!selectedAppointment) return;

    const recipientPhone = customPhone.trim() || selectedAppointment.phone;

    if (type === 'csat_survey_invite' && onCreateLineCsatInvite) {
      const created = onCreateLineCsatInvite({
        licensePlate: selectedAppointment.licensePlate,
        customerName: selectedAppointment.customerName,
        phone: recipientPhone,
        carModel: selectedAppointment.carModel,
        appointmentId: selectedAppointment.id,
      });
      setLastCreatedCsatInvite(created);
      setSendSuccessToast(
        `ส่งแบบสอบถามความพึงพอใจ (CSAT) ผ่าน LINE OA ไปยัง ${selectedAppointment.customerName} (${selectedAppointment.licensePlate}) สำเร็จแล้ว!`
      );
      setTimeout(() => setSendSuccessToast(null), 4000);
      return;
    }

    const previewTitle =
      type === 'csat_survey_invite'
        ? `⭐ แบบสอบถามความพึงพอใจหลังรับบริการ (${selectedAppointment.licensePlate})`
        : alertData.title;

    const newLog: LineNotificationLog = {
      id: `line-log-${Date.now()}`,
      timestamp: new Date().toLocaleString('th-TH', { hour12: false }),
      recipientPhone,
      recipientName: selectedAppointment.customerName,
      licensePlate: selectedAppointment.licensePlate,
      notificationType: type,
      messagePreview: previewTitle,
      status: 'sent',
      sentBy: `${currentUser.name} (${currentUser.role})`,
    };

    onAddNotificationLog(newLog);
    setSendSuccessToast(`ส่งการแจ้งเตือน LINE ไปยัง ${selectedAppointment.customerName} (${selectedAppointment.licensePlate}) สำเร็จแล้ว!`);
    setTimeout(() => setSendSuccessToast(null), 3500);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveLineSettings(settingsForm);
    setSendSuccessToast('บันทึกการตั้งค่า LINE Official Account สำเร็จแล้ว');
    setTimeout(() => setSendSuccessToast(null), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-zinc-100">
                  ระบบแจ้งเตือนนัดหมายด้วย LINE Official Account
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  LINE OA Connected
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                ส่งข้อความแจ้งเตือนนัดหมายเช็คระยะ รายงานตรวจเช็คสภาพ EV และข้อความแจ้งเตือนรับรถอัตโนมัติ
              </p>
            </div>
          </div>
        </div>

        {/* Tab Controls */}
        <div className="flex flex-wrap items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs shrink-0">
          <button
            onClick={() => setActiveTab('send')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'send'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>ส่งข้อความนัดหมาย</span>
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'history'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>ประวัติส่ง ({notificationLogs.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'settings'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>ตั้งค่า LINE OA</span>
          </button>
        </div>
      </div>

      {sendSuccessToast && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          <span>{sendSuccessToast}</span>
        </div>
      )}

      {activeTab === 'send' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Select Appointment & Trigger Actions */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2 pb-3 border-b border-zinc-800">
                <Car className="w-4 h-4 text-emerald-400" />
                <span>เลือกรายการนัดหมายเพื่อส่งแจ้งเตือนลูกค้า</span>
              </h3>

              {/* License Plate Search Input */}
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  ค้นหาหมายเลขทะเบียนรถยนต์:
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                    <Search className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={plateSearch}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPlateSearch(val);
                      const norm = normalizePlate(val);
                      const found = appointments.find((a) => normalizePlate(a.licensePlate) === norm);
                      if (found) setSelectedAppId(found.id);
                    }}
                    placeholder="พิมพ์หรือคีย์ทะเบียนรถยนต์ เช่น 1กก 9999 หรือชื่อลูกค้า..."
                    className="w-full pl-9 pr-3 py-2.5 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500 transition-colors"
                  />
                </div>

                {/* Quick Matched Results */}
                {filteredAppointments.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                    {filteredAppointments.map((a) => {
                      const isSelected = selectedAppointment?.id === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            setSelectedAppId(a.id);
                            setPlateSearch(a.licensePlate);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium text-left border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                              : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                          }`}
                        >
                          <span className="font-mono font-bold mr-1.5">{a.licensePlate}</span>
                          <span className="text-[11px] opacity-80">{a.customerName}</span>
                          <span className="text-[10px] ml-1.5 opacity-70">({a.date})</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-2 p-2.5 rounded-lg bg-zinc-950/60 border border-zinc-800 text-[11px] text-zinc-400">
                    ไม่พบรายการนัดหมายที่ตรงกับ "{plateSearch}"
                  </div>
                )}
              </div>

              {selectedAppointment && (
                <div className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-zinc-200">
                      ผู้รับ: {selectedAppointment.customerName}
                    </span>
                    <span className="text-emerald-400 font-mono font-bold">
                      {selectedAppointment.licensePlate}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-400 flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-zinc-500" />
                    <span>เบอร์โทร: {selectedAppointment.phone}</span>
                    <span className="text-zinc-600">•</span>
                    <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                    <span>{selectedAppointment.date} เวลา {selectedAppointment.time} น.</span>
                  </div>
                  <div className="text-[11px] text-zinc-300">
                    เป้าหมายเช็คระยะ: <span className="font-semibold text-emerald-400">{selectedAppointment.targetMileageKm.toLocaleString()} กม. (หรือครบ 6 เดือน)</span>
                  </div>
                </div>
              )}

              {/* Notification Templates */}
              <div className="space-y-2 pt-2">
                <label className="block text-xs font-semibold text-zinc-300">
                  เลือกประเภทข้อความแจ้งเตือน (Notification Action):
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSendNotification('appointment_reminder')}
                    className="p-3 rounded-xl bg-zinc-950 border border-emerald-500/30 hover:border-emerald-500/70 text-left transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-300">
                        1. เตือนนัดหมายเช็คระยะ
                      </span>
                      <Send className="w-3.5 h-3.5 text-emerald-400 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                    <p className="text-[10px] text-zinc-400 mt-1 leading-relaxed">
                      ส่งการ์ด Flex แจ้งวันเวลานัดหมาย และระยะที่ต้องเช็ค
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSendNotification('inspection_completed')}
                    className="p-3 rounded-xl bg-zinc-950 border border-teal-500/30 hover:border-teal-500/70 text-left transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-teal-300">
                        2. แจ้งตรวจเช็คเสร็จสิ้น
                      </span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-400 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                    <p className="text-[10px] text-zinc-400 mt-1 leading-relaxed">
                      แจ้งลูกค้ารถพร้อมส่งมอบพร้อมสรุปสุขภาพแบตเตอรี่
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSendNotification('battery_report')}
                    className="p-3 rounded-xl bg-zinc-950 border border-cyan-500/30 hover:border-cyan-500/70 text-left transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-cyan-300">
                        3. ส่งรายงานสุขภาพแบตเตอรี่ SOH
                      </span>
                      <Sparkles className="w-3.5 h-3.5 text-cyan-400 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                    <p className="text-[10px] text-zinc-400 mt-1 leading-relaxed">
                      ส่งใบรับรองผลตรวจเช็คค่า SOH และแรงดันเซลล์
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSendNotification('urgent_repair_update')}
                    className="p-3 rounded-xl bg-zinc-950 border border-amber-500/30 hover:border-amber-500/70 text-left transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-300">
                        4. อัปเดตสถานะงานซ่อม
                      </span>
                      <Clock className="w-3.5 h-3.5 text-amber-400 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                    <p className="text-[10px] text-zinc-400 mt-1 leading-relaxed">
                      แจ้งความคืบหน้าระหว่างรออะไหล่หรือทดสอบระบบ
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSendNotification('csat_survey_invite')}
                    className="sm:col-span-2 p-3 rounded-xl bg-zinc-950 border border-[#06C755]/40 hover:border-[#06C755] text-left transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#06C755]">
                        5. ส่งแบบสอบถามความพึงพอใจ (CSAT Survey via LINE OA)
                      </span>
                      <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 group-hover:scale-110 transition-transform" />
                    </div>
                    <p className="text-[10px] text-zinc-400 mt-1 leading-relaxed">
                      ส่งการ์ด LINE Flex พร้อมปุ่มให้ลูกค้ากดให้คะแนน 1-5 ดาวและส่งข้อเสนอแนะตรงเข้าสู่หน้า CSAT
                    </p>
                  </button>
                </div>
              </div>

              {/* LINE Official Bot Status Box */}
              <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30 text-xs flex items-center justify-between">
                <div>
                  <span className="font-bold text-emerald-300 block">
                    LINE Official Bot: {lineSettings.lineOfficialId}
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    Channel: {lineSettings.channelId} • ระบบส่งข้อความผ่าน LINE Messaging API
                  </span>
                </div>
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              </div>
            </div>
          </div>

          {/* Right Column: Ultra-Realistic LINE Flex Message Preview */}
          <div className="lg:col-span-6 flex flex-col items-center">
            <div className="w-full max-w-sm rounded-3xl bg-zinc-950 border-4 border-zinc-800 shadow-2xl overflow-hidden">
              {/* Phone Top Notch / Header */}
              <div className="bg-[#1e2329] px-4 py-3 flex items-center justify-between border-b border-zinc-800 text-white">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-[#06C755] flex items-center justify-center font-bold text-xs text-white">
                    L
                  </div>
                  <div>
                    <div className="text-xs font-bold leading-tight flex items-center gap-1">
                      <span>EV PRO Care Center</span>
                      <span className="w-1.5 h-1.5 rounded-full bg-[#06C755]" />
                    </div>
                    <span className="text-[10px] text-zinc-400">LINE Official Account</span>
                  </div>
                </div>
                <span className="text-[10px] text-zinc-400 font-mono">10:00</span>
              </div>

              {/* Chat Body Mockup */}
              <div className="p-4 bg-[#14161a] min-h-[460px] space-y-3 flex flex-col justify-end">
                {/* LINE Flex Message Bubble */}
                <div className="rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-750 shadow-xl max-w-[320px] self-start animate-in fade-in">
                  {/* Card Banner Header */}
                  <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 p-4 text-white">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold tracking-widest uppercase bg-black/20 px-2 py-0.5 rounded-full">
                        นัดหมายเช็คระยะ EV
                      </span>
                      <span className="text-[11px] font-mono font-bold bg-white/20 px-2 py-0.5 rounded-md">
                        {selectedAppointment?.licensePlate}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold mt-2">
                      {selectedAppointment?.carModel}
                    </h4>
                    <p className="text-[11px] text-emerald-100">
                      เจ้าของ: คุณ{selectedAppointment?.customerName}
                    </p>
                  </div>

                  {/* Card Content */}
                  <div className="p-4 space-y-3 bg-zinc-900 text-xs">
                    <div className="space-y-1.5 border-b border-zinc-800 pb-2.5">
                      <div className="flex justify-between text-zinc-400 text-[11px]">
                        <span>วันที่นัดหมาย:</span>
                        <span className="text-zinc-200 font-bold">{selectedAppointment?.date}</span>
                      </div>
                      <div className="flex justify-between text-zinc-400 text-[11px]">
                        <span>เวลานัดหมาย:</span>
                        <span className="text-emerald-400 font-bold">{selectedAppointment?.time} น.</span>
                      </div>
                      <div className="flex justify-between text-zinc-400 text-[11px]">
                        <span>เป้าหมายเช็คระยะ:</span>
                        <span className="text-zinc-200 font-semibold">{selectedAppointment?.targetMileageKm.toLocaleString()} กม. (6 เดือน)</span>
                      </div>
                      {matchedVehicle && (
                        <div className="flex justify-between text-zinc-400 text-[11px]">
                          <span>สุขภาพแบตเตอรี่ (SOH):</span>
                          <span className="text-teal-400 font-bold">{matchedVehicle.batterySohPercent}%</span>
                        </div>
                      )}
                    </div>

                    <div className="text-[11px] text-zinc-400 leading-relaxed">
                      📍 ศูนย์บริการ EV PRO Care สาขาพระราม 9
                      กรุณานำรถเข้าก่อนเวลา 15 นาที
                    </div>

                    {/* Action Buttons in Flex */}
                    <div className="space-y-1.5 pt-1">
                      <button
                        type="button"
                        className="w-full py-1.5 px-3 bg-[#06C755] hover:bg-[#05b34c] text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>ยืนยันการเข้ารับบริการ</span>
                      </button>
                      <button
                        type="button"
                        className="w-full py-1.5 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors border border-zinc-700"
                      >
                        <MapPin className="w-3 h-3 text-emerald-400" />
                        <span>เปิดแผนที่ Google Maps</span>
                      </button>
                      {onOpenLineSurveyModal && (
                        <button
                          type="button"
                          onClick={() => {
                            if (lastCreatedCsatInvite) {
                              onOpenLineSurveyModal(lastCreatedCsatInvite);
                              return;
                            }
                            if (selectedAppointment && onCreateLineCsatInvite) {
                              const inv = onCreateLineCsatInvite({
                                licensePlate: selectedAppointment.licensePlate,
                                customerName: selectedAppointment.customerName,
                                phone: customPhone.trim() || selectedAppointment.phone,
                                carModel: selectedAppointment.carModel,
                                appointmentId: selectedAppointment.id,
                              });
                              setLastCreatedCsatInvite(inv);
                              onOpenLineSurveyModal(inv);
                              return;
                            }
                            onOpenLineSurveyModal(null);
                          }}
                          className="w-full py-1.5 px-3 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors border border-amber-500/40 cursor-pointer"
                        >
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          <span>ทำแบบสอบถามความพึงพอใจ (CSAT)</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-[10px] text-zinc-500 text-right pr-2">
                  ส่งผ่าน LINE Messaging API • 100% Delivery
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Settings Tab */}
      {activeTab === 'settings' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-6 max-w-3xl">
          <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2 pb-3 border-b border-zinc-800">
            <Shield className="w-4 h-4 text-emerald-400" />
            <span>การเชื่อมต่อ LINE Official Account (LINE Messaging API)</span>
          </h3>

          <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-zinc-300 mb-1">
                  LINE Official Account ID *
                </label>
                <input
                  type="text"
                  value={settingsForm.lineOfficialId}
                  onChange={(e) => setSettingsForm({ ...settingsForm, lineOfficialId: e.target.value })}
                  placeholder="เช่น @evprocare"
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-300 mb-1">
                  Channel ID (จาก LINE Developers Console)
                </label>
                <input
                  type="text"
                  value={settingsForm.channelId}
                  onChange={(e) => setSettingsForm({ ...settingsForm, channelId: e.target.value })}
                  placeholder="เช่น 2006849921"
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-zinc-300 mb-1">
                Channel Access Token (Long-Lived)
              </label>
              <textarea
                rows={2}
                value={settingsForm.channelAccessToken}
                onChange={(e) => setSettingsForm({ ...settingsForm, channelAccessToken: e.target.value })}
                placeholder="วาง Channel Access Token จาก LINE Developers..."
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500 font-mono text-[11px] resize-none"
              />
            </div>

            <div>
              <label className="block font-semibold text-zinc-300 mb-1">
                Channel Secret
              </label>
              <input
                type="password"
                value={settingsForm.channelSecret}
                onChange={(e) => setSettingsForm({ ...settingsForm, channelSecret: e.target.value })}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500 font-mono text-[11px]"
              />
            </div>

            {/* Automation Toggles */}
            <div className="space-y-2 pt-2 border-t border-zinc-800">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsForm.autoSendAppointmentReminder}
                  onChange={(e) => setSettingsForm({ ...settingsForm, autoSendAppointmentReminder: e.target.checked })}
                  className="rounded text-emerald-600 focus:ring-emerald-500 bg-zinc-950 border-zinc-700"
                />
                <span className="font-semibold text-zinc-200">
                  ส่งข้อความเตือนนัดหมายเช็คระยะล่วงหน้าอัตโนมัติก่อน 24 ชั่วโมง
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsForm.autoSendInspectionCompleted}
                  onChange={(e) => setSettingsForm({ ...settingsForm, autoSendInspectionCompleted: e.target.checked })}
                  className="rounded text-emerald-600 focus:ring-emerald-500 bg-zinc-950 border-zinc-700"
                />
                <span className="font-semibold text-zinc-200">
                  ส่งข้อความอัตโนมัติเมื่อตรวจเช็คมาตรฐาน EV เสร็จสิ้นพร้อมส่งมอบรถ
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-3">
              <button
                type="submit"
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-md transition-all cursor-pointer"
              >
                บันทึกการตั้งค่า LINE Official
              </button>
            </div>
          </form>
        </div>
      )}

      {/* History Tab */}
      {activeTab === 'history' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-4 bg-zinc-950/80 border-b border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
            <span>ประวัติการส่งการแจ้งเตือนทั้งหมด ({notificationLogs.length} รายการ)</span>
            <span className="text-[11px] text-emerald-400">สถานะ: ส่งสำเร็จ 100%</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-950 text-zinc-400 font-semibold border-b border-zinc-800">
                <tr>
                  <th className="px-4 py-3">วันเวลา (Timestamp)</th>
                  <th className="px-4 py-3">ผู้รับ (Customer)</th>
                  <th className="px-4 py-3">ทะเบียนรถ (Plate)</th>
                  <th className="px-4 py-3">ประเภทแจ้งเตือน</th>
                  <th className="px-4 py-3">สถานะ (Status)</th>
                  <th className="px-4 py-3">ผู้ส่ง</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {notificationLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-zinc-850/50 transition-colors">
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-semibold text-zinc-200">{log.recipientName}</div>
                      <span className="text-[10px] text-zinc-400">{log.recipientPhone}</span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-zinc-950 border border-zinc-700 font-bold text-zinc-100">
                        {log.licensePlate}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-300">
                      {log.messagePreview}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1 w-fit">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>ส่งสำเร็จแล้ว</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-400 whitespace-nowrap">
                      {log.sentBy}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
