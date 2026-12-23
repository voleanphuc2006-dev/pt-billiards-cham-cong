import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  RecordStatus,
  SHIFT_META,
  ShiftRecord,
  UserAccount,
  WeeklyAssignment,
} from '../types/attendance';
import {
  detectAttendanceAnomalies,
  RecordAnomalyInfo,
} from '../utils/attendanceAnomalies';
import {
  formatMonthLabel,
  formatShiftRecordScheduleSummary,
  formatVnDate,
  formatVnDecimalHours,
  getCurrentMonthKey,
  getPreviousMonthKey,
  getTodayIsoDate,
  getYesterdayIsoDate,
} from '../utils/storage';
import { StatusTag } from './StatusTag';

interface DayGroup {
  workDate: string;
  records: ShiftRecord[];
  totalMinutes: number;
  pendingCount: number;
  anomalyCount: number;
}

interface AttendanceLogSectionProps {
  mode: 'admin' | 'staff';
  records: ShiftRecord[];
  weeklyAssignments?: WeeklyAssignment[];
  monthFilter: string;
  onChangeMonthFilter: (nextMonth: string) => void;
  availableMonths?: string[];
  staffAccounts?: UserAccount[];
  searchQuery?: string;
  onChangeSearchQuery?: (q: string) => void;
  onOpenCreateShiftModal?: () => void;
  onOpenEditShiftModal?: (record: ShiftRecord) => void;
  onReviewRecord?: (recordId: string, decision: 'approved' | 'rejected') => Promise<void>;
  onApproveAllPending?: () => void;
  onCancelPendingRecord?: (recordId: string) => void;
  onOpenCleanupMonthModal?: () => void;
}

export function AttendanceLogSection({
  mode,
  records,
  weeklyAssignments = [],
  monthFilter,
  onChangeMonthFilter,
  availableMonths = [],
  staffAccounts = [],
  searchQuery: controlledSearch,
  onChangeSearchQuery,
  onOpenCreateShiftModal,
  onOpenEditShiftModal,
  onReviewRecord,
  onApproveAllPending,
  onCancelPendingRecord,
  onOpenCleanupMonthModal,
}: AttendanceLogSectionProps) {
  const currentMonthKey = getCurrentMonthKey();
  const prevMonthKey = getPreviousMonthKey(currentMonthKey);
  const todayIso = getTodayIsoDate();
  const yesterdayIso = getYesterdayIsoDate();

  const [statusFilter, setStatusFilter] = useState<'all' | 'anomaly' | RecordStatus>('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});

  const anomalySummary = useMemo(
    () => detectAttendanceAnomalies(records, weeklyAssignments),
    [records, weeklyAssignments]
  );

  const activeSearch = controlledSearch !== undefined ? controlledSearch : localSearch;
  const handleSearchChange = (val: string) => {
    if (onChangeSearchQuery) onChangeSearchQuery(val);
    else setLocalSearch(val);
  };

  // Reset manual accordion state whenever month or status filter changes
  useEffect(() => {
    setExpandedOverrides({});
  }, [monthFilter, statusFilter, selectedEmployeeId]);

  // Pinned Pending Records: always visible at top regardless of daily collapse or month view
  const pinnedPendingRecords = useMemo(() => {
    const q = activeSearch.trim().toLowerCase();
    return records
      .filter((rec) => {
        if (rec.status !== 'pending') return false;
        if (mode === 'admin' && selectedEmployeeId !== 'all' && rec.employeeId !== selectedEmployeeId) {
          return false;
        }
        if (
          q &&
          !rec.employeeName.toLowerCase().includes(q) &&
          !(rec.employeeHandle || '').toLowerCase().includes(q) &&
          !(rec.note || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          (b.workDate || '').localeCompare(a.workDate || '') || b.createdAt - a.createdAt
      );
  }, [records, mode, selectedEmployeeId, activeSearch]);

  const filteredRecords = useMemo(() => {
    const q = activeSearch.trim().toLowerCase();
    return records.filter((rec) => {
      if (statusFilter === 'anomaly') {
        if (!anomalySummary.byRecordId.get(rec.id)?.hasAnomaly) return false;
      } else if (statusFilter !== 'all' && rec.status !== statusFilter) {
        return false;
      }
      if (
        monthFilter !== 'all' &&
        (!rec.workDate || !rec.workDate.startsWith(monthFilter))
      ) {
        return false;
      }
      if (mode === 'admin' && selectedEmployeeId !== 'all' && rec.employeeId !== selectedEmployeeId) {
        return false;
      }
      if (
        q &&
        !rec.employeeName.toLowerCase().includes(q) &&
        !(rec.employeeHandle || '').toLowerCase().includes(q) &&
        !(rec.note || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [records, statusFilter, monthFilter, mode, selectedEmployeeId, activeSearch, anomalySummary]);

  const dayGroups = useMemo<DayGroup[]>(() => {
    const map = new Map<string, DayGroup>();
    filteredRecords.forEach((rec) => {
      const dateKey = rec.workDate || 'unknown';
      const cur = map.get(dateKey) ?? {
        workDate: dateKey,
        records: [],
        totalMinutes: 0,
        pendingCount: 0,
        anomalyCount: 0,
      };
      cur.records.push(rec);
      cur.totalMinutes += Number(rec.totalMinutes) || 0;
      if (rec.status === 'pending') cur.pendingCount += 1;
      if (anomalySummary.byRecordId.get(rec.id)?.hasAnomaly) cur.anomalyCount += 1;
      map.set(dateKey, cur);
    });

    return Array.from(map.values())
      .map((group) => ({
        ...group,
        records: [...group.records].sort(
          (a, b) =>
            (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1) ||
            b.createdAt - a.createdAt
        ),
      }))
      .sort((a, b) => b.workDate.localeCompare(a.workDate));
  }, [filteredRecords, anomalySummary]);

  const isDateExpanded = (workDate: string): boolean => {
    if (workDate in expandedOverrides) {
      return expandedOverrides[workDate];
    }
    if (statusFilter === 'anomaly') return true;
    return workDate === todayIso || workDate === yesterdayIso;
  };

  const toggleDateExpanded = (workDate: string) => {
    const nextVal = !isDateExpanded(workDate);
    setExpandedOverrides((prev) => ({ ...prev, [workDate]: nextVal }));
  };

  const expandAllDays = () => {
    const next: Record<string, boolean> = {};
    dayGroups.forEach((g) => {
      next[g.workDate] = true;
    });
    setExpandedOverrides(next);
  };

  const collapseAllDays = () => {
    const next: Record<string, boolean> = {};
    dayGroups.forEach((g) => {
      next[g.workDate] = false;
    });
    setExpandedOverrides(next);
  };

  const totalHoursFiltered = useMemo(
    () => filteredRecords.reduce((sum, r) => sum + (Number(r.totalMinutes) || 0), 0),
    [filteredRecords]
  );

  const monthSelectOptions = useMemo(() => {
    const set = new Set<string>([currentMonthKey, prevMonthKey, ...availableMonths]);
    if (monthFilter !== 'all') set.add(monthFilter);
    return Array.from(set).sort().reverse();
  }, [currentMonthKey, prevMonthKey, availableMonths, monthFilter]);

  return (
    <section className="rounded-2xl bg-pt-card border border-pt-border overflow-hidden">
      {/* Section Header & Primary Utility Actions */}
      <div className="p-5 sm:p-6 border-b border-pt-border flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-white">
            {mode === 'admin' ? 'Nhật Ký Phiếu Chấm Công' : 'Nhật Ký & Lịch Sử Chấm Công'}
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
            {monthFilter === 'all'
              ? 'Đang hiển thị tất cả tháng đang lưu'
              : `Đang tải ${formatMonthLabel(monthFilter)}`}
            {' · '}
            {filteredRecords.length} phiếu · {formatVnDecimalHours(totalHoursFiltered)} giờ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          {mode === 'admin' && onOpenCreateShiftModal && (
            <button
              type="button"
              onClick={onOpenCreateShiftModal}
              className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold bg-pt-gold/15 hover:bg-pt-gold/25 text-pt-gold border border-pt-gold/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Thêm chấm công điều chỉnh</span>
            </button>
          )}
          {mode === 'admin' && onOpenCleanupMonthModal && (
            <button
              type="button"
              onClick={onOpenCleanupMonthModal}
              className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/12 hover:bg-rose-500/22 text-rose-300 border border-rose-500/30 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Dọn phiếu theo tháng</span>
            </button>
          )}
        </div>
      </div>

      {/* Prominent Anomaly Alert Banner (Admin) */}
      {mode === 'admin' && anomalySummary.totalAnomalies > 0 && (
        <button
          type="button"
          onClick={() => {
            setStatusFilter('anomaly');
            setSelectedEmployeeId('all');
            const expanded: Record<string, boolean> = {};
            records.forEach((rec) => {
              if (anomalySummary.byRecordId.get(rec.id)?.hasAnomaly && rec.workDate) {
                expanded[rec.workDate] = true;
              }
            });
            setExpandedOverrides(expanded);
          }}
          className="w-full px-5 sm:px-6 py-3.5 bg-rose-500/15 hover:bg-rose-500/20 border-b border-rose-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm font-extrabold text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              Phát hiện {anomalySummary.totalAnomalies} phiếu bất thường:{' '}
              {anomalySummary.unknownCount} tên lạ, {anomalySummary.duplicateCount} chấm dư ca — Bấm để lọc ngay
            </span>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-rose-500/25 border border-rose-400/50 text-[11px] font-bold text-rose-100 whitespace-nowrap self-start sm:self-center shrink-0">
            Xem cảnh báo ({anomalySummary.totalAnomalies})
          </span>
        </button>
      )}

      {/* Pinned Pending Records Queue */}
      {pinnedPendingRecords.length > 0 && (
        <div className="p-4 sm:px-6 bg-pt-gold/8 border-b border-pt-gold/25 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-pt-gold">
              <Clock className="w-4 h-4 shrink-0" />
              <span>
                Phiếu chờ duyệt ({pinnedPendingRecords.length})
              </span>
              <span className="font-normal text-zinc-400">
                · Ghim cố định trên cùng để xử lý nhanh
              </span>
            </div>
            {mode === 'admin' && onApproveAllPending && pinnedPendingRecords.length > 1 && (
              <button
                type="button"
                onClick={onApproveAllPending}
                className="min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Duyệt tất cả</span>
              </button>
            )}
          </div>

          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {pinnedPendingRecords.map((rec) => {
              const scheduleSummary = formatShiftRecordScheduleSummary(rec);
              const anomaly: RecordAnomalyInfo | undefined = anomalySummary.byRecordId.get(rec.id);
              const rowSurface = anomaly?.isUnknownName
                ? 'bg-rose-500/[0.08] border-rose-500/50'
                : anomaly?.isDuplicate
                  ? 'bg-amber-500/[0.08] border-amber-500/50'
                  : 'bg-[#101218] border-pt-gold/30';
              return (
                <div
                  key={`pinned_${rec.id}`}
                  className={`px-3.5 py-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${rowSurface}`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-white tabular-nums">
                        {formatVnDate(rec.workDate)}
                      </span>
                      {mode === 'admin' && (
                        <>
                          <span aria-hidden="true" className="text-zinc-600">·</span>
                          <span className="font-bold text-zinc-100">{rec.employeeName}</span>
                        </>
                      )}
                      <span aria-hidden="true" className="text-zinc-600">·</span>
                      <span className="font-mono font-extrabold text-pt-gold tabular-nums">
                        {formatVnDecimalHours(rec.totalMinutes)} giờ
                      </span>
                      {anomaly?.isUnknownName && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/50 text-[10px] font-extrabold text-rose-200 whitespace-nowrap">
                          ⚠️ TÊN LẠ - KHÔNG CÓ TRONG LỊCH
                        </span>
                      )}
                      {anomaly?.isDuplicate && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/50 text-[10px] font-extrabold text-amber-200 whitespace-nowrap">
                          ⚠️ CHẤM DƯ (Trùng {anomaly.duplicateCount} lần)
                        </span>
                      )}
                    </div>
                    <div className="text-zinc-300 tabular-nums">
                      {scheduleSummary}
                      {rec.note ? ` · ${rec.note}` : ''}
                    </div>
                    {anomaly?.isUnknownName && anomaly.unknownShifts.length > 0 && (
                      <div className="text-[11px] font-semibold text-rose-300">
                        Ca không có tên trong lịch tuần:{' '}
                        {anomaly.unknownShifts.map((s) => SHIFT_META[s]?.label || s).join(', ')}
                      </div>
                    )}
                    {anomaly?.isDuplicate && anomaly.duplicateDetail && (
                      <div className="text-[11px] font-semibold text-amber-300">
                        Trùng lặp tại: {anomaly.duplicateDetail}
                      </div>
                    )}
                  </div>

                  {mode === 'admin' ? (
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      {onOpenEditShiftModal && (
                        <button
                          type="button"
                          onClick={() => onOpenEditShiftModal(rec)}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-pt-elevated hover:bg-zinc-700 text-zinc-200 border border-pt-border font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Pencil className="w-3 h-3 text-pt-gold" />
                          <span>Sửa</span>
                        </button>
                      )}
                      {onReviewRecord && (
                        <>
                          <button
                            type="button"
                            onClick={() => void onReviewRecord(rec.id, 'rejected')}
                            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <X className="w-3 h-3" />
                            <span>Từ chối</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onReviewRecord(rec.id, 'approved')}
                            className="min-h-[32px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Check className="w-3 h-3" />
                            <span>Duyệt</span>
                          </button>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <StatusTag status={rec.status} />
                      {onCancelPendingRecord && (
                        <button
                          type="button"
                          onClick={() => onCancelPendingRecord(rec.id)}
                          className="min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-300 hover:bg-rose-500/15 border border-rose-500/25 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Thu hồi</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Smart Filter Bar + Expand/Collapse Controls */}
      <div className="p-4 sm:px-6 bg-[#101218] border-b border-pt-border flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Quick Month Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0b0c10] border border-pt-border">
              <button
                type="button"
                onClick={() => onChangeMonthFilter(currentMonthKey)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  monthFilter === currentMonthKey
                    ? 'bg-pt-gold text-pt-bg font-bold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Tháng này
              </button>
              <button
                type="button"
                onClick={() => onChangeMonthFilter(prevMonthKey)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  monthFilter === prevMonthKey
                    ? 'bg-pt-gold text-pt-bg font-bold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Tháng trước
              </button>
              <button
                type="button"
                onClick={() => onChangeMonthFilter('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  monthFilter === 'all'
                    ? 'bg-pt-gold text-pt-bg font-bold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Tất cả
              </button>
            </div>

            {mode === 'admin' && (
              <select
                value={monthFilter}
                onChange={(e) => onChangeMonthFilter(e.target.value)}
                aria-label="Chọn tháng xem nhật ký"
                className="min-h-[34px] bg-[#0b0c10] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-lg px-2.5 py-1 text-xs font-semibold text-zinc-200"
              >
                <option value="all">Tất cả các tháng</option>
                {monthSelectOptions.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatMonthLabel(ym)}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Expand All / Collapse All Quick Controls */}
          {dayGroups.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={expandAllDays}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#0b0c10] hover:bg-pt-elevated text-zinc-300 hover:text-white border border-pt-border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ChevronsUpDown className="w-3.5 h-3.5 text-pt-gold shrink-0" />
                <span>Mở rộng tất cả</span>
              </button>
              <button
                type="button"
                onClick={collapseAllDays}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#0b0c10] hover:bg-pt-elevated text-zinc-300 hover:text-white border border-pt-border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ChevronsDownUp className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <span>Thu gọn tất cả</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Staff Filter & Search (Admin) */}
          {mode === 'admin' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedEmployeeId}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                aria-label="Lọc nhật ký theo tên nhân viên"
                className="min-h-[34px] bg-[#0b0c10] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-lg px-2.5 py-1 text-xs font-semibold text-white"
              >
                <option value="all">Tất cả nhân viên</option>
                {staffAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.fullName}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={activeSearch}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Tìm tên NV hoặc ghi chú..."
                  className="min-h-[34px] w-44 sm:w-52 bg-[#0b0c10] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-lg pl-8 pr-2.5 py-1 text-xs text-white placeholder:text-zinc-500"
                />
              </div>
            </div>
          )}

          {/* Status Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0b0c10] border border-pt-border">
            {(
              [
                { key: 'all', label: 'Tất cả' },
                {
                  key: 'anomaly',
                  label: `Cảnh báo bất thường (${anomalySummary.totalAnomalies})`,
                  title: 'Chỉ xem cảnh báo bất thường (Tên lạ / Chấm dư)',
                },
                { key: 'pending', label: 'Chờ duyệt' },
                { key: 'approved', label: 'Đã duyệt' },
                { key: 'rejected', label: 'Từ chối' },
              ] as Array<{
                key: 'all' | 'anomaly' | RecordStatus;
                label: string;
                title?: string;
              }>
            ).map((tab) => {
              const isActive = statusFilter === tab.key;
              const isAnomalyTab = tab.key === 'anomaly';
              return (
                <button
                  key={tab.key}
                  type="button"
                  title={tab.title}
                  aria-label={tab.title || tab.label}
                  onClick={() => setStatusFilter(tab.key)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? isAnomalyTab
                        ? 'bg-rose-500 text-white font-bold'
                        : 'bg-pt-gold text-pt-bg font-bold'
                      : isAnomalyTab && anomalySummary.totalAnomalies > 0
                        ? 'text-rose-300 hover:bg-rose-500/15 hover:text-rose-100'
                        : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Daily Grouped Accordion List */}
      <div className="divide-y divide-pt-border/70">
        {dayGroups.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-zinc-400">
            Không có phiếu chấm công nào phù hợp với bộ lọc trong phạm vi đã chọn.
          </div>
        ) : (
          dayGroups.map((group) => {
            const expanded = isDateExpanded(group.workDate);
            const dayTag =
              group.workDate === todayIso
                ? 'Hôm nay'
                : group.workDate === yesterdayIso
                  ? 'Hôm qua'
                  : null;

            return (
              <div key={group.workDate} className="bg-pt-card">
                {/* Accordion Summary Row */}
                <button
                  type="button"
                  onClick={() => toggleDateExpanded(group.workDate)}
                  aria-expanded={expanded}
                  className="w-full px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.025] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-wrap text-xs sm:text-sm">
                    {expanded ? (
                      <ChevronDown className="w-4 h-4 text-pt-gold shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                    )}
                    <span className="font-extrabold text-white tabular-nums">
                      Ngày {formatVnDate(group.workDate)}
                    </span>
                    {dayTag && (
                      <span className="text-xs font-bold text-pt-gold">({dayTag})</span>
                    )}
                    <span aria-hidden="true" className="text-zinc-600">
                      •
                    </span>
                    <span className="font-semibold text-zinc-300 tabular-nums">
                      {group.records.length} phiếu
                    </span>
                    <span aria-hidden="true" className="text-zinc-600">
                      •
                    </span>
                    <span className="font-mono font-bold text-pt-gold tabular-nums">
                      {formatVnDecimalHours(group.totalMinutes)} giờ
                    </span>
                    {group.pendingCount > 0 && (
                      <>
                        <span aria-hidden="true" className="text-zinc-600">
                          •
                        </span>
                        <span className="text-xs font-bold text-amber-300 tabular-nums">
                          {group.pendingCount} chờ duyệt
                        </span>
                      </>
                    )}
                    {mode === 'admin' && group.anomalyCount > 0 && (
                      <>
                        <span aria-hidden="true" className="text-zinc-600">
                          •
                        </span>
                        <span className="text-xs font-extrabold text-rose-300 inline-flex items-center gap-1 tabular-nums">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          {group.anomalyCount} bất thường
                        </span>
                      </>
                    )}
                  </div>

                  <span className="text-[11px] font-semibold text-zinc-400 shrink-0 hidden sm:inline">
                    {expanded ? 'Thu gọn' : 'Xem chi tiết'}
                  </span>
                </button>

                {/* Expanded Day Records */}
                {expanded && (
                  <div className="border-t border-pt-border/60 bg-[#0e1015]">
                    {mode === 'admin' ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[#101218] border-b border-pt-border/60 text-[11px] font-bold text-zinc-400">
                              <th className="py-2.5 px-5">Nhân viên</th>
                              <th className="py-2.5 px-4">Ca làm &amp; Khung giờ</th>
                              <th className="py-2.5 px-4 text-right">Tổng giờ</th>
                              <th className="py-2.5 px-4">Trạng thái</th>
                              <th className="py-2.5 px-5 text-right">Thao tác</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-pt-border/50 text-xs">
                            {group.records.map((rec) => {
                              const scheduleSummary = formatShiftRecordScheduleSummary(rec);
                              const isRejected = rec.status === 'rejected';
                              const anomaly = isRejected
                                ? undefined
                                : anomalySummary.byRecordId.get(rec.id);
                              const rowClass = isRejected
                                ? 'bg-[#0b0d12]/70 hover:bg-white/[0.015]'
                                : anomaly?.isUnknownName
                                  ? 'bg-rose-500/[0.08] hover:bg-rose-500/[0.12]'
                                  : anomaly?.isDuplicate
                                    ? 'bg-amber-500/[0.07] hover:bg-amber-500/[0.11]'
                                    : 'hover:bg-white/[0.02]';
                              return (
                                <tr key={rec.id} className={rowClass}>
                                  <td className="py-2.5 px-5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className={`font-semibold ${
                                          isRejected ? 'text-zinc-500 line-through decoration-zinc-600/70' : 'text-zinc-100'
                                        }`}
                                      >
                                        {rec.employeeName}
                                      </span>
                                      {!isRejected && anomaly?.isUnknownName && (
                                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/50 text-[10px] font-extrabold text-rose-200 whitespace-nowrap">
                                          ⚠️ TÊN LẠ - KHÔNG CÓ TRONG LỊCH
                                        </span>
                                      )}
                                      {!isRejected && anomaly?.isDuplicate && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-[10px] font-extrabold text-amber-200 whitespace-nowrap">
                                          ⚠️ CHẤM DƯ (Trùng {anomaly.duplicateCount} lần)
                                        </span>
                                      )}
                                    </div>
                                    {rec.note && (
                                      <div
                                        className={`text-[11px] truncate max-w-[260px] mt-0.5 ${
                                          isRejected ? 'text-zinc-600' : 'text-zinc-400'
                                        }`}
                                      >
                                        {rec.note}
                                      </div>
                                    )}
                                  </td>
                                  <td
                                    className={`py-2.5 px-4 tabular-nums ${
                                      isRejected ? 'text-zinc-500' : 'text-zinc-300'
                                    }`}
                                  >
                                    <div>{scheduleSummary}</div>
                                    {!isRejected &&
                                      anomaly?.isUnknownName &&
                                      anomaly.unknownShifts.length > 0 && (
                                        <div className="text-[10px] font-semibold text-rose-300 mt-0.5">
                                          Ngoài lịch: {anomaly.unknownShifts.map((s) => SHIFT_META[s]?.label || s).join(', ')}
                                        </div>
                                      )}
                                    {!isRejected && anomaly?.isDuplicate && anomaly.duplicateDetail && (
                                      <div className="text-[10px] font-semibold text-amber-300 mt-0.5">
                                        Trùng: {anomaly.duplicateDetail}
                                      </div>
                                    )}
                                  </td>
                                  <td
                                    className={`py-2.5 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                                      isRejected ? 'text-zinc-500' : 'text-pt-gold'
                                    }`}
                                  >
                                    {formatVnDecimalHours(rec.totalMinutes)} giờ
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <StatusTag status={rec.status} />
                                  </td>
                                  <td className="py-2.5 px-5 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1.5">
                                      {onOpenEditShiftModal && (
                                        <button
                                          type="button"
                                          onClick={() => onOpenEditShiftModal(rec)}
                                          className="px-2.5 py-1 rounded-lg bg-pt-elevated hover:bg-zinc-700 text-zinc-200 border border-pt-border font-semibold inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <Pencil className="w-3 h-3 text-pt-gold" />
                                          <span>Sửa</span>
                                        </button>
                                      )}
                                      {onReviewRecord && rec.status !== 'approved' && (
                                        <button
                                          type="button"
                                          onClick={() => void onReviewRecord(rec.id, 'approved')}
                                          className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-semibold cursor-pointer"
                                        >
                                          Duyệt
                                        </button>
                                      )}
                                      {onReviewRecord && rec.status !== 'rejected' && (
                                        <button
                                          type="button"
                                          onClick={() => void onReviewRecord(rec.id, 'rejected')}
                                          className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold cursor-pointer"
                                        >
                                          Từ chối
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="divide-y divide-pt-border/50">
                        {group.records.map((rec) => {
                          const scheduleSummary = formatShiftRecordScheduleSummary(rec);
                          const isRejected = rec.status === 'rejected';
                          const anomaly = isRejected
                            ? undefined
                            : anomalySummary.byRecordId.get(rec.id);
                          return (
                            <div
                              key={rec.id}
                              className={`px-4 sm:px-6 py-3 flex items-start justify-between gap-3 text-xs ${
                                isRejected
                                  ? 'bg-[#0b0d12]/70'
                                  : anomaly?.isUnknownName
                                    ? 'bg-rose-500/[0.06]'
                                    : anomaly?.isDuplicate
                                      ? 'bg-amber-500/[0.06]'
                                      : ''
                              }`}
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className={`font-mono font-bold tabular-nums ${
                                      isRejected ? 'text-zinc-500' : 'text-pt-gold'
                                    }`}
                                  >
                                    {formatVnDecimalHours(rec.totalMinutes)} giờ
                                  </span>
                                  <span aria-hidden="true" className="text-zinc-600">
                                    ·
                                  </span>
                                  <span
                                    className={`tabular-nums ${
                                      isRejected ? 'text-zinc-500 line-through decoration-zinc-600/70' : 'text-zinc-200'
                                    }`}
                                  >
                                    {scheduleSummary}
                                  </span>
                                  {!isRejected && anomaly?.isUnknownName && (
                                    <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/50 text-[10px] font-extrabold text-rose-200 whitespace-nowrap">
                                      ⚠️ TÊN LẠ - KHÔNG CÓ TRONG LỊCH
                                    </span>
                                  )}
                                  {!isRejected && anomaly?.isDuplicate && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-[10px] font-extrabold text-amber-200 whitespace-nowrap">
                                      ⚠️ CHẤM DƯ (Trùng {anomaly.duplicateCount} lần)
                                    </span>
                                  )}
                                </div>
                                {rec.note && (
                                  <div
                                    className={`text-[11px] break-words ${
                                      isRejected ? 'text-zinc-600' : 'text-zinc-400'
                                    }`}
                                  >
                                    Ghi chú: {rec.note}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <StatusTag status={rec.status} />
                                {rec.status === 'pending' && onCancelPendingRecord && (
                                  <button
                                    type="button"
                                    onClick={() => onCancelPendingRecord(rec.id)}
                                    title="Thu hồi phiếu chờ duyệt"
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-rose-400 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Thu hồi</span>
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
            );
          })
        )}
      </div>
    </section>
  );
}
