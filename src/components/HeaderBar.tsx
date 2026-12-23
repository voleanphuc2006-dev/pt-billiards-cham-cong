import { Cloud, CloudOff, KeyRound, LogOut, RefreshCw } from 'lucide-react';
import { SyncStatus, UserAccount } from '../types/attendance';
import { BrandMark } from './BrandMark';

interface HeaderBarProps {
  user: UserAccount;
  syncStatus: SyncStatus;
  isRefreshing: boolean;
  onRefreshData: () => void;
  onOpenChangePassword: () => void;
  onLogout: () => void;
}

export function HeaderBar({
  user,
  syncStatus,
  isRefreshing,
  onRefreshData,
  onOpenChangePassword,
  onLogout,
}: HeaderBarProps) {
  const isScheduleManager = user.role === 'staff' && Boolean(user.canManageSchedule);
  const roleLabel =
    user.role === 'admin'
      ? 'Quản lý'
      : isScheduleManager
        ? 'Nhân viên · Quản lý phân ca, đổi ca làm'
        : 'Nhân viên';

  const syncLabel =
    syncStatus === 'offline'
      ? 'Mất kết nối DB'
      : syncStatus === 'syncing' || isRefreshing
        ? 'Đang đồng bộ...'
        : syncStatus === 'connecting'
          ? 'Đang kết nối...'
          : 'Đã kết nối Firestore';

  return (
    <header className="sticky top-0 z-30 bg-pt-surface/95 border-b border-pt-border backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark size="sm" />
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate">
              PT Billiards Chấm Công
            </h1>
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 truncate">
              <span className="hidden sm:inline">Billards Phi Thuyền Club</span>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span
                className={
                  user.role === 'admin' || isScheduleManager
                    ? 'text-pt-gold font-semibold'
                    : 'text-emerald-400 font-semibold'
                }
              >
                {roleLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  syncStatus === 'offline' ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {syncStatus === 'offline' ? (
                  <CloudOff className="w-3 h-3 shrink-0" />
                ) : (
                  <Cloud className="w-3 h-3 shrink-0" />
                )}
                <span>{syncLabel}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden lg:block text-right pr-1">
            <div className="text-xs font-bold text-white truncate max-w-[180px]">
              {user.fullName}
            </div>
            <div className="text-[11px] text-zinc-400 truncate max-w-[180px]">
              {user.email || `@${user.username}`}
            </div>
          </div>

          <button
            type="button"
            onClick={onRefreshData}
            disabled={isRefreshing}
            title="Làm mới dữ liệu trực tuyến từ Firestore"
            className="min-h-[38px] px-3 py-2 rounded-xl text-xs font-semibold bg-pt-card hover:bg-pt-elevated text-zinc-200 border border-pt-border flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-emerald-400 shrink-0 ${
                isRefreshing ? 'animate-spin' : ''
              }`}
            />
            <span className="hidden sm:inline">Làm mới</span>
          </button>

          {user.authProvider === 'password' && (
            <button
              type="button"
              onClick={onOpenChangePassword}
              className="min-h-[38px] px-3 py-2 rounded-xl text-xs font-semibold bg-pt-card hover:bg-pt-elevated text-zinc-200 border border-pt-border flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5 text-pt-gold shrink-0" />
              <span className="hidden md:inline">Đổi mật khẩu</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>
    </header>
  );
}
