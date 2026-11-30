import React, { useState, useEffect } from 'react';
import {
  Users,
  Shield,
  CheckCircle2,
  Lock,
  Eye,
  EyeOff,
  Edit3,
  Save,
  RotateCcw,
  UserCheck,
  Phone,
  Briefcase,
  Calendar,
  Sparkles,
  Car,
  FileText,
  Trash2,
  Edit2,
  X,
  Plus,
  Check,
  Sliders,
  AlertTriangle,
  Fuel,
  BatteryCharging,
  Zap,
  Search,
} from 'lucide-react';
import {
  ModulePermissions,
  PermissionAction,
  Role,
  User as AppUser,
  CarBrandItem,
  CarBrandModelItem,
  ModuleContent,
  InspectionStandardItem,
  VehiclePowertrainType,
} from '../types';
import {
  INITIAL_MODULE_PERMISSIONS,
  INITIAL_CAR_BRANDS,
  INITIAL_MODULE_CONTENTS,
  INITIAL_INSPECTION_ITEMS,
} from '../utils/storage';
import { getBrandSupportedPowertrains } from '../utils/evServiceLogic';

interface PermissionsManagerViewProps {
  permissionsMatrix: ModulePermissions[];
  onSaveMatrix: (newMatrix: ModulePermissions[]) => void;
  currentUser: AppUser;
  allUsers: AppUser[];
  onUpdateUserRole: (userId: string, newRole: Role) => void;
  onEditUser?: (user: AppUser) => void;
  onDeleteUser?: (userId: string) => void;
  supportedBrands?: CarBrandItem[];
  onSaveSupportedBrands?: (brands: CarBrandItem[]) => void;
  moduleContents?: ModuleContent[];
  onSaveModuleContents?: (contents: ModuleContent[]) => void;
  inspectionStandards?: InspectionStandardItem[];
  onSaveInspectionStandards?: (items: InspectionStandardItem[]) => void;
}

export const PermissionsManagerView: React.FC<PermissionsManagerViewProps> = ({
  permissionsMatrix,
  onSaveMatrix,
  currentUser,
  allUsers,
  onUpdateUserRole,
  onEditUser,
  onDeleteUser,
  supportedBrands = INITIAL_CAR_BRANDS,
  onSaveSupportedBrands,
  moduleContents = INITIAL_MODULE_CONTENTS,
  onSaveModuleContents,
  inspectionStandards = INITIAL_INSPECTION_ITEMS,
  onSaveInspectionStandards,
}) => {
  const [activeTab, setActiveTab] = useState<'matrix' | 'users' | 'brands' | 'content' | 'standards'>('matrix');
  const [matrix, setMatrix] = useState<ModulePermissions[]>(permissionsMatrix);
  const [hasChanges, setHasChanges] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Vehicle Inspection Standards local state (linked to EVChecklistView)
  const [stdPowertrainTab, setStdPowertrainTab] = useState<VehiclePowertrainType>('ICE');
  const [editingStandard, setEditingStandard] = useState<InspectionStandardItem | null>(null);
  const [stdCategory, setStdCategory] = useState('เครื่องยนต์และน้ำมันเครื่อง (Engine & Lubrication)');
  const [stdName, setStdName] = useState('');
  const [stdValue, setStdValue] = useState('');

  // Brands local state
  const [brands, setBrands] = useState<CarBrandItem[]>(supportedBrands);
  const [brandFilter, setBrandFilter] = useState<'all' | 'EV' | 'ICE' | 'HYBRID'>('all');
  const [brandSearch, setBrandSearch] = useState('');
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandPowertrains, setNewBrandPowertrains] = useState<VehiclePowertrainType[]>(['EV']);

  // Brand Models & Years Modal State
  const [managingModelsBrandId, setManagingModelsBrandId] = useState<string | null>(null);
  const [newModelName, setNewModelName] = useState('');
  const [newModelPowertrain, setNewModelPowertrain] = useState<VehiclePowertrainType>('EV');
  const [newModelYearFrom, setNewModelYearFrom] = useState<number>(2020);
  const [newModelYearTo, setNewModelYearTo] = useState<number>(2026);

  useEffect(() => {
    setBrands(supportedBrands);
  }, [supportedBrands]);

  // Module content local state
  const [contents, setContents] = useState<ModuleContent[]>(moduleContents);
  const [selectedModuleContent, setSelectedModuleContent] = useState<ModuleContent>(
    moduleContents[0] || INITIAL_MODULE_CONTENTS[0]
  );

  // Edit Staff Modal State
  const [editingStaff, setEditingStaff] = useState<AppUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editPosition, setEditPosition] = useState('');
  const [editRole, setEditRole] = useState<Role>('staff');
  const [editRestrictedModules, setEditRestrictedModules] = useState<string[]>([]);

  const isAdmin = currentUser.role === 'admin';

  const togglePermission = (moduleId: string, role: Role, action: PermissionAction) => {
    if (role === 'admin' && action === 'hide') {
      alert('ไม่อนุญาตให้ปิดการมองเห็นของบัญชีผู้ดูแลระบบสูงสุด (Admin)');
      return;
    }

    setMatrix((prev) => {
      return prev.map((item) => {
        if (item.moduleId !== moduleId) return item;
        const currentActions = [...item[role]];

        if (action === 'hide') {
          if (currentActions.includes('hide')) {
            return { ...item, [role]: ['view'] };
          } else {
            return { ...item, [role]: ['hide'] };
          }
        }

        let updated: PermissionAction[] = currentActions.filter((a) => a !== 'hide');
        if (updated.includes(action)) {
          updated = updated.filter((a) => a !== action);
        } else {
          updated.push(action);
        }

        if (updated.length === 0) {
          updated = ['hide'];
        }

        return { ...item, [role]: updated };
      });
    });

    setHasChanges(true);
  };

  const handleSaveMatrix = () => {
    onSaveMatrix(matrix);
    setHasChanges(false);
    setToastMessage('บันทึกการตั้งค่าสิทธิ์พนักงานเรียบร้อยแล้ว');
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleResetToDefault = () => {
    if (confirm('คุณต้องการรีเซ็ตสิทธิ์ทุกโมดูลกลับเป็นค่าเริ่มต้นหรือไม่?')) {
      setMatrix(INITIAL_MODULE_PERMISSIONS);
      onSaveMatrix(INITIAL_MODULE_PERMISSIONS);
      setHasChanges(false);
      setToastMessage('รีเซ็ตสิทธิ์เริ่มต้นสำเร็จ');
      setTimeout(() => setToastMessage(null), 3000);
    }
  };

  // Staff Edit / Delete Handlers
  const handleOpenEditStaff = (user: AppUser) => {
    setEditingStaff(user);
    setEditName(user.name);
    setEditPhone(user.phone || '');
    setEditPosition(user.position || '');
    setEditRole(user.role);
    setEditRestrictedModules(user.restrictedModules || []);
  };

  const handleSaveStaffEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff || !onEditUser) return;

    const updated: AppUser = {
      ...editingStaff,
      name: editName.trim(),
      phone: editPhone.trim(),
      position: editPosition.trim(),
      role: editRole,
      restrictedModules: editRestrictedModules,
    };

    onEditUser(updated);
    setEditingStaff(null);
    setToastMessage(`แก้ไขข้อมูลพนักงาน "${updated.name}" เรียบร้อยแล้ว`);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleDeleteStaff = (user: AppUser) => {
    if (user.id === currentUser.id) {
      alert('ไม่อนุญาตให้ลบบัญชีของตนเองที่กำลังเข้าสู่ระบบ');
      return;
    }
    if (!onDeleteUser) return;
    if (confirm(`คุณแน่ใจหรือไม่ว่าต้องการลบบัญชีพนักงาน "${user.name}" (@${user.username})? การดำเนินการนี้ไม่สามารถย้อนกลับได้`)) {
      onDeleteUser(user.id);
      setToastMessage(`ลบบัญชีพนักงาน "${user.name}" เรียบร้อยแล้ว`);
      setTimeout(() => setToastMessage(null), 3000);
    }
  };

  // Brands Handlers
  const handleToggleBrand = (brandId: string) => {
    const updated = brands.map((b) =>
      b.id === brandId ? { ...b, enabled: !b.enabled } : b
    );
    setBrands(updated);
    if (onSaveSupportedBrands) {
      onSaveSupportedBrands(updated);
    }
  };

  const handleToggleBrandPowertrain = (
    brandId: string,
    targetType: VehiclePowertrainType
  ) => {
    const updated = brands.map((b) => {
      if (b.id !== brandId) return b;
      const current = getBrandSupportedPowertrains(b);
      const exists = current.includes(targetType);
      // Keep at least 1 category active per brand
      if (exists && current.length <= 1) return b;

      const nextList: VehiclePowertrainType[] = exists
        ? current.filter((t) => t !== targetType)
        : (['ICE', 'HYBRID', 'EV'] as VehiclePowertrainType[]).filter(
            (t) => t === targetType || current.includes(t)
          );

      const primaryCat: CarBrandItem['category'] =
        nextList.length === 1 && nextList[0] === 'EV'
          ? 'EV'
          : nextList.length === 1 && nextList[0] === 'HYBRID'
          ? 'HYBRID'
          : nextList.includes('ICE')
          ? 'ICE'
          : 'EV';

      return {
        ...b,
        category: primaryCat,
        supportedPowertrains: nextList,
      };
    });
    setBrands(updated);
    if (onSaveSupportedBrands) {
      onSaveSupportedBrands(updated);
    }
  };

  const handleToggleNewBrandPowertrain = (targetType: VehiclePowertrainType) => {
    setNewBrandPowertrains((prev) => {
      const exists = prev.includes(targetType);
      if (exists && prev.length <= 1) return prev;
      return exists
        ? prev.filter((t) => t !== targetType)
        : (['ICE', 'HYBRID', 'EV'] as VehiclePowertrainType[]).filter(
            (t) => t === targetType || prev.includes(t)
          );
    });
  };

  const handleAddBrand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBrandName.trim()) return;

    const chosen: VehiclePowertrainType[] =
      newBrandPowertrains.length > 0 ? newBrandPowertrains : ['EV'];
    const primaryCat: CarBrandItem['category'] =
      chosen.length === 1 && chosen[0] === 'EV'
        ? 'EV'
        : chosen.length === 1 && chosen[0] === 'HYBRID'
        ? 'HYBRID'
        : chosen.includes('ICE')
        ? 'ICE'
        : 'EV';

    const newBrand: CarBrandItem = {
      id: `b-${Date.now()}`,
      name: newBrandName.trim(),
      category: primaryCat,
      supportedPowertrains: chosen,
      enabled: true,
    };

    const updated = [...brands, newBrand];
    setBrands(updated);
    if (onSaveSupportedBrands) {
      onSaveSupportedBrands(updated);
    }
    setNewBrandName('');
    setToastMessage(`เพิ่มยี่ห้อ "${newBrand.name}" เรียบร้อยแล้ว`);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const managingModelsBrand = brands.find((b) => b.id === managingModelsBrandId) || null;

  const handleOpenModelsModal = (brand: CarBrandItem) => {
    const allowed = getBrandSupportedPowertrains(brand);
    setManagingModelsBrandId(brand.id);
    setNewModelName('');
    setNewModelPowertrain(allowed[0] || 'EV');
    setNewModelYearFrom(2020);
    setNewModelYearTo(2026);
  };

  const handleToggleBrandModelEnabled = (brandId: string, modelId: string) => {
    const updated = brands.map((b) => {
      if (b.id !== brandId) return b;
      return {
        ...b,
        models: (b.models || []).map((m) =>
          m.id === modelId ? { ...m, enabled: m.enabled === false } : m
        ),
      };
    });
    setBrands(updated);
    if (onSaveSupportedBrands) onSaveSupportedBrands(updated);
  };

  const handleUpdateBrandModelYears = (
    brandId: string,
    modelId: string,
    yearFrom: number,
    yearTo: number
  ) => {
    const safeFrom = Math.max(1990, Math.min(2035, yearFrom));
    const safeTo = Math.max(safeFrom, Math.min(2035, yearTo));
    const updated = brands.map((b) => {
      if (b.id !== brandId) return b;
      return {
        ...b,
        models: (b.models || []).map((m) =>
          m.id === modelId ? { ...m, yearFrom: safeFrom, yearTo: safeTo } : m
        ),
      };
    });
    setBrands(updated);
    if (onSaveSupportedBrands) onSaveSupportedBrands(updated);
  };

  const handleDeleteBrandModel = (brandId: string, modelId: string) => {
    const updated = brands.map((b) => {
      if (b.id !== brandId) return b;
      return {
        ...b,
        models: (b.models || []).filter((m) => m.id !== modelId),
      };
    });
    setBrands(updated);
    if (onSaveSupportedBrands) onSaveSupportedBrands(updated);
  };

  const handleAddBrandModel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingModelsBrand || !newModelName.trim()) return;
    const safeFrom = Math.max(1990, Math.min(2035, newModelYearFrom || 2020));
    const safeTo = Math.max(safeFrom, Math.min(2035, newModelYearTo || 2026));
    const newItem: CarBrandModelItem = {
      id: `mdl-${Date.now()}`,
      name: newModelName.trim(),
      powertrain: newModelPowertrain,
      yearFrom: safeFrom,
      yearTo: safeTo,
      enabled: true,
    };
    const updated = brands.map((b) => {
      if (b.id !== managingModelsBrand.id) return b;
      return {
        ...b,
        models: [newItem, ...(b.models || [])],
      };
    });
    setBrands(updated);
    if (onSaveSupportedBrands) onSaveSupportedBrands(updated);
    setNewModelName('');
    setToastMessage(`เพิ่มรุ่น "${newItem.name}" (${safeFrom}-${safeTo}) ในยี่ห้อ ${managingModelsBrand.name} แล้ว`);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Module Content Handlers
  const handleSaveModuleContent = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = contents.map((c) =>
      c.moduleId === selectedModuleContent.moduleId ? selectedModuleContent : c
    );
    setContents(updated);
    if (onSaveModuleContents) {
      onSaveModuleContents(updated);
    }
    setToastMessage(`บันทึกเนื้อหาโมดูล "${selectedModuleContent.moduleName}" เรียบร้อยแล้ว`);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Vehicle Standards Handlers (เชื่อมโยงหน้าต่างบันทึกการตรวจสอบเช็คมาตรฐานรถยนต์)
  const POWERTRAIN_TAB_LABELS: Record<VehiclePowertrainType, string> = {
    ICE: 'รถน้ำมัน',
    HYBRID: 'รถไฮบริด',
    EV: 'รถไฟฟ้า',
  };

  const handleSaveStandardTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stdName.trim() || !onSaveInspectionStandards) return;

    if (editingStandard) {
      const updated = inspectionStandards.map((item) =>
        item.id === editingStandard.id
          ? {
              ...item,
              vehicleType: stdPowertrainTab,
              category: stdCategory.trim() || 'การตรวจเช็คทั่วไป',
              name: stdName.trim(),
              standardValue: stdValue.trim() || 'ตามมาตรฐานผู้ผลิต',
            }
          : item
      );
      onSaveInspectionStandards(updated);
      setEditingStandard(null);
      setToastMessage(`แก้ไขหัวข้อมาตรฐาน "${stdName.trim()}" (${POWERTRAIN_TAB_LABELS[stdPowertrainTab]}) เรียบร้อยแล้ว`);
    } else {
      const newItem: InspectionStandardItem = {
        id: `std-${Date.now()}`,
        vehicleType: stdPowertrainTab,
        category: stdCategory.trim() || 'การตรวจเช็คทั่วไป',
        name: stdName.trim(),
        standardValue: stdValue.trim() || 'ตามมาตรฐานผู้ผลิต',
      };
      onSaveInspectionStandards([...inspectionStandards, newItem]);
      setToastMessage(`เพิ่มหัวข้อมาตรฐาน "${newItem.name}" (${POWERTRAIN_TAB_LABELS[stdPowertrainTab]}) เรียบร้อยแล้ว`);
    }

    setStdName('');
    setStdValue('');
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleDeleteStandardTopic = (item: InspectionStandardItem) => {
    if (!onSaveInspectionStandards) return;
    if (confirm(`ยืนยันลบหัวข้อมาตรฐาน "${item.name}"?`)) {
      onSaveInspectionStandards(inspectionStandards.filter((s) => s.id !== item.id));
      setToastMessage('ลบหัวข้อมาตรฐานรถยนต์เรียบร้อยแล้ว');
      setTimeout(() => setToastMessage(null), 3000);
    }
  };

  const roles: { key: Role; label: string; color: string }[] = [
    { key: 'admin', label: 'Admin (ผู้ดูแลระบบสูงสุด)', color: 'text-purple-400 bg-purple-500/10 border-purple-500/30' },
    { key: 'manager', label: 'Manager (หัวหน้างาน)', color: 'text-amber-400 bg-amber-500/10 border-amber-500/30' },
    { key: 'staff', label: 'Staff (ช่าง/เจ้าหน้าที่)', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' },
  ];

  return (
    <div className="space-y-6">
      {/* Title & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-zinc-800 border border-purple-500/30 text-purple-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-zinc-100">
                  ระบบกำหนดสิทธิ์การใช้งานพนักงาน (Role-Based Access Control - RBAC)
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/10 text-purple-300 border border-purple-500/20">
                  Admin สิทธิ์สูงสุด
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                กำหนดบทบาท 3 สิทธิ์ (Admin, Manager, Staff), จัดการรายชื่อพนักงาน, เลือกยี่ห้อรถที่เปิดให้บริการ และปรับแต่งเนื้อหาหน้าเว็บ
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          {/* Sub tabs navigation */}
          <div className="flex items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs flex-wrap gap-1">
            <button
              onClick={() => setActiveTab('matrix')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'matrix'
                  ? 'bg-zinc-800 text-purple-300 shadow-sm border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>เมทริกซ์สิทธิ์ 10 โมดูล</span>
            </button>
            <button
              onClick={() => setActiveTab('users')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'users'
                  ? 'bg-zinc-800 text-emerald-400 shadow-sm border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>รายชื่อพนักงาน ({allUsers.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('brands')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'brands'
                  ? 'bg-zinc-800 text-cyan-400 shadow-sm border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Car className="w-3.5 h-3.5" />
              <span>ยี่ห้อรถที่เปิดบริการ ({brands.filter((b) => b.enabled).length}/{brands.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('content')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'content'
                  ? 'bg-zinc-800 text-amber-400 shadow-sm border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>เนื้อหา & ชื่อโมดูล</span>
            </button>
            <button
              onClick={() => setActiveTab('standards')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'standards'
                  ? 'bg-zinc-800 text-emerald-300 shadow-sm border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>มาตรฐานรถยนต์ ({inspectionStandards.length})</span>
            </button>
          </div>

          {activeTab === 'matrix' && (
            <>
              <button
                onClick={handleResetToDefault}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-400 hover:text-zinc-200 bg-zinc-800 rounded-xl transition-colors cursor-pointer border border-zinc-750 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>คืนค่าเริ่มต้น</span>
              </button>

              <button
                onClick={handleSaveMatrix}
                disabled={!hasChanges}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold shadow-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  hasChanges
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-950/40'
                    : 'bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-750'
                }`}
              >
                <Save className="w-4 h-4" />
                <span>บันทึกสิทธิ์การใช้งาน</span>
              </button>
            </>
          )}
        </div>
      </div>

      {toastMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ================== TAB 1: PERMISSIONS MATRIX ================== */}
      {activeTab === 'matrix' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-zinc-300">
              <thead className="bg-zinc-950 text-zinc-400 font-semibold border-b border-zinc-800">
                <tr>
                  <th className="py-3 px-4 w-1/4">โมดูลระบบงาน</th>
                  {roles.map((r) => (
                    <th key={r.key} className="py-3 px-4 text-center w-1/4">
                      <span className={`inline-block px-2.5 py-1 rounded-full font-bold border text-[11px] ${r.color}`}>
                        {r.label}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {matrix.map((row) => (
                  <tr key={row.moduleId} className="hover:bg-zinc-850/50 transition-colors">
                    <td className="py-3 px-4 font-semibold text-zinc-200">
                      {row.moduleName}
                    </td>

                    {/* Columns for Admin, Manager, Staff */}
                    {(['admin', 'manager', 'staff'] as Role[]).map((role) => {
                      const actions = row[role];
                      const isHidden = actions.includes('hide');
                      const canView = actions.includes('view') && !isHidden;
                      const canEdit = actions.includes('edit') && !isHidden;
                      const canSave = actions.includes('save') && !isHidden;

                      return (
                        <td key={role} className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-zinc-950/80 border border-zinc-800">
                            {/* Hide Toggle */}
                            <button
                              type="button"
                              onClick={() => togglePermission(row.moduleId, role, 'hide')}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isHidden
                                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                                  : 'text-zinc-500 hover:text-zinc-300'
                              }`}
                              title={isHidden ? 'เปิดการมองเห็นโมดูล' : 'ซ่อนโมดูลนี้ (Hide)'}
                            >
                              {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>

                            {/* View */}
                            <button
                              type="button"
                              onClick={() => togglePermission(row.moduleId, role, 'view')}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors cursor-pointer ${
                                canView
                                  ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40'
                                  : 'text-zinc-600 hover:text-zinc-400'
                              }`}
                              title="สิทธิ์มองเห็นข้อมูล"
                            >
                              ดู
                            </button>

                            {/* Edit */}
                            <button
                              type="button"
                              onClick={() => togglePermission(row.moduleId, role, 'edit')}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors cursor-pointer ${
                                canEdit
                                  ? 'bg-amber-600/30 text-amber-300 border border-amber-500/40'
                                  : 'text-zinc-600 hover:text-zinc-400'
                              }`}
                              title="สิทธิ์แก้ไขข้อมูล"
                            >
                              แก้
                            </button>

                            {/* Save */}
                            <button
                              type="button"
                              onClick={() => togglePermission(row.moduleId, role, 'save')}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors cursor-pointer ${
                                canSave
                                  ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40'
                                  : 'text-zinc-600 hover:text-zinc-400'
                              }`}
                              title="สิทธิ์บันทึกข้อมูลใหม่"
                            >
                              บันทึก
                            </button>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================== TAB 2: STAFF DIRECTORY & EDIT / DELETE ================== */}
      {activeTab === 'users' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-xl space-y-4">
          <div className="p-5 bg-zinc-950/70 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-400" />
                <span>การจัดการสิทธิ์พนักงานที่ลงทะเบียน (Registered Staff Management)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Admin สามารถแก้ไขข้อมูลรายบุคคล กำหนดข้อจำกัดสิทธิ์พนักงาน และลบบัญชีพนักงานได้
              </p>
            </div>
            <span className="text-[11px] px-2.5 py-1 rounded-full bg-zinc-800 border border-zinc-700 text-zinc-300 font-medium">
              ผู้ใช้ทั้งหมด {allUsers.length} ท่าน
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-zinc-300">
              <thead className="bg-zinc-950 text-zinc-400 font-semibold border-b border-zinc-800">
                <tr>
                  <th className="py-3 px-4">ชื่อ-นามสกุล / Username</th>
                  <th className="py-3 px-4">ตำแหน่งงาน</th>
                  <th className="py-3 px-4">เบอร์โทรศัพท์</th>
                  <th className="py-3 px-4">บทบาทปัจจุบัน</th>
                  <th className="py-3 px-4">ข้อจำกัดสิทธิ์เฉพาะบุคคล</th>
                  <th className="py-3 px-4 text-right">การจัดการ (Admin เท่านั้น)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {allUsers.map((user) => {
                  const isCurrent = user.id === currentUser.id;
                  const roleBadge =
                    user.role === 'admin'
                      ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                      : user.role === 'manager'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';

                  return (
                    <tr key={user.id} className="hover:bg-zinc-850/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <div>
                          <div className="font-bold text-zinc-100 flex items-center gap-1.5">
                            <span>{user.name}</span>
                            {isCurrent && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                                คุณ
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-zinc-400">
                            @{user.username}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-zinc-300">
                        <span className="flex items-center gap-1.5">
                          <Briefcase className="w-3.5 h-3.5 text-zinc-500" />
                          <span>{user.position || 'พนักงาน'}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-zinc-300">
                        <span className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-zinc-500" />
                          <span>{user.phone || '-'}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase border ${roleBadge}`}>
                          <Shield className="w-3 h-3" />
                          <span>{user.role}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        {user.restrictedModules && user.restrictedModules.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {user.restrictedModules.map((m) => (
                              <span key={m} className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/20 text-[10px]">
                                จำกัด: {m}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-zinc-500 text-[11px]">ไม่มีข้อจำกัดพิเศษ</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        {isAdmin && (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenEditStaff(user)}
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-amber-400 border border-zinc-700 transition-colors cursor-pointer"
                              title="แก้ไขข้อมูลและสิทธิ์พนักงาน"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>แก้ไข</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteStaff(user)}
                              disabled={isCurrent}
                              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                isCurrent
                                  ? 'bg-zinc-800/50 text-zinc-600 border border-zinc-800 cursor-not-allowed'
                                  : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30'
                              }`}
                              title={isCurrent ? 'ไม่อนุญาตให้ลบบัญชีตนเอง' : 'ลบบัญชีพนักงาน'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>ลบ</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================== TAB 3: SUPPORTED CAR BRANDS (EV + ICE + HYBRID) ================== */}
      {activeTab === 'brands' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <Car className="w-4 h-4 text-cyan-400" />
                <span>กำหนดและจัดการยี่ห้อรถที่เปิดให้บริการ (Supported Car Brands)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                ติ๊กเลือกยี่ห้อรถที่เปิดให้บริการ พร้อมกำหนดหมวดหมู่ (รถน้ำมัน, รถไฮบริด, รถไฟฟ้า) เพื่อเชื่อมโยงแสดงผลในโมดูลบันทึกการตรวจสอบเช็คมาตรฐานรถยนต์โดยอัตโนมัติ
              </p>
            </div>

            <div className="flex flex-wrap items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs gap-1">
              <button
                type="button"
                onClick={() => setBrandFilter('all')}
                className={`px-3 py-1 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap ${
                  brandFilter === 'all' ? 'bg-zinc-800 text-zinc-100 font-bold' : 'text-zinc-400'
                }`}
              >
                ทั้งหมด ({brands.length})
              </button>
              <button
                type="button"
                onClick={() => setBrandFilter('ICE')}
                className={`px-3 py-1 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap ${
                  brandFilter === 'ICE' ? 'bg-amber-600/30 text-amber-300 font-bold' : 'text-zinc-400'
                }`}
              >
                รถน้ำมัน
              </button>
              <button
                type="button"
                onClick={() => setBrandFilter('HYBRID')}
                className={`px-3 py-1 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap ${
                  brandFilter === 'HYBRID' ? 'bg-teal-600/30 text-teal-300 font-bold' : 'text-zinc-400'
                }`}
              >
                รถไฮบริด
              </button>
              <button
                type="button"
                onClick={() => setBrandFilter('EV')}
                className={`px-3 py-1 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap ${
                  brandFilter === 'EV' ? 'bg-cyan-600/30 text-cyan-300 font-bold' : 'text-zinc-400'
                }`}
              >
                รถไฟฟ้า
              </button>
            </div>
          </div>

          {/* Add New Brand Form & Search */}
          <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={brandSearch}
                onChange={(e) => setBrandSearch(e.target.value)}
                placeholder="ค้นหายี่ห้อ หรือชื่อรุ่นรถในท้องตลาด..."
                className="w-full pl-9 pr-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-cyan-500"
              />
            </div>

            {isAdmin && (
              <form onSubmit={handleAddBrand} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-bold text-zinc-300 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-emerald-400" />
                  <span>เพิ่มยี่ห้อใหม่:</span>
                </span>
                <input
                  type="text"
                  value={newBrandName}
                  onChange={(e) => setNewBrandName(e.target.value)}
                  placeholder="เช่น Zeekr, Changan"
                  className="px-3 py-1.5 bg-zinc-900 border border-zinc-750 rounded-lg text-xs text-zinc-100 focus:outline-none focus:border-cyan-500"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['ICE', 'HYBRID', 'EV'] as VehiclePowertrainType[]).map((pt) => {
                    const active = newBrandPowertrains.includes(pt);
                    const label = pt === 'ICE' ? 'รถน้ำมัน' : pt === 'HYBRID' ? 'รถไฮบริด' : 'รถไฟฟ้า';
                    const activeCls =
                      pt === 'ICE'
                        ? 'bg-amber-600 text-white border-amber-500'
                        : pt === 'HYBRID'
                        ? 'bg-teal-600 text-white border-teal-500'
                        : 'bg-cyan-600 text-white border-cyan-500';
                    return (
                      <button
                        key={pt}
                        type="button"
                        onClick={() => handleToggleNewBrandPowertrain(pt)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? activeCls
                            : 'bg-zinc-900 text-zinc-400 border-zinc-700 hover:text-zinc-200'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  เพิ่มยี่ห้อ
                </button>
              </form>
            )}
          </div>

          {/* Brands Checklist Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {brands
              .filter((b) => {
                const matchesPowertrain =
                  brandFilter === 'all' || getBrandSupportedPowertrains(b).includes(brandFilter);
                if (!matchesPowertrain) return false;
                const q = brandSearch.trim().toLowerCase();
                if (!q) return true;
                const modelsHay = (b.models || []).map((m) => m.name).join(' ').toLowerCase();
                return b.name.toLowerCase().includes(q) || modelsHay.includes(q);
              })
              .map((brand) => {
                const brandTypes = getBrandSupportedPowertrains(brand);
                const models = brand.models || [];
                const activeModelsCount = models.filter((m) => m.enabled !== false).length;
                const minYear = models.length > 0 ? Math.min(...models.map((m) => m.yearFrom)) : null;
                const maxYear = models.length > 0 ? Math.max(...models.map((m) => m.yearTo)) : null;
                return (
                  <div
                    key={brand.id}
                    className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 transition-all ${
                      brand.enabled
                        ? 'bg-zinc-950 border-cyan-500/50 shadow-sm'
                        : 'bg-zinc-950/40 border-zinc-850 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={brand.enabled}
                          onChange={() => handleToggleBrand(brand.id)}
                          className="w-4 h-4 rounded text-cyan-600 focus:ring-cyan-500 bg-zinc-900 border-zinc-700 shrink-0"
                        />
                        <span className="text-xs font-bold text-zinc-200 truncate">
                          {brand.name}
                        </span>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                          brand.enabled
                            ? 'bg-cyan-500/15 text-cyan-300'
                            : 'bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        {brand.enabled ? 'เปิดบริการ' : 'ปิด'}
                      </span>
                    </label>

                    {/* Models & Year Span Preview */}
                    <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-400">
                      <span className="truncate">
                        {models.length > 0
                          ? `รุ่นในระบบ: ${activeModelsCount}/${models.length} รุ่น (ปี ${minYear}–${maxYear})`
                          : 'ยังไม่มีรายการรุ่นรถ'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenModelsModal(brand)}
                        className="px-2 py-0.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-cyan-300 font-semibold border border-zinc-700 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        รุ่น & ปี ({models.length})
                      </button>
                    </div>

                    {/* Per-brand Powertrain Categories Selector */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-800/80">
                      <span className="text-[10px] text-zinc-400 mr-0.5">หมวดหมู่:</span>
                      {(['ICE', 'HYBRID', 'EV'] as VehiclePowertrainType[]).map((pt) => {
                        const active = brandTypes.includes(pt);
                        const label =
                          pt === 'ICE' ? 'รถน้ำมัน' : pt === 'HYBRID' ? 'รถไฮบริด' : 'รถไฟฟ้า';
                        const activeBadge =
                          pt === 'ICE'
                            ? 'bg-amber-600 text-white border-amber-500'
                            : pt === 'HYBRID'
                            ? 'bg-teal-600 text-white border-teal-500'
                            : 'bg-cyan-600 text-white border-cyan-500';
                        return (
                          <button
                            key={pt}
                            type="button"
                            disabled={!isAdmin}
                            onClick={() => handleToggleBrandPowertrain(brand.id, pt)}
                            title={
                              isAdmin
                                ? `คลิกเพื่อ${active ? 'นำออก' : 'เพิ่ม'}หมวดหมู่ ${label}`
                                : label
                            }
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors whitespace-nowrap ${
                              active
                                ? activeBadge
                                : 'bg-zinc-900 text-zinc-500 border-zinc-800 hover:text-zinc-300'
                            } ${isAdmin ? 'cursor-pointer' : 'cursor-default'}`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
          </div>

          {/* Brand Models & Production Years Management Modal */}
          {managingModelsBrand && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4">
              <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden">
                <div className="shrink-0 flex items-center justify-between p-5 border-b border-zinc-800 bg-zinc-950/60">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                      <Car className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-zinc-100">
                        จัดการรุ่นรถยนต์และปีที่ผลิต: {managingModelsBrand.name}
                      </h3>
                      <p className="text-[11px] text-zinc-400">
                        ข้อมูลรุ่นและช่วงปีที่ผลิตจะเชื่อมโยงอัตโนมัติในฟอร์มลงทะเบียนรถ, นัดหมาย, คลังอะไหล่ และใบเคลม
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="ปิดหน้าต่างจัดการรุ่นและปีรถ"
                    onClick={() => setManagingModelsBrandId(null)}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  {isAdmin && (
                    <form
                      onSubmit={handleAddBrandModel}
                      className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end text-xs"
                    >
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                          ชื่อรุ่นรถยนต์ใหม่ *
                        </label>
                        <input
                          type="text"
                          value={newModelName}
                          onChange={(e) => setNewModelName(e.target.value)}
                          placeholder="เช่น Sealion 7, Civic e:HEV"
                          className="w-full px-3 py-1.5 bg-zinc-900 border border-zinc-750 rounded-lg text-zinc-100 focus:outline-none focus:border-cyan-500"
                          required
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                          ระบบขับเคลื่อน
                        </label>
                        <select
                          value={newModelPowertrain}
                          onChange={(e) =>
                            setNewModelPowertrain(e.target.value as VehiclePowertrainType)
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-900 border border-zinc-750 rounded-lg text-zinc-100 focus:outline-none focus:border-cyan-500"
                        >
                          <option value="EV">รถไฟฟ้า (EV)</option>
                          <option value="HYBRID">รถไฮบริด (HYBRID)</option>
                          <option value="ICE">รถน้ำมัน (ICE)</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                          ปีเริ่มต้น
                        </label>
                        <input
                          type="number"
                          min={1990}
                          max={2035}
                          value={newModelYearFrom}
                          onChange={(e) =>
                            setNewModelYearFrom(parseInt(e.target.value, 10) || 2020)
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-900 border border-zinc-750 rounded-lg text-zinc-100 font-mono"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                          ถึงปี
                        </label>
                        <input
                          type="number"
                          min={1990}
                          max={2035}
                          value={newModelYearTo}
                          onChange={(e) =>
                            setNewModelYearTo(parseInt(e.target.value, 10) || 2026)
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-900 border border-zinc-750 rounded-lg text-zinc-100 font-mono"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="submit"
                          className="w-full px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                        >
                          เพิ่ม
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="border border-zinc-800 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs text-zinc-300">
                      <thead className="bg-zinc-950 text-zinc-400 border-b border-zinc-800">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">เปิดใช้งาน</th>
                          <th className="py-2.5 px-3 font-semibold">ชื่อรุ่นรถยนต์</th>
                          <th className="py-2.5 px-3 font-semibold">ประเภท</th>
                          <th className="py-2.5 px-3 font-semibold">ปีที่ผลิต (ค.ศ.)</th>
                          <th className="py-2.5 px-3 font-semibold text-right">จัดการ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/80">
                        {(managingModelsBrand.models || []).length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-zinc-500">
                              ยังไม่มีข้อมูลรุ่นรถยนต์สำหรับยี่ห้อนี้
                            </td>
                          </tr>
                        ) : (
                          (managingModelsBrand.models || []).map((mdl) => {
                            const ptLabel =
                              mdl.powertrain === 'EV'
                                ? 'รถไฟฟ้า'
                                : mdl.powertrain === 'HYBRID'
                                ? 'รถไฮบริด'
                                : 'รถน้ำมัน';
                            const ptClass =
                              mdl.powertrain === 'EV'
                                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                                : mdl.powertrain === 'HYBRID'
                                ? 'bg-teal-500/15 text-teal-300 border-teal-500/30'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/30';
                            const enabled = mdl.enabled !== false;
                            return (
                              <tr key={mdl.id} className="hover:bg-zinc-950/60">
                                <td className="py-2.5 px-3">
                                  <input
                                    type="checkbox"
                                    checked={enabled}
                                    disabled={!isAdmin}
                                    onChange={() =>
                                      handleToggleBrandModelEnabled(
                                        managingModelsBrand.id,
                                        mdl.id
                                      )
                                    }
                                    className="w-4 h-4 rounded text-cyan-600 bg-zinc-900 border-zinc-700 cursor-pointer"
                                  />
                                </td>
                                <td className="py-2.5 px-3 font-semibold text-zinc-100">
                                  {mdl.name}
                                </td>
                                <td className="py-2.5 px-3">
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${ptClass}`}
                                  >
                                    {ptLabel}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3">
                                  {isAdmin ? (
                                    <div className="flex items-center gap-1.5 font-mono">
                                      <input
                                        type="number"
                                        min={1990}
                                        max={2035}
                                        value={mdl.yearFrom}
                                        onChange={(e) =>
                                          handleUpdateBrandModelYears(
                                            managingModelsBrand.id,
                                            mdl.id,
                                            parseInt(e.target.value, 10) || mdl.yearFrom,
                                            mdl.yearTo
                                          )
                                        }
                                        className="w-16 px-2 py-1 bg-zinc-950 border border-zinc-800 rounded text-[11px] text-zinc-100"
                                      />
                                      <span className="text-zinc-500">–</span>
                                      <input
                                        type="number"
                                        min={1990}
                                        max={2035}
                                        value={mdl.yearTo}
                                        onChange={(e) =>
                                          handleUpdateBrandModelYears(
                                            managingModelsBrand.id,
                                            mdl.id,
                                            mdl.yearFrom,
                                            parseInt(e.target.value, 10) || mdl.yearTo
                                          )
                                        }
                                        className="w-16 px-2 py-1 bg-zinc-950 border border-zinc-800 rounded text-[11px] text-zinc-100"
                                      />
                                    </div>
                                  ) : (
                                    <span className="font-mono text-zinc-300">
                                      {mdl.yearFrom} – {mdl.yearTo}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDeleteBrandModel(managingModelsBrand.id, mdl.id)
                                      }
                                      className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-zinc-800 cursor-pointer"
                                      title="ลบรุ่นนี้"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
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
            </div>
          )}
        </div>
      )}

      {/* ================== TAB 4: MODULE CONTENTS & HEADLINES ================== */}
      {activeTab === 'content' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-6">
          <div className="pb-4 border-b border-zinc-800">
            <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-400" />
              <span>แก้ไขเนื้อหา, หัวข้อบทความ, ชื่อโมดูล และคำอธิบายหน้าเว็บ (Module Content CMS)</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Admin สามารถปรับแต่งข้อความหัวเรื่อง คำอธิบาย และข้อความประชาสัมพันธ์ในแต่ละโมดูลได้โดยตรง
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Module List Selector */}
            <div className="lg:col-span-4 space-y-2">
              <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider block mb-2">
                เลือกโมดูลเพื่อแก้ไขเนื้อหา:
              </span>
              <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-1">
                {contents.map((m) => {
                  const isSelected = selectedModuleContent.moduleId === m.moduleId;
                  return (
                    <button
                      key={m.moduleId}
                      type="button"
                      onClick={() => setSelectedModuleContent(m)}
                      className={`w-full p-3 rounded-xl text-left border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-zinc-800 text-amber-300 border-amber-500/50 shadow-md'
                          : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      <div className="font-bold text-xs">{m.moduleName}</div>
                      <div className="text-[11px] text-zinc-400 truncate mt-0.5">{m.title}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Content Edit Form */}
            <div className="lg:col-span-8 bg-zinc-950 p-5 rounded-xl border border-zinc-800">
              <form onSubmit={handleSaveModuleContent} className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
                  <span className="text-xs font-bold text-amber-400 font-mono uppercase">
                    แก้ไขโมดูล: {selectedModuleContent.moduleId}
                  </span>
                  <button
                    type="submit"
                    className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-md"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>บันทึกเนื้อหาโมดูลนี้</span>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    ชื่อโมดูล (Module Tab Label) *
                  </label>
                  <input
                    type="text"
                    value={selectedModuleContent.moduleName}
                    onChange={(e) =>
                      setSelectedModuleContent({
                        ...selectedModuleContent,
                        moduleName: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 bg-zinc-900 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    หัวข้อหลักในหน้าโมดูล (Page Headline / Title) *
                  </label>
                  <input
                    type="text"
                    value={selectedModuleContent.title}
                    onChange={(e) =>
                      setSelectedModuleContent({
                        ...selectedModuleContent,
                        title: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 bg-zinc-900 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    หัวข้อย่อย / สรุปสาระสำคัญ (Subtitle / Article Header)
                  </label>
                  <input
                    type="text"
                    value={selectedModuleContent.subtitle}
                    onChange={(e) =>
                      setSelectedModuleContent({
                        ...selectedModuleContent,
                        subtitle: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 bg-zinc-900 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    คำอธิบายและเนื้อหาบทความ (Description & Details)
                  </label>
                  <textarea
                    rows={4}
                    value={selectedModuleContent.description}
                    onChange={(e) =>
                      setSelectedModuleContent({
                        ...selectedModuleContent,
                        description: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 bg-zinc-900 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-amber-500 leading-relaxed"
                  />
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ================== TAB 5: VEHICLE STANDARDS (มาตรฐานรถยนต์) ================== */}
      {activeTab === 'standards' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
            <div>
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-400" />
                <span>มาตรฐานรถยนต์ (Vehicle Inspection Standards)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                เพิ่มหรือแก้ไขหัวข้อตรวจเช็คมาตรฐานตามประเภทรถยนต์ ข้อมูลจะเชื่อมโยงไปยังหน้าต่าง "บันทึกการตรวจสอบเช็คมาตรฐานรถยนต์" ทันทีเมื่อกดปุ่มสลับโหมด
              </p>
            </div>

            {/* 3 Powertrain Switcher Buttons */}
            <div className="flex items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs shrink-0">
              <button
                type="button"
                onClick={() => {
                  setStdPowertrainTab('ICE');
                  setEditingStandard(null);
                  setStdCategory('เครื่องยนต์และน้ำมันเครื่อง (Engine & Lubrication)');
                }}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  stdPowertrainTab === 'ICE'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-amber-300'
                }`}
              >
                <Fuel className="w-3.5 h-3.5" />
                <span>รถน้ำมัน ({inspectionStandards.filter((s) => s.vehicleType === 'ICE').length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setStdPowertrainTab('HYBRID');
                  setEditingStandard(null);
                  setStdCategory('ระบบขับเคลื่อนไฮบริดและไฟฟ้าแรงสูง (Hybrid HV System)');
                }}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  stdPowertrainTab === 'HYBRID'
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-teal-300'
                }`}
              >
                <BatteryCharging className="w-3.5 h-3.5" />
                <span>รถไฮบริด ({inspectionStandards.filter((s) => s.vehicleType === 'HYBRID').length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setStdPowertrainTab('EV');
                  setEditingStandard(null);
                  setStdCategory('ระบบไฟฟ้าแรงดันสูง (High Voltage System)');
                }}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  stdPowertrainTab === 'EV'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-cyan-300'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>รถไฟฟ้า ({inspectionStandards.filter((s) => (s.vehicleType || 'EV') === 'EV').length})</span>
              </button>
            </div>
          </div>

          {/* Add / Edit Standard Item Form */}
          <form
            onSubmit={handleSaveStandardTopic}
            className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3"
          >
            <h4 className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
              <Plus className="w-4 h-4" />
              <span>
                {editingStandard
                  ? `แก้ไขหัวข้อมาตรฐาน (${POWERTRAIN_TAB_LABELS[stdPowertrainTab]})`
                  : `เพิ่มหัวข้อตรวจเช็คมาตรฐานใหม่ (${POWERTRAIN_TAB_LABELS[stdPowertrainTab]})`}
              </span>
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                  หมวดหมู่ระบบ *
                </label>
                <input
                  type="text"
                  list="rbac-std-categories"
                  value={stdCategory}
                  onChange={(e) => setStdCategory(e.target.value)}
                  placeholder="เช่น เครื่องยนต์, ระบบไฮบริด, HV Battery"
                  className="w-full px-3 py-2 bg-zinc-900 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
                  required
                />
                <datalist id="rbac-std-categories">
                  {Array.from(
                    new Set(
                      inspectionStandards
                        .filter((s) => (s.vehicleType || 'EV') === stdPowertrainTab)
                        .map((s) => s.category)
                    )
                  ).map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                  ชื่อหัวข้อ/รายการตรวจเช็ค *
                </label>
                <input
                  type="text"
                  value={stdName}
                  onChange={(e) => setStdName(e.target.value)}
                  placeholder="เช่น ตรวจเช็คน้ำมันเครื่อง, วัดค่าฉนวนไฟฟ้า"
                  className="w-full px-3 py-2 bg-zinc-900 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                  ค่าเกณฑ์มาตรฐานที่กำหนด
                </label>
                <input
                  type="text"
                  value={stdValue}
                  onChange={(e) => setStdValue(e.target.value)}
                  placeholder="เช่น ระดับ F-L ปกติ, > 100 MΩ"
                  className="w-full px-3 py-2 bg-zinc-900 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              {editingStandard && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingStandard(null);
                    setStdName('');
                    setStdValue('');
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                >
                  ยกเลิกแก้ไข
                </button>
              )}
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold cursor-pointer shadow-md shadow-emerald-900/20"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{editingStandard ? 'บันทึกการแก้ไขหัวข้อ' : 'เพิ่มหัวข้อมาตรฐาน'}</span>
              </button>
            </div>
          </form>

          {/* Standards List Grouped by Category */}
          <div className="space-y-4">
            {Array.from(
              inspectionStandards
                .filter((s) => (s.vehicleType || 'EV') === stdPowertrainTab)
                .reduce((map, item) => {
                  const cat = item.category || 'การตรวจเช็คทั่วไป';
                  if (!map.has(cat)) map.set(cat, []);
                  map.get(cat)!.push(item);
                  return map;
                }, new Map<string, InspectionStandardItem[]>())
                .entries()
            ).map(([catName, catItems]) => (
              <div key={catName} className="rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden">
                <div className="px-4 py-2.5 bg-zinc-900/70 border-b border-zinc-800 flex items-center justify-between text-xs">
                  <span className="font-bold text-cyan-400">{catName}</span>
                  <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                    {catItems.length} รายการ
                  </span>
                </div>
                <div className="divide-y divide-zinc-800/70">
                  {catItems.map((std) => (
                    <div
                      key={std.id}
                      className="px-4 py-3 flex items-center justify-between gap-4 text-xs hover:bg-zinc-900/40"
                    >
                      <div className="space-y-0.5">
                        <div className="font-medium text-zinc-100">{std.name}</div>
                        {std.standardValue && (
                          <div className="text-[11px] text-zinc-400 font-mono">
                            เกณฑ์มาตรฐาน: {std.standardValue}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStandard(std);
                            setStdPowertrainTab(std.vehicleType || 'EV');
                            setStdCategory(std.category);
                            setStdName(std.name);
                            setStdValue(std.standardValue || '');
                          }}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-400 hover:bg-zinc-800 transition-colors cursor-pointer"
                          title="แก้ไขหัวข้อ"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStandardTopic(std)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-zinc-800 transition-colors cursor-pointer"
                          title="ลบหัวข้อ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Edit Staff Member Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl p-6 space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-amber-400" />
                <span>แก้ไขข้อมูลและสิทธิ์พนักงาน: @{editingStaff.username}</span>
              </h3>
              <button
                onClick={() => setEditingStaff(null)}
                className="p-1 rounded text-zinc-400 hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStaffEdit} className="space-y-4 text-xs">
              <div>
                <label className="block text-zinc-300 font-medium mb-1">
                  ชื่อ-นามสกุล พนักงาน *
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-300 font-medium mb-1">
                    เบอร์โทรศัพท์
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-medium mb-1">
                    ตำแหน่งงาน
                  </label>
                  <input
                    type="text"
                    value={editPosition}
                    onChange={(e) => setEditPosition(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-300 font-medium mb-1">
                  บทบาทและสิทธิ์การใช้งาน (Role)
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as Role)}
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500 font-bold"
                >
                  <option value="staff">Staff (สิทธิ์เริ่มต้นช่าง/เจ้าหน้าที่)</option>
                  <option value="manager">Manager (สิทธิ์หัวหน้างาน)</option>
                  <option value="admin">Admin (สิทธิ์ผู้ดูแลระบบสูงสุด)</option>
                </select>
              </div>

              <div>
                <label className="block text-zinc-300 font-medium mb-1">
                  ข้อจำกัดสิทธิ์เฉพาะบุคคล (Restricted Modules)
                </label>
                <p className="text-[10px] text-zinc-400 mb-2">
                  เลือกโมดูลที่ต้องการจำกัดสิทธิ์พนักงานท่านนี้โดยเฉพาะ:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {matrix.map((m) => {
                    const isRestricted = editRestrictedModules.includes(m.moduleId);
                    return (
                      <label
                        key={m.moduleId}
                        className={`p-2 rounded-lg border text-[11px] flex items-center justify-between cursor-pointer ${
                          isRestricted
                            ? 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                        }`}
                      >
                        <span>{m.moduleName}</span>
                        <input
                          type="checkbox"
                          checked={isRestricted}
                          onChange={() => {
                            if (isRestricted) {
                              setEditRestrictedModules(
                                editRestrictedModules.filter((id) => id !== m.moduleId)
                              );
                            } else {
                              setEditRestrictedModules([...editRestrictedModules, m.moduleId]);
                            }
                          }}
                          className="rounded text-rose-500 bg-zinc-900 border-zinc-700"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-zinc-200"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-md"
                >
                  บันทึกการแก้ไขพนักงาน
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
