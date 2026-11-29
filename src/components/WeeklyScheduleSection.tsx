import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  Moon,
  Plus,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  SHIFT_META,
  SHIFT_ORDER,
  ShiftId,
  ShiftRegistration,
  ShiftSwapRequest,
  UserAccount,
  WeeklyAssignment,
} from '../types/attendance';
import {
  formatWeekRangeLabel,
  getMondayIsoDate,
  getWeekDays,
  shiftWeekIsoDate,
  slugifyCustomEmployeeId,
} from '../utils/schedule';
import { getTodayIsoDate } from '../utils/storage';
import { MyShiftSwapsSection, RequestSwapModal } from './ShiftSwapSection';

interface EditCellTarget {
  workDate: string;
  headerLabel: string;
  shiftId: ShiftId;
}

interface EditWeeklyCellModalProps {
  target: EditCellTarget | null;
  staffAccounts: UserAccount[];
  cellAssignments: WeeklyAssignment[];
  cellRegistrations: ShiftRegistration[];
  onClose: () => void;
  onSaveCell: (params: {
    workDate: string;
    shiftId: ShiftId;
    targetEmployees: Array<{ employeeId: string; employeeName: string }>;
  }) => Promise<void>;
}

function EditWeeklyCellModal({
  target,
  staffAccounts,
  cellAssignments,
  cellRegistrations,
  onClose,
  onSaveCell,
}: EditWeeklyCellModalProps) {
  const [selectedMap, setSelectedMap] = useState<Map<string, string>>(new Map());
  const [customName, setCustomName] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (target) {
      const next = new Map<string, string>();
      cellAssignments.forEach((a) => next.set(a.employeeId, a.employeeName));
      setSelectedMap(next);
      setCustomName('');
      setSaving(false);
    }
  }, [target, cellAssignments]);

  const regByEmpId = useMemo(() => {
    const map = new Map<string, ShiftRegistration>();
    cellRegistrations.forEach((r) => map.set(r.employeeId, r));
    return map;
  }, [cellRegistrations]);

  const isNightTarget = target?.shiftId === 'night';

  const sortedRoster = useMemo(() => {
    return [...staffAccounts].sort((a, b) => {
      const aReg = regByEmpId.has(a.id) ? 0 : 1;
      const bReg = regByEmpId.has(b.id) ? 0 : 1;
      if (aReg !== bReg) return aReg - bReg;
      if (isNightTarget) {
        const aNight = a.allowNightShift ? 0 : 1;
        const bNight = b.allowNightShift ? 0 : 1;
        if (aNight !== bNight) return aNight - bNight;
      }
      return a.fullName.localeCompare(b.fullName, 'vi');
    });
  }, [staffAccounts, regByEmpId, isNightTarget]);

  const customAssignedEntries = useMemo(() => {
    const knownIds = new Set(staffAccounts.map((s) => s.id));
    const list: Array<{ employeeId: string; employeeName: string }> = [];
    selectedMap.forEach((name, empId) => {
      if (!knownIds.has(empId)) {
        list.push({ employeeId: empId, employeeName: name });
      }
    });
    return list;
  }, [selectedMap, staffAccounts]);

  if (!target) return null;

  const toggleEmployee = (employeeId: string, employeeName: string) => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(employeeId)) {
        next.delete(employeeId);
      } else {
        next.set(employeeId, employeeName);
      }
      return next;
    });
  };

  const handleAddCustom = () => {
    const cleaned = customName.trim();
    if (!cleaned) return;
    const customId = slugifyCustomEmployeeId(cleaned);
    setSelectedMap((prev) => {
      const next = new Map(prev);
      next.set(customId, cleaned);
      return next;
    });
    setCustomName('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const targetEmployees: Array<{ employeeId: string; employeeName: string }> = [];
      selectedMap.forEach((employeeName, employeeId) => {
        targetEmployees.push({ employeeId, employeeName });
      });
      await onSaveCell({
        workDate: target.workDate,
        shiftId: target.shiftId,
        targetEmployees,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const shiftMeta = SHIFT_META[target.shiftId];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-2xl bg-pt-card border border-pt-border p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="text-xs font-bold text-pt-gold">Phân công ca làm việc</div>
            <h3 className="text-lg font-extrabold text-white mt-0.5">
              {target.headerLabel} · {shiftMeta.label}
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">{shiftMeta.timeRange}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-pt-elevated cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-300 mb-2">
              <span>Chọn nhân viên trực ca này</span>
              <span className="text-pt-gold tabular-nums">Đã chọn: {selectedMap.size}</span>
            </div>

            {sortedRoster.length === 0 && customAssignedEntries.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-pt-border text-xs text-zinc-400 text-center">
                Chưa có nhân viên trong hệ thống. Bạn có thể thêm tên nhân viên ở ô bên dưới.
              </div>
            ) : (
              <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                {sortedRoster.map((staff) => {
                  const checked = selectedMap.has(staff.id);
                  const reg = regByEmpId.get(staff.id);
                  return (
                    <label
                      key={staff.id}
                      className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border transition-colors cursor-pointer ${
                        checked
                          ? 'border-pt-gold bg-pt-gold/10'
                          : 'border-pt-border bg-[#101218] hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEmployee(staff.id, staff.fullName)}
                          className="accent-[#facc15] w-4 h-4 shrink-0"
                        />
                        <span className="text-sm font-semibold text-white truncate">
                          {staff.fullName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isNightTarget && (
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                              staff.allowNightShift
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                                : 'bg-zinc-800/80 text-zinc-400 border-zinc-700'
                            }`}
                          >
                            {staff.allowNightShift ? 'Được làm ca khuya' : 'Chưa chỉ định ca khuya'}
                          </span>
                        )}
                        {reg && (
                          <span className="text-[11px] font-semibold text-pt-gold shrink-0">
                            {reg.status === 'scheduled' ? 'Đã xếp lịch' : 'Có đăng ký ca này'}
                          </span>
                        )}
                      </div>
                    </label>
                  );
                })}

                {customAssignedEntries.map((item) => (
                  <label
                    key={item.employeeId}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-pt-gold bg-pt-gold/10 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={true}
                        onChange={() => toggleEmployee(item.employeeId, item.employeeName)}
                        className="accent-[#facc15] w-4 h-4 shrink-0"
                      />
                      <span className="text-sm font-semibold text-white truncate">
                        {item.employeeName}
                      </span>
                    </div>
                    <span className="text-[11px] text-zinc-400 shrink-0">Tên thêm trực tiếp</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-pt-border">
            <label
              htmlFor="custom-assign-name"
              className="block text-xs font-semibold text-zinc-300 mb-1.5"
            >
              Hoặc nhập thêm tên nhân viên khác
            </label>
            <div className="flex gap-2">
              <input
                id="custom-assign-name"
                type="text"
                maxLength={100}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="VD: Hoàng Bảo"
                className="flex-1 min-h-[40px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-500"
              />
              <button
                type="button"
                onClick={handleAddCustom}
                className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold bg-pt-elevated hover:bg-zinc-700 text-pt-gold border border-pt-border cursor-pointer whitespace-nowrap"
              >
                + Thêm tên
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-xl text-sm font-semibold bg-pt-elevated hover:bg-zinc-700 text-zinc-300 border border-pt-border cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-5 py-2 rounded-xl text-sm font-bold bg-pt-gold hover:bg-pt-gold-hover text-pt-bg cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : 'Lưu phân công'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface WeeklyScheduleSectionProps {
  mode: 'staff' | 'admin';
  currentUser: UserAccount;
  weekStartDate: string;
  onChangeWeek: (nextMondayIso: string) => void;
  assignments: WeeklyAssignment[];
  registrations: ShiftRegistration[];
  staffAccounts?: UserAccount[];
  pendingClubSwapRequests?: ShiftSwapRequest[];
  mySwapRequests?: ShiftSwapRequest[];
  // Staff callbacks
  onSaveStaffRegistrations?: (desiredSlots: Array<{ workDate: string; shiftId: ShiftId }>) => Promise<void>;
  onCreateSwapRequest?: (params: {
    assignment: WeeklyAssignment;
    substitute: UserAccount;
    reason: string;
  }) => Promise<boolean>;
  onCancelSwapRequest?: (swapId: string) => Promise<void>;
  // Admin callbacks
  onSaveWeeklyCell?: (params: {
    workDate: string;
    shiftId: ShiftId;
    targetEmployees: Array<{ employeeId: string; employeeName: string }>;
    currentCellAssignments: WeeklyAssignment[];
    cellRegistrations: ShiftRegistration[];
  }) => Promise<void>;
  onRemoveAssignment?: (assignment: WeeklyAssignment, matchingReg?: ShiftRegistration) => Promise<void>;
  onApproveRegistration?: (reg: ShiftRegistration) => Promise<void>;
  onApproveAllPendingRegistrations?: (pendingRegs: ShiftRegistration[]) => Promise<void>;
  onRejectRegistration?: (regId: string) => Promise<void>;
  onOpenSwapRequestsTab?: () => void;
}

export function WeeklyScheduleSection({
  mode,
  currentUser,
  weekStartDate,
  onChangeWeek,
  assignments,
  registrations,
  staffAccounts = [],
  pendingClubSwapRequests = [],
  mySwapRequests = [],
  onSaveStaffRegistrations,
  onCreateSwapRequest,
  onCancelSwapRequest,
  onSaveWeeklyCell,
  onRemoveAssignment,
  onApproveRegistration,
  onApproveAllPendingRegistrations,
  onRejectRegistration,
  onOpenSwapRequestsTab,
}: WeeklyScheduleSectionProps) {
  const todayIso = getTodayIsoDate();
  const currentWeekMonday = getMondayIsoDate();
  const nextWeekMonday = shiftWeekIsoDate(currentWeekMonday, 1);

  const weekDays = useMemo(() => getWeekDays(weekStartDate), [weekStartDate]);
  const weekRangeLabel = useMemo(() => formatWeekRangeLabel(weekStartDate), [weekStartDate]);

  const weekTag =
    weekStartDate === currentWeekMonday
      ? 'Tuần này'
      : weekStartDate === nextWeekMonday
        ? 'Tuần tới'
        : weekStartDate < currentWeekMonday
          ? 'Tuần trước'
          : 'Tuần sắp tới';

  // Group assignments by `${workDate}_${shiftId}`
  const assignmentsByCell = useMemo(() => {
    const map = new Map<string, WeeklyAssignment[]>();
    assignments.forEach((a) => {
      const key = `${a.workDate}_${a.shiftId}`;
      const arr = map.get(key) ?? [];
      arr.push(a);
      map.set(key, arr);
    });
    return map;
  }, [assignments]);

  // Group registrations by `${workDate}_${shiftId}`
  const regsByCell = useMemo(() => {
    const map = new Map<string, ShiftRegistration[]>();
    registrations.forEach((r) => {
      const key = `${r.workDate}_${r.shiftId}`;
      const arr = map.get(key) ?? [];
      arr.push(r);
      map.set(key, arr);
    });
    return map;
  }, [registrations]);

  // ==================== STAFF REGISTRATION STAGING STATE ====================
  const myAssignedKeys = useMemo(() => {
    const set = new Set<string>();
    assignments.forEach((a) => {
      if (a.employeeId === currentUser.id) {
        set.add(`${a.workDate}_${a.shiftId}`);
      }
    });
    return set;
  }, [assignments, currentUser.id]);

  const myRegsByKey = useMemo(() => {
    const map = new Map<string, ShiftRegistration>();
    registrations.forEach((r) => {
      if (r.employeeId === currentUser.id) {
        map.set(`${r.workDate}_${r.shiftId}`, r);
      }
    });
    return map;
  }, [registrations, currentUser.id]);

  const [stagedKeys, setStagedKeys] = useState<Set<string>>(new Set());
  const [savingStaffRegs, setSavingStaffRegs] = useState(false);

  useEffect(() => {
    const initial = new Set<string>();
    registrations.forEach((r) => {
      if (r.employeeId === currentUser.id) {
        initial.add(`${r.workDate}_${r.shiftId}`);
      }
    });
    setStagedKeys(initial);
  }, [registrations, currentUser.id, weekStartDate]);

  const canWorkNightShift = Boolean(currentUser.allowNightShift);

  const toggleStaffSlot = (workDate: string, shiftId: ShiftId) => {
    const key = `${workDate}_${shiftId}`;
    const existingReg = myRegsByKey.get(key);
    const isScheduled = existingReg?.status === 'scheduled' || myAssignedKeys.has(key);
    if (isScheduled) return; // Locked once Admin scheduled
    if (shiftId === 'night' && !canWorkNightShift && !stagedKeys.has(key)) {
      return; // Locked for staff not whitelisted for Ca khuya (20h-01h00)
    }

    setStagedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const hasUnsavedStaffChanges = useMemo(() => {
    if (mode !== 'staff') return false;
    const savedKeys = new Set(myRegsByKey.keys());
    if (stagedKeys.size !== savedKeys.size) return true;
    for (const k of stagedKeys) {
      if (!savedKeys.has(k)) return true;
    }
    return false;
  }, [mode, stagedKeys, myRegsByKey]);

  const handleSaveStaffRegsClick = async () => {
    if (!onSaveStaffRegistrations) return;
    setSavingStaffRegs(true);
    try {
      const desiredSlots: Array<{ workDate: string; shiftId: ShiftId }> = [];
      weekDays.forEach((day) => {
        SHIFT_ORDER.forEach((shiftId) => {
          const key = `${day.dateIso}_${shiftId}`;
          if (stagedKeys.has(key)) {
            if (shiftId === 'night' && !canWorkNightShift && !myAssignedKeys.has(key)) {
              return;
            }
            desiredSlots.push({ workDate: day.dateIso, shiftId });
          }
        });
      });
      await onSaveStaffRegistrations(desiredSlots);
    } finally {
      setSavingStaffRegs(false);
    }
  };

  // ==================== ADMIN EDIT MODAL, SWAP MODAL & REQUEST FILTER ====================
  const [editTarget, setEditTarget] = useState<EditCellTarget | null>(null);
  const [swapTargetAssignment, setSwapTargetAssignment] = useState<WeeklyAssignment | null>(null);
  const [regFilter, setRegFilter] = useState<'all' | 'pending' | 'scheduled'>('all');

  const pendingSwapBySlotEmp = useMemo(() => {
    const map = new Map<string, ShiftSwapRequest>();
    pendingClubSwapRequests.forEach((req) => {
      if (req.status === 'pending') {
        map.set(`${req.workDate}_${req.shiftId}_${req.requesterId}`, req);
      }
    });
    return map;
  }, [pendingClubSwapRequests]);

  const dayHeaderByIso = useMemo(() => {
    const map = new Map<string, string>();
    weekDays.forEach((d) => map.set(d.dateIso, d.headerLabel));
    return map;
  }, [weekDays]);

  const adminRegsWithComputedStatus = useMemo(() => {
    return registrations.map((r) => {
      const key = `${r.workDate}_${r.shiftId}`;
      const cellList = assignmentsByCell.get(key) ?? [];
      const isActuallyScheduled =
        r.status === 'scheduled' || cellList.some((a) => a.employeeId === r.employeeId);
      return {
        reg: r,
        isScheduled: isActuallyScheduled,
      };
    });
  }, [registrations, assignmentsByCell]);

  const pendingAdminRegs = useMemo(
    () => adminRegsWithComputedStatus.filter((x) => !x.isScheduled).map((x) => x.reg),
    [adminRegsWithComputedStatus]
  );

  const visibleAdminRegs = useMemo(() => {
    if (regFilter === 'pending') {
      return adminRegsWithComputedStatus.filter((x) => !x.isScheduled);
    }
    if (regFilter === 'scheduled') {
      return adminRegsWithComputedStatus.filter((x) => x.isScheduled);
    }
    return adminRegsWithComputedStatus;
  }, [adminRegsWithComputedStatus, regFilter]);

  const myRegisteredList = useMemo(() => {
    return registrations
      .filter((r) => r.employeeId === currentUser.id)
      .map((r) => {
        const key = `${r.workDate}_${r.shiftId}`;
        const isScheduled = r.status === 'scheduled' || myAssignedKeys.has(key);
        return { reg: r, isScheduled };
      });
  }, [registrations, currentUser.id, myAssignedKeys]);

  return (
    <div className="space-y-6">
      {/* Week Navigator Header */}
      <div className="rounded-2xl bg-pt-card border border-pt-border p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-pt-gold/15 border border-pt-gold/30 flex items-center justify-center shrink-0">
            <CalendarDays className="w-5 h-5 text-pt-gold" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                Lịch Làm Việc Tuần
              </h2>
              <span className="text-xs font-bold text-pt-gold">· {weekTag}</span>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
              Tuần: <strong className="text-zinc-200">{weekRangeLabel}</strong> · Đồng bộ trực tiếp qua Firestore
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeWeek(shiftWeekIsoDate(weekStartDate, -1))}
            className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#101218] hover:bg-pt-elevated text-zinc-200 border border-pt-border inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Tuần trước</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeWeek(currentWeekMonday)}
            className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
              weekStartDate === currentWeekMonday
                ? 'bg-pt-gold text-pt-bg border-pt-gold'
                : 'bg-[#101218] hover:bg-pt-elevated text-zinc-200 border-pt-border'
            }`}
          >
            Tuần hiện tại
          </button>

          <button
            type="button"
            onClick={() => onChangeWeek(nextWeekMonday)}
            className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
              weekStartDate === nextWeekMonday
                ? 'bg-pt-gold text-pt-bg border-pt-gold'
                : 'bg-[#101218] hover:bg-pt-elevated text-zinc-200 border-pt-border'
            }`}
          >
            Tuần tới
          </button>

          <button
            type="button"
            onClick={() => onChangeWeek(shiftWeekIsoDate(weekStartDate, 1))}
            className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#101218] hover:bg-pt-elevated text-zinc-200 border border-pt-border inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>Tuần sau</span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>

      {/* Admin alert strip when pending swap requests exist */}
      {mode === 'admin' && pendingClubSwapRequests.length > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-200">
            <ArrowLeftRight className="w-4 h-4 text-pt-gold shrink-0 mt-0.5" />
            <div>
              <span className="font-extrabold text-white">
                Có {pendingClubSwapRequests.length} yêu cầu đổi ca / nhờ làm thay đang chờ duyệt.
              </span>{' '}
              <span className="text-zinc-300">
                Các ca đang chờ đổi được gắn nhãn ngay trên bảng phân công bên dưới.
              </span>
            </div>
          </div>
          {onOpenSwapRequestsTab && (
            <button
              type="button"
              onClick={onOpenSwapRequestsTab}
              className="min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-pt-gold hover:bg-pt-gold-hover text-pt-bg cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              Xem &amp; duyệt đổi ca
            </button>
          )}
        </div>
      )}

      {/* 1. Official Club Weekly Schedule Table (Shared across Staff & Admin) */}
      <section className="rounded-2xl bg-pt-card border border-pt-border overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-pt-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-pt-gold shrink-0" />
              <span>Bảng Phân Công Lịch Làm Việc Tuần (Chính Thức)</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              {mode === 'admin'
                ? 'Bấm "+ Thêm / Sửa" ở từng ô để phân công nhiều nhân viên vào Ca Sáng, Ca Chiều, Ca Tối hoặc Ca Khuya (20h-01h00).'
                : 'Hiển thị lịch trực chính thức của toàn quán từ Thứ 2 đến Chủ Nhật. Ca của bạn được đánh dấu màu vàng kim và có nút "Đổi ca / Nhờ làm thay".'}
            </p>
          </div>
          <div className="text-xs text-zinc-400 tabular-nums shrink-0">
            Tổng lượt phân công: <strong className="text-pt-gold">{assignments.length}</strong>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left border-collapse">
            <thead>
              <tr className="bg-[#101218] border-b border-pt-border text-xs font-bold">
                <th className="py-3.5 px-4 text-zinc-400 w-44">Ca làm việc</th>
                {weekDays.map((day) => {
                  const isToday = day.dateIso === todayIso;
                  return (
                    <th
                      key={day.dateIso}
                      className={`py-3.5 px-3 text-center whitespace-nowrap tabular-nums border-l border-pt-border/60 ${
                        isToday ? 'text-pt-gold bg-pt-gold/10' : 'text-zinc-200'
                      }`}
                    >
                      <div>{day.headerLabel}</div>
                      {isToday && (
                        <div className="text-[10px] font-semibold text-pt-gold mt-0.5">Hôm nay</div>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-pt-border">
              {SHIFT_ORDER.map((shiftId) => {
                const meta = SHIFT_META[shiftId];
                return (
                  <tr key={shiftId} className="align-top">
                    <td className="p-4 bg-[#111319] border-r border-pt-border">
                      <div className="text-sm font-extrabold text-white">{meta.label}</div>
                      <div className="font-mono text-xs text-pt-gold mt-0.5 tabular-nums">
                        {meta.timeRange}
                      </div>
                    </td>

                    {weekDays.map((day) => {
                      const key = `${day.dateIso}_${shiftId}`;
                      const cellAssignments = assignmentsByCell.get(key) ?? [];
                      const cellRegs = regsByCell.get(key) ?? [];
                      const pendingCountInCell = cellRegs.filter(
                        (r) =>
                          r.status === 'pending' &&
                          !cellAssignments.some((a) => a.employeeId === r.employeeId)
                      ).length;

                      return (
                        <td
                          key={key}
                          className={`p-2.5 border-l border-pt-border/60 min-w-[140px] ${
                            day.dateIso === todayIso ? 'bg-pt-gold/[0.03]' : ''
                          }`}
                        >
                          <div className="space-y-1.5 min-h-[76px] flex flex-col justify-between">
                            <div className="space-y-1.5">
                              {cellAssignments.length === 0 ? (
                                <div className="text-[11px] text-zinc-500 italic py-1 text-center">
                                  Chưa xếp ca
                                </div>
                              ) : (
                                cellAssignments.map((item) => {
                                  const isMe = item.employeeId === currentUser.id;
                                  const pendingSwap = pendingSwapBySlotEmp.get(
                                    `${item.workDate}_${item.shiftId}_${item.employeeId}`
                                  );
                                  return (
                                    <div
                                      key={item.id}
                                      className={`px-2 py-1.5 rounded-lg border text-xs space-y-1 ${
                                        isMe
                                          ? 'border-pt-gold/60 bg-pt-gold/15 text-pt-gold font-bold'
                                          : 'border-pt-border bg-[#101218] text-zinc-100 font-semibold'
                                      }`}
                                    >
                                      <div className="flex items-start justify-between gap-1.5">
                                        <div className="min-w-0">
                                          <div className="truncate">{item.employeeName}</div>
                                          {item.replacedFromName && (
                                            <div className="text-[10px] font-medium text-emerald-300/90 leading-tight">
                                              (thay {item.replacedFromName})
                                            </div>
                                          )}
                                        </div>
                                        {mode === 'admin' && onRemoveAssignment && (
                                          <button
                                            type="button"
                                            title={`Gỡ ${item.employeeName} khỏi ca này`}
                                            onClick={() => {
                                              const matchingReg = cellRegs.find(
                                                (r) => r.employeeId === item.employeeId
                                              );
                                              void onRemoveAssignment(item, matchingReg);
                                            }}
                                            className="text-zinc-400 hover:text-rose-400 shrink-0 cursor-pointer p-0.5"
                                          >
                                            <X className="w-3 h-3" />
                                          </button>
                                        )}
                                      </div>

                                      {pendingSwap && (
                                        <div className="text-[10px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded px-1.5 py-0.5 leading-snug">
                                          {item.employeeName} → xin đổi sang {pendingSwap.substituteName}
                                        </div>
                                      )}

                                      {mode === 'staff' && isMe && (
                                        <div className="pt-0.5">
                                          {pendingSwap ? (
                                            onCancelSwapRequest && (
                                              <button
                                                type="button"
                                                onClick={() => void onCancelSwapRequest(pendingSwap.id)}
                                                className="w-full px-2 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[10px] font-bold cursor-pointer"
                                              >
                                                Hủy đổi ca
                                              </button>
                                            )
                                          ) : (
                                            onCreateSwapRequest && (
                                              <button
                                                type="button"
                                                onClick={() => setSwapTargetAssignment(item)}
                                                className="w-full px-2 py-1 rounded-md bg-[#101218] hover:bg-pt-gold hover:text-pt-bg text-pt-gold border border-pt-gold/45 text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                                              >
                                                <ArrowLeftRight className="w-3 h-3 shrink-0" />
                                                <span>Đổi ca / Nhờ làm thay</span>
                                              </button>
                                            )
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })
                              )}
                            </div>

                            {mode === 'admin' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditTarget({
                                    workDate: day.dateIso,
                                    headerLabel: day.headerLabel,
                                    shiftId,
                                  })
                                }
                                className="w-full min-h-[28px] px-2 py-1 rounded-lg border border-dashed border-zinc-700 hover:border-pt-gold text-[11px] font-semibold text-zinc-400 hover:text-pt-gold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                              >
                                <Plus className="w-3 h-3 shrink-0" />
                                <span>
                                  {pendingCountInCell > 0
                                    ? `Xếp ca (+${pendingCountInCell} chờ)`
                                    : 'Thêm / Sửa'}
                                </span>
                              </button>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 1B. STAFF VIEW: My Shift Swap Requests Status List */}
      {mode === 'staff' && onCancelSwapRequest && (
        <MyShiftSwapsSection
          requests={mySwapRequests}
          onCancelRequest={onCancelSwapRequest}
        />
      )}

      {/* 2A. STAFF VIEW: Availability Registration Matrix & Status List */}
      {mode === 'staff' && (
        <section className="rounded-2xl bg-pt-card border border-pt-border overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-pt-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-pt-gold/5">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                Đăng Ký Ca Làm Tuần Này / Tuần Tới ({weekTag})
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Tích chọn các buổi (Sáng / Chiều / Tối{canWorkNightShift ? ' / Khuya 20h-01h00' : ''}) bạn có thể đi làm trong tuần {weekRangeLabel} rồi bấm gửi đăng ký.
              </p>
            </div>

            <button
              type="button"
              disabled={savingStaffRegs || !hasUnsavedStaffChanges}
              onClick={handleSaveStaffRegsClick}
              className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold bg-pt-gold hover:bg-pt-gold-hover text-pt-bg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed self-start sm:self-auto"
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>
                {savingStaffRegs
                  ? 'Đang gửi...'
                  : hasUnsavedStaffChanges
                    ? `Gửi / Lưu đăng ký (${stagedKeys.size} ca)`
                    : 'Đã đồng bộ đăng ký'}
              </span>
            </button>
          </div>

          {!canWorkNightShift && (
            <div className="px-5 py-2.5 bg-amber-500/10 border-b border-amber-500/25 flex items-center gap-2 text-xs text-amber-200">
              <Lock className="w-3.5 h-3.5 text-pt-gold shrink-0" />
              <span>
                <strong className="text-white">Ca khuya (20h-01h00):</strong> Chưa được quản lý chỉ định làm ca khuya 20h-01h00. Liên hệ Quản lý nếu bạn nhận trực ca khuya.
              </span>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left border-collapse">
              <thead>
                <tr className="bg-[#101218] border-b border-pt-border text-xs font-bold">
                  <th className="py-3 px-4 text-zinc-400 w-44">Chọn ca đăng ký</th>
                  {weekDays.map((day) => (
                    <th
                      key={day.dateIso}
                      className="py-3 px-2.5 text-center text-zinc-200 whitespace-nowrap tabular-nums border-l border-pt-border/60"
                    >
                      {day.headerLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-pt-border">
                {SHIFT_ORDER.map((shiftId) => {
                  const meta = SHIFT_META[shiftId];
                  const isNightRow = shiftId === 'night';
                  const rowLockedForStaff = isNightRow && !canWorkNightShift;
                  return (
                    <tr key={shiftId}>
                      <td className="p-4 bg-[#111319] border-r border-pt-border">
                        <div className="flex items-center gap-1.5">
                          {isNightRow && <Moon className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                          <span className="text-sm font-bold text-white">{meta.label}</span>
                        </div>
                        <div className="font-mono text-xs text-zinc-400 mt-0.5 tabular-nums">
                          {meta.timeRange}
                        </div>
                        {rowLockedForStaff && (
                          <div className="text-[10px] font-medium text-amber-300/90 mt-1 leading-snug">
                            Chưa được quản lý chỉ định làm ca khuya 20h-01h00
                          </div>
                        )}
                      </td>

                      {weekDays.map((day) => {
                        const key = `${day.dateIso}_${shiftId}`;
                        const existingReg = myRegsByKey.get(key);
                        const isScheduled =
                          existingReg?.status === 'scheduled' || myAssignedKeys.has(key);
                        const isStaged = stagedKeys.has(key);
                        const isNightLockedCell = rowLockedForStaff && !isScheduled && !isStaged;

                        return (
                          <td
                            key={key}
                            className="p-2 border-l border-pt-border/60 text-center"
                          >
                            <button
                              type="button"
                              disabled={isScheduled || isNightLockedCell}
                              onClick={() => toggleStaffSlot(day.dateIso, shiftId)}
                              title={
                                isNightLockedCell
                                  ? 'Chưa được quản lý chỉ định làm ca khuya 20h-01h00'
                                  : undefined
                              }
                              className={`w-full min-h-[60px] px-2 py-2 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors ${
                                isScheduled
                                  ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300 cursor-default'
                                  : isNightLockedCell
                                    ? 'border-pt-border/60 bg-[#0b0d12] text-zinc-500 cursor-not-allowed opacity-70'
                                    : isStaged
                                      ? 'border-pt-gold bg-pt-gold/15 text-pt-gold cursor-pointer'
                                      : 'border-pt-border bg-[#101218] text-zinc-400 hover:border-pt-gold/50 hover:text-zinc-200 cursor-pointer'
                              }`}
                            >
                              {isScheduled ? (
                                <>
                                  <Check className="w-4 h-4 shrink-0" />
                                  <span className="text-[11px] font-bold">Đã được xếp lịch</span>
                                </>
                              ) : isNightLockedCell ? (
                                <>
                                  <Lock className="w-3.5 h-3.5 shrink-0" />
                                  <span className="text-[10px]">Chưa chỉ định</span>
                                </>
                              ) : isStaged ? (
                                <>
                                  <Clock className="w-4 h-4 shrink-0" />
                                  <span className="text-[11px] font-bold">
                                    {existingReg ? 'Chờ quản lý xếp lịch' : 'Sẽ đăng ký'}
                                  </span>
                                </>
                              ) : (
                                <span className="text-[11px]">Chọn đăng ký</span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Explicit Status Summary of Staff's Registered Shifts */}
          <div className="p-5 sm:p-6 border-t border-pt-border bg-[#101218]/60">
            <h4 className="text-sm font-extrabold text-white mb-3">
              Trạng Thái Các Ca Bạn Đã Đăng Ký ({myRegisteredList.length})
            </h4>
            {myRegisteredList.length === 0 ? (
              <div className="text-xs text-zinc-400">
                Bạn chưa gửi đăng ký ca nào cho tuần {weekRangeLabel}. Hãy tích chọn các ô phía trên và bấm &ldquo;Gửi / Lưu đăng ký&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {myRegisteredList.map(({ reg, isScheduled }) => {
                  const meta = SHIFT_META[reg.shiftId];
                  const dayLabel = dayHeaderByIso.get(reg.workDate) || reg.workDate;
                  return (
                    <div
                      key={reg.id}
                      className="p-3 rounded-xl bg-pt-card border border-pt-border flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{dayLabel}</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                          {meta.label} ({meta.timeRange})
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold px-2 py-1 rounded-lg border shrink-0 whitespace-nowrap ${
                          isScheduled
                            ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                            : 'border-pt-gold/35 bg-pt-gold/15 text-pt-gold'
                        }`}
                      >
                        {isScheduled ? 'Đã được xếp lịch' : 'Chờ quản lý xếp lịch'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 2B. ADMIN VIEW: Staff Shift Preferences Queue & Assignment Actions */}
      {mode === 'admin' && (
        <section className="rounded-2xl bg-pt-card border border-pt-border overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-pt-border flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                Danh Sách Nhân Viên Đăng Ký Nguyện Vọng Ca ({weekTag})
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Duyệt nhanh yêu cầu đăng ký của nhân viên để đưa vào Bảng Phân Công Tuần chính thức ở trên.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#101218] border border-pt-border">
                {(
                  [
                    { key: 'all', label: 'Tất cả' },
                    { key: 'pending', label: `Chờ xếp (${pendingAdminRegs.length})` },
                    { key: 'scheduled', label: 'Đã xếp lịch' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setRegFilter(tab.key)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      regFilter === tab.key
                        ? 'bg-pt-gold text-pt-bg font-bold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {pendingAdminRegs.length > 0 && onApproveAllPendingRegistrations && (
                <button
                  type="button"
                  onClick={() => void onApproveAllPendingRegistrations(pendingAdminRegs)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <CheckCheck className="w-4 h-4 shrink-0" />
                  <span>Duyệt tất cả ({pendingAdminRegs.length})</span>
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#101218] border-b border-pt-border text-[11px] font-bold text-zinc-400">
                  <th className="py-3 px-5">Ngày</th>
                  <th className="py-3 px-4">Ca làm việc</th>
                  <th className="py-3 px-4">Nhân viên đăng ký</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-pt-border/60 text-xs">
                {visibleAdminRegs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-7 text-center text-zinc-400">
                      Chưa có yêu cầu đăng ký ca nào phù hợp trong tuần {weekRangeLabel}.
                    </td>
                  </tr>
                ) : (
                  visibleAdminRegs.map(({ reg, isScheduled }) => {
                    const meta = SHIFT_META[reg.shiftId];
                    const dayLabel = dayHeaderByIso.get(reg.workDate) || reg.workDate;
                    return (
                      <tr key={reg.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-5 font-bold text-white tabular-nums whitespace-nowrap">
                          {dayLabel}
                        </td>
                        <td className="py-3 px-4 text-zinc-200 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              reg.shiftId === 'night' ? 'text-amber-300' : ''
                            }`}
                          >
                            {meta.label}
                          </span>{' '}
                          <span className="font-mono text-zinc-400">({meta.timeRange})</span>
                        </td>
                        <td className="py-3 px-4 font-bold text-white">{reg.employeeName}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                              isScheduled
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : 'bg-pt-gold/15 text-pt-gold border-pt-gold/30'
                            }`}
                          >
                            {isScheduled ? (
                              <>
                                <Check className="w-3 h-3 shrink-0" />
                                <span>Đã được xếp lịch</span>
                              </>
                            ) : (
                              <>
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>Chờ quản lý xếp lịch</span>
                              </>
                            )}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {!isScheduled && onApproveRegistration && (
                              <button
                                type="button"
                                onClick={() => void onApproveRegistration(reg)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                <span>Duyệt vào lịch</span>
                              </button>
                            )}
                            {onRejectRegistration && (
                              <button
                                type="button"
                                onClick={() => void onRejectRegistration(reg.id)}
                                title="Xóa nguyện vọng đăng ký này"
                                className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>{isScheduled ? 'Xóa ĐK' : 'Từ chối'}</span>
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
        </section>
      )}

      {mode === 'staff' && onCreateSwapRequest && (
        <RequestSwapModal
          assignment={swapTargetAssignment}
          currentUser={currentUser}
          staffAccounts={staffAccounts}
          cellAssignments={
            swapTargetAssignment
              ? (assignmentsByCell.get(`${swapTargetAssignment.workDate}_${swapTargetAssignment.shiftId}`) ?? [])
              : []
          }
          onClose={() => setSwapTargetAssignment(null)}
          onSubmit={onCreateSwapRequest}
        />
      )}

      {mode === 'admin' && onSaveWeeklyCell && (
        <EditWeeklyCellModal
          target={editTarget}
          staffAccounts={staffAccounts}
          cellAssignments={
            editTarget ? (assignmentsByCell.get(`${editTarget.workDate}_${editTarget.shiftId}`) ?? []) : []
          }
          cellRegistrations={
            editTarget ? (regsByCell.get(`${editTarget.workDate}_${editTarget.shiftId}`) ?? []) : []
          }
          onClose={() => setEditTarget(null)}
          onSaveCell={async ({ workDate, shiftId, targetEmployees }) => {
            const key = `${workDate}_${shiftId}`;
            await onSaveWeeklyCell({
              workDate,
              shiftId,
              targetEmployees,
              currentCellAssignments: assignmentsByCell.get(key) ?? [],
              cellRegistrations: regsByCell.get(key) ?? [],
            });
          }}
        />
      )}
    </div>
  );
}
