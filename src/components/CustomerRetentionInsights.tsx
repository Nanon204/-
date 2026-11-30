import React, { useMemo, useState } from 'react';
import {
  UserX,
  AlertTriangle,
  Search,
  CalendarPlus,
  MessageSquare,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { Appointment, Vehicle, VehicleMaintenanceRecord } from '../types';
import { normalizePlate } from '../utils/evServiceLogic';

interface CustomerRetentionInsightsProps {
  vehicles: Vehicle[];
  appointments: Appointment[];
  vehicleRecords: VehicleMaintenanceRecord[];
  onBookAppointmentForCar?: (vehicle: Vehicle) => void;
  onNavigateTab: (tabId: string) => void;
}

type RiskFilter = 'all' | 'critical' | 'high';

interface FlaggedRetentionAccount {
  vehicle: Vehicle;
  lastVisitDate: string;
  daysSinceLastVisit: number;
  monthsSinceLastVisit: number;
  totalVisits: number;
  lifetimeSpend: number;
  riskTier: 'critical' | 'high';
}

export const CustomerRetentionInsights: React.FC<CustomerRetentionInsightsProps> = ({
  vehicles,
  appointments,
  vehicleRecords,
  onBookAppointmentForCar,
  onNavigateTab,
}) => {
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const retentionStats = useMemo(() => {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const todayMs = new Date(todayStr).getTime();

    const accounts: FlaggedRetentionAccount[] = [];
    let activeWithin6Months = 0;

    for (const veh of vehicles) {
      const normPlate = normalizePlate(veh.licensePlate);

      const carApps = appointments.filter(
        (a) =>
          a.status !== 'cancelled' &&
          (a.vehicleId === veh.id || normalizePlate(a.licensePlate) === normPlate)
      );
      const carRecords = vehicleRecords.filter(
        (r) => r.vehicleId === veh.id || normalizePlate(r.licensePlate) === normPlate
      );

      // Gather all historical visit dates up to today
      const candidateDates: string[] = [];
      carApps.forEach((a) => {
        if (a.date && a.date <= todayStr) {
          candidateDates.push(a.date);
        }
      });
      carRecords.forEach((r) => {
        if (r.date && r.date <= todayStr) {
          candidateDates.push(r.date);
        }
      });
      if (veh.lastServiceDate && veh.lastServiceDate <= todayStr) {
        candidateDates.push(veh.lastServiceDate);
      }

      // If no past visits exist, fall back to vehicle createdAt date
      let lastVisitDate = candidateDates.sort().reverse()[0];
      if (!lastVisitDate) {
        lastVisitDate = (veh.createdAt || todayStr).split('T')[0];
      }

      const lastVisitMs = new Date(lastVisitDate).getTime();
      const daysSinceLastVisit = Math.max(
        0,
        Math.floor((todayMs - lastVisitMs) / (1000 * 60 * 60 * 24))
      );
      const monthsSinceLastVisit = Math.round((daysSinceLastVisit / 30) * 10) / 10;

      const totalVisits = carApps.length + carRecords.length;
      const lifetimeSpend =
        carApps.reduce((sum, a) => sum + (a.totalCost || 0), 0) +
        carRecords.reduce((sum, r) => sum + (r.cost || 0), 0);

      // Flag customers who haven't visited in over 6 months (> 180 days)
      if (daysSinceLastVisit > 180) {
        accounts.push({
          vehicle: veh,
          lastVisitDate,
          daysSinceLastVisit,
          monthsSinceLastVisit,
          totalVisits,
          lifetimeSpend,
          riskTier: daysSinceLastVisit > 270 ? 'critical' : 'high',
        });
      } else {
        activeWithin6Months += 1;
      }
    }

    accounts.sort((a, b) => b.daysSinceLastVisit - a.daysSinceLastVisit);

    const criticalCount = accounts.filter((a) => a.riskTier === 'critical').length;
    const highCount = accounts.filter((a) => a.riskTier === 'high').length;
    const retentionRatePct =
      vehicles.length > 0 ? Math.round((activeWithin6Months / vehicles.length) * 100) : 100;
    const revenueAtRisk = accounts.reduce(
      (sum, a) => sum + (a.lifetimeSpend > 0 ? a.lifetimeSpend : 1500),
      0
    );

    return {
      accounts,
      criticalCount,
      highCount,
      activeWithin6Months,
      retentionRatePct,
      revenueAtRisk,
    };
  }, [vehicles, appointments, vehicleRecords]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return retentionStats.accounts.filter((acc) => {
      if (riskFilter !== 'all' && acc.riskTier !== riskFilter) return false;
      if (q) {
        const hay = `${acc.vehicle.licensePlate} ${acc.vehicle.customerName} ${acc.vehicle.brand} ${acc.vehicle.model} ${acc.vehicle.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [retentionStats.accounts, riskFilter, searchQuery]);

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-5">
      {/* Header & Filter Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
        <div>
          <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
            <UserX className="w-4 h-4 text-rose-400" />
            <span>Customer Retention Insights (ลูกค้าขาดการเข้าศูนย์เกิน 6 เดือน)</span>
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            วิเคราะห์ข้อมูลนัดหมาย (appointments) และประวัติซ่อมบำรุง (vehicleRecords) เพื่อคัดกรองบัญชีลูกค้าความเสี่ยงสูง
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center p-1 bg-zinc-950 border border-zinc-800 rounded-xl">
            <button
              type="button"
              onClick={() => setRiskFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                riskFilter === 'all'
                  ? 'bg-rose-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ทั้งหมด ({retentionStats.accounts.length})
            </button>
            <button
              type="button"
              onClick={() => setRiskFilter('critical')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                riskFilter === 'critical'
                  ? 'bg-rose-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              วิกฤต &gt; 9 เดือน ({retentionStats.criticalCount})
            </button>
            <button
              type="button"
              onClick={() => setRiskFilter('high')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                riskFilter === 'high'
                  ? 'bg-amber-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              เสี่ยงสูง 6–9 เดือน ({retentionStats.highCount})
            </button>
          </div>
        </div>
      </div>

      {/* 4 Summary Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-zinc-800">
        <div>
          <div className="text-[11px] text-zinc-400">อัตราการรักษาลูกค้า (6 เดือน)</div>
          <div className="text-lg font-black text-emerald-400 font-mono tabular-nums mt-0.5">
            {retentionStats.retentionRatePct}%
          </div>
          <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
            เข้าใช้บริการปกติ {retentionStats.activeWithin6Months}/{vehicles.length} คัน
          </div>
        </div>
        <div>
          <div className="text-[11px] text-zinc-400">บัญชีเสี่ยงสูง (&gt; 6 เดือน)</div>
          <div className="text-lg font-black text-rose-400 font-mono tabular-nums mt-0.5">
            {retentionStats.accounts.length}{' '}
            <span className="text-xs font-normal text-zinc-400">บัญชี</span>
          </div>
          <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
            วิกฤต {retentionStats.criticalCount} · เฝ้าระวัง {retentionStats.highCount}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-zinc-400">มูลค่าฐานรายได้กลุ่มเสี่ยง</div>
          <div className="text-lg font-black text-amber-400 font-mono tabular-nums mt-0.5">
            ฿{retentionStats.revenueAtRisk.toLocaleString()}
          </div>
          <div className="text-[10px] text-zinc-400">ประมาณการโอกาสสูญเสียรายได้</div>
        </div>
        <div>
          <label htmlFor="retention-search" className="sr-only">
            ค้นหาลูกค้ากลุ่มเสี่ยง
          </label>
          <div className="relative mt-1">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-2.5" />
            <input
              id="retention-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="กรองทะเบียน / ชื่อลูกค้า..."
              className="w-full pl-8 pr-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>
      </div>

      {/* High-Risk Accounts List */}
      {filteredAccounts.length === 0 ? (
        <div className="py-10 text-center text-xs text-zinc-400 space-y-2">
          <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500/70" />
          <p>
            {retentionStats.accounts.length === 0
              ? 'ยอดเยี่ยม! ลูกค้าทั้งหมดเข้าใช้บริการอย่างต่อเนื่องภายในรอบ 6 เดือน'
              : 'ไม่พบบัญชีลูกค้าที่ตรงกับตัวกรอง'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-800 max-h-72 overflow-y-auto pr-1">
          {filteredAccounts.map((item) => (
            <div
              key={item.vehicle.id}
              className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <AlertTriangle
                    className={`w-3.5 h-3.5 shrink-0 ${
                      item.riskTier === 'critical' ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  />
                  <span className="font-mono font-bold text-zinc-100">
                    {item.vehicle.licensePlate}
                  </span>
                  <span className="text-zinc-500">·</span>
                  <span className="font-semibold text-zinc-200">{item.vehicle.customerName}</span>
                  <span className="text-zinc-500">·</span>
                  <span className="text-zinc-300">
                    {item.vehicle.brand} {item.vehicle.model}
                  </span>
                  <span className="text-zinc-500">·</span>
                  <span
                    className={`font-mono tabular-nums font-bold ${
                      item.riskTier === 'critical' ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  >
                    {item.riskTier === 'critical' ? 'ความเสี่ยงวิกฤต' : 'ความเสี่ยงสูง'} (ห่าง{' '}
                    {item.monthsSinceLastVisit} เดือน / {item.daysSinceLastVisit} วัน)
                  </span>
                </div>
                <div className="text-[11px] text-zinc-400 font-mono tabular-nums pl-5">
                  เข้าศูนย์ล่าสุด {item.lastVisitDate} · โทร {item.vehicle.phone} · ประวัติ{' '}
                  {item.totalVisits} ครั้ง · ยอดสะสม ฿{item.lifetimeSpend.toLocaleString()}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 pl-5 md:pl-0">
                {onBookAppointmentForCar && (
                  <button
                    type="button"
                    onClick={() => onBookAppointmentForCar(item.vehicle)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>นัดติดตามลูกค้า</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigateTab('line_notifications')}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-cyan-400 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>แจ้งเตือน LINE</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="pt-2 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
        <span>ติดตามลูกค้าที่เกินรอบ 6 เดือนช่วยเพิ่มอัตราการกลับมาเช็คระยะซ้ำ</span>
        <button
          type="button"
          onClick={() => onNavigateTab('vehicle_db')}
          className="text-rose-400 hover:text-rose-300 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <span>ดูฐานข้อมูลรถยนต์ทั้งหมด</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
