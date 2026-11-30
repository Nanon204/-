import React, { useState, useMemo } from 'react';
import {
  Car,
  CalendarClock,
  ShieldCheck,
  Wrench,
  HeartHandshake,
  TrendingUp,
  Clock,
  AlertTriangle,
  ArrowRight,
  Package,
  ClipboardCheck,
  Plus,
  CheckCircle2,
  X,
  BatteryCharging,
  Calendar,
  BarChart3,
  Activity,
  Repeat,
  Flame,
  Sparkles,
  Gauge,
  DollarSign,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Line,
  Area,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Vehicle,
  Appointment,
  EVChecklistInspection,
  IssueDiagnosisJob,
  AddonProduct,
  CSATRating,
  User,
  PartInventoryItem,
  PartClaimRecord,
  VehicleMaintenanceRecord,
  OrganizationSettings,
} from '../types';
import { calculateCSATMetrics, normalizePlate } from '../utils/evServiceLogic';
import { D3VisitTrendChart, D3MonthlyVisitPoint } from './D3VisitTrendChart';
import { CustomerRetentionInsights } from './CustomerRetentionInsights';
import { ServiceLifecycleTimeline } from './ServiceLifecycleTimeline';

interface DashboardViewProps {
  vehicles: Vehicle[];
  appointments: Appointment[];
  checklists: EVChecklistInspection[];
  jobs: IssueDiagnosisJob[];
  addons: AddonProduct[];
  ratings: CSATRating[];
  partsInventory?: PartInventoryItem[];
  partClaims?: PartClaimRecord[];
  vehicleRecords?: VehicleMaintenanceRecord[];
  onNavigateTab: (tabId: string) => void;
  onQuickActionModal?: (
    target: 'appointments' | 'ev_checklist' | 'parts_claims' | 'issue_diagnosis'
  ) => void;
  onOpenMaintenanceOrder?: (appointment?: Appointment | null, vehicle?: Vehicle | null) => void;
  onUpdateAppointmentStatus?: (appointmentId: string, status: Appointment['status']) => void;
  onUpdateJobStatus?: (jobId: string, status: IssueDiagnosisJob['status']) => void;
  onBookAppointmentForCar?: (vehicle: Vehicle) => void;
  onOpenChecklistForCar?: (vehicle: Vehicle) => void;
  settings?: OrganizationSettings;
  currentUser: User;
  theme?: 'dark' | 'light';
}

type ChartMetric = 'count' | 'revenue';
type QueueFilter = 'today' | 'upcoming' | 'jobs';
type VisitAnalyticsMode = 'rate' | 'frequency';
type ClaimCompareBy = 'type' | 'brand';
type HeatmapMode = 'schedule' | 'mileage';

const MONTH_SHORT_TH = [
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

const APPOINTMENT_STATUS_LABELS: Record<Appointment['status'], string> = {
  scheduled: 'นัดหมาย',
  checked_in: 'เช็คอินแล้ว',
  in_progress: 'กำลังตรวจเช็ค',
  completed: 'เสร็จสิ้น',
  cancelled: 'ยกเลิก',
};

const CLAIM_STATUS_LABELS: Record<PartClaimRecord['status'], string> = {
  draft: 'ร่างเอกสาร',
  submitted: 'ยื่นเรื่องแล้ว',
  approved: 'อนุมัติแล้ว',
  parts_arrived: 'อะไหล่มาถึง',
  completed: 'เสร็จสิ้น',
  rejected: 'ไม่อนุมัติ',
};

const CLAIM_TYPE_LABELS: Record<PartClaimRecord['claimType'], string> = {
  warranty_manufacturer: 'รับประกันศูนย์ / ผู้ผลิต',
  supplier_defect: 'อะไหล่ชำรุดซัพพลายเออร์',
  goodwill: 'ดูแลพิเศษ (Goodwill)',
  insurance: 'เคลมประกันภัยรถยนต์',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  vehicles,
  appointments,
  checklists,
  jobs,
  addons,
  ratings,
  partsInventory = [],
  partClaims = [],
  vehicleRecords = [],
  onNavigateTab,
  onQuickActionModal,
  onOpenMaintenanceOrder,
  onUpdateAppointmentStatus,
  onUpdateJobStatus,
  onBookAppointmentForCar,
  onOpenChecklistForCar,
  settings,
  currentUser,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];
  const currentYear = now.getFullYear();
  const currentMonthIdx = now.getMonth();

  // Interactive Controls State
  const [chartMetric, setChartMetric] = useState<ChartMetric>('count');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [visitMode, setVisitMode] = useState<VisitAnalyticsMode>('rate');
  const [claimCompareBy, setClaimCompareBy] = useState<ClaimCompareBy>('type');
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>('schedule');
  const [hoveredPerfMonthIdx, setHoveredPerfMonthIdx] = useState<number | null>(null);
  const [hoveredVisitMonthIdx, setHoveredVisitMonthIdx] = useState<number | null>(null);
  const [selectedVisitMonthIdx, setSelectedVisitMonthIdx] = useState<number | null>(null);
  const [isQuickFabOpen, setIsQuickFabOpen] = useState(true);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>(() => {
    const hasToday = appointments.some((a) => a.date === todayStr && a.status !== 'cancelled');
    return hasToday ? 'today' : 'upcoming';
  });

  // Financial & Operational Aggregations
  const appointmentRevenue = useMemo(
    () =>
      appointments
        .filter((a) => a.status !== 'cancelled')
        .reduce((sum, app) => sum + (app.totalCost || 0), 0),
    [appointments]
  );

  const jobRevenue = useMemo(
    () => jobs.reduce((sum, j) => sum + (j.totalLaborCost || 0) + (j.totalPartsCost || 0), 0),
    [jobs]
  );

  const maintenanceRecordRevenue = useMemo(
    () => vehicleRecords.reduce((sum, r) => sum + (r.cost || 0), 0),
    [vehicleRecords]
  );

  const totalServiceRevenue = appointmentRevenue + jobRevenue + maintenanceRecordRevenue;

  // Fleet & Battery Metrics
  const avgSohPercent = useMemo(() => {
    const evCars = vehicles.filter((v) => v.batterySohPercent > 0);
    if (evCars.length === 0) return 0;
    const sum = evCars.reduce((acc, v) => acc + v.batterySohPercent, 0);
    return Math.round((sum / evCars.length) * 10) / 10;
  }, [vehicles]);

  // Queues & Active Work
  const todayAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.date === todayStr && a.status !== 'cancelled')
        .sort((a, b) => a.time.localeCompare(b.time)),
    [appointments, todayStr]
  );

  const upcomingAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.date >= todayStr && a.status !== 'completed' && a.status !== 'cancelled')
        .sort((a, b) => (a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date))),
    [appointments, todayStr]
  );

  const activeJobs = useMemo(() => jobs.filter((j) => j.status !== 'completed'), [jobs]);

  // Checklist Metrics
  const checklistPassRate = useMemo(() => {
    if (checklists.length === 0) return 0;
    const passed = checklists.filter((c) => c.overallStatus === 'passed').length;
    return Math.round((passed / checklists.length) * 100);
  }, [checklists]);

  const checklistByPowertrain = useMemo(() => {
    const counts = { EV: 0, HYBRID: 0, ICE: 0 };
    checklists.forEach((c) => {
      const vt = c.vehicleType || 'EV';
      counts[vt] = (counts[vt] || 0) + 1;
    });
    return counts;
  }, [checklists]);

  // Inventory & Claims Metrics
  const lowStockParts = useMemo(
    () =>
      partsInventory
        .filter((p) => p.stockQty <= p.minStockAlert)
        .sort((a, b) => a.stockQty - b.stockQty),
    [partsInventory]
  );

  const totalInventoryValue = useMemo(
    () => partsInventory.reduce((sum, p) => sum + p.stockQty * p.sellingPrice, 0),
    [partsInventory]
  );

  const activeClaims = useMemo(
    () => partClaims.filter((c) => c.status !== 'completed' && c.status !== 'rejected'),
    [partClaims]
  );

  // CSAT & Complaints
  const csat = useMemo(() => calculateCSATMetrics(ratings), [ratings]);
  const openComplaints = useMemo(
    () => ratings.filter((r) => r.isComplaint && r.complaintStatus !== 'resolved'),
    [ratings]
  );

  // Available Years for Chart
  const availableYears = useMemo(() => {
    const set = new Set<number>([currentYear]);
    appointments.forEach((a) => {
      const y = parseInt(a.date.split('-')[0], 10);
      if (!isNaN(y)) set.add(y);
    });
    jobs.forEach((j) => {
      const y = parseInt(j.createdAt.split('-')[0], 10);
      if (!isNaN(y)) set.add(y);
    });
    vehicleRecords.forEach((r) => {
      const y = parseInt(r.date.split('-')[0], 10);
      if (!isNaN(y)) set.add(y);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [appointments, jobs, vehicleRecords, currentYear]);

  // 12-Month Combined Analytics (Appointments + Jobs + Maintenance Records)
  const monthlyStats = useMemo(() => {
    const counts = Array(12).fill(0) as number[];
    const completed = Array(12).fill(0) as number[];
    const revenue = Array(12).fill(0) as number[];

    appointments.forEach((app) => {
      if (app.status === 'cancelled') return;
      const [yStr, mStr] = app.date.split('-');
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10) - 1;
      if (y === selectedYear && m >= 0 && m < 12) {
        counts[m] += 1;
        revenue[m] += app.totalCost || 0;
        if (app.status === 'completed') completed[m] += 1;
      }
    });

    jobs.forEach((j) => {
      const [yStr, mStr] = j.createdAt.split('-');
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10) - 1;
      if (y === selectedYear && m >= 0 && m < 12) {
        counts[m] += 1;
        revenue[m] += (j.totalLaborCost || 0) + (j.totalPartsCost || 0);
        if (j.status === 'completed') completed[m] += 1;
      }
    });

    vehicleRecords.forEach((r) => {
      const [yStr, mStr] = r.date.split('-');
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10) - 1;
      if (y === selectedYear && m >= 0 && m < 12) {
        revenue[m] += r.cost || 0;
      }
    });

    const totalCount = counts.reduce((a, b) => a + b, 0);
    const totalCompleted = completed.reduce((a, b) => a + b, 0);
    const totalYearRevenue = revenue.reduce((a, b) => a + b, 0);
    const completionRate = totalCount > 0 ? Math.round((totalCompleted / totalCount) * 100) : 0;

    return {
      counts,
      completed,
      revenue,
      totalCount,
      totalCompleted,
      totalYearRevenue,
      completionRate,
    };
  }, [appointments, jobs, vehicleRecords, selectedYear]);

  // Vehicles Due / Overdue for Periodic Maintenance
  const maintenanceWatchlist = useMemo(() => {
    const todayMs = new Date(todayStr).getTime();
    return vehicles
      .map((v) => {
        const dueMs = new Date(v.nextServiceDueDate).getTime();
        const diffDays = Math.ceil((dueMs - todayMs) / (1000 * 60 * 60 * 24));
        const kmRemaining = v.nextServiceDueMileageKm - v.currentMileageKm;
        const isOverdue = diffDays < 0 || kmRemaining <= 0;
        const isDueSoon = !isOverdue && (diffDays <= 30 || kmRemaining <= 1500);
        return {
          vehicle: v,
          diffDays,
          kmRemaining,
          isOverdue,
          isDueSoon,
          urgencyRank: isOverdue ? 0 : isDueSoon ? 1 : 2,
        };
      })
      .sort((a, b) => a.urgencyRank - b.urgencyRank || a.diffDays - b.diffDays)
      .slice(0, 6);
  }, [vehicles, todayStr]);

  // Top Brands Distribution
  const topBrands = useMemo(() => {
    const map = new Map<string, number>();
    vehicles.forEach((v) => {
      const brandName = v.brand.split(' ')[0];
      map.set(brandName, (map.get(brandName) || 0) + 1);
    });
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [vehicles]);

  const maxChartValue = useMemo(() => {
    const arr = chartMetric === 'count' ? monthlyStats.counts : monthlyStats.revenue;
    return Math.max(...arr, chartMetric === 'count' ? 4 : 1000);
  }, [chartMetric, monthlyStats]);

  // Deep KPI 1: Monthly Visit Rate & Repeat Retention Analytics
  const visitRateStats = useMemo(() => {
    const monthVisitEvents = Array.from({ length: 12 }, () => 0);
    const monthPlateSets = Array.from({ length: 12 }, () => new Set<string>());
    const yearlyPlateVisitCounts = new Map<string, number>();

    const recordVisit = (dateStr: string, plate: string) => {
      if (!dateStr || !plate) return;
      const [yStr, mStr] = dateStr.split('-');
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10) - 1;
      if (y === selectedYear && m >= 0 && m < 12) {
        const norm = normalizePlate(plate);
        monthVisitEvents[m] += 1;
        monthPlateSets[m].add(norm);
        yearlyPlateVisitCounts.set(norm, (yearlyPlateVisitCounts.get(norm) || 0) + 1);
      }
    };

    appointments.forEach((a) => {
      if (a.status !== 'cancelled') recordVisit(a.date, a.licensePlate);
    });
    jobs.forEach((j) => recordVisit(j.createdAt, j.licensePlate));
    vehicleRecords.forEach((r) => recordVisit(r.date, r.licensePlate));

    const fleetCount = vehicles.length;
    const months = MONTH_SHORT_TH.map((label, idx) => {
      const visits = monthVisitEvents[idx];
      const uniqueCars = monthPlateSets[idx].size;
      const visitRatePct = fleetCount > 0 ? Math.round((uniqueCars / fleetCount) * 1000) / 10 : 0;
      const repeatRatio = uniqueCars > 0 ? Math.round((visits / uniqueCars) * 10) / 10 : 0;
      return {
        idx,
        label,
        visits,
        uniqueCars,
        visitRatePct,
        repeatRatio,
      };
    });

    const activeMonths = months.filter((m) => m.visits > 0);
    const avgActiveVisitRatePct =
      activeMonths.length > 0
        ? Math.round(
            (activeMonths.reduce((s, m) => s + m.visitRatePct, 0) / activeMonths.length) * 10
          ) / 10
        : 0;

    const totalYearVisits = monthVisitEvents.reduce((a, b) => a + b, 0);
    const uniqueVisitedCarsYear = yearlyPlateVisitCounts.size;
    const repeatVisitedCarsYear = Array.from(yearlyPlateVisitCounts.values()).filter(
      (cnt) => cnt >= 2
    ).length;
    const repeatRetentionPct =
      uniqueVisitedCarsYear > 0
        ? Math.round((repeatVisitedCarsYear / uniqueVisitedCarsYear) * 1000) / 10
        : 0;
    const avgTicketPerVisit =
      totalYearVisits > 0 ? Math.round(monthlyStats.totalYearRevenue / totalYearVisits) : 0;

    const peakMonth = months.reduce(
      (best, cur) => (cur.visitRatePct > best.visitRatePct ? cur : best),
      months[0]
    );

    // Compare latest 2 active months (MoM delta)
    let momDeltaPct = 0;
    if (activeMonths.length >= 2) {
      const prev = activeMonths[activeMonths.length - 2];
      const curr = activeMonths[activeMonths.length - 1];
      momDeltaPct = Math.round((curr.visitRatePct - prev.visitRatePct) * 10) / 10;
    }

    const maxVisitsInMonth = Math.max(...monthVisitEvents, 2);

    return {
      months,
      fleetCount,
      avgActiveVisitRatePct,
      totalYearVisits,
      uniqueVisitedCarsYear,
      repeatVisitedCarsYear,
      repeatRetentionPct,
      avgTicketPerVisit,
      peakMonth,
      momDeltaPct,
      maxVisitsInMonth,
    };
  }, [appointments, jobs, vehicleRecords, vehicles.length, selectedYear, monthlyStats.totalYearRevenue]);

  // Deep KPI 2: Parts Claim Efficiency Comparison
  const claimEfficiencyStats = useMemo(() => {
    const calcAgeDays = (start: string, end: string) => {
      const startMs = new Date(start).getTime();
      const endMs = new Date(end).getTime();
      if (isNaN(startMs) || isNaN(endMs)) return 0;
      return Math.max(0, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)));
    };

    const total = partClaims.length;
    const nonDraft = partClaims.filter((c) => c.status !== 'draft');
    const completed = partClaims.filter((c) => c.status === 'completed');
    const approvedOrDone = partClaims.filter(
      (c) => c.status === 'approved' || c.status === 'parts_arrived' || c.status === 'completed'
    );
    const rejected = partClaims.filter((c) => c.status === 'rejected');

    const approvalRatePct =
      nonDraft.length > 0 ? Math.round((approvedOrDone.length / nonDraft.length) * 1000) / 10 : 0;
    const completionRatePct =
      total > 0 ? Math.round((completed.length / total) * 1000) / 10 : 0;

    const avgTurnaroundDays =
      completed.length > 0
        ? Math.round(
            (completed.reduce((sum, c) => sum + calcAgeDays(c.claimDate, c.updatedAt), 0) /
              completed.length) *
              10
          ) / 10
        : 0;

    const totalClaimValue = partClaims.reduce((s, c) => s + (c.estimatedCost || 0), 0);
    const recoveredValue = approvedOrDone.reduce((s, c) => s + (c.estimatedCost || 0), 0);
    const recoveryRatePct =
      totalClaimValue > 0 ? Math.round((recoveredValue / totalClaimValue) * 1000) / 10 : 0;

    // Group comparison builder
    const groupMap = new Map<
      string,
      {
        key: string;
        label: string;
        items: PartClaimRecord[];
      }
    >();

    partClaims.forEach((clm) => {
      const key =
        claimCompareBy === 'type'
          ? clm.claimType
          : (clm.brand || 'ไม่ระบุยี่ห้อ').split(' ')[0];
      const label =
        claimCompareBy === 'type'
          ? CLAIM_TYPE_LABELS[clm.claimType] || clm.claimType
          : (clm.brand || 'ไม่ระบุยี่ห้อ').split(' ')[0];
      const existing = groupMap.get(key);
      if (existing) {
        existing.items.push(clm);
      } else {
        groupMap.set(key, { key, label, items: [clm] });
      }
    });

    const comparisonRows = Array.from(groupMap.values())
      .map((grp) => {
        const gTotal = grp.items.length;
        const gNonDraft = grp.items.filter((c) => c.status !== 'draft').length;
        const gDone = grp.items.filter((c) => c.status === 'completed');
        const gApproved = grp.items.filter(
          (c) => c.status === 'approved' || c.status === 'parts_arrived' || c.status === 'completed'
        );
        const gPending = grp.items.filter(
          (c) => c.status !== 'completed' && c.status !== 'rejected'
        );
        const gCost = grp.items.reduce((s, c) => s + (c.estimatedCost || 0), 0);
        const gRecovered = gApproved.reduce((s, c) => s + (c.estimatedCost || 0), 0);
        const gAvgTat =
          gDone.length > 0
            ? Math.round(
                (gDone.reduce((s, c) => s + calcAgeDays(c.claimDate, c.updatedAt), 0) /
                  gDone.length) *
                  10
              ) / 10
            : gPending.length > 0
            ? Math.round(
                (gPending.reduce((s, c) => s + calcAgeDays(c.claimDate, todayStr), 0) /
                  gPending.length) *
                  10
              ) / 10
            : 0;
        const gEfficiencyPct =
          gNonDraft > 0 ? Math.round((gApproved.length / gNonDraft) * 100) : 0;

        return {
          key: grp.key,
          label: grp.label,
          total: gTotal,
          completedCount: gDone.length,
          approvedCount: gApproved.length,
          pendingCount: gPending.length,
          avgTatDays: gAvgTat,
          hasCompletedTat: gDone.length > 0,
          totalCost: gCost,
          recoveredCost: gRecovered,
          efficiencyPct: gEfficiencyPct,
        };
      })
      .sort((a, b) => b.total - a.total || b.totalCost - a.totalCost);

    return {
      total,
      completedCount: completed.length,
      approvedCount: approvedOrDone.length,
      rejectedCount: rejected.length,
      approvalRatePct,
      completionRatePct,
      avgTurnaroundDays,
      totalClaimValue,
      recoveredValue,
      recoveryRatePct,
      comparisonRows,
    };
  }, [partClaims, claimCompareBy, todayStr]);

  // Helper: Last 6 Months Anchored Sequence (YYYY-MM)
  const last6MonthsMeta = useMemo(() => {
    const arr: Array<{ key: string; label: string; year: number; monthZero: number }> = [];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(currentYear, currentMonthIdx - offset, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      arr.push({
        key,
        label: `${MONTH_SHORT_TH[m]} ${String(y + 543).slice(-2)}`,
        year: y,
        monthZero: m,
      });
    }
    return arr;
  }, [currentYear, currentMonthIdx]);

  // 1. Recharts Performance Trends (Last 6 Months: Monthly Visit Rate & Part Claim Success Ratio)
  const rechartsPerformanceData = useMemo(() => {
    const fleetSize = Math.max(vehicles.length, 1);
    return last6MonthsMeta.map((m) => {
      const visitedPlates = new Set<string>();
      appointments.forEach((a) => {
        if (a.status !== 'cancelled' && a.date.startsWith(m.key)) {
          visitedPlates.add(normalizePlate(a.licensePlate));
        }
      });
      jobs.forEach((j) => {
        if (j.createdAt.startsWith(m.key)) {
          visitedPlates.add(normalizePlate(j.licensePlate));
        }
      });
      vehicleRecords.forEach((r) => {
        if (r.date.startsWith(m.key)) {
          visitedPlates.add(normalizePlate(r.licensePlate));
        }
      });
      const visitRate = Math.round((visitedPlates.size / fleetSize) * 1000) / 10;

      const monthClaims = partClaims.filter(
        (c) => c.claimDate.startsWith(m.key) && c.status !== 'draft'
      );
      const successClaims = monthClaims.filter(
        (c) => c.status === 'approved' || c.status === 'parts_arrived' || c.status === 'completed'
      );
      const claimSuccessRatio =
        monthClaims.length > 0 ? Math.round((successClaims.length / monthClaims.length) * 1000) / 10 : 0;

      return {
        month: m.label,
        visitRate,
        claimSuccessRatio,
        visitedCount: visitedPlates.size,
        claimsTotal: monthClaims.length,
        claimsSuccess: successClaims.length,
      };
    });
  }, [last6MonthsMeta, vehicles.length, appointments, jobs, vehicleRecords, partClaims]);

  // 2. D3-Powered Monthly Visit Rate & Growth Patterns (Last 6 Months from Appointments)
  const d3VisitTrendData = useMemo<D3MonthlyVisitPoint[]>(() => {
    const fleetSize = Math.max(vehicles.length, 1);
    const raw = last6MonthsMeta.map((m) => {
      const monthApps = appointments.filter(
        (a) => a.status !== 'cancelled' && a.date.startsWith(m.key)
      );
      const uniquePlates = new Set(monthApps.map((a) => normalizePlate(a.licensePlate)));
      const visitRatePct = Math.round((uniquePlates.size / fleetSize) * 1000) / 10;
      return {
        monthKey: m.key,
        label: m.label,
        appointmentsCount: monthApps.length,
        uniqueCars: uniquePlates.size,
        visitRatePct,
      };
    });

    return raw.map((item, idx) => {
      if (idx === 0) return { ...item, momGrowthPct: null };
      const prev = raw[idx - 1].visitRatePct;
      const momGrowthPct =
        prev > 0
          ? Math.round(((item.visitRatePct - prev) / prev) * 1000) / 10
          : item.visitRatePct > 0
          ? 100
          : 0;
      return { ...item, momGrowthPct };
    });
  }, [last6MonthsMeta, appointments, vehicles.length]);

  // 3. Maintenance Heatmap (Schedule Peak + Mileage Interval Peak)
  const heatmapData = useMemo(() => {
    const dayLabels = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'];
    const slotLabels = ['08:00-10:00', '10:00-12:00', '13:00-15:00', '15:00-17:00'];
    const scheduleMatrix = Array.from({ length: 4 }, () => Array(7).fill(0) as number[]);

    appointments.forEach((app) => {
      if (app.status === 'cancelled') return;
      const d = new Date(app.date);
      if (isNaN(d.getTime())) return;
      const dayIdx = (d.getDay() + 6) % 7; // Mon=0 .. Sun=6
      const hour = parseInt((app.time || '10:00').split(':')[0], 10);
      const slotIdx = hour < 10 ? 0 : hour < 12 ? 1 : hour < 15 ? 2 : 3;
      scheduleMatrix[slotIdx][dayIdx] += 1;
    });

    // Factor vehicle mileages approaching intervals into recommended booking peaks
    vehicles.forEach((v) => {
      const dueDate = new Date(v.nextServiceDueDate);
      if (!isNaN(dueDate.getTime())) {
        const dayIdx = (dueDate.getDay() + 6) % 7;
        const kmRem = v.nextServiceDueMileageKm - v.currentMileageKm;
        if (kmRem <= 3000) {
          scheduleMatrix[kmRem <= 1000 ? 0 : 1][dayIdx] += 1;
        }
      }
    });

    let scheduleMax = 1;
    let schedulePeak = { day: dayLabels[0], slot: slotLabels[0], count: 0 };
    scheduleMatrix.forEach((row, sIdx) => {
      row.forEach((val, dIdx) => {
        if (val > scheduleMax) scheduleMax = val;
        if (val > schedulePeak.count) {
          schedulePeak = { day: dayLabels[dIdx], slot: slotLabels[sIdx], count: val };
        }
      });
    });

    // Mileage Bracket x Last 6 Months Matrix
    const mileageBrackets = ['0-10k กม.', '10k-20k กม.', '20k-30k กม.', '30k+ กม.'];
    const getBracketIdx = (km: number) => (km <= 10000 ? 0 : km <= 20000 ? 1 : km <= 30000 ? 2 : 3);
    const mileageMatrix = Array.from(
      { length: 4 },
      () => Array(last6MonthsMeta.length).fill(0) as number[]
    );

    appointments.forEach((app) => {
      if (app.status === 'cancelled') return;
      const mIdx = last6MonthsMeta.findIndex((m) => app.date.startsWith(m.key));
      if (mIdx >= 0) {
        mileageMatrix[getBracketIdx(app.currentMileageKm || 0)][mIdx] += 1;
      }
    });
    vehicleRecords.forEach((rec) => {
      const mIdx = last6MonthsMeta.findIndex((m) => rec.date.startsWith(m.key));
      if (mIdx >= 0) {
        mileageMatrix[getBracketIdx(rec.mileageKm || 0)][mIdx] += 1;
      }
    });
    // Include current fleet distribution in latest month column for mileage capacity planning
    vehicles.forEach((v) => {
      mileageMatrix[getBracketIdx(v.currentMileageKm)][last6MonthsMeta.length - 1] += 1;
    });

    let mileageMax = 1;
    let mileagePeak = { bracket: mileageBrackets[0], month: last6MonthsMeta[0]?.label || '', count: 0 };
    mileageMatrix.forEach((row, bIdx) => {
      row.forEach((val, mIdx) => {
        if (val > mileageMax) mileageMax = val;
        if (val > mileagePeak.count) {
          mileagePeak = {
            bracket: mileageBrackets[bIdx],
            month: last6MonthsMeta[mIdx]?.label || '',
            count: val,
          };
        }
      });
    });

    return {
      dayLabels,
      slotLabels,
      scheduleMatrix,
      scheduleMax,
      schedulePeak,
      mileageBrackets,
      mileageMatrix,
      mileageMax,
      mileagePeak,
    };
  }, [appointments, vehicleRecords, vehicles, last6MonthsMeta]);

  // 4. Predictive Trend (SMA-3 Next 3 Months Appointment Volume Forecast)
  const predictiveTrendData = useMemo(() => {
    const historyCounts = last6MonthsMeta.map((m) => {
      const count = appointments.filter(
        (a) => a.status !== 'cancelled' && a.date.startsWith(m.key)
      ).length;
      return {
        label: m.label,
        actual: count,
        forecast: null as number | null,
        isForecast: false,
      };
    });

    // Simple Moving Average (window = 3) iterative rolling forecast for next 3 months
    const windowSeries = historyCounts.slice(-3).map((h) => h.actual);
    const trailingAvg =
      windowSeries.length > 0
        ? Math.round((windowSeries.reduce((a, b) => a + b, 0) / windowSeries.length) * 10) / 10
        : 0;

    const forecastPoints: Array<{
      label: string;
      actual: number | null;
      forecast: number;
      isForecast: boolean;
    }> = [];

    const rolling = [...windowSeries];
    for (let step = 1; step <= 3; step++) {
      const d = new Date(currentYear, currentMonthIdx + step, 1);
      const mLabel = `${MONTH_SHORT_TH[d.getMonth()]} ${String(d.getFullYear() + 543).slice(-2)}`;
      const slice = rolling.slice(-3);
      const avg =
        slice.length > 0
          ? Math.round((slice.reduce((a, b) => a + b, 0) / slice.length) * 10) / 10
          : 0;
      rolling.push(avg);
      forecastPoints.push({
        label: mLabel,
        actual: null,
        forecast: avg,
        isForecast: true,
      });
    }

    // Connect last actual to first forecast smoothly in Recharts
    const combinedChart = [
      ...historyCounts.slice(-3).map((pt, idx, arr) => ({
        ...pt,
        forecast: idx === arr.length - 1 ? pt.actual : null,
      })),
      ...forecastPoints,
    ];

    const totalForecastNext3M =
      Math.round(forecastPoints.reduce((s, p) => s + p.forecast, 0) * 10) / 10;
    const latestActual = historyCounts[historyCounts.length - 1]?.actual || 0;
    const nextMonthForecast = forecastPoints[0]?.forecast || 0;
    const growthDeltaPct =
      latestActual > 0
        ? Math.round(((nextMonthForecast - latestActual) / latestActual) * 1000) / 10
        : 0;

    return {
      combinedChart,
      forecastPoints,
      trailingAvg,
      totalForecastNext3M,
      growthDeltaPct,
    };
  }, [last6MonthsMeta, appointments, currentYear, currentMonthIdx]);

  // 5. Repair Efficiency (Parts Claim Cost vs Completed Appointment Revenue & ROI by Category)
  const repairEfficiencyStats = useMemo(() => {
    const completedApps = appointments.filter((a) => a.status === 'completed');
    const completedRevenue = completedApps.reduce((s, a) => s + (a.totalCost || 0), 0);
    const totalClaimCost = partClaims.reduce((s, c) => s + (c.estimatedCost || 0), 0);
    const netReturn = completedRevenue - totalClaimCost;
    const overallRoiPct =
      totalClaimCost > 0
        ? Math.round(((completedRevenue - totalClaimCost) / totalClaimCost) * 100)
        : completedRevenue > 0
        ? 100
        : 0;

    const categoryMeta: Record<Appointment['serviceType'], string> = {
      periodic_10k: 'เช็คระยะ 10,000 กม.',
      periodic_6m: 'เช็คระยะ 6 เดือน',
      periodic_1y: 'เช็คระยะ 1 ปี',
      battery_diagnostic: 'ตรวจวิเคราะห์แบต HV',
      urgent_repair: 'ซ่อมเร่งด่วน / งานซ่อม',
      addon_only: 'บริการเสริม / เปลี่ยนอะไหล่',
    };

    const categories = (Object.keys(categoryMeta) as Appointment['serviceType'][]).map((type) => {
      const catCompleted = completedApps.filter((a) => a.serviceType === type);
      const catAll = appointments.filter((a) => a.serviceType === type && a.status !== 'cancelled');
      const platesInCat = new Set(catAll.map((a) => normalizePlate(a.licensePlate)));

      const catRevenue = catCompleted.reduce((s, a) => s + (a.totalCost || 0), 0);
      // Include average revenue from scheduled if 0 completed so management can evaluate potential, clearly separated
      const pipelineRevenue = catAll.reduce((s, a) => s + (a.totalCost || 0), 0);
      const associatedClaimCost = partClaims
        .filter((c) => platesInCat.has(normalizePlate(c.licensePlate)))
        .reduce((s, c) => s + (c.estimatedCost || 0), 0);

      const effectiveRev = catRevenue > 0 ? catRevenue : pipelineRevenue;
      const roiPct =
        associatedClaimCost > 0
          ? Math.round(((effectiveRev - associatedClaimCost) / associatedClaimCost) * 100)
          : effectiveRev > 0
          ? 100
          : 0;

      return {
        type,
        label: categoryMeta[type],
        completedCount: catCompleted.length,
        totalCount: catAll.length,
        completedRevenue: catRevenue,
        pipelineRevenue,
        associatedClaimCost,
        roiPct,
      };
    });

    const rankedCategories = categories
      .filter((c) => c.totalCount > 0)
      .sort((a, b) => b.roiPct - a.roiPct || b.completedRevenue - a.completedRevenue);

    return {
      completedCount: completedApps.length,
      completedRevenue,
      totalClaimCost,
      netReturn,
      overallRoiPct,
      rankedCategories,
    };
  }, [appointments, partClaims]);

  // 6. Predictive Alert (30-Day Service Interval Forecast from vehicleRecords + currentMileageKm)
  const predictiveAlerts30d = useMemo(() => {
    const todayMs = new Date(todayStr).getTime();

    return vehicles
      .map((veh) => {
        const norm = normalizePlate(veh.licensePlate);
        const points: Array<{ dateMs: number; km: number }> = [];

        vehicleRecords
          .filter((r) => normalizePlate(r.licensePlate) === norm && r.mileageKm > 0)
          .forEach((r) => {
            const ms = new Date(r.date).getTime();
            if (!isNaN(ms)) points.push({ dateMs: ms, km: r.mileageKm });
          });

        appointments
          .filter(
            (a) =>
              normalizePlate(a.licensePlate) === norm &&
              a.status !== 'cancelled' &&
              (a.currentMileageKm || 0) > 0
          )
          .forEach((a) => {
            const ms = new Date(a.date).getTime();
            if (!isNaN(ms)) points.push({ dateMs: ms, km: a.currentMileageKm });
          });

        points.sort((a, b) => a.dateMs - b.dateMs);

        let kmPerDay = 42; // Default EV daily mileage baseline (~1,260 km/mo)
        if (points.length >= 2) {
          const first = points[0];
          const last = points[points.length - 1];
          const elapsedDays = Math.max(1, (last.dateMs - first.dateMs) / 86400000);
          const deltaKm = Math.max(0, last.km - first.km);
          if (deltaKm > 0 && elapsedDays >= 7) {
            kmPerDay = Math.min(250, Math.max(15, Math.round(deltaKm / elapsedDays)));
          }
        } else if (veh.createdAt) {
          const createdMs = new Date(veh.createdAt).getTime();
          if (!isNaN(createdMs)) {
            const elapsedDays = Math.max(30, (todayMs - createdMs) / 86400000);
            kmPerDay = Math.min(180, Math.max(18, Math.round(veh.currentMileageKm / elapsedDays)));
          }
        }

        const kmToNext = Math.max(0, veh.nextServiceDueMileageKm - veh.currentMileageKm);
        const daysByMileage = kmToNext === 0 ? 0 : Math.ceil(kmToNext / kmPerDay);
        const dueDateMs = new Date(veh.nextServiceDueDate).getTime();
        const daysByCalendar = !isNaN(dueDateMs)
          ? Math.max(0, Math.ceil((dueDateMs - todayMs) / 86400000))
          : 999;

        const predictedDaysRemaining = Math.min(daysByMileage, daysByCalendar);
        const projected30dMileage = veh.currentMileageKm + kmPerDay * 30;
        const triggerReason =
          daysByMileage <= daysByCalendar
            ? `คาดถึงรอบ ${veh.nextServiceDueMileageKm.toLocaleString()} กม. ใน ~${daysByMileage} วัน`
            : `ครบกำหนดเช็คระยะ 6 เดือน ใน ${daysByCalendar} วัน`;

        return {
          vehicle: veh,
          kmPerDay,
          kmToNext,
          predictedDaysRemaining,
          projected30dMileage,
          triggerReason,
          historyCount: points.length,
        };
      })
      .filter((item) => item.predictedDaysRemaining <= 30)
      .sort((a, b) => a.predictedDaysRemaining - b.predictedDaysRemaining);
  }, [vehicles, vehicleRecords, appointments, todayStr]);

  // 7. Issue Diagnosis Jobs Status Summary (Recharts)
  const issueJobsStatusData = useMemo(() => {
    const pendingJobs = jobs.filter((j) => j.status === 'pending');
    const diagnosingJobs = jobs.filter((j) => j.status === 'diagnosing');
    const waitingPartsJobs = jobs.filter((j) => j.status === 'waiting_parts');
    const testingJobs = jobs.filter((j) => j.status === 'testing');
    const repairingJobs = [...diagnosingJobs, ...waitingPartsJobs, ...testingJobs];
    const completedJobs = jobs.filter((j) => j.status === 'completed');

    const sumCost = (list: IssueDiagnosisJob[]) =>
      list.reduce((s, j) => s + (j.totalLaborCost || 0) + (j.totalPartsCost || 0), 0);

    const openTotal = pendingJobs.length + repairingJobs.length;

    const rows = [
      {
        key: 'pending',
        statusLabel: 'รอดำเนินการ',
        count: pendingJobs.length,
        openCount: pendingJobs.length,
        totalCost: sumCost(pendingJobs),
        detail: `รอรับเรื่อง/ตรวจเช็คเบื้องต้น ${pendingJobs.length} งาน`,
        color: isLight ? '#fbbf24' : '#f59e0b',
      },
      {
        key: 'in_repair',
        statusLabel: 'กำลังซ่อม',
        count: repairingJobs.length,
        openCount: repairingJobs.length,
        totalCost: sumCost(repairingJobs),
        detail: `วินิจฉัย ${diagnosingJobs.length} · รออะไหล่ ${waitingPartsJobs.length} · ทดสอบ ${testingJobs.length}`,
        color: isLight ? '#60a5fa' : '#06b6d4',
      },
      {
        key: 'completed',
        statusLabel: 'เสร็จสิ้น',
        count: completedJobs.length,
        openCount: 0,
        totalCost: sumCost(completedJobs),
        detail: `ปิดงานส่งมอบเรียบร้อย ${completedJobs.length} งาน`,
        color: isLight ? '#6ee7b7' : '#10b981',
      },
    ];

    return {
      rows,
      totalJobs: jobs.length,
      openJobsCount: openTotal,
      pendingCount: pendingJobs.length,
      repairingCount: repairingJobs.length,
      completedCount: completedJobs.length,
      diagnosingCount: diagnosingJobs.length,
      waitingPartsCount: waitingPartsJobs.length,
      testingCount: testingJobs.length,
    };
  }, [jobs, isLight]);

  const activeQueueAppointments = queueFilter === 'today' ? todayAppointments : upcomingAppointments;

  return (
    <div className="space-y-6">
      {/* 2. 6 Key Real-Time Executive Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {/* KPI 1: Total Revenue */}
        <button
          type="button"
          onClick={() => onNavigateTab('daily_report')}
          className="text-left p-4 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>รายได้บริการสะสม</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-black text-emerald-400 mt-2 font-mono tabular-nums">
            ฿{totalServiceRevenue.toLocaleString()}
          </div>
          <div className="text-[11px] text-zinc-400 mt-1 truncate font-mono tabular-nums">
            นัดหมาย ฿{appointmentRevenue.toLocaleString()} · ซ่อม ฿
            {(jobRevenue + maintenanceRecordRevenue).toLocaleString()}
          </div>
        </button>

        {/* KPI 2: Fleet & SOH */}
        <button
          type="button"
          onClick={() => onNavigateTab('vehicle_db')}
          className="text-left p-4 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>รถยนต์ในฐานข้อมูล</span>
            <Car className="w-4 h-4 text-teal-400" />
          </div>
          <div className="text-xl font-black text-zinc-100 mt-2 font-mono tabular-nums">
            {vehicles.length} <span className="text-xs font-normal text-zinc-400">คัน</span>
          </div>
          <div className="text-[11px] text-teal-400 mt-1 flex items-center gap-1 font-mono tabular-nums">
            <BatteryCharging className="w-3.5 h-3.5" />
            <span>SOH เฉลี่ย {avgSohPercent}%</span>
          </div>
        </button>

        {/* KPI 3: Today / Active Appointments */}
        <button
          type="button"
          onClick={() => onNavigateTab('appointments')}
          className="text-left p-4 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>คิวนัดหมายรอเข้าศูนย์</span>
            <CalendarClock className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-xl font-black text-cyan-300 mt-2 font-mono tabular-nums">
            {upcomingAppointments.length}{' '}
            <span className="text-xs font-normal text-zinc-400">คิว</span>
          </div>
          <div className="text-[11px] text-zinc-400 mt-1 font-mono tabular-nums">
            วันนี้ {todayAppointments.length} คิว · ทั้งหมด {appointments.length} รายการ
          </div>
        </button>

        {/* KPI 4: Inspections */}
        <button
          type="button"
          onClick={() => onNavigateTab('ev_checklist')}
          className="text-left p-4 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>ตรวจเช็คมาตรฐานรถ</span>
            <ShieldCheck className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-xl font-black text-indigo-300 mt-2 font-mono tabular-nums">
            {checklists.length} <span className="text-xs font-normal text-zinc-400">ฉบับ</span>
          </div>
          <div className="text-[11px] text-emerald-400 mt-1 font-mono tabular-nums">
            ผ่านเกณฑ์ {checklistPassRate}% · EV/Hybrid/ICE
          </div>
        </button>

        {/* KPI 5: Parts Inventory */}
        <button
          type="button"
          onClick={() => onNavigateTab('parts_inventory')}
          className="text-left p-4 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>คลังอะไหล่ & สต๊อก</span>
            <Package className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl font-black text-zinc-100 mt-2 font-mono tabular-nums">
            ฿{totalInventoryValue.toLocaleString()}
          </div>
          <div
            className={`text-[11px] mt-1 font-mono tabular-nums ${
              lowStockParts.length > 0 ? 'text-amber-400 font-semibold' : 'text-emerald-400'
            }`}
          >
            {partsInventory.length} รายการ · สต๊อกต่ำ {lowStockParts.length}
          </div>
        </button>

        {/* KPI 6: Claims & Active Repairs */}
        <button
          type="button"
          onClick={() => onNavigateTab(activeClaims.length > 0 ? 'parts_claims' : 'issue_diagnosis')}
          className="text-left p-4 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>งานซ่อม & เคลมคงค้าง</span>
            <Wrench className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-xl font-black text-rose-300 mt-2 font-mono tabular-nums">
            {activeJobs.length + activeClaims.length}{' '}
            <span className="text-xs font-normal text-zinc-400">รายการ</span>
          </div>
          <div className="text-[11px] text-zinc-400 mt-1 font-mono tabular-nums">
            ซ่อมค้าง {activeJobs.length} · เคลมค้าง {activeClaims.length}
          </div>
        </button>
      </div>

      {/* 3. Analytics Chart (7 cols) + Interactive Live Queue (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: 12-Month Performance Chart */}
        <div className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <span>
                  {chartMetric === 'count'
                    ? `ปริมาณรถเข้ารับบริการรายเดือน ปี ${selectedYear + 543}`
                    : `รายได้ศูนย์บริการรายเดือน ปี ${selectedYear + 543}`}
                </span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5 font-mono tabular-nums">
                รวมทั้งปี {monthlyStats.totalCount} งาน · เสร็จสิ้น {monthlyStats.totalCompleted} งาน (
                {monthlyStats.completionRate}%) · รายได้ ฿
                {monthlyStats.totalYearRevenue.toLocaleString()}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center p-1 bg-[#b0e4f2] border border-zinc-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setChartMetric('count')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    chartMetric === 'count'
                      ? 'bg-emerald-600 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  จำนวนคัน
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('revenue')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    chartMetric === 'revenue'
                      ? 'bg-emerald-600 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  รายได้ (฿)
                </button>
              </div>

              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                aria-label="เลือกปี"
                className="px-2.5 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs font-mono text-zinc-200 focus:outline-none focus:border-emerald-500"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr + 543}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2 relative">
            <div className="grid grid-cols-12 gap-2 h-48 items-end">
              {MONTH_SHORT_TH.map((monthLabel, idx) => {
                const value =
                  chartMetric === 'count' ? monthlyStats.counts[idx] : monthlyStats.revenue[idx];
                const completedCount = monthlyStats.completed[idx];
                const pct = value > 0 ? Math.max((value / maxChartValue) * 100, 10) : 4;
                const isCurrent = selectedYear === currentYear && idx === currentMonthIdx;
                const isHovered = hoveredPerfMonthIdx === idx;

                return (
                  <div
                    key={monthLabel}
                    onMouseEnter={() => setHoveredPerfMonthIdx(idx)}
                    onMouseLeave={() => setHoveredPerfMonthIdx(null)}
                    className="flex flex-col items-center gap-1.5 h-full justify-end group relative cursor-pointer"
                  >
                    {isHovered && (
                      <div className="absolute -top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none w-44 p-2 rounded-xl bg-zinc-950 border border-emerald-500/50 shadow-xl text-[11px] space-y-0.5">
                        <div className="font-bold text-zinc-100">
                          {monthLabel} {selectedYear + 543}
                        </div>
                        <div className="text-emerald-400 font-mono tabular-nums">
                          {monthlyStats.counts[idx]} งาน (เสร็จสิ้น {completedCount})
                        </div>
                        <div className="text-zinc-300 font-mono tabular-nums">
                          รายได้ ฿{monthlyStats.revenue[idx].toLocaleString()}
                        </div>
                      </div>
                    )}
                    <span className="text-[10px] font-mono tabular-nums font-semibold text-zinc-400 group-hover:text-emerald-400 truncate max-w-full">
                      {chartMetric === 'count'
                        ? value
                        : value >= 1000
                        ? `${(value / 1000).toFixed(1)}k`
                        : value}
                    </span>
                    <div className="w-full bg-zinc-950 rounded-t-md h-36 flex items-end p-0.5">
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full rounded-t transition-all ${
                          value === 0
                            ? 'bg-zinc-800/60'
                            : isCurrent
                            ? 'bg-gradient-to-t from-emerald-600 to-teal-400'
                            : 'bg-zinc-600 group-hover:bg-emerald-500'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] truncate ${
                        isCurrent ? 'font-bold text-emerald-400' : 'text-zinc-400'
                      }`}
                    >
                      {monthLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
            <span className="font-mono tabular-nums">
              นัดหมาย ฿{appointmentRevenue.toLocaleString()} · งานซ่อม ฿
              {jobRevenue.toLocaleString()} · บำรุงรักษา ฿{maintenanceRecordRevenue.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('daily_report')}
              className="text-emerald-400 hover:text-emerald-300 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>ออกรายงานสรุป</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right: Interactive Live Service Queue */}
        <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <Clock className="w-4 h-4 text-teal-400" />
                <span>คิวปฏิบัติงานหน้าศูนย์</span>
              </h3>
              <div className="flex items-center p-0.5 bg-zinc-950 border border-zinc-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setQueueFilter('today')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    queueFilter === 'today'
                      ? 'bg-emerald-600 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  วันนี้ ({todayAppointments.length})
                </button>
                <button
                  type="button"
                  onClick={() => setQueueFilter('upcoming')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    queueFilter === 'upcoming'
                      ? 'bg-emerald-600 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  รอเข้า ({upcomingAppointments.length})
                </button>
                <button
                  type="button"
                  onClick={() => setQueueFilter('jobs')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    queueFilter === 'jobs'
                      ? 'bg-amber-600 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  งานซ่อม ({activeJobs.length})
                </button>
              </div>
            </div>

            <div className="divide-y divide-zinc-800 max-h-64 overflow-y-auto pr-1">
              {queueFilter === 'jobs' ? (
                activeJobs.length === 0 ? (
                  <div className="py-10 text-center text-zinc-400 space-y-2">
                    <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500/70" />
                    <p className="text-xs">ไม่มีงานซ่อมค้างดำเนินการ</p>
                  </div>
                ) : (
                  activeJobs.map((job) => (
                    <div
                      key={job.id}
                      className="py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-amber-400">
                            {job.licensePlate}
                          </span>
                          <span className="text-zinc-500">·</span>
                          <span className="font-mono text-[11px] text-zinc-400">
                            {job.jobNumber}
                          </span>
                        </div>
                        <div className="text-zinc-200 truncate">{job.symptomReported}</div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          {job.carModel} · ช่าง: {job.technician}
                        </div>
                      </div>
                      {onUpdateJobStatus && (
                        <button
                          type="button"
                          onClick={() => onUpdateJobStatus(job.id, 'completed')}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          ปิดงานซ่อม
                        </button>
                      )}
                    </div>
                  ))
                )
              ) : activeQueueAppointments.length === 0 ? (
                <div className="py-10 text-center text-zinc-400 space-y-2">
                  <CalendarClock className="w-8 h-8 mx-auto text-zinc-600" />
                  <p className="text-xs">
                    {queueFilter === 'today'
                      ? 'วันนี้ไม่มีรถในคิวนัดหมาย'
                      : 'ไม่มีคิวนัดหมายคงค้าง'}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onQuickActionModal
                        ? onQuickActionModal('appointments')
                        : onNavigateTab('appointments')
                    }
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
                  >
                    + สร้างนัดหมายใหม่
                  </button>
                </div>
              ) : (
                activeQueueAppointments.map((app) => (
                  <div
                    key={app.id}
                    className="py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-zinc-100">
                          {app.licensePlate}
                        </span>
                        <span className="text-zinc-500">·</span>
                        <span className="font-mono tabular-nums text-emerald-400 font-semibold">
                          {app.date === todayStr ? `วันนี้ ${app.time}` : `${app.date} ${app.time}`}
                        </span>
                      </div>
                      <div className="text-zinc-300 truncate">
                        {app.carModel} · {app.customerName}
                      </div>
                      <div className="text-[11px] text-zinc-400 font-mono tabular-nums">
                        {APPOINTMENT_STATUS_LABELS[app.status]} · ฿
                        {(app.totalCost || 0).toLocaleString()}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {onOpenMaintenanceOrder && (
                        <button
                          type="button"
                          onClick={() => onOpenMaintenanceOrder(app, null)}
                          className="px-2 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[10px] font-semibold text-indigo-400 cursor-pointer whitespace-nowrap"
                          title="เปิดใบซ่อมบำรุงเช็คระยะ & ปริ้น"
                        >
                          ใบซ่อมบำรุง
                        </button>
                      )}
                      {onUpdateAppointmentStatus && app.status !== 'completed' && (
                        <select
                          value={app.status}
                          onChange={(e) =>
                            onUpdateAppointmentStatus(
                              app.id,
                              e.target.value as Appointment['status']
                            )
                          }
                          aria-label={`อัปเดตสถานะนัดหมาย ${app.licensePlate}`}
                          className="px-2 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px] font-semibold text-zinc-200 focus:outline-none focus:border-emerald-500 cursor-pointer shrink-0"
                        >
                          <option value="scheduled">นัดหมาย</option>
                          <option value="checked_in">เช็คอินแล้ว</option>
                          <option value="in_progress">กำลังตรวจเช็ค</option>
                          <option value="completed">เสร็จสิ้น</option>
                        </select>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-800 flex items-center justify-between text-xs">
            <span className="text-zinc-400">จัดการตารางคิวและแจ้งเตือน LINE</span>
            <button
              type="button"
              onClick={() => onNavigateTab('appointments')}
              className="text-emerald-400 hover:text-emerald-300 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>เปิดปฏิทินนัดหมาย</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 3.5 Issue Diagnosis Jobs Status Overview (Recharts) */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
          <div>
            <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-cyan-400" />
              <span>สรุปสถานะใบงานตรวจเช็คอาการ (Issue Diagnosis Jobs · Recharts)</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5 font-mono tabular-nums">
              ใบงานทั้งหมด {issueJobsStatusData.totalJobs} ใบ · งานที่เปิดอยู่ (Open){' '}
              {issueJobsStatusData.openJobsCount} ใบ · เสร็จสิ้น{' '}
              {issueJobsStatusData.completedCount} ใบ
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onQuickActionModal
                  ? onQuickActionModal('issue_diagnosis')
                  : onNavigateTab('issue_diagnosis')
              }
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>เปิดใบงานใหม่</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('issue_diagnosis')}
              className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>จัดการงานซ่อมทั้งหมด</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Recharts BarChart by Status */}
          <div className="lg:col-span-7 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={issueJobsStatusData.rows}
                margin={{ top: 10, right: 16, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={isLight ? '#e2e8f0' : '#27272a'} />
                <XAxis
                  dataKey="statusLabel"
                  tick={{ fill: isLight ? '#334155' : '#e4e4e7', fontSize: 12, fontWeight: 600 }}
                  axisLine={{ stroke: isLight ? '#cbd5e1' : '#3f3f46' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: isLight ? '#475569' : '#a1a1aa', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isLight ? '#ffffff' : '#09090b',
                    borderColor: isLight ? '#cbd5e1' : '#27272a',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                    color: isLight ? '#1e293b' : '#f4f4f5',
                    boxShadow: isLight ? '0 4px 12px rgba(15, 23, 42, 0.08)' : undefined,
                  }}
                  formatter={(value: unknown, _name: unknown, item: { payload?: { detail?: string; totalCost?: number } }) => [
                    `${value} ใบงาน (${item?.payload?.detail || ''}) · ฿${(item?.payload?.totalCost || 0).toLocaleString()}`,
                    'จำนวนใบงาน',
                  ]}
                />
                <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={68} name="จำนวนใบงาน">
                  {issueJobsStatusData.rows.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Right: Status Breakdown Counters & Sub-stage Detail */}
          <div className="lg:col-span-5 space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
                <div className="text-[11px] text-zinc-400">รอดำเนินการ</div>
                <div className="text-2xl font-black text-amber-400 font-mono tabular-nums mt-1">
                  {issueJobsStatusData.pendingCount}
                </div>
                <div className="text-[10px] text-zinc-500">งานเปิดรอคิว</div>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
                <div className="text-[11px] text-zinc-400">กำลังซ่อม</div>
                <div className="text-2xl font-black text-cyan-400 font-mono tabular-nums mt-1">
                  {issueJobsStatusData.repairingCount}
                </div>
                <div className="text-[10px] text-zinc-500">กำลังดำเนินการ</div>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
                <div className="text-[11px] text-zinc-400">เสร็จสิ้น</div>
                <div className="text-2xl font-black text-emerald-400 font-mono tabular-nums mt-1">
                  {issueJobsStatusData.completedCount}
                </div>
                <div className="text-[10px] text-zinc-500">ปิดงานแล้ว</div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2 text-xs">
              <div className="flex items-center justify-between text-zinc-300 font-semibold">
                <span>รายละเอียดสถานะงานที่เปิดอยู่ ({issueJobsStatusData.openJobsCount} ใบ)</span>
                <span className="font-mono tabular-nums text-cyan-400">
                  {issueJobsStatusData.totalJobs > 0
                    ? Math.round(
                        (issueJobsStatusData.completedCount / issueJobsStatusData.totalJobs) * 100
                      )
                    : 0}
                  % ปิดงานแล้ว
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] text-zinc-400 font-mono tabular-nums">
                <div>วินิจฉัย: {issueJobsStatusData.diagnosingCount}</div>
                <div>รออะไหล่: {issueJobsStatusData.waitingPartsCount}</div>
                <div>ทดสอบ: {issueJobsStatusData.testingCount}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Deep KPI Analytics Module: Monthly Visit Rate & Parts Claim Efficiency */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Panel A (6 cols): Monthly Visit Rate & Service Retention */}
        <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-400" />
                <span>อัตราการเข้าใช้บริการต่อเดือน (Monthly Visit Rate)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5 font-mono tabular-nums">
                ฐานรถทั้งหมด {visitRateStats.fleetCount} คัน · ปี {selectedYear + 543} เข้าศูนย์{' '}
                {visitRateStats.uniqueVisitedCarsYear} คัน ({visitRateStats.totalYearVisits} ครั้ง)
              </p>
            </div>

            <div className="flex items-center p-1 bg-zinc-950 border border-zinc-800 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setVisitMode('rate')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  visitMode === 'rate'
                    ? 'bg-cyan-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                อัตราเข้าศูนย์ (%)
              </button>
              <button
                type="button"
                onClick={() => setVisitMode('frequency')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  visitMode === 'frequency'
                    ? 'bg-cyan-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                จำนวนครั้ง (Visits)
              </button>
            </div>
          </div>

          {/* 4 Sub-KPI Metrics separated by hairline dividers */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-zinc-800">
            <div>
              <div className="text-[11px] text-zinc-400">อัตราเฉลี่ย/เดือน</div>
              <div className="text-lg font-black text-cyan-400 font-mono tabular-nums mt-0.5">
                {visitRateStats.avgActiveVisitRatePct}%
              </div>
              <div
                className={`text-[10px] font-mono tabular-nums ${
                  visitRateStats.momDeltaPct > 0
                    ? 'text-emerald-400'
                    : visitRateStats.momDeltaPct < 0
                    ? 'text-rose-400'
                    : 'text-zinc-500'
                }`}
              >
                MoM {visitRateStats.momDeltaPct >= 0 ? '+' : ''}
                {visitRateStats.momDeltaPct}%
              </div>
            </div>

            <div>
              <div className="text-[11px] text-zinc-400">กลับมาใช้ซ้ำ (≥2 ครั้ง)</div>
              <div className="text-lg font-black text-emerald-400 font-mono tabular-nums mt-0.5 flex items-center gap-1">
                <Repeat className="w-3.5 h-3.5 shrink-0" />
                <span>{visitRateStats.repeatRetentionPct}%</span>
              </div>
              <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
                {visitRateStats.repeatVisitedCarsYear} จาก {visitRateStats.uniqueVisitedCarsYear}{' '}
                คัน
              </div>
            </div>

            <div>
              <div className="text-[11px] text-zinc-400">เดือนที่เข้าสูงสุด</div>
              <div className="text-lg font-black text-zinc-100 font-mono tabular-nums mt-0.5">
                {visitRateStats.peakMonth.visitRatePct}%
              </div>
              <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
                {visitRateStats.peakMonth.label} ({visitRateStats.peakMonth.uniqueCars} คัน)
              </div>
            </div>

            <div>
              <div className="text-[11px] text-zinc-400">รายได้เฉลี่ย/ครั้ง</div>
              <div className="text-lg font-black text-amber-400 font-mono tabular-nums mt-0.5">
                ฿{visitRateStats.avgTicketPerVisit.toLocaleString()}
              </div>
              <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
                รวม {visitRateStats.totalYearVisits} ครั้ง
              </div>
            </div>
          </div>

          {/* 12-Month Visit Rate Bar Comparison */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>
                {visitMode === 'rate'
                  ? 'สัดส่วนรถเข้าใช้บริการเทียบฐานรถทั้งหมดรายเดือน (%)'
                  : 'จำนวนครั้งเข้าบริการจริงรายเดือน (นัดหมาย + งานซ่อม + บำรุงรักษา)'}
              </span>
              <span className="font-mono tabular-nums text-zinc-500">
                ฐาน {visitRateStats.fleetCount} คัน
              </span>
            </div>

            <div className="grid grid-cols-12 gap-1.5 h-36 items-end pt-2 relative">
              {visitRateStats.months.map((m) => {
                const rawVal = visitMode === 'rate' ? m.visitRatePct : m.visits;
                const maxVal = visitMode === 'rate' ? 100 : visitRateStats.maxVisitsInMonth;
                const pctHeight = rawVal > 0 ? Math.max((rawVal / maxVal) * 100, 12) : 4;
                const isPeak = m.idx === visitRateStats.peakMonth.idx && m.visits > 0;
                const isSelectedMonth = selectedVisitMonthIdx === m.idx;
                const isHoveredMonth = hoveredVisitMonthIdx === m.idx;

                return (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() =>
                      setSelectedVisitMonthIdx((prev) => (prev === m.idx ? null : m.idx))
                    }
                    onMouseEnter={() => setHoveredVisitMonthIdx(m.idx)}
                    onMouseLeave={() => setHoveredVisitMonthIdx(null)}
                    aria-pressed={isSelectedMonth}
                    className={`flex flex-col items-center gap-1 h-full justify-end group relative cursor-pointer rounded-lg px-0.5 transition-all ${
                      isSelectedMonth ? 'ring-2 ring-cyan-400 bg-cyan-500/10' : ''
                    }`}
                  >
                    {isHoveredMonth && (
                      <div className="absolute -top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none w-44 p-2 rounded-xl bg-zinc-950 border border-cyan-500/50 shadow-xl text-[11px] text-left space-y-0.5">
                        <div className="font-bold text-zinc-100">
                          {m.label} {selectedYear + 543} (คลิกเพื่อกรอง)
                        </div>
                        <div className="text-cyan-400 font-mono tabular-nums">
                          Visit Rate {m.visitRatePct}% ({m.uniqueCars}/{visitRateStats.fleetCount} คัน)
                        </div>
                        <div className="text-zinc-300 font-mono tabular-nums">
                          เข้าศูนย์ทั้งหมด {m.visits} ครั้ง
                        </div>
                      </div>
                    )}
                    <span className="text-[9px] font-mono tabular-nums text-zinc-400 group-hover:text-cyan-400 truncate max-w-full">
                      {visitMode === 'rate'
                        ? m.visitRatePct > 0
                          ? `${Math.round(m.visitRatePct)}%`
                          : '0%'
                        : m.visits}
                    </span>
                    <div className="w-full bg-zinc-950 rounded-t h-24 flex items-end p-0.5">
                      <div
                        style={{ height: `${pctHeight}%` }}
                        className={`w-full rounded-t transition-all ${
                          rawVal === 0
                            ? 'bg-zinc-800/60'
                            : isSelectedMonth
                            ? 'bg-gradient-to-t from-emerald-500 to-cyan-300'
                            : isPeak
                            ? 'bg-gradient-to-t from-cyan-600 to-teal-400'
                            : 'bg-cyan-700/80 group-hover:bg-cyan-500'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[9px] truncate ${
                        isSelectedMonth || isPeak ? 'font-bold text-cyan-400' : 'text-zinc-500'
                      }`}
                    >
                      {m.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Click-to-Filter Appointments List Below Monthly Visit Rate Chart */}
          <div className="pt-3 border-t border-zinc-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-zinc-200">
                {selectedVisitMonthIdx !== null
                  ? `รายการนัดหมายเดือน ${MONTH_SHORT_TH[selectedVisitMonthIdx]} ${selectedYear + 543}`
                  : `รายการนัดหมายปี ${selectedYear + 543} (คลิกที่แท่งกราฟเดือนเพื่อกรอง)`}
              </span>
              {selectedVisitMonthIdx !== null && (
                <button
                  type="button"
                  onClick={() => setSelectedVisitMonthIdx(null)}
                  className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer whitespace-nowrap"
                >
                  ล้างตัวกรองเดือน
                </button>
              )}
            </div>

            {(() => {
              const yearMonthPrefix =
                selectedVisitMonthIdx !== null
                  ? `${selectedYear}-${String(selectedVisitMonthIdx + 1).padStart(2, '0')}`
                  : `${selectedYear}-`;
              const filteredApps = appointments
                .filter((a) => a.date.startsWith(yearMonthPrefix))
                .sort((a, b) => b.date.localeCompare(a.date));

              if (filteredApps.length === 0) {
                return (
                  <div className="py-4 text-center text-[11px] text-zinc-400 border border-dashed border-zinc-800 rounded-xl">
                    ไม่พบรายการนัดหมายในช่วงเวลาที่เลือก
                  </div>
                );
              }

              return (
                <div className="divide-y divide-zinc-800 max-h-44 overflow-y-auto pr-1">
                  {filteredApps.slice(0, 8).map((app) => (
                    <div
                      key={app.id}
                      className="py-2 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-zinc-100">
                            {app.licensePlate}
                          </span>
                          <span className="text-zinc-500">·</span>
                          <span className="text-zinc-300 truncate">{app.carModel}</span>
                        </div>
                        <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
                          {app.date} {app.time} · {app.customerName} ·{' '}
                          {APPOINTMENT_STATUS_LABELS[app.status]}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono tabular-nums font-semibold text-emerald-400">
                          ฿{(app.totalCost || 0).toLocaleString()}
                        </span>
                        {onOpenMaintenanceOrder && (
                          <button
                            type="button"
                            onClick={() => onOpenMaintenanceOrder(app, null)}
                            className="px-2 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-indigo-400 font-semibold cursor-pointer whitespace-nowrap"
                          >
                            เปิดใบซ่อม
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          <div className="pt-3 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
            <span>วิเคราะห์ความสม่ำเสมอการเข้าศูนย์เพื่อวางแผนติดตามลูกค้า</span>
            <button
              type="button"
              onClick={() => onNavigateTab('line_notifications')}
              className="text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>ส่งแจ้งเตือน LINE</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Panel B (6 cols): Parts Claim Efficiency Comparison */}
        <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-amber-400" />
                <span>เปรียบเทียบประสิทธิภาพการเคลมอะไหล่ (Claim Efficiency)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5 font-mono tabular-nums">
                ใบเคลมทั้งหมด {claimEfficiencyStats.total} ใบ · ปิดเสร็จสิ้น{' '}
                {claimEfficiencyStats.completedCount} ใบ · มูลค่ารวม ฿
                {claimEfficiencyStats.totalClaimValue.toLocaleString()}
              </p>
            </div>

            <div className="flex items-center p-1 bg-zinc-950 border border-zinc-800 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setClaimCompareBy('type')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  claimCompareBy === 'type'
                    ? 'bg-amber-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                ตามประเภทเคลม
              </button>
              <button
                type="button"
                onClick={() => setClaimCompareBy('brand')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  claimCompareBy === 'brand'
                    ? 'bg-amber-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                ตามยี่ห้อรถ
              </button>
            </div>
          </div>

          {/* 4 Claim KPI Summary Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-zinc-800">
            <div>
              <div className="text-[11px] text-zinc-400">อัตราอนุมัติเคลม</div>
              <div className="text-lg font-black text-emerald-400 font-mono tabular-nums mt-0.5">
                {claimEfficiencyStats.approvalRatePct}%
              </div>
              <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
                {claimEfficiencyStats.approvedCount} / {claimEfficiencyStats.total} ใบ
              </div>
            </div>

            <div>
              <div className="text-[11px] text-zinc-400">อัตราปิดงานสำเร็จ</div>
              <div className="text-lg font-black text-cyan-400 font-mono tabular-nums mt-0.5">
                {claimEfficiencyStats.completionRatePct}%
              </div>
              <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
                เสร็จ {claimEfficiencyStats.completedCount} · ปฏิเสธ{' '}
                {claimEfficiencyStats.rejectedCount}
              </div>
            </div>

            <div>
              <div className="text-[11px] text-zinc-400">ระยะเวลาปิดเคลมเฉลี่ย</div>
              <div className="text-lg font-black text-amber-400 font-mono tabular-nums mt-0.5">
                {claimEfficiencyStats.avgTurnaroundDays} วัน
              </div>
              <div className="text-[10px] text-zinc-400">ค่าเฉลี่ย Turnaround</div>
            </div>

            <div>
              <div className="text-[11px] text-zinc-400">มูลค่ากู้คืนเคลม</div>
              <div className="text-lg font-black text-zinc-100 font-mono tabular-nums mt-0.5">
                {claimEfficiencyStats.recoveryRatePct}%
              </div>
              <div className="text-[10px] text-emerald-400 font-mono tabular-nums">
                ฿{claimEfficiencyStats.recoveredValue.toLocaleString()}
              </div>
            </div>
          </div>

          {/* High-Density Comparison Table */}
          <div className="overflow-x-auto">
            {claimEfficiencyStats.comparisonRows.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-400 space-y-2">
                <p>ยังไม่มีข้อมูลใบเคลมอะไหล่สำหรับเปรียบเทียบ</p>
                <button
                  type="button"
                  onClick={() => onNavigateTab('parts_claims')}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold cursor-pointer"
                >
                  + บันทึกใบเคลมแรก
                </button>
              </div>
            ) : (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 text-[11px] text-zinc-400">
                    <th className="py-2 text-left font-semibold">
                      {claimCompareBy === 'type' ? 'ประเภทการเคลม' : 'ยี่ห้อรถ'}
                    </th>
                    <th className="py-2 text-right font-semibold">ใบเคลม</th>
                    <th className="py-2 text-right font-semibold">เสร็จ/ค้าง</th>
                    <th className="py-2 text-right font-semibold">เวลาเฉลี่ย</th>
                    <th className="py-2 text-right font-semibold">มูลค่า (฿)</th>
                    <th className="py-2 pl-3 text-right font-semibold">อัตราอนุมัติ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {claimEfficiencyStats.comparisonRows.map((row) => (
                    <tr key={row.key} className="hover:bg-zinc-950/60 transition-colors">
                      <td className="py-2.5 pr-2 font-medium text-zinc-200 max-w-[160px] truncate">
                        {row.label}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-zinc-200">
                        {row.total}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        <span className="text-emerald-400">{row.completedCount}</span>
                        <span className="text-zinc-600"> / </span>
                        <span className="text-amber-400">{row.pendingCount}</span>
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-zinc-300 whitespace-nowrap">
                        {row.avgTatDays} วัน{row.hasCompletedTat ? '' : ' (รอ)'}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-zinc-200 whitespace-nowrap">
                        ฿{row.totalCost.toLocaleString()}
                      </td>
                      <td className="py-2.5 pl-3 text-right min-w-[96px]">
                        <div className="flex items-center justify-end gap-2">
                          <div className="w-12 h-1.5 bg-zinc-950 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${row.efficiencyPct}%` }}
                              className={`h-full rounded-full ${
                                row.efficiencyPct >= 80
                                  ? 'bg-emerald-500'
                                  : row.efficiencyPct >= 50
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                              }`}
                            />
                          </div>
                          <span
                            className={`font-mono tabular-nums font-bold w-9 text-right ${
                              row.efficiencyPct >= 80
                                ? 'text-emerald-400'
                                : row.efficiencyPct >= 50
                                ? 'text-amber-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {row.efficiencyPct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="pt-3 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
            <span>เปรียบเทียบความเร็วและอัตราการอนุมัติเคลมเพื่อควบคุม SLA</span>
            <button
              type="button"
              onClick={() => onNavigateTab('parts_claims')}
              className="text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>จัดการระบบเคลมอะไหล่</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 5. Recharts Performance Trends (6 cols) + D3-Powered Monthly Visit Rate Growth (6 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recharts: Performance Trends (Monthly Visit Rate & Part Claim Success Ratio over Last 6 Months) */}
        <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-zinc-800">
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-cyan-400" />
                <span>Performance Trends (ย้อนหลัง 6 เดือน · Recharts)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                เปรียบเทียบอัตราการเข้าใช้บริการต่อเดือน (Visit Rate %) และอัตราสำเร็จการเคลมอะไหล่ (%)
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={rechartsPerformanceData}
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="visitRateFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={isLight ? '#7dd3fc' : '#06b6d4'} stopOpacity={isLight ? 0.45 : 0.3} />
                    <stop offset="95%" stopColor={isLight ? '#bae6fd' : '#06b6d4'} stopOpacity={0.04} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={isLight ? '#e2e8f0' : '#27272a'} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: isLight ? '#475569' : '#a1a1aa', fontSize: 11 }}
                  axisLine={{ stroke: isLight ? '#cbd5e1' : '#3f3f46' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: isLight ? '#475569' : '#a1a1aa', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isLight ? '#ffffff' : '#09090b',
                    borderColor: isLight ? '#cbd5e1' : '#27272a',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                    color: isLight ? '#1e293b' : '#f4f4f5',
                    boxShadow: isLight ? '0 4px 12px rgba(15, 23, 42, 0.08)' : undefined,
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    `${value}%`,
                    name === 'visitRate'
                      ? 'อัตราเข้าใช้บริการ (Visit Rate)'
                      : 'อัตราสำเร็จเคลมอะไหล่ (Claim Success)',
                  ]}
                />
                <Legend
                  wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }}
                  formatter={(value) =>
                    value === 'visitRate'
                      ? 'Monthly Visit Rate (%)'
                      : 'Part Claim Success Ratio (%)'
                  }
                />
                <Area
                  type="monotone"
                  dataKey="visitRate"
                  stroke={isLight ? '#38bdf8' : '#06b6d4'}
                  strokeWidth={2}
                  fill="url(#visitRateFill)"
                  name="visitRate"
                />
                <Line
                  type="monotone"
                  dataKey="claimSuccessRatio"
                  stroke={isLight ? '#f59e0b' : '#f59e0b'}
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: isLight ? '#fbbf24' : '#f59e0b', strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                  name="claimSuccessRatio"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* D3-Powered Trend Chart: Monthly Visit Rate over Last 6 Months from Appointments */}
        <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-zinc-800">
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <span>แนวโน้มอัตราเข้าศูนย์จากนัดหมาย 6 เดือน (D3 Trend & Growth)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                คำนวณรูปแบบการเติบโตจากข้อมูลนัดหมายจริง (appointments) ย้อนหลัง 6 เดือน
              </p>
            </div>
          </div>

          <D3VisitTrendChart data={d3VisitTrendData} fleetCount={vehicles.length} theme={theme} />
        </div>
      </div>

      {/* 6. Maintenance Heatmap (6 cols) + Predictive Trend SMA-3 (6 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Visual Maintenance Heatmap */}
        <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <Flame className="w-4 h-4 text-orange-400" />
                <span>Maintenance Heatmap (ช่วงความหนาแน่นการเข้าศูนย์)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                {heatmapMode === 'schedule'
                  ? `ช่วงพีคสูงสุด: วัน${heatmapData.schedulePeak.day} เวลา ${heatmapData.schedulePeak.slot} (${heatmapData.schedulePeak.count} งาน/คัน)`
                  : `กลุ่มพีคสูงสุด: ${heatmapData.mileagePeak.bracket} เดือน ${heatmapData.mileagePeak.month} (${heatmapData.mileagePeak.count} รายการ)`}
              </p>
            </div>

            <div className="flex items-center p-1 bg-zinc-950 border border-zinc-800 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setHeatmapMode('schedule')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  heatmapMode === 'schedule'
                    ? 'bg-emerald-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                วัน × ช่วงเวลา
              </button>
              <button
                type="button"
                onClick={() => setHeatmapMode('mileage')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  heatmapMode === 'mileage'
                    ? 'bg-emerald-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                ช่วงเลขไมล์ × เดือน
              </button>
            </div>
          </div>

          {heatmapMode === 'schedule' ? (
            <div className="space-y-2 overflow-x-auto">
              <div className="min-w-[440px] space-y-1.5">
                <div className="grid grid-cols-8 gap-1.5 text-[11px] text-zinc-400 font-semibold">
                  <div className="py-1">ช่วงเวลา</div>
                  {heatmapData.dayLabels.map((d) => (
                    <div key={d} className="py-1 text-center">
                      {d}
                    </div>
                  ))}
                </div>
                {heatmapData.slotLabels.map((slot, sIdx) => (
                  <div key={slot} className="grid grid-cols-8 gap-1.5 items-center">
                    <div className="text-[11px] font-mono text-zinc-400 whitespace-nowrap">
                      {slot}
                    </div>
                    {heatmapData.scheduleMatrix[sIdx].map((val, dIdx) => {
                      const ratio = val / heatmapData.scheduleMax;
                      const cellClass =
                        val === 0
                          ? 'bg-zinc-950 text-zinc-600 border-zinc-800'
                          : ratio >= 0.75
                          ? 'bg-emerald-500 text-white border-emerald-400 font-bold'
                          : ratio >= 0.45
                          ? 'bg-emerald-700/80 text-emerald-100 border-emerald-600'
                          : 'bg-emerald-950/80 text-emerald-300 border-emerald-800';
                      return (
                        <div
                          key={`${slot}-${dIdx}`}
                          title={`วัน${heatmapData.dayLabels[dIdx]} ${slot}: ${val} คิว/คาดการณ์`}
                          className={`h-10 rounded-lg border flex items-center justify-center text-xs font-mono tabular-nums transition-colors ${cellClass}`}
                        >
                          {val}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2 overflow-x-auto">
              <div className="min-w-[440px] space-y-1.5">
                <div className="grid grid-cols-7 gap-1.5 text-[11px] text-zinc-400 font-semibold">
                  <div className="py-1">ช่วงระยะไมล์</div>
                  {last6MonthsMeta.map((m) => (
                    <div key={m.key} className="py-1 text-center">
                      {m.label}
                    </div>
                  ))}
                </div>
                {heatmapData.mileageBrackets.map((bracket, bIdx) => (
                  <div key={bracket} className="grid grid-cols-7 gap-1.5 items-center">
                    <div className="text-[11px] font-mono text-zinc-300 whitespace-nowrap">
                      {bracket}
                    </div>
                    {heatmapData.mileageMatrix[bIdx].map((val, mIdx) => {
                      const ratio = val / heatmapData.mileageMax;
                      const cellClass =
                        val === 0
                          ? 'bg-zinc-950 text-zinc-600 border-zinc-800'
                          : ratio >= 0.75
                          ? 'bg-teal-500 text-white border-teal-400 font-bold'
                          : ratio >= 0.45
                          ? 'bg-teal-700/80 text-teal-100 border-teal-600'
                          : 'bg-teal-950/80 text-teal-300 border-teal-800';
                      return (
                        <div
                          key={`${bracket}-${mIdx}`}
                          title={`${bracket} · ${last6MonthsMeta[mIdx]?.label}: ${val} คัน/ครั้ง`}
                          className={`h-10 rounded-lg border flex items-center justify-center text-xs font-mono tabular-nums transition-colors ${cellClass}`}
                        >
                          {val}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-zinc-800 flex items-center justify-between text-[11px] text-zinc-400">
            <span>ระดับความหนาแน่น:</span>
            <div className="flex items-center gap-1.5">
              <span>น้อย</span>
              <span className="w-4 h-3 rounded bg-zinc-950 border border-zinc-800 inline-block" />
              <span className="w-4 h-3 rounded bg-emerald-950/80 border border-emerald-800 inline-block" />
              <span className="w-4 h-3 rounded bg-emerald-700/80 border border-emerald-600 inline-block" />
              <span className="w-4 h-3 rounded bg-emerald-500 border border-emerald-400 inline-block" />
              <span>มาก (Peak)</span>
            </div>
          </div>
        </div>

        {/* Predictive Trend (SMA-3 Forecast for Next 3 Months of Appointment Volume) */}
        <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-zinc-800">
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-400" />
                <span>Predictive Trend (พยากรณ์นัดหมายล่วงหน้า 3 เดือน · SMA-3)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5 font-mono tabular-nums">
                ค่าเฉลี่ยเคลื่อนที่ 3 เดือนล่าสุด: {predictiveTrendData.trailingAvg} คัน/เดือน ·
                คาดการณ์ 3 เดือนหน้า {predictiveTrendData.totalForecastNext3M} คัน
              </p>
            </div>
            <span
              className={`text-xs font-mono tabular-nums font-bold shrink-0 ${
                predictiveTrendData.growthDeltaPct >= 0 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {predictiveTrendData.growthDeltaPct >= 0 ? '+' : ''}
              {predictiveTrendData.growthDeltaPct}% เดือนถัดไป
            </span>
          </div>

          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={predictiveTrendData.combinedChart}
                margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={isLight ? '#e2e8f0' : '#27272a'} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: isLight ? '#475569' : '#a1a1aa', fontSize: 11 }}
                  axisLine={{ stroke: isLight ? '#cbd5e1' : '#3f3f46' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: isLight ? '#475569' : '#a1a1aa', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isLight ? '#ffffff' : '#09090b',
                    borderColor: isLight ? '#cbd5e1' : '#27272a',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                    color: isLight ? '#1e293b' : '#f4f4f5',
                    boxShadow: isLight ? '0 4px 12px rgba(15, 23, 42, 0.08)' : undefined,
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    `${value} คัน`,
                    name === 'actual' ? 'นัดหมายจริง' : 'พยากรณ์ (SMA-3)',
                  ]}
                />
                <Bar
                  dataKey="actual"
                  fill={isLight ? '#6ee7b7' : '#10b981'}
                  radius={[4, 4, 0, 0]}
                  name="actual"
                />
                <Line
                  type="monotone"
                  dataKey="forecast"
                  stroke="#818cf8"
                  strokeWidth={2.5}
                  strokeDasharray="5 4"
                  dot={{ r: 4, fill: '#818cf8' }}
                  name="forecast"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* 3-Month Forecast Breakdown Strip */}
          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-zinc-800">
            {predictiveTrendData.forecastPoints.map((pt, idx) => (
              <div key={pt.label} className="space-y-0.5">
                <div className="text-[11px] text-zinc-400">
                  เดือน +{idx + 1} ({pt.label})
                </div>
                <div className="text-base font-black text-indigo-400 font-mono tabular-nums">
                  ~{pt.forecast} <span className="text-[11px] font-normal text-zinc-400">คัน</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 7. Repair Efficiency ROI Card (6 cols) + 30-Day Predictive Alert (6 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Repair Efficiency Card (Parts Claim Cost vs Completed Appointment Revenue & Category ROI) */}
        <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-zinc-800">
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                <span>Repair Efficiency & ROI (รายได้นัดหมายสำเร็จ vs ต้นทุนเคลมอะไหล่)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                วิเคราะห์ผลตอบแทนต่อหมวดหมู่บริการเพื่อคัดเลือกบริการที่สร้าง ROI สูงสุด
              </p>
            </div>
          </div>

          {/* Headline Comparison */}
          <div className="grid grid-cols-3 gap-4 pb-4 border-b border-zinc-800">
            <div>
              <div className="text-[11px] text-zinc-400">
                รายได้นัดหมายเสร็จ ({repairEfficiencyStats.completedCount})
              </div>
              <div className="text-lg font-black text-emerald-400 font-mono tabular-nums mt-0.5">
                ฿{repairEfficiencyStats.completedRevenue.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-400">ต้นทุนเคลมอะไหล่รวม</div>
              <div className="text-lg font-black text-amber-400 font-mono tabular-nums mt-0.5">
                ฿{repairEfficiencyStats.totalClaimCost.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-400">Efficiency ROI</div>
              <div
                className={`text-lg font-black font-mono tabular-nums mt-0.5 ${
                  repairEfficiencyStats.overallRoiPct >= 0 ? 'text-cyan-400' : 'text-rose-400'
                }`}
              >
                {repairEfficiencyStats.overallRoiPct >= 0 ? '+' : ''}
                {repairEfficiencyStats.overallRoiPct}%
              </div>
            </div>
          </div>

          {/* Category ROI Breakdown Table */}
          <div className="divide-y divide-zinc-800">
            {repairEfficiencyStats.rankedCategories.length === 0 ? (
              <p className="text-xs text-zinc-400 py-6 text-center">
                ยังไม่มีข้อมูลนัดหมายสำหรับคำนวณ ROI
              </p>
            ) : (
              repairEfficiencyStats.rankedCategories.map((cat) => (
                <div
                  key={cat.type}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-semibold text-zinc-200 truncate">{cat.label}</div>
                    <div className="text-[11px] text-zinc-400 font-mono tabular-nums">
                      เสร็จ {cat.completedCount}/{cat.totalCount} งาน · รายได้ ฿
                      {(cat.completedRevenue > 0
                        ? cat.completedRevenue
                        : cat.pipelineRevenue
                      ).toLocaleString()}{' '}
                      · เคลม ฿{cat.associatedClaimCost.toLocaleString()}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono tabular-nums font-bold ${
                        cat.roiPct >= 50
                          ? 'text-emerald-400'
                          : cat.roiPct >= 0
                          ? 'text-cyan-400'
                          : 'text-rose-400'
                      }`}
                    >
                      ROI {cat.roiPct >= 0 ? '+' : ''}
                      {cat.roiPct}%
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {cat.completedRevenue > 0 ? 'ยอดปิดงานจริง' : 'ยอดคิวรอดำเนินการ'}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Predictive Alert Section (30-Day Service Interval Forecast from vehicleRecords & currentMileageKm) */}
        <div className="lg:col-span-6 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-zinc-800">
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <Gauge className="w-4 h-4 text-rose-400" />
                <span>Predictive Alert (คาดการณ์รถถึงรอบบริการใน 30 วัน)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                วิเคราะห์อัตราการใช้เลขไมล์จริงจากประวัติซ่อมบำรุง (vehicleRecords) และเลขไมล์ปัจจุบัน
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs font-bold text-rose-400 shrink-0">
              {predictiveAlerts30d.length} คัน
            </span>
          </div>

          {predictiveAlerts30d.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400 space-y-1">
              <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500/70 mb-2" />
              <p>ไม่มีรถยนต์ที่คาดว่าจะครบกำหนดรอบเช็คระยะภายใน 30 วันข้างหน้า</p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800 max-h-72 overflow-y-auto pr-1">
              {predictiveAlerts30d.map((item) => (
                <div
                  key={item.vehicle.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-zinc-100">
                        {item.vehicle.licensePlate}
                      </span>
                      <span className="text-zinc-500">·</span>
                      <span className="text-zinc-200 font-medium">
                        {item.vehicle.brand} {item.vehicle.model}
                      </span>
                      <span className="text-zinc-500">·</span>
                      <span
                        className={`font-mono tabular-nums font-bold ${
                          item.predictedDaysRemaining <= 7 ? 'text-rose-400' : 'text-amber-400'
                        }`}
                      >
                        {item.predictedDaysRemaining === 0
                          ? 'ถึงกำหนดแล้ว'
                          : `~${item.predictedDaysRemaining} วัน`}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 font-mono tabular-nums">
                      ไมล์ปัจจุบัน {item.vehicle.currentMileageKm.toLocaleString()} กม. · เฉลี่ย{' '}
                      {item.kmPerDay} กม./วัน · คาดการณ์ใน 30 วัน{' '}
                      {item.projected30dMileage.toLocaleString()} กม.
                    </div>
                    <div className="text-[11px] text-amber-300">{item.triggerReason}</div>
                  </div>

                  {onBookAppointmentForCar && (
                    <button
                      type="button"
                      onClick={() => onBookAppointmentForCar(item.vehicle)}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      จองคิวล่วงหน้า
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
            <span>ระบบคาดการณ์ล่วงหน้าช่วยลดปัญหารถเลยกำหนดเช็คระยะ</span>
            <button
              type="button"
              onClick={() => onNavigateTab('vehicle_db')}
              className="text-rose-400 hover:text-rose-300 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>ดูสมุดประวัติรถทั้งหมด</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 8. Operational Watchlist & Fleet Health Grid (3 Columns) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Col 1: Maintenance Due Watchlist */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-400" />
                <span>รถใกล้ถึง / เกินกำหนดเช็คระยะ</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab('vehicle_db')}
                className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer whitespace-nowrap"
              >
                ฐานข้อมูลรถ
              </button>
            </div>

            {maintenanceWatchlist.length === 0 ? (
              <p className="text-xs text-zinc-400 py-6 text-center">ยังไม่มีข้อมูลรถในระบบ</p>
            ) : (
              <div className="divide-y divide-zinc-800">
                {maintenanceWatchlist.map(({ vehicle, diffDays, kmRemaining, isOverdue, isDueSoon }) => (
                  <div
                    key={vehicle.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-zinc-100">
                          {vehicle.licensePlate}
                        </span>
                        <span className="text-zinc-500">·</span>
                        <span className="text-zinc-300 truncate">{vehicle.brand}</span>
                      </div>
                      <div
                        className={`text-[11px] font-mono tabular-nums ${
                          isOverdue
                            ? 'text-rose-400 font-semibold'
                            : isDueSoon
                            ? 'text-amber-400'
                            : 'text-zinc-400'
                        }`}
                      >
                        {isOverdue
                          ? `เกินกำหนด (${vehicle.nextServiceDueDate})`
                          : `อีก ${diffDays} วัน · เหลือ ${kmRemaining.toLocaleString()} กม.`}
                      </div>
                    </div>

                    {onBookAppointmentForCar && (
                      <button
                        type="button"
                        onClick={() => onBookAppointmentForCar(vehicle)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-zinc-950 hover:bg-emerald-600 text-zinc-200 hover:text-white border border-zinc-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        นัดเช็คระยะ
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Col 2: Parts Low Stock & Active Claims Watchlist */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <span>แจ้งเตือนสต๊อก & ใบเคลมอะไหล่</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab('parts_inventory')}
                className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer whitespace-nowrap"
              >
                จัดการสต๊อก
              </button>
            </div>

            {/* Low Stock Section */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-zinc-400">
                อะไหล่สต๊อกต่ำกว่าเกณฑ์ ({lowStockParts.length} รายการ)
              </div>
              {lowStockParts.length === 0 ? (
                <div className="text-xs text-emerald-400 py-2">
                  สต๊อกอะไหล่ทุกรายการอยู่ในเกณฑ์ปกติ
                </div>
              ) : (
                <div className="divide-y divide-zinc-800">
                  {lowStockParts.slice(0, 3).map((part) => (
                    <div
                      key={part.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-zinc-200 truncate">{part.name}</div>
                        <div className="text-[11px] text-zinc-400 font-mono">
                          {part.partNumber} · {part.brand} {part.model}
                        </div>
                      </div>
                      <span
                        className={`font-mono tabular-nums font-bold shrink-0 ${
                          part.stockQty === 0 ? 'text-rose-400' : 'text-amber-400'
                        }`}
                      >
                        เหลือ {part.stockQty} {part.unit}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Active Claims Section */}
            <div className="pt-3 border-t border-zinc-800 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-zinc-400">
                  ใบเคลมอยู่ระหว่างดำเนินการ ({activeClaims.length} ใบ)
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab('parts_claims')}
                  className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                >
                  ดูทั้งหมด →
                </button>
              </div>
              {activeClaims.length === 0 ? (
                <div className="text-xs text-zinc-400 py-1.5">ไม่มีใบเคลมรอดำเนินการ</div>
              ) : (
                <div className="divide-y divide-zinc-800">
                  {activeClaims.slice(0, 2).map((clm) => (
                    <div key={clm.id} className="py-2.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-zinc-200 truncate">
                            {clm.partName}
                          </div>
                          <div className="text-[11px] text-zinc-400 font-mono">
                            {clm.claimNumber} · {clm.licensePlate}
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-amber-400 shrink-0">
                          {CLAIM_STATUS_LABELS[clm.status]}
                        </span>
                      </div>
                      <ServiceLifecycleTimeline
                        type="part_claim"
                        status={clm.status}
                        variant="compact"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Col 3: CSAT Quality & Fleet / Inspection Mix */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-rose-400" />
                <span>คุณภาพบริการ (CSAT) & สัดส่วนรถ</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab('csat')}
                className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 cursor-pointer whitespace-nowrap"
              >
                ดูผลประเมิน
              </button>
            </div>

            {/* CSAT Score Strip */}
            <div className="grid grid-cols-3 gap-3 pb-3 border-b border-zinc-800">
              <div>
                <div className="text-[11px] text-zinc-400">คะแนนเฉลี่ย</div>
                <div className="text-lg font-black text-amber-400 font-mono tabular-nums mt-0.5">
                  {csat.averageScore} / 5
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">ความพึงพอใจ</div>
                <div className="text-lg font-black text-emerald-400 font-mono tabular-nums mt-0.5">
                  {csat.satisfactionRate}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">ร้องเรียนค้าง</div>
                <div
                  className={`text-lg font-black font-mono tabular-nums mt-0.5 ${
                    openComplaints.length > 0 ? 'text-rose-400' : 'text-zinc-200'
                  }`}
                >
                  {openComplaints.length}
                </div>
              </div>
            </div>

            {/* Inspection Breakdown by Powertrain */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-zinc-400">
                สัดส่วนใบตรวจเช็คมาตรฐานตามประเภทขุมพลัง
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <div className="text-[11px] text-zinc-400">รถไฟฟ้า</div>
                  <div className="font-mono tabular-nums font-bold text-emerald-400 text-sm mt-0.5">
                    {checklistByPowertrain.EV} ใบ
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <div className="text-[11px] text-zinc-400">รถไฮบริด</div>
                  <div className="font-mono tabular-nums font-bold text-cyan-400 text-sm mt-0.5">
                    {checklistByPowertrain.HYBRID} ใบ
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <div className="text-[11px] text-zinc-400">รถน้ำมัน</div>
                  <div className="font-mono tabular-nums font-bold text-amber-400 text-sm mt-0.5">
                    {checklistByPowertrain.ICE} ใบ
                  </div>
                </div>
              </div>
            </div>

            {/* Top Vehicle Brands in Database */}
            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-semibold text-zinc-400">
                ยี่ห้อรถยอดนิยมในศูนย์ ({vehicles.length} คัน)
              </div>
              <div className="space-y-1.5">
                {topBrands.map(([brand, count]) => {
                  const pct = vehicles.length > 0 ? Math.round((count / vehicles.length) * 100) : 0;
                  return (
                    <div key={brand} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-200 font-medium">{brand}</span>
                        <span className="font-mono tabular-nums text-zinc-400">
                          {count} คัน ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 bg-zinc-950 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full bg-emerald-500 rounded-full"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 8. Customer Retention Insights (> 6 Months Inactive Risk Analysis) */}
      <CustomerRetentionInsights
        vehicles={vehicles}
        appointments={appointments}
        vehicleRecords={vehicleRecords}
        onBookAppointmentForCar={onBookAppointmentForCar}
        onNavigateTab={onNavigateTab}
      />

      {/* Floating Quick Action Circular Button Group (Bottom-Right) */}
      <div className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-2.5 no-print">
        {isQuickFabOpen && (
          <div className="flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={() =>
                onQuickActionModal ? onQuickActionModal('appointments') : onNavigateTab('appointments')
              }
              title="New Appointment — บันทึกนัดหมายเข้าเช็คระยะ"
              className="group flex items-center gap-2.5 cursor-pointer"
            >
              <span className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-100 shadow-lg whitespace-nowrap">
                สร้างนัดหมายใหม่ (New Appointment)
              </span>
              <span className="w-11 h-11 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg flex items-center justify-center transition-transform group-hover:scale-105 shrink-0">
                <CalendarClock className="w-5 h-5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onQuickActionModal
                  ? onQuickActionModal('issue_diagnosis')
                  : onNavigateTab('issue_diagnosis')
              }
              title="New Diagnosis — เปิดใบแจ้งงานซ่อมและวินิจฉัย"
              className="group flex items-center gap-2.5 cursor-pointer"
            >
              <span className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-100 shadow-lg whitespace-nowrap">
                เปิดใบแจ้งงานซ่อม (New Diagnosis)
              </span>
              <span className="w-11 h-11 rounded-full bg-cyan-600 hover:bg-cyan-500 text-white shadow-lg flex items-center justify-center transition-transform group-hover:scale-105 shrink-0">
                <Wrench className="w-5 h-5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onQuickActionModal ? onQuickActionModal('parts_claims') : onNavigateTab('parts_claims')
              }
              title="Add Part Claim — เปิดใบแจ้งเคลมอะไหล่ใหม่"
              className="group flex items-center gap-2.5 cursor-pointer"
            >
              <span className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-100 shadow-lg whitespace-nowrap">
                เปิดใบแจ้งเคลมอะไหล่ (Add Part Claim)
              </span>
              <span className="w-11 h-11 rounded-full bg-amber-600 hover:bg-amber-500 text-white shadow-lg flex items-center justify-center transition-transform group-hover:scale-105 shrink-0">
                <ClipboardCheck className="w-5 h-5" />
              </span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setIsQuickFabOpen((prev) => !prev)}
          aria-label={isQuickFabOpen ? 'ย่อปุ่มทางลัด Quick Action' : 'เปิดปุ่มทางลัด Quick Action'}
          title="Quick Actions"
          className="w-12 h-12 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white shadow-xl flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
        >
          {isQuickFabOpen ? <X className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
        </button>
      </div>
    </div>
  );
};
