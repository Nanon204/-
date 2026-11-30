import React, { useState, useMemo } from 'react';
import { Printer, X, FileText, Star, CheckCircle2, Calendar } from 'lucide-react';
import {
  Appointment,
  CSATRating,
  IssueDiagnosisJob,
  OrganizationSettings,
  PartClaimRecord,
  User,
  Vehicle,
  VehicleMaintenanceRecord,
} from '../types';

interface MonthlyReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  appointments: Appointment[];
  jobs: IssueDiagnosisJob[];
  vehicleRecords: VehicleMaintenanceRecord[];
  ratings: CSATRating[];
  partClaims: PartClaimRecord[];
  vehicles: Vehicle[];
  settings?: OrganizationSettings;
  currentUser: User;
}

const APPOINTMENT_TYPE_LABELS: Record<Appointment['serviceType'], string> = {
  periodic_6m: 'เช็คระยะ 6 เดือน',
  periodic_10k: 'เช็คระยะ 10,000 กม.',
  periodic_1y: 'เช็คระยะ 1 ปี',
  battery_diagnostic: 'ตรวจวิเคราะห์แบตเตอรี่ HV',
  urgent_repair: 'ซ่อมเร่งด่วน / งานซ่อม',
  addon_only: 'บริการเสริม / เปลี่ยนอะไหล่',
};

export const MonthlyReportModal: React.FC<MonthlyReportModalProps> = ({
  isOpen,
  onClose,
  appointments,
  jobs,
  vehicleRecords,
  ratings,
  partClaims,
  vehicles,
  settings,
  currentUser,
}) => {
  const defaultMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);

  const monthData = useMemo(() => {
    const monthAppointments = appointments
      .filter((a) => a.date.startsWith(selectedMonth))
      .sort((a, b) => a.date.localeCompare(b.date));

    const completedAppointments = monthAppointments.filter((a) => a.status === 'completed');
    const pendingAppointments = monthAppointments.filter(
      (a) => a.status !== 'completed' && a.status !== 'cancelled'
    );
    const cancelledAppointments = monthAppointments.filter((a) => a.status === 'cancelled');

    const monthJobs = jobs.filter((j) => j.createdAt.startsWith(selectedMonth));
    const completedJobs = monthJobs.filter((j) => j.status === 'completed');

    const monthRecords = vehicleRecords.filter((r) => r.date.startsWith(selectedMonth));
    const monthClaims = partClaims.filter((c) => c.claimDate.startsWith(selectedMonth));

    const monthRatings = ratings.filter((r) => r.createdAt.startsWith(selectedMonth));
    const avgCsat =
      monthRatings.length > 0
        ? Math.round(
            (monthRatings.reduce((sum, r) => sum + r.averageRating, 0) / monthRatings.length) * 10
          ) / 10
        : 0;
    const happyRatings = monthRatings.filter((r) => r.averageRating >= 4).length;
    const csatSatisfactionPct =
      monthRatings.length > 0 ? Math.round((happyRatings / monthRatings.length) * 100) : 0;
    const complaintCount = monthRatings.filter((r) => r.isComplaint).length;

    const appRevenue = monthAppointments
      .filter((a) => a.status !== 'cancelled')
      .reduce((sum, a) => sum + (a.totalCost || 0), 0);
    const jobRevenue = monthJobs.reduce(
      (sum, j) => sum + (j.totalLaborCost || 0) + (j.totalPartsCost || 0),
      0
    );
    const recordRevenue = monthRecords.reduce((sum, r) => sum + (r.cost || 0), 0);
    const totalRevenue = appRevenue + jobRevenue + recordRevenue;

    const activeNonCancelled = monthAppointments.length - cancelledAppointments.length;
    const completionRatePct =
      activeNonCancelled > 0
        ? Math.round((completedAppointments.length / activeNonCancelled) * 100)
        : 0;

    return {
      monthAppointments,
      completedAppointments,
      pendingAppointments,
      cancelledAppointments,
      monthJobs,
      completedJobs,
      monthRecords,
      monthClaims,
      monthRatings,
      avgCsat,
      csatSatisfactionPct,
      complaintCount,
      totalRevenue,
      appRevenue,
      jobRevenue,
      recordRevenue,
      completionRatePct,
    };
  }, [appointments, jobs, vehicleRecords, partClaims, ratings, selectedMonth]);

  if (!isOpen) return null;

  const [yearStr, mStr] = selectedMonth.split('-');
  const thaiMonthLabel = new Date(Number(yearStr), Number(mStr) - 1, 1).toLocaleDateString('th-TH', {
    month: 'long',
    year: 'numeric',
  });

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4 overflow-y-auto print-modal-root">
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden print-modal-sheet">
        {/* Toolbar (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-zinc-800 bg-zinc-950/70 shrink-0 no-print">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-100">
                ตัวอย่างรายงานสรุปประสิทธิภาพประจำเดือน (A4 PDF)
              </h3>
              <p className="text-[11px] text-zinc-400">
                สรุปยอดนัดหมาย งานบริการที่เสร็จสิ้น และคะแนนความพึงพอใจ CSAT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-zinc-400" />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="เลือกเดือนสำหรับออกรายงาน"
                className="bg-transparent text-xs font-mono text-zinc-100 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์ / บันทึก PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div className="overflow-y-auto p-6 bg-zinc-950/50 print-reset-scroll">
          <div className="bg-white text-slate-900 rounded-xl p-8 shadow-lg max-w-[210mm] mx-auto space-y-6">
            {/* Organization Header */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b-2 border-slate-900">
              <div>
                <h1 className="text-xl font-black text-slate-900">
                  {settings?.name || 'ศูนย์บริการรถยนต์ไฟฟ้า EV Care CRM'}
                </h1>
                <p className="text-xs text-slate-600 mt-1">
                  {settings?.branch || 'สาขาสำนักงานใหญ่'} · โทร: {settings?.phone || '02-789-9999'}
                </p>
                {settings?.address && (
                  <p className="text-[11px] text-slate-500 mt-0.5">{settings.address}</p>
                )}
              </div>
              <div className="sm:text-right">
                <div className="text-sm font-extrabold text-emerald-700">
                  รายงานสรุปประสิทธิภาพประจำเดือน (Monthly Performance Report)
                </div>
                <div className="text-xs font-bold text-slate-800 mt-1">
                  ประจำเดือน: {thaiMonthLabel}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                  พิมพ์เมื่อ: {new Date().toLocaleDateString('th-TH')} · ผู้จัดทำ: {currentUser.name}
                </div>
              </div>
            </div>

            {/* 4 Executive Summary Boxes */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
                <div className="text-[11px] font-semibold text-slate-500">นัดหมายทั้งหมด</div>
                <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1">
                  {monthData.monthAppointments.length}
                </div>
                <div className="text-[10px] text-slate-500 font-mono">
                  รอเข้า {monthData.pendingAppointments.length} · ยกเลิก{' '}
                  {monthData.cancelledAppointments.length}
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
                <div className="text-[11px] font-semibold text-slate-500">บริการเสร็จสิ้น</div>
                <div className="text-2xl font-black text-emerald-700 font-mono tabular-nums mt-1">
                  {monthData.completedAppointments.length + monthData.completedJobs.length}
                </div>
                <div className="text-[10px] text-emerald-700 font-mono">
                  อัตราสำเร็จ {monthData.completionRatePct}% (นัดหมาย {monthData.completedAppointments.length} + ซ่อม{' '}
                  {monthData.completedJobs.length})
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
                <div className="text-[11px] font-semibold text-slate-500">คะแนน CSAT เฉลี่ย</div>
                <div className="text-2xl font-black text-amber-600 font-mono tabular-nums mt-1 flex items-center gap-1">
                  <Star className="w-5 h-5 fill-amber-500 text-amber-500" />
                  <span>{monthData.avgCsat > 0 ? monthData.avgCsat : '-'}</span>
                  <span className="text-xs font-normal text-slate-500">/ 5</span>
                </div>
                <div className="text-[10px] text-slate-600 font-mono">
                  ประเมิน {monthData.monthRatings.length} รายการ · พึงพอใจ{' '}
                  {monthData.csatSatisfactionPct}%
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
                <div className="text-[11px] font-semibold text-slate-500">รายได้รวมประจำเดือน</div>
                <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1">
                  ฿{monthData.totalRevenue.toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-500 font-mono">
                  รถในฐานข้อมูล {vehicles.length} คัน
                </div>
              </div>
            </div>

            {/* Section 1: Appointments & Service Completions Table */}
            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>
                  1. รายการนัดหมายและงานบริการในเดือน ({monthData.monthAppointments.length} รายการ)
                </span>
              </h2>
              {monthData.monthAppointments.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  ไม่มีข้อมูลนัดหมายในเดือน {thaiMonthLabel}
                </p>
              ) : (
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-y border-slate-300">
                      <th className="py-2 px-2 text-left">วันที่/เวลา</th>
                      <th className="py-2 px-2 text-left">ทะเบียน</th>
                      <th className="py-2 px-2 text-left">ลูกค้า / รุ่นรถ</th>
                      <th className="py-2 px-2 text-left">ประเภทบริการ</th>
                      <th className="py-2 px-2 text-left">สถานะ</th>
                      <th className="py-2 px-2 text-right">ค่าบริการ (฿)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {monthData.monthAppointments.map((app) => (
                      <tr key={app.id}>
                        <td className="py-1.5 px-2 font-mono whitespace-nowrap">
                          {app.date} {app.time}
                        </td>
                        <td className="py-1.5 px-2 font-mono font-bold">{app.licensePlate}</td>
                        <td className="py-1.5 px-2">
                          <div className="font-semibold text-slate-800">{app.customerName}</div>
                          <div className="text-[10px] text-slate-500">{app.carModel}</div>
                        </td>
                        <td className="py-1.5 px-2">
                          {APPOINTMENT_TYPE_LABELS[app.serviceType] || app.serviceType}
                        </td>
                        <td className="py-1.5 px-2 font-semibold">
                          {app.status === 'completed'
                            ? 'เสร็จสิ้น'
                            : app.status === 'in_progress'
                            ? 'กำลังตรวจเช็ค'
                            : app.status === 'checked_in'
                            ? 'เช็คอินแล้ว'
                            : app.status === 'cancelled'
                            ? 'ยกเลิก'
                            : 'นัดหมาย'}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums font-semibold">
                          ฿{(app.totalCost || 0).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Section 2: CSAT Evaluations Summary */}
            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
                <Star className="w-4 h-4 text-amber-600" />
                <span>
                  2. สรุปผลการประเมินความพึงพอใจลูกค้า CSAT ({monthData.monthRatings.length} รายการ
                  {monthData.complaintCount > 0 ? ` · ข้อร้องเรียน ${monthData.complaintCount}` : ''})
                </span>
              </h2>
              {monthData.monthRatings.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  ไม่มีข้อมูลผลประเมิน CSAT ในเดือน {thaiMonthLabel}
                </p>
              ) : (
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-y border-slate-300">
                      <th className="py-2 px-2 text-left">วันที่</th>
                      <th className="py-2 px-2 text-left">ทะเบียน</th>
                      <th className="py-2 px-2 text-left">ชื่อลูกค้า</th>
                      <th className="py-2 px-2 text-right">คะแนนเฉลี่ย</th>
                      <th className="py-2 px-2 text-left">ข้อคิดเห็น</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {monthData.monthRatings.map((r) => (
                      <tr key={r.id}>
                        <td className="py-1.5 px-2 font-mono whitespace-nowrap">{r.createdAt}</td>
                        <td className="py-1.5 px-2 font-mono font-bold">{r.licensePlate}</td>
                        <td className="py-1.5 px-2">{r.customerName}</td>
                        <td className="py-1.5 px-2 text-right font-mono font-bold text-amber-700">
                          {r.averageRating} / 5.0
                        </td>
                        <td className="py-1.5 px-2 text-slate-700">
                          {r.comment || '-'}
                          {r.isComplaint ? ' [ข้อร้องเรียน]' : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Section 3: Parts Claims & Revenue Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-bold text-slate-800">สรุปโครงสร้างรายได้ประจำเดือน</div>
                <div className="flex justify-between font-mono">
                  <span className="text-slate-600">รายได้จากนัดหมายเช็คระยะ:</span>
                  <span className="font-semibold">฿{monthData.appRevenue.toLocaleString()}</span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-slate-600">รายได้จากงานซ่อมแก้ไขปัญหา:</span>
                  <span className="font-semibold">฿{monthData.jobRevenue.toLocaleString()}</span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-slate-600">รายได้ซ่อมบำรุง/เปลี่ยนอะไหล่:</span>
                  <span className="font-semibold">฿{monthData.recordRevenue.toLocaleString()}</span>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-bold text-slate-800">สรุปงานเคลมอะไหล่ในเดือน</div>
                <div className="flex justify-between font-mono">
                  <span className="text-slate-600">เปิดใบเคลมในเดือนนี้:</span>
                  <span className="font-semibold">{monthData.monthClaims.length} ใบ</span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-slate-600">เปลี่ยนเคลมเสร็จสิ้น:</span>
                  <span className="font-semibold">
                    {monthData.monthClaims.filter((c) => c.status === 'completed').length} ใบ
                  </span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-slate-600">มูลค่าเคลมรวม:</span>
                  <span className="font-semibold">
                    ฿
                    {monthData.monthClaims
                      .reduce((s, c) => s + (c.estimatedCost || 0), 0)
                      .toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Sign-off Footer */}
            <div className="grid grid-cols-2 gap-8 pt-6 text-center text-xs text-slate-600">
              <div className="space-y-6">
                <div className="border-b border-slate-400 w-48 mx-auto pt-4" />
                <div>
                  <div className="font-semibold text-slate-800">{currentUser.name}</div>
                  <div className="text-[11px] text-slate-500">ผู้จัดทำรายงาน</div>
                </div>
              </div>
              <div className="space-y-6">
                <div className="border-b border-slate-400 w-48 mx-auto pt-4" />
                <div>
                  <div className="font-semibold text-slate-800">ผู้จัดการศูนย์บริการ</div>
                  <div className="text-[11px] text-slate-500">ผู้อนุมัติ / รับทราบ</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
