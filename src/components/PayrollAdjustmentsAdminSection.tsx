import { FormEvent, useMemo, useState } from 'react';
import {
  BadgeDollarSign,
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  PAYROLL_ADJUSTMENT_META,
  PayrollAdjustment,
  PayrollAdjustmentType,
  RecordStatus,
  UserAccount,
} from '../types/attendance';
import { formatMonthLabel, formatVnDate, formatVnd, getTodayIsoDate } from '../utils/storage';
import { StatusTag } from './StatusTag';

interface PayrollAdjustmentsAdminSectionProps {
  staffAccounts: UserAccount[];
  adjustments: PayrollAdjustment[];
  onCreateAdjustment: (payload: {
    employeeId: string;
    type: PayrollAdjustmentType;
    effectiveDate: string;
    amountVnd: number;
    reason: string;
  }) => Promise<boolean>;
  onReviewAdjustment: (adjustmentId: string, decision: 'approved' | 'rejected') => Promise<void>;
  onEditAdjustment: (adjustment: PayrollAdjustment) => void;
  onDeleteAdjustment: (adjustment: PayrollAdjustment) => void;
}

const QUICK_AMOUNTS = [50000, 100000, 200000, 300000, 500000, 1000000];

export function PayrollAdjustmentsAdminSection({
  staffAccounts,
  adjustments,
  onCreateAdjustment,
  onReviewAdjustment,
  onEditAdjustment,
  onDeleteAdjustment,
}: PayrollAdjustmentsAdminSectionProps) {
  const [selectedEmpId, setSelectedEmpId] = useState<string>(() => staffAccounts[0]?.id || '');
  const [adjType, setAdjType] = useState<PayrollAdjustmentType>('bonus');
  const [effectiveDate, setEffectiveDate] = useState<string>(() => getTodayIsoDate());
  const [amountInput, setAmountInput] = useState<string>('200000');
  const [reason, setReason] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | PayrollAdjustmentType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | RecordStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const resolvedEmpId =
    selectedEmpId && staffAccounts.some((s) => s.id === selectedEmpId)
      ? selectedEmpId
      : staffAccounts[0]?.id || '';

  const pendingAdvances = useMemo(
    () => adjustments.filter((a) => a.status === 'pending'),
    [adjustments]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    adjustments.forEach((a) => {
      if (a.monthKey) set.add(a.monthKey);
    });
    return Array.from(set).sort().reverse();
  }, [adjustments]);

  const effectiveMonthFilter =
    monthFilter === 'all' || availableMonths.includes(monthFilter) ? monthFilter : 'all';

  const filteredAdjustments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return adjustments.filter((a) => {
      if (effectiveMonthFilter !== 'all' && a.monthKey !== effectiveMonthFilter) return false;
      if (typeFilter !== 'all' && a.type !== typeFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (
        q &&
        !a.employeeName.toLowerCase().includes(q) &&
        !a.reason.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [adjustments, effectiveMonthFilter, typeFilter, statusFilter, searchQuery]);

  const approvedPeriodTotals = useMemo(() => {
    return filteredAdjustments.reduce(
      (acc, item) => {
        if (item.status !== 'approved') return acc;
        if (item.type === 'bonus') acc.bonus += item.amountVnd;
        else if (item.type === 'penalty') acc.penalty += item.amountVnd;
        else if (item.type === 'advance') acc.advance += item.amountVnd;
        return acc;
      },
      { bonus: 0, penalty: 0, advance: 0 }
    );
  }, [filteredAdjustments]);

  const parsedAmount = Math.round(Number(amountInput.replace(/[^0-9]/g, '')) || 0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!resolvedEmpId) {
      setFormError('Vui lòng chọn nhân viên.');
      return;
    }
    if (!effectiveDate) {
      setFormError('Vui lòng chọn ngày phát sinh.');
      return;
    }
    if (parsedAmount <= 0 || parsedAmount > 100000000) {
      setFormError('Vui lòng nhập số tiền hợp lệ (từ 1.000đ trở lên).');
      return;
    }
    if (!reason.trim()) {
      setFormError('Vui lòng nhập ghi chú / lý do chi tiết để minh bạch khi đối chiếu.');
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      const ok = await onCreateAdjustment({
        employeeId: resolvedEmpId,
        type: adjType,
        effectiveDate,
        amountVnd: parsedAmount,
        reason: reason.trim(),
      });
      if (ok) {
        setReason('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Pending Staff Salary Advance Requests */}
      <section className="rounded-2xl bg-pt-card border border-pt-border overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-pt-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-pt-gold/5">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white">
              Yêu Cầu Xin Tạm Ứng Lương Từ Nhân Viên
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Khi Quản lý bấm Duyệt, số tiền tạm ứng được ghi nhận ngay vào tháng tương ứng và tự động trừ vào lương thực nhận.
            </p>
          </div>
          <span className="text-xs font-bold text-pt-gold tabular-nums shrink-0">
            {pendingAdvances.length} yêu cầu chờ duyệt
          </span>
        </div>

        <div className="p-5 sm:p-6">
          {pendingAdvances.length === 0 ? (
            <div className="text-center py-6 text-xs text-zinc-400">
              Hiện không có yêu cầu xin tạm ứng lương nào đang chờ duyệt.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {pendingAdvances.map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-xl bg-[#101218] border border-pt-gold/35 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-white truncate">
                          {req.employeeName}
                        </div>
                        <div className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                          Ngày nhận: {formatVnDate(req.effectiveDate)} ({formatMonthLabel(req.monthKey)})
                        </div>
                      </div>
                      <span className="font-mono text-sm font-extrabold text-amber-300 tabular-nums shrink-0">
                        -{formatVnd(req.amountVnd)}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-pt-border/70 text-xs text-zinc-300 leading-relaxed">
                      <span className="text-zinc-400">Lý do: </span>
                      {req.reason}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void onReviewAdjustment(req.id, 'rejected')}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    >
                      <X className="w-3.5 h-3.5 shrink-0" />
                      <span>Từ chối</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onReviewAdjustment(req.id, 'approved')}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    >
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Duyệt ứng lương</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 2. Create New Advance / Bonus / Penalty Entry */}
      <section className="rounded-2xl bg-pt-card border border-pt-border p-5 sm:p-6">
        <div className="flex items-start gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-pt-gold/15 border border-pt-gold/35 flex items-center justify-center shrink-0">
            <BadgeDollarSign className="w-5 h-5 text-pt-gold" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white">
              Tạo Khoản Tạm Ứng / Thưởng / Phạt Mới
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Chỉ Quản lý chính có quyền tạo các khoản này; dữ liệu cập nhật trực tiếp vào bảng lương tháng của nhân viên.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="adj-employee-select"
                className="block text-xs font-bold text-zinc-300 mb-1.5"
              >
                01. Chọn nhân viên
              </label>
              <select
                id="adj-employee-select"
                value={resolvedEmpId}
                onChange={(e) => setSelectedEmpId(e.target.value)}
                className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2 text-sm font-semibold text-white"
              >
                {staffAccounts.length === 0 ? (
                  <option value="">Chưa có nhân viên</option>
                ) : (
                  staffAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.fullName}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="adj-effective-date"
                className="block text-xs font-bold text-zinc-300 mb-1.5"
              >
                02. Ngày phát sinh (tính vào lương tháng tương ứng)
              </label>
              <input
                id="adj-effective-date"
                type="date"
                required
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2 text-sm text-white tabular-nums"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-bold text-zinc-300 mb-2">
              03. Chọn loại khoản mục
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(['advance', 'bonus', 'penalty'] as PayrollAdjustmentType[]).map((typeKey) => {
                const meta = PAYROLL_ADJUSTMENT_META[typeKey];
                const active = adjType === typeKey;
                return (
                  <button
                    key={typeKey}
                    type="button"
                    onClick={() => setAdjType(typeKey)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-pt-gold bg-pt-gold/10 shadow-[0_0_0_1px_rgba(250,204,21,0.3)]'
                        : 'border-pt-border bg-[#101218] hover:border-pt-gold/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-white">{meta.label}</span>
                      <span
                        className={`font-mono text-xs font-extrabold ${
                          typeKey === 'bonus'
                            ? 'text-emerald-400'
                            : typeKey === 'penalty'
                              ? 'text-rose-400'
                              : 'text-amber-300'
                        }`}
                      >
                        {meta.sign} VNĐ
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                      {meta.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="adj-amount-input" className="text-xs font-bold text-zinc-300">
                  04. Số tiền (VNĐ)
                </label>
                <span
                  className={`font-mono text-xs font-extrabold tabular-nums ${
                    adjType === 'bonus'
                      ? 'text-emerald-400'
                      : adjType === 'penalty'
                        ? 'text-rose-400'
                        : 'text-amber-300'
                  }`}
                >
                  {PAYROLL_ADJUSTMENT_META[adjType].sign}
                  {parsedAmount > 0 ? formatVnd(parsedAmount) : '0đ'}
                </span>
              </div>
              <input
                id="adj-amount-input"
                type="number"
                min={1000}
                max={100000000}
                step={1000}
                required
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="VD: 200000"
                className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2 font-mono text-sm font-bold text-white tabular-nums"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAmountInput(String(amt))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer tabular-nums ${
                      parsedAmount === amt
                        ? 'bg-pt-gold text-pt-bg border-pt-gold font-bold'
                        : 'bg-[#101218] text-zinc-300 border-pt-border hover:border-pt-gold/50'
                    }`}
                  >
                    {formatVnd(amt)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="adj-reason-input" className="block text-xs font-bold text-zinc-300 mb-1.5">
                05. Ghi chú / Lý do chi tiết <span className="text-pt-gold">*</span>
              </label>
              <textarea
                id="adj-reason-input"
                rows={3}
                required
                maxLength={300}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={
                  adjType === 'bonus'
                    ? 'VD: Thưởng trực lễ 30/4, doanh thu bàn cao, giữ khách tốt...'
                    : adjType === 'penalty'
                      ? 'VD: Đi trễ 30 phút không báo, làm hỏng cơ bida...'
                      : 'VD: Tạm ứng tiền lương đợt 1 giữa tháng...'
                }
                className="w-full bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 resize-none"
              />
            </div>
          </div>

          {formError && <p className="text-xs font-semibold text-rose-400">{formError}</p>}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="text-xs text-zinc-400 tabular-nums">
              Ghi nhận vào:{' '}
              <strong className="text-white">
                {effectiveDate ? formatMonthLabel(effectiveDate.slice(0, 7)) : '—'}
              </strong>{' '}
              · Trạng thái mặc định: <strong className="text-emerald-400">Áp dụng ngay</strong>
            </div>
            <button
              type="submit"
              disabled={isSubmitting || staffAccounts.length === 0}
              className="min-h-[42px] px-5 py-2.5 rounded-xl bg-pt-gold hover:bg-pt-gold-hover text-pt-bg text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>
                {isSubmitting
                  ? 'Đang lưu khoản mục...'
                  : `Ghi nhận ${PAYROLL_ADJUSTMENT_META[adjType].label}`}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* 3. Adjustment Ledger History by Month */}
      <section className="rounded-2xl bg-pt-card border border-pt-border overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-pt-border space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                Lịch Sử Tạm Ứng, Thưởng &amp; Phạt Theo Tháng
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Tra cứu chi tiết từng khoản mục, chỉnh sửa hoặc xóa nếu nhập nhầm.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm tên NV hoặc lý do..."
                  className="min-h-[36px] w-44 sm:w-52 bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl pl-8 pr-3 py-1 text-xs text-white placeholder:text-zinc-500"
                />
              </div>

              <select
                value={effectiveMonthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                aria-label="Lọc lịch sử điều chỉnh theo tháng"
                className="min-h-[36px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3 py-1 text-xs font-semibold text-white"
              >
                <option value="all">Tất cả tháng</option>
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatMonthLabel(ym)}
                  </option>
                ))}
              </select>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | PayrollAdjustmentType)}
                aria-label="Lọc theo loại khoản mục"
                className="min-h-[36px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3 py-1 text-xs font-semibold text-white"
              >
                <option value="all">Tất cả loại</option>
                <option value="advance">Tạm ứng lương</option>
                <option value="bonus">Thưởng</option>
                <option value="penalty">Phạt</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | RecordStatus)}
                aria-label="Lọc theo trạng thái"
                className="min-h-[36px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3 py-1 text-xs font-semibold text-white"
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="approved">Đã duyệt</option>
                <option value="pending">Chờ duyệt</option>
                <option value="rejected">Từ chối</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-[#101218] border border-pt-border flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-400">Tổng Thưởng (+) đã duyệt</span>
              <span className="font-mono text-sm font-extrabold text-emerald-400 tabular-nums">
                +{formatVnd(approvedPeriodTotals.bonus)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#101218] border border-pt-border flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-400">Tổng Phạt (-) đã duyệt</span>
              <span className="font-mono text-sm font-extrabold text-rose-400 tabular-nums">
                -{formatVnd(approvedPeriodTotals.penalty)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#101218] border border-pt-border flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-400">Đã Tạm Ứng (-) đã duyệt</span>
              <span className="font-mono text-sm font-extrabold text-amber-300 tabular-nums">
                -{formatVnd(approvedPeriodTotals.advance)}
              </span>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#101218] border-b border-pt-border text-[11px] font-bold text-zinc-400">
                <th className="py-3 px-5 whitespace-nowrap">Ngày</th>
                <th className="py-3 px-4">Nhân viên</th>
                <th className="py-3 px-4 whitespace-nowrap">Loại khoản</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Số tiền</th>
                <th className="py-3 px-4">Ghi chú / Lý do chi tiết</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-5 text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pt-border/60 text-xs">
              {filteredAdjustments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-zinc-400">
                    Chưa có khoản Tạm ứng, Thưởng hoặc Phạt nào phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredAdjustments.map((item) => {
                  const meta = PAYROLL_ADJUSTMENT_META[item.type];
                  return (
                    <tr key={item.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-5 font-semibold text-white tabular-nums whitespace-nowrap">
                        {formatVnDate(item.effectiveDate)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-zinc-100">{item.employeeName}</div>
                        <div className="text-[11px] text-zinc-400">
                          {item.source === 'staff_request' ? 'NV xin tạm ứng' : 'Quản lý nhập'}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                            item.type === 'bonus'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                              : item.type === 'penalty'
                                ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                          }`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-extrabold tabular-nums whitespace-nowrap ${
                          item.type === 'bonus'
                            ? 'text-emerald-400'
                            : item.type === 'penalty'
                              ? 'text-rose-400'
                              : 'text-amber-300'
                        }`}
                      >
                        {meta.sign}
                        {formatVnd(item.amountVnd)}
                      </td>
                      <td className="py-3 px-4 text-zinc-300 max-w-[280px]">
                        <div className="line-clamp-2">{item.reason}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusTag status={item.status} />
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {item.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void onReviewAdjustment(item.id, 'approved')}
                                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-semibold cursor-pointer"
                              >
                                Duyệt
                              </button>
                              <button
                                type="button"
                                onClick={() => void onReviewAdjustment(item.id, 'rejected')}
                                className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold cursor-pointer"
                              >
                                Từ chối
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditAdjustment(item)}
                            className="px-2.5 py-1 rounded-lg bg-pt-elevated hover:bg-zinc-700 text-zinc-200 border border-pt-border font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3 text-pt-gold" />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAdjustment(item)}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Xóa</span>
                          </button>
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
    </div>
  );
}
