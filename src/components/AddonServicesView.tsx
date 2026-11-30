import React, { useState } from 'react';
import {
  Sparkles,
  Plus,
  Edit3,
  Trash2,
  Clock,
  Shield,
  CheckCircle2,
  DollarSign,
  Tag,
  X,
  Lock,
} from 'lucide-react';
import { AddonProduct, User as AppUser, ModulePermissions } from '../types';
import { hasPermission } from '../utils/evServiceLogic';

interface AddonServicesViewProps {
  addons: AddonProduct[];
  onSaveAddon: (addon: AddonProduct) => void;
  onRequestDeleteAddon: (addon: AddonProduct) => void;
  currentUser: AppUser;
  permissionsMatrix: ModulePermissions[];
}

export const AddonServicesView: React.FC<AddonServicesViewProps> = ({
  addons,
  onSaveAddon,
  onRequestDeleteAddon,
  currentUser,
  permissionsMatrix,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAddon, setEditingAddon] = useState<AddonProduct | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>('all');

  const [formData, setFormData] = useState<Partial<AddonProduct>>({
    name: '',
    code: '',
    category: 'cleaning',
    description: '',
    price: 500,
    estimatedDurationMin: 30,
    isActive: true,
    canEditAdminOnly: true,
  });

  const isAdmin = currentUser.role === 'admin';
  const canEdit = hasPermission(currentUser.role, 'addon_services', 'edit', permissionsMatrix) && isAdmin;
  const canSave = hasPermission(currentUser.role, 'addon_services', 'save', permissionsMatrix) && isAdmin;

  const handleOpenAdd = () => {
    if (!isAdmin) {
      alert('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถเพิ่มบริการเสริมได้');
      return;
    }
    setEditingAddon(null);
    setFormData({
      name: '',
      code: `EV-SRV-${Math.floor(Math.random() * 90 + 10)}`,
      category: 'cleaning',
      description: '',
      price: 500,
      estimatedDurationMin: 30,
      isActive: true,
      canEditAdminOnly: true,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (addon: AddonProduct) => {
    if (!isAdmin) {
      alert('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถแก้ไขบริการเสริมได้');
      return;
    }
    setEditingAddon(addon);
    setFormData({ ...addon });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.price) {
      alert('กรุณากรอกชื่อบริการและราคา');
      return;
    }

    const addonToSave: AddonProduct = {
      id: editingAddon ? editingAddon.id : `addon-${Date.now()}`,
      code: formData.code || `EV-${Date.now().toString().slice(-4)}`,
      name: formData.name.trim(),
      category: formData.category || 'cleaning',
      description: formData.description?.trim() || '',
      price: Number(formData.price) || 0,
      estimatedDurationMin: Number(formData.estimatedDurationMin) || 30,
      isActive: formData.isActive !== undefined ? formData.isActive : true,
      canEditAdminOnly: true,
    };

    onSaveAddon(addonToSave);
    setIsModalOpen(false);
  };

  const filteredAddons = addons.filter((a) => {
    if (filterCategory === 'all') return true;
    return a.category === filterCategory;
  });

  const getCategoryLabel = (cat: AddonProduct['category']) => {
    switch (cat) {
      case 'cleaning':
        return 'ทำความสะอาด & ล้างรถ';
      case 'hvac':
        return 'ระบบแอร์ & หม้อน้ำคอยล์ร้อน';
      case 'protection':
        return 'ปกป้อง & ฆ่าเชื้อโอโซน';
      case 'detailing':
        return 'ขัดเคลือบสี & เซรามิก';
      case 'accessories':
        return 'ยาง & อุปกรณ์เสริม';
    }
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-100">
                  ระบบบริการเสริมและผลิตภัณฑ์ดูแลรถยนต์ไฟฟ้า (Add-on Services)
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/10 text-purple-300 border border-purple-500/20">
                  เพิ่ม/แก้ไขโดย Admin เท่านั้น
                </span>
              </div>
              <p className="text-xs text-slate-400">
                จัดการรายการขาย เช่น ล้างรถ EV Nano Wash, ล้างแอร์ไอน้ำร้อน, ล้างคอยล์ร้อน, ขัดเคลือบสี, อบโอโซน
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-300 text-xs focus:outline-none cursor-pointer"
          >
            <option value="all">ทุกหมวดหมู่บริการ</option>
            <option value="cleaning">ทำความสะอาด & ล้างรถ</option>
            <option value="hvac">ระบบแอร์ & หม้อน้ำคอยล์ร้อน</option>
            <option value="protection">ปกป้อง & ฆ่าเชื้อโอโซน</option>
            <option value="detailing">ขัดเคลือบสี & เซรามิก</option>
            <option value="accessories">ยาง & อุปกรณ์เสริม</option>
          </select>

          {isAdmin ? (
            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-md shadow-emerald-600/20 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มบริการเสริมใหม่</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 whitespace-nowrap shrink-0">
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>Admin แก้ไขเท่านั้น</span>
            </div>
          )}
        </div>
      </div>

      {/* Grid of Addon Products */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredAddons.map((addon) => (
          <div
            key={addon.id}
            className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 space-y-4 flex flex-col justify-between transition-all"
          >
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-purple-500/10 text-purple-300 border border-purple-500/20">
                  {getCategoryLabel(addon.category)}
                </span>
                <span className="font-mono text-[10px] text-slate-500">{addon.code}</span>
              </div>

              <h4 className="text-sm font-bold text-slate-100 leading-snug">
                {addon.name}
              </h4>

              <p className="text-xs text-slate-400 leading-relaxed line-clamp-3">
                {addon.description}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1 text-[11px] text-slate-400">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  <span>ประมาณ {addon.estimatedDurationMin} นาที</span>
                </div>
                <div className="text-right">
                  <span className="text-base font-black text-emerald-400">
                    {addon.price.toLocaleString()}
                  </span>
                  <span className="text-xs font-semibold text-slate-400 ml-1">บาท</span>
                </div>
              </div>

              {/* Admin Actions */}
              {isAdmin && (
                <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-800/60">
                  <button
                    onClick={() => handleOpenEdit(addon)}
                    className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>แก้ไข</span>
                  </button>
                  <button
                    onClick={() => onRequestDeleteAddon(addon)}
                    className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-rose-400 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>ลบ</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Modal: Add or Edit Addon */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in">
            <div className="flex items-center justify-between p-5 border-b border-slate-800 bg-slate-950/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100">
                    {editingAddon ? 'แก้ไขบริการเสริม (Admin Only)' : 'เพิ่มบริการเสริมดูแลรถยนต์ไฟฟ้า'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    กำหนดราคา รายละเอียด และเวลาดำเนินการ
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  ชื่อบริการเสริม / แพ็กเกจดูแลรถ *
                </label>
                <input
                  type="text"
                  value={formData.name || ''}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="เช่น ล้างแอร์ไอน้ำร้อนแรงดันสูง"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">หมวดหมู่</label>
                  <select
                    value={formData.category || 'cleaning'}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                  >
                    <option value="cleaning">ทำความสะอาด & ล้างรถ</option>
                    <option value="hvac">ระบบแอร์ & หม้อน้ำคอยล์ร้อน</option>
                    <option value="protection">ปกป้อง & ฆ่าเชื้อโอโซน</option>
                    <option value="detailing">ขัดเคลือบสี & เซรามิก</option>
                    <option value="accessories">ยาง & อุปกรณ์เสริม</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    รหัสบริการ (Code)
                  </label>
                  <input
                    type="text"
                    value={formData.code || ''}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-emerald-400 mb-1">
                    ราคาขาย (บาท) *
                  </label>
                  <input
                    type="number"
                    value={formData.price || 0}
                    onChange={(e) => setFormData({ ...formData, price: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-xs font-bold focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    ระยะเวลาดำเนินการ (นาที)
                  </label>
                  <input
                    type="number"
                    value={formData.estimatedDurationMin || 30}
                    onChange={(e) => setFormData({ ...formData, estimatedDurationMin: parseInt(e.target.value) || 30 })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  คำอธิบายบริการและจุดเด่นสำหรับรถ EV
                </label>
                <textarea
                  rows={3}
                  value={formData.description || ''}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="เช่น ทำความสะอาดแผงระบายความร้อนหม้อน้ำแบตเตอรี่ เพิ่มประสิทธิภาพความเย็น..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-emerald-500 resize-none"
                />
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-slate-100 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
                >
                  บันทึกบริการเสริม
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
