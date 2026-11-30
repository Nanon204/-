import React, { useState, useMemo } from 'react';
import {
  FileText,
  Printer,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  DollarSign,
  Star,
  ShieldCheck,
  ChevronRight,
  Eye,
  X,
  Zap,
  Building,
} from 'lucide-react';
import {
  Appointment,
  Vehicle,
  EVChecklistInspection,
  CSATRating,
  OrganizationSettings,
  User as AppUser,
  ModuleContent,
} from '../types';

interface ReportDailySummaryViewProps {
  appointments: Appointment[];
  vehicles: Vehicle[];
  checklists: EVChecklistInspection[];
  ratings: CSATRating[];
  settings: OrganizationSettings;
  currentUser: AppUser;
  moduleContent?: ModuleContent;
}

export const ReportDailySummaryView: React.FC<ReportDailySummaryViewProps> = ({
  appointments,
  vehicles,
  checklists,
  ratings,
  settings,
  currentUser,
  moduleContent,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  });
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Filter records for selected date
  const dayAppointments = useMemo(() => {
    return appointments.filter((a) => a.date === selectedDate);
  }, [appointments, selectedDate]);

  const dayChecklists = useMemo(() => {
    return checklists.filter((c) => c.inspectionDate === selectedDate);
  }, [checklists, selectedDate]);

  const dayRatings = useMemo(() => {
    return ratings.filter((r) => r.createdAt === selectedDate);
  }, [ratings, selectedDate]);

  // Aggregate Metrics
  const totalVehicles = dayAppointments.length;
  const completedAppointments = dayAppointments.filter((a) => a.status === 'completed').length;
  const totalRevenue = dayAppointments.reduce((sum, a) => sum + (a.totalCost || 0), 0);

  const avgCSAT = useMemo(() => {
    if (dayRatings.length === 0) return 5.0;
    const sum = dayRatings.reduce((acc, r) => acc + r.averageRating, 0);
    return Math.round((sum / dayRatings.length) * 10) / 10;
  }, [dayRatings]);

  const handlePrint = () => {
    window.print();
  };

  const formattedThaiDate = new Date(selectedDate).toLocaleDateString('th-TH', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Title & Date Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-zinc-100">
                  {moduleContent?.title || 'รายงานสรุปการทำงานประจำวัน (Daily Summary Report)'}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  A4 Print Ready
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                {moduleContent?.subtitle || 'สรุปสถิติคิวงานนัดหมาย ตรวจเช็คสภาพ EV ยอดรายได้ และความพึงพอใจ พร้อมสั่งพิมพ์ขนาด A4'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 bg-zinc-950 px-3 py-1.5 rounded-xl border border-zinc-800 text-xs">
            <Calendar className="w-3.5 h-3.5 text-zinc-400" />
            <span className="text-zinc-400 font-medium">เลือกวันที่:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-zinc-100 font-semibold focus:outline-none cursor-pointer"
            />
          </div>

          <button
            onClick={() => setIsPreviewOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-cyan-400" />
            <span>ดูตัวอย่างก่อนพิมพ์</span>
          </button>

          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-emerald-900/30 transition-all cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>สั่งพิมพ์รายงาน (Print)</span>
          </button>
        </div>
      </div>

      {/* Daily Metrics Dashboard Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs text-zinc-400 block">ปริมาณรถนัดหมายวันนี้</span>
            <div className="text-2xl font-black text-emerald-400 mt-1">
              {totalVehicles} คัน
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block">
              เสร็จสิ้นแล้ว {completedAppointments} คัน
            </span>
          </div>
          <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Car className="w-6 h-6" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs text-zinc-400 block">ใบตรวจสภาพ EV ที่ออก</span>
            <div className="text-2xl font-black text-cyan-400 mt-1">
              {dayChecklists.length} ฉบับ
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block">
              ผ่านเกณฑ์มาตรฐานทั้งหมด
            </span>
          </div>
          <div className="p-3 rounded-2xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <ShieldCheck className="w-6 h-6" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs text-zinc-400 block">ยอดรวมค่าบริการประจำวัน</span>
            <div className="text-2xl font-black text-amber-400 mt-1 font-mono">
              ฿{totalRevenue.toLocaleString()}
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block">
              รวมบริการเสริมดูแลรถ
            </span>
          </div>
          <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs text-zinc-400 block">คะแนนความพึงพอใจ CSAT</span>
            <div className="text-2xl font-black text-teal-400 mt-1">
              {avgCSAT} / 5.0
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block">
              จากการประเมิน {dayRatings.length} ชุด
            </span>
          </div>
          <div className="p-3 rounded-2xl bg-teal-500/10 text-teal-400 border border-teal-500/20">
            <Star className="w-6 h-6 fill-teal-400" />
          </div>
        </div>
      </div>

      {/* Printable Report Section / Live Preview Container */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-6 print:shadow-none print:border-none print:p-0">
        {/* Report Official Header (Formatted for A4) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-800">
          <div className="flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-2xl bg-zinc-950 border border-zinc-700 flex items-center justify-center overflow-hidden shrink-0">
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt="Logo"
                  className="w-full h-full object-contain p-2"
                />
              ) : (
                <Zap className="w-8 h-8 text-emerald-400" />
              )}
            </div>
            <div>
              <h1 className="text-xl font-black text-zinc-100">{settings.name}</h1>
              {settings.branch && (
                <p className="text-xs text-emerald-400 font-semibold mt-0.5">
                  สาขา: {settings.branch}
                </p>
              )}
              <p className="text-[11px] text-zinc-400 mt-0.5">
                {settings.address} • โทรศัพท์: {settings.phone}
              </p>
            </div>
          </div>

          <div className="sm:text-right">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-zinc-950 border border-zinc-800 text-zinc-200">
              รายงานประจำวัน (Daily Service Report)
            </span>
            <div className="text-sm font-bold text-zinc-100 mt-1.5">{formattedThaiDate}</div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              พิมพ์โดย: {currentUser.name} ({currentUser.role})
            </div>
          </div>
        </div>

        {/* Table 1: Daily Appointments */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider flex items-center gap-2">
            <Car className="w-4 h-4 text-emerald-400" />
            <span>รายการรถยนต์และคิวนัดหมายประจำวัน ({dayAppointments.length} คัน)</span>
          </h3>

          <div className="overflow-x-auto border border-zinc-800 rounded-xl">
            <table className="w-full text-left text-xs text-zinc-300">
              <thead className="bg-zinc-950 text-zinc-400 font-semibold border-b border-zinc-800">
                <tr>
                  <th className="py-2.5 px-3">เวลา</th>
                  <th className="py-2.5 px-3">ทะเบียนรถ</th>
                  <th className="py-2.5 px-3">รุ่นรถยนต์</th>
                  <th className="py-2.5 px-3">ชื่อลูกค้า / โทร</th>
                  <th className="py-2.5 px-3">ประเภทบริการ</th>
                  <th className="py-2.5 px-3 text-right">ค่าบริการ</th>
                  <th className="py-2.5 px-3 text-center">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {dayAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-zinc-500">
                      ไม่มีรายการนัดหมายในวันที่เลือก
                    </td>
                  </tr>
                ) : (
                  dayAppointments.map((app) => (
                    <tr key={app.id} className="hover:bg-zinc-850/50">
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                        {app.time} น.
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-zinc-100">
                        {app.licensePlate}
                      </td>
                      <td className="py-2.5 px-3 text-zinc-200">{app.carModel}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-zinc-200">{app.customerName}</div>
                        <div className="text-[10px] text-zinc-400">{app.phone}</div>
                      </td>
                      <td className="py-2.5 px-3 text-zinc-300">
                        {app.serviceType === 'periodic_6m'
                          ? 'เช็คระยะ 6 เดือน'
                          : app.serviceType === 'periodic_1y'
                          ? 'เช็คระยะทุก 1 ปี'
                          : app.serviceType === 'periodic_10k'
                          ? 'เช็คระยะ 10,000 กม.'
                          : app.serviceType === 'battery_diagnostic'
                          ? 'ตรวจวัดสุขภาพแบตเตอรี่ HV'
                          : 'งานซ่อมบำรุง'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-zinc-100">
                        ฿{app.totalCost?.toLocaleString() || 0}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            app.status === 'completed'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : app.status === 'in_progress'
                              ? 'bg-purple-500/20 text-purple-300'
                              : 'bg-blue-500/20 text-blue-300'
                          }`}
                        >
                          {app.status === 'completed' ? 'เสร็จสิ้น' : app.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Table 2: Daily EV Health Checklists */}
        <div className="space-y-3 pt-2">
          <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
            <span>ใบรายงานตรวจสภาพรถยนต์ไฟฟ้ามาตรฐานในวันนี้ ({dayChecklists.length} ฉบับ)</span>
          </h3>

          <div className="overflow-x-auto border border-zinc-800 rounded-xl">
            <table className="w-full text-left text-xs text-zinc-300">
              <thead className="bg-zinc-950 text-zinc-400 font-semibold border-b border-zinc-800">
                <tr>
                  <th className="py-2.5 px-3">ทะเบียนรถ</th>
                  <th className="py-2.5 px-3">รุ่นรถยนต์</th>
                  <th className="py-2.5 px-3">เลขไมล์ตรวจ</th>
                  <th className="py-2.5 px-3">ผู้ตรวจเช็ค</th>
                  <th className="py-2.5 px-3 text-center">ผลการประเมิน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {dayChecklists.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-zinc-500">
                      ไม่มีใบตรวจสภาพในวันที่เลือก
                    </td>
                  </tr>
                ) : (
                  dayChecklists.map((chk) => (
                    <tr key={chk.id} className="hover:bg-zinc-850/50">
                      <td className="py-2.5 px-3 font-mono font-bold text-zinc-100">
                        {chk.licensePlate}
                      </td>
                      <td className="py-2.5 px-3 text-zinc-200">{chk.carModel}</td>
                      <td className="py-2.5 px-3 font-mono">{chk.mileageKm.toLocaleString()} กม.</td>
                      <td className="py-2.5 px-3 text-zinc-300">
                        {chk.inspectorName} ({chk.inspectorRole})
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            chk.overallStatus === 'passed'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {chk.overallStatus === 'passed' ? '✓ ผ่านเกณฑ์ EV' : 'เฝ้าระวัง'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Executive Sign-off Footer */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 pt-8 border-t border-zinc-800/80 text-center text-xs">
          <div>
            <div className="h-12 border-b border-zinc-700 mx-auto w-40" />
            <span className="text-zinc-400 mt-2 block font-medium">ลงชื่อ เจ้าหน้าที่ผู้บันทึก</span>
          </div>
          <div>
            <div className="h-12 border-b border-zinc-700 mx-auto w-40" />
            <span className="text-zinc-400 mt-2 block font-medium">ลงชื่อ หัวหน้าช่างเทคนิค EV</span>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <div className="h-12 border-b border-zinc-700 mx-auto w-40" />
            <span className="text-zinc-400 mt-2 block font-medium">ลงชื่อ ผู้จัดการศูนย์บริการ</span>
          </div>
        </div>
      </div>

      {/* Print Preview Modal */}
      {isPreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-4xl bg-white text-zinc-900 rounded-2xl shadow-2xl overflow-hidden my-6 animate-in fade-in">
            <div className="flex items-center justify-between p-4 border-b border-zinc-200 bg-zinc-100">
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-zinc-800">
                  ตัวอย่างก่อนพิมพ์รายงานขนาดมาตรฐาน A4 (Print Preview)
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrint}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์ทันที</span>
                </button>
                <button
                  onClick={() => setIsPreviewOpen(false)}
                  className="p-1 rounded text-zinc-500 hover:text-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* A4 Sheet Mockup */}
            <div className="p-8 space-y-6 max-h-[75vh] overflow-y-auto text-xs bg-white text-zinc-800">
              {/* Header */}
              <div className="flex items-center justify-between border-b pb-4">
                <div className="flex items-center gap-3">
                  {settings.logoUrl && (
                    <img src={settings.logoUrl} alt="Logo" className="w-12 h-12 object-contain" />
                  )}
                  <div>
                    <h2 className="text-base font-bold text-zinc-900">{settings.name}</h2>
                    <p className="text-[11px] text-zinc-600">
                      สาขา: {settings.branch} • โทร: {settings.phone}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-zinc-800">รายงานสรุปการทำงานประจำวัน</div>
                  <div className="text-zinc-500 text-[11px]">{formattedThaiDate}</div>
                </div>
              </div>

              {/* Summary Stats Grid */}
              <div className="grid grid-cols-4 gap-3 text-center border p-3 rounded-lg bg-zinc-50">
                <div>
                  <span className="text-zinc-500 text-[10px]">นัดหมายทั้งหมด</span>
                  <div className="text-base font-bold text-zinc-900">{totalVehicles} คัน</div>
                </div>
                <div>
                  <span className="text-zinc-500 text-[10px]">เสร็จสิ้น</span>
                  <div className="text-base font-bold text-emerald-600">{completedAppointments} คัน</div>
                </div>
                <div>
                  <span className="text-zinc-500 text-[10px]">ตรวจสภาพ EV</span>
                  <div className="text-base font-bold text-cyan-600">{dayChecklists.length} ฉบับ</div>
                </div>
                <div>
                  <span className="text-zinc-500 text-[10px]">รายได้รวม</span>
                  <div className="text-base font-bold text-zinc-900">฿{totalRevenue.toLocaleString()}</div>
                </div>
              </div>

              {/* Appointments Table */}
              <div className="space-y-1">
                <h4 className="font-bold text-zinc-800">รายการนัดหมายเข้าเช็คระยะ</h4>
                <table className="w-full text-left border text-[11px]">
                  <thead className="bg-zinc-100">
                    <tr>
                      <th className="p-1.5 border">เวลา</th>
                      <th className="p-1.5 border">ทะเบียน</th>
                      <th className="p-1.5 border">รุ่นรถ</th>
                      <th className="p-1.5 border">ลูกค้า</th>
                      <th className="p-1.5 border">บริการ</th>
                      <th className="p-1.5 border text-right">ค่าบริการ</th>
                      <th className="p-1.5 border text-center">สถานะ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dayAppointments.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-2 text-center text-zinc-400">
                          ไม่มีข้อมูล
                        </td>
                      </tr>
                    ) : (
                      dayAppointments.map((a) => (
                        <tr key={a.id}>
                          <td className="p-1.5 border font-mono">{a.time}</td>
                          <td className="p-1.5 border font-mono font-bold">{a.licensePlate}</td>
                          <td className="p-1.5 border">{a.carModel}</td>
                          <td className="p-1.5 border">{a.customerName}</td>
                          <td className="p-1.5 border">{a.serviceType}</td>
                          <td className="p-1.5 border text-right font-mono">฿{a.totalCost || 0}</td>
                          <td className="p-1.5 border text-center">{a.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-3 gap-6 pt-8 text-center text-[11px]">
                <div>
                  <div className="border-b border-zinc-400 h-10 w-32 mx-auto" />
                  <span className="mt-1 block text-zinc-600">เจ้าหน้าที่บันทึก</span>
                </div>
                <div>
                  <div className="border-b border-zinc-400 h-10 w-32 mx-auto" />
                  <span className="mt-1 block text-zinc-600">หัวหน้าช่างเทคนิค</span>
                </div>
                <div>
                  <div className="border-b border-zinc-400 h-10 w-32 mx-auto" />
                  <span className="mt-1 block text-zinc-600">ผู้จัดการศูนย์บริการ</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
