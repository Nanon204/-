import React, { useState } from 'react';
import {
  Shield,
  Zap,
  Lock,
  UserCheck,
  ArrowRight,
  Car,
  CheckCircle2,
  UserPlus,
  Phone,
  Briefcase,
  AlertCircle,
} from 'lucide-react';
import { User, OrganizationSettings } from '../types';
import { EMPLOYEE_POSITIONS } from '../utils/evServiceLogic';

interface LoginModalProps {
  onLogin: (user: User) => void;
  onRegisterUser: (newUser: User) => void;
  allUsers: User[];
  orgName?: string;
  settings?: OrganizationSettings;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  onLogin,
  onRegisterUser,
  allUsers,
  orgName,
  settings,
}) => {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');

  // Login form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  // Register form state
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPosition, setRegPosition] = useState<string>(EMPLOYEE_POSITIONS[2]);
  const [regSuccess, setRegSuccess] = useState('');

  const handleCustomLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmed = username.trim().toLowerCase();
    const found = allUsers.find((u) => u.username.toLowerCase() === trimmed);

    if (!found) {
      setError('ไม่พบชื่อผู้ใช้งานนี้ในระบบ กรุณาตรวจสอบหรือสมัครสมาชิกใหม่');
      return;
    }

    // Check password
    const validPassword = found.password || `${trimmed}123`;
    if (password.trim() === '' || password !== validPassword) {
      setError(`รหัสผ่านไม่ถูกต้อง (สำหรับบัญชีเริ่มต้นคือ ${trimmed}123)`);
      return;
    }

    onLogin(found);
  };

  const handleQuickSelect = (user: User) => {
    setUsername(user.username);
    setPassword(user.password || `${user.username}123`);
    onLogin(user);
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setRegSuccess('');

    const cleanUsername = regUsername.trim().toLowerCase();
    if (!cleanUsername || !regPassword.trim() || !regName.trim() || !regPhone.trim()) {
      setError('กรุณากรอกข้อมูลให้ครบถ้วนทุกช่อง');
      return;
    }

    // Check duplicate username
    const duplicate = allUsers.some((u) => u.username.toLowerCase() === cleanUsername);
    if (duplicate) {
      setError(`ชื่อผู้ใช้ "${cleanUsername}" มีอยู่ในระบบแล้ว กรุณาใช้ชื่ออื่น`);
      return;
    }

    // REQUIREMENT: กำหนดสิทธิ์ให้ username ใหม่จะต้องเป็น staff โดยสิทธิ์จะไปเปลี่ยนให้โดย admin เท่านั้น
    const newUser: User = {
      id: `u-${Date.now()}`,
      username: cleanUsername,
      password: regPassword.trim(),
      name: regName.trim(),
      phone: regPhone.trim(),
      role: 'staff', // STRICTLY STAFF
      position: regPosition.trim() || EMPLOYEE_POSITIONS[2],
      registeredAt: new Date().toISOString(),
    };

    onRegisterUser(newUser);
    setRegSuccess(`เพิ่มพนักงานใหม่สำเร็จ! บัญชี "${cleanUsername}" (${newUser.position}) ได้รับสิทธิ์ Staff เรียบร้อยแล้ว`);

    setTimeout(() => {
      onLogin(newUser);
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/90 backdrop-blur-md p-4">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header Banner - Sleek Dark Gray with Emerald/Teal Accent referencing Organization Settings */}
        <div className="bg-gradient-to-r from-zinc-800 via-zinc-850 to-neutral-800 p-6 text-white text-center relative border-b border-zinc-700/60 overflow-hidden">
          <div className="absolute -right-6 -bottom-6 w-32 h-32 bg-emerald-500/10 rounded-full blur-xl pointer-events-none" />
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-zinc-800/90 border border-emerald-500/40 mb-3 shadow-lg shadow-black/40 overflow-hidden">
            {settings?.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt="Logo"
                className="w-full h-full object-contain p-2"
              />
            ) : (
              <Zap className="w-8 h-8 text-emerald-400 fill-emerald-400" />
            )}
          </div>
          <h2 className="text-xl font-bold tracking-tight text-zinc-100">
            {settings?.name || orgName || 'ระบบบริหารจัดการศูนย์รถยนต์'}
          </h2>
          {settings?.branch && (
            <p className="text-xs text-emerald-400 mt-1 font-medium">
              สาขา: {settings.branch}
            </p>
          )}
          <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-900/80 text-[11px] text-emerald-300 border border-emerald-500/30">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            ระบบเชื่อมต่อ Google Sheets Web App & LINE OA
          </div>
        </div>

        {/* Tab Switcher: Login vs Register */}
        <div className="grid grid-cols-2 p-1.5 bg-zinc-950/70 border-b border-zinc-800 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setActiveTab('login');
              setError('');
            }}
            className={`py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'login'
                ? 'bg-zinc-800 text-emerald-400 shadow-sm border border-zinc-700'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>เข้าสู่ระบบ (Sign In)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('register');
              setError('');
            }}
            className={`py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'register'
                ? 'bg-zinc-800 text-emerald-400 shadow-sm border border-zinc-700'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>เพิ่มพนักงานใหม่</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5 bg-zinc-900">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {regSuccess && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{regSuccess}</span>
            </div>
          )}

          {activeTab === 'login' ? (
            /* Login Form */
            <form onSubmit={handleCustomLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  ชื่อผู้ใช้งาน (Username)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="กรอกชื่อผู้ใช้งาน (Username)"
                    className="w-full pl-9 pr-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-colors"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  รหัสผ่าน (Password)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่าน"
                    className="w-full pl-9 pr-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-colors"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-600 text-white font-semibold text-sm rounded-xl shadow-lg shadow-emerald-900/30 transition-all cursor-pointer"
              >
                <span>เข้าสู่ระบบ (Sign In)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            /* Register Staff Form */
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                  <span>เพิ่มพนักงานใหม่</span>
                </h3>
                <span className="text-[11px] text-zinc-400">สิทธิ์เริ่มต้น Staff</span>
              </div>
              <div className="p-3 rounded-xl bg-zinc-950 border border-emerald-500/30 text-[11px] text-zinc-300 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-emerald-400">
                  <Shield className="w-3.5 h-3.5" />
                  <span>ระบบสิทธิ์พนักงาน (Staff Policy)</span>
                </div>
                <p className="text-zinc-400 leading-relaxed">
                  บัญชีที่เพิ่มใหม่ทุกคนจะได้รับสิทธิ์เป็น <b>Staff</b> เริ่มต้นทันที และการปรับเปลี่ยนสิทธิ์ (เช่น เลื่อนขั้นเป็น Manager หรือ Admin) จะทำได้โดย <b>Admin เท่านั้น</b>
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  กำหนดชื่อผู้ใช้งาน (Username) *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="เช่น tech_somchai"
                    className="w-full pl-9 pr-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  กำหนดรหัสผ่าน (Password) *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type="password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="อย่างน้อย 4 ตัวอักษร"
                    className="w-full pl-9 pr-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    ชื่อ-นามสกุล พนักงาน *
                  </label>
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="เช่น ธนากร มั่นคง"
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    หมายเลขโทรศัพท์ *
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                      <Phone className="w-3.5 h-3.5" />
                    </div>
                    <input
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="081-234-5678"
                      className="w-full pl-8 pr-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-employee-position"
                  className="block text-xs font-medium text-zinc-300 mb-1"
                >
                  ตำแหน่งพนักงาน *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-400">
                    <Briefcase className="w-3.5 h-3.5" />
                  </div>
                  <select
                    id="reg-employee-position"
                    value={regPosition}
                    onChange={(e) => setRegPosition(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer"
                    required
                  >
                    {EMPLOYEE_POSITIONS.map((pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-600 text-white font-semibold text-xs rounded-xl shadow-lg shadow-emerald-900/30 transition-all cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>เพิ่มพนักงานใหม่</span>
                </button>
              </div>
            </form>
          )}

          {/* Footer note */}
          <div className="text-center pt-2">
            <span className="text-[11px] text-zinc-400 flex items-center justify-center gap-1.5">
              <Car className="w-3.5 h-3.5 text-emerald-400" />
              ระบบบริหารจัดการศูนย์รถยนต์มาตรฐานระดับสากล
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
