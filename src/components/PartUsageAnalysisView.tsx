import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  AlertTriangle,
  CheckCircle2,
  PackageCheck,
  ShoppingCart,
  TrendingUp,
  Search,
  RotateCcw,
  Sliders,
  ArrowUpRight,
  Layers,
  CalendarRange,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from 'recharts';
import {
  PartInventoryItem,
  VehicleMaintenanceRecord,
  MaintenanceOrder,
  IssueDiagnosisJob,
  PartUsageMovement,
  CarBrandItem,
  VehiclePowertrainType,
  User as AppUser,
  ModulePermissions,
} from '../types';
import {
  hasPermission,
  getAvailableQuarters,
  calculateQuarterPartUsageAnalysis,
  PartUsageReorderStatus,
  PartUsageProcurementRow,
} from '../utils/evServiceLogic';

interface PartUsageAnalysisViewProps {
  parts: PartInventoryItem[];
  vehicleRecords: VehicleMaintenanceRecord[];
  maintenanceOrders: MaintenanceOrder[];
  jobs: IssueDiagnosisJob[];
  partUsageMovements: PartUsageMovement[];
  supportedBrands: CarBrandItem[];
  currentUser: AppUser;
  permissionsMatrix: ModulePermissions[];
  onUpdatePartMinStock: (partId: string, nextMinStock: number) => void;
  onBulkUpdatePartMinStock: (updates: Array<{ partId: string; nextMinStock: number }>) => void;
  onRestockPart: (partId: string, qtyToAdd: number) => void;
  theme?: 'dark' | 'light';
}

const POWERTRAIN_LABELS: Record<VehiclePowertrainType | 'ALL', string> = {
  ALL: 'ทุกประเภท',
  EV: 'รถไฟฟ้า',
  HYBRID: 'รถไฮบริด',
  ICE: 'รถน้ำมัน',
};

const REORDER_STATUS_META: Record<
  PartUsageReorderStatus,
  { label: string; badgeClass: string; barColor: string }
> = {
  critical: {
    label: 'วิกฤต / สั่งซื้อด่วน',
    badgeClass: 'bg-rose-500/15 text-rose-400 border border-rose-500/30',
    barColor: '#f43f5e',
  },
  reorder_soon: {
    label: 'ใกล้จุดสั่งซื้อ',
    badgeClass: 'bg-amber-500/15 text-amber-400 border border-amber-500/30',
    barColor: '#f59e0b',
  },
  optimal: {
    label: 'สต๊อกเหมาะสม',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30',
    barColor: '#10b981',
  },
  overstock: {
    label: 'สต๊อกเกินความต้องการ',
    badgeClass: 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30',
    barColor: '#06b6d4',
  },
};

export const PartUsageAnalysisView: React.FC<PartUsageAnalysisViewProps> = ({
  parts,
  vehicleRecords,
  maintenanceOrders,
  jobs,
  partUsageMovements,
  supportedBrands,
  currentUser,
  permissionsMatrix,
  onUpdatePartMinStock,
  onBulkUpdatePartMinStock,
  onRestockPart,
  theme = 'dark',
}) => {
  const quarters = useMemo(() => getAvailableQuarters(new Date(), 4), []);
  const [selectedQuarterKey, setSelectedQuarterKey] = useState<string>(
    () => quarters[0]?.quarterKey || ''
  );
  const [selectedPowertrain, setSelectedPowertrain] = useState<'ALL' | VehiclePowertrainType>('ALL');
  const [selectedBrand, setSelectedBrand] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PartUsageReorderStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [topN, setTopN] = useState<number>(8);
  const [chartMetric, setChartMetric] = useState<'quantity' | 'value'>('quantity');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const canModify =
    hasPermission(currentUser.role, 'part_usage_analysis', 'edit', permissionsMatrix) ||
    hasPermission(currentUser.role, 'part_usage_analysis', 'save', permissionsMatrix) ||
    hasPermission(currentUser.role, 'parts_inventory', 'edit', permissionsMatrix);

  const selectedQuarterInfo = useMemo(
    () => quarters.find((q) => q.quarterKey === selectedQuarterKey) || quarters[0],
    [quarters, selectedQuarterKey]
  );

  const enabledBrandNames = useMemo(
    () => (supportedBrands || []).filter((b) => b.enabled).map((b) => b.name),
    [supportedBrands]
  );

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    parts.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set).sort();
  }, [parts]);

  const analysis = useMemo(
    () =>
      calculateQuarterPartUsageAnalysis({
        partsInventory: parts,
        vehicleRecords,
        maintenanceOrders,
        jobs,
        partUsageMovements,
        quarterInfo: selectedQuarterInfo,
        brandFilter: selectedBrand,
        vehicleTypeFilter: selectedPowertrain,
        categoryFilter: selectedCategory,
        searchQuery,
        topN,
      }),
    [
      parts,
      vehicleRecords,
      maintenanceOrders,
      jobs,
      partUsageMovements,
      selectedQuarterInfo,
      selectedBrand,
      selectedPowertrain,
      selectedCategory,
      searchQuery,
      topN,
    ]
  );

  const filteredTableRows = useMemo(() => {
    if (statusFilter === 'ALL') return analysis.rows;
    return analysis.rows.filter((r) => r.reorderStatus === statusFilter);
  }, [analysis.rows, statusFilter]);

  const adjustableRows = useMemo(
    () => analysis.rows.filter((r) => r.needsMinAlertAdjustment),
    [analysis.rows]
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleApplyRecommendedMin = (row: PartUsageProcurementRow) => {
    if (!row.inInventory) return;
    onUpdatePartMinStock(row.partId, row.recommendedMinLevel);
    showToast(
      `อัปเดตจุดแจ้งเตือนขั้นต่ำของ ${row.partNumber} เป็น ${row.recommendedMinLevel} ${row.unit} แล้ว`
    );
  };

  const handleBulkApplyMinLevels = () => {
    if (adjustableRows.length === 0) return;
    onBulkUpdatePartMinStock(
      adjustableRows.map((r) => ({
        partId: r.partId,
        nextMinStock: r.recommendedMinLevel,
      }))
    );
    showToast(`ปรับปรุงจุดสั่งซื้อแนะนำอัตโนมัติ ${adjustableRows.length} รายการเรียบร้อยแล้ว`);
  };

  const handleRestockSuggested = (row: PartUsageProcurementRow) => {
    if (!row.inInventory || row.suggestedReorderQty <= 0) return;
    onRestockPart(row.partId, row.suggestedReorderQty);
    showToast(
      `บันทึกรับเข้าสต๊อก ${row.partNumber} เพิ่ม +${row.suggestedReorderQty} ${row.unit} แล้ว`
    );
  };

  const handleResetFilters = () => {
    setSelectedPowertrain('ALL');
    setSelectedBrand('ALL');
    setSelectedCategory('ALL');
    setStatusFilter('ALL');
    setSearchQuery('');
  };

  const isLightTheme = theme === 'light';
  const gridStroke = isLightTheme ? '#e2e8f0' : '#27272a';
  const axisTickColor = isLightTheme ? '#475569' : '#a1a1aa';
  const tooltipStyle = {
    backgroundColor: isLightTheme ? '#ffffff' : '#09090b',
    borderColor: isLightTheme ? '#cbd5e1' : '#27272a',
    borderRadius: '12px',
    color: isLightTheme ? '#0f172a' : '#f4f4f5',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-zinc-100">
                วิเคราะห์การใช้อะไหล่และจุดสั่งซื้อ (Part Usage Analysis)
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                {analysis.quarter.shortLabel}
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              แสดงปริมาณการเบิกใช้อะไหล่สูงสุดประจำไตรมาส พร้อมคำนวณจุดสั่งซื้อแนะนำ (Reorder Point Optimization) สำหรับฝ่ายจัดซื้อ
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5 bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-1.5">
            <CalendarRange className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <select
              aria-label="เลือกไตรมาส"
              value={selectedQuarterKey}
              onChange={(e) => setSelectedQuarterKey(e.target.value)}
              className="bg-transparent text-xs font-semibold text-zinc-100 focus:outline-none cursor-pointer"
            >
              {quarters.map((q, idx) => (
                <option key={q.quarterKey} value={q.quarterKey}>
                  {idx === 0 ? `ไตรมาสปัจจุบัน: ${q.label}` : q.label}
                </option>
              ))}
            </select>
          </div>

          {canModify && adjustableRows.length > 0 && (
            <button
              type="button"
              onClick={handleBulkApplyMinLevels}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-950/30 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>ปรับจุดสั่งซื้อแนะนำทั้งหมด ({adjustableRows.length})</span>
            </button>
          )}
        </div>
      </div>

      {toastMsg && (
        <div className="px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 shadow-md">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>ยอดเบิกใช้อะไหล่ในไตรมาส</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-zinc-100 font-mono tabular-nums">
              {analysis.summary.totalUnitsConsumed.toLocaleString()}
            </span>
            <span className="text-xs text-zinc-400">
              หน่วย ({analysis.summary.activeConsumedSkus} รายการ)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-emerald-400 truncate">
            สูงสุด: {analysis.summary.topPartName} ({analysis.summary.topPartQty})
          </div>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 shadow-md">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>มูลค่าการใช้อะไหล่ประจำไตรมาส</span>
            <ArrowUpRight className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-cyan-300 font-mono tabular-nums">
              ฿{analysis.summary.totalConsumedValue.toLocaleString()}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">
            คำนวณจากระยะเวลาใช้งาน {analysis.quarter.elapsedMonths} เดือนในไตรมาส
          </div>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 shadow-md">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>รายการต้องสั่งซื้อ / ปรับจุดสั่งซื้อ</span>
            <AlertTriangle className="w-4 h-4 text-rose-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-rose-400 font-mono tabular-nums">
              {analysis.summary.criticalCount + analysis.summary.reorderSoonCount}
            </span>
            <span className="text-xs text-zinc-400">
              รายการ ({analysis.summary.criticalCount} ด่วนมาก)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-amber-400">
            ควรปรับ Min Alert ใหม่ {analysis.summary.minAlertAdjustmentCount} รายการ
          </div>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 shadow-md">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>งบประมาณสั่งเติมสต๊อกที่แนะนำ</span>
            <ShoppingCart className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-amber-300 font-mono tabular-nums">
              ฿{analysis.summary.totalSuggestedOrderCost.toLocaleString()}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">
            รวมสั่งเติมแนะนำ {analysis.summary.totalSuggestedOrderQty.toLocaleString()} หน่วย
          </div>
        </div>
      </div>

      {/* Filters & Recharts Quarterly Consumption Visualization */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-400" />
              <span>กราฟอันดับอะไหล่ที่มีการเบิกใช้สูงสุด ({analysis.quarter.label})</span>
            </h3>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              เปรียบเทียบปริมาณการเบิกใช้จริงในไตรมาส เทียบกับสต๊อกคงเหลือปัจจุบัน และจุดแจ้งเตือนสั่งซื้อขั้นต่ำที่ระบบแนะนำ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Metric switcher */}
            <div className="flex items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
              <button
                type="button"
                onClick={() => setChartMetric('quantity')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  chartMetric === 'quantity'
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                ปริมาณการใช้ vs สต๊อก
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('value')}
                className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  chartMetric === 'value'
                    ? 'bg-cyan-600 text-white font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                มูลค่าการเบิกใช้ (฿)
              </button>
            </div>

            {/* Top N switcher */}
            <div className="flex items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
              {[
                { label: 'Top 8', value: 8 },
                { label: 'Top 12', value: 12 },
                { label: 'ทั้งหมด', value: 0 },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTopN(opt.value)}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    topN === opt.value
                      ? 'bg-zinc-800 text-zinc-100 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Recharts BarChart */}
        {analysis.topConsumedChartData.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 text-zinc-500 text-xs gap-2">
            <PackageCheck className="w-8 h-8 text-zinc-600" />
            <span>ยังไม่มีรายการเบิกใช้อะไหล่ในไตรมาสและตัวกรองที่เลือก</span>
          </div>
        ) : (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analysis.topConsumedChartData}
                margin={{ top: 12, right: 16, left: 0, bottom: 24 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="partNumber"
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                  interval={0}
                  angle={analysis.topConsumedChartData.length > 6 ? -18 : 0}
                  textAnchor={analysis.topConsumedChartData.length > 6 ? 'end' : 'middle'}
                  height={48}
                />
                <YAxis
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                  tickFormatter={(v) =>
                    chartMetric === 'value' && Number(v) >= 1000
                      ? `฿${Math.round(Number(v) / 1000)}k`
                      : String(v)
                  }
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelFormatter={(_, payload) => {
                    const row = payload?.[0]?.payload;
                    return row ? `[${row.partNumber}] ${row.partName} (${row.brand})` : '';
                  }}
                  formatter={(value, name) => {
                    const label = String(name ?? '');
                    if (label.includes('มูลค่า')) {
                      return [`฿${Number(value ?? 0).toLocaleString()}`, label];
                    }
                    return [`${Number(value ?? 0).toLocaleString()} หน่วย`, label];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />

                {chartMetric === 'quantity' ? (
                  <>
                    <Bar
                      dataKey="consumedQty"
                      name="เบิกใช้ในไตรมาส (หน่วย)"
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
                    />
                    <Bar
                      dataKey="stockQty"
                      name="คงเหลือปัจจุบัน (หน่วย)"
                      fill="#06b6d4"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
                    />
                    <Bar
                      dataKey="recommendedMinLevel"
                      name="จุดสั่งซื้อแนะนำ (Min Alert)"
                      fill="#f59e0b"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
                    />
                  </>
                ) : (
                  <Bar
                    dataKey="consumedValue"
                    name="มูลค่าการเบิกใช้ในไตรมาส (บาท)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={44}
                  >
                    {analysis.topConsumedChartData.map((entry) => (
                      <Cell
                        key={entry.partId}
                        fill={REORDER_STATUS_META[entry.reorderStatus].barColor}
                      />
                    ))}
                  </Bar>
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Procurement Reorder Level Optimization Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-100">
            <Layers className="w-4 h-4 text-emerald-400" />
            <span>ตารางวิเคราะห์อัตราการใช้อะไหล่และปรับระดับจุดสั่งซื้อ (Procurement Optimization)</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
              {(['ALL', 'EV', 'HYBRID', 'ICE'] as const).map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => setSelectedPowertrain(pt)}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    selectedPowertrain === pt
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {POWERTRAIN_LABELS[pt]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ล้างตัวกรอง</span>
            </button>
          </div>
        </div>

        {/* Filter Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหารหัส SKU, ชื่ออะไหล่, ยี่ห้อ..."
              className="w-full pl-9 pr-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <select
            value={selectedBrand}
            onChange={(e) => setSelectedBrand(e.target.value)}
            className="px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="ALL">ยี่ห้อรถ: ทั้งหมด ({enabledBrandNames.length})</option>
            {enabledBrandNames.map((b) => (
              <option key={b} value={b}>
                ยี่ห้อ: {b}
              </option>
            ))}
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="ALL">หมวดหมู่อะไหล่: ทั้งหมด</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | PartUsageReorderStatus)}
            className="px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="ALL">สถานะจุดสั่งซื้อ: ทั้งหมด</option>
            <option value="critical">วิกฤต / สั่งซื้อด่วน ({analysis.summary.criticalCount})</option>
            <option value="reorder_soon">ใกล้จุดสั่งซื้อ ({analysis.summary.reorderSoonCount})</option>
            <option value="optimal">สต๊อกเหมาะสม ({analysis.summary.optimalCount})</option>
            <option value="overstock">สต๊อกเกินความต้องการ ({analysis.summary.overstockCount})</option>
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto border border-zinc-800 rounded-xl">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead className="bg-zinc-950 text-zinc-400 border-b border-zinc-800">
              <tr>
                <th className="py-3 px-4 font-semibold">รหัส & ชื่ออะไหล่</th>
                <th className="py-3 px-4 font-semibold">ยี่ห้อ / รุ่น</th>
                <th className="py-3 px-4 font-semibold text-right">เบิกใช้ในไตรมาส</th>
                <th className="py-3 px-4 font-semibold text-right">เฉลี่ย/เดือน</th>
                <th className="py-3 px-4 font-semibold text-center">คงเหลือ / Min เดิม</th>
                <th className="py-3 px-4 font-semibold text-center">จุดสั่งซื้อแนะนำ</th>
                <th className="py-3 px-4 font-semibold text-center">พอใช้ได้</th>
                <th className="py-3 px-4 font-semibold text-center">สถานะจัดซื้อ</th>
                <th className="py-3 px-4 font-semibold text-right">ดำเนินการจัดซื้อ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {filteredTableRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-zinc-500">
                    ไม่พบรายการอะไหล่ที่ตรงกับเงื่อนไขในไตรมาสนี้
                  </td>
                </tr>
              ) : (
                filteredTableRows.map((row) => {
                  const meta = REORDER_STATUS_META[row.reorderStatus];
                  return (
                    <tr key={row.partId} className="hover:bg-zinc-950/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-mono text-[11px] text-cyan-400 font-semibold">
                          {row.partNumber}
                        </div>
                        <div className="font-bold text-zinc-100 mt-0.5">{row.partName}</div>
                        <div className="text-[10px] text-zinc-400 mt-0.5">
                          {row.category} · {POWERTRAIN_LABELS[row.vehicleType]}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-zinc-200">{row.brand}</div>
                        <div className="text-[11px] text-zinc-400">{row.model}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <div className="font-bold text-emerald-400 text-sm">
                          {row.consumedQty} {row.unit}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          ฿{row.consumedValue.toLocaleString()}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-200">
                        {row.avgMonthlyUsage} {row.unit}/ด.
                      </td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums">
                        <div className="font-bold text-zinc-100">
                          {row.stockQty} {row.unit}
                        </div>
                        <div className="text-[10px] text-zinc-400">Min: {row.minStockAlert}</div>
                      </td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums">
                        <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                          {row.recommendedMinLevel} {row.unit}
                        </span>
                        <div className="text-[10px] text-zinc-400 mt-0.5">
                          เป้าเต็ม {row.targetMaxLevel}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums">
                        {row.daysOfSupply >= 999 ? (
                          <span className="text-zinc-400">ไม่เคลื่อนไหว</span>
                        ) : (
                          <span
                            className={`font-semibold ${
                              row.daysOfSupply <= 14
                                ? 'text-rose-400'
                                : row.daysOfSupply <= 35
                                ? 'text-amber-400'
                                : 'text-emerald-400'
                            }`}
                          >
                            ~{row.daysOfSupply} วัน
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex flex-col items-end gap-1.5">
                          {canModify && row.needsMinAlertAdjustment && (
                            <button
                              type="button"
                              onClick={() => handleApplyRecommendedMin(row)}
                              className="px-2.5 py-1 rounded-lg bg-amber-600/20 hover:bg-amber-600/35 text-amber-300 border border-amber-500/30 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              ปรับ Min → {row.recommendedMinLevel}
                            </button>
                          )}
                          {canModify && row.inInventory && row.suggestedReorderQty > 0 && (
                            <button
                              type="button"
                              onClick={() => handleRestockSuggested(row)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              + สั่งเติม (+{row.suggestedReorderQty} {row.unit})
                            </button>
                          )}
                          {(!row.needsMinAlertAdjustment && row.suggestedReorderQty === 0) && (
                            <span className="text-[10px] text-zinc-500">ระดับสต๊อกปกติ</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
