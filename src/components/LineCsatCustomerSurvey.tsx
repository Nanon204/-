import React, { useState, useMemo, useEffect } from 'react';
import {
  Star,
  MessageSquare,
  CheckCircle2,
  Car,
  User as UserIcon,
  Phone,
  AlertCircle,
  Send,
  X,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';
import {
  CSATRating,
  CSATCriterion,
  LineCSATSurveyInvite,
  OrganizationSettings,
  LineOASettings,
  Vehicle,
} from '../types';
import {
  buildCsatRatingFromLineSubmission,
  normalizePlate,
} from '../utils/evServiceLogic';

interface LineCsatCustomerSurveyProps {
  mode: 'standalone' | 'modal';
  invite?: LineCSATSurveyInvite | null;
  token?: string | null;
  csatCriteria: CSATCriterion[];
  vehicles?: Vehicle[];
  settings: OrganizationSettings;
  lineSettings?: LineOASettings;
  onSubmitSurvey: (rating: CSATRating, inviteId?: string) => void;
  onClose?: () => void;
}

export const LineCsatCustomerSurvey: React.FC<LineCsatCustomerSurveyProps> = ({
  mode,
  invite = null,
  token = null,
  csatCriteria,
  vehicles = [],
  settings,
  lineSettings,
  onSubmitSurvey,
  onClose,
}) => {
  const activeCriteria = useMemo(
    () => csatCriteria.filter((c) => c.isActive),
    [csatCriteria]
  );

  const [scores, setScores] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    activeCriteria.forEach((c) => {
      init[c.id] = 5;
    });
    return init;
  });

  useEffect(() => {
    setScores((prev) => {
      const next = { ...prev };
      activeCriteria.forEach((c) => {
        if (!next[c.id]) next[c.id] = 5;
      });
      return next;
    });
  }, [activeCriteria]);

  const [licensePlate, setLicensePlate] = useState(invite?.licensePlate || '');
  const [customerName, setCustomerName] = useState(invite?.customerName || '');
  const [phone, setPhone] = useState(invite?.phone || '');
  const [lineDisplayName, setLineDisplayName] = useState(
    invite?.customerName ? `${invite.customerName} (LINE)` : ''
  );
  const [comment, setComment] = useState('');
  const [isComplaint, setIsComplaint] = useState(false);
  const [complaintCategory, setComplaintCategory] =
    useState<CSATRating['complaintCategory']>('delay');
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedRating, setSubmittedRating] = useState<CSATRating | null>(null);

  const handlePlateInput = (val: string) => {
    setLicensePlate(val);
    const norm = normalizePlate(val);
    if (!norm) return;
    const found = vehicles.find((v) => normalizePlate(v.licensePlate) === norm);
    if (found) {
      setCustomerName(found.customerName);
      setPhone(found.phone);
      if (!lineDisplayName) {
        setLineDisplayName(`${found.customerName} (LINE)`);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const finalPlate = (invite?.licensePlate || licensePlate).trim();
    if (!finalPlate) {
      setErrorMsg('กรุณาระบุหมายเลขทะเบียนรถของท่าน');
      return;
    }

    const built = buildCsatRatingFromLineSubmission({
      invite,
      licensePlate: finalPlate,
      customerName: invite?.customerName || customerName || 'ลูกค้า LINE OA',
      phone: invite?.phone || phone || '-',
      lineDisplayName: lineDisplayName || undefined,
      scores,
      criteria: csatCriteria,
      comment,
      isComplaint,
      complaintCategory: isComplaint ? complaintCategory : undefined,
    });

    onSubmitSurvey(built, invite?.id);
    setSubmittedRating(built);
  };

  const avgPreview = useMemo(() => {
    const vals = activeCriteria.map((c) => scores[c.id] || 5);
    if (vals.length === 0) return '5.0';
    return (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1);
  }, [activeCriteria, scores]);

  const cardContent = (
    <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-3xl shadow-2xl overflow-hidden text-zinc-100">
      {/* LINE OA Official Header */}
      <div className="bg-gradient-to-r from-[#06C755] via-emerald-600 to-teal-700 p-5 text-white relative">
        {mode === 'modal' && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าแบบสอบถาม LINE OA"
            className="absolute top-4 right-4 p-1.5 rounded-full bg-black/20 hover:bg-black/35 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white text-[#06C755] flex items-center justify-center font-black text-xl shadow-md shrink-0">
            L
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold bg-black/25 px-2 py-0.5 rounded-md flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                LINE OA Survey
              </span>
              <span className="text-[11px] font-mono opacity-90">
                {lineSettings?.lineOfficialId || '@evprocare'}
              </span>
            </div>
            <h2 className="text-base font-bold mt-1 truncate">{settings.name}</h2>
            <p className="text-[11px] text-emerald-50/90">
              แบบสอบถามความพึงพอใจหลังรับบริการ (ส่งตรงเข้าระบบ CRM)
            </p>
          </div>
        </div>
      </div>

      {/* Already Completed Invite Banner */}
      {invite?.status === 'completed' && !submittedRating ? (
        <div className="p-6 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-base font-bold text-zinc-100">
              ท่านได้ส่งแบบสอบถามนี้เรียบร้อยแล้ว
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              ทะเบียน {invite.licensePlate} · ส่งเมื่อ{' '}
              {invite.completedAt
                ? new Date(invite.completedAt).toLocaleString('th-TH', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })
                : '-'}
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{mode === 'standalone' ? 'เข้าสู่ระบบศูนย์บริการ' : 'ปิดหน้าต่าง'}</span>
            </button>
          )}
        </div>
      ) : submittedRating ? (
        <div className="p-6 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-zinc-100">
              ขอบพระคุณสำหรับคะแนนความพึงพอใจ!
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              ข้อมูลของท่าน (คะแนนเฉลี่ย{' '}
              <strong className="text-amber-400">{submittedRating.averageRating} / 5.0</strong>)
              ถูกบันทึกเข้าสู่ระบบ CSAT ของศูนย์บริการเรียบร้อยแล้ว
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 text-xs text-left space-y-1">
            <div className="flex justify-between">
              <span className="text-zinc-400">ทะเบียนรถ:</span>
              <span className="font-bold text-zinc-100">{submittedRating.licensePlate}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">ช่องทางส่ง:</span>
              <span className="font-semibold text-[#06C755]">LINE Official Account</span>
            </div>
            {submittedRating.isComplaint && (
              <div className="text-amber-300 pt-1 border-t border-zinc-800 mt-1">
                ทีมงานได้รับเรื่องข้อเสนอแนะ/ร้องเรียนและจะติดต่อกลับโดยเร็วที่สุด
              </div>
            )}
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
            >
              {mode === 'standalone' ? 'กลับเข้าสู่ระบบศูนย์บริการ' : 'ปิดหน้าต่างแบบสอบถาม'}
            </button>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Customer & Vehicle Banner */}
          {invite ? (
            <div className="p-3.5 rounded-2xl bg-zinc-950/90 border border-zinc-800 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-zinc-100 flex items-center gap-1.5">
                  <Car className="w-4 h-4 text-emerald-400" />
                  {invite.licensePlate}
                </span>
                <span className="text-[11px] font-mono text-zinc-400">Ref: {invite.token}</span>
              </div>
              <div className="text-zinc-300 font-medium">{invite.carModel}</div>
              <div className="text-[11px] text-zinc-400 flex items-center gap-3 flex-wrap">
                <span className="flex items-center gap-1">
                  <UserIcon className="w-3 h-3" /> {invite.customerName}
                </span>
                <span className="flex items-center gap-1">
                  <Phone className="w-3 h-3" /> {invite.phone}
                </span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-zinc-950/80 border border-zinc-800">
              <div>
                <label className="block text-zinc-300 font-medium mb-1">หมายเลขทะเบียนรถ *</label>
                <input
                  type="text"
                  required
                  value={licensePlate}
                  onChange={(e) => handlePlateInput(e.target.value)}
                  placeholder="เช่น 1กก 9999"
                  className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-zinc-300 font-medium mb-1">ชื่อลูกค้า / ชื่อ LINE</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="ระบุชื่อของท่าน"
                  className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-emerald-500"
                />
              </div>
              {token && (
                <div className="sm:col-span-2 text-[10px] text-zinc-500 font-mono">
                  Survey Token: {token}
                </div>
              )}
            </div>
          )}

          {/* LINE Display Name */}
          <div>
            <label className="block text-zinc-300 font-medium mb-1">
              ชื่อบัญชี LINE ของผู้ตอบแบบสอบถาม
            </label>
            <input
              type="text"
              value={lineDisplayName}
              onChange={(e) => setLineDisplayName(e.target.value)}
              placeholder="เช่น Somchai (LINE)"
              className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-[#06C755]"
            />
          </div>

          {/* Star Criteria List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-zinc-200">โปรดให้คะแนนความพึงพอใจ (1 - 5 ดาว)</span>
              <span className="text-amber-400 font-bold tabular-nums">เฉลี่ย {avgPreview} / 5.0 ★</span>
            </div>

            {activeCriteria.map((crit) => {
              const currentScore = scores[crit.id] || 5;
              return (
                <div
                  key={crit.id}
                  className="p-3 rounded-2xl bg-zinc-950/75 border border-zinc-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-100">{crit.name}</div>
                    {crit.description && (
                      <div className="text-[11px] text-zinc-400">{crit.description}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {[1, 2, 3, 4, 5].map((starVal) => (
                      <button
                        key={starVal}
                        type="button"
                        aria-label={`ให้คะแนน ${crit.name} ${starVal} ดาว`}
                        onClick={() =>
                          setScores((prev) => ({
                            ...prev,
                            [crit.id]: starVal,
                          }))
                        }
                        className="p-1 rounded-lg hover:bg-zinc-800 transition-transform active:scale-95 cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            starVal <= currentScore
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-zinc-600'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Comment */}
          <div>
            <label className="block text-zinc-300 font-medium mb-1">
              ข้อเสนอแนะเพิ่มเติม / ความประทับใจ
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="บอกเล่าประสบการณ์การเข้ารับบริการของท่าน..."
              className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100 focus:outline-none focus:border-[#06C755]"
            />
          </div>

          {/* Complaint Toggle */}
          <div className="p-3 rounded-2xl bg-zinc-950/70 border border-zinc-800 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isComplaint}
                onChange={(e) => setIsComplaint(e.target.checked)}
                className="rounded border-zinc-700 bg-zinc-900 text-rose-500"
              />
              <span className="font-semibold text-rose-300">
                แจ้งข้อร้องเรียน / ปัญหาที่ต้องการให้ผู้จัดการติดต่อกลับ
              </span>
            </label>

            {isComplaint && (
              <select
                value={complaintCategory}
                onChange={(e) => setComplaintCategory(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs"
              >
                <option value="delay">ความล่าช้าในการซ่อม / ส่งมอบรถ</option>
                <option value="quality">คุณภาพงานบริการ / อาการไม่หาย</option>
                <option value="staff_behavior">การต้อนรับและการสื่อสารของพนักงาน</option>
                <option value="cost">ความโปร่งใสของค่าบริการ / อะไหล่</option>
                <option value="other">อื่นๆ</option>
              </select>
            )}
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-2xl bg-[#06C755] hover:bg-[#05b34c] text-white font-bold text-sm shadow-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>ส่งแบบสอบถามความพึงพอใจผ่าน LINE OA</span>
          </button>
        </form>
      )}
    </div>
  );

  if (mode === 'standalone') {
    return (
      <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center p-4">
        {cardContent}
        {onClose && !submittedRating && invite?.status !== 'completed' && (
          <button
            type="button"
            onClick={onClose}
            className="mt-4 text-xs text-zinc-400 hover:text-zinc-200 underline cursor-pointer"
          >
            กลับเข้าสู่ระบบจัดการศูนย์บริการ (สำหรับพนักงาน)
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-4">
      {cardContent}
    </div>
  );
};
