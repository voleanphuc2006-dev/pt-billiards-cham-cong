import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Clock,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  RecordStatus,
  SHIFT_META,
  ShiftSwapRequest,
  UserAccount,
  WeeklyAssignment,
} from '../types/attendance';
import {
  formatDateTimeShort,
  formatWorkDateWeekdayFull,
  formatWorkDateWeekdayShort,
} from '../utils/schedule';
import { StatusTag } from './StatusTag';

interface RequestSwapModalProps {
  assignment: WeeklyAssignment | null;
  currentUser: UserAccount;
  staffAccounts: UserAccount[];
  cellAssignments: WeeklyAssignment[];
  onClose: () => void;
  onSubmit: (params: {
    assignment: WeeklyAssignment;
    substitute: UserAccount;
    reason: string;
  }) => Promise<boolean>;
}

export function RequestSwapModal({
  assignment,
  currentUser,
  staffAccounts,
  cellAssignments,
  onClose,
  onSubmit,
}: RequestSwapModalProps) {
  const [selectedSubId, setSelectedSubId] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const cellAssignedIds = useMemo(
    () => new Set(cellAssignments.map((a) => a.employeeId)),
    [cellAssignments]
  );

  const isNightShift = assignment?.shiftId === 'night';

  const candidates = useMemo(() => {
    return staffAccounts
      .filter((s) => s.role === 'staff' && s.id !== currentUser.id)
      .sort((a, b) => {
        const aBusy = cellAssignedIds.has(a.id) ? 1 : 0;
        const bBusy = cellAssignedIds.has(b.id) ? 1 : 0;
        if (aBusy !== bBusy) return aBusy - bBusy;
        if (isNightShift) {
          const aNight = a.allowNightShift ? 0 : 1;
          const bNight = b.allowNightShift ? 0 : 1;
          if (aNight !== bNight) return aNight - bNight;
        }
        return a.fullName.localeCompare(b.fullName, 'vi');
      });
  }, [staffAccounts, currentUser.id, cellAssignedIds, isNightShift]);

  const availableCandidates = useMemo(
    () =>
      candidates.filter(
        (c) => !cellAssignedIds.has(c.id) && (!isNightShift || Boolean(c.allowNightShift))
      ),
    [candidates, cellAssignedIds, isNightShift]
  );

  useEffect(() => {
    if (assignment) {
      setSelectedSubId(availableCandidates[0]?.id || '');
      setReason('');
      setSubmitting(false);
    }
  }, [assignment, availableCandidates]);

  if (!assignment) return null;

  const shiftMeta = SHIFT_META[assignment.shiftId];
  const dayLabel = formatWorkDateWeekdayFull(assignment.workDate);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const substitute = availableCandidates.find((c) => c.id === selectedSubId);
    if (!substitute) return;
    setSubmitting(true);
    try {
      const ok = await onSubmit({
        assignment,
        substitute,
        reason: reason.trim(),
      });
      if (ok) {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl bg-pt-card border border-pt-border p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-pt-gold/15 border border-pt-gold/30 flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-5 h-5 text-pt-gold" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                Đổi Ca / Nhờ Người Làm Thay
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                {dayLabel} · {shiftMeta.label} ({shiftMeta.timeRange})
              </p>
            </div>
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
          <div className="p-3.5 rounded-xl bg-[#101218] border border-pt-border text-xs space-y-1">
            <div className="flex justify-between gap-2">
              <span className="text-zinc-400">Người xin đổi:</span>
              <span className="font-bold text-pt-gold">{currentUser.fullName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-400">Ca hiện tại:</span>
              <span className="font-semibold text-zinc-200 tabular-nums">
                {formatWorkDateWeekdayShort(assignment.workDate)} · {shiftMeta.label}
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="swap-substitute-select"
              className="block text-xs font-bold text-zinc-300 mb-1.5"
            >
              Chọn nhân viên làm thay
            </label>
            {availableCandidates.length === 0 ? (
              <div className="p-3.5 rounded-xl border border-dashed border-pt-border text-xs text-amber-300">
                {isNightShift
                  ? 'Hiện chưa có nhân viên khác được Quản lý chỉ định làm Ca khuya (20h-01h00) để nhận làm thay ca này.'
                  : 'Hiện chưa có nhân viên khả dụng khác để làm thay cho ca này (hoặc mọi nhân viên đang hoạt động đều đã được xếp trong ca này).'}
              </div>
            ) : (
              <select
                id="swap-substitute-select"
                required
                value={selectedSubId}
                onChange={(e) => setSelectedSubId(e.target.value)}
                className="w-full min-h-[44px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white"
              >
                {candidates.map((staff) => {
                  const isAlreadyInShift = cellAssignedIds.has(staff.id);
                  const lacksNightPerm = isNightShift && !staff.allowNightShift;
                  return (
                    <option
                      key={staff.id}
                      value={staff.id}
                      disabled={isAlreadyInShift || lacksNightPerm}
                    >
                      {staff.fullName}
                      {isAlreadyInShift
                        ? ' (Đã có lịch ca này)'
                        : lacksNightPerm
                          ? ' (Chưa chỉ định ca khuya)'
                          : ''}
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          <div>
            <label
              htmlFor="swap-reason-input"
              className="block text-xs font-bold text-zinc-300 mb-1.5"
            >
              Lý do ngắn gọn (tùy chọn)
            </label>
            <textarea
              id="swap-reason-input"
              rows={2}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="VD: Bận việc gia đình, đã thỏa thuận đổi với bạn..."
              className="w-full bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 resize-none"
            />
          </div>

          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Yêu cầu sẽ gửi tới Quản lý duyệt. Trong lúc chờ duyệt, lịch tuần giữ nguyên tên bạn kèm ghi chú chờ đổi.
          </p>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-xl text-sm font-semibold bg-pt-elevated hover:bg-zinc-700 text-zinc-300 border border-pt-border cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedSubId}
              className="min-h-[40px] px-5 py-2 rounded-xl text-sm font-bold bg-pt-gold hover:bg-pt-gold-hover text-pt-bg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Đang gửi...' : 'Gửi yêu cầu đổi ca'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface MyShiftSwapsSectionProps {
  requests: ShiftSwapRequest[];
  onCancelRequest: (swapId: string) => Promise<void>;
}

export function MyShiftSwapsSection({
  requests,
  onCancelRequest,
}: MyShiftSwapsSectionProps) {
  const [filter, setFilter] = useState<'all' | RecordStatus>('all');
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'all') return requests;
    return requests.filter((r) => r.status === filter);
  }, [requests, filter]);

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  const handleCancel = async (swapId: string) => {
    setCancellingId(swapId);
    try {
      await onCancelRequest(swapId);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <section className="rounded-2xl bg-pt-card border border-pt-border overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-pt-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-pt-gold shrink-0" />
            <span>Yêu Cầu Đổi Ca / Nhờ Làm Thay Của Tôi ({requests.length})</span>
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Theo dõi trạng thái Chờ duyệt, Đã duyệt hoặc Từ chối từ Quản lý. Có thể hủy khi chưa được duyệt.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#101218] border border-pt-border self-start sm:self-auto">
          {(
            [
              { key: 'all', label: 'Tất cả' },
              { key: 'pending', label: `Chờ duyệt (${pendingCount})` },
              { key: 'approved', label: 'Đã duyệt' },
              { key: 'rejected', label: 'Từ chối' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab.key
                  ? 'bg-pt-gold text-pt-bg font-bold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-5 sm:p-6">
        {filtered.length === 0 ? (
          <div className="text-center py-7 px-4 rounded-xl border border-dashed border-pt-border text-xs text-zinc-400">
            {requests.length === 0
              ? 'Bạn chưa gửi yêu cầu đổi ca nào. Bấm "Đổi ca / Nhờ làm thay" trên ca của bạn ở bảng lịch tuần phía trên để tạo yêu cầu.'
              : 'Không có yêu cầu đổi ca nào thuộc trạng thái này.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filtered.map((req) => {
              const meta = SHIFT_META[req.shiftId];
              return (
                <div
                  key={req.id}
                  className="p-4 rounded-xl bg-[#101218] border border-pt-border flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-white tabular-nums">
                          {formatWorkDateWeekdayFull(req.workDate)}
                        </div>
                        <div className="text-xs font-semibold text-pt-gold mt-0.5 tabular-nums">
                          {meta.label} ({meta.timeRange})
                        </div>
                      </div>
                      <StatusTag status={req.status} />
                    </div>

                    <div className="flex items-center gap-1.5 text-xs flex-wrap pt-1">
                      <span className="font-semibold text-zinc-200">{req.requesterName}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-pt-gold shrink-0" />
                      <span className="font-bold text-pt-gold">{req.substituteName}</span>
                      <span className="text-zinc-400">(làm thay)</span>
                    </div>

                    <div className="text-xs text-zinc-300">
                      <span className="text-zinc-400">Lý do: </span>
                      {req.reason ? req.reason : <span className="italic text-zinc-500">Không ghi lý do</span>}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-pt-border/70 flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                    <span className="tabular-nums">Gửi lúc: {formatDateTimeShort(req.createdAt)}</span>
                    {req.status === 'pending' && (
                      <button
                        type="button"
                        disabled={cancellingId === req.id}
                        onClick={() => void handleCancel(req.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{cancellingId === req.id ? 'Đang hủy...' : 'Hủy yêu cầu'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

interface ShiftSwapAdminSectionProps {
  requests: ShiftSwapRequest[];
  onApproveSwap: (req: ShiftSwapRequest) => Promise<void>;
  onRejectSwap: (swapId: string) => Promise<void>;
  onOpenScheduleTab?: () => void;
}

export function ShiftSwapAdminSection({
  requests,
  onApproveSwap,
  onRejectSwap,
  onOpenScheduleTab,
}: ShiftSwapAdminSectionProps) {
  const [filter, setFilter] = useState<'all' | RecordStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  const visibleRequests = useMemo(() => {
    if (filter === 'all') return requests;
    return requests.filter((r) => r.status === filter);
  }, [requests, filter]);

  const handleApprove = async (req: ShiftSwapRequest) => {
    setBusyId(req.id);
    try {
      await onApproveSwap(req);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (swapId: string) => {
    setBusyId(swapId);
    try {
      await onRejectSwap(swapId);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-2xl bg-pt-card border border-pt-border overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-pt-border flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-pt-gold/5">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-pt-gold shrink-0" />
            <span>Quản Lý Yêu Cầu Đổi Ca / Làm Thay</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Khi bấm &ldquo;Duyệt đổi ca&rdquo;, hệ thống tự động thay tên người làm thay vào Bảng Phân Công Lịch Làm Việc Tuần và ghi chú đối chiếu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#101218] border border-pt-border">
            {(
              [
                { key: 'all', label: `Tất cả (${requests.length})` },
                { key: 'pending', label: `Chờ duyệt (${pendingCount})` },
                { key: 'approved', label: 'Đã duyệt' },
                { key: 'rejected', label: 'Từ chối' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab.key
                    ? 'bg-pt-gold text-pt-bg font-bold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {onOpenScheduleTab && (
            <button
              type="button"
              onClick={onOpenScheduleTab}
              className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-pt-elevated hover:bg-zinc-700 text-pt-gold border border-pt-border cursor-pointer whitespace-nowrap"
            >
              Xem Bảng Lịch Tuần
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#101218] border-b border-pt-border text-[11px] font-bold text-zinc-400">
              <th className="py-3.5 px-5">Thứ · Ngày/tháng</th>
              <th className="py-3.5 px-4">Khung ca</th>
              <th className="py-3.5 px-4">Người xin đổi → Làm thay</th>
              <th className="py-3.5 px-4">Lý do</th>
              <th className="py-3.5 px-4 whitespace-nowrap">Thời gian gửi</th>
              <th className="py-3.5 px-4">Trạng thái</th>
              <th className="py-3.5 px-5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-pt-border/60 text-xs">
            {visibleRequests.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-zinc-400">
                  Hiện chưa có yêu cầu đổi ca / làm thay nào phù hợp bộ lọc.
                </td>
              </tr>
            ) : (
              visibleRequests.map((req) => {
                const meta = SHIFT_META[req.shiftId];
                const isBusy = busyId === req.id;
                return (
                  <tr key={req.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-5 font-bold text-white tabular-nums whitespace-nowrap">
                      {formatWorkDateWeekdayFull(req.workDate)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-semibold text-zinc-100">{meta.label}</span>{' '}
                      <span className="font-mono text-zinc-400 tabular-nums">({meta.timeRange})</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="font-semibold text-zinc-200">{req.requesterName}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-pt-gold shrink-0" />
                        <span className="font-extrabold text-pt-gold">{req.substituteName}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-zinc-300 max-w-[240px]">
                      {req.reason ? (
                        <span>{req.reason}</span>
                      ) : (
                        <span className="italic text-zinc-500">Không ghi lý do</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-zinc-400 tabular-nums whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{formatDateTimeShort(req.createdAt)}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusTag status={req.status} />
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      {req.status === 'pending' ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleReject(req.id)}
                            className="min-h-[32px] px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Từ chối</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleApprove(req)}
                            className="min-h-[32px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isBusy ? 'Đang xử lý...' : 'Duyệt đổi ca'}</span>
                          </button>
                        </div>
                      ) : (
                        <span className="text-zinc-500">
                          {req.status === 'approved' ? 'Đã cập nhật lịch' : 'Giữ nguyên ca cũ'}
                        </span>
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
  );
}
