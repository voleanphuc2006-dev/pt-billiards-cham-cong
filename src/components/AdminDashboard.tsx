import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarDays,
  Check,
  CheckCheck,
  Copy,
  Download,
  Mail,
  Moon,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import {
  EmployeeSummary,
  HOURLY_RATE_OPTIONS,
  HourlyRate,
  RecordStatus,
  SHIFT_META,
  ShiftId,
  ShiftRecord,
  ShiftRegistration,
  ShiftSwapRequest,
  UserAccount,
  WeeklyAssignment,
} from '../types/attendance';
import {
  calculateSalaryVnd,
  exportSummaryToCsv,
  formatCustomTimeRangeLabel,
  formatDurationLabel,
  formatMonthLabel,
  formatShiftRecordScheduleSummary,
  formatVnDate,
  formatVnDecimalHours,
  formatVnd,
  normalizeStaffHourlyRate,
} from '../utils/storage';
import { ShiftSwapAdminSection } from './ShiftSwapSection';
import { StatusTag } from './StatusTag';
import { WeeklyScheduleSection } from './WeeklyScheduleSection';

interface AdminDashboardProps {
  currentUser: UserAccount;
  accounts: UserAccount[];
  records: ShiftRecord[];
  weekStartDate: string;
  onChangeWeek: (nextMondayIso: string) => void;
  weeklyAssignments: WeeklyAssignment[];
  allShiftRegistrations: ShiftRegistration[];
  allSwapRequests: ShiftSwapRequest[];
  onSaveWeeklyCell: (params: {
    workDate: string;
    shiftId: ShiftId;
    targetEmployees: Array<{ employeeId: string; employeeName: string }>;
    currentCellAssignments: WeeklyAssignment[];
    cellRegistrations: ShiftRegistration[];
  }) => Promise<void>;
  onRemoveAssignment: (
    assignment: WeeklyAssignment,
    matchingReg?: ShiftRegistration
  ) => Promise<void>;
  onApproveRegistration: (reg: ShiftRegistration) => Promise<void>;
  onApproveAllPendingRegistrations: (pendingRegs: ShiftRegistration[]) => Promise<void>;
  onRejectRegistration: (regId: string) => Promise<void>;
  onApproveSwapRequest: (req: ShiftSwapRequest) => Promise<void>;
  onRejectSwapRequest: (swapId: string) => Promise<void>;
  onReviewRecord: (recordId: string, decision: 'approved' | 'rejected') => Promise<void>;
  onApproveAllPending: () => void;
  onOpenCreateShiftModal: () => void;
  onOpenEditShiftModal: (record: ShiftRecord) => void;
  onSendPasswordReset: (account: UserAccount) => Promise<void>;
  onRequestDeleteAccount: (account: UserAccount) => void;
  onOpenCreateStaffModal: () => void;
  onOpenEditStaffModal: (account: UserAccount) => void;
  onQuickChangeHourlyRate: (account: UserAccount, nextRate: HourlyRate) => Promise<void>;
  onQuickToggleSchedulePermission: (account: UserAccount, enabled: boolean) => Promise<void>;
  onQuickToggleNightShiftPermission: (account: UserAccount, enabled: boolean) => Promise<void>;
  onCopyPayrollSummary: (rows: EmployeeSummary[], monthFilter: string) => Promise<void>;
}

export function AdminDashboard({
  currentUser,
  accounts,
  records,
  weekStartDate,
  onChangeWeek,
  weeklyAssignments,
  allShiftRegistrations,
  allSwapRequests,
  onSaveWeeklyCell,
  onRemoveAssignment,
  onApproveRegistration,
  onApproveAllPendingRegistrations,
  onRejectRegistration,
  onApproveSwapRequest,
  onRejectSwapRequest,
  onReviewRecord,
  onApproveAllPending,
  onOpenCreateShiftModal,
  onOpenEditShiftModal,
  onSendPasswordReset,
  onRequestDeleteAccount,
  onOpenCreateStaffModal,
  onOpenEditStaffModal,
  onQuickChangeHourlyRate,
  onQuickToggleSchedulePermission,
  onQuickToggleNightShiftPermission,
  onCopyPayrollSummary,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<'payroll' | 'schedule' | 'swaps'>('payroll');
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | RecordStatus>('all');

  const pendingList = useMemo(
    () => records.filter((r) => r.status === 'pending'),
    [records]
  );

  const approvedList = useMemo(
    () => records.filter((r) => r.status === 'approved'),
    [records]
  );

  const staffAccounts = useMemo(
    () => accounts.filter((a) => a.role !== 'admin'),
    [accounts]
  );

  const staffById = useMemo(() => {
    const map = new Map<string, UserAccount>();
    staffAccounts.forEach((acc) => map.set(acc.id, acc));
    return map;
  }, [staffAccounts]);

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    records.forEach((r) => {
      if (r.workDate && r.workDate.length >= 7) {
        months.add(r.workDate.slice(0, 7));
      }
    });
    return Array.from(months).sort().reverse();
  }, [records]);

  const effectiveMonthFilter =
    monthFilter === 'all' || availableMonths.includes(monthFilter) ? monthFilter : 'all';

  const summaryRows = useMemo<EmployeeSummary[]>(() => {
    const filteredApproved = approvedList.filter((r) => {
      if (
        effectiveMonthFilter !== 'all' &&
        (!r.workDate || !r.workDate.startsWith(effectiveMonthFilter))
      ) {
        return false;
      }
      return true;
    });

    const map = new Map<string, EmployeeSummary>();

    // Seed with all active staff so every employee is shown with their hourlyRate
    staffAccounts.forEach((staff) => {
      const rate = normalizeStaffHourlyRate(staff.hourlyRate);
      map.set(staff.id, {
        employeeId: staff.id,
        name: staff.fullName,
        handle: staff.email || `@${staff.username}`,
        hourlyRate: rate,
        morning: 0,
        afternoon: 0,
        evening: 0,
        night: 0,
        baseHours: 0,
        overtimeMinutes: 0,
        adjustedMinutes: 0,
        totalMinutes: 0,
        totalSalaryVnd: 0,
        approvedCount: 0,
      });
    });

    filteredApproved.forEach((rec) => {
      const staffProfile = staffById.get(rec.employeeId);
      const rate = staffProfile ? normalizeStaffHourlyRate(staffProfile.hourlyRate) : 16000;
      const existing = map.get(rec.employeeId) ?? {
        employeeId: rec.employeeId,
        name: rec.employeeName,
        handle: rec.employeeHandle || '',
        hourlyRate: rate,
        morning: 0,
        afternoon: 0,
        evening: 0,
        night: 0,
        baseHours: 0,
        overtimeMinutes: 0,
        adjustedMinutes: 0,
        totalMinutes: 0,
        totalSalaryVnd: 0,
        approvedCount: 0,
      };

      const sList = rec.shifts || [];
      if (sList.includes('morning')) existing.morning += 1;
      if (sList.includes('afternoon')) existing.afternoon += 1;
      if (sList.includes('evening')) existing.evening += 1;
      if (sList.includes('night')) existing.night += 1;
      existing.baseHours += Number(rec.baseHours) || 0;
      existing.overtimeMinutes += Number(rec.overtimeMinutes) || 0;
      if (rec.entryMode === 'custom_time') {
        existing.adjustedMinutes += Number(rec.totalMinutes) || 0;
      }
      existing.totalMinutes += Number(rec.totalMinutes) || 0;
      existing.approvedCount += 1;
      existing.totalSalaryVnd = calculateSalaryVnd(existing.totalMinutes, existing.hourlyRate);

      map.set(rec.employeeId, existing);
    });

    const query = searchQuery.trim().toLowerCase();
    return Array.from(map.values())
      .filter(
        (item) =>
          !query ||
          item.name.toLowerCase().includes(query) ||
          item.handle.toLowerCase().includes(query)
      )
      .sort((a, b) => b.totalSalaryVnd - a.totalSalaryVnd || b.totalMinutes - a.totalMinutes || a.name.localeCompare(b.name, 'vi'));
  }, [approvedList, staffAccounts, staffById, effectiveMonthFilter, searchQuery]);

  const summaryTotals = useMemo(() => {
    return summaryRows.reduce(
      (acc, r) => {
        acc.morning += r.morning;
        acc.afternoon += r.afternoon;
        acc.evening += r.evening;
        acc.night += r.night;
        acc.baseHours += r.baseHours;
        acc.overtimeMinutes += r.overtimeMinutes;
        acc.adjustedMinutes += r.adjustedMinutes;
        acc.totalMinutes += r.totalMinutes;
        acc.totalSalaryVnd += r.totalSalaryVnd;
        return acc;
      },
      {
        morning: 0,
        afternoon: 0,
        evening: 0,
        night: 0,
        baseHours: 0,
        overtimeMinutes: 0,
        adjustedMinutes: 0,
        totalMinutes: 0,
        totalSalaryVnd: 0,
      }
    );
  }, [summaryRows]);

  const nightShiftAuthorizedStaff = useMemo(
    () => staffAccounts.filter((acc) => Boolean(acc.allowNightShift)),
    [staffAccounts]
  );

  const filteredRecordsLog = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (historyStatusFilter !== 'all' && rec.status !== historyStatusFilter) {
        return false;
      }
      if (
        effectiveMonthFilter !== 'all' &&
        (!rec.workDate || !rec.workDate.startsWith(effectiveMonthFilter))
      ) {
        return false;
      }
      if (
        query &&
        !rec.employeeName.toLowerCase().includes(query) &&
        !(rec.employeeHandle || '').toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
  }, [records, historyStatusFilter, effectiveMonthFilter, searchQuery]);

  const periodSubtitle =
    effectiveMonthFilter === 'all' ? 'Tất cả tháng' : formatMonthLabel(effectiveMonthFilter);

  const pendingScheduleRegCount = useMemo(
    () =>
      allShiftRegistrations.filter(
        (r) =>
          r.status === 'pending' &&
          !weeklyAssignments.some(
            (a) =>
              a.workDate === r.workDate &&
              a.shiftId === r.shiftId &&
              a.employeeId === r.employeeId
          )
      ).length,
    [allShiftRegistrations, weeklyAssignments]
  );

  const pendingSwapRequests = useMemo(
    () => allSwapRequests.filter((r) => r.status === 'pending'),
    [allSwapRequests]
  );

  return (
    <div className="space-y-6">
      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-pt-card border border-pt-border p-5">
          <div className="text-xs font-semibold text-pt-gold">Phiếu chờ duyệt</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-white mt-1.5 tabular-nums">
            {pendingList.length}
          </div>
          <div className="text-xs text-zinc-400 mt-1">Cần Quản lý xử lý</div>
        </div>

        <div className="rounded-2xl bg-pt-card border border-pt-border p-5">
          <div className="text-xs font-semibold text-sky-400">Tổng giờ đã duyệt</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-white mt-1.5 tabular-nums">
            {formatVnDecimalHours(summaryTotals.totalMinutes)} giờ
          </div>
          <div className="text-xs text-zinc-400 mt-1">{periodSubtitle}</div>
        </div>

        <div className="rounded-2xl bg-pt-card border border-pt-border p-5">
          <div className="text-xs font-semibold text-emerald-400">Tổng lương chi trả</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-pt-gold mt-1.5 tabular-nums">
            {formatVnd(summaryTotals.totalSalaryVnd)}
          </div>
          <div className="text-xs text-zinc-400 mt-1">{periodSubtitle}</div>
        </div>

        <div className="rounded-2xl bg-pt-card border border-pt-border p-5">
          <div className="text-xs font-semibold text-zinc-300">Nhân viên hệ thống</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-white mt-1.5 tabular-nums">
            {staffAccounts.length}
          </div>
          <div className="text-xs text-zinc-400 mt-1">Lưu chung trên đám mây</div>
        </div>
      </div>

      {/* Admin Workspace Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 rounded-xl bg-pt-card border border-pt-border w-full sm:w-fit overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('payroll')}
          className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'payroll'
              ? 'bg-pt-gold text-pt-bg'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          <Wallet className="w-3.5 h-3.5 shrink-0" />
          <span>Chấm công &amp; Tính lương</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('schedule')}
          className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'schedule'
              ? 'bg-pt-gold text-pt-bg'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5 shrink-0" />
          <span>
            Xếp lịch tuần
            {pendingScheduleRegCount > 0 ? ` (${pendingScheduleRegCount} chờ)` : ''}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('swaps')}
          className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'swaps'
              ? 'bg-pt-gold text-pt-bg'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
          <span>
            Yêu cầu đổi ca
            {pendingSwapRequests.length > 0 ? ` (${pendingSwapRequests.length} chờ)` : ''}
          </span>
        </button>
      </div>

      {activeTab === 'schedule' ? (
        <WeeklyScheduleSection
          mode="admin"
          currentUser={currentUser}
          weekStartDate={weekStartDate}
          onChangeWeek={onChangeWeek}
          assignments={weeklyAssignments}
          registrations={allShiftRegistrations}
          staffAccounts={staffAccounts}
          pendingClubSwapRequests={pendingSwapRequests}
          onSaveWeeklyCell={onSaveWeeklyCell}
          onRemoveAssignment={onRemoveAssignment}
          onApproveRegistration={onApproveRegistration}
          onApproveAllPendingRegistrations={onApproveAllPendingRegistrations}
          onRejectRegistration={onRejectRegistration}
          onOpenSwapRequestsTab={() => setActiveTab('swaps')}
        />
      ) : activeTab === 'swaps' ? (
        <ShiftSwapAdminSection
          requests={allSwapRequests}
          onApproveSwap={onApproveSwapRequest}
          onRejectSwap={onRejectSwapRequest}
          onOpenScheduleTab={() => setActiveTab('schedule')}
        />
      ) : (
        <>

      {/* 1. Pending Approval Queue */}
      <section className="rounded-2xl bg-pt-card border border-pt-border overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-pt-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-pt-gold/5">
          <div>
            <h2 className="text-lg font-extrabold text-white">Phiếu Chấm Công Chờ Duyệt</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Kiểm tra ca làm việc, giờ điều chỉnh qua 00:00 hoặc làm thêm ngoài ca và duyệt để cộng vào bảng lương.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={onOpenCreateShiftModal}
              className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold bg-pt-gold hover:bg-pt-gold-hover text-pt-bg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Thêm chấm công điều chỉnh</span>
            </button>
            {pendingList.length > 0 && (
              <button
                type="button"
                onClick={onApproveAllPending}
                className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4 shrink-0" />
                <span>Duyệt tất cả ({pendingList.length})</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {pendingList.length === 0 ? (
            <div className="text-center py-8 text-xs text-zinc-400">
              Hiện không có phiếu chấm công nào đang chờ duyệt.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {pendingList.map((rec) => {
                const isCustom = rec.entryMode === 'custom_time' && rec.startTime && rec.endTime;
                const shiftsText =
                  (rec.shifts || []).map((s) => SHIFT_META[s]?.label || s).join(', ') ||
                  'Không chọn ca chính';
                const otMins = Number(rec.overtimeMinutes) || 0;
                const staffAccount = staffById.get(rec.employeeId);
                const rate = staffAccount ? normalizeStaffHourlyRate(staffAccount.hourlyRate) : 16000;
                const estPay = calculateSalaryVnd(rec.totalMinutes, rate);

                return (
                  <div
                    key={rec.id}
                    className="p-4 rounded-xl bg-[#101218] border border-pt-gold/30 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">
                            {rec.employeeName}
                          </div>
                          <div className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                            Ngày {formatVnDate(rec.workDate)} · {formatVnd(rate)}/h
                          </div>
                        </div>
                        <span className="font-mono px-2.5 py-1 rounded-lg text-xs font-bold bg-pt-gold text-pt-bg shrink-0 tabular-nums">
                          {formatVnDecimalHours(rec.totalMinutes)}h
                        </span>
                      </div>

                      <div className="mt-3 pt-3 border-t border-pt-border space-y-1.5 text-xs">
                        {isCustom ? (
                          <>
                            <div className="flex justify-between gap-2">
                              <span className="text-zinc-400 shrink-0">Loại phiếu:</span>
                              <span className="font-semibold text-pt-gold text-right">
                                Chấm công điều chỉnh
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-zinc-400 shrink-0">Khung giờ:</span>
                              <span className="font-mono font-bold text-zinc-100 text-right tabular-nums">
                                {formatCustomTimeRangeLabel(
                                  rec.startTime || '',
                                  rec.endTime || '',
                                  rec.crossesMidnight
                                )}
                              </span>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="flex justify-between gap-2">
                              <span className="text-zinc-400 shrink-0">Ca làm:</span>
                              <span className="font-semibold text-zinc-200 text-right tabular-nums">
                                {shiftsText} ({rec.baseHours || 0}h)
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-zinc-400 shrink-0">Làm thêm:</span>
                              <span className="font-semibold text-emerald-400 text-right tabular-nums">
                                {otMins > 0
                                  ? `${formatDurationLabel(otMins)} (${formatVnDecimalHours(otMins)}h)`
                                  : '0 phút'}
                              </span>
                            </div>
                          </>
                        )}
                        <div className="flex justify-between gap-2">
                          <span className="text-zinc-400 shrink-0">Tiền công phiếu:</span>
                          <span className="font-bold text-pt-gold text-right tabular-nums">
                            {formatVnd(estPay)}
                          </span>
                        </div>
                        {rec.note && (
                          <div className="text-[11px] text-zinc-400 pt-1">
                            Ghi chú: {rec.note}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenEditShiftModal(rec)}
                        className="min-h-[38px] py-2 px-2 rounded-xl text-xs font-semibold bg-pt-elevated hover:bg-zinc-700 text-zinc-100 border border-pt-border inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-pt-gold shrink-0" />
                        <span>Sửa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onReviewRecord(rec.id, 'rejected')}
                        className="min-h-[38px] py-2 px-2 rounded-xl text-xs font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5 shrink-0" />
                        <span>Từ chối</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onReviewRecord(rec.id, 'approved')}
                        className="min-h-[38px] py-2 px-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>Duyệt</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 2. Employee Hours & Salary Payroll Summary Table */}
      <section className="rounded-2xl bg-pt-card border border-pt-border overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-pt-border flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-white">
              Bảng Tổng Hợp Giờ Làm &amp; Tiền Lương Nhân Viên
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Tiền lương = Mức lương/giờ × Tổng giờ làm (ca chính + làm thêm đã duyệt).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên nhân viên..."
                className="min-h-[38px] w-48 sm:w-56 bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-zinc-500"
              />
            </div>

            <select
              value={effectiveMonthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Lọc bảng lương theo tháng"
              className="min-h-[38px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
            >
              <option value="all">Tất cả tháng</option>
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthLabel(ym)}
                </option>
              ))}
            </select>

            {summaryRows.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => onCopyPayrollSummary(summaryRows, effectiveMonthFilter)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-pt-elevated hover:bg-zinc-700 text-zinc-100 border border-pt-border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5 text-pt-gold shrink-0" />
                  <span>Sao chép bảng lương</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportSummaryToCsv(summaryRows, effectiveMonthFilter)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-pt-elevated hover:bg-zinc-700 text-zinc-100 border border-pt-border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-pt-gold shrink-0" />
                  <span>Xuất CSV</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#101218] border-b border-pt-border text-[11px] font-bold text-zinc-400">
                <th className="py-3.5 px-5">Nhân viên</th>
                <th className="py-3.5 px-3 text-right whitespace-nowrap">Mức lương/giờ</th>
                <th className="py-3.5 px-2.5 text-center whitespace-nowrap">
                  Ca Sáng <span className="font-normal text-zinc-500">(8-13h)</span>
                </th>
                <th className="py-3.5 px-2.5 text-center whitespace-nowrap">
                  Ca Chiều <span className="font-normal text-zinc-500">(13-18h)</span>
                </th>
                <th className="py-3.5 px-2.5 text-center whitespace-nowrap">
                  Ca Tối <span className="font-normal text-zinc-500">(18-23h)</span>
                </th>
                <th className="py-3.5 px-2.5 text-center whitespace-nowrap text-amber-300">
                  Ca Khuya <span className="font-normal text-zinc-500">(20-01h)</span>
                </th>
                <th className="py-3.5 px-3 text-right whitespace-nowrap">Giờ ca chính</th>
                <th className="py-3.5 px-3 text-right text-pt-gold whitespace-nowrap">
                  Làm thêm
                </th>
                <th className="py-3.5 px-3 text-right text-emerald-400 whitespace-nowrap">
                  Tổng giờ làm
                </th>
                <th className="py-3.5 px-5 text-right text-pt-gold whitespace-nowrap">
                  Tiền lương nhận được
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pt-border/60 text-sm">
              {summaryRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-xs text-zinc-400">
                    Chưa có dữ liệu nhân viên phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                summaryRows.map((item) => {
                  const staffAccount = staffById.get(item.employeeId);
                  return (
                    <tr key={item.employeeId} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 px-5">
                        <div className="font-bold text-white">{item.name}</div>
                        <div className="text-xs text-zinc-400">{item.handle}</div>
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        {staffAccount ? (
                          <select
                            aria-label={`Mức lương theo giờ của ${item.name}`}
                            value={item.hourlyRate}
                            onChange={(e) =>
                              onQuickChangeHourlyRate(
                                staffAccount,
                                normalizeStaffHourlyRate(e.target.value)
                              )
                            }
                            className="min-h-[32px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-lg px-2 py-1 text-xs font-bold text-pt-gold tabular-nums cursor-pointer"
                          >
                            {HOURLY_RATE_OPTIONS.map((rate) => (
                              <option key={rate} value={rate}>
                                {formatVnd(rate)}/h
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-mono text-xs font-bold text-zinc-300 tabular-nums">
                            {formatVnd(item.hourlyRate)}/h
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-2.5 text-center font-semibold text-zinc-300 tabular-nums">
                        {item.morning}
                      </td>
                      <td className="py-3.5 px-2.5 text-center font-semibold text-zinc-300 tabular-nums">
                        {item.afternoon}
                      </td>
                      <td className="py-3.5 px-2.5 text-center font-semibold text-zinc-300 tabular-nums">
                        {item.evening}
                      </td>
                      <td className="py-3.5 px-2.5 text-center font-semibold text-amber-300 tabular-nums">
                        {item.night}
                      </td>
                      <td className="py-3.5 px-3 text-right font-semibold text-zinc-200 tabular-nums whitespace-nowrap">
                        {item.baseHours} giờ
                      </td>
                      <td className="py-3.5 px-3 text-right font-semibold text-zinc-300 tabular-nums whitespace-nowrap">
                        <div>{formatDurationLabel(item.overtimeMinutes)}</div>
                        {item.adjustedMinutes > 0 && (
                          <div className="text-[11px] text-pt-gold">
                            + {formatVnDecimalHours(item.adjustedMinutes)}h điều chỉnh
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                        {formatVnDecimalHours(item.totalMinutes)} giờ
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono font-extrabold text-pt-gold tabular-nums whitespace-nowrap">
                        {formatVnd(item.totalSalaryVnd)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {summaryRows.length > 0 && (
              <tfoot>
                <tr className="bg-[#101218] border-t-2 border-pt-gold/30 text-xs sm:text-sm font-extrabold">
                  <td className="py-3.5 px-5 text-white" colSpan={2}>
                    Tổng cộng toàn quán ({summaryRows.length} nhân viên)
                  </td>
                  <td className="py-3.5 px-2.5 text-center text-zinc-200 tabular-nums">
                    {summaryTotals.morning}
                  </td>
                  <td className="py-3.5 px-2.5 text-center text-zinc-200 tabular-nums">
                    {summaryTotals.afternoon}
                  </td>
                  <td className="py-3.5 px-2.5 text-center text-zinc-200 tabular-nums">
                    {summaryTotals.evening}
                  </td>
                  <td className="py-3.5 px-2.5 text-center text-amber-300 tabular-nums">
                    {summaryTotals.night}
                  </td>
                  <td className="py-3.5 px-3 text-right text-zinc-200 tabular-nums whitespace-nowrap">
                    {summaryTotals.baseHours} giờ
                  </td>
                  <td className="py-3.5 px-3 text-right text-zinc-200 tabular-nums whitespace-nowrap">
                    <div>{formatDurationLabel(summaryTotals.overtimeMinutes)}</div>
                    {summaryTotals.adjustedMinutes > 0 && (
                      <div className="text-[11px] font-bold text-pt-gold">
                        + {formatVnDecimalHours(summaryTotals.adjustedMinutes)}h điều chỉnh
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-3 text-right text-emerald-400 tabular-nums whitespace-nowrap">
                    {formatVnDecimalHours(summaryTotals.totalMinutes)} giờ
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono text-base text-pt-gold tabular-nums whitespace-nowrap">
                    {formatVnd(summaryTotals.totalSalaryVnd)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* 3. All Attendance Records Log */}
      <section className="rounded-2xl bg-pt-card border border-pt-border overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-pt-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-white">Nhật Ký Phiếu Chấm Công</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Theo dõi toàn bộ phiếu, chỉnh sửa giờ làm khuya qua 00:00 và đối soát cuối tháng.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={onOpenCreateShiftModal}
              className="min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold bg-pt-gold/15 hover:bg-pt-gold/25 text-pt-gold border border-pt-gold/40 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Thêm chấm công điều chỉnh</span>
            </button>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#101218] border border-pt-border">
              {(
                [
                  { key: 'all', label: 'Tất cả' },
                  { key: 'pending', label: 'Chờ duyệt' },
                  { key: 'approved', label: 'Đã duyệt' },
                  { key: 'rejected', label: 'Từ chối' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setHistoryStatusFilter(tab.key)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    historyStatusFilter === tab.key
                      ? 'bg-pt-gold text-pt-bg font-bold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#101218] border-b border-pt-border text-[11px] font-bold text-zinc-400">
                <th className="py-3 px-5">Ngày</th>
                <th className="py-3 px-4">Nhân viên</th>
                <th className="py-3 px-4">Ca làm &amp; Khung giờ</th>
                <th className="py-3 px-4 text-right">Tổng giờ</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pt-border/60 text-xs">
              {filteredRecordsLog.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-7 text-center text-zinc-400">
                    Chưa có phiếu chấm công nào phù hợp.
                  </td>
                </tr>
              ) : (
                filteredRecordsLog.map((rec) => {
                  const scheduleSummary = formatShiftRecordScheduleSummary(rec);
                  return (
                    <tr key={rec.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-5 font-semibold text-white tabular-nums whitespace-nowrap">
                        {formatVnDate(rec.workDate)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-zinc-100">{rec.employeeName}</div>
                        {rec.note && (
                          <div className="text-[11px] text-zinc-400 truncate max-w-[220px]">
                            {rec.note}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-zinc-300 tabular-nums">
                        {scheduleSummary}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-pt-gold tabular-nums whitespace-nowrap">
                        {formatVnDecimalHours(rec.totalMinutes)} giờ
                      </td>
                      <td className="py-3 px-4">
                        <StatusTag status={rec.status} />
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenEditShiftModal(rec)}
                            className="px-2.5 py-1 rounded-lg bg-pt-elevated hover:bg-zinc-700 text-zinc-200 border border-pt-border font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3 text-pt-gold" />
                            <span>Sửa</span>
                          </button>
                          {rec.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => onReviewRecord(rec.id, 'approved')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-semibold cursor-pointer"
                            >
                              Duyệt
                            </button>
                          )}
                          {rec.status !== 'rejected' && (
                            <button
                              type="button"
                              onClick={() => onReviewRecord(rec.id, 'rejected')}
                              className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold cursor-pointer"
                            >
                              Từ chối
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

      {/* 4. Late-Night Shift (20h-01h00) Authorized Staff Configuration */}
      <section className="rounded-2xl bg-pt-card border border-pt-border overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-pt-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-pt-gold/5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
              <Moon className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Danh Sách Nhân Viên Được Làm Ca Khuya (20h-01h00)
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Chỉ những nhân viên được Quản lý bật cho phép tại đây mới có thể chọn, đăng ký lịch tuần và chấm công Ca khuya (20:00 - 01:00, 5 giờ).
              </p>
            </div>
          </div>

          <div className="text-xs font-bold text-pt-gold tabular-nums shrink-0 self-start sm:self-center">
            Đang chỉ định: {nightShiftAuthorizedStaff.length} / {staffAccounts.length} nhân viên
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-zinc-400">Nhân sự Ca khuya hiện tại:</span>
            {nightShiftAuthorizedStaff.length === 0 ? (
              <span className="text-zinc-500 italic">
                Chưa chỉ định nhân viên nào làm Ca khuya (20h-01h00).
              </span>
            ) : (
              nightShiftAuthorizedStaff.map((staff) => (
                <span
                  key={staff.id}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35"
                >
                  <Moon className="w-3 h-3 shrink-0" />
                  <span>{staff.fullName}</span>
                </span>
              ))
            )}
          </div>

          {staffAccounts.length === 0 ? (
            <div className="text-center py-6 rounded-xl border border-dashed border-pt-border text-xs text-zinc-400">
              Chưa có tài khoản nhân viên nào trên hệ thống.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {staffAccounts.map((acc) => {
                const allowed = Boolean(acc.allowNightShift);
                return (
                  <button
                    key={acc.id}
                    type="button"
                    role="switch"
                    aria-checked={allowed}
                    aria-label={`Cho phép ${acc.fullName} làm Ca khuya 20h-01h00`}
                    onClick={() => void onQuickToggleNightShiftPermission(acc, !allowed)}
                    className={`p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      allowed
                        ? 'border-pt-gold/55 bg-pt-gold/10'
                        : 'border-pt-border bg-[#101218] hover:border-zinc-600'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">{acc.fullName}</div>
                      <div className="text-[11px] mt-0.5 text-zinc-400">
                        {allowed ? (
                          <span className="font-semibold text-amber-300">
                            Được làm Ca khuya (20h-01h00)
                          </span>
                        ) : (
                          <span>Không làm ca khuya</span>
                        )}
                      </div>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`w-8 h-4.5 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                        allowed ? 'bg-pt-gold justify-end' : 'bg-zinc-700 justify-start'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-[#0f0f12]" />
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 5. System Accounts Management (Admin-only creation, editing, deletion) */}
      <section className="rounded-2xl bg-pt-card border border-pt-border overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-pt-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-white">
              Danh Sách Nhân Viên, Mức Lương &amp; Tài Khoản Hệ Thống
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Chỉ Quản lý duy nhất mới có quyền tạo thêm, chỉnh sửa mức lương (16.000đ / 17.000đ / 18.000đ / 20.000đ) và xóa nhân viên khỏi hệ thống.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCreateStaffModal}
            className="min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold bg-pt-gold hover:bg-pt-gold-hover text-pt-bg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>Thêm nhân viên</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#101218] border-b border-pt-border text-[11px] font-bold text-zinc-400">
                <th className="py-3 px-5">Họ và tên</th>
                <th className="py-3 px-4">Tên đăng nhập / Gmail</th>
                <th className="py-3 px-4 text-right">Mức lương/giờ</th>
                <th className="py-3 px-4">Phương thức</th>
                <th className="py-3 px-4">Vai trò</th>
                <th className="py-3 px-4">Quyền hạn bổ sung &amp; Ca khuya</th>
                <th className="py-3 px-5 text-right">Thao tác (Chỉ Admin)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pt-border/60 text-sm">
              {accounts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-xs text-zinc-400">
                    Chưa có tài khoản nào.
                  </td>
                </tr>
              ) : (
                accounts.map((acc) => {
                  const isAdmin = acc.role === 'admin';
                  const isScheduleManager = !isAdmin && Boolean(acc.canManageSchedule);
                  const isNightAllowed = !isAdmin && Boolean(acc.allowNightShift);
                  const hasRealEmail = Boolean(
                    acc.email && !acc.email.endsWith('@ptbilliards.club')
                  );
                  return (
                    <tr key={acc.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white">{acc.fullName}</span>
                          {isScheduleManager && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-pt-gold/15 text-pt-gold border border-pt-gold/35 whitespace-nowrap">
                              Quản lý phân ca, đổi ca làm
                            </span>
                          )}
                          {isNightAllowed && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35 whitespace-nowrap">
                              Ca khuya (20h-01h00)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-300">
                        {hasRealEmail ? acc.email : `@${acc.username}`}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-bold tabular-nums">
                        {isAdmin ? (
                          <span className="text-zinc-500">—</span>
                        ) : (
                          <span className="text-pt-gold">
                            {formatVnd(normalizeStaffHourlyRate(acc.hourlyRate))}/h
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-300">
                        {acc.authProvider === 'google' ? 'Google / Gmail' : 'Mật khẩu'}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {isAdmin ? (
                          <span className="font-bold text-pt-gold">Quản lý duy nhất</span>
                        ) : (
                          <span className="font-semibold text-zinc-300">Nhân viên</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {isAdmin ? (
                          <span className="text-zinc-500">Toàn quyền hệ thống</span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isScheduleManager}
                              aria-label={`Quyền Quản lý phân ca, đổi ca làm cho ${acc.fullName}`}
                              onClick={() =>
                                void onQuickToggleSchedulePermission(acc, !isScheduleManager)
                              }
                              className={`min-h-[32px] px-2.5 py-1 rounded-lg border inline-flex items-center gap-2 transition-colors cursor-pointer ${
                                isScheduleManager
                                  ? 'bg-pt-gold/15 border-pt-gold/45 text-pt-gold font-bold'
                                  : 'bg-[#0e1015] border-[#2e3240] hover:border-zinc-500 text-zinc-300 font-medium'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`w-7 h-4 rounded-full p-0.5 flex items-center transition-colors ${
                                  isScheduleManager ? 'bg-pt-gold justify-end' : 'bg-zinc-700 justify-start'
                                }`}
                              >
                                <span className="w-3 h-3 rounded-full bg-[#0f0f12]" />
                              </span>
                              <span>Quản lý phân ca, đổi ca làm</span>
                            </button>

                            <button
                              type="button"
                              role="switch"
                              aria-checked={isNightAllowed}
                              aria-label={`Cho phép Ca khuya (20h-01h00) cho ${acc.fullName}`}
                              onClick={() =>
                                void onQuickToggleNightShiftPermission(acc, !isNightAllowed)
                              }
                              className={`min-h-[32px] px-2.5 py-1 rounded-lg border inline-flex items-center gap-2 transition-colors cursor-pointer ${
                                isNightAllowed
                                  ? 'bg-amber-500/15 border-amber-500/45 text-amber-300 font-bold'
                                  : 'bg-[#0e1015] border-[#2e3240] hover:border-zinc-500 text-zinc-300 font-medium'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`w-7 h-4 rounded-full p-0.5 flex items-center transition-colors ${
                                  isNightAllowed ? 'bg-amber-400 justify-end' : 'bg-zinc-700 justify-start'
                                }`}
                              >
                                <span className="w-3 h-3 rounded-full bg-[#0f0f12]" />
                              </span>
                              <span>Ca khuya (20h-01h00)</span>
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right text-xs whitespace-nowrap">
                        {isAdmin ? (
                          <span className="text-zinc-500">Tài khoản chủ</span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenEditStaffModal(acc)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-pt-elevated hover:bg-zinc-700 text-zinc-100 border border-pt-border inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3 text-pt-gold" />
                              <span>Sửa lương / tên</span>
                            </button>
                            {acc.authProvider === 'password' && hasRealEmail && (
                              <button
                                type="button"
                                onClick={() => onSendPasswordReset(acc)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-pt-elevated hover:bg-zinc-700 text-zinc-200 border border-pt-border inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Mail className="w-3 h-3 text-pt-gold" />
                                <span>Gửi email đặt lại MK</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onRequestDeleteAccount(acc)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Xóa nhân viên</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
        </>
      )}
    </div>
  );
}
