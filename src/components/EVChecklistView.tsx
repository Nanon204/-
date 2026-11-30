import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Plus,
  Car,
  User,
  Calendar,
  FileCheck,
  Zap,
  Printer,
  Eye,
  X,
  Edit2,
  Trash2,
  Sliders,
  Fuel,
  BatteryCharging,
} from 'lucide-react';
import {
  EVChecklistInspection,
  Vehicle,
  User as AppUser,
  ModulePermissions,
  InspectionStandardItem,
  VehiclePowertrainType,
  OrganizationSettings,
  CarBrandItem,
} from '../types';
import {
  normalizePlate,
  hasPermission,
  getBrandSupportedPowertrains,
  findMatchingCarBrand,
  getModelsForBrand,
} from '../utils/evServiceLogic';

interface EVChecklistViewProps {
  checklists: EVChecklistInspection[];
  vehicles: Vehicle[];
  onSaveChecklist: (checklist: EVChecklistInspection) => void;
  currentUser: AppUser;
  permissionsMatrix: ModulePermissions[];
  prefilledVehicle?: Vehicle | null;
  inspectionStandards?: InspectionStandardItem[];
  onSaveInspectionStandards?: (items: InspectionStandardItem[]) => void;
  settings?: OrganizationSettings;
  supportedBrands?: CarBrandItem[];
  autoOpenModalNonce?: number | null;
  onConsumeAutoOpenModal?: () => void;
}

type InspectionItem = EVChecklistInspection['items'][number];

const POWERTRAIN_LABELS: Record<VehiclePowertrainType, string> = {
  ICE: 'รถน้ำมัน',
  HYBRID: 'รถไฮบริด',
  EV: 'รถไฟฟ้า',
};

const getDefaultRecommendation = (type: VehiclePowertrainType) => {
  switch (type) {
    case 'ICE':
      return 'ตรวจเช็คระบบเครื่องยนต์ น้ำมันเครื่อง ระบบหล่อเย็น เกียร์ และช่วงล่างตามเกณฑ์มาตรฐานความปลอดภัย แนะนำเข้าตรวจเช็คระยะครั้งถัดไปในอีก 6 เดือน หรือ 10,000 กม.';
    case 'HYBRID':
      return 'ตรวจเช็คระบบขับเคลื่อนไฮบริด แบตเตอรี่ Hybrid HV เครื่องยนต์สันดาป อินเวอร์เตอร์ และเบรก Regenerative ผ่านเกณฑ์มาตรฐาน แนะนำเข้าตรวจเช็คระยะครั้งถัดไปในอีก 6 เดือน หรือ 10,000 กม.';
    case 'EV':
    default:
      return 'ตรวจเช็คระบบไฟฟ้าแรงดันสูง แบตเตอรี่ และระบบหล่อเย็นผ่านเกณฑ์มาตรฐานความปลอดภัย EV สากล แนะนำเข้าตรวจเช็คระยะครั้งถัดไปในอีก 6 เดือน หรือ 10,000 กม.';
  }
};

export const EVChecklistView: React.FC<EVChecklistViewProps> = ({
  checklists,
  vehicles,
  onSaveChecklist,
  currentUser,
  permissionsMatrix,
  prefilledVehicle,
  inspectionStandards = [],
  onSaveInspectionStandards,
  settings,
  supportedBrands = [],
  autoOpenModalNonce,
  onConsumeAutoOpenModal,
}) => {
  const [selectedMainBrandId, setSelectedMainBrandId] = useState<string>('');
  const [activeTypeFilter, setActiveTypeFilter] = useState<'ALL' | VehiclePowertrainType>('ALL');
  const [selectedInspection, setSelectedInspection] = useState<EVChecklistInspection | null>(
    checklists[0] || null
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isStandardsModalOpen, setIsStandardsModalOpen] = useState(false);

  // Print Preview Modal State (supports both saved report and live draft form)
  const [previewInspection, setPreviewInspection] = useState<EVChecklistInspection | null>(null);

  // New inspection form states
  const [modalSelectedBrandId, setModalSelectedBrandId] = useState<string>('');
  const [formVehicleType, setFormVehicleType] = useState<VehiclePowertrainType>('EV');
  const [plateInput, setPlateInput] = useState('');
  const [matchedCar, setMatchedCar] = useState<Vehicle | null>(null);
  const [carBrandDisplay, setCarBrandDisplay] = useState('');
  const [carModelDisplay, setCarModelDisplay] = useState('');
  const [mileageKm, setMileageKm] = useState<number>(15000);
  const [inspectorName, setInspectorName] = useState(currentUser.name);
  const [items, setItems] = useState<InspectionItem[]>([]);
  const [recommendations, setRecommendations] = useState(getDefaultRecommendation('EV'));

  const enabledBrands = useMemo(
    () => (supportedBrands || []).filter((b) => b.enabled),
    [supportedBrands]
  );

  const selectedMainBrand = useMemo(
    () => enabledBrands.find((b) => b.id === selectedMainBrandId) || null,
    [enabledBrands, selectedMainBrandId]
  );

  const allowedMainCategories: VehiclePowertrainType[] = useMemo(() => {
    if (!selectedMainBrand) return ['ICE', 'HYBRID', 'EV'];
    return getBrandSupportedPowertrains(selectedMainBrand);
  }, [selectedMainBrand]);

  const selectedModalBrand = useMemo(
    () => enabledBrands.find((b) => b.id === modalSelectedBrandId) || null,
    [enabledBrands, modalSelectedBrandId]
  );

  const allowedModalCategories: VehiclePowertrainType[] = useMemo(() => {
    if (!selectedModalBrand) return ['ICE', 'HYBRID', 'EV'];
    return getBrandSupportedPowertrains(selectedModalBrand);
  }, [selectedModalBrand]);

  // Admin standard items state for editing
  const [standardsTabType, setStandardsTabType] = useState<VehiclePowertrainType>('ICE');
  const [editingItem, setEditingItem] = useState<InspectionStandardItem | null>(null);
  const [newItemCategory, setNewItemCategory] = useState('เครื่องยนต์และน้ำมันเครื่อง (Engine & Lubrication)');
  const [newItemName, setNewItemName] = useState('');
  const [newItemStandardValue, setNewItemStandardValue] = useState('');

  const canSave = hasPermission(currentUser.role, 'ev_checklist', 'save', permissionsMatrix);
  const isAdmin = currentUser.role === 'admin';

  // Build form items from RBAC-linked inspectionStandards by vehicleType
  const initializeItemsFromStandards = (targetType: VehiclePowertrainType): InspectionItem[] => {
    const matchedStandards = (inspectionStandards || []).filter(
      (std) => (std.vehicleType || 'EV') === targetType
    );

    if (matchedStandards.length > 0) {
      return matchedStandards.map((std) => ({
        category: std.category,
        name: std.name,
        status: 'pass' as const,
        value: std.standardValue || 'ปกติ',
        note: 'ผ่านเกณฑ์มาตรฐานการตรวจสอบ',
      }));
    }

    if (targetType === 'ICE') {
      return [
        { category: 'เครื่องยนต์และน้ำมันเครื่อง', name: 'ตรวจเช็คระดับและคุณภาพน้ำมันเครื่อง / ไส้กรอง', status: 'pass', value: 'ปกติ', note: 'ระดับมาตรฐาน' },
        { category: 'ระบบหล่อเย็นและเกียร์', name: 'ตรวจระดับน้ำยาหล่อเย็นและน้ำมันเกียร์', status: 'pass', value: 'ปกติ', note: 'ไม่มีรอยซึม' },
        { category: 'ระบบเบรกและช่วงล่าง', name: 'ตรวจสอบความหนาผ้าเบรกและช่วงล่าง', status: 'pass', value: '> 4.5 มม.', note: 'สภาพดี' },
      ];
    }
    if (targetType === 'HYBRID') {
      return [
        { category: 'ระบบขับเคลื่อนไฮบริด (Hybrid HV)', name: 'ตรวจสุขภาพแบตเตอรี่ Hybrid (HV Battery SOH)', status: 'pass', value: '96%', note: 'สมดุลเซลล์ปกติ' },
        { category: 'เครื่องยนต์สันดาปและ e-CVT', name: 'ตรวจน้ำมันเครื่องและน้ำมันเกียร์ e-CVT', status: 'pass', value: 'ปกติ', note: 'ใส ไม่ขุ่น' },
        { category: 'ระบบเบรก Regenerative', name: 'ทดสอบระบบเบรกไฟฟ้าและชาร์จไฟกลับ', status: 'pass', value: 'ปกติ', note: 'ทำงานสมบูรณ์' },
      ];
    }
    return [
      { category: 'ระบบไฟฟ้าแรงดันสูง (High Voltage)', name: 'ตรวจสอบฉนวนหุ้มสายไฟสีส้ม (HV Cable Insulation > 500 MΩ)', status: 'pass', value: '620 MΩ', note: 'ฉนวนสมบูรณ์' },
      { category: 'แบตเตอรี่ขับเคลื่อน (Traction Battery)', name: 'ตรวจสุขภาพแบตเตอรี่ SOH และเคสใต้ท้องรถ', status: 'pass', value: '98%', note: 'ไม่มีรอยบุบ' },
      { category: 'ระบบหล่อเย็น (Thermal Management)', name: 'ระดับและคุณภาพน้ำยาหล่อเย็นแบตเตอรี่', status: 'pass', value: 'pH 8.1', note: 'ระดับปกติ' },
    ];
  };

  const handleSwitchFormVehicleType = (newType: VehiclePowertrainType) => {
    setFormVehicleType(newType);
    setItems(initializeItemsFromStandards(newType));
    setRecommendations(getDefaultRecommendation(newType));
  };

  const handleMainBrandChange = (brandId: string) => {
    setSelectedMainBrandId(brandId);
    if (!brandId) {
      setActiveTypeFilter('ALL');
      return;
    }
    const brandObj = enabledBrands.find((b) => b.id === brandId);
    if (brandObj) {
      const allowed = getBrandSupportedPowertrains(brandObj);
      if (activeTypeFilter === 'ALL' || !allowed.includes(activeTypeFilter)) {
        setActiveTypeFilter(allowed[0]);
      }
    }
  };

  const handleModalBrandChange = (brandId: string) => {
    setModalSelectedBrandId(brandId);
    const brandObj = enabledBrands.find((b) => b.id === brandId);
    if (brandObj && !matchedCar) {
      setCarBrandDisplay(brandObj.name);
    } else if (!brandId && !matchedCar) {
      setCarBrandDisplay('');
    }
    const allowed: VehiclePowertrainType[] = brandObj
      ? getBrandSupportedPowertrains(brandObj)
      : ['ICE', 'HYBRID', 'EV'];
    if (!allowed.includes(formVehicleType)) {
      handleSwitchFormVehicleType(allowed[0]);
    }
  };

  const handleOpenNewModal = (presetType?: VehiclePowertrainType) => {
    const inheritBrand = selectedMainBrand;
    const allowed: VehiclePowertrainType[] = inheritBrand
      ? getBrandSupportedPowertrains(inheritBrand)
      : ['ICE', 'HYBRID', 'EV'];
    const candidateType: VehiclePowertrainType =
      presetType || (activeTypeFilter !== 'ALL' ? activeTypeFilter : allowed[0]);
    const initialType: VehiclePowertrainType = allowed.includes(candidateType)
      ? candidateType
      : allowed[0];

    setModalSelectedBrandId(inheritBrand ? inheritBrand.id : '');
    setFormVehicleType(initialType);
    setItems(initializeItemsFromStandards(initialType));
    setRecommendations(getDefaultRecommendation(initialType));
    setPlateInput('');
    setMatchedCar(null);
    setCarBrandDisplay(inheritBrand ? inheritBrand.name : '');
    setCarModelDisplay('');
    setMileageKm(15000);
    setIsModalOpen(true);
  };

  // Prefilled vehicle support
  React.useEffect(() => {
    if (prefilledVehicle) {
      setPlateInput(prefilledVehicle.licensePlate);
      setMatchedCar(prefilledVehicle);
      setCarBrandDisplay(prefilledVehicle.brand || '');
      setCarModelDisplay(prefilledVehicle.model || '');
      setMileageKm(prefilledVehicle.currentMileageKm);
      const matchedBrand = findMatchingCarBrand(prefilledVehicle.brand, enabledBrands);
      const allowed: VehiclePowertrainType[] = matchedBrand
        ? getBrandSupportedPowertrains(matchedBrand)
        : ['ICE', 'HYBRID', 'EV'];
      const targetType: VehiclePowertrainType = allowed.includes('EV') ? 'EV' : allowed[0];
      setModalSelectedBrandId(matchedBrand ? matchedBrand.id : '');
      setFormVehicleType(targetType);
      setItems(initializeItemsFromStandards(targetType));
      setRecommendations(getDefaultRecommendation(targetType));
      setIsModalOpen(true);
    }
  }, [prefilledVehicle]);

  React.useEffect(() => {
    if (autoOpenModalNonce) {
      handleOpenNewModal();
      if (onConsumeAutoOpenModal) onConsumeAutoOpenModal();
    }
  }, [autoOpenModalNonce]);

  const handlePlateChange = (val: string) => {
    setPlateInput(val);
    const norm = normalizePlate(val);
    const found = norm
      ? vehicles.find((v) => normalizePlate(v.licensePlate) === norm)
      : undefined;
    if (found) {
      setMatchedCar(found);
      setCarBrandDisplay(found.brand || '');
      setCarModelDisplay(found.model || '');
      setMileageKm(found.currentMileageKm);
      const matchedBrand = findMatchingCarBrand(found.brand, enabledBrands);
      if (matchedBrand) {
        setModalSelectedBrandId(matchedBrand.id);
        const allowed = getBrandSupportedPowertrains(matchedBrand);
        if (!allowed.includes(formVehicleType)) {
          handleSwitchFormVehicleType(allowed[0]);
        }
      }
    } else {
      setMatchedCar(null);
      setCarBrandDisplay(selectedModalBrand ? selectedModalBrand.name : '');
      setCarModelDisplay('');
    }
  };

  const handleItemStatusChange = (index: number, newStatus: 'pass' | 'warn' | 'fail' | 'na') => {
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], status: newStatus };
      return copy;
    });
  };

  const handleItemValueChange = (index: number, val: string) => {
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], value: val };
      return copy;
    });
  };

  const calculateOverallStatus = () => {
    const hasFail = items.some((i) => i.status === 'fail');
    if (hasFail) return 'failed';
    const hasWarn = items.some((i) => i.status === 'warn');
    if (hasWarn) return 'warning';
    return 'passed';
  };

  const buildDraftInspection = (): EVChecklistInspection => {
    return {
      id: `draft-${Date.now()}`,
      vehicleType: formVehicleType,
      licensePlate: plateInput.trim() || 'ยังไม่ระบุทะเบียน',
      customerName: matchedCar ? matchedCar.customerName : `ลูกค้า${POWERTRAIN_LABELS[formVehicleType]}`,
      carModel: matchedCar
        ? `${matchedCar.brand} ${matchedCar.model}`
        : carBrandDisplay || carModelDisplay
        ? `${carBrandDisplay} ${carModelDisplay}`.trim()
        : selectedModalBrand
        ? `${selectedModalBrand.name} (${POWERTRAIN_LABELS[formVehicleType]})`
        : `รถยนต์${POWERTRAIN_LABELS[formVehicleType]}`,
      mileageKm: Number(mileageKm) || 0,
      inspectionDate: new Date().toISOString().split('T')[0],
      inspectorName,
      inspectorRole:
        formVehicleType === 'EV'
          ? 'Senior EV High-Voltage Specialist'
          : formVehicleType === 'HYBRID'
          ? 'Hybrid Powertrain Specialist'
          : 'Certified Automotive Technician',
      overallStatus: calculateOverallStatus(),
      items,
      recommendations,
      createdAt: new Date().toISOString(),
    };
  };

  const handleSaveInspection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plateInput.trim()) {
      alert('กรุณากรอกทะเบียนรถ');
      return;
    }

    const newInspection: EVChecklistInspection = {
      ...buildDraftInspection(),
      id: `chk-${Date.now()}`,
    };

    onSaveChecklist(newInspection);
    setSelectedInspection(newInspection);
    setIsModalOpen(false);
  };

  // Admin standard items management (inside modal)
  const handleSaveStandardItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim() || !onSaveInspectionStandards) return;

    if (editingItem) {
      const updated = inspectionStandards.map((item) =>
        item.id === editingItem.id
          ? {
              ...item,
              vehicleType: standardsTabType,
              category: newItemCategory.trim(),
              name: newItemName.trim(),
              standardValue: newItemStandardValue.trim(),
            }
          : item
      );
      onSaveInspectionStandards(updated);
      setEditingItem(null);
    } else {
      const newItem: InspectionStandardItem = {
        id: `std-${Date.now()}`,
        vehicleType: standardsTabType,
        category: newItemCategory.trim(),
        name: newItemName.trim(),
        standardValue: newItemStandardValue.trim() || 'ตามมาตรฐานผู้ผลิต',
      };
      onSaveInspectionStandards([...inspectionStandards, newItem]);
    }

    setNewItemName('');
    setNewItemStandardValue('');
  };

  const handleDeleteStandardItem = (id: string) => {
    if (!onSaveInspectionStandards) return;
    if (confirm('ยืนยันลบรายการตรวจสอบมาตรฐานนี้?')) {
      onSaveInspectionStandards(inspectionStandards.filter((i) => i.id !== id));
    }
  };

  const getStatusBadge = (st: EVChecklistInspection['overallStatus']) => {
    switch (st) {
      case 'passed':
        return { label: 'ผ่านเกณฑ์มาตรฐาน', bg: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' };
      case 'warning':
        return { label: 'เฝ้าระวัง / มีข้อแนะนำ', bg: 'bg-amber-500/15 text-amber-400 border-amber-500/30' };
      case 'failed':
        return { label: 'ไม่ผ่านเกณฑ์ความปลอดภัย', bg: 'bg-rose-500/15 text-rose-400 border-rose-500/30' };
    }
  };

  const getPowertrainIconAndStyle = (type?: VehiclePowertrainType) => {
    const resolved = type || 'EV';
    switch (resolved) {
      case 'ICE':
        return {
          label: 'รถน้ำมัน',
          icon: Fuel,
          textClass: 'text-amber-400',
          borderClass: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
        };
      case 'HYBRID':
        return {
          label: 'รถไฮบริด',
          icon: BatteryCharging,
          textClass: 'text-teal-400',
          borderClass: 'bg-teal-500/10 text-teal-300 border-teal-500/30',
        };
      case 'EV':
      default:
        return {
          label: 'รถไฟฟ้า',
          icon: Zap,
          textClass: 'text-cyan-400',
          borderClass: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
        };
    }
  };

  // Group items by category for structured 2-column display
  const groupItemsByCategory = (list: InspectionItem[]) => {
    const map = new Map<string, { item: InspectionItem; originalIndex: number }[]>();
    list.forEach((item, index) => {
      const cat = item.category || 'การตรวจเช็คทั่วไป';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push({ item, originalIndex: index });
    });
    return Array.from(map.entries());
  };

  const filteredChecklists = useMemo(() => {
    return checklists.filter((c) => {
      const vt = c.vehicleType || 'EV';
      if (selectedMainBrand) {
        const matchedBrand = findMatchingCarBrand(c.carModel, [selectedMainBrand]);
        if (!matchedBrand) {
          const matchedVeh = vehicles.find(
            (v) => normalizePlate(v.licensePlate) === normalizePlate(c.licensePlate)
          );
          if (!matchedVeh || !findMatchingCarBrand(matchedVeh.brand, [selectedMainBrand])) {
            return false;
          }
        }
        if (!allowedMainCategories.includes(vt)) return false;
      }
      if (activeTypeFilter !== 'ALL' && vt !== activeTypeFilter) return false;
      return true;
    });
  }, [checklists, activeTypeFilter, selectedMainBrand, allowedMainCategories, vehicles]);

  const selectedGrouped = useMemo(() => {
    if (!selectedInspection) return [];
    const map = new Map<string, InspectionItem[]>();
    selectedInspection.items.forEach((item) => {
      const cat = item.category || 'การตรวจเช็คทั่วไป';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(item);
    });
    return Array.from(map.entries());
  }, [selectedInspection]);

  const previewGrouped = useMemo(() => {
    if (!previewInspection) return [];
    const map = new Map<string, InspectionItem[]>();
    previewInspection.items.forEach((item) => {
      const cat = item.category || 'การตรวจเช็คทั่วไป';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(item);
    });
    return Array.from(map.entries());
  }, [previewInspection]);

  const handleOpenPreviewAndPrint = (inspection: EVChecklistInspection, autoPrint = false) => {
    setPreviewInspection(inspection);
    if (autoPrint) {
      setTimeout(() => {
        window.print();
      }, 200);
    }
  };

  const filteredModalStandards = useMemo(() => {
    return inspectionStandards.filter((s) => (s.vehicleType || 'EV') === standardsTabType);
  }, [inspectionStandards, standardsTabType]);

  return (
    <div className="space-y-6">
      {/* Main Interactive Screen Wrapper (hidden during print when preview modal is open) */}
      <div className={`space-y-6 ${previewInspection ? 'no-print' : ''}`}>
        {/* Title Bar */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-zinc-100">
                บันทึกการตรวจสอบเช็คมาตรฐานรถยนต์
              </h2>
              <p className="text-xs text-zinc-400">
                รองรับการสลับตรวจเช็คมาตรฐาน รถน้ำมัน · รถไฮบริด · รถไฟฟ้า พร้อมตัวอย่างก่อนพิมพ์และสั่งพิมพ์ใบรับรอง A4
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Supported Car Brand Selector (Linked from Supported Car Brands RBAC) */}
            <div className="flex items-center gap-1.5 bg-zinc-950 px-3 py-1.5 rounded-xl border border-zinc-800 text-xs">
              <Car className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <select
                value={selectedMainBrandId}
                onChange={(e) => handleMainBrandChange(e.target.value)}
                aria-label="เลือกยี่ห้อรถที่เปิดให้บริการ"
                className="bg-transparent text-zinc-100 text-xs font-medium focus:outline-none cursor-pointer pr-1"
              >
                <option value="" className="bg-zinc-900 text-zinc-100">
                  ทุกยี่ห้อรถ (แสดงทุกหมวดหมู่)
                </option>
                {enabledBrands.map((b) => (
                  <option key={b.id} value={b.id} className="bg-zinc-900 text-zinc-100">
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Powertrain Switcher Buttons (Filtered by selected Supported Car Brand) */}
            <div className="flex flex-wrap items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs gap-1">
              {!selectedMainBrand && (
                <button
                  type="button"
                  onClick={() => setActiveTypeFilter('ALL')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTypeFilter === 'ALL'
                      ? 'bg-zinc-800 text-zinc-100 font-bold shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  ทั้งหมด ({checklists.length})
                </button>
              )}
              {allowedMainCategories.includes('ICE') && (
                <button
                  type="button"
                  onClick={() => setActiveTypeFilter('ICE')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTypeFilter === 'ICE'
                      ? 'bg-amber-600 text-white font-bold shadow-sm'
                      : 'text-zinc-400 hover:text-amber-300'
                  }`}
                >
                  <Fuel className="w-3.5 h-3.5" />
                  <span>รถน้ำมัน</span>
                </button>
              )}
              {allowedMainCategories.includes('HYBRID') && (
                <button
                  type="button"
                  onClick={() => setActiveTypeFilter('HYBRID')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTypeFilter === 'HYBRID'
                      ? 'bg-teal-600 text-white font-bold shadow-sm'
                      : 'text-zinc-400 hover:text-teal-300'
                  }`}
                >
                  <BatteryCharging className="w-3.5 h-3.5" />
                  <span>รถไฮบริด</span>
                </button>
              )}
              {allowedMainCategories.includes('EV') && (
                <button
                  type="button"
                  onClick={() => setActiveTypeFilter('EV')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTypeFilter === 'EV'
                      ? 'bg-cyan-600 text-white font-bold shadow-sm'
                      : 'text-zinc-400 hover:text-cyan-300'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>รถไฟฟ้า</span>
                </button>
              )}
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setIsStandardsModalOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                <span>มาตรฐานรถยนต์ ({inspectionStandards.length})</span>
              </button>
            )}

            {canSave && (
              <button
                type="button"
                onClick={() => handleOpenNewModal()}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-900/30 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>ตรวจเช็ครถยนต์คันใหม่</span>
              </button>
            )}
          </div>
        </div>

        {/* Main Content: Left List & Right Certificate */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Previous Inspection Reports List */}
          <div className="lg:col-span-4 space-y-3">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
              <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-wider mb-3 flex items-center justify-between">
                <span>ประวัติใบรายงานตรวจสภาพ ({filteredChecklists.length})</span>
                <FileCheck className="w-4 h-4 text-emerald-400" />
              </h3>

              <div className="space-y-2 max-h-[620px] overflow-y-auto pr-1">
                {filteredChecklists.length === 0 ? (
                  <div className="p-8 text-center text-zinc-500 text-xs space-y-2">
                    <Car className="w-8 h-8 mx-auto text-zinc-700" />
                    <p>ยังไม่มีประวัติการตรวจเช็คในหมวดนี้</p>
                  </div>
                ) : (
                  filteredChecklists.map((chk) => {
                    const isSelected = selectedInspection?.id === chk.id;
                    const badge = getStatusBadge(chk.overallStatus);
                    const pInfo = getPowertrainIconAndStyle(chk.vehicleType);

                    return (
                      <div
                        key={chk.id}
                        onClick={() => setSelectedInspection(chk)}
                        className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-zinc-800/90 border-emerald-500/50 shadow-md'
                            : 'bg-zinc-950/70 border-zinc-800 hover:bg-zinc-800/50 hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-zinc-100 text-sm font-mono">
                            {chk.licensePlate}
                          </span>
                          <span className={`text-[11px] font-semibold ${pInfo.textClass}`}>
                            {pInfo.label}
                          </span>
                        </div>

                        <p className="text-xs text-zinc-300 mt-1 font-medium">{chk.carModel}</p>

                        <div className="flex items-center justify-between text-[11px] text-zinc-400 mt-2 pt-2 border-t border-zinc-800/70">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-zinc-500" />
                            {chk.inspectionDate}
                          </span>
                          <span className="font-mono tabular-nums text-zinc-300">
                            {chk.mileageKm.toLocaleString()} กม. ·{' '}
                            <span className={chk.overallStatus === 'passed' ? 'text-emerald-400' : chk.overallStatus === 'warning' ? 'text-amber-400' : 'text-rose-400'}>
                              {badge.label}
                            </span>
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Right: Selected Inspection Certificate Detail View */}
          <div className="lg:col-span-8">
            {selectedInspection ? (
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-6">
                {/* Certificate Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-800">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-zinc-400 mb-1">
                      <span className={getPowertrainIconAndStyle(selectedInspection.vehicleType).textClass + ' font-semibold'}>
                        {getPowertrainIconAndStyle(selectedInspection.vehicleType).label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>ใบรับรองมาตรฐานการตรวจสภาพรถยนต์</span>
                    </div>
                    <h3 className="text-lg font-bold text-zinc-100">
                      บันทึกการตรวจสอบเช็คมาตรฐานรถยนต์: {selectedInspection.licensePlate}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {selectedInspection.carModel} · เจ้าของ: {selectedInspection.customerName} · เลขไมล์{' '}
                      <span className="font-mono tabular-nums">{selectedInspection.mileageKm.toLocaleString()}</span> กม.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${getStatusBadge(selectedInspection.overallStatus).bg}`}>
                      {getStatusBadge(selectedInspection.overallStatus).label}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleOpenPreviewAndPrint(selectedInspection, false)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5 text-cyan-400" />
                      <span>ตัวอย่างก่อนพิมพ์</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenPreviewAndPrint(selectedInspection, true)}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-900/30 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      title="สั่งพิมพ์ใบรับรองมาตรฐานรถยนต์ (A4)"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>พิมพ์ (Print)</span>
                    </button>
                  </div>
                </div>

                {/* 2-Column Grouped Checklist Grid */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-zinc-300 tracking-wider flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>ผลการตรวจสอบจำแนกตามหมวดหมู่มาตรฐาน ({selectedInspection.items.length} รายการ)</span>
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {selectedGrouped.map(([catName, catItems], gIdx) => (
                      <div
                        key={gIdx}
                        className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-3.5 space-y-2.5 shadow-sm"
                      >
                        <div className="flex items-center justify-between pb-2 border-b border-zinc-800/80">
                          <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {catName}
                          </span>
                          <span className="text-[10px] text-zinc-400 font-mono tabular-nums">
                            {catItems.length} รายการ
                          </span>
                        </div>

                        <div className="space-y-2">
                          {catItems.map((item, iIdx) => (
                            <div
                              key={iIdx}
                              className="p-2 rounded-lg bg-zinc-900/60 border border-zinc-800/60 flex flex-col gap-1 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-zinc-200 font-medium leading-snug">
                                  {item.name}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 flex items-center gap-1 ${
                                    item.status === 'pass'
                                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                      : item.status === 'warn'
                                      ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                                      : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                  }`}
                                >
                                  {item.status === 'pass' && <CheckCircle2 className="w-3 h-3" />}
                                  {item.status === 'warn' && <AlertTriangle className="w-3 h-3" />}
                                  {item.status === 'fail' && <XCircle className="w-3 h-3" />}
                                  <span>{item.status === 'pass' ? 'ผ่าน' : item.status === 'warn' ? 'เฝ้าระวัง' : 'ไม่ผ่าน'}</span>
                                </span>
                              </div>

                              <div className="flex items-center justify-between text-[11px] pt-1">
                                {item.value && (
                                  <span className="text-cyan-300 font-mono font-medium">
                                    ค่าตรวจ: {item.value}
                                  </span>
                                )}
                                {item.note && (
                                  <span className="text-zinc-400 text-[10px] truncate max-w-[200px]">
                                    {item.note}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Inspector Sign-off & Recommendations */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 text-xs">
                  <div>
                    <span className="text-zinc-400 text-[11px] block font-semibold">ข้อแนะนำสำหรับผู้ขับขี่</span>
                    <p className="text-zinc-200 mt-1 leading-relaxed">
                      {selectedInspection.recommendations || 'ไม่มีข้อแนะนำเพิ่มเติม'}
                    </p>
                  </div>
                  <div className="sm:border-l sm:border-zinc-800 sm:pl-4">
                    <span className="text-zinc-400 text-[11px] block font-semibold">ผู้ตรวจสอบที่ได้รับใบรับรอง (Inspector)</span>
                    <div className="font-bold text-zinc-100 mt-1 flex items-center gap-2">
                      <User className="w-4 h-4 text-emerald-400" />
                      <span>{selectedInspection.inspectorName}</span>
                    </div>
                    <div className="text-[11px] text-teal-400 mt-0.5">
                      {selectedInspection.inspectorRole}
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-1">
                      ตรวจเมื่อ: {selectedInspection.inspectionDate}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-12 text-center text-zinc-500">
                <ShieldCheck className="w-12 h-12 mx-auto text-zinc-700 mb-3" />
                <p className="text-sm font-medium text-zinc-400">กรุณาเลือกรายการตรวจสภาพจากรายการด้านซ้าย</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: New Checklist Inspection Form (Switchable: รถน้ำมัน / รถไฮบริด / รถไฟฟ้า + Internal Scrollbar + Print Preview) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4 no-print">
          <div className="w-full max-w-5xl max-h-[90vh] flex flex-col bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in">
            <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 border-b border-zinc-800 bg-zinc-950/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">
                    บันทึกการตรวจสอบเช็คมาตรฐานรถยนต์
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    โหมดปัจจุบัน: <span className="text-emerald-400 font-semibold">{POWERTRAIN_LABELS[formVehicleType]}</span> · โครงสร้าง 2 คอลัมน์ ({items.length} รายการ)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Dynamic Powertrain Switcher Buttons inside Modal (Filtered by Supported Car Brand) */}
                <div className="flex flex-wrap items-center bg-zinc-900 p-1 rounded-xl border border-zinc-700 text-xs gap-1">
                  {allowedModalCategories.includes('ICE') && (
                    <button
                      type="button"
                      onClick={() => handleSwitchFormVehicleType('ICE')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        formVehicleType === 'ICE'
                          ? 'bg-amber-600 text-white shadow-sm'
                          : 'text-zinc-400 hover:text-amber-300'
                      }`}
                    >
                      <Fuel className="w-3.5 h-3.5" />
                      <span>รถน้ำมัน</span>
                    </button>
                  )}
                  {allowedModalCategories.includes('HYBRID') && (
                    <button
                      type="button"
                      onClick={() => handleSwitchFormVehicleType('HYBRID')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        formVehicleType === 'HYBRID'
                          ? 'bg-teal-600 text-white shadow-sm'
                          : 'text-zinc-400 hover:text-teal-300'
                      }`}
                    >
                      <BatteryCharging className="w-3.5 h-3.5" />
                      <span>รถไฮบริด</span>
                    </button>
                  )}
                  {allowedModalCategories.includes('EV') && (
                    <button
                      type="button"
                      onClick={() => handleSwitchFormVehicleType('EV')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        formVehicleType === 'EV'
                          ? 'bg-cyan-600 text-white shadow-sm'
                          : 'text-zinc-400 hover:text-cyan-300'
                      }`}
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>รถไฟฟ้า</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveInspection} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Brand, Vehicle & Plate Keying */}
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-300 mb-1">
                        คีย์ทะเบียนรถยนต์ *
                      </label>
                      <input
                        type="text"
                        value={plateInput}
                        onChange={(e) => handlePlateChange(e.target.value)}
                        placeholder="เช่น 1กก 9999"
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs font-bold uppercase focus:outline-none focus:border-emerald-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-300 mb-1">
                        ยี่ห้อรถยนต์ (แสดงอัตโนมัติตามทะเบียน)
                      </label>
                      <input
                        type="text"
                        value={carBrandDisplay}
                        onChange={(e) => setCarBrandDisplay(e.target.value)}
                        readOnly={!!matchedCar}
                        placeholder="ระบุทะเบียนเพื่อดึงยี่ห้ออัตโนมัติ"
                        className={`w-full px-3 py-2 rounded-xl text-xs font-semibold focus:outline-none ${
                          matchedCar
                            ? 'bg-emerald-950/30 border border-emerald-500/40 text-emerald-300'
                            : 'bg-zinc-950 border border-zinc-750 text-zinc-100 focus:border-emerald-500'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-300 mb-1">
                        รุ่นรถยนต์ (แสดงอัตโนมัติตามทะเบียน)
                      </label>
                      <input
                        type="text"
                        list="checklist-brand-models"
                        value={carModelDisplay}
                        onChange={(e) => setCarModelDisplay(e.target.value)}
                        readOnly={!!matchedCar}
                        placeholder="ระบุทะเบียนหรือเลือกรุ่นรถ"
                        className={`w-full px-3 py-2 rounded-xl text-xs font-semibold focus:outline-none ${
                          matchedCar
                            ? 'bg-emerald-950/30 border border-emerald-500/40 text-emerald-300'
                            : 'bg-zinc-950 border border-zinc-750 text-zinc-100 focus:border-emerald-500'
                        }`}
                      />
                      <datalist id="checklist-brand-models">
                        {getModelsForBrand(
                          supportedBrands,
                          carBrandDisplay || selectedModalBrand?.name || '',
                          formVehicleType,
                          { allowDisabledBrand: true }
                        ).map((m) => (
                          <option key={m.id} value={m.name}>
                            {m.name} ({m.yearFrom}–{m.yearTo})
                          </option>
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {matchedCar && (
                    <div className="px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>
                          พบข้อมูลรถในฐานข้อมูล: ยี่ห้อ {matchedCar.brand} · รุ่น {matchedCar.model}
                        </span>
                      </div>
                      <span className="text-[11px] text-zinc-300">
                        เจ้าของ: {matchedCar.customerName} · {matchedCar.phone}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-300 mb-1">
                        ยี่ห้อรถที่เปิดให้บริการ
                      </label>
                      <select
                        value={modalSelectedBrandId}
                        onChange={(e) => handleModalBrandChange(e.target.value)}
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer"
                      >
                        <option value="">-- แสดงทุกหมวดหมู่ --</option>
                        {enabledBrands.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                      {selectedModalBrand && (
                        <span className="text-[10px] text-cyan-400 mt-1 block">
                          หมวดหมู่ที่รองรับ: {allowedModalCategories.map((t) => POWERTRAIN_LABELS[t]).join(', ')}
                        </span>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        เลขไมล์ ณ วันตรวจ (กม.)
                      </label>
                      <input
                        type="number"
                        value={mileageKm}
                        onChange={(e) => setMileageKm(parseInt(e.target.value) || 0)}
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1">
                        ชื่อช่างผู้ตรวจเช็ค
                      </label>
                      <input
                        type="text"
                        value={inspectorName}
                        onChange={(e) => setInspectorName(e.target.value)}
                        className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* 2-column vertical grid grouped by categories */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-zinc-200">
                      รายการตรวจเช็คมาตรฐาน ({POWERTRAIN_LABELS[formVehicleType]}):
                    </label>
                    <span className="text-[11px] text-emerald-400">
                      รวมทั้งสิ้น {items.length} รายการ (เชื่อมโยงจาก RBAC มาตรฐานรถยนต์)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {groupItemsByCategory(items).map(([catName, catItems], gIdx) => (
                      <div
                        key={gIdx}
                        className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3"
                      >
                        <div className="text-xs font-bold text-cyan-400 pb-2 border-b border-zinc-800 flex items-center justify-between">
                          <span>{catName}</span>
                          <span className="text-[10px] text-zinc-400 font-mono">{catItems.length} ข้อ</span>
                        </div>

                        <div className="space-y-3">
                          {catItems.map(({ item, originalIndex }) => (
                            <div
                              key={originalIndex}
                              className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 space-y-2 text-xs"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <span className="text-zinc-200 font-medium leading-tight">
                                  {item.name}
                                </span>
                                {/* Status Radio Buttons */}
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleItemStatusChange(originalIndex, 'pass')}
                                    className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer transition-all ${
                                      item.status === 'pass'
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                                    }`}
                                  >
                                    ✓ ผ่าน
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleItemStatusChange(originalIndex, 'warn')}
                                    className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer transition-all ${
                                      item.status === 'warn'
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                                    }`}
                                  >
                                    ! เฝ้าระวัง
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleItemStatusChange(originalIndex, 'fail')}
                                    className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer transition-all ${
                                      item.status === 'fail'
                                        ? 'bg-rose-600 text-white'
                                        : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                                    }`}
                                  >
                                    ✕ ตก
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-2 text-xs">
                                <input
                                  type="text"
                                  value={item.value || ''}
                                  onChange={(e) => handleItemValueChange(originalIndex, e.target.value)}
                                  placeholder="ค่าที่วัดได้"
                                  className="px-2 py-1 bg-zinc-950 border border-zinc-750 rounded-lg text-[11px] text-zinc-200 focus:outline-none focus:border-emerald-500"
                                />
                                <input
                                  type="text"
                                  value={item.note || ''}
                                  onChange={(e) => {
                                    const noteVal = e.target.value;
                                    setItems((prev) => {
                                      const c = [...prev];
                                      c[originalIndex] = { ...c[originalIndex], note: noteVal };
                                      return c;
                                    });
                                  }}
                                  placeholder="หมายเหตุ / สภาพ..."
                                  className="px-2 py-1 bg-zinc-950 border border-zinc-750 rounded-lg text-[11px] text-zinc-200 focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recommendations */}
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    ข้อเสนอแนะและสรุปผลตรวจเช็ค
                  </label>
                  <textarea
                    rows={2}
                    value={recommendations}
                    onChange={(e) => setRecommendations(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Submit + Print Preview Buttons */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-zinc-800 bg-zinc-950/60">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenPreviewAndPrint(buildDraftInspection(), false)}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-200 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-xl transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-cyan-400" />
                    <span>ตัวอย่างก่อนพิมพ์</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenPreviewAndPrint(buildDraftInspection(), true)}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-200 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-xl transition-colors cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-emerald-400" />
                    <span>พิมพ์</span>
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 rounded-xl transition-colors cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-md shadow-emerald-900/30 transition-all cursor-pointer"
                  >
                    บันทึกใบตรวจเช็คมาตรฐาน
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Print Preview & Print A4 */}
      {previewInspection && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/90 backdrop-blur-sm p-4 overflow-y-auto print-modal-root">
          <div className="w-full max-w-4xl bg-white text-zinc-900 rounded-2xl shadow-2xl overflow-hidden my-6 print-modal-sheet">
            {/* Modal Action Bar (Hidden when printing) */}
            <div className="flex items-center justify-between px-6 py-4 bg-zinc-900 text-zinc-100 border-b border-zinc-800 no-print">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-cyan-400" />
                <span className="text-sm font-bold">
                  ตัวอย่างก่อนพิมพ์ (Print Preview A4) - {previewInspection.licensePlate}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-md cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>สั่งพิมพ์เอกสาร (Print)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInspection(null)}
                  className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* A4 Printable Document Body */}
            <div className="p-8 space-y-5 max-h-[80vh] overflow-y-auto bg-white text-zinc-900 text-xs print-reset-scroll">
              {/* Organization & Document Header */}
              <div className="flex items-start justify-between border-b-2 border-zinc-800 pb-4">
                <div className="flex items-center gap-3.5">
                  {settings?.logoUrl ? (
                    <img src={settings.logoUrl} alt="Logo" className="w-14 h-14 object-contain" />
                  ) : (
                    <div className="w-12 h-12 rounded-xl border border-zinc-300 flex items-center justify-center bg-zinc-50">
                      <ShieldCheck className="w-7 h-7 text-emerald-700" />
                    </div>
                  )}
                  <div>
                    <h2 className="text-base font-bold text-zinc-900">
                      {settings?.name || 'EV PRO Care Center Thailand'}
                    </h2>
                    {settings?.branch && (
                      <p className="text-[11px] text-zinc-700 font-medium">{settings.branch}</p>
                    )}
                    <p className="text-[11px] text-zinc-500">
                      {settings?.address || ''} {settings?.phone ? `· โทร: ${settings.phone}` : ''}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-sm font-bold text-zinc-900">
                    ใบรับรองผลการตรวจสอบเช็คมาตรฐานรถยนต์
                  </div>
                  <div className="text-xs font-semibold text-emerald-700 mt-0.5">
                    ประเภท: {POWERTRAIN_LABELS[previewInspection.vehicleType || 'EV']}
                  </div>
                  <div className="text-[11px] text-zinc-500 font-mono mt-0.5">
                    วันที่ตรวจ: {previewInspection.inspectionDate}
                  </div>
                </div>
              </div>

              {/* Vehicle & Owner Info Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-lg border border-zinc-300 bg-zinc-50">
                <div>
                  <span className="text-[10px] text-zinc-500 block">ทะเบียนรถยนต์</span>
                  <span className="font-bold text-sm font-mono text-zinc-900">
                    {previewInspection.licensePlate}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 block">ยี่ห้อ / รุ่นรถยนต์</span>
                  <span className="font-semibold text-zinc-900">{previewInspection.carModel}</span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 block">ชื่อเจ้าของรถ / ลูกค้า</span>
                  <span className="font-semibold text-zinc-900">{previewInspection.customerName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 block">เลขไมล์ & ผลประเมินรวม</span>
                  <span className="font-bold font-mono tabular-nums text-zinc-900">
                    {previewInspection.mileageKm.toLocaleString()} กม. ·{' '}
                    <span
                      className={
                        previewInspection.overallStatus === 'passed'
                          ? 'text-emerald-700'
                          : previewInspection.overallStatus === 'warning'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                      }
                    >
                      {getStatusBadge(previewInspection.overallStatus).label}
                    </span>
                  </span>
                </div>
              </div>

              {/* 2-Column Category Tables */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {previewGrouped.map(([catName, catItems], gIdx) => (
                  <div key={gIdx} className="border border-zinc-300 rounded-lg overflow-hidden break-inside-avoid">
                    <div className="bg-zinc-100 px-3 py-2 border-b border-zinc-300 flex items-center justify-between font-bold text-zinc-900">
                      <span>{catName}</span>
                      <span className="text-[10px] font-mono">{catItems.length} รายการ</span>
                    </div>
                    <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-zinc-50 border-b border-zinc-200 text-zinc-600">
                          <th className="text-left p-2 font-semibold">รายการตรวจเช็ค</th>
                          <th className="text-center p-2 font-semibold w-16">ผล</th>
                          <th className="text-left p-2 font-semibold w-24">ค่าตรวจ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200">
                        {catItems.map((item, idx) => (
                          <tr key={idx}>
                            <td className="p-2 text-zinc-800">
                              <div>{item.name}</div>
                              {item.note && (
                                <div className="text-[10px] text-zinc-500">{item.note}</div>
                              )}
                            </td>
                            <td className="p-2 text-center font-bold">
                              {item.status === 'pass' ? (
                                <span className="text-emerald-700">ผ่าน</span>
                              ) : item.status === 'warn' ? (
                                <span className="text-amber-700">เฝ้าระวัง</span>
                              ) : (
                                <span className="text-rose-700">ไม่ผ่าน</span>
                              )}
                            </td>
                            <td className="p-2 font-mono text-zinc-700">{item.value || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>

              {/* Recommendations */}
              <div className="p-3.5 rounded-lg border border-zinc-300 bg-zinc-50 space-y-1">
                <div className="font-bold text-zinc-800">ข้อเสนอแนะและสรุปผลจากช่างผู้ตรวจเช็ค:</div>
                <p className="text-zinc-700 leading-relaxed">
                  {previewInspection.recommendations || 'ไม่มีข้อแนะนำเพิ่มเติม'}
                </p>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 pt-6 text-center text-[11px] break-inside-avoid">
                <div>
                  <div className="border-b border-zinc-400 h-10 w-48 mx-auto" />
                  <div className="mt-1.5 font-bold text-zinc-900">
                    ({previewInspection.inspectorName})
                  </div>
                  <div className="text-zinc-500">ช่างผู้ตรวจเช็คมาตรฐาน</div>
                </div>
                <div>
                  <div className="border-b border-zinc-400 h-10 w-48 mx-auto" />
                  <div className="mt-1.5 font-bold text-zinc-900">
                    ({previewInspection.customerName})
                  </div>
                  <div className="text-zinc-500">เจ้าของรถ / ผู้รับทราบผลตรวจ</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Admin Manage Inspection Standards (Synced with RBAC) */}
      {isStandardsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4 overflow-y-auto no-print">
          <div className="w-full max-w-3xl bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden my-6 animate-in fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 border-b border-zinc-800 bg-zinc-950/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-500/15 text-purple-400 border border-purple-500/30">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">
                    จัดการมาตรฐานรายการตรวจเช็ครถยนต์
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    ข้อมูลเชื่อมโยงกับเมนู "มาตรฐานรถยนต์" ในหน้าต่างกำหนดสิทธิ์ (RBAC)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center bg-zinc-900 p-1 rounded-xl border border-zinc-700 text-xs">
                  {(['ICE', 'HYBRID', 'EV'] as VehiclePowertrainType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setStandardsTabType(t);
                        setEditingItem(null);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                        standardsTabType === t
                          ? t === 'ICE'
                            ? 'bg-amber-600 text-white'
                            : t === 'HYBRID'
                            ? 'bg-teal-600 text-white'
                            : 'bg-cyan-600 text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {POWERTRAIN_LABELS[t]}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsStandardsModalOpen(false);
                    setEditingItem(null);
                  }}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Add / Edit Form */}
              <form
                onSubmit={handleSaveStandardItem}
                className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3"
              >
                <h4 className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" />
                  <span>
                    {editingItem
                      ? `แก้ไขรายการมาตรฐาน (${POWERTRAIN_LABELS[standardsTabType]})`
                      : `เพิ่มรายการมาตรฐานใหม่ (${POWERTRAIN_LABELS[standardsTabType]})`}
                  </span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                      หมวดหมู่ระบบ *
                    </label>
                    <input
                      type="text"
                      value={newItemCategory}
                      onChange={(e) => setNewItemCategory(e.target.value)}
                      placeholder="เช่น เครื่องยนต์, ระบบไฮบริด, HV"
                      className="w-full px-3 py-1.5 bg-zinc-900 border border-zinc-750 rounded-lg text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                      ชื่อรายการตรวจเช็ค *
                    </label>
                    <input
                      type="text"
                      value={newItemName}
                      onChange={(e) => setNewItemName(e.target.value)}
                      placeholder="เช่น ตรวจน้ำมันเครื่อง, วัดค่าฉนวน"
                      className="w-full px-3 py-1.5 bg-zinc-900 border border-zinc-750 rounded-lg text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                      ค่ามาตรฐานที่กำหนด
                    </label>
                    <input
                      type="text"
                      value={newItemStandardValue}
                      onChange={(e) => setNewItemStandardValue(e.target.value)}
                      placeholder="เช่น > 500 MΩ, ระดับปกติ"
                      className="w-full px-3 py-1.5 bg-zinc-900 border border-zinc-750 rounded-lg text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  {editingItem && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(null);
                        setNewItemName('');
                        setNewItemStandardValue('');
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                    >
                      ยกเลิกแก้ไข
                    </button>
                  )}
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    {editingItem ? 'บันทึกการแก้ไข' : 'เพิ่มรายการ'}
                  </button>
                </div>
              </form>

              {/* Standard Items List */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-zinc-300">
                  รายการมาตรฐานหมวด "{POWERTRAIN_LABELS[standardsTabType]}" ({filteredModalStandards.length} รายการ):
                </h4>

                <div className="space-y-2">
                  {filteredModalStandards.map((std) => (
                    <div
                      key={std.id}
                      className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <span className="text-[10px] text-cyan-400 font-semibold uppercase">
                          {std.category}
                        </span>
                        <div className="text-zinc-100 font-medium">{std.name}</div>
                        {std.standardValue && (
                          <div className="text-[11px] text-zinc-400 font-mono">
                            เกณฑ์: {std.standardValue}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(std);
                            setNewItemCategory(std.category);
                            setNewItemName(std.name);
                            setNewItemStandardValue(std.standardValue || '');
                          }}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-400 hover:bg-zinc-800 transition-colors cursor-pointer"
                          title="แก้ไข"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStandardItem(std.id)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-zinc-800 transition-colors cursor-pointer"
                          title="ลบ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-zinc-800 bg-zinc-950/60 flex justify-end">
              <button
                type="button"
                onClick={() => setIsStandardsModalOpen(false)}
                className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium rounded-xl cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
