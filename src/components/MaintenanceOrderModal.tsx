import React, { useState, useMemo, useEffect } from 'react';
import {
  Wrench,
  Plus,
  Trash2,
  Eye,
  Printer,
  X,
  CheckCircle2,
  Search,
  FileText,
  Package,
} from 'lucide-react';
import {
  Appointment,
  MaintenanceOrder,
  MaintenanceOrderItem,
  OrganizationSettings,
  PartInventoryItem,
  User,
  Vehicle,
} from '../types';
import { normalizePlate, SERVICE_TYPE_BASE_PRICING } from '../utils/evServiceLogic';
import { ServiceLifecycleTimeline } from './ServiceLifecycleTimeline';

interface MaintenanceOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: MaintenanceOrder[];
  onSaveOrder: (order: MaintenanceOrder) => void;
  vehicles: Vehicle[];
  partsInventory: PartInventoryItem[];
  settings?: OrganizationSettings;
  currentUser: User;
  initialAppointment?: Appointment | null;
  initialVehicle?: Vehicle | null;
}

const ORDER_STATUS_LABELS: Record<MaintenanceOrder['status'], string> = {
  open: 'เปิดใบซ่อมบำรุงแล้ว',
  in_progress: 'กำลังดำเนินการเช็คระยะ',
  completed: 'ซ่อมบำรุงเสร็จสิ้น',
  cancelled: 'ยกเลิกใบงาน',
};

export const MaintenanceOrderModal: React.FC<MaintenanceOrderModalProps> = ({
  isOpen,
  onClose,
  orders,
  onSaveOrder,
  vehicles,
  partsInventory,
  settings,
  currentUser,
  initialAppointment,
  initialVehicle,
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'form' | 'preview'>('form');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Form fields
  const [orderNumber, setOrderNumber] = useState('');
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [estimatedCompletionTime, setEstimatedCompletionTime] = useState('16:30');
  const [licensePlate, setLicensePlate] = useState('');
  const [vehicleId, setVehicleId] = useState<string | undefined>(undefined);
  const [appointmentId, setAppointmentId] = useState<string | undefined>(undefined);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [brand, setBrand] = useState('BYD');
  const [model, setModel] = useState('');
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [vin, setVin] = useState('');
  const [serviceType, setServiceType] = useState<Appointment['serviceType']>('periodic_10k');
  const [currentMileageKm, setCurrentMileageKm] = useState<number>(10000);
  const [nextServiceDueMileageKm, setNextServiceDueMileageKm] = useState<number>(20000);
  const [technicianName, setTechnicianName] = useState(currentUser.name);
  const [advisorName, setAdvisorName] = useState(currentUser.name);
  const [status, setStatus] = useState<MaintenanceOrder['status']>('open');
  const [discount, setDiscount] = useState<number>(0);
  const [includeVat, setIncludeVat] = useState<boolean>(true);
  const [notes, setNotes] = useState('');
  const [recommendations, setRecommendations] = useState(
    'ตรวจสอบระบบขับเคลื่อน ช่วงล่าง และแบตเตอรี่ HV ตามมาตรฐานศูนย์บริการ แนะนำเข้าเช็คระยะรอบถัดไปในอีก 6 เดือน หรือ +10,000 กม.'
  );
  const [items, setItems] = useState<MaintenanceOrderItem[]>([]);

  const initBlankForm = (seqCount = orders.length + 1) => {
    const pkg = SERVICE_TYPE_BASE_PRICING.periodic_10k;
    setSelectedOrderId(null);
    setOrderNumber(`MO-${new Date().getFullYear()}-${String(seqCount).padStart(3, '0')}`);
    setOrderDate(new Date().toISOString().split('T')[0]);
    setEstimatedCompletionTime('16:30');
    setLicensePlate('');
    setVehicleId(undefined);
    setAppointmentId(undefined);
    setCustomerName('');
    setPhone('');
    setBrand('BYD');
    setModel('');
    setYear(new Date().getFullYear());
    setVin('');
    setServiceType('periodic_10k');
    setCurrentMileageKm(10000);
    setNextServiceDueMileageKm(20000);
    setTechnicianName(currentUser.name);
    setAdvisorName(currentUser.name);
    setStatus('open');
    setDiscount(0);
    setIncludeVat(true);
    setNotes('');
    setRecommendations(
      'ตรวจสอบระบบขับเคลื่อน ช่วงล่าง และแบตเตอรี่ HV ตามมาตรฐานศูนย์บริการ แนะนำเข้าเช็คระยะรอบถัดไปในอีก 6 เดือน หรือ +10,000 กม.'
    );
    setItems([
      {
        id: `moi-${Date.now()}`,
        description: pkg.label,
        itemType: 'service',
        qty: 1,
        unit: 'งาน',
        unitPrice: pkg.baseFee,
      },
    ]);
  };

  useEffect(() => {
    if (!isOpen) return;

    if (initialAppointment) {
      const matched = vehicles.find(
        (v) =>
          v.id === initialAppointment.vehicleId ||
          normalizePlate(v.licensePlate) === normalizePlate(initialAppointment.licensePlate)
      );
      const pkg =
        SERVICE_TYPE_BASE_PRICING[initialAppointment.serviceType] ||
        SERVICE_TYPE_BASE_PRICING.periodic_10k;

      setSelectedOrderId(null);
      setOrderNumber(`MO-${new Date().getFullYear()}-${String(orders.length + 1).padStart(3, '0')}`);
      setOrderDate(initialAppointment.date || new Date().toISOString().split('T')[0]);
      setEstimatedCompletionTime('16:30');
      setAppointmentId(initialAppointment.id);
      setVehicleId(matched?.id || initialAppointment.vehicleId);
      setLicensePlate(initialAppointment.licensePlate);
      setCustomerName(initialAppointment.customerName);
      setPhone(initialAppointment.phone);
      setBrand(matched?.brand || initialAppointment.carModel.split(' ')[0] || 'BYD');
      setModel(matched?.model || initialAppointment.carModel);
      setYear(matched?.year || new Date().getFullYear());
      setVin(matched?.vin || '');
      setServiceType(initialAppointment.serviceType);
      setCurrentMileageKm(initialAppointment.currentMileageKm || matched?.currentMileageKm || 0);
      setNextServiceDueMileageKm(
        initialAppointment.targetMileageKm || (initialAppointment.currentMileageKm || 0) + 10000
      );
      setTechnicianName(initialAppointment.technicianName || currentUser.name);
      setAdvisorName(currentUser.name);
      setStatus('open');
      setDiscount(0);
      setIncludeVat(true);
      setNotes(initialAppointment.notes || '');
      setItems([
        {
          id: `moi-${Date.now()}`,
          description: pkg.label,
          itemType: 'service',
          qty: 1,
          unit: 'งาน',
          unitPrice: pkg.baseFee,
        },
      ]);
      setViewMode('form');
    } else if (initialVehicle) {
      const pkg = SERVICE_TYPE_BASE_PRICING.periodic_10k;
      setSelectedOrderId(null);
      setOrderNumber(`MO-${new Date().getFullYear()}-${String(orders.length + 1).padStart(3, '0')}`);
      setOrderDate(new Date().toISOString().split('T')[0]);
      setAppointmentId(undefined);
      setVehicleId(initialVehicle.id);
      setLicensePlate(initialVehicle.licensePlate);
      setCustomerName(initialVehicle.customerName);
      setPhone(initialVehicle.phone);
      setBrand(initialVehicle.brand);
      setModel(initialVehicle.model);
      setYear(initialVehicle.year);
      setVin(initialVehicle.vin);
      setServiceType('periodic_10k');
      setCurrentMileageKm(initialVehicle.currentMileageKm);
      setNextServiceDueMileageKm(
        initialVehicle.nextServiceDueMileageKm || initialVehicle.currentMileageKm + 10000
      );
      setTechnicianName(currentUser.name);
      setAdvisorName(currentUser.name);
      setStatus('open');
      setDiscount(0);
      setIncludeVat(true);
      setNotes('');
      setItems([
        {
          id: `moi-${Date.now()}`,
          description: pkg.label,
          itemType: 'service',
          qty: 1,
          unit: 'งาน',
          unitPrice: pkg.baseFee,
        },
      ]);
      setViewMode('form');
    } else {
      initBlankForm(orders.length + 1);
      setViewMode('form');
    }
  }, [isOpen, initialAppointment, initialVehicle]);

  const handlePlateLookup = (plate: string) => {
    setLicensePlate(plate);
    const norm = normalizePlate(plate);
    if (!norm) return;
    const found = vehicles.find((v) => normalizePlate(v.licensePlate) === norm);
    if (found) {
      setVehicleId(found.id);
      setLicensePlate(found.licensePlate);
      setCustomerName(found.customerName);
      setPhone(found.phone);
      setBrand(found.brand);
      setModel(found.model);
      setYear(found.year);
      setVin(found.vin);
      setCurrentMileageKm(found.currentMileageKm);
      setNextServiceDueMileageKm(
        found.nextServiceDueMileageKm || found.currentMileageKm + 10000
      );
    }
  };

  const handleLoadExistingOrder = (ord: MaintenanceOrder, targetMode: 'form' | 'preview') => {
    setSelectedOrderId(ord.id);
    setOrderNumber(ord.orderNumber);
    setOrderDate(ord.orderDate);
    setEstimatedCompletionTime(ord.estimatedCompletionTime || '16:30');
    setAppointmentId(ord.appointmentId);
    setVehicleId(ord.vehicleId);
    setLicensePlate(ord.licensePlate);
    setCustomerName(ord.customerName);
    setPhone(ord.phone);
    setBrand(ord.brand);
    setModel(ord.model);
    setYear(ord.year);
    setVin(ord.vin || '');
    setServiceType(ord.serviceType);
    setCurrentMileageKm(ord.currentMileageKm);
    setNextServiceDueMileageKm(ord.nextServiceDueMileageKm);
    setTechnicianName(ord.technicianName);
    setAdvisorName(ord.advisorName);
    setStatus(ord.status);
    setDiscount(ord.discount);
    setIncludeVat(ord.includeVat);
    setNotes(ord.notes || '');
    setRecommendations(ord.recommendations || '');
    setItems(ord.items);
    setViewMode(targetMode);
  };

  const handleAddServiceRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `moi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        description: '',
        itemType: 'service',
        qty: 1,
        unit: 'งาน',
        unitPrice: 0,
      },
    ]);
  };

  const handleAddPartFromInventory = (partId: string) => {
    const part = partsInventory.find((p) => p.id === partId);
    if (!part) return;
    setItems((prev) => [
      ...prev,
      {
        id: `moi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        partId: part.id,
        partNumber: part.partNumber,
        description: `${part.name} (${part.brand} ${part.model})`,
        itemType: 'part',
        qty: 1,
        unit: part.unit || 'ชิ้น',
        unitPrice: part.sellingPrice || 0,
      },
    ]);
  };

  const handleUpdateItem = (id: string, patch: Partial<MaintenanceOrderItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const totals = useMemo(() => {
    const subtotal = items.reduce((sum, it) => sum + (it.qty || 0) * (it.unitPrice || 0), 0);
    const afterDiscount = Math.max(0, subtotal - (discount || 0));
    const vat = includeVat ? Math.round(afterDiscount * 0.07 * 100) / 100 : 0;
    const grandTotal = Math.round((afterDiscount + vat) * 100) / 100;
    return { subtotal, afterDiscount, vat, grandTotal };
  }, [items, discount, includeVat]);

  const buildOrderPayload = (): MaintenanceOrder => {
    const nowIso = new Date().toISOString();
    const existing = selectedOrderId ? orders.find((o) => o.id === selectedOrderId) : undefined;
    return {
      id: existing ? existing.id : `mo-${Date.now()}`,
      orderNumber: orderNumber.trim() || `MO-${Date.now()}`,
      appointmentId,
      vehicleId,
      licensePlate: licensePlate.trim(),
      customerName: customerName.trim() || 'ลูกค้าศูนย์บริการ',
      phone: phone.trim() || '-',
      brand: brand.trim() || 'BYD',
      model: model.trim() || 'Standard EV',
      year: Number(year) || new Date().getFullYear(),
      vin: vin.trim(),
      serviceType,
      orderDate,
      estimatedCompletionTime,
      currentMileageKm: Number(currentMileageKm) || 0,
      nextServiceDueMileageKm: Number(nextServiceDueMileageKm) || 0,
      technicianName: technicianName.trim() || currentUser.name,
      advisorName: advisorName.trim() || currentUser.name,
      items: items.filter((it) => it.description.trim() !== ''),
      discount: Number(discount) || 0,
      includeVat,
      totalAmount: totals.grandTotal,
      status,
      notes: notes.trim(),
      recommendations: recommendations.trim(),
      createdAt: existing ? existing.createdAt : nowIso,
      updatedAt: nowIso,
    };
  };

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!licensePlate.trim()) {
      alert('กรุณาระบุทะเบียนรถยนต์');
      return;
    }
    const payload = buildOrderPayload();
    onSaveOrder(payload);
    setSelectedOrderId(payload.id);
    setViewMode('preview');
  };

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) =>
      `${o.orderNumber} ${o.licensePlate} ${o.customerName} ${o.brand} ${o.model}`
        .toLowerCase()
        .includes(q)
    );
  }, [orders, searchTerm]);

  const compatibleParts = useMemo(() => {
    const bLower = brand.trim().toLowerCase();
    return partsInventory.filter((p) => {
      const pb = (p.brand || '').toLowerCase();
      return !bLower || pb === 'all' || pb === bLower || pb.includes(bLower);
    });
  }, [partsInventory, brand]);

  if (!isOpen) return null;

  const activeOrder = buildOrderPayload();
  const serviceLabel =
    SERVICE_TYPE_BASE_PRICING[activeOrder.serviceType]?.label || 'งานซ่อมบำรุงเช็คระยะ';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto print-modal-root">
      <div className="w-full max-w-5xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh] print-modal-sheet">
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-zinc-800 bg-zinc-950/80 no-print">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-100">
                ระบบเปิดใบซ่อมบำรุงเช็คระยะ (Maintenance Service Order)
              </h3>
              <p className="text-[11px] text-zinc-400">
                บันทึกใบสั่งซ่อมบำรุง เลือกอะไหล่จากสต๊อก ดูตัวอย่างก่อนพิมพ์ และสั่งพิมพ์เอกสาร A4
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-1 bg-zinc-950 border border-zinc-800 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'list'
                    ? 'bg-emerald-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                ประวัติใบซ่อม ({orders.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('form')}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'form'
                    ? 'bg-emerald-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                เปิด/แก้ไขใบซ่อม
              </button>
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                  viewMode === 'preview'
                    ? 'bg-cyan-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>ตัวอย่างก่อนพิมพ์</span>
              </button>
            </div>

            {viewMode === 'preview' && (
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>ปริ้นใบซ่อมบำรุง (Print)</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5 print-reset-scroll">
          {viewMode === 'list' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="ค้นหาเลขที่ใบซ่อม, ทะเบียนรถ, ชื่อลูกค้า หรือรุ่นรถ..."
                    className="w-full pl-9 pr-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    initBlankForm(orders.length + 1);
                    setViewMode('form');
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เปิดใบซ่อมบำรุงใหม่</span>
                </button>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="py-12 text-center text-xs text-zinc-400 border border-dashed border-zinc-800 rounded-xl">
                  <FileText className="w-8 h-8 mx-auto text-zinc-600 mb-2" />
                  <p>ไม่พบใบซ่อมบำรุงเช็คระยะที่ตรงกับเงื่อนไข</p>
                </div>
              ) : (
                <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-xl bg-zinc-950/60 overflow-hidden">
                  {filteredOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs hover:bg-zinc-900/50 transition-colors"
                    >
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-emerald-400">
                            {ord.orderNumber}
                          </span>
                          <span className="text-zinc-500">·</span>
                          <span className="font-mono font-bold text-zinc-100">
                            {ord.licensePlate}
                          </span>
                          <span className="text-zinc-500">·</span>
                          <span className="text-zinc-300 font-medium">
                            {ord.brand} {ord.model}
                          </span>
                          <span className="text-zinc-500">·</span>
                          <span className="text-amber-400 font-semibold">
                            {ORDER_STATUS_LABELS[ord.status]}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono tabular-nums">
                          ลูกค้า {ord.customerName} · วันที่ {ord.orderDate} · ไมล์{' '}
                          {ord.currentMileageKm.toLocaleString()} กม. · ยอดสุทธิ ฿
                          {ord.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </div>
                        <ServiceLifecycleTimeline
                          type="maintenance_order"
                          status={ord.status}
                          variant="compact"
                          showStepLabels
                          className="max-w-md pt-0.5"
                        />
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoadExistingOrder(ord, 'form')}
                          className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold cursor-pointer whitespace-nowrap"
                        >
                          แก้ไข
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLoadExistingOrder(ord, 'preview')}
                          className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>ตัวอย่าง & ปริ้น</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {viewMode === 'form' && (
            <form onSubmit={handleSave} className="space-y-5 text-xs">
              {/* Top Meta Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">เลขที่ใบซ่อมบำรุง *</label>
                  <input
                    type="text"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">วันที่เปิดใบงาน *</label>
                  <input
                    type="date"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">ประเภทงานเช็คระยะ</label>
                  <select
                    value={serviceType}
                    onChange={(e) => {
                      const nextType = e.target.value as Appointment['serviceType'];
                      setServiceType(nextType);
                    }}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                  >
                    {Object.entries(SERVICE_TYPE_BASE_PRICING).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">สถานะใบงาน</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MaintenanceOrder['status'])}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                  >
                    {Object.entries(ORDER_STATUS_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Service Lifecycle Progress Timeline */}
              <ServiceLifecycleTimeline
                type="maintenance_order"
                status={status}
                variant="full"
                onSelectStatus={setStatus}
              />

              {/* Vehicle & Customer Info */}
              <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-3">
                <div className="text-xs font-bold text-emerald-400">
                  ข้อมูลรถยนต์และลูกค้า (พิมพ์ทะเบียนรถเพื่อดึงข้อมูลอัตโนมัติ)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ทะเบียนรถยนต์ *</label>
                    <input
                      type="text"
                      list="mo-vehicle-plates"
                      value={licensePlate}
                      onChange={(e) => handlePlateLookup(e.target.value)}
                      placeholder="เช่น 1กก 9999"
                      className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-xl text-zinc-100 font-bold uppercase focus:outline-none focus:border-emerald-500"
                      required
                    />
                    <datalist id="mo-vehicle-plates">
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
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">เบอร์โทรศัพท์</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ยี่ห้อ / รุ่น</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={brand}
                        onChange={(e) => setBrand(e.target.value)}
                        placeholder="ยี่ห้อ"
                        className="w-1/2 px-2.5 py-2 bg-zinc-900 border border-zinc-700 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                      />
                      <input
                        type="text"
                        value={model}
                        onChange={(e) => setModel(e.target.value)}
                        placeholder="รุ่น"
                        className="w-1/2 px-2.5 py-2 bg-zinc-900 border border-zinc-700 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">เลขตัวถัง (VIN)</label>
                    <input
                      type="text"
                      value={vin}
                      onChange={(e) => setVin(e.target.value)}
                      className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">เลขไมล์เข้าศูนย์ (กม.)</label>
                    <input
                      type="number"
                      value={currentMileageKm}
                      onChange={(e) => {
                        const km = parseInt(e.target.value) || 0;
                        setCurrentMileageKm(km);
                        setNextServiceDueMileageKm(km + 10000);
                      }}
                      className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-xl text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">เช็คระยะรอบถัดไป (กม.)</label>
                    <input
                      type="number"
                      value={nextServiceDueMileageKm}
                      onChange={(e) => setNextServiceDueMileageKm(parseInt(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-xl text-emerald-400 font-mono font-bold focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ช่างผู้ปฏิบัติงาน</label>
                    <input
                      type="text"
                      value={technicianName}
                      onChange={(e) => setTechnicianName(e.target.value)}
                      className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Line Items Section */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-zinc-200">
                    รายการงานบริการซ่อมบำรุงและอะไหล่
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5 text-teal-400" />
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) handleAddPartFromInventory(e.target.value);
                        }}
                        className="px-2.5 py-1.5 bg-zinc-950 border border-zinc-800 rounded-xl text-xs text-zinc-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
                      >
                        <option value="">+ เพิ่มอะไหล่จากคลังสต๊อก...</option>
                        {compatibleParts.map((p) => (
                          <option key={p.id} value={p.id}>
                            [{p.partNumber}] {p.name} ({p.sellingPrice.toLocaleString()} ฿ · เหลือ {p.stockQty})
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddServiceRow}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>เพิ่มรายการบริการ/ค่าแรง</span>
                    </button>
                  </div>
                </div>

                <div className="border border-zinc-800 rounded-xl overflow-hidden bg-zinc-950/60">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800 text-[11px] text-zinc-400 bg-zinc-950">
                        <th className="py-2 px-3">รายการงานซ่อมบำรุง / อะไหล่</th>
                        <th className="py-2 px-2 w-24">ประเภท</th>
                        <th className="py-2 px-2 w-20 text-right">จำนวน</th>
                        <th className="py-2 px-2 w-20">หน่วย</th>
                        <th className="py-2 px-2 w-28 text-right">ราคา/หน่วย</th>
                        <th className="py-2 px-3 w-28 text-right">รวม (บาท)</th>
                        <th className="py-2 px-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800">
                      {items.map((item) => (
                        <tr key={item.id}>
                          <td className="p-2">
                            <input
                              type="text"
                              value={item.description}
                              onChange={(e) =>
                                handleUpdateItem(item.id, { description: e.target.value })
                              }
                              placeholder="ระบุรายละเอียดงานหรือชื่ออะไหล่..."
                              className="w-full px-2.5 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-500"
                            />
                          </td>
                          <td className="p-2">
                            <select
                              value={item.itemType}
                              onChange={(e) =>
                                handleUpdateItem(item.id, {
                                  itemType: e.target.value as 'service' | 'part',
                                })
                              }
                              className="w-full px-2 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-200"
                            >
                              <option value="service">ค่าบริการ</option>
                              <option value="part">อะไหล่</option>
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min={1}
                              value={item.qty}
                              onChange={(e) =>
                                handleUpdateItem(item.id, {
                                  qty: Math.max(1, parseInt(e.target.value) || 1),
                                })
                              }
                              className="w-full px-2 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-right font-mono tabular-nums text-zinc-100"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={item.unit}
                              onChange={(e) => handleUpdateItem(item.id, { unit: e.target.value })}
                              className="w-full px-2 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-200"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min={0}
                              value={item.unitPrice}
                              onChange={(e) =>
                                handleUpdateItem(item.id, {
                                  unitPrice: Math.max(0, parseFloat(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-right font-mono tabular-nums text-zinc-100"
                            />
                          </td>
                          <td className="p-2 text-right font-mono tabular-nums font-bold text-emerald-400">
                            {(item.qty * item.unitPrice).toLocaleString()}
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.id)}
                              className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                              aria-label="ลบรายการ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Notes & Financial Summary */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2">
                <div className="md:col-span-7 space-y-3">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">อาการแจ้ง / หมายเหตุหน้างาน</label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="ระบุอาการที่ลูกค้าแจ้ง หรือคำขอเพิ่มเติม..."
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">ข้อแนะนำช่างสำหรับการดูแลรอบถัดไป</label>
                    <textarea
                      rows={2}
                      value={recommendations}
                      onChange={(e) => setRecommendations(e.target.value)}
                      className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="md:col-span-5 p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">รวมค่าบริการและอะไหล่</span>
                    <span className="font-mono tabular-nums font-semibold text-zinc-100">
                      ฿{totals.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">ส่วนลด (บาท)</span>
                    <input
                      type="number"
                      min={0}
                      value={discount}
                      onChange={(e) => setDiscount(Math.max(0, parseFloat(e.target.value) || 0))}
                      className="w-28 px-2 py-1 bg-zinc-900 border border-zinc-800 rounded-lg text-right font-mono tabular-nums text-zinc-100"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeVat}
                        onChange={(e) => setIncludeVat(e.target.checked)}
                        className="rounded border-zinc-700"
                      />
                      <span>ภาษีมูลค่าเพิ่ม VAT 7%</span>
                    </label>
                    <span className="font-mono tabular-nums text-zinc-300">
                      ฿{totals.vat.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-zinc-800 flex items-center justify-between text-sm font-black">
                    <span className="text-zinc-100">ยอดรวมสุทธิ</span>
                    <span className="font-mono tabular-nums text-emerald-400">
                      ฿{totals.grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Form Action Footer */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-4 h-4 text-cyan-400" />
                  <span>แสดงตัวอย่างก่อนพิมพ์</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('preview');
                    setTimeout(() => window.print(), 220);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  <span>ปริ้นเอกสารทันที</span>
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>บันทึกใบซ่อมบำรุงเช็คระยะ</span>
                </button>
              </div>
            </form>
          )}

          {viewMode === 'preview' && (
            <div className="space-y-4">
              <div className="max-w-4xl mx-auto no-print">
                <ServiceLifecycleTimeline
                  type="maintenance_order"
                  status={activeOrder.status}
                  variant="full"
                />
              </div>

              {/* Printable A4 Sheet */}
              <div className="bg-white text-slate-900 rounded-xl p-6 sm:p-8 border border-slate-200 max-w-4xl mx-auto space-y-5">
                {/* Shop Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b-2 border-slate-800">
                  <div className="flex items-start gap-3">
                    {settings?.logoUrl && (
                      <img
                        src={settings.logoUrl}
                        alt="Logo"
                        className="w-12 h-12 object-contain border border-slate-200 rounded-lg p-1"
                      />
                    )}
                    <div>
                      <h2 className="text-lg font-black text-slate-900">
                        {settings?.name || 'EV PRO Care Center Thailand'}
                      </h2>
                      <p className="text-xs text-slate-600">
                        {settings?.branch || 'สาขาพระราม 9 - ศูนย์บริการรถยนต์ไฟฟ้าครบวงจร'}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {settings?.address || '128 ถ.พระราม 9 ห้วยขวาง กทม.'} · โทร{' '}
                        {settings?.phone || '02-789-9999'}
                      </p>
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <div className="text-sm font-black text-slate-900 uppercase tracking-wide">
                      ใบสั่งซ่อมบำรุงและเช็คระยะ
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500">
                      MAINTENANCE SERVICE ORDER
                    </div>
                    <div className="mt-1.5 font-mono text-xs font-bold text-slate-900">
                      เลขที่: {activeOrder.orderNumber}
                    </div>
                    <div className="font-mono text-[11px] text-slate-600">
                      วันที่: {activeOrder.orderDate} · สถานะ: {ORDER_STATUS_LABELS[activeOrder.status]}
                    </div>
                  </div>
                </div>

                {/* Vehicle & Customer Info Grid */}
                <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-lg border border-slate-200">
                  <div className="space-y-1">
                    <div>
                      <span className="text-slate-500">ลูกค้า:</span>{' '}
                      <span className="font-bold text-slate-900">{activeOrder.customerName}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">โทรศัพท์:</span>{' '}
                      <span className="font-mono text-slate-800">{activeOrder.phone}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">ประเภทบริการ:</span>{' '}
                      <span className="font-semibold text-slate-900">{serviceLabel}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">ผู้รับรถ/ช่าง:</span>{' '}
                      <span className="text-slate-800">{activeOrder.technicianName}</span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div>
                      <span className="text-slate-500">ทะเบียนรถ:</span>{' '}
                      <span className="font-mono font-bold text-slate-900">
                        {activeOrder.licensePlate || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">ยี่ห้อ / รุ่น:</span>{' '}
                      <span className="font-semibold text-slate-900">
                        {activeOrder.brand} {activeOrder.model} ({activeOrder.year})
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">VIN:</span>{' '}
                      <span className="font-mono text-slate-800">{activeOrder.vin || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">เลขไมล์เข้า / รอบถัดไป:</span>{' '}
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {activeOrder.currentMileageKm.toLocaleString()} /{' '}
                        {activeOrder.nextServiceDueMileageKm.toLocaleString()} กม.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Items Table */}
                <table className="w-full text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="border border-slate-300 py-2 px-3 text-center w-10">ลำดับ</th>
                      <th className="border border-slate-300 py-2 px-3 text-left">
                        รายการงานซ่อมบำรุง / อะไหล่
                      </th>
                      <th className="border border-slate-300 py-2 px-2 text-center w-16">จำนวน</th>
                      <th className="border border-slate-300 py-2 px-2 text-center w-16">หน่วย</th>
                      <th className="border border-slate-300 py-2 px-3 text-right w-24">
                        ราคา/หน่วย
                      </th>
                      <th className="border border-slate-300 py-2 px-3 text-right w-28">
                        จำนวนเงิน (฿)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeOrder.items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="border border-slate-300 py-4 text-center text-slate-400"
                        >
                          ยังไม่มีรายการบริการในใบงานนี้
                        </td>
                      </tr>
                    ) : (
                      activeOrder.items.map((it, idx) => (
                        <tr key={it.id}>
                          <td className="border border-slate-300 py-2 px-3 text-center font-mono tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-300 py-2 px-3">
                            <div className="font-semibold text-slate-900">{it.description}</div>
                            {it.partNumber && (
                              <div className="text-[10px] font-mono text-slate-500">
                                SKU: {it.partNumber}
                              </div>
                            )}
                          </td>
                          <td className="border border-slate-300 py-2 px-2 text-center font-mono tabular-nums">
                            {it.qty}
                          </td>
                          <td className="border border-slate-300 py-2 px-2 text-center">
                            {it.unit}
                          </td>
                          <td className="border border-slate-300 py-2 px-3 text-right font-mono tabular-nums">
                            {it.unitPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="border border-slate-300 py-2 px-3 text-right font-mono tabular-nums font-bold">
                            {(it.qty * it.unitPrice).toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                            })}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                {/* Notes & Totals */}
                <div className="grid grid-cols-12 gap-4 text-xs">
                  <div className="col-span-7 border border-slate-300 rounded-lg p-3 space-y-1.5">
                    <div>
                      <span className="font-bold text-slate-800">หมายเหตุหน้างาน:</span>{' '}
                      <span className="text-slate-700">{activeOrder.notes || '-'}</span>
                    </div>
                    <div>
                      <span className="font-bold text-slate-800">ข้อแนะนำช่าง:</span>{' '}
                      <span className="text-slate-700">{activeOrder.recommendations || '-'}</span>
                    </div>
                  </div>

                  <div className="col-span-5 border border-slate-300 rounded-lg p-3 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-600">รวมเป็นเงิน:</span>
                      <span className="font-mono tabular-nums font-semibold">
                        ฿{totals.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">ส่วนลด:</span>
                      <span className="font-mono tabular-nums">
                        -฿{activeOrder.discount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">ภาษีมูลค่าเพิ่ม 7%:</span>
                      <span className="font-mono tabular-nums">
                        ฿{totals.vat.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-slate-300 text-sm font-black text-slate-900">
                      <span>ยอดรวมสุทธิ:</span>
                      <span className="font-mono tabular-nums">
                        ฿{totals.grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Signatures */}
                <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs text-slate-700">
                  <div className="space-y-6">
                    <div className="border-b border-slate-400 pb-1 mx-4"></div>
                    <div>
                      <div className="font-bold">ผู้รับรถ / ที่ปรึกษาบริการ</div>
                      <div className="text-[11px] text-slate-500">({activeOrder.advisorName})</div>
                    </div>
                  </div>
                  <div className="space-y-6">
                    <div className="border-b border-slate-400 pb-1 mx-4"></div>
                    <div>
                      <div className="font-bold">ช่างผู้ตรวจเช็คซ่อมบำรุง</div>
                      <div className="text-[11px] text-slate-500">({activeOrder.technicianName})</div>
                    </div>
                  </div>
                  <div className="space-y-6">
                    <div className="border-b border-slate-400 pb-1 mx-4"></div>
                    <div>
                      <div className="font-bold">ลูกค้า / ผู้อนุมัติงานซ่อม</div>
                      <div className="text-[11px] text-slate-500">({activeOrder.customerName})</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons under preview */}
              <div className="flex items-center justify-end gap-2 no-print">
                <button
                  type="button"
                  onClick={() => setViewMode('form')}
                  className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold cursor-pointer"
                >
                  กลับไปแก้ไขข้อมูล
                </button>
                <button
                  type="button"
                  onClick={() => handleSave()}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                >
                  บันทึกข้อมูลลงระบบ
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>สั่งพิมพ์ / บันทึก PDF</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
