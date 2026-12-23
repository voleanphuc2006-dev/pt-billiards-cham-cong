import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  Calendar,
  CalendarCheck2,
  CalendarCog,
  CalendarDays,
  Check,
  Clock,
  HandCoins,
  Lock,
  Moon,
  Pencil,
  Send,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AttendanceEntryMode,
  LATE_NIGHT_PRESETS,
  MonthlyPayrollSummary,
  OVERTIME_STEPS,
  PAYROLL_ADJUSTMENT_META,
  PayrollAdjustment,
  PayrollAdjustmentType,
  QUARTER_HOUR_TIME_OPTIONS,
  SHIFT_META,
  SHIFT_ORDER,
  ShiftId,
  ShiftRecord,
  ShiftRegistration,
  ShiftSwapRequest,
  UserAccount,
  WeeklyAssignment,
} from '../types/attendance';
import { formatTimeClockVi, getLockedShiftsForDate } from '../utils/attendanceAnomalies';
import {
  calculateSalaryVnd,
  calculateTimeRangeDuration,
  formatCustomTimeRangeLabel,
  formatDurationLabel,
  formatMonthLabel,
  formatShiftRecordScheduleSummary,
  formatVnDate,
  formatVnDecimalHours,
  formatVnd,
  getCurrentMonthKey,
  getTodayIsoDate,
  normalizeStaffHourlyRate,
} from '../utils/storage';
import { AttendanceLogSection } from './AttendanceLogSection';
import { ShiftSwapAdminSection } from './ShiftSwapSection';
import { StatusTag } from './StatusTag';
import { WeeklyScheduleSection } from './WeeklyScheduleSection';

interface StaffDashboardProps {
  user: UserAccount;
  records: ShiftRecord[];
  staffDirectory: UserAccount[];
  weekStartDate: string;
  onChangeWeek: (nextMondayIso: string) => void;
  weeklyAssignments: WeeklyAssignment[];
  myWeeklyAssignments?: WeeklyAssignment[];
  myShiftRegistrations: ShiftRegistration[];
  allShiftRegistrations?: ShiftRegistration[];
  pendingClubSwapRequests: ShiftSwapRequest[];
  mySwapRequests: ShiftSwapRequest[];
  allSwapRequests?: ShiftSwapRequest[];
  customTimeRecords?: ShiftRecord[];
  onReviewCustomTimeRecord?: (recordId: string, decision: 'approved' | 'rejected') => Promise<void>;
  onSaveStaffRegistrations: (
    desiredSlots: Array<{ workDate: string; shiftId: ShiftId }>
  ) => Promise<void>;
  onCancelDayRegistrations: (regs: ShiftRegistration[]) => Promise<void>;
  onDismissRejectedRegistrations: (regs: ShiftRegistration[]) => Promise<void>;
  onCreateSwapRequest: (params: {
    assignment: WeeklyAssignment;
    substitute: UserAccount;
    reason: string;
  }) => Promise<boolean>;
  onCancelSwapRequest: (swapId: string) => Promise<void>;
  onSaveWeeklyCell?: (params: {
    workDate: string;
    shiftId: ShiftId;
    targetEmployees: Array<{ employeeId: string; employeeName: string }>;
    currentCellAssignments: WeeklyAssignment[];
    cellRegistrations: ShiftRegistration[];
  }) => Promise<void>;
  onRemoveAssignment?: (
    assignment: WeeklyAssignment,
    matchingReg?: ShiftRegistration
  ) => Promise<void>;
  onApproveRegistration?: (reg: ShiftRegistration) => Promise<void>;
  onApproveAllPendingRegistrations?: (pendingRegs: ShiftRegistration[]) => Promise<void>;
  onRejectRegistration?: (regId: string) => Promise<void>;
  onDeleteRegistration?: (regId: string) => Promise<void>;
  onApproveSwapRequest?: (req: ShiftSwapRequest) => Promise<void>;
  onRejectSwapRequest?: (swapId: string) => Promise<void>;
  onSubmitShift: (payload: {
    workDate: string;
    entryMode: AttendanceEntryMode;
    shifts: ShiftId[];
    overtimeMinutes: number;
    startTime?: string;
    endTime?: string;
    note: string;
  }) => Promise<boolean>;
  onCancelPendingRecord: (recordId: string) => void;
  onUpdateDisplayName: (newName: string) => Promise<void>;
  payrollAdjustments?: PayrollAdjustment[];
  onOpenRequestAdvanceModal?: () => void;
  onCancelPendingAdjustment?: (adjustmentId: string) => void;
}

const QUICK_OVERTIME_PILLS = [0, 15, 30, 45, 60, 75, 90, 120, 150, 180];

export function StaffDashboard({
  user,
  records,
  staffDirectory,
  weekStartDate,
  onChangeWeek,
  weeklyAssignments,
  myWeeklyAssignments,
  myShiftRegistrations,
  allShiftRegistrations = [],
  pendingClubSwapRequests,
  mySwapRequests,
  allSwapRequests = [],
  customTimeRecords = [],
  onReviewCustomTimeRecord,
  onSaveStaffRegistrations,
  onCancelDayRegistrations,
  onDismissRejectedRegistrations,
  onCreateSwapRequest,
  onCancelSwapRequest,
  onSaveWeeklyCell,
  onRemoveAssignment,
  onApproveRegistration,
  onApproveAllPendingRegistrations,
  onRejectRegistration,
  onDeleteRegistration,
  onApproveSwapRequest,
  onRejectSwapRequest,
  onSubmitShift,
  onCancelPendingRecord,
  onUpdateDisplayName,
  payrollAdjustments = [],
  onOpenRequestAdvanceModal,
  onCancelPendingAdjustment,
}: StaffDashboardProps) {
  const isScheduleManager = user.role === 'staff' && Boolean(user.canManageSchedule);
  const [activeTab, setActiveTab] = useState<
    'attendance' | 'schedule' | 'manage_schedule' | 'manage_swaps' | 'manage_custom_time'
  >('attendance');
  const effectiveTab =
    !isScheduleManager &&
    (activeTab === 'manage_schedule' ||
      activeTab === 'manage_swaps' ||
      activeTab === 'manage_custom_time')
      ? 'attendance'
      : activeTab;
  const [now, setNow] = useState(() => new Date());
  const [workDate, setWorkDate] = useState(() => getTodayIsoDate());
  const [entryMode, setEntryMode] = useState<AttendanceEntryMode>('standard');
  const [selectedShifts, setSelectedShifts] = useState<ShiftId[]>([]);
  const [overtimeMinutes, setOvertimeMinutes] = useState<number>(0);
  const [customStartTime, setCustomStartTime] = useState<string>('19:00');
  const [customEndTime, setCustomEndTime] = useState<string>('00:30');
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [historyMonthFilter, setHistoryMonthFilter] = useState<string>(() => getCurrentMonthKey());
  const [adjustmentTypeFilter, setAdjustmentTypeFilter] = useState<'all' | PayrollAdjustmentType>(
    'all'
  );
  const [salaryMonthFilter, setSalaryMonthFilter] = useState<string>('all');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(user.fullName);

  const hourlyRate = normalizeStaffHourlyRate(user.hourlyRate);
  const canWorkNightShift = Boolean(user.allowNightShift);

  const effectiveMyAssignments = useMemo(() => {
    if (myWeeklyAssignments) return myWeeklyAssignments;
    return weeklyAssignments.filter((a) => a.employeeId === user.id);
  }, [myWeeklyAssignments, weeklyAssignments, user.id]);

  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  const todayAssignments = useMemo(() => {
    return effectiveMyAssignments
      .filter((a) => a.workDate === todayIso)
      .sort(
        (a, b) => SHIFT_ORDER.indexOf(a.shiftId) - SHIFT_ORDER.indexOf(b.shiftId)
      );
  }, [effectiveMyAssignments, todayIso]);

  const selectedDateAssignmentMap = useMemo(() => {
    const map = new Map<ShiftId, WeeklyAssignment>();
    effectiveMyAssignments.forEach((a) => {
      if (a.workDate === workDate) {
        map.set(a.shiftId, a);
      }
    });
    return map;
  }, [effectiveMyAssignments, workDate]);

  const myRecords = useMemo(
    () => records.filter((r) => r.employeeId === user.id),
    [records, user.id]
  );

  const lockedShiftsMap = useMemo(
    () => getLockedShiftsForDate(myRecords, user.id, workDate),
    [myRecords, user.id, workDate]
  );

  const todayLockedShiftsMap = useMemo(
    () => getLockedShiftsForDate(myRecords, user.id, todayIso),
    [myRecords, user.id, todayIso]
  );

  const availableSelectableShiftsCount = useMemo(() => {
    let count = 0;
    selectedDateAssignmentMap.forEach((_val, shiftId) => {
      if (shiftId === 'night' && !canWorkNightShift) return;
      if (lockedShiftsMap.has(shiftId)) return;
      count += 1;
    });
    return count;
  }, [selectedDateAssignmentMap, canWorkNightShift, lockedShiftsMap]);

  useEffect(() => {
    setSelectedShifts((prev) =>
      prev.filter((id) => {
        if (id === 'night' && !canWorkNightShift) return false;
        if (lockedShiftsMap.has(id)) return false;
        return selectedDateAssignmentMap.has(id);
      })
    );
  }, [canWorkNightShift, selectedDateAssignmentMap, lockedShiftsMap]);

  useEffect(() => {
    setDraftName(user.fullName);
  }, [user.fullName]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const baseHours = useMemo(
    () => selectedShifts.reduce((acc, id) => acc + SHIFT_META[id].hours, 0),
    [selectedShifts]
  );

  const customTimeRange = useMemo(
    () => calculateTimeRangeDuration(customStartTime, customEndTime),
    [customStartTime, customEndTime]
  );

  const totalMinutes =
    entryMode === 'custom_time'
      ? customTimeRange.totalMinutes
      : baseHours * 60 + overtimeMinutes;
  const estimatedShiftPay = calculateSalaryVnd(totalMinutes, hourlyRate);

  const myAdjustments = useMemo(
    () =>
      payrollAdjustments
        .filter((a) => a.employeeId === user.id)
        .sort((a, b) => {
          const dateDiff = (b.effectiveDate || '').localeCompare(a.effectiveDate || '');
          if (dateDiff !== 0) return dateDiff;
          return (b.createdAt || 0) - (a.createdAt || 0);
        }),
    [payrollAdjustments, user.id]
  );

  const stats = useMemo(() => {
    const approved = myRecords.filter((r) => r.status === 'approved');
    const pending = myRecords.filter((r) => r.status === 'pending');
    const approvedTotalMins = approved.reduce((s, r) => s + (Number(r.totalMinutes) || 0), 0);
    const approvedOtMins = approved.reduce((s, r) => s + (Number(r.overtimeMinutes) || 0), 0);
    const approvedBaseHours = approved.reduce((s, r) => s + (Number(r.baseHours) || 0), 0);
    const approvedAdjustedMins = approved.reduce(
      (s, r) => s + (r.entryMode === 'custom_time' ? Number(r.totalMinutes) || 0 : 0),
      0
    );
    const pendingTotalMins = pending.reduce((s, r) => s + (Number(r.totalMinutes) || 0), 0);
    const approvedBaseSalaryVnd = calculateSalaryVnd(approvedTotalMins, hourlyRate);

    let approvedBonusVnd = 0;
    let approvedPenaltyVnd = 0;
    let approvedAdvanceVnd = 0;
    let pendingAdvanceCount = 0;
    let pendingAdvanceVnd = 0;

    myAdjustments.forEach((adj) => {
      const amt = Math.max(0, Number(adj.amountVnd) || 0);
      if (adj.status === 'approved') {
        if (adj.type === 'bonus') approvedBonusVnd += amt;
        else if (adj.type === 'penalty') approvedPenaltyVnd += amt;
        else if (adj.type === 'advance') approvedAdvanceVnd += amt;
      } else if (adj.status === 'pending' && adj.type === 'advance') {
        pendingAdvanceCount += 1;
        pendingAdvanceVnd += amt;
      }
    });

    const approvedNetSalaryVnd =
      approvedBaseSalaryVnd + approvedBonusVnd - approvedPenaltyVnd - approvedAdvanceVnd;

    return {
      approvedTotalMins,
      approvedOtMins,
      approvedBaseHours,
      approvedAdjustedMins,
      approvedBaseSalaryVnd,
      approvedBonusVnd,
      approvedPenaltyVnd,
      approvedAdvanceVnd,
      approvedNetSalaryVnd,
      approvedSalaryVnd: approvedNetSalaryVnd,
      pendingTotalMins,
      pendingCount: pending.length,
      approvedCount: approved.length,
      pendingAdvanceCount,
      pendingAdvanceVnd,
    };
  }, [myRecords, myAdjustments, hourlyRate]);

  const monthlySummaries = useMemo<MonthlyPayrollSummary[]>(() => {
    const map = new Map<string, MonthlyPayrollSummary>();

    const ensureMonth = (monthKey: string): MonthlyPayrollSummary => {
      const existing = map.get(monthKey);
      if (existing) return existing;
      const fresh: MonthlyPayrollSummary = {
        monthKey,
        approvedBaseHours: 0,
        approvedOtMinutes: 0,
        approvedAdjustedMinutes: 0,
        approvedTotalMinutes: 0,
        pendingTotalMinutes: 0,
        pendingCount: 0,
        approvedCount: 0,
        baseSalaryVnd: 0,
        bonusVnd: 0,
        penaltyVnd: 0,
        advanceVnd: 0,
        netSalaryVnd: 0,
        salaryVnd: 0,
      };
      map.set(monthKey, fresh);
      return fresh;
    };

    myRecords.forEach((rec) => {
      const monthKey = rec.workDate && rec.workDate.length >= 7 ? rec.workDate.slice(0, 7) : '';
      if (!monthKey) return;

      const cur = ensureMonth(monthKey);
      if (rec.status === 'approved') {
        cur.approvedBaseHours += Number(rec.baseHours) || 0;
        cur.approvedOtMinutes += Number(rec.overtimeMinutes) || 0;
        if (rec.entryMode === 'custom_time') {
          cur.approvedAdjustedMinutes += Number(rec.totalMinutes) || 0;
        }
        cur.approvedTotalMinutes += Number(rec.totalMinutes) || 0;
        cur.approvedCount += 1;
      } else if (rec.status === 'pending') {
        cur.pendingTotalMinutes += Number(rec.totalMinutes) || 0;
        cur.pendingCount += 1;
      }
    });

    myAdjustments.forEach((adj) => {
      if (adj.status !== 'approved') return;
      const monthKey =
        adj.monthKey && adj.monthKey.length >= 7
          ? adj.monthKey.slice(0, 7)
          : adj.effectiveDate && adj.effectiveDate.length >= 7
            ? adj.effectiveDate.slice(0, 7)
            : '';
      if (!monthKey) return;

      const cur = ensureMonth(monthKey);
      const amt = Math.max(0, Number(adj.amountVnd) || 0);
      if (adj.type === 'bonus') cur.bonusVnd += amt;
      else if (adj.type === 'penalty') cur.penaltyVnd += amt;
      else if (adj.type === 'advance') cur.advanceVnd += amt;
    });

    map.forEach((cur) => {
      cur.baseSalaryVnd = calculateSalaryVnd(cur.approvedTotalMinutes, hourlyRate);
      cur.netSalaryVnd = cur.baseSalaryVnd + cur.bonusVnd - cur.penaltyVnd - cur.advanceVnd;
      cur.salaryVnd = cur.netSalaryVnd;
    });

    return Array.from(map.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [myRecords, myAdjustments, hourlyRate]);

  const effectiveSalaryMonth =
    salaryMonthFilter === 'all' || monthlySummaries.some((m) => m.monthKey === salaryMonthFilter)
      ? salaryMonthFilter
      : 'all';

  const visibleMonthlySummaries = useMemo(() => {
    if (effectiveSalaryMonth === 'all') return monthlySummaries;
    return monthlySummaries.filter((m) => m.monthKey === effectiveSalaryMonth);
  }, [monthlySummaries, effectiveSalaryMonth]);

  const visibleAdjustments = useMemo(() => {
    return myAdjustments.filter((adj) => {
      if (effectiveSalaryMonth !== 'all') {
        const adjMonth =
          adj.monthKey || (adj.effectiveDate ? adj.effectiveDate.slice(0, 7) : '');
        if (adjMonth !== effectiveSalaryMonth) return false;
      }
      if (adjustmentTypeFilter !== 'all' && adj.type !== adjustmentTypeFilter) return false;
      return true;
    });
  }, [myAdjustments, effectiveSalaryMonth, adjustmentTypeFilter]);

  const toggleShift = (id: ShiftId) => {
    if (id === 'night' && !canWorkNightShift) return;
    if (!selectedDateAssignmentMap.has(id)) return;
    if (lockedShiftsMap.has(id)) return;
    setSelectedShifts((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (entryMode === 'standard') {
      if (
        selectedDateAssignmentMap.size === 0 ||
        selectedShifts.length === 0 ||
        selectedShifts.some((id) => lockedShiftsMap.has(id))
      ) {
        return;
      }
    } else if (!note.trim()) {
      setNoteError(
        'Vui lòng nhập lý do chấm công điều chỉnh (VD: làm thay gấp cho nhân viên X, tăng ca đột xuất...).'
      );
      return;
    }

    setNoteError(null);
    setIsSubmitting(true);
    try {
      const ok = await onSubmitShift({
        workDate,
        entryMode,
        shifts: entryMode === 'standard' ? selectedShifts : [],
        overtimeMinutes: entryMode === 'standard' ? overtimeMinutes : 0,
        startTime: entryMode === 'custom_time' ? customStartTime : undefined,
        endTime: entryMode === 'custom_time' ? customEndTime : undefined,
        note: note.trim(),
      });
      if (ok) {
        if (entryMode === 'standard') {
          setSelectedShifts([]);
          setOvertimeMinutes(0);
        }
        setNote('');
        setNoteError(null);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveName = async () => {
    const cleaned = draftName.trim();
    if (!cleaned || cleaned === user.fullName) {
      setEditingName(false);
      setDraftName(user.fullName);
      return;
    }
    await onUpdateDisplayName(cleaned);
    setEditingName(false);
  };

  const pendingManageRegCount = useMemo(() => {
    if (!isScheduleManager) return 0;
    return allShiftRegistrations.filter(
      (r) =>
        r.status === 'pending' &&
        !weeklyAssignments.some(
          (a) =>
            a.workDate === r.workDate &&
            a.shiftId === r.shiftId &&
            a.employeeId === r.employeeId
        )
    ).length;
  }, [isScheduleManager, allShiftRegistrations, weeklyAssignments]);

  const pendingManageSwapCount = useMemo(() => {
    if (!isScheduleManager) return 0;
    return allSwapRequests.filter((r) => r.status === 'pending').length;
  }, [isScheduleManager, allSwapRequests]);

  const pendingManageCustomTimeCount = useMemo(() => {
    if (!isScheduleManager) return 0;
    return customTimeRecords.filter(
      (r) => r.status === 'pending' && r.employeeId !== user.id
    ).length;
  }, [isScheduleManager, customTimeRecords, user.id]);

  const timeString = now.toLocaleTimeString('vi-VN', { hour12: false });
  const dateString = now.toLocaleDateString('vi-VN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Welcome & Real-Time Clock Banner */}
      <div
        className="rounded-2xl border border-pt-gold/30 p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5"
        style={{
          background: 'linear-gradient(125deg, #181a21 0%, #201c11 100%)',
        }}
      >
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-pt-gold tabular-nums flex flex-wrap items-center gap-2">
            <span>
              Billards Phi Thuyền Club · Chấm công trực tuyến · Mức lương: {formatVnd(hourlyRate)}/giờ
            </span>
            {isScheduleManager && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-pt-gold/20 text-pt-gold border border-pt-gold/40">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Quản lý phân ca, đổi ca làm</span>
              </span>
            )}
            {canWorkNightShift && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35">
                <Moon className="w-3 h-3 shrink-0" />
                <span>Được chỉ định Ca khuya (20h-01h00)</span>
              </span>
            )}
          </div>

          {!editingName ? (
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                Xin chào, <span className="text-pt-gold">{user.fullName}</span>
              </h2>
              <button
                type="button"
                onClick={() => setEditingName(true)}
                title="Đổi tên hiển thị"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-pt-gold transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="text"
                maxLength={100}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="min-h-[38px] bg-[#0e1015] border border-pt-gold rounded-xl px-3 py-1.5 text-sm font-bold text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveName}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-pt-gold text-pt-bg text-xs font-bold cursor-pointer"
              >
                Lưu tên
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingName(false);
                  setDraftName(user.fullName);
                }}
                className="min-h-[38px] p-2 rounded-xl bg-zinc-800 text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <p className="text-xs sm:text-sm text-zinc-300 max-w-2xl leading-relaxed">
            Chọn ca làm cố định (5 giờ/ca) và thời gian làm thêm ngoài ca từ 15 phút đến 3 giờ. Hệ thống tự động tính tổng giờ đã duyệt và tiền lương theo từng tháng.
          </p>
        </div>

        <div className="bg-black/50 border border-pt-gold/25 rounded-2xl px-5 py-3.5 text-left md:text-right shrink-0">
          <div className="font-mono text-2xl sm:text-3xl font-bold text-pt-gold tracking-wider tabular-nums">
            {timeString}
          </div>
          <div className="text-xs text-zinc-300 mt-0.5 capitalize">{dateString}</div>
        </div>
      </div>

      {/* Staff Workspace Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 rounded-xl bg-pt-card border border-pt-border w-full sm:w-fit overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('attendance')}
          className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            effectiveTab === 'attendance'
              ? 'bg-pt-gold text-pt-bg'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          <Wallet className="w-3.5 h-3.5 shrink-0" />
          <span>Chấm công &amp; Bảng lương</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('schedule')}
          className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            effectiveTab === 'schedule'
              ? 'bg-pt-gold text-pt-bg'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5 shrink-0" />
          <span>Lịch làm việc &amp; Đăng ký / Đổi ca</span>
        </button>
        {isScheduleManager && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('manage_schedule')}
              className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                effectiveTab === 'manage_schedule'
                  ? 'bg-pt-gold text-pt-bg'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <CalendarCog className="w-3.5 h-3.5 shrink-0" />
              <span>
                Quản lý xếp lịch tuần
                {pendingManageRegCount > 0 ? ` (${pendingManageRegCount} chờ)` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('manage_swaps')}
              className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                effectiveTab === 'manage_swaps'
                  ? 'bg-pt-gold text-pt-bg'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
              <span>
                Duyệt đổi ca làm
                {pendingManageSwapCount > 0 ? ` (${pendingManageSwapCount} chờ)` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('manage_custom_time')}
              className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                effectiveTab === 'manage_custom_time'
                  ? 'bg-pt-gold text-pt-bg'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>
                Duyệt điều chỉnh giờ
                {pendingManageCustomTimeCount > 0
                  ? ` (${pendingManageCustomTimeCount} chờ)`
                  : ''}
              </span>
            </button>
          </>
        )}
      </div>

      {effectiveTab === 'schedule' ? (
        <WeeklyScheduleSection
          mode="staff"
          currentUser={user}
          weekStartDate={weekStartDate}
          onChangeWeek={onChangeWeek}
          assignments={weeklyAssignments}
          registrations={myShiftRegistrations}
          staffAccounts={staffDirectory}
          pendingClubSwapRequests={pendingClubSwapRequests}
          mySwapRequests={mySwapRequests}
          onSaveStaffRegistrations={onSaveStaffRegistrations}
          onCancelDayRegistrations={onCancelDayRegistrations}
          onDismissRejectedRegistrations={onDismissRejectedRegistrations}
          onCreateSwapRequest={onCreateSwapRequest}
          onCancelSwapRequest={onCancelSwapRequest}
        />
      ) : effectiveTab === 'manage_schedule' && isScheduleManager ? (
        <WeeklyScheduleSection
          mode="admin"
          currentUser={user}
          weekStartDate={weekStartDate}
          onChangeWeek={onChangeWeek}
          assignments={weeklyAssignments}
          registrations={allShiftRegistrations}
          staffAccounts={staffDirectory}
          pendingClubSwapRequests={pendingClubSwapRequests}
          onSaveWeeklyCell={onSaveWeeklyCell}
          onRemoveAssignment={onRemoveAssignment}
          onApproveRegistration={onApproveRegistration}
          onApproveAllPendingRegistrations={onApproveAllPendingRegistrations}
          onRejectRegistration={onRejectRegistration}
          onDeleteRegistration={onDeleteRegistration}
          onOpenSwapRequestsTab={() => setActiveTab('manage_swaps')}
        />
      ) : effectiveTab === 'manage_swaps' && isScheduleManager && onApproveSwapRequest && onRejectSwapRequest ? (
        <ShiftSwapAdminSection
          requests={allSwapRequests}
          onApproveSwap={onApproveSwapRequest}
          onRejectSwap={onRejectSwapRequest}
          onOpenScheduleTab={() => setActiveTab('manage_schedule')}
        />
      ) : effectiveTab === 'manage_custom_time' && isScheduleManager ? (
        <div className="rounded-2xl bg-pt-card border border-pt-border p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-pt-gold shrink-0" />
                <span>Duyệt Phiếu Chấm Công Điều Chỉnh (Giờ Thực Tế / Làm Thay Đột Xuất)</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                Kiểm tra lý do và khung giờ thực tế của nhân viên làm thay gấp, tăng ca đột xuất hoặc làm khuya qua 00:00.
              </p>
            </div>
            <div className="text-xs font-bold text-pt-gold tabular-nums shrink-0">
              {pendingManageCustomTimeCount} phiếu chờ duyệt
            </div>
          </div>

          {customTimeRecords.length === 0 ? (
            <div className="text-center py-8 px-4 rounded-xl border border-dashed border-pt-border text-xs text-zinc-400">
              Chưa có phiếu chấm công điều chỉnh nào trên hệ thống.
            </div>
          ) : (
            <div className="space-y-2.5">
              {customTimeRecords.map((rec) => {
                const isOwn = rec.employeeId === user.id;
                const canReview =
                  rec.status === 'pending' && !isOwn && Boolean(onReviewCustomTimeRecord);
                const summary = formatShiftRecordScheduleSummary(rec);
                return (
                  <div
                    key={rec.id}
                    className="p-4 rounded-xl bg-[#101218] border border-pt-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-white">
                          {rec.employeeName}
                        </span>
                        <span className="text-xs font-semibold text-zinc-400 tabular-nums">
                          · {formatVnDate(rec.workDate)}
                        </span>
                        <span className="font-mono text-xs font-bold text-pt-gold tabular-nums">
                          · {formatVnDecimalHours(rec.totalMinutes)} giờ
                        </span>
                      </div>
                      <div className="text-xs text-zinc-300 tabular-nums">{summary}</div>
                      {rec.note && (
                        <div className="text-xs text-amber-300/90">
                          Lý do: <span className="text-zinc-200">{rec.note}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <StatusTag status={rec.status} />
                      {canReview ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void onReviewCustomTimeRecord?.(rec.id, 'approved')}
                            className="min-h-[34px] px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold cursor-pointer transition-colors"
                          >
                            Duyệt
                          </button>
                          <button
                            type="button"
                            onClick={() => void onReviewCustomTimeRecord?.(rec.id, 'rejected')}
                            className="min-h-[34px] px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-bold cursor-pointer transition-colors"
                          >
                            Từ chối
                          </button>
                        </>
                      ) : (
                        isOwn &&
                        rec.status === 'pending' && (
                          <span className="text-[11px] text-zinc-400">
                            Phiếu của bạn · Chờ Quản lý chính duyệt
                          </span>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Today's Official Schedule Status Card */}
          <div
            className={`rounded-2xl border p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
              todayAssignments.length > 0
                ? 'bg-emerald-500/[0.06] border-emerald-500/35'
                : 'bg-amber-500/[0.06] border-amber-500/35'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                  todayAssignments.length > 0
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                }`}
              >
                {todayAssignments.length > 0 ? (
                  <CalendarCheck2 className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
              </div>

              <div className="min-w-0 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 tabular-nums">
                  Trạng thái lịch hôm nay ({formatVnDate(todayIso)})
                </div>
                {todayAssignments.length > 0 ? (
                  <>
                    <div className="text-sm sm:text-base font-extrabold text-white leading-snug tabular-nums">
                      Lịch hôm nay của bạn:{' '}
                      <span className="text-emerald-300">
                        {todayAssignments
                          .map((a) => {
                            const lock = todayLockedShiftsMap.get(a.shiftId);
                            const baseLabel = `${SHIFT_META[a.shiftId].label} (${SHIFT_META[a.shiftId].timeRange})`;
                            return lock
                              ? `${baseLabel} — Đã chấm lúc ${formatTimeClockVi(lock.createdAt)}`
                              : baseLabel;
                          })
                          .join(', ')}
                      </span>{' '}
                      <span className="text-pt-gold">
                        {todayAssignments.every((a) => todayLockedShiftsMap.has(a.shiftId))
                          ? '· Đã chấm công đủ ca hôm nay'
                          : '· Được phép chấm công'}
                      </span>
                    </div>
                    {todayAssignments.some((a) => Boolean(a.replacedFromName)) && (
                      <div className="text-xs text-zinc-300">
                        Bao gồm ca nhận làm thay:{' '}
                        {todayAssignments
                          .filter((a) => Boolean(a.replacedFromName))
                          .map((a) => `${SHIFT_META[a.shiftId].label} (thay ${a.replacedFromName})`)
                          .join(', ')}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="text-sm sm:text-base font-extrabold text-amber-200 leading-snug">
                      Hôm nay bạn không có lịch phân công
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      Nếu bạn đi làm thay hoặc tăng ca đột xuất, hãy báo Quản lý bổ sung tên vào lịch tuần hoặc sử dụng mục{' '}
                      <strong className="text-white">Chấm công điều chỉnh</strong>.
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => setActiveTab('schedule')}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#101218] hover:bg-[#171a24] border border-pt-border text-xs font-bold text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                Xem lịch tuần
              </button>
              {todayAssignments.length === 0 && entryMode !== 'custom_time' && (
                <button
                  type="button"
                  onClick={() => {
                    setWorkDate(todayIso);
                    setEntryMode('custom_time');
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-pt-gold hover:bg-pt-gold-hover text-pt-bg text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Chấm công điều chỉnh
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Shift Submission Form */}
        <div className="lg:col-span-6 rounded-2xl bg-pt-card border border-pt-border p-5 sm:p-7">
          <div className="mb-5 space-y-3">
            <div>
              <h3 className="text-lg font-extrabold text-white">Phiếu Chấm Công</h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Chấm công theo lịch phân công tuần hoặc gửi phiếu điều chỉnh khi làm thay/qua 00:00.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#101218] border border-pt-border">
              <button
                type="button"
                onClick={() => {
                  setEntryMode('standard');
                  setNoteError(null);
                }}
                className={`min-h-[38px] px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  entryMode === 'standard'
                    ? 'bg-pt-gold text-pt-bg'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                Chấm theo ca cố định
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntryMode('custom_time');
                  setNoteError(null);
                }}
                className={`min-h-[38px] px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  entryMode === 'custom_time'
                    ? 'bg-pt-gold text-pt-bg'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                Chấm công điều chỉnh (qua 0h)
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label
                htmlFor="shift-work-date"
                className="block text-xs font-bold text-zinc-300 mb-2"
              >
                {entryMode === 'custom_time'
                  ? '01. Ngày bắt đầu làm việc'
                  : '01. Ngày làm việc'}
              </label>
              <div className="relative max-w-xs">
                <Calendar className="w-4 h-4 text-pt-gold absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="shift-work-date"
                  type="date"
                  required
                  value={workDate}
                  onChange={(e) => setWorkDate(e.target.value)}
                  className="w-full min-h-[44px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white tabular-nums"
                />
              </div>
              {entryMode === 'custom_time' && (
                <p className="text-[11px] text-zinc-400 mt-1.5">
                  VD: Ca tối ngày 28 làm đến 00:30 rạng sáng 29, chọn ngày bắt đầu là 28.
                </p>
              )}
            </div>

            {entryMode === 'standard' ? (
              <>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-xs font-bold text-zinc-300">
                      02. Chọn ca làm việc chính (5 giờ / ca)
                    </span>
                    <span className="text-xs font-bold text-pt-gold tabular-nums">
                      {baseHours} giờ ca chính
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {SHIFT_ORDER.map((shiftId) => {
                      const meta = SHIFT_META[shiftId];
                      const isNight = shiftId === 'night';
                      const isNightBlocked = isNight && !canWorkNightShift;
                      const assignment = selectedDateAssignmentMap.get(shiftId);
                      const isNotScheduled = !assignment;
                      const lockInfo = lockedShiftsMap.get(shiftId);
                      const isAlreadyClockedIn = Boolean(lockInfo);
                      const isLocked = isNightBlocked || isNotScheduled || isAlreadyClockedIn;
                      const isSelected = !isLocked && selectedShifts.includes(shiftId);
                      return (
                        <button
                          key={shiftId}
                          type="button"
                          disabled={isLocked}
                          onClick={() => toggleShift(shiftId)}
                          aria-pressed={isSelected}
                          className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between min-h-[112px] ${
                            isAlreadyClockedIn
                              ? 'border-emerald-500/40 bg-emerald-500/[0.06] cursor-not-allowed'
                              : isLocked
                                ? 'border-pt-border/60 bg-[#0b0d12] opacity-75 cursor-not-allowed'
                                : isSelected
                                  ? 'border-pt-gold bg-pt-gold/10 shadow-[0_0_0_1px_rgba(250,204,21,0.3)] cursor-pointer'
                                  : 'border-pt-border bg-[#111319] hover:border-pt-gold/50 hover:bg-[#151820] cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 w-full">
                            <span className="font-mono text-xs font-semibold text-zinc-300 tabular-nums">
                              {meta.timeRange}
                            </span>
                            {isAlreadyClockedIn ? (
                              <span className="w-5 h-5 rounded-md border border-emerald-500/50 bg-emerald-500/20 flex items-center justify-center shrink-0 text-emerald-300">
                                <Lock className="w-3 h-3" />
                              </span>
                            ) : isLocked ? (
                              <span className="w-5 h-5 rounded-md border border-zinc-700 bg-zinc-900 flex items-center justify-center shrink-0 text-zinc-500">
                                <Lock className="w-3 h-3" />
                              </span>
                            ) : (
                              <span
                                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                  isSelected
                                    ? 'bg-pt-gold border-pt-gold text-pt-bg'
                                    : 'border-zinc-600 bg-transparent'
                                }`}
                              >
                                {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                              </span>
                            )}
                          </div>

                          <div className="mt-3">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-base font-extrabold ${
                                  isAlreadyClockedIn
                                    ? 'text-emerald-200'
                                    : isLocked
                                      ? 'text-zinc-400'
                                      : 'text-white'
                                }`}
                              >
                                {meta.label}
                              </span>
                              <span
                                className={`text-xs font-semibold tabular-nums ${
                                  isAlreadyClockedIn
                                    ? 'text-emerald-300'
                                    : isLocked
                                      ? 'text-zinc-500'
                                      : 'text-pt-gold'
                                }`}
                              >
                                {meta.hours} giờ
                              </span>
                            </div>
                            {isAlreadyClockedIn && lockInfo ? (
                              <div className="mt-1.5 space-y-0.5 leading-snug">
                                <div className="text-[11px] font-bold text-emerald-300">
                                  Đã chấm công ca này (Không thể chấm lại)
                                </div>
                                <div className="text-[11px] text-zinc-300 tabular-nums">
                                  {lockInfo.status === 'approved' ? 'Đã duyệt' : 'Chờ duyệt'}
                                  {lockInfo.createdAt
                                    ? ` · Lúc ${formatTimeClockVi(lockInfo.createdAt)}`
                                    : ''}
                                </div>
                              </div>
                            ) : isLocked ? (
                              <div className="text-[11px] font-medium text-amber-300/90 mt-1.5 leading-snug">
                                {isNightBlocked
                                  ? 'Chưa được quản lý chỉ định làm ca khuya 20h-01h00'
                                  : 'Chưa được phân công ca này'}
                              </div>
                            ) : (
                              <div className="text-[11px] font-medium text-emerald-400 mt-1.5 leading-snug">
                                {assignment?.replacedFromName
                                  ? `Có lịch làm thay cho ${assignment.replacedFromName}`
                                  : 'Có tên trong lịch phân công'}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {selectedDateAssignmentMap.size === 0 ? (
                    <div className="mt-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2.5">
                      <p className="text-xs text-amber-200 leading-relaxed font-medium">
                        Bạn không có lịch phân công làm việc trong ngày/ca này nên không thể chấm công. Nếu bạn đi làm thay hoặc tăng ca đột xuất, vui lòng báo Quản lý bổ sung tên vào lịch tuần hoặc sử dụng mục Chấm công điều chỉnh để Quản lý xét duyệt.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setEntryMode('custom_time');
                          setNoteError(null);
                        }}
                        className="min-h-[34px] px-3 py-1.5 rounded-lg bg-pt-gold hover:bg-pt-gold-hover text-pt-bg text-xs font-extrabold transition-colors cursor-pointer"
                      >
                        Mở Chấm công điều chỉnh
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-400 mt-2.5 leading-relaxed">
                      Hệ thống chỉ mở khóa các ca bạn có tên trong Bảng Phân Công Lịch Làm Việc Tuần ngày{' '}
                      <span className="text-zinc-200 font-semibold tabular-nums">
                        {formatVnDate(workDate)}
                      </span>
                      . Nếu làm thay/tăng ca ngoài lịch, dùng mục Chấm công điều chỉnh.
                    </p>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-[#101218] border border-pt-border space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <label
                      htmlFor="overtime-minutes-select"
                      className="text-xs font-bold text-pt-gold flex items-center gap-1.5"
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>03. Thời gian làm thêm ngoài ca (15 phút – 3 giờ)</span>
                    </label>
                    <span className="text-xs font-bold text-emerald-400 tabular-nums">
                      {formatDurationLabel(overtimeMinutes)} ({formatVnDecimalHours(overtimeMinutes)} giờ)
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_OVERTIME_PILLS.map((mins) => {
                      const active = overtimeMinutes === mins;
                      const label =
                        mins === 0
                          ? '0 phút'
                          : mins < 60
                            ? `${mins} phút`
                            : mins % 60 === 0
                              ? `${mins / 60} giờ`
                              : `${Math.floor(mins / 60)}h ${mins % 60}p`;
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setOvertimeMinutes(mins)}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                            active
                              ? 'bg-pt-gold text-pt-bg border-pt-gold font-extrabold'
                              : 'bg-[#14161e] text-zinc-300 border-pt-border hover:border-pt-gold/60 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <select
                    id="overtime-minutes-select"
                    value={overtimeMinutes}
                    onChange={(e) => setOvertimeMinutes(Number(e.target.value) || 0)}
                    className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2 text-xs font-semibold text-white tabular-nums"
                  >
                    {OVERTIME_STEPS.map((mins) => (
                      <option key={mins} value={mins}>
                        {mins === 0
                          ? 'Không làm thêm (0 phút)'
                          : `${formatDurationLabel(mins)} (${formatVnDecimalHours(mins)} giờ)`}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-xs font-bold text-zinc-300">
                      02. Chọn nhanh khung giờ làm khuya (hỗ trợ qua 00:00)
                    </span>
                    <span className="text-xs font-bold text-pt-gold tabular-nums">
                      {formatVnDecimalHours(customTimeRange.totalMinutes)} giờ
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {LATE_NIGHT_PRESETS.map((preset) => {
                      const active =
                        customStartTime === preset.startTime && customEndTime === preset.endTime;
                      const dur = calculateTimeRangeDuration(preset.startTime, preset.endTime);
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setCustomStartTime(preset.startTime);
                            setCustomEndTime(preset.endTime);
                          }}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer tabular-nums ${
                            active
                              ? 'border-pt-gold bg-pt-gold/15 shadow-[0_0_0_1px_rgba(250,204,21,0.3)]'
                              : 'border-pt-border bg-[#111319] hover:border-pt-gold/50 hover:bg-[#151820]'
                          }`}
                        >
                          <div className="font-mono text-xs sm:text-sm font-extrabold text-white">
                            {preset.label}
                          </div>
                          <div className="text-xs font-semibold text-pt-gold mt-0.5">
                            {formatVnDecimalHours(dur.totalMinutes)} giờ
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#101218] border border-pt-border space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-pt-gold flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>03. Tự chỉnh giờ bắt đầu &amp; giờ kết thúc thực tế</span>
                    </span>
                    <span className="text-xs font-bold text-emerald-400 tabular-nums">
                      {formatCustomTimeRangeLabel(
                        customStartTime,
                        customEndTime,
                        customTimeRange.crossesMidnight
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="custom-start-time"
                        className="block text-xs font-semibold text-zinc-300 mb-1.5"
                      >
                        Giờ bắt đầu
                      </label>
                      <select
                        id="custom-start-time"
                        value={customStartTime}
                        onChange={(e) => setCustomStartTime(e.target.value)}
                        className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2 font-mono text-sm font-bold text-white tabular-nums"
                      >
                        {QUARTER_HOUR_TIME_OPTIONS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="custom-end-time"
                        className="block text-xs font-semibold text-zinc-300 mb-1.5"
                      >
                        Giờ kết thúc
                      </label>
                      <select
                        id="custom-end-time"
                        value={customEndTime}
                        onChange={(e) => setCustomEndTime(e.target.value)}
                        className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2 font-mono text-sm font-bold text-white tabular-nums"
                      >
                        {QUARTER_HOUR_TIME_OPTIONS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Khi giờ kết thúc nhỏ hơn hoặc bằng giờ bắt đầu (VD: 19:00 → 00:30 hoặc 18:00 → 01:00), hệ thống tự động tính làm xuyên qua 00:00 sang ngày hôm sau.
                  </p>
                </div>
              </>
            )}

            <div>
              <label htmlFor="shift-note" className="block text-xs font-bold text-zinc-300 mb-2">
                {entryMode === 'custom_time'
                  ? '04. Lý do chấm công điều chỉnh (bắt buộc)'
                  : '04. Ghi chú (tùy chọn)'}
              </label>
              <input
                id="shift-note"
                type="text"
                maxLength={300}
                required={entryMode === 'custom_time'}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  if (noteError && e.target.value.trim()) {
                    setNoteError(null);
                  }
                }}
                placeholder={
                  entryMode === 'custom_time'
                    ? 'VD: Làm thay gấp cho nhân viên X / Quản lý gọi tăng ca đột xuất...'
                    : 'VD: Dọn bàn khuya, hỗ trợ khách giải đấu...'
                }
                className={`w-full min-h-[44px] bg-[#0e1015] border focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 ${
                  noteError
                    ? 'border-rose-500 focus:border-rose-400'
                    : 'border-[#2e3240] focus:border-pt-gold'
                }`}
              />
              {entryMode === 'custom_time' && (
                <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">
                  Mục này không ràng buộc lịch phân công tuần. Bắt buộc ghi rõ lý do để Quản lý hoặc Quản lý phân ca kiểm tra và duyệt thủ công.
                </p>
              )}
              {noteError && (
                <p className="text-xs font-semibold text-rose-400 mt-1.5">{noteError}</p>
              )}
            </div>

            <div className="p-4 rounded-xl bg-pt-gold/10 border border-pt-gold/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-zinc-200">
                  Tổng giờ &amp; tiền công dự kiến của phiếu:
                </div>
                <div className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                  {entryMode === 'custom_time' ? (
                    <>
                      <span className="font-mono text-zinc-200">
                        {formatCustomTimeRangeLabel(
                          customStartTime,
                          customEndTime,
                          customTimeRange.crossesMidnight
                        )}
                      </span>{' '}
                      = {formatVnDecimalHours(totalMinutes)} giờ · {formatVnd(hourlyRate)}/h
                    </>
                  ) : (
                    <>
                      {baseHours} giờ ca chính + {formatDurationLabel(overtimeMinutes)} làm thêm ·{' '}
                      {formatVnd(hourlyRate)}/h
                    </>
                  )}
                </div>
              </div>
              <div className="text-left sm:text-right">
                <div className="font-mono text-lg font-extrabold text-pt-gold tabular-nums">
                  {formatVnDecimalHours(totalMinutes)} giờ ({formatVnd(estimatedShiftPay)})
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={
                isSubmitting ||
                (entryMode === 'standard' &&
                  (selectedDateAssignmentMap.size === 0 ||
                    availableSelectableShiftsCount === 0 ||
                    selectedShifts.length === 0))
              }
              className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-pt-gold hover:bg-pt-gold-hover text-pt-bg text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-pt-gold/15 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>
                {isSubmitting
                  ? 'Đang gửi lên hệ thống...'
                  : entryMode === 'custom_time'
                    ? 'Gửi Phiếu Chấm Công Điều Chỉnh'
                    : selectedDateAssignmentMap.size === 0
                      ? 'Chưa có lịch phân công để chấm công'
                      : availableSelectableShiftsCount === 0
                        ? 'Đã chấm công tất cả ca ngày này'
                        : selectedShifts.length === 0
                          ? 'Chọn ca được phân công để chấm công'
                          : 'Gửi Phiếu Chấm Công'}
              </span>
            </button>
          </form>
        </div>

        {/* Right Column: Salary Summary by Month & Attendance History */}
        <div className="lg:col-span-6 space-y-6">
          {/* 4 Personal KPI Cards */}
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-2xl bg-pt-card border border-pt-border p-5">
              <div className="text-xs font-semibold text-pt-gold">Mức lương hiện tại</div>
              <div className="text-2xl font-extrabold text-white mt-1 tabular-nums">
                {formatVnd(hourlyRate)}
                <span className="text-xs font-medium text-zinc-400">/giờ</span>
              </div>
              <div className="text-xs text-zinc-400 mt-1">Theo hồ sơ cá nhân</div>
            </div>

            <div className="rounded-2xl bg-pt-card border border-pt-border p-5">
              <div className="text-xs font-semibold text-emerald-400">Tổng lương thực nhận</div>
              <div className="text-2xl font-extrabold text-pt-gold mt-1 tabular-nums">
                {formatVnd(stats.approvedNetSalaryVnd)}
              </div>
              <div className="text-xs text-zinc-400 mt-1 tabular-nums">
                Lương CB: {formatVnd(stats.approvedBaseSalaryVnd)}
                {(stats.approvedBonusVnd > 0 ||
                  stats.approvedPenaltyVnd > 0 ||
                  stats.approvedAdvanceVnd > 0) &&
                  ` · +${formatVnd(stats.approvedBonusVnd)} / -${formatVnd(
                    stats.approvedPenaltyVnd + stats.approvedAdvanceVnd
                  )}`}
              </div>
            </div>

            <div className="rounded-2xl bg-pt-card border border-pt-border p-5">
              <div className="text-xs font-semibold text-sky-400">Tổng giờ đã duyệt</div>
              <div className="text-xl font-extrabold text-white mt-1 tabular-nums">
                {formatVnDecimalHours(stats.approvedTotalMins)} giờ
              </div>
              <div className="text-xs text-zinc-400 mt-1 tabular-nums">
                {stats.approvedBaseHours}h ca · {formatDurationLabel(stats.approvedOtMins)} OT
                {stats.approvedAdjustedMins > 0
                  ? ` · ${formatVnDecimalHours(stats.approvedAdjustedMins)}h điều chỉnh`
                  : ''}
              </div>
            </div>

            <div className="rounded-2xl bg-pt-card border border-pt-border p-5">
              <div className="text-xs font-semibold text-amber-400">Đang chờ duyệt</div>
              <div className="text-xl font-extrabold text-white mt-1 tabular-nums">
                {stats.pendingCount} phiếu ca
              </div>
              <div className="text-xs text-zinc-400 mt-1 tabular-nums">
                {stats.pendingAdvanceCount > 0
                  ? `${stats.pendingAdvanceCount} xin ứng (${formatVnd(stats.pendingAdvanceVnd)})`
                  : stats.pendingCount > 0
                    ? `${formatVnDecimalHours(stats.pendingTotalMins)} giờ chưa tính lương`
                    : `${stats.approvedCount} phiếu đã duyệt`}
              </div>
            </div>
          </div>

          {/* Monthly Payroll Breakdown */}
          <div className="rounded-2xl bg-pt-card border border-pt-border p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-pt-gold shrink-0" />
                  <span>Tiền Lương Thực Nhận Theo Tháng</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                  Lương cơ bản ({formatVnd(hourlyRate)}/h) + Thưởng - Phạt - Tạm ứng = Thực nhận
                </p>
              </div>

              <select
                value={effectiveSalaryMonth}
                onChange={(e) => setSalaryMonthFilter(e.target.value)}
                aria-label="Lọc bảng lương theo tháng"
                className="min-h-[38px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3 py-1.5 text-xs font-semibold text-white self-start sm:self-auto"
              >
                <option value="all">Tất cả các tháng</option>
                {monthlySummaries.map((m) => (
                  <option key={m.monthKey} value={m.monthKey}>
                    {formatMonthLabel(m.monthKey)}
                  </option>
                ))}
              </select>
            </div>

            {visibleMonthlySummaries.length === 0 ? (
              <div className="text-center py-7 px-4 rounded-xl border border-dashed border-pt-border text-xs text-zinc-400">
                Chưa có dữ liệu chấm công hay điều chỉnh lương theo tháng nào.
              </div>
            ) : (
              <div className="space-y-3">
                {visibleMonthlySummaries.map((m) => (
                  <div
                    key={m.monthKey}
                    className="p-4 rounded-xl bg-[#101218] border border-pt-border space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-extrabold text-white">
                          {formatMonthLabel(m.monthKey)}
                        </div>
                        <div className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                          {m.approvedBaseHours}h ca chính + {formatDurationLabel(m.approvedOtMinutes)} làm thêm
                          {m.approvedAdjustedMinutes > 0
                            ? ` + ${formatVnDecimalHours(m.approvedAdjustedMinutes)}h điều chỉnh`
                            : ''}{' '}
                          ({m.approvedCount} phiếu duyệt)
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">
                          Lương thực nhận
                        </div>
                        <div className="font-mono text-lg font-extrabold text-pt-gold tabular-nums">
                          {formatVnd(m.netSalaryVnd)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-pt-border/70 text-xs tabular-nums">
                      <div className="p-2 rounded-lg bg-[#0c0e13] border border-pt-border/60">
                        <div className="text-[10px] text-zinc-400">
                          Lương cơ bản ({formatVnDecimalHours(m.approvedTotalMinutes)}h)
                        </div>
                        <div className="font-mono font-bold text-white mt-0.5">
                          {formatVnd(m.baseSalaryVnd)}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-[#0c0e13] border border-pt-border/60">
                        <div className="text-[10px] text-emerald-400">Tổng Thưởng (+)</div>
                        <div className="font-mono font-bold text-emerald-400 mt-0.5">
                          {m.bonusVnd > 0 ? `+${formatVnd(m.bonusVnd)}` : '0đ'}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-[#0c0e13] border border-pt-border/60">
                        <div className="text-[10px] text-rose-400">Tổng Phạt (-)</div>
                        <div className="font-mono font-bold text-rose-400 mt-0.5">
                          {m.penaltyVnd > 0 ? `-${formatVnd(m.penaltyVnd)}` : '0đ'}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-[#0c0e13] border border-pt-border/60">
                        <div className="text-[10px] text-amber-400">Đã Tạm Ứng (-)</div>
                        <div className="font-mono font-bold text-amber-300 mt-0.5">
                          {m.advanceVnd > 0 ? `-${formatVnd(m.advanceVnd)}` : '0đ'}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-pt-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                      <span className="font-mono text-zinc-300 tabular-nums">
                        {formatVnd(m.baseSalaryVnd)}
                        {m.bonusVnd > 0 ? ` + ${formatVnd(m.bonusVnd)}` : ''}
                        {m.penaltyVnd > 0 ? ` - ${formatVnd(m.penaltyVnd)}` : ''}
                        {m.advanceVnd > 0 ? ` - ${formatVnd(m.advanceVnd)}` : ''} ={' '}
                        <strong className="text-pt-gold">{formatVnd(m.netSalaryVnd)}</strong>
                      </span>
                      {m.pendingCount > 0 && (
                        <span className="text-[11px] text-amber-300 tabular-nums">
                          Chờ duyệt: {formatVnDecimalHours(m.pendingTotalMinutes)} giờ ({m.pendingCount} phiếu)
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Personal Salary Advances, Bonuses & Penalties */}
          <div className="rounded-2xl bg-pt-card border border-pt-border p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <HandCoins className="w-4 h-4 text-pt-gold shrink-0" />
                  <span>Tạm Ứng Lương, Thưởng &amp; Phạt</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Theo dõi chi tiết các khoản cộng/trừ lương cá nhân hoặc gửi phiếu xin tạm ứng.
                </p>
              </div>

              {onOpenRequestAdvanceModal && (
                <button
                  type="button"
                  onClick={onOpenRequestAdvanceModal}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl bg-pt-gold hover:bg-pt-gold-hover text-pt-bg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-md shadow-pt-gold/10 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  <Banknote className="w-4 h-4 shrink-0" />
                  <span>Xin tạm ứng lương</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#101218] border border-pt-border">
                {(
                  [
                    { key: 'all', label: 'Tất cả' },
                    { key: 'advance', label: 'Tạm ứng' },
                    { key: 'bonus', label: 'Thưởng' },
                    { key: 'penalty', label: 'Phạt' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setAdjustmentTypeFilter(tab.key)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      adjustmentTypeFilter === tab.key
                        ? 'bg-pt-gold text-pt-bg font-bold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-zinc-400 tabular-nums">
                {effectiveSalaryMonth === 'all'
                  ? 'Tất cả các tháng'
                  : formatMonthLabel(effectiveSalaryMonth)}
              </div>
            </div>

            {visibleAdjustments.length === 0 ? (
              <div className="text-center py-6 px-4 rounded-xl border border-dashed border-pt-border text-xs text-zinc-400">
                Chưa có khoản tạm ứng, thưởng hoặc phạt nào trong phạm vi đã chọn.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                {visibleAdjustments.map((adj) => {
                  const meta = PAYROLL_ADJUSTMENT_META[adj.type];
                  const amountColor =
                    adj.type === 'bonus'
                      ? 'text-emerald-400'
                      : adj.type === 'penalty'
                        ? 'text-rose-400'
                        : 'text-amber-300';
                  const typeBadgeStyle =
                    adj.type === 'bonus'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : adj.type === 'penalty'
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/30';

                  return (
                    <div
                      key={adj.id}
                      className="p-3.5 rounded-xl bg-[#101218] border border-pt-border flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap text-xs">
                          <span className="font-bold text-white tabular-nums">
                            {formatVnDate(adj.effectiveDate)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${typeBadgeStyle}`}
                          >
                            {meta.label}
                          </span>
                          <span className={`font-mono font-extrabold tabular-nums ${amountColor}`}>
                            {meta.sign}
                            {formatVnd(adj.amountVnd)}
                          </span>
                        </div>
                        <div className="text-xs text-zinc-300 break-words">
                          Lý do: {adj.reason}
                        </div>
                        {adj.source === 'staff_request' && (
                          <div className="text-[11px] text-zinc-500">
                            Phiếu bạn gửi xin tạm ứng
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-2 shrink-0">
                        <StatusTag status={adj.status} />
                        {adj.source === 'staff_request' &&
                          adj.status === 'pending' &&
                          onCancelPendingAdjustment && (
                            <button
                              type="button"
                              onClick={() => onCancelPendingAdjustment(adj.id)}
                              className="px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-400 hover:bg-rose-500/15 border border-rose-500/25 flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Thu hồi
                            </button>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Compact Daily-Grouped Attendance History */}
          <AttendanceLogSection
            mode="staff"
            records={myRecords}
            weeklyAssignments={effectiveMyAssignments}
            monthFilter={historyMonthFilter}
            onChangeMonthFilter={setHistoryMonthFilter}
            onCancelPendingRecord={onCancelPendingRecord}
          />
        </div>
      </div>
      </div>
      )}
    </div>
  );
}
