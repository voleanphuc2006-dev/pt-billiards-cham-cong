import { FormEvent, useState } from 'react';
import {
  ArrowRight,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { HOURLY_RATE_OPTIONS, HourlyRate, SyncStatus, UserRole } from '../types/attendance';
import { formatVnd } from '../utils/storage';
import { BrandMark } from './BrandMark';

interface AuthScreenProps {
  hasAdminAccount: boolean;
  syncStatus: SyncStatus;
  authNotice: string | null;
  isBusy: boolean;
  onRefreshLock: () => void;
  onLogin: (identifier: string, password: string) => Promise<void>;
  onRegister: (
    fullName: string,
    identifier: string,
    password: string,
    role: UserRole,
    hourlyRate?: HourlyRate
  ) => Promise<boolean>;
  onGoogleLogin: () => Promise<void>;
  onGoogleRegister: (
    fullName: string,
    role: UserRole,
    hourlyRate?: HourlyRate
  ) => Promise<void>;
}

export function AuthScreen({
  hasAdminAccount,
  syncStatus,
  authNotice,
  isBusy,
  onRefreshLock,
  onLogin,
  onRegister,
  onGoogleLogin,
  onGoogleRegister,
}: AuthScreenProps) {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [bgFailed, setBgFailed] = useState(false);

  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);

  const [regFullName, setRegFullName] = useState('');
  const [regIdentifier, setRegIdentifier] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);
  const [regRole, setRegRole] = useState<UserRole>('staff');
  const [regHourlyRate, setRegHourlyRate] = useState<HourlyRate | null>(null);
  const [rateError, setRateError] = useState(false);

  const effectiveRole: UserRole = hasAdminAccount ? 'staff' : regRole;

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onLogin(loginIdentifier, loginPassword);
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (effectiveRole === 'staff' && !regHourlyRate) {
      setRateError(true);
      return;
    }
    setRateError(false);
    const ok = await onRegister(
      regFullName,
      regIdentifier,
      regPassword,
      effectiveRole,
      effectiveRole === 'staff' ? (regHourlyRate ?? undefined) : undefined
    );
    if (ok) {
      setRegFullName('');
      setRegIdentifier('');
      setRegPassword('');
      setRegRole('staff');
      setRegHourlyRate(null);
    }
  };

  const handleGoogleRegisterClick = async () => {
    if (effectiveRole === 'staff' && !regHourlyRate) {
      setRateError(true);
      return;
    }
    setRateError(false);
    await onGoogleRegister(
      regFullName,
      effectiveRole,
      effectiveRole === 'staff' ? (regHourlyRate ?? undefined) : undefined
    );
  };

  return (
    <section className="relative min-h-screen w-full flex items-center justify-center px-4 py-8 bg-pt-bg overflow-hidden">
      {!bgFailed && (
        <img
          src="/assets/aistudio/image_ac2ae068.png"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none select-none"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#0b0c10]/80 via-[#0b0c10]/85 to-[#0b0c10] pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 18%, rgba(250, 204, 21, 0.14), transparent 55%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md rounded-3xl bg-[#14161d]/95 border border-pt-gold/25 shadow-2xl backdrop-blur-xl overflow-hidden">
        {/* Brand Header */}
        <div className="px-6 pt-7 pb-5 text-center border-b border-pt-border bg-black/30">
          <div className="flex justify-center mb-3.5">
            <BrandMark size="lg" />
          </div>
          <p className="text-[11px] font-bold tracking-[0.18em] text-pt-gold uppercase mb-1">
            Billards Phi Thuyền Club
          </p>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
            PT Billiards <span className="text-pt-gold">Chấm Công</span>
          </h1>
          <div className="mt-2 flex items-center justify-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                syncStatus === 'offline' ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {syncStatus === 'offline' ? (
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Cloud className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {syncStatus === 'offline'
                  ? 'Mất kết nối cơ sở dữ liệu'
                  : syncStatus === 'connecting'
                    ? 'Đang kết nối Firestore...'
                    : 'Đã kết nối Firestore'}
              </span>
            </span>
            <button
              type="button"
              onClick={onRefreshLock}
              title="Làm mới trạng thái hệ thống từ Firestore"
              className="p-1 rounded-md text-zinc-400 hover:text-pt-gold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* 2 Tabs */}
        <div className="px-6 pt-5">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0c0d12] border border-pt-border">
            <button
              type="button"
              onClick={() => setActiveTab('login')}
              className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'login'
                  ? 'bg-pt-gold text-pt-bg'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'register'
                  ? 'bg-pt-gold text-pt-bg'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Đăng ký tài khoản
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4">
          {authNotice && (
            <div className="p-3 rounded-xl text-xs leading-relaxed border border-amber-500/40 bg-amber-500/10 text-amber-200">
              {authNotice}
            </div>
          )}

          {activeTab === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Tên đăng nhập hoặc Gmail
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  required
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="Nhập tên đăng nhập hoặc Gmail"
                  className="w-full min-h-[44px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Mật khẩu
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showLoginPw ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    className="w-full min-h-[44px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl pl-3.5 pr-11 py-2.5 text-sm text-white placeholder:text-zinc-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPw((v) => !v)}
                    aria-label={showLoginPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-pt-gold cursor-pointer"
                  >
                    {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="w-full min-h-[44px] px-4 py-3 rounded-xl bg-pt-gold hover:bg-pt-gold-hover text-pt-bg text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-pt-gold/15 transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>{isBusy ? 'Đang kiểm tra dữ liệu...' : 'Đăng Nhập'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <div className="relative py-1 flex items-center justify-center">
                <div className="border-t border-pt-border w-full" />
                <span className="bg-[#14161d] px-3 text-[11px] font-medium text-zinc-500 uppercase shrink-0">
                  hoặc
                </span>
                <div className="border-t border-pt-border w-full" />
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={onGoogleLogin}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1e212b] hover:bg-[#262a37] text-zinc-100 border border-pt-border text-xs font-bold flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" className="shrink-0" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Tiếp tục với Gmail</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div
                className={`p-3 rounded-xl text-xs leading-relaxed border flex items-start gap-2 ${
                  hasAdminAccount
                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                    : 'border-pt-gold/35 bg-pt-gold/10 text-pt-gold'
                }`}
              >
                {hasAdminAccount ? (
                  <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>
                  {hasAdminAccount
                    ? 'Hệ thống chung đã có tài khoản Quản lý duy nhất — Tất cả thiết bị chỉ có thể đăng ký tài khoản Nhân viên.'
                    : 'Chưa có tài khoản Quản lý trên hệ thống — Bạn có thể chọn vai trò Quản lý (Admin) duy nhất khi đăng ký.'}
                </span>
              </div>

              <div>
                <label
                  htmlFor="reg-fullname"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Họ và tên nhân viên / quản lý
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  required
                  maxLength={100}
                  value={regFullName}
                  onChange={(e) => setRegFullName(e.target.value)}
                  placeholder="VD: Nguyễn Văn Minh"
                  className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-identifier"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Tên đăng nhập hoặc Gmail
                </label>
                <input
                  id="reg-identifier"
                  type="text"
                  required
                  maxLength={160}
                  value={regIdentifier}
                  onChange={(e) => setRegIdentifier(e.target.value)}
                  placeholder="VD: minhpt hoặc minh@gmail.com"
                  className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Tạo mật khẩu (tối thiểu 6 ký tự)
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showRegPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    className="w-full min-h-[42px] bg-[#0e1015] border border-[#2e3240] focus:border-pt-gold focus:outline-none rounded-xl pl-3.5 pr-11 py-2.5 text-sm text-white placeholder:text-zinc-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPw((v) => !v)}
                    aria-label={showRegPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-pt-gold cursor-pointer"
                  >
                    {showRegPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-zinc-300 mb-2">
                  Vai trò đăng ký
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label
                    className={`flex items-start gap-2.5 p-3 rounded-xl border transition-colors cursor-pointer ${
                      effectiveRole === 'staff'
                        ? 'border-pt-gold bg-pt-gold/10'
                        : 'border-pt-border bg-[#0e1015] hover:border-zinc-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="regRole"
                      value="staff"
                      checked={effectiveRole === 'staff'}
                      onChange={() => setRegRole('staff')}
                      className="mt-0.5 accent-[#facc15] shrink-0"
                    />
                    <div>
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>Nhân viên</span>
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">Chấm công &amp; tính lương</div>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 p-3 rounded-xl border transition-colors ${
                      hasAdminAccount
                        ? 'border-pt-border bg-[#121317] opacity-55 cursor-not-allowed'
                        : effectiveRole === 'admin'
                          ? 'border-pt-gold bg-pt-gold/10 cursor-pointer'
                          : 'border-pt-border bg-[#0e1015] hover:border-zinc-600 cursor-pointer'
                    }`}
                  >
                    <input
                      type="radio"
                      name="regRole"
                      value="admin"
                      disabled={hasAdminAccount}
                      checked={!hasAdminAccount && effectiveRole === 'admin'}
                      onChange={() => {
                        if (!hasAdminAccount) {
                          setRegRole('admin');
                          setRateError(false);
                        }
                      }}
                      className="mt-0.5 accent-[#facc15] shrink-0"
                    />
                    <div>
                      <div className="text-xs font-bold text-pt-gold flex items-center gap-1.5">
                        {hasAdminAccount ? (
                          <Lock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5 text-pt-gold shrink-0" />
                        )}
                        <span>Quản lý (Admin)</span>
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        {hasAdminAccount ? 'Đã khóa toàn hệ thống' : 'Duy nhất 1 TK'}
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {effectiveRole === 'staff' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-zinc-300">
                      Mức lương theo giờ <span className="text-pt-gold">*</span>
                    </span>
                    <span className="text-[11px] text-zinc-400">Bắt buộc chọn 1 mức</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {HOURLY_RATE_OPTIONS.map((rate) => {
                      const active = regHourlyRate === rate;
                      return (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => {
                            setRegHourlyRate(rate);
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
                      Vui lòng chọn mức lương theo giờ (16.000đ, 17.000đ, 18.000đ hoặc 20.000đ) cho nhân viên.
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full min-h-[44px] px-4 py-3 rounded-xl bg-pt-gold hover:bg-pt-gold-hover text-pt-bg text-sm font-extrabold transition-colors cursor-pointer disabled:opacity-60"
              >
                {isBusy ? 'Đang đăng ký...' : 'Đăng ký bằng Mật khẩu'}
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={handleGoogleRegisterClick}
                className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-[#1e212b] hover:bg-[#262a37] text-zinc-100 border border-pt-border text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>
                  Đăng ký nhanh bằng Gmail ({effectiveRole === 'admin' ? 'Quản lý' : 'Nhân viên'})
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
