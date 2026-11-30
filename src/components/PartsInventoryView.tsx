import React, { useState, useMemo, useEffect } from 'react';
import {
  Package,
  Search,
  Plus,
  Edit2,
  Trash2,
  AlertTriangle,
  X,
  RotateCcw,
  CheckCircle2,
  Minus,
  Layers,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  PartInventoryItem,
  User as AppUser,
  ModulePermissions,
  CarBrandItem,
  VehiclePowertrainType,
  VehicleMaintenanceRecord,
  MaintenanceOrder,
  IssueDiagnosisJob,
  PartUsageMovement,
} from '../types';
import {
  hasPermission,
  findMatchingCarBrand,
  getBrandSupportedPowertrains,
  calculateMonthlyPartUsageTrend,
  getModelsForBrand,
  getProductionYearsForModel,
} from '../utils/evServiceLogic';

interface PartsInventoryViewProps {
  parts: PartInventoryItem[];
  onSavePart: (part: PartInventoryItem) => void;
  onDeletePart: (partId: string) => void;
  onAdjustStock: (partId: string, delta: number) => void;
  currentUser: AppUser;
  permissionsMatrix: ModulePermissions[];
  supportedBrands?: CarBrandItem[];
  vehicleRecords?: VehicleMaintenanceRecord[];
  maintenanceOrders?: MaintenanceOrder[];
  jobs?: IssueDiagnosisJob[];
  partUsageMovements?: PartUsageMovement[];
  theme?: 'dark' | 'light';
}

const PART_CATEGORIES = [
  'ระบบไฟฟ้าแรงดันสูงและไฮบริด (HV & Hybrid)',
  'ระบบปรับอากาศ (HVAC & Cabin Filter)',
  'ของเหลวและระบบหล่อเย็น (Fluids & Cooling)',
  'ระบบเบรกและช่วงล่าง (Brake & Suspension)',
  'เครื่องยนต์และจุดระเบิด (Engine & Ignition)',
  'ตัวถัง เซนเซอร์ และอุปกรณ์เสริม (Body & Sensors)',
];

const POWERTRAIN_LABELS: Record<VehiclePowertrainType | 'ALL', string> = {
  ALL: 'ใช้ได้ทุกรุ่น',
  EV: 'รถไฟฟ้า',
  HYBRID: 'รถไฮบริด',
  ICE: 'รถน้ำมัน',
};

export const PartsInventoryView: React.FC<PartsInventoryViewProps> = ({
  parts,
  onSavePart,
  onDeletePart,
  onAdjustStock,
  currentUser,
  permissionsMatrix,
  supportedBrands = [],
  vehicleRecords = [],
  maintenanceOrders = [],
  jobs = [],
  partUsageMovements = [],
  theme = 'dark',
}) => {
  // Search & Brand/Model/Year Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBrand, setSelectedBrand] = useState<string>('ALL');
  const [selectedModel, setSelectedModel] = useState<string>('ALL');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [selectedPowertrain, setSelectedPowertrain] = useState<'ALL' | VehiclePowertrainType>('ALL');
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // Recharts Monthly Usage Trend Controls
  const [trendMonths, setTrendMonths] = useState<6 | 12>(6);
  const [trendMetric, setTrendMetric] = useState<'combined' | 'units' | 'value'>('combined');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add/Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<PartInventoryItem | null>(null);
  const [formState, setFormState] = useState<Omit<PartInventoryItem, 'id' | 'updatedAt'>>({
    partNumber: '',
    name: '',
    category: PART_CATEGORIES[0],
    vehicleType: 'EV',
    brand: 'BYD',
    model: '',
    yearFrom: 2022,
    yearTo: 2026,
    stockQty: 10,
    minStockAlert: 5,
    unit: 'ชิ้น',
    costPrice: 0,
    sellingPrice: 0,
    location: 'A-01-01',
    supplier: '',
    notes: '',
  });

  const canSave = hasPermission(currentUser.role, 'parts_inventory', 'save', permissionsMatrix);
  const canEdit = hasPermission(currentUser.role, 'parts_inventory', 'edit', permissionsMatrix);
  const isAdmin = currentUser.role === 'admin';

  // Enabled brands strictly from Supported Car Brands (RBAC)
  const enabledBrands = useMemo(
    () => (supportedBrands || []).filter((b) => b.enabled),
    [supportedBrands]
  );

  const availableBrands = useMemo(
    () => enabledBrands.map((b) => b.name),
    [enabledBrands]
  );

  // Helper: match a part's brand string against a selected enabled brand name
  const partMatchesSelectedBrand = (partBrand: string, brandFilter: string): boolean => {
    if (brandFilter === 'ALL') return true;
    const pLower = (partBrand || '').trim().toLowerCase();
    const fLower = brandFilter.trim().toLowerCase();
    if (pLower === fLower) return true;
    const targetBrandObj = enabledBrands.find((b) => b.name === brandFilter);
    if (!targetBrandObj) return false;
    return Boolean(findMatchingCarBrand(partBrand, [targetBrandObj]));
  };

  // Reset selectedBrand to 'ALL' if the currently selected brand is disabled
  useEffect(() => {
    if (selectedBrand !== 'ALL' && !availableBrands.includes(selectedBrand)) {
      setSelectedBrand('ALL');
      setSelectedModel('ALL');
      setSelectedYear('ALL');
    }
  }, [availableBrands, selectedBrand]);

  // Cascading model options based on selectedBrand + Supported Car Brands catalog
  const availableModels = useMemo(() => {
    const set = new Set<string>();
    parts
      .filter((p) => partMatchesSelectedBrand(p.brand, selectedBrand))
      .forEach((p) => p.model && set.add(p.model));
    if (selectedBrand !== 'ALL') {
      getModelsForBrand(supportedBrands, selectedBrand, selectedPowertrain).forEach((m) =>
        set.add(m.name)
      );
    }
    return Array.from(set).sort();
  }, [parts, selectedBrand, selectedPowertrain, supportedBrands, enabledBrands]);

  // Unique years from yearFrom..yearTo across parts + Supported Car Brands catalog
  const availableYears = useMemo(() => {
    const set = new Set<number>();
    parts
      .filter(
        (p) =>
          partMatchesSelectedBrand(p.brand, selectedBrand) &&
          (selectedModel === 'ALL' || p.model === selectedModel)
      )
      .forEach((p) => {
        const start = Math.max(2005, Math.min(p.yearFrom, p.yearTo));
        const end = Math.min(2030, Math.max(p.yearFrom, p.yearTo));
        for (let y = start; y <= end; y++) {
          set.add(y);
        }
      });
    if (selectedBrand !== 'ALL') {
      getProductionYearsForModel(
        supportedBrands,
        selectedBrand,
        selectedModel === 'ALL' ? '' : selectedModel
      ).forEach((y) => set.add(y));
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [parts, selectedBrand, selectedModel, supportedBrands, enabledBrands]);

  const [isCustomPartModel, setIsCustomPartModel] = useState(false);

  const modalAvailableModels = useMemo(
    () =>
      getModelsForBrand(
        supportedBrands,
        formState.brand,
        formState.vehicleType === 'ALL' ? 'ALL' : formState.vehicleType,
        { allowDisabledBrand: true }
      ),
    [supportedBrands, formState.brand, formState.vehicleType]
  );

  const modalAvailableYears = useMemo(
    () =>
      getProductionYearsForModel(
        supportedBrands,
        formState.brand,
        formState.model === 'ทุกรุ่น' ? '' : formState.model,
        2008,
        2027
      ),
    [supportedBrands, formState.brand, formState.model]
  );

  // Filtered Parts List
  const filteredParts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return parts.filter((p) => {
      if (selectedPowertrain !== 'ALL' && p.vehicleType !== selectedPowertrain && p.vehicleType !== 'ALL') {
        return false;
      }
      if (!partMatchesSelectedBrand(p.brand, selectedBrand)) return false;
      if (selectedModel !== 'ALL' && p.model !== selectedModel) return false;
      if (selectedYear !== 'ALL') {
        const yr = parseInt(selectedYear, 10);
        if (yr < p.yearFrom || yr > p.yearTo) return false;
      }
      if (onlyLowStock && p.stockQty > p.minStockAlert) return false;
      if (q) {
        const hay = `${p.partNumber} ${p.name} ${p.brand} ${p.model} ${p.yearFrom}-${p.yearTo} ${p.category} ${p.location}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [parts, searchQuery, selectedBrand, selectedModel, selectedYear, selectedPowertrain, onlyLowStock, enabledBrands]);

  // Summary Metrics
  const metrics = useMemo(() => {
    const totalSkus = parts.length;
    const totalUnits = parts.reduce((acc, p) => acc + p.stockQty, 0);
    const totalValue = parts.reduce((acc, p) => acc + p.stockQty * p.costPrice, 0);
    const lowStockCount = parts.filter((p) => p.stockQty <= p.minStockAlert).length;
    return { totalSkus, totalUnits, totalValue, lowStockCount };
  }, [parts]);

  const usageTrend = useMemo(
    () =>
      calculateMonthlyPartUsageTrend({
        vehicleRecords,
        maintenanceOrders,
        jobs,
        partUsageMovements,
        partsInventory: parts,
        monthsCount: trendMonths,
        brandFilter: selectedBrand,
        vehicleTypeFilter: selectedPowertrain,
      }),
    [
      vehicleRecords,
      maintenanceOrders,
      jobs,
      partUsageMovements,
      parts,
      trendMonths,
      selectedBrand,
      selectedPowertrain,
    ]
  );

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

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedBrand('ALL');
    setSelectedModel('ALL');
    setSelectedYear('ALL');
    setSelectedPowertrain('ALL');
    setOnlyLowStock(false);
  };

  const handleOpenAddModal = () => {
    setEditingPart(null);
    setIsCustomPartModel(false);
    const defaultBrandObj = enabledBrands[0];
    const defaultPowertrain = defaultBrandObj
      ? getBrandSupportedPowertrains(defaultBrandObj)[0]
      : 'EV';
    const defaultModels = defaultBrandObj
      ? getModelsForBrand(supportedBrands, defaultBrandObj.name, defaultPowertrain)
      : [];
    const firstModel = defaultModels[0];
    setFormState({
      partNumber: `PRT-${new Date().getFullYear()}-${String(parts.length + 1).padStart(3, '0')}`,
      name: '',
      category: PART_CATEGORIES[0],
      vehicleType: defaultPowertrain,
      brand: defaultBrandObj?.name || '',
      model: firstModel?.name || '',
      yearFrom: firstModel ? firstModel.yearFrom : 2022,
      yearTo: firstModel ? firstModel.yearTo : 2026,
      stockQty: 10,
      minStockAlert: 5,
      unit: 'ชิ้น',
      costPrice: 0,
      sellingPrice: 0,
      location: 'A-01-01',
      supplier: '',
      notes: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (part: PartInventoryItem) => {
    setEditingPart(part);
    const catalogModels = getModelsForBrand(
      supportedBrands,
      part.brand,
      part.vehicleType === 'ALL' ? 'ALL' : part.vehicleType,
      { allowDisabledBrand: true }
    );
    const inCatalog =
      part.model === 'ทุกรุ่น' ||
      catalogModels.some((m) => m.name.trim().toLowerCase() === part.model.trim().toLowerCase());
    setIsCustomPartModel(Boolean(part.model) && catalogModels.length > 0 && !inCatalog);
    setFormState({
      partNumber: part.partNumber,
      name: part.name,
      category: part.category,
      vehicleType: part.vehicleType,
      brand: part.brand,
      model: part.model,
      yearFrom: part.yearFrom,
      yearTo: part.yearTo,
      stockQty: part.stockQty,
      minStockAlert: part.minStockAlert,
      unit: part.unit,
      costPrice: part.costPrice,
      sellingPrice: part.sellingPrice,
      location: part.location,
      supplier: part.supplier,
      notes: part.notes || '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.partNumber.trim() || !formState.name.trim()) return;

    const payload: PartInventoryItem = {
      id: editingPart ? editingPart.id : `part-${Date.now()}`,
      ...formState,
      partNumber: formState.partNumber.trim().toUpperCase(),
      name: formState.name.trim(),
      brand: formState.brand.trim(),
      model: formState.model.trim() || 'ทุกรุ่น',
      updatedAt: new Date().toISOString().split('T')[0],
    };

    onSavePart(payload);
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-zinc-100">
              ระบบคลังอะไหล่และสต๊อกอะไหล่ (Parts Inventory)
            </h2>
            <p className="text-xs text-zinc-400">
              จัดเก็บและค้นหาอะไหล่ได้ง่ายตาม ยี่ห้อ · รุ่น · ปีรถ พร้อมควบคุมจำนวนคงเหลือและแจ้งเตือนสต๊อกขั้นต่ำ
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {(canSave || canEdit) && (
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-900/30 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มรายการอะไหล่ใหม่</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <span className="text-xs text-zinc-400">จำนวนรหัสอะไหล่ (SKU)</span>
          <div className="text-2xl font-black text-zinc-100 mt-1 tabular-nums">
            {metrics.totalSkus} <span className="text-xs font-normal text-zinc-400">รายการ</span>
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <span className="text-xs text-zinc-400">จำนวนคงเหลือรวมในคลัง</span>
          <div className="text-2xl font-black text-emerald-400 mt-1 tabular-nums">
            {metrics.totalUnits.toLocaleString()} <span className="text-xs font-normal text-zinc-400">หน่วย</span>
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <span className="text-xs text-zinc-400">มูลค่าทุนคงคลังรวม</span>
          <div className="text-2xl font-black text-cyan-400 mt-1 font-mono tabular-nums">
            ฿{metrics.totalValue.toLocaleString()}
          </div>
        </div>
        <div
          onClick={() => setOnlyLowStock(!onlyLowStock)}
          className={`p-4 rounded-2xl border cursor-pointer transition-all ${
            onlyLowStock
              ? 'bg-amber-950/30 border-amber-500/60'
              : 'bg-zinc-900 border-zinc-800 hover:border-amber-500/40'
          }`}
        >
          <span className="text-xs text-zinc-400">สต๊อกใกล้หมด / หมดคลัง</span>
          <div className="text-2xl font-black text-amber-400 mt-1 tabular-nums flex items-center gap-2">
            <span>{metrics.lowStockCount}</span>
            <span className="text-xs font-normal text-zinc-400">รายการ (คลิกเพื่อกรอง)</span>
          </div>
        </div>
      </div>

      {/* Real-time Monthly Parts Usage Trend Chart (Recharts) */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-100">
                แนวโน้มการใช้อะไหล่รายเดือน (Monthly Parts Usage Trend)
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                รวบรวมข้อมูลจริงจากการเบิกสต๊อก ใบซ่อมบำรุง ใบงานช่าง และประวัติเปลี่ยนอะไหล่แบบเรียลไทม์
                {selectedBrand !== 'ALL' ? ` · ยี่ห้อ ${selectedBrand}` : ''}
                {selectedPowertrain !== 'ALL' ? ` · ประเภท ${POWERTRAIN_LABELS[selectedPowertrain]}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
              {([
                { id: 'combined', label: 'มุมมองรวม' },
                { id: 'units', label: 'จำนวนหน่วย' },
                { id: 'value', label: 'มูลค่า (฿)' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setTrendMetric(m.id)}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    trendMetric === m.id
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
              {([6, 12] as const).map((months) => (
                <button
                  key={months}
                  type="button"
                  onClick={() => setTrendMonths(months)}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    trendMonths === months
                      ? 'bg-cyan-600 text-white font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {months} เดือน
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Inline Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1 border-t border-zinc-800/80">
          <div className="px-3 py-2 rounded-xl bg-zinc-950/60 border border-zinc-800/70">
            <span className="text-[11px] text-zinc-400 block">ปริมาณเบิกใช้สะสม ({trendMonths} เดือน)</span>
            <span className="text-base font-bold text-emerald-400 tabular-nums">
              {usageTrend.totalUnitsUsed.toLocaleString()} หน่วย
            </span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-zinc-950/60 border border-zinc-800/70">
            <span className="text-[11px] text-zinc-400 block">มูลค่าอะไหล่ที่ใช้รวม</span>
            <span className="text-base font-bold text-cyan-400 font-mono tabular-nums">
              ฿{usageTrend.totalUsageValue.toLocaleString()}
            </span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-zinc-950/60 border border-zinc-800/70">
            <span className="text-[11px] text-zinc-400 block">เดือนที่มีการเบิกใช้สูงสุด</span>
            <span className="text-base font-bold text-zinc-100 tabular-nums">
              {usageTrend.peakMonthLabel}{' '}
              <span className="text-xs font-normal text-zinc-400">
                ({usageTrend.peakMonthUnits} หน่วย)
              </span>
            </span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-zinc-950/60 border border-zinc-800/70">
            <span className="text-[11px] text-zinc-400 block">เทียบเดือนก่อนหน้า (MoM)</span>
            <span
              className={`text-base font-bold tabular-nums ${
                usageTrend.momChangePct === null
                  ? 'text-zinc-400'
                  : usageTrend.momChangePct >= 0
                  ? 'text-emerald-400'
                  : 'text-amber-400'
              }`}
            >
              {usageTrend.momChangePct === null
                ? '-'
                : `${usageTrend.momChangePct > 0 ? '+' : ''}${usageTrend.momChangePct}%`}
            </span>
            <span className="text-[11px] text-zinc-400 block truncate" title={usageTrend.topUsedPartLabel}>
              ยอดนิยม: {usageTrend.topUsedPartLabel}
            </span>
          </div>
        </div>

        {/* Recharts Chart */}
        <div className="w-full h-[250px] pt-1">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={usageTrend.series} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: axisTickColor, fontSize: 11 }}
                axisLine={{ stroke: gridStroke }}
                tickLine={false}
              />
              {(trendMetric === 'combined' || trendMetric === 'units') && (
                <YAxis
                  yAxisId="left"
                  allowDecimals={false}
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={36}
                />
              )}
              {(trendMetric === 'combined' || trendMetric === 'value') && (
                <YAxis
                  yAxisId="right"
                  orientation={trendMetric === 'value' ? 'left' : 'right'}
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                  tickFormatter={(v) => (Number(v) >= 1000 ? `${Math.round(Number(v) / 1000)}k` : String(v))}
                />
              )}
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value, name) => {
                  const label = String(name ?? '');
                  if (label.includes('มูลค่า')) {
                    return [`฿${Number(value ?? 0).toLocaleString()}`, label];
                  }
                  return [`${Number(value ?? 0).toLocaleString()} หน่วย`, label];
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
              {(trendMetric === 'combined' || trendMetric === 'units') && (
                <Bar
                  yAxisId="left"
                  dataKey="unitsUsed"
                  name="จำนวนเบิกใช้ (หน่วย)"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={40}
                />
              )}
              {(trendMetric === 'combined' || trendMetric === 'value') && (
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="usageValue"
                  name="มูลค่าการใช้งาน (บาท)"
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#06b6d4', strokeWidth: 2, stroke: isLightTheme ? '#ffffff' : '#09090b' }}
                  activeDot={{ r: 6 }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Filter & Search Bar by Brand / Model / Year */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-200">
            <Layers className="w-4 h-4 text-emerald-400" />
            <span>ค้นหาและคัดกรองอะไหล่ตาม ยี่ห้อ / รุ่น / ปีรถ</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
              {(['ALL', 'EV', 'HYBRID', 'ICE'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSelectedPowertrain(t)}
                  className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedPowertrain === t
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t === 'ALL' ? 'ทุกประเภท' : POWERTRAIN_LABELS[t]}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Keyword Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหารหัส SKU, ชื่ออะไหล่, ตำแหน่ง..."
              className="w-full pl-9 pr-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {/* Brand Selector */}
          <select
            value={selectedBrand}
            onChange={(e) => {
              setSelectedBrand(e.target.value);
              setSelectedModel('ALL');
              setSelectedYear('ALL');
            }}
            className="px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="ALL">ยี่ห้อรถ: ทั้งหมด ({availableBrands.length})</option>
            {availableBrands.map((b) => (
              <option key={b} value={b}>
                ยี่ห้อ: {b}
              </option>
            ))}
          </select>

          {/* Model Selector (Cascading from Brand) */}
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="ALL">รุ่นรถ: ทั้งหมด ({availableModels.length})</option>
            {availableModels.map((m) => (
              <option key={m} value={m}>
                รุ่น: {m}
              </option>
            ))}
          </select>

          {/* Year Selector */}
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
          >
            <option value="ALL">ปีรถ: ทุกปี</option>
            {availableYears.map((y) => (
              <option key={y} value={String(y)}>
                ปี {y} (พ.ศ. {y + 543})
              </option>
            ))}
          </select>
        </div>

        {/* Inventory Table */}
        <div className="overflow-x-auto border border-zinc-800 rounded-xl">
          <table className="w-full text-left text-xs text-zinc-300">
            <thead className="bg-zinc-950 text-zinc-400 border-b border-zinc-800">
              <tr>
                <th className="py-3 px-4 font-semibold">รหัสอะไหล่ / รายการ</th>
                <th className="py-3 px-4 font-semibold">ยี่ห้อ · รุ่น · ปีรถ</th>
                <th className="py-3 px-4 font-semibold">ตำแหน่ง</th>
                <th className="py-3 px-4 font-semibold text-right">ราคาขาย</th>
                <th className="py-3 px-4 font-semibold text-center">คงเหลือ</th>
                <th className="py-3 px-4 font-semibold text-center">สถานะสต๊อก</th>
                <th className="py-3 px-4 font-semibold text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {filteredParts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-zinc-500">
                    ไม่พบรายการอะไหล่ที่ตรงกับเงื่อนไขการค้นหา
                  </td>
                </tr>
              ) : (
                filteredParts.map((part) => {
                  const isOut = part.stockQty <= 0;
                  const isLow = part.stockQty > 0 && part.stockQty <= part.minStockAlert;
                  return (
                    <tr key={part.id} className="hover:bg-zinc-950/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-mono text-[11px] text-cyan-400 font-semibold">
                          {part.partNumber}
                        </div>
                        <div className="font-bold text-zinc-100 mt-0.5">{part.name}</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">
                          {part.category} · {POWERTRAIN_LABELS[part.vehicleType]}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-zinc-100">{part.brand}</div>
                        <div className="text-[11px] text-zinc-300">{part.model}</div>
                        <div className="text-[11px] text-emerald-400 font-mono tabular-nums">
                          ปี {part.yearFrom} – {part.yearTo}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-zinc-300">{part.location || '-'}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <div className="font-bold text-zinc-100">
                          ฿{part.sellingPrice.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-zinc-500">
                          ทุน ฿{part.costPrice.toLocaleString()}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1.5">
                          {canSave && (
                            <button
                              type="button"
                              onClick={() => onAdjustStock(part.id, -1)}
                              disabled={part.stockQty <= 0}
                              className="p-1 rounded-lg bg-zinc-800 hover:bg-rose-500/20 text-zinc-300 hover:text-rose-300 disabled:opacity-30 cursor-pointer"
                              title="เบิกออก 1 หน่วย"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                          )}
                          <span className="font-mono font-bold text-sm text-zinc-100 min-w-[3rem] text-center tabular-nums">
                            {part.stockQty} {part.unit}
                          </span>
                          {canSave && (
                            <button
                              type="button"
                              onClick={() => onAdjustStock(part.id, 1)}
                              className="p-1 rounded-lg bg-zinc-800 hover:bg-emerald-500/20 text-zinc-300 hover:text-emerald-300 cursor-pointer"
                              title="รับเข้า 1 หน่วย"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {isOut ? (
                          <span className="inline-flex items-center gap-1 text-rose-400 font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>หมดสต๊อก</span>
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>ใกล้หมด (≤{part.minStockAlert})</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>พร้อมเบิกใช้งาน</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {(canEdit || canSave) && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(part)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-400 hover:bg-zinc-800 cursor-pointer"
                              title="แก้ไขข้อมูลอะไหล่"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isAdmin &&
                            (confirmDeleteId === part.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeletePart(part.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-semibold cursor-pointer"
                                >
                                  ยืนยันลบ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-300 text-[10px] cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(part.id)}
                                className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-zinc-800 cursor-pointer"
                                title="ลบรายการ"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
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

      {/* Add / Edit Part Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in">
            <div className="shrink-0 flex items-center justify-between p-5 border-b border-zinc-800 bg-zinc-950/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">
                    {editingPart ? 'แก้ไขข้อมูลอะไหล่ในคลัง' : 'เพิ่มรายการอะไหล่ใหม่เข้าคลัง'}
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    กำหนดยี่ห้อ รุ่น และช่วงปีรถที่รองรับเพื่อค้นหาได้อย่างแม่นยำ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">รหัสอะไหล่ (Part No. / SKU) *</label>
                    <input
                      type="text"
                      value={formState.partNumber}
                      onChange={(e) => setFormState({ ...formState, partNumber: e.target.value })}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono uppercase focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ประเภทรถยนต์ *</label>
                    <select
                      value={formState.vehicleType}
                      onChange={(e) => setFormState({ ...formState, vehicleType: e.target.value as VehiclePowertrainType | 'ALL' })}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="EV">รถไฟฟ้า (EV)</option>
                      <option value="HYBRID">รถไฮบริด (Hybrid)</option>
                      <option value="ICE">รถน้ำมัน (ICE)</option>
                      <option value="ALL">ใช้ได้ทุกประเภท</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">ชื่ออะไหล่ *</label>
                  <input
                    type="text"
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    placeholder="เช่น กรองแอร์ PM2.5, น้ำยาหล่อเย็นแบตเตอรี่, ผ้าเบรกหน้า"
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">หมวดหมู่อะไหล่</label>
                  <select
                    value={formState.category}
                    onChange={(e) => setFormState({ ...formState, category: e.target.value })}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                  >
                    {PART_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                {/* Brand, Model, Year Range */}
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-zinc-300 font-semibold mb-1">ยี่ห้อรถ (Brand) *</label>
                      <select
                        value={formState.brand}
                        onChange={(e) => {
                          const chosenName = e.target.value;
                          const brandObj = enabledBrands.find((b) => b.name === chosenName);
                          const nextAllowed = brandObj ? getBrandSupportedPowertrains(brandObj) : null;
                          const resolvedType =
                            nextAllowed &&
                            formState.vehicleType !== 'ALL' &&
                            !nextAllowed.includes(formState.vehicleType)
                              ? nextAllowed[0]
                              : formState.vehicleType;
                          const nextModels = getModelsForBrand(
                            supportedBrands,
                            chosenName,
                            resolvedType === 'ALL' ? 'ALL' : resolvedType,
                            { allowDisabledBrand: true }
                          );
                          const firstModel = nextModels[0];
                          setIsCustomPartModel(false);
                          setFormState((prev) => ({
                            ...prev,
                            brand: chosenName,
                            vehicleType: resolvedType,
                            model: editingPart ? prev.model : firstModel?.name || 'ทุกรุ่น',
                            yearFrom:
                              !editingPart && firstModel ? firstModel.yearFrom : prev.yearFrom,
                            yearTo: !editingPart && firstModel ? firstModel.yearTo : prev.yearTo,
                          }));
                        }}
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
                        required
                      >
                        {enabledBrands.length === 0 ? (
                          <option value="">-- ยังไม่มีเปิดใช้งานยี่ห้อรถ --</option>
                        ) : (
                          <>
                            {!formState.brand && <option value="">-- เลือกยี่ห้อรถ --</option>}
                            {enabledBrands.map((b) => (
                              <option key={b.id} value={b.name}>
                                {b.name}
                              </option>
                            ))}
                          </>
                        )}
                        {formState.brand &&
                          !enabledBrands.some((b) => b.name === formState.brand) && (
                            <option value={formState.brand}>
                              {formState.brand} (ปิดให้บริการ)
                            </option>
                          )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-zinc-300 font-semibold mb-1">
                        รุ่นรถ ({modalAvailableModels.length} รุ่น) *
                      </label>
                      {modalAvailableModels.length > 0 && !isCustomPartModel ? (
                        <select
                          value={
                            formState.model === 'ทุกรุ่น' ||
                            modalAvailableModels.some((m) => m.name === formState.model)
                              ? formState.model
                              : ''
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '__custom__') {
                              setIsCustomPartModel(true);
                              setFormState({ ...formState, model: '' });
                              return;
                            }
                            if (val === 'ทุกรุ่น') {
                              const allYears = getProductionYearsForModel(
                                supportedBrands,
                                formState.brand,
                                ''
                              );
                              setFormState((prev) => ({
                                ...prev,
                                model: 'ทุกรุ่น',
                                yearFrom:
                                  allYears.length > 0 ? allYears[allYears.length - 1] : prev.yearFrom,
                                yearTo: allYears.length > 0 ? allYears[0] : prev.yearTo,
                              }));
                              return;
                            }
                            const chosen = modalAvailableModels.find((m) => m.name === val);
                            setFormState((prev) => ({
                              ...prev,
                              model: val,
                              yearFrom: chosen ? chosen.yearFrom : prev.yearFrom,
                              yearTo: chosen ? chosen.yearTo : prev.yearTo,
                            }));
                          }}
                          className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
                          required
                        >
                          <option value="">-- เลือกรุ่นรถ --</option>
                          <option value="ทุกรุ่น">ทุกรุ่น (ใช้ได้ทุกรุ่นในยี่ห้อนี้)</option>
                          {modalAvailableModels.map((m) => (
                            <option key={m.id} value={m.name}>
                              {m.name} ({m.yearFrom}–{m.yearTo})
                            </option>
                          ))}
                          <option value="__custom__">+ ระบุรุ่นอื่นเอง...</option>
                        </select>
                      ) : (
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={formState.model}
                            onChange={(e) => setFormState({ ...formState, model: e.target.value })}
                            placeholder="เช่น Seal, Model Y หรือ ทุกรุ่น"
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                            required
                          />
                          {modalAvailableModels.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setIsCustomPartModel(false);
                                setFormState((prev) => ({
                                  ...prev,
                                  model: modalAvailableModels[0]?.name || 'ทุกรุ่น',
                                }));
                              }}
                              className="text-[10px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
                            >
                              ← เลือกรุ่นมาตรฐาน ({modalAvailableModels.length})
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-zinc-300 font-semibold mb-1">ปีเริ่มต้น (ค.ศ.)</label>
                      <select
                        value={formState.yearFrom}
                        onChange={(e) => {
                          const nextFrom = parseInt(e.target.value, 10) || 2020;
                          setFormState((prev) => ({
                            ...prev,
                            yearFrom: nextFrom,
                            yearTo: Math.max(prev.yearTo, nextFrom),
                          }));
                        }}
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500 cursor-pointer"
                      >
                        {!modalAvailableYears.includes(formState.yearFrom) && (
                          <option value={formState.yearFrom}>{formState.yearFrom}</option>
                        )}
                        {[...modalAvailableYears].sort((a, b) => a - b).map((y) => (
                          <option key={y} value={y}>
                            {y} (พ.ศ. {y + 543})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-zinc-300 font-semibold mb-1">ถึงปี (ค.ศ.)</label>
                      <select
                        value={formState.yearTo}
                        onChange={(e) => {
                          const nextTo = parseInt(e.target.value, 10) || 2026;
                          setFormState((prev) => ({
                            ...prev,
                            yearTo: nextTo,
                            yearFrom: Math.min(prev.yearFrom, nextTo),
                          }));
                        }}
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500 cursor-pointer"
                      >
                        {!modalAvailableYears.includes(formState.yearTo) && (
                          <option value={formState.yearTo}>{formState.yearTo}</option>
                        )}
                        {modalAvailableYears.map((y) => (
                          <option key={y} value={y}>
                            {y} (พ.ศ. {y + 543})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Stock, Min, Unit, Location */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">จำนวนคงเหลือ</label>
                    <input
                      type="number"
                      min={0}
                      value={formState.stockQty}
                      onChange={(e) => setFormState({ ...formState, stockQty: parseInt(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">จุดแจ้งเตือนขั้นต่ำ</label>
                    <input
                      type="number"
                      min={0}
                      value={formState.minStockAlert}
                      onChange={(e) => setFormState({ ...formState, minStockAlert: parseInt(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">หน่วยนับ</label>
                    <input
                      type="text"
                      value={formState.unit}
                      onChange={(e) => setFormState({ ...formState, unit: e.target.value })}
                      placeholder="ชิ้น, ชุด, ลิตร"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ตำแหน่งชั้นวาง</label>
                    <input
                      type="text"
                      value={formState.location}
                      onChange={(e) => setFormState({ ...formState, location: e.target.value })}
                      placeholder="เช่น A-01-02"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Prices & Supplier */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ราคาทุน (บาท)</label>
                    <input
                      type="number"
                      min={0}
                      value={formState.costPrice}
                      onChange={(e) => setFormState({ ...formState, costPrice: parseFloat(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ราคาขาย / เบิกใช้ (บาท)</label>
                    <input
                      type="number"
                      min={0}
                      value={formState.sellingPrice}
                      onChange={(e) => setFormState({ ...formState, sellingPrice: parseFloat(e.target.value) || 0 })}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ผู้จำหน่าย / ซัพพลายเออร์</label>
                    <input
                      type="text"
                      value={formState.supplier}
                      onChange={(e) => setFormState({ ...formState, supplier: e.target.value })}
                      placeholder="ชื่อบริษัทผู้จำหน่าย"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">หมายเหตุเพิ่มเติม</label>
                  <textarea
                    rows={2}
                    value={formState.notes}
                    onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="shrink-0 flex items-center justify-end gap-3 px-6 py-4 border-t border-zinc-800 bg-zinc-950/60">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 rounded-xl cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-md shadow-emerald-900/30 cursor-pointer"
                >
                  {editingPart ? 'บันทึกการแก้ไขอะไหล่' : 'บันทึกเพิ่มเข้าคลัง'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
