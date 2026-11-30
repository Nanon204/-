import React, { useState, useMemo } from 'react';
import {
  HeartHandshake,
  Star,
  Plus,
  AlertCircle,
  CheckCircle2,
  Clock,
  User,
  Phone,
  Car,
  MessageSquare,
  Smile,
  Meh,
  Frown,
  X,
  Sliders,
  Edit2,
  Trash2,
  Check,
  Send,
  Copy,
  ExternalLink,
} from 'lucide-react';
import {
  CSATRating,
  Vehicle,
  User as AppUser,
  ModulePermissions,
  CSATCriterion,
  LineCSATSurveyInvite,
  LineOASettings,
  Appointment,
} from '../types';
import {
  normalizePlate,
  calculateCSATMetrics,
  hasPermission,
  formatLineCsatSurveyMessage,
} from '../utils/evServiceLogic';

interface CSATViewProps {
  ratings: CSATRating[];
  vehicles: Vehicle[];
  onSaveRating: (rating: CSATRating) => void;
  onUpdateComplaintStatus: (ratingId: string, status: NonNullable<CSATRating['complaintStatus']>, resolutionNote?: string) => void;
  currentUser: AppUser;
  permissionsMatrix: ModulePermissions[];
  csatCriteria?: CSATCriterion[];
  onSaveCsatCriteria?: (criteria: CSATCriterion[]) => void;
  lineCsatInvites?: LineCSATSurveyInvite[];
  lineSettings?: LineOASettings;
  appointments?: Appointment[];
  onCreateLineCsatInvite?: (params: {
    licensePlate: string;
    customerName: string;
    phone: string;
    carModel: string;
    appointmentId?: string;
  }) => LineCSATSurveyInvite;
  onOpenLineSurveyModal?: (invite?: LineCSATSurveyInvite | null) => void;
}

export const CSATView: React.FC<CSATViewProps> = ({
  ratings,
  vehicles,
  onSaveRating,
  onUpdateComplaintStatus,
  currentUser,
  permissionsMatrix,
  csatCriteria = [],
  onSaveCsatCriteria,
  lineCsatInvites = [],
  lineSettings,
  appointments = [],
  onCreateLineCsatInvite,
  onOpenLineSurveyModal,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCriteriaModalOpen, setIsCriteriaModalOpen] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'complaints' | 'compliments'>('all');

  // Form states
  const [plateInput, setPlateInput] = useState('');
  const [matchedVehicle, setMatchedVehicle] = useState<Vehicle | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');

  // Dynamic Rating Scores map: criterionId -> score (1..5)
  const [dynamicScores, setDynamicScores] = useState<Record<string, number>>({});

  const [comment, setComment] = useState('');
  const [isComplaint, setIsComplaint] = useState(false);
  const [complaintCategory, setComplaintCategory] = useState<CSATRating['complaintCategory']>('delay');

  // Resolution modal state
  const [resolvingRating, setResolvingRating] = useState<CSATRating | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');

  // Admin Criteria Edit Form State
  const [editingCriterion, setEditingCriterion] = useState<CSATCriterion | null>(null);
  const [newCritName, setNewCritName] = useState('');
  const [newCritDesc, setNewCritDesc] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteCritId, setConfirmDeleteCritId] = useState<string | null>(null);

  // LINE OA CSAT Integration State
  const [isLineSendModalOpen, setIsLineSendModalOpen] = useState(false);
  const [showLineInvitesPanel, setShowLineInvitesPanel] = useState(true);
  const [lineTargetPlate, setLineTargetPlate] = useState('');
  const [lineTargetName, setLineTargetName] = useState('');
  const [lineTargetPhone, setLineTargetPhone] = useState('');
  const [lineTargetModel, setLineTargetModel] = useState('');
  const [lineTargetAppId, setLineTargetAppId] = useState<string | undefined>(undefined);
  const [latestSentInvite, setLatestSentInvite] = useState<LineCSATSurveyInvite | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [lineModalError, setLineModalError] = useState<string | null>(null);

  const canSave = hasPermission(currentUser.role, 'csat', 'save', permissionsMatrix);
  const isAdmin = currentUser.role === 'admin';
  const metrics = calculateCSATMetrics(ratings);

  const activeCriteria = useMemo(() => {
    return csatCriteria.filter((c) => c.isActive);
  }, [csatCriteria]);

  const handleOpenNewModal = () => {
    // Initialize scores for all active criteria to 5
    const initialScores: Record<string, number> = {};
    activeCriteria.forEach((c) => {
      initialScores[c.id] = 5;
    });
    setDynamicScores(initialScores);
    setPlateInput('');
    setMatchedVehicle(null);
    setCustomerName('');
    setPhone('');
    setComment('');
    setIsComplaint(false);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handlePlateChange = (val: string) => {
    setPlateInput(val);
    const norm = normalizePlate(val);
    const found = vehicles.find((v) => normalizePlate(v.licensePlate) === norm);
    if (found) {
      setMatchedVehicle(found);
      setCustomerName(found.customerName);
      setPhone(found.phone);
    } else {
      setMatchedVehicle(null);
    }
  };

  const handleScoreChange = (criterionId: string, score: number) => {
    setDynamicScores((prev) => ({
      ...prev,
      [criterionId]: score,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plateInput.trim()) {
      setFormError('กรุณากรอกทะเบียนรถยนต์');
      return;
    }
    setFormError(null);

    const scoreValues = Object.values(dynamicScores);
    const avg =
      scoreValues.length > 0
        ? Math.round((scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length) * 10) / 10
        : 5.0;

    const newRating: CSATRating = {
      id: `csat-${Date.now()}`,
      licensePlate: plateInput.trim(),
      customerName: customerName.trim() || 'ลูกค้า EV',
      phone: phone.trim() || '-',
      ratingScores: dynamicScores,
      ratingServiceQuality: scoreValues[0] || 5,
      ratingTechnicianKnowledge: scoreValues[1] || 5,
      ratingSpeedAndTimeliness: scoreValues[2] || 5,
      ratingFacilityCleanliness: scoreValues[3] || 5,
      ratingStaffHospitality: scoreValues[4] || 5,
      averageRating: avg,
      comment: comment.trim(),
      isComplaint,
      complaintCategory: isComplaint ? complaintCategory : undefined,
      complaintStatus: isComplaint ? 'pending' : undefined,
      createdAt: new Date().toISOString().split('T')[0],
    };

    onSaveRating(newRating);
    setIsModalOpen(false);
  };

  const handleConfirmResolution = () => {
    if (resolvingRating && resolutionNote.trim()) {
      onUpdateComplaintStatus(resolvingRating.id, 'resolved', resolutionNote.trim());
      setResolvingRating(null);
      setResolutionNote('');
    }
  };

  const handleOpenLineSendModal = () => {
    const firstApp = appointments[0];
    setLineTargetPlate(firstApp?.licensePlate || vehicles[0]?.licensePlate || '');
    setLineTargetName(firstApp?.customerName || vehicles[0]?.customerName || '');
    setLineTargetPhone(firstApp?.phone || vehicles[0]?.phone || '');
    setLineTargetModel(
      firstApp?.carModel ||
        (vehicles[0] ? `${vehicles[0].brand} ${vehicles[0].model}` : '')
    );
    setLineTargetAppId(firstApp?.id);
    setLatestSentInvite(null);
    setLineModalError(null);
    setIsLineSendModalOpen(true);
  };

  const handleLinePlateLookup = (val: string) => {
    setLineTargetPlate(val);
    const norm = normalizePlate(val);
    if (!norm) {
      setLineTargetAppId(undefined);
      return;
    }
    const app = appointments.find((a) => normalizePlate(a.licensePlate) === norm);
    const veh = vehicles.find((v) => normalizePlate(v.licensePlate) === norm);
    if (veh) {
      setLineTargetName(veh.customerName);
      setLineTargetPhone(veh.phone);
      setLineTargetModel(`${veh.brand} ${veh.model}`);
    }
    if (app) {
      setLineTargetAppId(app.id);
      if (!veh) {
        setLineTargetName(app.customerName);
        setLineTargetPhone(app.phone);
        setLineTargetModel(app.carModel);
      }
    }
  };

  const handleSubmitSendLineCsat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lineTargetPlate.trim()) {
      setLineModalError('กรุณากรอกหมายเลขทะเบียนรถ');
      return;
    }
    if (!onCreateLineCsatInvite) return;
    setLineModalError(null);
    const created = onCreateLineCsatInvite({
      licensePlate: lineTargetPlate.trim(),
      customerName: lineTargetName.trim() || 'ลูกค้าศูนย์บริการ',
      phone: lineTargetPhone.trim() || '-',
      carModel: lineTargetModel.trim() || 'รถยนต์ลูกค้า',
      appointmentId: lineTargetAppId,
    });
    setLatestSentInvite(created);
  };

  const handleCopySurveyUrl = async (invite: LineCSATSurveyInvite) => {
    try {
      await navigator.clipboard.writeText(invite.surveyUrl);
    } catch {
      // Fallback ignored in restricted frames
    }
    setCopiedToken(invite.token);
    setTimeout(() => setCopiedToken(null), 2200);
  };

  // Admin criteria management handlers
  const handleSaveCriterion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCritName.trim() || !onSaveCsatCriteria) return;

    if (editingCriterion) {
      const updated = csatCriteria.map((c) =>
        c.id === editingCriterion.id
          ? {
              ...c,
              name: newCritName.trim(),
              description: newCritDesc.trim(),
            }
          : c
      );
      onSaveCsatCriteria(updated);
      setEditingCriterion(null);
    } else {
      const newItem: CSATCriterion = {
        id: `crit-${Date.now()}`,
        name: newCritName.trim(),
        description: newCritDesc.trim(),
        isActive: true,
      };
      onSaveCsatCriteria([...csatCriteria, newItem]);
    }

    setNewCritName('');
    setNewCritDesc('');
  };

  const handleToggleCriterionActive = (id: string) => {
    if (!onSaveCsatCriteria) return;
    const updated = csatCriteria.map((c) =>
      c.id === id ? { ...c, isActive: !c.isActive } : c
    );
    onSaveCsatCriteria(updated);
  };

  const handleDeleteCriterion = (id: string) => {
    if (!onSaveCsatCriteria) return;
    if (confirmDeleteCritId === id) {
      onSaveCsatCriteria(csatCriteria.filter((c) => c.id !== id));
      setConfirmDeleteCritId(null);
    } else {
      setConfirmDeleteCritId(id);
    }
  };

  const filteredRatings = ratings.filter((r) => {
    if (filterType === 'complaints') return r.isComplaint;
    if (filterType === 'compliments') return !r.isComplaint && r.averageRating >= 4;
    return true;
  });

  const renderStars = (score: number) => {
    return (
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((s) => (
          <Star
            key={s}
            className={`w-3.5 h-3.5 ${
              s <= Math.round(score)
                ? 'text-amber-400 fill-amber-400'
                : 'text-zinc-700'
            }`}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Title & Action Toolbar */}
      <div className="flex flex-col gap-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-zinc-100">
                ระบบสอบถามและตรวจเช็คความพึงพอใจลูกค้า (CSAT & Feedback)
              </h2>
              <p className="text-xs text-zinc-400">
                ประเมินคะแนนการบริการตามเกณฑ์มาตรฐาน เชื่อมโยงแบบสอบถาม LINE OA และติดตามการแก้ไขข้อร้องเรียน
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onCreateLineCsatInvite && (
              <button
                type="button"
                onClick={handleOpenLineSendModal}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#06C755]/20 hover:bg-[#06C755]/30 text-[#06C755] border border-[#06C755]/40 transition-all cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4" />
                <span>ส่งแบบสอบถามผ่าน LINE OA</span>
              </button>
            )}

            {onOpenLineSurveyModal && (
              <button
                type="button"
                onClick={() =>
                  onOpenLineSurveyModal(
                    lineCsatInvites.find((inv) => inv.status === 'sent') || null
                  )
                }
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 transition-all cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>หน้าแบบสอบถามลูกค้า (LINE OA)</span>
              </button>
            )}

            {canSave && (
              <button
                onClick={handleOpenNewModal}
                className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-emerald-900/30 transition-all cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>บันทึกผลประเมิน</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-zinc-800/80">
          <div className="flex items-center bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
            <button
              onClick={() => setFilterType('all')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap ${
                filterType === 'all' ? 'bg-zinc-800 text-zinc-100 font-bold' : 'text-zinc-400'
              }`}
            >
              ทั้งหมด ({ratings.length})
            </button>
            <button
              onClick={() => setFilterType('compliments')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap ${
                filterType === 'compliments' ? 'bg-emerald-600/30 text-emerald-300 font-bold' : 'text-zinc-400'
              }`}
            >
              ความประทับใจ
            </button>
            <button
              onClick={() => setFilterType('complaints')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer whitespace-nowrap ${
                filterType === 'complaints' ? 'bg-rose-600/30 text-rose-300 font-bold' : 'text-zinc-400'
              }`}
            >
              ข้อร้องเรียน ({ratings.filter((r) => r.isComplaint).length})
            </button>
          </div>

          {isAdmin && (
            <button
              onClick={() => setIsCriteriaModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-all cursor-pointer whitespace-nowrap"
            >
              <Sliders className="w-3.5 h-3.5 text-amber-400" />
              <span>จัดการเกณฑ์การประเมิน ({csatCriteria.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs text-zinc-400 block">คะแนนเฉลี่ยรวมทุกเกณฑ์</span>
            <div className="text-2xl font-black text-amber-400 mt-1 flex items-center gap-2">
              <span>{metrics.averageScore}</span>
              <span className="text-xs text-zinc-500 font-normal">/ 5.0</span>
            </div>
            <div className="mt-1">{renderStars(metrics.averageScore)}</div>
          </div>
          <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Star className="w-6 h-6 fill-amber-400" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs text-zinc-400 block">อัตราความพึงพอใจ (CSAT %)</span>
            <div className="text-2xl font-black text-emerald-400 mt-1">
              {metrics.satisfactionRate}%
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block">
              ลูกค้าให้คะแนน 4-5 ดาว
            </span>
          </div>
          <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Smile className="w-6 h-6" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs text-zinc-400 block">ข้อร้องเรียนทั้งหมด</span>
            <div className="text-2xl font-black text-rose-400 mt-1">
              {metrics.complaintCount}
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block">
              แก้ไขสำเร็จแล้ว {ratings.filter((r) => r.isComplaint && r.complaintStatus === 'resolved').length} เรื่อง
            </span>
          </div>
          <div className="p-3 rounded-2xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <AlertCircle className="w-6 h-6" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs text-zinc-400 block">อัตราการคลี่คลายปัญหา</span>
            <div className="text-2xl font-black text-cyan-400 mt-1">
              {metrics.complaintCount > 0
                ? Math.round(
                    (ratings.filter((r) => r.isComplaint && r.complaintStatus === 'resolved').length /
                      metrics.complaintCount) *
                      100
                  )
                : 100}%
            </div>
            <span className="text-[11px] text-zinc-400 mt-0.5 block">
              ข้อร้องเรียนที่ได้รับการแก้ไข
            </span>
          </div>
          <div className="p-3 rounded-2xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* LINE OA Survey Tracking Panel */}
      {(lineCsatInvites.length > 0 || onCreateLineCsatInvite) && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-lg">
          <div className="px-5 py-3.5 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-[#06C755]/15 text-[#06C755] border border-[#06C755]/30">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-zinc-100">
                  การเชื่อมโยงแบบสอบถามความพึงพอใจผ่าน LINE Official Account ({lineSettings?.lineOfficialId || '@evprocare'})
                </h3>
                <p className="text-[11px] text-zinc-400">
                  ส่งลิงก์ให้ลูกค้าประเมินจาก LINE OA ได้โดยตรง (ตอบแล้ว {lineCsatInvites.filter((i) => i.status === 'completed').length} / ส่งทั้งหมด {lineCsatInvites.length} รายการ)
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowLineInvitesPanel((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 font-medium cursor-pointer"
            >
              {showLineInvitesPanel ? 'ซ่อนรายการ LINE OA' : `ดูรายการ LINE OA (${lineCsatInvites.length})`}
            </button>
          </div>

          {showLineInvitesPanel && (
            <div className="p-4 space-y-2.5">
              {lineCsatInvites.length === 0 ? (
                <div className="py-6 text-center text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-xl">
                  ยังไม่มีประวัติการส่งลิงก์แบบสอบถามผ่าน LINE OA กด &quot;ส่งแบบสอบถามผ่าน LINE OA&quot; ด้านบนเพื่อเริ่มต้น
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {lineCsatInvites.map((inv) => {
                    const isDone = inv.status === 'completed';
                    return (
                      <div
                        key={inv.id}
                        className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-zinc-100">{inv.licensePlate}</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                isDone
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {isDone ? 'ลูกค้าประเมินแล้ว ✓' : 'รอตอบกลับจาก LINE OA'}
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-300 truncate">
                            {inv.customerName} · {inv.carModel}
                          </div>
                          <div className="text-[10px] text-zinc-500 font-mono">
                            Token: {inv.token} · ส่งโดย {inv.sentBy}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopySurveyUrl(inv)}
                            className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            {copiedToken === inv.token ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span className="text-emerald-400">คัดลอกแล้ว</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>คัดลอกลิงก์</span>
                              </>
                            )}
                          </button>

                          {onOpenLineSurveyModal && !isDone && (
                            <button
                              type="button"
                              onClick={() => onOpenLineSurveyModal(inv)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#06C755]/20 hover:bg-[#06C755]/30 text-[#06C755] border border-[#06C755]/40 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              เปิดแบบสอบถาม
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Ratings Table View (รูปแบบแถว/ตาราง) */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-lg">
        <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-zinc-200">
            ตารางบันทึกความพึงพอใจและข้อร้องเรียน ({filteredRatings.length} รายการ)
          </span>
          <span className="text-[11px] text-zinc-400">
            เรียงตามรายการล่าสุด · กด &quot;แก้ไขข้อร้องเรียน&quot; เพื่อบันทึกแนวทางคลี่คลายปัญหา
          </span>
        </div>

        {filteredRatings.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <HeartHandshake className="w-10 h-10 text-zinc-600 mx-auto" />
            <div className="text-sm font-bold text-zinc-200">
              ไม่มีรายการประเมินในหมวดหมู่นี้
            </div>
            <p className="text-xs text-zinc-400">
              ลองเปลี่ยนตัวกรองด้านบน หรือบันทึกผลประเมินความพึงพอใจรายการใหม่
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[960px]">
              <thead className="bg-zinc-950 border-b border-zinc-800 text-[11px] uppercase tracking-wide text-zinc-400">
                <tr>
                  <th className="py-3 px-3.5 font-semibold whitespace-nowrap">ทะเบียนรถ / วันที่</th>
                  <th className="py-3 px-3.5 font-semibold whitespace-nowrap">ลูกค้า / เบอร์โทร</th>
                  <th className="py-3 px-3.5 font-semibold whitespace-nowrap">คะแนนเฉลี่ย & รายเกณฑ์</th>
                  <th className="py-3 px-3.5 font-semibold whitespace-nowrap">ความคิดเห็น / ข้อเสนอแนะ</th>
                  <th className="py-3 px-3.5 font-semibold whitespace-nowrap">ประเภท & สถานะเรื่อง</th>
                  <th className="py-3 px-3.5 font-semibold text-right whitespace-nowrap">การจัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800 text-xs">
                {filteredRatings.map((item) => {
                  const scoreItems =
                    item.ratingScores && Object.keys(item.ratingScores).length > 0
                      ? Object.entries(item.ratingScores).map(([cId, score]) => {
                          const crit = csatCriteria.find((c) => c.id === cId);
                          return {
                            label: crit ? crit.name.split(' ')[0] : 'เกณฑ์',
                            val: score,
                          };
                        })
                      : [
                          { label: 'คุณภาพ', val: item.ratingServiceQuality },
                          { label: 'ความรู้ช่าง', val: item.ratingTechnicianKnowledge },
                          { label: 'ความเร็ว', val: item.ratingSpeedAndTimeliness },
                          { label: 'สถานที่', val: item.ratingFacilityCleanliness },
                          { label: 'บริการ', val: item.ratingStaffHospitality },
                        ];

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        item.isComplaint
                          ? 'bg-rose-950/15 hover:bg-rose-950/25'
                          : 'hover:bg-zinc-950/60'
                      }`}
                    >
                      {/* ทะเบียนรถ / วันที่ */}
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <div className="font-mono font-bold text-sm text-zinc-100">
                          {item.licensePlate}
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono tabular-nums mt-0.5">
                          {item.createdAt}
                        </div>
                        {item.source === 'line_oa' && (
                          <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#06C755]/15 text-[#06C755] border border-[#06C755]/30 text-[10px] font-bold">
                            <MessageSquare className="w-3 h-3" />
                            <span>ส่งจาก LINE OA</span>
                          </div>
                        )}
                      </td>

                      {/* ลูกค้า / เบอร์โทร */}
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <div className="font-semibold text-zinc-200 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                          <span>{item.customerName}</span>
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono tabular-nums mt-0.5">
                          {item.phone}
                        </div>
                      </td>

                      {/* คะแนนเฉลี่ย & รายเกณฑ์ */}
                      <td className="py-3.5 px-4 align-top min-w-[230px]">
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums font-black text-sm text-amber-400">
                            {item.averageRating} / 5.0
                          </span>
                          {renderStars(item.averageRating)}
                        </div>
                        <div className="mt-1.5 text-[11px] text-zinc-400 leading-relaxed">
                          {scoreItems.map((s, idx) => (
                            <span key={`${s.label}-${idx}`} className="inline-block mr-2.5 whitespace-nowrap">
                              {s.label}:{' '}
                              <span className="font-mono tabular-nums font-semibold text-amber-400">
                                {s.val}★
                              </span>
                            </span>
                          ))}
                        </div>
                      </td>

                      {/* ความคิดเห็น / ข้อเสนอแนะ */}
                      <td className="py-3.5 px-4 align-top max-w-sm">
                        <p className="text-xs text-zinc-200 leading-relaxed">
                          {item.comment || <span className="text-zinc-500">ไม่มีข้อคิดเห็นเพิ่มเติม</span>}
                        </p>
                        {item.isComplaint && item.resolutionNote && (
                          <div className="mt-1.5 text-[11px] text-emerald-400">
                            <span className="font-semibold">แนวทางแก้ไข: </span>
                            {item.resolutionNote}
                          </div>
                        )}
                      </td>

                      {/* ประเภท & สถานะเรื่อง */}
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        {item.isComplaint ? (
                          <div className="space-y-1">
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                              ข้อร้องเรียน
                            </span>
                            <div>
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                  item.complaintStatus === 'resolved'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {item.complaintStatus === 'resolved' ? 'แก้ไขแล้ว' : 'กำลังตรวจสอบ'}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            ประเมินผลทั่วไป
                          </span>
                        )}
                      </td>

                      {/* การจัดการ */}
                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        {item.isComplaint && item.complaintStatus !== 'resolved' ? (
                          <button
                            type="button"
                            onClick={() => setResolvingRating(item)}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-600 hover:bg-amber-500 text-white transition-colors cursor-pointer whitespace-nowrap"
                          >
                            แก้ไขข้อร้องเรียน
                          </button>
                        ) : item.isComplaint && item.complaintStatus === 'resolved' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>ปิดเรื่องแล้ว</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-zinc-500">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: New Rating Form with Dynamic 1-5 Star Questions */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden my-6 animate-in fade-in">
            <div className="flex items-center justify-between p-5 border-b border-zinc-800 bg-zinc-950/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/30">
                  <HeartHandshake className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">
                    แบบสอบถามและบันทึกความพึงพอใจลูกค้า
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    ให้คะแนนการบริการ 1-5 ดาว ตามเกณฑ์มาตรฐาน {activeCriteria.length} ด้าน
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {formError && (
                <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    ชื่อลูกค้า
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    เบอร์โทร
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Requirement: Dynamic 1-5 Star Criteria */}
              <div className="space-y-3 bg-zinc-950 p-4 rounded-xl border border-zinc-800">
                <span className="text-xs font-bold text-zinc-200 block mb-2">
                  ให้คะแนนตามเกณฑ์การประเมิน (1-5 ดาว):
                </span>

                {activeCriteria.map((crit) => {
                  const currentScore = dynamicScores[crit.id] || 5;
                  return (
                    <div key={crit.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs py-1 border-b border-zinc-800/50 last:border-0">
                      <div>
                        <span className="text-zinc-200 font-medium">{crit.name}</span>
                        {crit.description && (
                          <span className="text-[10px] text-zinc-400 block mt-0.5">
                            {crit.description}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0 mt-1 sm:mt-0">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => handleScoreChange(crit.id, star)}
                            className="p-1 text-zinc-600 hover:text-amber-400 cursor-pointer"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                star <= currentScore
                                  ? 'text-amber-400 fill-amber-400'
                                  : 'text-zinc-750'
                              }`}
                            />
                          </button>
                        ))}
                        <span className="text-xs font-bold text-amber-400 ml-1.5 w-6 text-right">
                          {currentScore}★
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Comment */}
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  ข้อเสนอแนะ / ความคิดเห็นเพิ่มเติม
                </label>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="ความประทับใจ หรือสิ่งที่ต้องการให้ปรับปรุง..."
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500 resize-none"
                />
              </div>

              {/* Is Complaint Toggle */}
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isComplaint}
                    onChange={(e) => setIsComplaint(e.target.checked)}
                    className="rounded text-rose-600 focus:ring-rose-500 bg-zinc-900 border-zinc-700"
                  />
                  <span className="text-xs font-bold text-rose-400">
                    รายการนี้เป็นตั๋วข้อร้องเรียน (Customer Complaint)
                  </span>
                </label>

                {isComplaint && (
                  <div className="pt-2">
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      หมวดหมู่ข้อร้องเรียน
                    </label>
                    <select
                      value={complaintCategory}
                      onChange={(e) => setComplaintCategory(e.target.value as any)}
                      className="w-full px-3 py-1.5 bg-zinc-900 border border-zinc-750 rounded-lg text-xs text-zinc-100"
                    >
                      <option value="delay">ความล่าช้าเกินเวลานัดหมาย</option>
                      <option value="technician_issue">ปัญหาด้านเทคนิค / แก้ไขไม่ตรงจุด</option>
                      <option value="pricing">ราคาบริการเสริม / ความคุ้มค่า</option>
                      <option value="cleanliness">ความสะอาดของรถ / ศูนย์บริการ</option>
                      <option value="other">อื่น ๆ</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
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
                  บันทึกแบบประเมินความพึงพอใจ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Admin Manage Rating Criteria */}
      {isCriteriaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden my-6 animate-in fade-in">
            <div className="flex items-center justify-between p-5 border-b border-zinc-800 bg-zinc-950/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">
                    จัดการเกณฑ์และคำถามการประเมิน CSAT (Admin Only)
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    เพิ่ม แก้ไข และกำหนดคำถามประเมินความพึงพอใจ 1-5 ดาว
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsCriteriaModalOpen(false);
                  setEditingCriterion(null);
                }}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Add / Edit Criterion Form */}
              <form
                onSubmit={handleSaveCriterion}
                className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3"
              >
                <h4 className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" />
                  <span>{editingCriterion ? 'แก้ไขเกณฑ์การประเมิน' : 'เพิ่มเกณฑ์การประเมิน 1-5 ดาวข้อใหม่'}</span>
                </h4>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                    หัวข้อคำถาม / เกณฑ์การประเมิน *
                  </label>
                  <input
                    type="text"
                    value={newCritName}
                    onChange={(e) => setNewCritName(e.target.value)}
                    placeholder="เช่น คุณภาพการตรวจเช็คระบบไฟฟ้า, ความประทับใจต่อบริการเสริม"
                    className="w-full px-3 py-2 bg-zinc-900 border border-zinc-750 rounded-lg text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                    คำอธิบายเพิ่มเติม
                  </label>
                  <input
                    type="text"
                    value={newCritDesc}
                    onChange={(e) => setNewCritDesc(e.target.value)}
                    placeholder="เช่น รายละเอียดเกณฑ์ช่วยให้ลูกค้าเข้าใจง่ายขึ้น"
                    className="w-full px-3 py-2 bg-zinc-900 border border-zinc-750 rounded-lg text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  {editingCriterion && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCriterion(null);
                        setNewCritName('');
                        setNewCritDesc('');
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
                    >
                      ยกเลิกแก้ไข
                    </button>
                  )}
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold"
                  >
                    {editingCriterion ? 'บันทึกการแก้ไข' : 'เพิ่มเกณฑ์'}
                  </button>
                </div>
              </form>

              {/* Existing Criteria List */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-zinc-300">
                  รายการเกณฑ์การประเมินทั้งหมด ({csatCriteria.length} เกณฑ์):
                </h4>

                <div className="space-y-2">
                  {csatCriteria.map((crit) => (
                    <div
                      key={crit.id}
                      className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="text-zinc-100 font-semibold flex items-center gap-2">
                          <span>{crit.name}</span>
                          <span
                            className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                              crit.isActive
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-zinc-800 text-zinc-400'
                            }`}
                          >
                            {crit.isActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                          </span>
                        </div>
                        {crit.description && (
                          <div className="text-[11px] text-zinc-400">{crit.description}</div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleCriterionActive(crit.id)}
                          className={`p-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            crit.isActive
                              ? 'border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10'
                              : 'border-zinc-700 text-zinc-400 hover:bg-zinc-800'
                          }`}
                          title="สลับเปิด/ปิด"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCriterion(crit);
                            setNewCritName(crit.name);
                            setNewCritDesc(crit.description || '');
                          }}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-amber-400 hover:bg-zinc-800 transition-colors"
                          title="แก้ไข"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteCritId === crit.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteCriterion(crit.id)}
                              className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              ยืนยันลบ
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCritId(null)}
                              className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-300 text-[10px] cursor-pointer"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDeleteCriterion(crit.id)}
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-zinc-800 transition-colors cursor-pointer"
                            title="ลบ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-zinc-800 bg-zinc-950/60 flex justify-end">
              <button
                onClick={() => setIsCriteriaModalOpen(false)}
                className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium rounded-xl"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Complaint Resolution Modal */}
      {resolvingRating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl p-6 space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400" />
                <span>บันทึกการแก้ปัญหาข้อร้องเรียน: {resolvingRating.licensePlate}</span>
              </h3>
              <button
                onClick={() => setResolvingRating(null)}
                className="p-1 rounded text-zinc-400 hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-zinc-950 rounded-xl text-xs space-y-1">
              <span className="text-zinc-400 block">ข้อร้องเรียนจากลูกค้า:</span>
              <p className="text-zinc-200 font-medium italic">"{resolvingRating.comment}"</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                แนวทางแก้ไขปัญหาและการชดเชยที่ตกลงกับลูกค้า *
              </label>
              <textarea
                rows={3}
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
                placeholder="ระบุแนวทางแก้ไข เช่น ตรวจเช็คซ้ำฟรี มอบส่วนลดบริการเสริมในครั้งถัดไป..."
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-750 rounded-xl text-zinc-100 text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setResolvingRating(null)}
                className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-zinc-200"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmResolution}
                className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-md"
              >
                ยืนยันการคลี่คลายปัญหา (Resolve)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send CSAT Survey Invite via LINE OA Modal */}
      {isLineSendModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-zinc-900 border border-zinc-750 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-zinc-800 bg-zinc-950/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#06C755]/20 text-[#06C755] border border-[#06C755]/40">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">
                    ส่งลิงก์แบบสอบถาม CSAT ผ่าน LINE OA
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    สร้างลิงก์เฉพาะทะเบียนรถและบันทึกประวัติส่งแจ้งเตือน LINE OA อัตโนมัติ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsLineSendModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {latestSentInvite ? (
              <div className="p-5 space-y-4 text-xs">
                <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">ส่งข้อความเชิญประเมินความพึงพอใจผ่าน LINE OA สำเร็จ!</div>
                    <div className="text-[11px] text-emerald-200/80 mt-0.5">
                      ทะเบียน {latestSentInvite.licensePlate} ({latestSentInvite.customerName})
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                  <span className="text-[11px] font-semibold text-zinc-400 block">
                    ตัวอย่างข้อความ Flex Message ที่ส่งให้ลูกค้า:
                  </span>
                  <p className="text-[11px] text-zinc-200 whitespace-pre-line leading-relaxed">
                    {formatLineCsatSurveyMessage(
                      latestSentInvite,
                      'ศูนย์บริการรถยนต์ครบวงจร',
                      lineSettings?.lineOfficialId || '@evprocare'
                    ).bodyText}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleCopySurveyUrl(latestSentInvite)}
                    className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedToken === latestSentInvite.token ? 'คัดลอกลิงก์แล้ว ✓' : 'คัดลอกลิงก์แบบสอบถาม'}</span>
                  </button>
                  {onOpenLineSurveyModal && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsLineSendModalOpen(false);
                        onOpenLineSurveyModal(latestSentInvite);
                      }}
                      className="px-4 py-2 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>เปิดดู/กรอกแบบสอบถามในมุมมองลูกค้า</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitSendLineCsat} className="p-5 space-y-3.5 text-xs">
                {lineModalError && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300">
                    {lineModalError}
                  </div>
                )}

                <div>
                  <label className="block text-zinc-300 font-medium mb-1">
                    เลือกจากนัดหมาย/รถในระบบ (หรือพิมพ์ทะเบียนเอง)
                  </label>
                  <select
                    value={lineTargetPlate}
                    onChange={(e) => handleLinePlateLookup(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 mb-2"
                  >
                    <option value="">-- เลือกรถลูกค้า --</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.licensePlate}>
                        {v.licensePlate} · {v.customerName} ({v.brand} {v.model})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={lineTargetPlate}
                    onChange={(e) => handleLinePlateLookup(e.target.value)}
                    placeholder="ทะเบียนรถ เช่น 1กก 9999"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-[#06C755]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-zinc-300 font-medium mb-1">ชื่อลูกค้า</label>
                    <input
                      type="text"
                      value={lineTargetName}
                      onChange={(e) => setLineTargetName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-medium mb-1">เบอร์โทรศัพท์ (ผูกบัญชี LINE)</label>
                    <input
                      type="text"
                      value={lineTargetPhone}
                      onChange={(e) => setLineTargetPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-zinc-300 font-medium mb-1">รุ่นรถยนต์</label>
                  <input
                    type="text"
                    value={lineTargetModel}
                    onChange={(e) => setLineTargetModel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setIsLineSendModalOpen(false)}
                    className="px-4 py-2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>ส่งลิงก์แบบสอบถามผ่าน LINE OA</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
