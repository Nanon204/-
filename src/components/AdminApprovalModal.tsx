import React, { useState } from 'react';
import { ShieldAlert, Lock, CheckCircle2, X } from 'lucide-react';
import { User } from '../types';

interface AdminApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string, supervisorName: string) => void;
  actionType: 'delete' | 'edit';
  title: string;
  description: string;
  currentUser: User | null;
}

export const AdminApprovalModal: React.FC<AdminApprovalModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  actionType,
  title,
  description,
  currentUser,
}) => {
  const [adminPassword, setAdminPassword] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // If current user is admin, allow password 'admin123' or their session
    // Or if manager/staff requested, an admin supervisor must authorize
    if (adminPassword !== 'admin123' && adminPassword !== 'admin') {
      setError('รหัสผ่านผู้ดูแลระบบ (Admin) ไม่ถูกต้อง');
      return;
    }

    if (!reason.trim()) {
      setError('กรุณาระบุเหตุผลการดำเนินการเพื่อบันทึกประวัติ (Audit Trail)');
      return;
    }

    const supervisor = currentUser?.role === 'admin' ? currentUser.name : 'ศิริชัย วิริยะกิจ (Admin Supervisor)';
    onConfirm(reason.trim(), supervisor);
    setAdminPassword('');
    setReason('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-800 bg-slate-950/50">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl ${actionType === 'delete' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'}`}>
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                {actionType === 'delete' ? 'ยืนยันสิทธิ์ลบข้อมูล (Admin Only)' : 'ยืนยันสิทธิ์แก้ไขข้อมูลสำคัญ (Admin Only)'}
              </h3>
              <p className="text-[11px] text-slate-400">ระบบรักษาความปลอดภัยและการตรวจสอบสิทธิ์</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="bg-slate-950/80 border border-slate-800/80 rounded-xl p-3.5 space-y-1">
            <h4 className="text-xs font-semibold text-slate-200">{title}</h4>
            <p className="text-xs text-slate-400 leading-relaxed">{description}</p>
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              รหัสผ่านผู้ดูแลระบบ (Admin Password เพื่อยืนยันสิทธิ์)
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="ระบุรหัสผ่าน Admin (เช่น admin123)"
                className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                required
                autoFocus
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              * ต้องได้รับอนุมัติจากผู้ดูแลระบบสูงสุด (Admin) เท่านั้น
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              เหตุผลในการ{actionType === 'delete' ? 'ลบข้อมูล' : 'แก้ไขข้อมูล'}
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="ระบุเหตุผลเพื่อบันทึกประวัติ Audit Log..."
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 text-xs focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 resize-none"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className={`flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg transition-all shadow-md cursor-pointer ${
                actionType === 'delete'
                  ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
                  : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>ยืนยันการ{actionType === 'delete' ? 'ลบข้อมูล' : 'บันทึกแก้ไข'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
