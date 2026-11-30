import React, { useState, useMemo } from 'react';
import {
  ClipboardCheck,
  Search,
  Plus,
  Edit2,
  Trash2,
  X,
  Eye,
  Printer,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  ShieldCheck,
} from 'lucide-react';
import {
  PartClaimRecord,
  PartInventoryItem,
  Vehicle,
  User as AppUser,
  ModulePermissions,
  OrganizationSettings,
  CarBrandItem,
} from '../types';
import {
  hasPermission,
  normalizePlate,
  getModelsForBrand,
  getProductionYearsForModel,
} from '../utils/evServiceLogic';
import { ServiceLifecycleTimeline } from './ServiceLifecycleTimeline';

interface PartsClaimViewProps {
  claims: PartClaimRecord[];
  vehicles: Vehicle[];
  partsInventory: PartInventoryItem[];
  onSaveClaim: (claim: PartClaimRecord) => void;
  onUpdateClaimStatus: (claimId: string, status: PartClaimRecord['status']) => void;
  onDeleteClaim: (claimId: string) => void;
  currentUser: AppUser;
  permissionsMatrix: ModulePermissions[];
  settings?: OrganizationSettings;
  supportedBrands?: CarBrandItem[];
  autoOpenModalNonce?: number | null;
  onConsumeAutoOpenModal?: () => void;
}

const CLAIM_TYPE_LABELS: Record<PartClaimRecord['claimType'], string> = {
  warranty_manufacturer: 'เคลมรับประกันศูนย์ / ผู้ผลิต',
  supplier_defect: 'เคลมอะไหล่ชำรุดจากซัพพลายเออร์',
  goodwill: 'เคลมดูแลพิเศษ (Goodwill)',
  insurance: 'เคลมประกันภัยรถยนต์',
};

const CLAIM_STATUS_CONFIG: Record<
  PartClaimRecord['status'],
  { label: string; colorClass: string }
> = {
  draft: { label: 'ร่างเอกสาร', colorClass: 'text-zinc-400' },
  submitted: { label: 'ยื่นเรื่องเคลมแล้ว', colorClass: 'text-cyan-400' },
  approved: { label: 'อนุมัติเคลมแล้ว', colorClass: 'text-amber-400' },
  parts_arrived: { label: 'อะไหล่ทดแทนมาถึง', colorClass: 'text-indigo-400' },
  completed: { label: 'เปลี่ยนเคลมเสร็จสิ้น', colorClass: 'text-emerald-400' },
  rejected: { label: 'ไม่อนุมัติเคลม', colorClass: 'text-rose-400' },
};

export const PartsClaimView: React.FC<PartsClaimViewProps> = ({
  claims,
  vehicles,
  partsInventory,
  onSaveClaim,
  onUpdateClaimStatus,
  onDeleteClaim,
  currentUser,
  permissionsMatrix,
  settings,
  supportedBrands = [],
  autoOpenModalNonce,
  onConsumeAutoOpenModal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PartClaimRecord['status']>('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClaim, setEditingClaim] = useState<PartClaimRecord | null>(null);
  const [previewClaim, setPreviewClaim] = useState<PartClaimRecord | null>(null);

  const brandOptions = useMemo(() => {
    const active = supportedBrands.filter((b) => b.enabled).map((b) => b.name);
    return active.length > 0 ? active : ['BYD', 'Tesla', 'MG', 'ORA', 'Volvo', 'Toyota', 'Honda'];
  }, [supportedBrands]);

  const [isCustomClaimModel, setIsCustomClaimModel] = useState(false);

  const [formData, setFormData] = useState<
    Omit<PartClaimRecord, 'id' | 'createdAt' | 'updatedAt'>
  >({
    claimNumber: '',
    licensePlate: '',
    customerName: '',
    phone: '',
    brand: '',
    model: '',
    year: new Date().getFullYear(),
    partId: '',
    partNumber: '',
    partName: '',
    qty: 1,
    claimType: 'warranty_manufacturer',
    claimDate: new Date().toISOString().split('T')[0],
    symptomOrReason: '',
    serialNumberOld: '',
    serialNumberNew: '',
    supplierOrManufacturer: '',
    status: 'submitted',
    estimatedCost: 0,
    technicianName: currentUser.name,
    notes: '',
  });

  const canSave = hasPermission(currentUser.role, 'parts_claims', 'save', permissionsMatrix);
  const canEdit = hasPermission(currentUser.role, 'parts_claims', 'edit', permissionsMatrix);
  const isAdmin = currentUser.role === 'admin';

  const filteredClaims = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return claims.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (q) {
        const hay = `${c.claimNumber} ${c.licensePlate} ${c.customerName} ${c.partName} ${c.partNumber} ${c.brand} ${c.model}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [claims, searchQuery, statusFilter]);

  const metrics = useMemo(() => {
    const total = claims.length;
    const active = claims.filter((c) =>
      ['draft', 'submitted', 'approved', 'parts_arrived'].includes(c.status)
    ).length;
    const completed = claims.filter((c) => c.status === 'completed').length;
    const totalValue = claims.reduce((sum, c) => sum + (c.estimatedCost || 0), 0);
    return { total, active, completed, totalValue };
  }, [claims]);

  const handleOpenNewModal = () => {
    setEditingClaim(null);
    setFormData({
      claimNumber: `CLM-${new Date().getFullYear()}-${String(claims.length + 1).padStart(3, '0')}`,
      licensePlate: '',
      customerName: '',
      phone: '',
      brand: brandOptions[0] || '',
      model: '',
      year: new Date().getFullYear(),
      partId: '',
      partNumber: '',
      partName: '',
      qty: 1,
      claimType: 'warranty_manufacturer',
      claimDate: new Date().toISOString().split('T')[0],
      symptomOrReason: '',
      serialNumberOld: '',
      serialNumberNew: '',
      supplierOrManufacturer: '',
      status: 'submitted',
      estimatedCost: 0,
      technicianName: currentUser.name,
      notes: '',
    });
    setIsModalOpen(true);
  };

  React.useEffect(() => {
    if (autoOpenModalNonce) {
      handleOpenNewModal();
      if (onConsumeAutoOpenModal) onConsumeAutoOpenModal();
    }
  }, [autoOpenModalNonce]);

  const handleOpenEditModal = (claim: PartClaimRecord) => {
    setEditingClaim(claim);
    setFormData({
      claimNumber: claim.claimNumber,
      licensePlate: claim.licensePlate,
      customerName: claim.customerName,
      phone: claim.phone,
      brand: claim.brand,
      model: claim.model,
      year: claim.year,
      partId: claim.partId || '',
      partNumber: claim.partNumber,
      partName: claim.partName,
      qty: claim.qty,
      claimType: claim.claimType,
      claimDate: claim.claimDate,
      symptomOrReason: claim.symptomOrReason,
      serialNumberOld: claim.serialNumberOld || '',
      serialNumberNew: claim.serialNumberNew || '',
      supplierOrManufacturer: claim.supplierOrManufacturer,
      status: claim.status,
      estimatedCost: claim.estimatedCost,
      technicianName: claim.technicianName,
      notes: claim.notes || '',
    });
    setIsModalOpen(true);
  };

  const handlePlateChange = (plate: string) => {
    const matched = vehicles.find(
      (v) => normalizePlate(v.licensePlate) === normalizePlate(plate)
    );
    if (matched) {
      setFormData((prev) => ({
        ...prev,
        licensePlate: matched.licensePlate,
        customerName: matched.customerName,
        phone: matched.phone,
        brand: matched.brand,
        model: matched.model,
        year: matched.year,
      }));
    } else {
      setFormData((prev) => ({ ...prev, licensePlate: plate }));
    }
  };

  const handleSelectInventoryPart = (partId: string) => {
    const part = partsInventory.find((p) => p.id === partId);
    if (part) {
      setFormData((prev) => ({
        ...prev,
        partId: part.id,
        partNumber: part.partNumber,
        partName: part.name,
        supplierOrManufacturer: part.supplier || prev.supplierOrManufacturer,
        estimatedCost: part.sellingPrice * prev.qty,
      }));
    } else {
      setFormData((prev) => ({ ...prev, partId: '' }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.licensePlate.trim() || !formData.partName.trim()) return;

    const today = new Date().toISOString().split('T')[0];
    const record: PartClaimRecord = {
      id: editingClaim ? editingClaim.id : `clm-${Date.now()}`,
      ...formData,
      claimNumber: formData.claimNumber.trim(),
      licensePlate: formData.licensePlate.trim(),
      partNumber: formData.partNumber.trim().toUpperCase(),
      partName: formData.partName.trim(),
      createdAt: editingClaim ? editingClaim.createdAt : today,
      updatedAt: today,
    };

    onSaveClaim(record);
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className={`space-y-6 ${previewClaim ? 'no-print' : ''}`}>
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-zinc-100">
                ระบบเคลมอะไหล่และรับประกัน (Parts Claim Management)
              </h2>
              <p className="text-xs text-zinc-400">
                ยื่นเรื่องเคลมอะไหล่ ติดตามสถานะอนุมัติ บันทึก S/N เก่า-ใหม่ และเชื่อมโยงประวัติเคลมเข้าฐานข้อมูลรถยนต์ลูกค้า
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {(canSave || canEdit) && (
              <button
                type="button"
                onClick={handleOpenNewModal}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-900/30 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>เปิดใบเคลมอะไหล่ใหม่</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
            <span className="text-xs text-zinc-400">ใบเคลมทั้งหมด</span>
            <div className="text-2xl font-black text-zinc-100 mt-1 tabular-nums">
              {metrics.total} <span className="text-xs font-normal text-zinc-400">รายการ</span>
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
            <span className="text-xs text-zinc-400">กำลังดำเนินการเคลม</span>
            <div className="text-2xl font-black text-amber-400 mt-1 tabular-nums">
              {metrics.active} <span className="text-xs font-normal text-zinc-400">รายการ</span>
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
            <span className="text-xs text-zinc-400">เปลี่ยนเคลมเสร็จสิ้น</span>
            <div className="text-2xl font-black text-emerald-400 mt-1 tabular-nums">
              {metrics.completed} <span className="text-xs font-normal text-zinc-400">รายการ</span>
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
            <span className="text-xs text-zinc-400">มูลค่าอะไหล่เคลมรวม</span>
            <div className="text-2xl font-black text-cyan-400 mt-1 font-mono tabular-nums">
              ฿{metrics.totalValue.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Search & Status Filter */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-lg">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาเลขที่ใบเคลม, ทะเบียนรถ, ชื่อลูกค้า, อะไหล่..."
                className="w-full pl-9 pr-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
              {(
                [
                  { id: 'ALL', label: 'ทั้งหมด' },
                  { id: 'submitted', label: 'ยื่นเรื่องแล้ว' },
                  { id: 'approved', label: 'อนุมัติเคลม' },
                  { id: 'parts_arrived', label: 'อะไหล่มาถึง' },
                  { id: 'completed', label: 'เสร็จสิ้น' },
                  { id: 'rejected', label: 'ไม่อนุมัติ' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Claims Table */}
          <div className="overflow-x-auto border border-zinc-800 rounded-xl">
            <table className="w-full text-left text-xs text-zinc-300">
              <thead className="bg-zinc-950 text-zinc-400 border-b border-zinc-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">เลขที่ใบเคลม / วันที่</th>
                  <th className="py-3 px-4 font-semibold">ทะเบียนรถ & เจ้าของ</th>
                  <th className="py-3 px-4 font-semibold">รายการอะไหล่ & อาการเสีย</th>
                  <th className="py-3 px-4 font-semibold">ผู้รับเคลม / ประเภท</th>
                  <th className="py-3 px-4 font-semibold text-right">มูลค่าประเมิน</th>
                  <th className="py-3 px-4 font-semibold">สถานะเคลม</th>
                  <th className="py-3 px-4 font-semibold text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {filteredClaims.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-zinc-500">
                      ไม่พบข้อมูลการเคลมอะไหล่ในเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  filteredClaims.map((claim) => {
                    const stCfg = CLAIM_STATUS_CONFIG[claim.status];
                    return (
                      <tr key={claim.id} className="hover:bg-zinc-950/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-cyan-400">{claim.claimNumber}</div>
                          <div className="text-[11px] text-zinc-400 mt-0.5">{claim.claimDate}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-zinc-100">{claim.licensePlate}</div>
                          <div className="text-[11px] text-zinc-300">
                            {claim.brand} {claim.model} ({claim.year})
                          </div>
                          <div className="text-[11px] text-zinc-400">{claim.customerName}</div>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="font-bold text-zinc-100">
                            {claim.partName}{' '}
                            <span className="font-mono text-zinc-400 font-normal">×{claim.qty}</span>
                          </div>
                          {claim.partNumber && (
                            <div className="text-[11px] font-mono text-zinc-400">
                              SKU: {claim.partNumber}
                            </div>
                          )}
                          <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                            {claim.symptomOrReason}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-zinc-200 font-medium">
                            {claim.supplierOrManufacturer || '-'}
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            {CLAIM_TYPE_LABELS[claim.claimType]}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-zinc-100">
                          ฿{(claim.estimatedCost || 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 min-w-[215px]">
                          <div className="space-y-2">
                            {canSave || canEdit ? (
                              <select
                                value={claim.status}
                                onChange={(e) =>
                                  onUpdateClaimStatus(
                                    claim.id,
                                    e.target.value as PartClaimRecord['status']
                                  )
                                }
                                className={`w-full px-2.5 py-1 bg-zinc-950 border border-zinc-750 rounded-lg text-[11px] font-semibold focus:outline-none focus:border-emerald-500 cursor-pointer ${stCfg.colorClass}`}
                              >
                                <option value="draft">ร่างเอกสาร</option>
                                <option value="submitted">ยื่นเรื่องเคลมแล้ว</option>
                                <option value="approved">อนุมัติเคลมแล้ว</option>
                                <option value="parts_arrived">อะไหล่ทดแทนมาถึง</option>
                                <option value="completed">เปลี่ยนเคลมเสร็จสิ้น</option>
                                <option value="rejected">ไม่อนุมัติเคลม</option>
                              </select>
                            ) : (
                              <span className={`font-semibold block ${stCfg.colorClass}`}>
                                {stCfg.label}
                              </span>
                            )}
                            <ServiceLifecycleTimeline
                              type="part_claim"
                              status={claim.status}
                              variant="compact"
                            />
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewClaim(claim)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-cyan-400 hover:bg-zinc-800 cursor-pointer"
                              title="ดูตัวอย่าง / พิมพ์ใบเคลม"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {(canEdit || canSave) && (
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(claim)}
                                className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-400 hover:bg-zinc-800 cursor-pointer"
                                title="แก้ไขใบเคลม"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (confirm(`ยืนยันลบใบเคลม ${claim.claimNumber}?`)) {
                                    onDeleteClaim(claim.id);
                                  }
                                }}
                                className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-zinc-800 cursor-pointer"
                                title="ลบใบเคลม"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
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

      {/* Add / Edit Claim Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4 no-print">
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in">
            <div className="shrink-0 flex items-center justify-between p-5 border-b border-zinc-800 bg-zinc-950/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">
                    {editingClaim ? 'แก้ไขใบแจ้งเคลมอะไหล่' : 'เปิดใบแจ้งเคลมอะไหล่ใหม่'}
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    ข้อมูลเคลมจะถูกเชื่อมโยงเข้าสู่ประวัติในฐานข้อมูลรถยนต์ลูกค้าอัตโนมัติ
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
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">เลขที่ใบเคลม *</label>
                    <input
                      type="text"
                      value={formData.claimNumber}
                      onChange={(e) => setFormData({ ...formData, claimNumber: e.target.value })}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">วันที่แจ้งเคลม *</label>
                    <input
                      type="date"
                      value={formData.claimDate}
                      onChange={(e) => setFormData({ ...formData, claimDate: e.target.value })}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ประเภทการเคลม *</label>
                    <select
                      value={formData.claimType}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          claimType: e.target.value as PartClaimRecord['claimType'],
                        })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="warranty_manufacturer">รับประกันศูนย์ / ผู้ผลิต</option>
                      <option value="supplier_defect">อะไหล่ชำรุดจากซัพพลายเออร์</option>
                      <option value="goodwill">ดูแลพิเศษ (Goodwill)</option>
                      <option value="insurance">เคลมประกันภัย</option>
                    </select>
                  </div>
                </div>

                {/* Vehicle Info */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ทะเบียนรถยนต์ *</label>
                    <input
                      type="text"
                      list="claim-vehicle-plates"
                      value={formData.licensePlate}
                      onChange={(e) => handlePlateChange(e.target.value)}
                      placeholder="เช่น 1กก 9999"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-bold uppercase focus:outline-none focus:border-emerald-500"
                      required
                    />
                    <datalist id="claim-vehicle-plates">
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.licensePlate}>
                          {v.brand} {v.model} - {v.customerName}
                        </option>
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ชื่อลูกค้า *</label>
                    <input
                      type="text"
                      value={formData.customerName}
                      onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">เบอร์โทรศัพท์</label>
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">
                      ยี่ห้อ (อ้างอิงยี่ห้อที่เปิดบริการใน RBAC)
                    </label>
                    <select
                      value={formData.brand}
                      onChange={(e) => {
                        const chosenBrand = e.target.value;
                        const nextModels = getModelsForBrand(supportedBrands, chosenBrand, 'ALL', {
                          allowDisabledBrand: true,
                        });
                        const firstModel = nextModels[0];
                        setIsCustomClaimModel(false);
                        setFormData((prev) => ({
                          ...prev,
                          brand: chosenBrand,
                          model: firstModel?.name || '',
                          year: firstModel ? firstModel.yearTo : prev.year,
                        }));
                      }}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
                    >
                      <option value="">-- เลือกยี่ห้อรถยนต์ที่เปิดบริการ --</option>
                      {brandOptions.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                      {formData.brand && !brandOptions.includes(formData.brand) && (
                        <option value={formData.brand}>{formData.brand}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">รุ่นรถ</label>
                    {(() => {
                      const claimModels = getModelsForBrand(supportedBrands, formData.brand, 'ALL', {
                        allowDisabledBrand: true,
                      });
                      if (claimModels.length > 0 && !isCustomClaimModel) {
                        return (
                          <select
                            value={
                              claimModels.some((m) => m.name === formData.model) ? formData.model : ''
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__custom__') {
                                setIsCustomClaimModel(true);
                                setFormData({ ...formData, model: '' });
                                return;
                              }
                              const chosen = claimModels.find((m) => m.name === val);
                              setFormData((prev) => ({
                                ...prev,
                                model: val,
                                year: chosen
                                  ? Math.min(
                                      chosen.yearTo,
                                      Math.max(chosen.yearFrom, Number(prev.year) || chosen.yearTo)
                                    )
                                  : prev.year,
                              }));
                            }}
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
                          >
                            <option value="">-- เลือกรุ่นรถ --</option>
                            {claimModels.map((m) => (
                              <option key={m.id} value={m.name}>
                                {m.name} ({m.yearFrom}–{m.yearTo})
                              </option>
                            ))}
                            <option value="__custom__">+ ระบุรุ่นอื่นเอง...</option>
                          </select>
                        );
                      }
                      return (
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={formData.model}
                            onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                            placeholder="ระบุรุ่นรถ"
                            className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                          />
                          {claimModels.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setIsCustomClaimModel(false);
                                setFormData((prev) => ({
                                  ...prev,
                                  model: claimModels[0]?.name || '',
                                }));
                              }}
                              className="text-[10px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
                            >
                              ← เลือกรุ่นมาตรฐาน
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ปีรถ (ค.ศ.)</label>
                    {(() => {
                      const claimYears = getProductionYearsForModel(
                        supportedBrands,
                        formData.brand,
                        formData.model
                      );
                      return (
                        <select
                          value={formData.year}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              year: parseInt(e.target.value, 10) || 2024,
                            })
                          }
                          className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500 cursor-pointer"
                        >
                          {formData.year && !claimYears.includes(Number(formData.year)) && (
                            <option value={formData.year}>
                              {formData.year} (พ.ศ. {Number(formData.year) + 543})
                            </option>
                          )}
                          {claimYears.map((y) => (
                            <option key={y} value={y}>
                              {y} (พ.ศ. {y + 543})
                            </option>
                          ))}
                        </select>
                      );
                    })()}
                  </div>
                </div>

                {/* Pick from Inventory (Optional) */}
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">
                    ดึงข้อมูลอะไหล่จากคลังสต๊อก (ถ้ามีในระบบ)
                  </label>
                  <select
                    value={formData.partId || ''}
                    onChange={(e) => handleSelectInventoryPart(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="">-- เลือกจากคลังอะไหล่ หรือกรอกชื่ออะไหล่ด้านล่าง --</option>
                    {partsInventory.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.partNumber}] {p.name} ({p.brand} {p.model} {p.yearFrom}-{p.yearTo})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-zinc-300 font-semibold mb-1">ชื่ออะไหล่ที่ขอเคลม *</label>
                    <input
                      type="text"
                      value={formData.partName}
                      onChange={(e) => setFormData({ ...formData, partName: e.target.value })}
                      placeholder="ระบุชื่ออะไหล่ที่เสียหาย"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">รหัสอะไหล่ (Part No.)</label>
                    <input
                      type="text"
                      value={formData.partNumber}
                      onChange={(e) => setFormData({ ...formData, partNumber: e.target.value })}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono uppercase focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">จำนวน</label>
                    <input
                      type="number"
                      min={1}
                      value={formData.qty}
                      onChange={(e) =>
                        setFormData({ ...formData, qty: parseInt(e.target.value) || 1 })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">S/N อะไหล่เดิม</label>
                    <input
                      type="text"
                      value={formData.serialNumberOld}
                      onChange={(e) =>
                        setFormData({ ...formData, serialNumberOld: e.target.value })
                      }
                      placeholder="Serial ตัวเก่า"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">S/N อะไหล่ใหม่</label>
                    <input
                      type="text"
                      value={formData.serialNumberNew}
                      onChange={(e) =>
                        setFormData({ ...formData, serialNumberNew: e.target.value })
                      }
                      placeholder="Serial ตัวใหม่ (ถ้าเปลี่ยนแล้ว)"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">มูลค่าประเมิน (บาท)</label>
                    <input
                      type="number"
                      min={0}
                      value={formData.estimatedCost}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          estimatedCost: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">
                      ผู้ผลิต / ซัพพลายเออร์ที่ยื่นเคลม
                    </label>
                    <input
                      type="text"
                      value={formData.supplierOrManufacturer}
                      onChange={(e) =>
                        setFormData({ ...formData, supplierOrManufacturer: e.target.value })
                      }
                      placeholder="เช่น BYD Warranty, Tesla Supply"
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">สถานะการเคลม</label>
                    <select
                      value={formData.status}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          status: e.target.value as PartClaimRecord['status'],
                        })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="draft">ร่างเอกสาร</option>
                      <option value="submitted">ยื่นเรื่องเคลมแล้ว</option>
                      <option value="approved">อนุมัติเคลมแล้ว</option>
                      <option value="parts_arrived">อะไหล่ทดแทนมาถึง</option>
                      <option value="completed">เปลี่ยนเคลมเสร็จสิ้น</option>
                      <option value="rejected">ไม่อนุมัติเคลม</option>
                    </select>
                  </div>
                </div>

                <ServiceLifecycleTimeline
                  type="part_claim"
                  status={formData.status}
                  variant="full"
                  onSelectStatus={(nextStatus) =>
                    setFormData((prev) => ({ ...prev, status: nextStatus }))
                  }
                />

                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">
                    อาการเสีย / สาเหตุการขอเคลม *
                  </label>
                  <textarea
                    rows={2}
                    value={formData.symptomOrReason}
                    onChange={(e) =>
                      setFormData({ ...formData, symptomOrReason: e.target.value })
                    }
                    placeholder="ระบุอาการผิดปกติ รหัส DTC หรือความชำรุดที่พบ..."
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ช่างผู้รับผิดชอบ</label>
                    <input
                      type="text"
                      value={formData.technicianName}
                      onChange={(e) =>
                        setFormData({ ...formData, technicianName: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">หมายเหตุ</label>
                    <input
                      type="text"
                      value={formData.notes}
                      onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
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
                  {editingClaim ? 'บันทึกการแก้ไขใบเคลม' : 'บันทึกเปิดใบเคลมอะไหล่'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Print Preview Modal for Claim Form */}
      {previewClaim && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/90 backdrop-blur-sm p-4 overflow-y-auto print-modal-root">
          <div className="w-full max-w-3xl bg-white text-zinc-900 rounded-2xl shadow-2xl overflow-hidden my-6 print-modal-sheet">
            <div className="flex items-center justify-between px-6 py-4 bg-zinc-900 text-zinc-100 border-b border-zinc-800 no-print">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-cyan-400" />
                <span className="text-sm font-bold">
                  ตัวอย่างก่อนพิมพ์ใบแจ้งเคลมอะไหล่ - {previewClaim.claimNumber}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>สั่งพิมพ์ใบเคลม (Print)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewClaim(null)}
                  className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-6 py-3 bg-zinc-900 border-b border-zinc-800 no-print">
              <ServiceLifecycleTimeline
                type="part_claim"
                status={previewClaim.status}
                variant="full"
              />
            </div>

            <div className="p-8 space-y-5 text-xs bg-white text-zinc-900">
              <div className="flex items-start justify-between border-b-2 border-zinc-800 pb-4">
                <div className="flex items-center gap-3">
                  {settings?.logoUrl ? (
                    <img src={settings.logoUrl} alt="Logo" className="w-12 h-12 object-contain" />
                  ) : (
                    <ShieldCheck className="w-10 h-10 text-emerald-700" />
                  )}
                  <div>
                    <h2 className="text-base font-bold text-zinc-900">
                      {settings?.name || 'EV PRO Care Center Thailand'}
                    </h2>
                    <p className="text-[11px] text-zinc-600">
                      {settings?.branch} · โทร: {settings?.phone}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold text-zinc-900">ใบแจ้งเคลมอะไหล่และรับประกัน</div>
                  <div className="font-mono font-bold text-emerald-700 mt-0.5">
                    {previewClaim.claimNumber}
                  </div>
                  <div className="text-[11px] text-zinc-500">วันที่: {previewClaim.claimDate}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 p-3.5 rounded-lg border border-zinc-300 bg-zinc-50">
                <div className="space-y-1">
                  <div><span className="text-zinc-500">ทะเบียนรถ:</span> <strong className="font-mono">{previewClaim.licensePlate}</strong></div>
                  <div><span className="text-zinc-500">ยี่ห้อ/รุ่น/ปี:</span> <strong>{previewClaim.brand} {previewClaim.model} ({previewClaim.year})</strong></div>
                  <div><span className="text-zinc-500">ชื่อลูกค้า:</span> <strong>{previewClaim.customerName}</strong> ({previewClaim.phone})</div>
                </div>
                <div className="space-y-1">
                  <div><span className="text-zinc-500">ประเภทเคลม:</span> <strong>{CLAIM_TYPE_LABELS[previewClaim.claimType]}</strong></div>
                  <div><span className="text-zinc-500">ยื่นเคลมต่อ:</span> <strong>{previewClaim.supplierOrManufacturer || '-'}</strong></div>
                  <div><span className="text-zinc-500">สถานะปัจจุบัน:</span> <strong>{CLAIM_STATUS_CONFIG[previewClaim.status].label}</strong></div>
                </div>
              </div>

              <table className="w-full border border-zinc-300 border-collapse">
                <thead className="bg-zinc-100">
                  <tr>
                    <th className="p-2 border border-zinc-300 text-left">รหัสอะไหล่</th>
                    <th className="p-2 border border-zinc-300 text-left">รายการอะไหล่ที่เคลม</th>
                    <th className="p-2 border border-zinc-300 text-center">จำนวน</th>
                    <th className="p-2 border border-zinc-300 text-left">S/N เดิม / ใหม่</th>
                    <th className="p-2 border border-zinc-300 text-right">มูลค่าประเมิน</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-2 border border-zinc-300 font-mono">{previewClaim.partNumber || '-'}</td>
                    <td className="p-2 border border-zinc-300 font-semibold">{previewClaim.partName}</td>
                    <td className="p-2 border border-zinc-300 text-center font-mono">{previewClaim.qty}</td>
                    <td className="p-2 border border-zinc-300 font-mono text-[11px]">
                      เดิม: {previewClaim.serialNumberOld || '-'}
                      <br />
                      ใหม่: {previewClaim.serialNumberNew || '-'}
                    </td>
                    <td className="p-2 border border-zinc-300 text-right font-mono font-bold">
                      ฿{(previewClaim.estimatedCost || 0).toLocaleString()}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="p-3 rounded-lg border border-zinc-300 bg-zinc-50">
                <div className="font-bold text-zinc-800 mb-1">อาการเสีย / สาเหตุการขอเคลม:</div>
                <p className="text-zinc-700">{previewClaim.symptomOrReason}</p>
                {previewClaim.notes && (
                  <p className="text-zinc-500 mt-1">หมายเหตุ: {previewClaim.notes}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-8 pt-6 text-center text-[11px]">
                <div>
                  <div className="border-b border-zinc-400 h-10 w-44 mx-auto" />
                  <div className="mt-1 font-bold">{previewClaim.technicianName}</div>
                  <div className="text-zinc-500">ช่างผู้ตรวจสอบและยื่นเคลม</div>
                </div>
                <div>
                  <div className="border-b border-zinc-400 h-10 w-44 mx-auto" />
                  <div className="mt-1 font-bold">{previewClaim.customerName}</div>
                  <div className="text-zinc-500">เจ้าของรถ / ผู้รับทราบ</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
