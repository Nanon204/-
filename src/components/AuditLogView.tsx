import React, { useState, useMemo } from 'react';
import {
  History,
  ShieldAlert,
  Search,
  Filter,
  User,
  Clock,
  FileText,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Briefcase,
  Users,
} from 'lucide-react';
import { AuditLog, User as AppUser } from '../types';

interface AuditLogViewProps {
  logs: AuditLog[];
  currentUser: AppUser;
  users?: AppUser[];
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({ logs, currentUser, users = [] }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterAction, setFilterAction] = useState<string>('all');
  const [selectedStaff, setSelectedStaff] = useState<string>('all');

  // Build employee list with unique staff and their positions
  const staffOptions = React.useMemo(() => {
    if (users && users.length > 0) {
      return users.map((u) => ({
        id: u.id,
        name: u.name,
        position: u.position || (u.role === 'admin' ? 'ผู้ดูแลระบบ' : u.role === 'manager' ? 'หัวหน้างาน' : 'พนักงาน'),
        role: u.role,
      }));
    }
    // Fallback extract from logs
    const seen = new Set<string>();
    const list: { id: string; name: string; position: string; role: string }[] = [];
    logs.forEach((l) => {
      if (!seen.has(l.userName)) {
        seen.add(l.userName);
        list.push({
          id: l.userId,
          name: l.userName,
          position: l.userRole.toUpperCase(),
          role: l.userRole,
        });
      }
    });
    return list;
  }, [users, logs]);

  const filteredLogs = logs.filter((log) => {
    const matchesSearch =
      log.userName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.module.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.targetSummary.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.details.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesAction = filterAction === 'all' || log.action === filterAction;

    const matchesStaff =
      selectedStaff === 'all' ||
      log.userId === selectedStaff ||
      log.userName.toLowerCase().includes(selectedStaff.toLowerCase());

    return matchesSearch && matchesAction && matchesStaff;
  });

  const getActionBadge = (action: AuditLog['action']) => {
    switch (action) {
      case 'create':
        return { label: 'สร้างใหม่ (Create)', bg: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' };
      case 'update':
        return { label: 'แก้ไข (Update)', bg: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30' };
      case 'delete':
        return { label: 'ลบข้อมูล (Delete)', bg: 'bg-rose-500/15 text-rose-400 border-rose-500/30' };
      case 'admin_approval':
        return { label: 'ยืนยันสิทธิ์ Admin', bg: 'bg-purple-500/15 text-purple-400 border-purple-500/30' };
      case 'sync':
        return { label: 'ซิงค์ Google Sheets', bg: 'bg-teal-500/15 text-teal-400 border-teal-500/30' };
    }
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400">
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-100">
                  ระบบตรวจสอบประวัติการแก้ไขข้อมูล (Audit Trail Log)
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/10 text-purple-300 border border-purple-500/20">
                  เฉพาะ Admin เท่านั้น
                </span>
              </div>
              <p className="text-xs text-slate-400">
                บันทึกประวัติการสร้าง แก้ไข ลบ และการอนุมัติสิทธิ์ พร้อมวันเวลาและผู้ดำเนินการ
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหาชื่อผู้ใช้, โมดูล, รายละเอียด..."
              className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-purple-500"
            />
          </div>

          {/* Dropdown: รายชื่อพนักงานและตำแหน่งสำหรับตรวจสอบประวัติ */}
          <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1.5 rounded-xl border border-slate-800">
            <Users className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            <select
              value={selectedStaff}
              onChange={(e) => setSelectedStaff(e.target.value)}
              className="bg-transparent text-slate-200 text-xs focus:outline-none cursor-pointer max-w-[210px]"
              title="เลือกรายชื่อพนักงานและตำแหน่งเพื่อตรวจสอบประวัติการแก้ไข"
            >
              <option value="all" className="bg-slate-900 text-slate-300">
                พนักงานและตำแหน่งทั้งหมด ({staffOptions.length} ท่าน)
              </option>
              {staffOptions.map((st) => (
                <option key={st.id} value={st.name} className="bg-slate-900 text-slate-100">
                  {st.name} — {st.position}
                </option>
              ))}
            </select>
          </div>

          <select
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-300 text-xs focus:outline-none cursor-pointer"
          >
            <option value="all">ทุกการกระทำ (Actions)</option>
            <option value="create">สร้างใหม่</option>
            <option value="update">แก้ไขข้อมูล</option>
            <option value="delete">ลบข้อมูล</option>
            <option value="admin_approval">การอนุมัติ Admin</option>
            <option value="sync">ซิงค์ Google Sheets</option>
          </select>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 font-semibold border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">วันเวลา (Timestamp)</th>
                <th className="px-4 py-3">ผู้ดำเนินการ (User)</th>
                <th className="px-4 py-3">โมดูล (Module)</th>
                <th className="px-4 py-3">การกระทำ (Action)</th>
                <th className="px-4 py-3">เป้าหมายข้อมูล (Target)</th>
                <th className="px-4 py-3">รายละเอียด (Details)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    <History className="w-8 h-8 mx-auto text-slate-700 mb-2" />
                    ไม่พบประวัติการแก้ไขข้อมูลตามเงื่อนไขค้นหา
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const badge = getActionBadge(log.action);
                  return (
                    <tr key={log.id} className="hover:bg-slate-850/50 transition-colors">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {log.timestamp}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-200">{log.userName}</div>
                        <span className="text-[10px] text-purple-400 uppercase font-mono">
                          {log.userRole}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-300 font-medium">
                        {log.module}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${badge.bg}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-200 font-medium max-w-xs truncate">
                        {log.targetSummary}
                      </td>
                      <td className="px-4 py-3 text-slate-400 max-w-sm truncate">
                        {log.details}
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
