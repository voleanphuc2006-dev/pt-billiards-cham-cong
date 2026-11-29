import { FormEvent, useEffect, useState } from 'react';
import { Check, Clock, Eye, EyeOff, KeyRound, Pencil, ShieldAlert, UserPlus, X } from 'lucide-react';
import {
  AttendanceEntryMode,
  HOURLY_RATE_OPTIONS,
  HourlyRate,
  LATE_NIGHT_PRESETS,
  OVERTIME_STEPS,
  QUARTER_HOUR_TIME_OPTIONS,
  RecordStatus,
  SHIFT_META,
  SHIFT_ORDER,
  ShiftId,
  ShiftRecord,
  UserAccount,
} from '../types/attendance';
import {
  calculateSalaryVnd,
  calculateTimeRangeDuration,
  formatCustomTimeRangeLabel,
  formatDurationLabel,
  formatVnDecimalHours,
  formatVnd,
  getTodayIsoDate,
  normalizeStaffHourlyRate,
} from '../utils/storage';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Đồng ý',
  destructive = false,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl bg-pt-card border border-pt-border p-6 shadow-2xl">
        <h3 className="text-lg font-bold text-white mb-2">{title}</h3>
        <p className="text-sm text-zinc-300 leading-relaxed mb-6">{message}</p>
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[40px] px-4 py-2 rounded-xl text-sm font-semibold bg-pt-elevated hover:bg-zinc-700 text-zinc-200 border border-pt-border transition-colors cursor-pointer whitespace-nowrap"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[40px] px-5 py-2 rounded-xl text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
              destructive
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-pt-gold hover:bg-pt-gold-hover text-pt-bg'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (oldPassword: string, newPassword: string) => Promise<boolean>;
}

export function ChangePasswordModal({ open, onClose, onSubmit }: ChangePasswordModalProps) {
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setOldPw('');
      setNewPw('');
      setConfirmPw('');
      setShowOld(false);
      setShowNew(false);
      setErrorMsg('');
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (newPw.length < 6) {
      setErrorMsg('Mật khẩu mới phải có tối thiểu 6 ký tự.');
      return;
    }
    if (newPw !== confirmPw) {
      setErrorMsg('Mật khẩu xác nhận không khớp.');
      return;
    }
    setSubmitting(true);
    try {
      const ok = await onSubmit(oldPw, newPw);
      if (ok) onClose();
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
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-pt-gold shrink-0" />
            <h3 className="text-lg font-bold text-white">Đổi Mật Khẩu</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-pt-elevated transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="pw-old-input" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Mật khẩu hiện tại
            </label>
            <div className="relative">
              <input
                id="pw-old-input"
                type={showOld ? 'text' : 'password'}
                required
                value={oldPw}
                onChange={(e) => {
                  setOldPw(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="Nhập mật khẩu hiện tại"
                className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl pl-3.5 pr-11 py-2.5 text-sm text-white placeholder:text-zinc-500"
              />
              <button
                type="button"
                onClick={() => setShowOld((v) => !v)}
                aria-label={showOld ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-pt-gold cursor-pointer"
              >
                {showOld ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="pw-new-input" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Mật khẩu mới
            </label>
            <div className="relative">
              <input
                id="pw-new-input"
                type={showNew ? 'text' : 'password'}
                required
                minLength={6}
                value={newPw}
                onChange={(e) => {
                  setNewPw(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="Tối thiểu 6 ký tự"
                className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl pl-3.5 pr-11 py-2.5 text-sm text-white placeholder:text-zinc-500"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label={showNew ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-pt-gold cursor-pointer"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="pw-confirm-input" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Xác nhận mật khẩu mới
            </label>
            <input
              id="pw-confirm-input"
              type={showNew ? 'text' : 'password'}
              required
              minLength={6}
              value={confirmPw}
              onChange={(e) => {
                setConfirmPw(e.target.value);
                setErrorMsg('');
              }}
              placeholder="Nhập lại mật khẩu mới"
              className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500"
            />
          </div>

          {errorMsg && <p className="text-xs font-medium text-rose-400">{errorMsg}</p>}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-xl text-sm font-semibold bg-pt-elevated hover:bg-zinc-700 text-zinc-300 border border-pt-border cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[40px] px-5 py-2 rounded-xl text-sm font-bold bg-pt-gold hover:bg-pt-gold-hover text-pt-bg cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Đang lưu...' : 'Cập nhật'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface NewGoogleStaffConfirmModalProps {
  open: boolean;
  email: string;
  suggestedName: string;
  hasAdmin: boolean;
  onCancelToRegister: () => Promise<void>;
  onConfirmStaff: (fullName: string, hourlyRate: HourlyRate) => Promise<void>;
}

export function NewGoogleStaffConfirmModal({
  open,
  email,
  suggestedName,
  hasAdmin,
  onCancelToRegister,
  onConfirmStaff,
}: NewGoogleStaffConfirmModalProps) {
  const [fullName, setFullName] = useState(suggestedName);
  const [hourlyRate, setHourlyRate] = useState<HourlyRate | null>(null);
  const [rateError, setRateError] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setFullName(suggestedName);
      setHourlyRate(null);
      setRateError(false);
      setSubmitting(false);
    }
  }, [open, suggestedName]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    if (!hourlyRate) {
      setRateError(true);
      return;
    }
    setRateError(false);
    setSubmitting(true);
    try {
      await onConfirmStaff(fullName.trim(), hourlyRate);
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
      <div className="w-full max-w-md rounded-2xl bg-pt-card border border-pt-gold/40 p-6 shadow-2xl">
        <div className="flex items-start gap-2.5 mb-3">
          <ShieldAlert className="w-5 h-5 text-pt-gold shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-bold text-white">
              {hasAdmin
                ? 'Hoàn tất hồ sơ Nhân viên mới'
                : 'Gmail chưa có tài khoản trên hệ thống'}
            </h3>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              {hasAdmin ? (
                <>
                  Vui lòng xác nhận họ tên và chọn <strong className="text-pt-gold">mức lương theo giờ</strong> để lưu hồ sơ nhân viên lên hệ thống chung.
                </>
              ) : (
                <>
                  Hệ thống hiện <strong className="text-pt-gold">chưa có tài khoản Quản lý</strong> nào. Nếu bạn là Quản lý, vui lòng quay lại tab <strong>"Đăng ký tài khoản"</strong>. Nếu bạn là Nhân viên, chọn mức lương và xác nhận bên dưới.
                </>
              )}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          <div className="text-xs text-zinc-400">
            Gmail: <span className="font-semibold text-white">{email}</span>
          </div>

          <div>
            <label htmlFor="google-staff-name" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Họ và tên Nhân viên
            </label>
            <input
              id="google-staff-name"
              type="text"
              required
              maxLength={100}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nhập họ tên của bạn"
              className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-zinc-300">
                Mức lương theo giờ <span className="text-pt-gold">*</span>
              </span>
              <span className="text-[11px] text-zinc-400">Bắt buộc chọn</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {HOURLY_RATE_OPTIONS.map((rate) => {
                const active = hourlyRate === rate;
                return (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => {
                      setHourlyRate(rate);
                      setRateError(false);
                    }}
                    className={`min-h-[44px] px-2 py-2 rounded-xl border text-center transition-colors cursor-pointer tabular-nums ${
                      active
                        ? 'border-pt-gold bg-pt-gold/15 text-pt-gold font-extrabold'
                        : rateError
                          ? 'border-rose-500/70 bg-[#0e1015] text-zinc-200 hover:border-pt-gold/60'
                          : 'border-pt-border bg-[#0e1015] text-zinc-200 hover:border-pt-gold/60'
                    }`}
                  >
                    <div className="text-xs font-bold">{formatVnd(rate)}</div>
                    <div className="text-[10px] text-zinc-400">/ 1 giờ</div>
                  </button>
                );
              })}
            </div>
            {rateError && (
              <p className="mt-1.5 text-[11px] font-medium text-rose-400">
                Vui lòng chọn mức lương theo giờ (16.000đ, 17.000đ, 18.000đ hoặc 20.000đ).
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancelToRegister}
              className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold bg-pt-elevated hover:bg-zinc-700 text-zinc-200 border border-pt-border cursor-pointer"
            >
              {hasAdmin ? 'Hủy đăng nhập' : 'Quay lại tab Đăng ký'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[40px] px-5 py-2 rounded-xl text-xs font-bold bg-pt-gold hover:bg-pt-gold-hover text-pt-bg cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Đang tạo...' : 'Tạo tài khoản Nhân viên'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface EditStaffModalProps {
  account: UserAccount | null;
  onClose: () => void;
  onSubmit: (
    uid: string,
    fullName: string,
    hourlyRate: HourlyRate,
    canManageSchedule: boolean,
    allowNightShift: boolean
  ) => Promise<boolean>;
}

export function EditStaffModal({ account, onClose, onSubmit }: EditStaffModalProps) {
  const [fullName, setFullName] = useState('');
  const [hourlyRate, setHourlyRate] = useState<HourlyRate>(16000);
  const [canManageSchedule, setCanManageSchedule] = useState(false);
  const [allowNightShift, setAllowNightShift] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (account) {
      setFullName(account.fullName);
      setHourlyRate(
        account.hourlyRate === 17000 ||
          account.hourlyRate === 18000 ||
          account.hourlyRate === 20000
          ? account.hourlyRate
          : 16000
      );
      setCanManageSchedule(Boolean(account.canManageSchedule));
      setAllowNightShift(Boolean(account.allowNightShift));
      setSubmitting(false);
    }
  }, [account]);

  if (!account) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = fullName.trim();
    if (!cleaned) return;
    setSubmitting(true);
    try {
      const ok = await onSubmit(
        account.id,
        cleaned,
        hourlyRate,
        canManageSchedule,
        allowNightShift
      );
      if (ok) onClose();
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
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <Pencil className="w-5 h-5 text-pt-gold shrink-0" />
            <h3 className="text-lg font-bold text-white">Chỉnh Sửa Hồ Sơ Nhân Viên</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-pt-elevated transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="edit-staff-name" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Họ và tên nhân viên
            </label>
            <input
              id="edit-staff-name"
              type="text"
              required
              maxLength={100}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-zinc-300 mb-2">
              Mức lương theo giờ
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {HOURLY_RATE_OPTIONS.map((rate) => {
                const active = hourlyRate === rate;
                return (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setHourlyRate(rate)}
                    className={`min-h-[46px] px-2 py-2 rounded-xl border text-center transition-colors cursor-pointer tabular-nums ${
                      active
                        ? 'border-pt-gold bg-pt-gold/15 text-pt-gold font-extrabold'
                        : 'border-pt-border bg-[#0e1015] text-zinc-200 hover:border-pt-gold/60'
                    }`}
                  >
                    <div className="text-xs font-bold">{formatVnd(rate)}</div>
                    <div className="text-[10px] text-zinc-400">/ 1 giờ</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-[#101218] border border-pt-border p-3.5 space-y-3">
            <div className="text-xs font-bold text-zinc-300">Quyền hạn bổ sung &amp; Ca đặc biệt</div>
            <label
              htmlFor="edit-staff-schedule-perm"
              className="flex items-start justify-between gap-3 cursor-pointer select-none"
            >
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-pt-gold">
                  Quản lý phân ca, đổi ca làm
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Cho phép xếp lịch làm việc tuần và duyệt / từ chối yêu cầu đổi ca thay Quản lý. Không xem được lương quán hay duyệt phiếu chấm công.
                </p>
              </div>
              <input
                id="edit-staff-schedule-perm"
                type="checkbox"
                checked={canManageSchedule}
                onChange={(e) => setCanManageSchedule(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#facc15] rounded border-zinc-600 cursor-pointer shrink-0"
              />
            </label>

            <div className="border-t border-pt-border/70 pt-3">
              <label
                htmlFor="edit-staff-night-perm"
                className="flex items-start justify-between gap-3 cursor-pointer select-none"
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-amber-300">
                    Được làm Ca khuya (20h-01h00)
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Cho phép nhân viên này chọn, đăng ký lịch tuần và chấm công Ca khuya (20:00 - 01:00, 5 giờ).
                  </p>
                </div>
                <input
                  id="edit-staff-night-perm"
                  type="checkbox"
                  checked={allowNightShift}
                  onChange={(e) => setAllowNightShift(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#facc15] rounded border-zinc-600 cursor-pointer shrink-0"
                />
              </label>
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
              disabled={submitting}
              className="min-h-[40px] px-5 py-2 rounded-xl text-sm font-bold bg-pt-gold hover:bg-pt-gold-hover text-pt-bg cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface CreateStaffModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    fullName: string;
    identifier: string;
    password: string;
    hourlyRate: HourlyRate;
  }) => Promise<boolean>;
}

export function CreateStaffModal({ open, onClose, onSubmit }: CreateStaffModalProps) {
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [hourlyRate, setHourlyRate] = useState<HourlyRate | null>(null);
  const [rateError, setRateError] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setFullName('');
      setIdentifier('');
      setPassword('');
      setShowPw(false);
      setHourlyRate(null);
      setRateError(false);
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!hourlyRate) {
      setRateError(true);
      return;
    }
    setRateError(false);
    setSubmitting(true);
    try {
      const ok = await onSubmit({
        fullName: fullName.trim(),
        identifier: identifier.trim(),
        password,
        hourlyRate,
      });
      if (ok) onClose();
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
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <UserPlus className="w-5 h-5 text-pt-gold shrink-0" />
            <h3 className="text-lg font-bold text-white">Thêm Nhân Viên Mới</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-pt-elevated transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-new-name" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Họ và tên nhân viên
            </label>
            <input
              id="admin-new-name"
              type="text"
              required
              maxLength={100}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="VD: Trần Hoàng Nam"
              className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500"
            />
          </div>

          <div>
            <label htmlFor="admin-new-id" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Tên đăng nhập hoặc Gmail
            </label>
            <input
              id="admin-new-id"
              type="text"
              required
              maxLength={160}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="VD: nampt hoặc nam@gmail.com"
              className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500"
            />
          </div>

          <div>
            <label htmlFor="admin-new-pw" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Mật khẩu đăng nhập (tối thiểu 6 ký tự)
            </label>
            <div className="relative">
              <input
                id="admin-new-pw"
                type={showPw ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl pl-3.5 pr-11 py-2.5 text-sm text-white placeholder:text-zinc-500"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-pt-gold cursor-pointer"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-zinc-300">
                Mức lương theo giờ <span className="text-pt-gold">*</span>
              </span>
              <span className="text-[11px] text-zinc-400">Bắt buộc chọn 1 mức</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {HOURLY_RATE_OPTIONS.map((rate) => {
                const active = hourlyRate === rate;
                return (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => {
                      setHourlyRate(rate);
                      setRateError(false);
                    }}
                    className={`min-h-[46px] px-2 py-2 rounded-xl border text-center transition-colors cursor-pointer tabular-nums ${
                      active
                        ? 'border-pt-gold bg-pt-gold/15 text-pt-gold font-extrabold'
                        : rateError
                          ? 'border-rose-500/70 bg-[#0e1015] text-zinc-200 hover:border-pt-gold/60'
                          : 'border-pt-border bg-[#0e1015] text-zinc-200 hover:border-pt-gold/60'
                    }`}
                  >
                    <div className="text-xs font-bold">{formatVnd(rate)}</div>
                    <div className="text-[10px] text-zinc-400">/ 1 giờ</div>
                  </button>
                );
              })}
            </div>
            {rateError && (
              <p className="mt-1.5 text-[11px] font-medium text-rose-400">
                Vui lòng chọn mức lương theo giờ (16.000đ, 17.000đ, 18.000đ hoặc 20.000đ).
              </p>
            )}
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
              disabled={submitting}
              className="min-h-[40px] px-5 py-2 rounded-xl text-sm font-bold bg-pt-gold hover:bg-pt-gold-hover text-pt-bg cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Đang tạo...' : 'Tạo nhân viên'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AdminShiftRecordModalProps {
  open: boolean;
  editingRecord: ShiftRecord | null;
  staffAccounts: UserAccount[];
  onClose: () => void;
  onSubmit: (payload: {
    recordId?: string;
    employeeId: string;
    workDate: string;
    entryMode: AttendanceEntryMode;
    shifts: ShiftId[];
    overtimeMinutes: number;
    startTime: string;
    endTime: string;
    note: string;
    status: RecordStatus;
  }) => Promise<boolean>;
}

export function AdminShiftRecordModal({
  open,
  editingRecord,
  staffAccounts,
  onClose,
  onSubmit,
}: AdminShiftRecordModalProps) {
  const [employeeId, setEmployeeId] = useState('');
  const [workDate, setWorkDate] = useState(() => getTodayIsoDate());
  const [entryMode, setEntryMode] = useState<AttendanceEntryMode>('custom_time');
  const [selectedShifts, setSelectedShifts] = useState<ShiftId[]>([]);
  const [overtimeMinutes, setOvertimeMinutes] = useState(0);
  const [startTime, setStartTime] = useState('19:00');
  const [endTime, setEndTime] = useState('00:30');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<RecordStatus>('approved');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingRecord) {
      setEmployeeId(editingRecord.employeeId);
      setWorkDate(editingRecord.workDate || getTodayIsoDate());
      const mode: AttendanceEntryMode =
        editingRecord.entryMode === 'custom_time' ? 'custom_time' : 'standard';
      setEntryMode(mode);
      setSelectedShifts(editingRecord.shifts || []);
      setOvertimeMinutes(Number(editingRecord.overtimeMinutes) || 0);
      setStartTime(editingRecord.startTime || '19:00');
      setEndTime(editingRecord.endTime || '00:30');
      setNote(editingRecord.note || '');
      setStatus(editingRecord.status || 'approved');
    } else {
      setEmployeeId(staffAccounts[0]?.id || '');
      setWorkDate(getTodayIsoDate());
      setEntryMode('custom_time');
      setSelectedShifts([]);
      setOvertimeMinutes(0);
      setStartTime('19:00');
      setEndTime('00:30');
      setNote('');
      setStatus('approved');
    }
    setErrorMsg('');
    setSubmitting(false);
  }, [open, editingRecord, staffAccounts]);

  if (!open) return null;

  const customDuration = calculateTimeRangeDuration(startTime, endTime);
  const standardTotalMinutes = selectedShifts.length * 5 * 60 + overtimeMinutes;
  const previewTotalMinutes =
    entryMode === 'custom_time' ? customDuration.totalMinutes : standardTotalMinutes;

  const selectedEmployee = staffAccounts.find((s) => s.id === employeeId);
  const previewRate = selectedEmployee ? normalizeStaffHourlyRate(selectedEmployee.hourlyRate) : 16000;
  const previewPay = calculateSalaryVnd(previewTotalMinutes, previewRate);

  const toggleShift = (id: ShiftId) => {
    setSelectedShifts((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingRecord && !employeeId) {
      setErrorMsg('Vui lòng chọn nhân viên.');
      return;
    }
    if (!workDate) {
      setErrorMsg('Vui lòng chọn ngày bắt đầu làm việc.');
      return;
    }
    if (entryMode === 'standard' && standardTotalMinutes <= 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 ca làm hoặc thời gian làm thêm.');
      return;
    }
    setErrorMsg('');
    setSubmitting(true);
    try {
      const ok = await onSubmit({
        recordId: editingRecord?.id,
        employeeId,
        workDate,
        entryMode,
        shifts: entryMode === 'standard' ? selectedShifts : [],
        overtimeMinutes: entryMode === 'standard' ? overtimeMinutes : 0,
        startTime,
        endTime,
        note: note.trim(),
        status: editingRecord ? status : status === 'rejected' ? 'pending' : status,
      });
      if (ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-2xl bg-pt-card border border-pt-border p-5 sm:p-6 shadow-2xl my-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-pt-gold shrink-0" />
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">
                {editingRecord
                  ? 'Chỉnh Sửa Phiếu Chấm Công'
                  : 'Thêm Phiếu Chấm Công Điều Chỉnh'}
              </h3>
              <p className="text-xs text-zinc-400">
                Hỗ trợ ca làm khuya qua 00:00 để chốt giờ &amp; đối soát cuối tháng.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-pt-elevated transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Employee & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="admin-shift-emp"
                className="block text-xs font-semibold text-zinc-300 mb-1.5"
              >
                Nhân viên
              </label>
              {editingRecord ? (
                <div className="min-h-[42px] bg-[#0e1015] border border-pt-border rounded-xl px-3.5 py-2.5 text-sm font-bold text-white flex items-center">
                  {editingRecord.employeeName}
                </div>
              ) : (
                <select
                  id="admin-shift-emp"
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3 py-2 text-sm font-semibold text-white"
                >
                  {staffAccounts.length === 0 ? (
                    <option value="">Chưa có nhân viên</option>
                  ) : (
                    staffAccounts.map((staff) => (
                      <option key={staff.id} value={staff.id}>
                        {staff.fullName} ({formatVnd(normalizeStaffHourlyRate(staff.hourlyRate))}/h)
                      </option>
                    ))
                  )}
                </select>
              )}
            </div>

            <div>
              <label
                htmlFor="admin-shift-date"
                className="block text-xs font-semibold text-zinc-300 mb-1.5"
              >
                Ngày bắt đầu làm việc
              </label>
              <input
                id="admin-shift-date"
                type="date"
                required
                value={workDate}
                onChange={(e) => setWorkDate(e.target.value)}
                className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3 py-2 text-sm text-white tabular-nums"
              />
            </div>
          </div>

          {/* Entry Mode Switcher */}
          <div>
            <span className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Hình thức chấm công
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0e1015] border border-pt-border">
              <button
                type="button"
                onClick={() => {
                  setEntryMode('custom_time');
                  setErrorMsg('');
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  entryMode === 'custom_time'
                    ? 'bg-pt-gold text-pt-bg'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                Giờ thực tế (qua 0h)
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntryMode('standard');
                  setErrorMsg('');
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  entryMode === 'standard'
                    ? 'bg-pt-gold text-pt-bg'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                Theo ca cố định + OT
              </button>
            </div>
          </div>

          {entryMode === 'custom_time' ? (
            <div className="space-y-3 rounded-xl bg-[#101218] border border-pt-border p-3.5">
              <div>
                <div className="text-[11px] font-bold text-pt-gold mb-2">
                  Chọn nhanh khung giờ làm khuya (qua 00:00)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {LATE_NIGHT_PRESETS.map((preset) => {
                    const active = startTime === preset.startTime && endTime === preset.endTime;
                    const dur = calculateTimeRangeDuration(preset.startTime, preset.endTime);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setStartTime(preset.startTime);
                          setEndTime(preset.endTime);
                          setErrorMsg('');
                        }}
                        className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer tabular-nums ${
                          active
                            ? 'border-pt-gold bg-pt-gold/15 text-pt-gold font-bold'
                            : 'border-pt-border bg-[#0e1015] text-zinc-200 hover:border-pt-gold/50'
                        }`}
                      >
                        <div className="font-mono text-xs font-bold">{preset.label}</div>
                        <div className="text-[10px] text-zinc-400">
                          {formatVnDecimalHours(dur.totalMinutes)} giờ
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label
                    htmlFor="admin-start-time"
                    className="block text-[11px] font-semibold text-zinc-300 mb-1"
                  >
                    Giờ bắt đầu
                  </label>
                  <select
                    id="admin-start-time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full min-h-[40px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3 py-1.5 font-mono text-xs font-bold text-white tabular-nums"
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
                    htmlFor="admin-end-time"
                    className="block text-[11px] font-semibold text-zinc-300 mb-1"
                  >
                    Giờ kết thúc
                  </label>
                  <select
                    id="admin-end-time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full min-h-[40px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3 py-1.5 font-mono text-xs font-bold text-white tabular-nums"
                  >
                    {QUARTER_HOUR_TIME_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl bg-[#101218] border border-pt-border p-3.5">
              <div>
                <span className="block text-[11px] font-bold text-zinc-300 mb-2">
                  Ca làm việc chính (5 giờ / ca)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {SHIFT_ORDER.map((shiftId) => {
                    const meta = SHIFT_META[shiftId];
                    const active = selectedShifts.includes(shiftId);
                    return (
                      <button
                        key={shiftId}
                        type="button"
                        onClick={() => toggleShift(shiftId)}
                        className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-pt-gold bg-pt-gold/15 text-white'
                            : 'border-pt-border bg-[#0e1015] text-zinc-300 hover:border-pt-gold/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold">{meta.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-pt-gold shrink-0" />}
                        </div>
                        <div className="font-mono text-[10px] text-zinc-400 mt-0.5 tabular-nums">
                          {meta.timeRange}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-ot-select"
                  className="block text-[11px] font-semibold text-zinc-300 mb-1"
                >
                  Làm thêm ngoài ca (phút)
                </label>
                <select
                  id="admin-ot-select"
                  value={overtimeMinutes}
                  onChange={(e) => setOvertimeMinutes(Number(e.target.value) || 0)}
                  className="w-full min-h-[40px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3 py-1.5 text-xs font-semibold text-white tabular-nums"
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
            </div>
          )}

          {/* Live Calculated Preview */}
          <div className="p-3.5 rounded-xl bg-pt-gold/10 border border-pt-gold/30 flex items-center justify-between gap-3">
            <div className="text-xs text-zinc-200 tabular-nums">
              {entryMode === 'custom_time' ? (
                <span className="font-mono font-bold text-white">
                  {formatCustomTimeRangeLabel(startTime, endTime, customDuration.crossesMidnight)}
                </span>
              ) : (
                <span>
                  {selectedShifts.length * 5}h ca + {formatDurationLabel(overtimeMinutes)} OT
                </span>
              )}
              <div className="text-[11px] text-zinc-400 mt-0.5">
                {formatDurationLabel(previewTotalMinutes)} · {formatVnd(previewRate)}/h
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-mono text-sm font-extrabold text-pt-gold tabular-nums">
                {formatVnDecimalHours(previewTotalMinutes)} giờ
              </div>
              <div className="font-mono text-xs font-bold text-emerald-400 tabular-nums">
                {formatVnd(previewPay)}
              </div>
            </div>
          </div>

          {/* Note & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="admin-shift-note"
                className="block text-xs font-semibold text-zinc-300 mb-1.5"
              >
                Ghi chú / Lý do điều chỉnh
              </label>
              <input
                id="admin-shift-note"
                type="text"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Làm khuya khóa quán 00h30..."
                className="w-full min-h-[40px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-500"
              />
            </div>

            <div>
              <label
                htmlFor="admin-shift-status"
                className="block text-xs font-semibold text-zinc-300 mb-1.5"
              >
                Trạng thái phiếu
              </label>
              <select
                id="admin-shift-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as RecordStatus)}
                className="w-full min-h-[40px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3 py-2 text-xs font-semibold text-white"
              >
                <option value="approved">Đã duyệt (tính vào lương)</option>
                <option value="pending">Chờ duyệt</option>
                {editingRecord && <option value="rejected">Từ chối</option>}
              </select>
            </div>
          </div>

          {errorMsg && <p className="text-xs font-medium text-rose-400">{errorMsg}</p>}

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
              disabled={submitting || (!editingRecord && staffAccounts.length === 0)}
              className="min-h-[40px] px-5 py-2 rounded-xl text-sm font-bold bg-pt-gold hover:bg-pt-gold-hover text-pt-bg cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? 'Đang lưu...'
                : editingRecord
                  ? 'Lưu điều chỉnh'
                  : 'Tạo phiếu chấm công'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
