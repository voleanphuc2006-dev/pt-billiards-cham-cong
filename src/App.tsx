import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthScreen } from './components/AuthScreen';
import { HeaderBar } from './components/HeaderBar';
import {
  AdminShiftRecordModal,
  ChangePasswordModal,
  CleanupMonthRecordsModal,
  ConfirmModal,
  CreateStaffModal,
  EditPayrollAdjustmentModal,
  EditStaffModal,
  NewGoogleStaffConfirmModal,
  StaffAdvanceRequestModal,
} from './components/Modals';
import { StaffDashboard } from './components/StaffDashboard';
import { ToastStack } from './components/ToastStack';
import { auth, testConnection } from './firebase';
import {
  adminCreatePayrollAdjustmentCloud,
  adminCreateShiftRecordCloud,
  adminCreateStaffAccountCloud,
  adminReviewPayrollAdjustmentCloud,
  adminToggleNightShiftPermissionCloud,
  adminToggleSchedulePermissionCloud,
  adminUpdatePayrollAdjustmentCloud,
  adminUpdateShiftRecordCloud,
  adminUpdateStaffProfileCloud,
  approveAllPendingRegistrationsCloud,
  approveAllPendingShiftsCloud,
  approveShiftRegistrationCloud,
  approveShiftSwapRequestCloud,
  autoCleanupOldShiftRecordsCloud,
  cancelPendingShiftCloud,
  cancelShiftSwapRequestCloud,
  cancelStaffRegistrationsCloud,
  changeOwnPasswordCloud,
  confirmCreateNewGoogleStaffCloud,
  createShiftRecordCloud,
  createShiftSwapRequestCloud,
  deletePayrollAdjustmentCloud,
  deleteShiftRecordsByMonthCloud,
  deleteShiftRegistrationCloud,
  deleteStaffMemberCloud,
  fetchAdminLockFromServer,
  fetchUserProfile,
  loginWithGoogleCloud,
  loginWithPasswordCloud,
  logoutCloud,
  previewMonthShiftRecordsCleanupCloud,
  refreshCloudData,
  registerWithGoogleCloud,
  registerWithPasswordCloud,
  rejectShiftRegistrationCloud,
  rejectShiftSwapRequestCloud,
  removeWeeklyAssignmentCloud,
  reviewShiftRecordCloud,
  saveStaffWeekRegistrationsCloud,
  saveWeeklyCellAssignmentsCloud,
  sendPasswordResetForStaffCloud,
  staffRequestSalaryAdvanceCloud,
  subscribeAdminAccounts,
  subscribeAdminAllWeeklyAssignments,
  subscribeAdminLock,
  subscribeAdminShiftRecords,
  subscribeAllPayrollAdjustments,
  subscribeAllShiftRegistrations,
  subscribeAllShiftSwapRequests,
  subscribeClubPendingSwapRequests,
  subscribeCustomTimeShiftRecords,
  subscribeMyPayrollAdjustments,
  subscribeMyShiftSwapRequests,
  subscribeMyWeeklyAssignments,
  subscribeStaffDirectory,
  subscribeStaffRecords,
  subscribeStaffShiftRegistrations,
  subscribeWeeklyAssignments,
  updateOwnDisplayNameCloud,
} from './services/cloudAttendance';
import {
  AttendanceEntryMode,
  EmployeeSummary,
  HourlyRate,
  PAYROLL_ADJUSTMENT_META,
  PayrollAdjustment,
  PayrollAdjustmentType,
  RecordStatus,
  RegistrationStatus,
  SHIFT_META,
  ShiftId,
  ShiftRecord,
  ShiftRegistration,
  ShiftSwapRequest,
  SyncStatus,
  ToastItem,
  ToastType,
  UserAccount,
  UserRole,
  WeeklyAssignment,
} from './types/attendance';
import { getLockedShiftsForDate } from './utils/attendanceAnomalies';
import { exportPayrollExcelWorkbook } from './utils/excelExport';
import { getMondayIsoDate } from './utils/schedule';
import {
  clearCloudCache,
  formatMonthLabel,
  formatVnDate,
  formatPayrollClipboardText,
  formatVnd,
  getCurrentMonthKey,
  loadCloudCache,
  saveCloudCache,
} from './utils/storage';

interface ConfirmState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  destructive: boolean;
  onConfirm: () => void;
}

interface StaffConfirmModalState {
  open: boolean;
  email: string;
  suggestedName: string;
  hasAdmin: boolean;
}

function parseFirebaseAuthError(err: unknown): {
  toast: string;
  notice?: string;
} {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : String(err);

  if (msg === 'CLOUD_UNAVAILABLE') {
    return {
      toast: 'Không kết nối được cơ sở dữ liệu Firestore. Vui lòng kiểm tra mạng.',
      notice:
        'Mất kết nối tới cơ sở dữ liệu trực tuyến Firestore. Hệ thống tạm dừng đăng nhập/tạo tài khoản để đảm bảo đồng bộ đúng vai trò.',
    };
  }
  if (msg === 'ADMIN_ALREADY_EXISTS') {
    return {
      toast: 'Hệ thống đã có tài khoản Quản lý duy nhất, không thể tạo thêm Quản lý khác!',
    };
  }
  if (msg === 'MISSING_HOURLY_RATE') {
    return {
      toast: 'Vui lòng chọn mức lương theo giờ (16.000đ, 17.000đ, 18.000đ hoặc 20.000đ) cho nhân viên.',
    };
  }
  if (msg === 'EXISTING_EMAIL_DIFFERENT_AUTH') {
    return {
      toast: 'Gmail này đã được đăng ký bằng mật khẩu trên hệ thống!',
      notice:
        'Gmail này đã tồn tại trên cơ sở dữ liệu với phương thức đăng nhập bằng Mật khẩu. Vui lòng nhập Gmail và Mật khẩu ở form phía trên để vào đúng tài khoản và vai trò của bạn.',
    };
  }
  if (msg === 'ACCOUNT_DELETED_BY_ADMIN') {
    return {
      toast: 'Tài khoản nhân viên này đã bị Quản lý xóa khỏi hệ thống.',
    };
  }
  if (code === 'auth/operation-not-allowed') {
    return {
      toast: 'Đăng nhập bằng mật khẩu chưa được bật trong Firebase Console.',
      notice:
        'Phương thức Email/Password chưa được bật trên Firebase Console của dự án. Bạn có thể bấm "Tiếp tục với Gmail" (hoặc "Đăng ký nhanh bằng Gmail") để sử dụng ngay, hoặc bật Email/Password trong Firebase Console → Authentication → Sign-in method.',
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      toast: 'Tên đăng nhập hoặc Gmail này đã được đăng ký trước đó.',
      notice:
        'Email/Tên đăng nhập này đã có tài khoản trên hệ thống. Vui lòng chuyển sang tab "Đăng nhập" (hoặc bấm "Tiếp tục với Gmail" nếu bạn từng đăng ký bằng Google).',
    };
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return {
      toast: 'Sai tên đăng nhập/Gmail hoặc mật khẩu.',
      notice:
        'Nếu tài khoản này được tạo qua nút Google / Gmail, vui lòng bấm nút "Tiếp tục với Gmail" bên dưới.',
    };
  }
  if (code === 'auth/weak-password') {
    return { toast: 'Mật khẩu quá yếu, vui lòng nhập tối thiểu 6 ký tự.' };
  }
  if (code === 'auth/popup-closed-by-user') {
    return { toast: 'Bạn đã đóng cửa sổ đăng nhập Google.' };
  }
  if (code === 'auth/network-request-failed') {
    return { toast: 'Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.' };
  }
  return { toast: 'Không thể hoàn tất thao tác. Vui lòng thử lại.' };
}

export default function App() {
  const initialCache = loadCloudCache();

  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [accounts, setAccounts] = useState<UserAccount[]>(initialCache.accounts);
  const [records, setRecords] = useState<ShiftRecord[]>(initialCache.records);
  const [activeWeekStart, setActiveWeekStart] = useState<string>(() => getMondayIsoDate());
  const [weeklyAssignments, setWeeklyAssignments] = useState<WeeklyAssignment[]>([]);
  const [allClubWeeklyAssignments, setAllClubWeeklyAssignments] = useState<WeeklyAssignment[]>([]);
  const [myWeeklyAssignments, setMyWeeklyAssignments] = useState<WeeklyAssignment[]>([]);
  const [customTimeRecords, setCustomTimeRecords] = useState<ShiftRecord[]>([]);
  const [shiftRegistrations, setShiftRegistrations] = useState<ShiftRegistration[]>([]);
  const [staffDirectory, setStaffDirectory] = useState<UserAccount[]>([]);
  const [pendingClubSwapRequests, setPendingClubSwapRequests] = useState<ShiftSwapRequest[]>([]);
  const [mySwapRequests, setMySwapRequests] = useState<ShiftSwapRequest[]>([]);
  const [allSwapRequests, setAllSwapRequests] = useState<ShiftSwapRequest[]>([]);
  const [payrollAdjustments, setPayrollAdjustments] = useState<PayrollAdjustment[]>([]);
  const [hasAdminAccount, setHasAdminAccount] = useState<boolean>(initialCache.hasAdmin);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [createStaffModalOpen, setCreateStaffModalOpen] = useState(false);
  const [editingStaffAccount, setEditingStaffAccount] = useState<UserAccount | null>(null);
  const [createShiftModalOpen, setCreateShiftModalOpen] = useState(false);
  const [editingShiftRecord, setEditingShiftRecord] = useState<ShiftRecord | null>(null);
  const [advanceModalOpen, setAdvanceModalOpen] = useState(false);
  const [editingAdjustment, setEditingAdjustment] = useState<PayrollAdjustment | null>(null);
  const [adminMonthScope, setAdminMonthScope] = useState<string>(() => getCurrentMonthKey());
  const [cleanupMonthModalOpen, setCleanupMonthModalOpen] = useState(false);
  const [staffConfirmModal, setStaffConfirmModal] = useState<StaffConfirmModalState>({
    open: false,
    email: '',
    suggestedName: '',
    hasAdmin: false,
  });

  const [confirmState, setConfirmState] = useState<ConfirmState>({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Đồng ý',
    destructive: false,
    onConfirm: () => {},
  });

  const isAuthFlowActiveRef = useRef(false);
  const autoCleanedAdminUidRef = useRef<string | null>(null);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    void testConnection().then((ok) => {
      setSyncStatus(ok && navigator.onLine ? 'online' : 'offline');
    });

    const onOnline = () => setSyncStatus('online');
    const onOffline = () => setSyncStatus('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    const unsub = subscribeAdminLock(
      (locked) => {
        setHasAdminAccount(locked);
        saveCloudCache({ hasAdmin: locked });
        setSyncStatus(navigator.onLine ? 'online' : 'offline');
      },
      () => setSyncStatus('offline')
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (isAuthFlowActiveRef.current) {
        return;
      }

      if (!fbUser) {
        setCurrentUser(null);
        setAuthReady(true);
        return;
      }

      try {
        const profile = await fetchUserProfile(fbUser.uid);
        if (profile) {
          setCurrentUser(profile);
          saveCloudCache({ profile });
        } else {
          setCurrentUser(null);
        }
      } catch {
        setSyncStatus('offline');
        setCurrentUser(null);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!currentUser) return;

    if (currentUser.role === 'admin') {
      return subscribeAdminAccounts(
        (nextAccounts) => {
          setAccounts(nextAccounts);
          saveCloudCache({ accounts: nextAccounts });
        },
        () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
      );
    }

    const unsub = subscribeStaffRecords(
      currentUser.id,
      (nextRecords) => {
        setRecords(nextRecords);
        saveCloudCache({ records: nextRecords });
      },
      (updatedProfile) => {
        if (!updatedProfile) {
          void logoutCloud();
          setCurrentUser(null);
          clearCloudCache();
          showToast('Tài khoản nhân viên của bạn đã được Quản lý gỡ khỏi hệ thống.', 'warning');
          return;
        }
        setCurrentUser(updatedProfile);
        saveCloudCache({ profile: updatedProfile });
      },
      () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
    );
    return () => unsub();
  }, [currentUser?.id, currentUser?.role, showToast]);

  // Scoped Real-time Shift Records for Admin (defaults to current month + pending to save Firestore reads)
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'admin') return;
    return subscribeAdminShiftRecords(
      adminMonthScope,
      (nextRecords) => {
        setRecords(nextRecords);
        saveCloudCache({ records: nextRecords });
      },
      () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
    );
  }, [currentUser?.id, currentUser?.role, adminMonthScope]);

  // Full Weekly Assignments for Admin anomaly detection ("TÊN LẠ" / "CHẤM DƯ") across all dates
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'admin') {
      setAllClubWeeklyAssignments([]);
      return;
    }
    return subscribeAdminAllWeeklyAssignments(
      (list) => setAllClubWeeklyAssignments(list),
      () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
    );
  }, [currentUser?.id, currentUser?.role]);

  // Safe Auto-Cleanup (> 60 days old, strictly preserving current & previous month) once per Admin session
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'admin') {
      autoCleanedAdminUidRef.current = null;
      return;
    }
    if (autoCleanedAdminUidRef.current === currentUser.id) return;
    autoCleanedAdminUidRef.current = currentUser.id;

    void autoCleanupOldShiftRecordsCloud()
      .then((res) => {
        if (res.deletedCount > 0) {
          showToast(
            `Đã tự động dọn ${res.deletedCount} phiếu chấm công cũ hơn 60 ngày.`,
            'info'
          );
        }
      })
      .catch(() => {
        // Non-blocking background cleanup
      });
  }, [currentUser?.id, currentUser?.role, showToast]);

  // Real-time Personal Weekly Schedule (across all dates) & Custom-Time Review Listener
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'staff') {
      setMyWeeklyAssignments([]);
      setCustomTimeRecords([]);
      return;
    }

    const unsubMyAssignments = subscribeMyWeeklyAssignments(
      currentUser.id,
      (list) => setMyWeeklyAssignments(list),
      () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
    );

    const unsubCustomReview = currentUser.canManageSchedule
      ? subscribeCustomTimeShiftRecords(
          (list) => setCustomTimeRecords(list),
          () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
        )
      : undefined;

    if (!currentUser.canManageSchedule) {
      setCustomTimeRecords([]);
    }

    return () => {
      unsubMyAssignments();
      if (unsubCustomReview) unsubCustomReview();
    };
  }, [currentUser?.id, currentUser?.role, currentUser?.canManageSchedule]);

  // Real-time Payroll Adjustments Listener (Admin sees all; Staff sees ONLY their own)
  useEffect(() => {
    if (!currentUser) {
      setPayrollAdjustments([]);
      return;
    }

    if (currentUser.role === 'admin') {
      return subscribeAllPayrollAdjustments(
        (items) => setPayrollAdjustments(items),
        () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
      );
    }

    return subscribeMyPayrollAdjustments(
      currentUser.id,
      (items) => setPayrollAdjustments(items),
      () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
    );
  }, [currentUser?.id, currentUser?.role]);

  // Real-time Weekly Schedule & Shift Registration Listeners
  useEffect(() => {
    if (!currentUser) {
      setWeeklyAssignments([]);
      setShiftRegistrations([]);
      return;
    }

    const canManage = currentUser.role === 'admin' || Boolean(currentUser.canManageSchedule);

    const unsubAssignments = subscribeWeeklyAssignments(
      activeWeekStart,
      (list) => setWeeklyAssignments(list),
      () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
    );

    let initializedRegs = false;
    let prevMyStatuses = new Map<string, RegistrationStatus>();

    const handleRegSnapshot = (list: ShiftRegistration[]) => {
      if (currentUser.role === 'staff') {
        const nextMyStatuses = new Map<string, RegistrationStatus>();
        list.forEach((r) => {
          if (r.employeeId !== currentUser.id) return;
          nextMyStatuses.set(r.id, r.status);
          if (initializedRegs) {
            const prevStatus = prevMyStatuses.get(r.id);
            if (prevStatus === 'pending' && r.status === 'rejected') {
              showToast(
                `Yêu cầu ${SHIFT_META[r.shiftId].label} ngày ${formatVnDate(r.workDate)} đã bị từ chối. Ngày đó đã mở khóa để bạn chọn ca khác.`,
                'warning'
              );
            } else if (prevStatus === 'pending' && r.status === 'scheduled') {
              showToast(
                `Đăng ký ${SHIFT_META[r.shiftId].label} ngày ${formatVnDate(r.workDate)} đã được duyệt vào lịch làm!`,
                'success'
              );
            }
          }
        });
        prevMyStatuses = nextMyStatuses;
        initializedRegs = true;
      }
      setShiftRegistrations(list);
    };

    const unsubRegs = canManage
      ? subscribeAllShiftRegistrations(
          activeWeekStart,
          handleRegSnapshot,
          () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
        )
      : subscribeStaffShiftRegistrations(
          currentUser.id,
          activeWeekStart,
          handleRegSnapshot,
          () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
        );

    return () => {
      unsubAssignments();
      unsubRegs();
    };
  }, [currentUser?.id, currentUser?.role, currentUser?.canManageSchedule, activeWeekStart, showToast]);

  // Real-time Shift Swap & Active Staff Directory Listeners
  useEffect(() => {
    if (!currentUser) {
      setStaffDirectory([]);
      setPendingClubSwapRequests([]);
      setMySwapRequests([]);
      setAllSwapRequests([]);
      return;
    }

    if (currentUser.role === 'admin') {
      const unsubSwaps = subscribeAllShiftSwapRequests(
        (list) => setAllSwapRequests(list),
        () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
      );
      return () => unsubSwaps();
    }

    const unsubDir = subscribeStaffDirectory(
      (list) => setStaffDirectory(list),
      () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
    );

    if (currentUser.canManageSchedule) {
      const unsubAllSwaps = subscribeAllShiftSwapRequests(
        (list) => {
          setAllSwapRequests(list);
          setPendingClubSwapRequests(list.filter((r) => r.status === 'pending'));
          setMySwapRequests(list.filter((r) => r.requesterId === currentUser.id));
        },
        () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
      );
      return () => {
        unsubDir();
        unsubAllSwaps();
      };
    }

    setAllSwapRequests([]);
    const unsubPendingClubSwaps = subscribeClubPendingSwapRequests(
      (list) => setPendingClubSwapRequests(list),
      () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
    );
    const unsubMySwaps = subscribeMyShiftSwapRequests(
      currentUser.id,
      (list) => setMySwapRequests(list),
      () => setSyncStatus(navigator.onLine ? 'online' : 'offline')
    );

    return () => {
      unsubDir();
      unsubPendingClubSwaps();
      unsubMySwaps();
    };
  }, [currentUser?.id, currentUser?.role, currentUser?.canManageSchedule]);

  const handleRefreshLock = async () => {
    setIsAuthBusy(true);
    try {
      const locked = await fetchAdminLockFromServer();
      setHasAdminAccount(locked);
      saveCloudCache({ hasAdmin: locked });
      setSyncStatus('online');
      showToast('Đã đồng bộ trạng thái hệ thống từ Firestore.', 'success');
    } catch {
      setSyncStatus('offline');
      showToast('Không thể kết nối cơ sở dữ liệu Firestore.', 'error');
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleRefreshWorkspaceData = async () => {
    if (!currentUser) return;
    setIsRefreshing(true);
    setSyncStatus('syncing');
    try {
      const res = await refreshCloudData(
        currentUser,
        currentUser.role === 'admin' ? adminMonthScope : undefined
      );
      if (res.accounts) {
        setAccounts(res.accounts);
        saveCloudCache({ accounts: res.accounts });
      }
      setRecords(res.records);
      saveCloudCache({ records: res.records });
      setSyncStatus('online');
      showToast('Đã làm mới dữ liệu trực tuyến mới nhất!', 'success');
    } catch {
      setSyncStatus('offline');
      showToast('Lỗi đồng bộ dữ liệu trực tuyến.', 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleLogin = async (rawIdentifier: string, password: string) => {
    isAuthFlowActiveRef.current = true;
    setIsAuthBusy(true);
    setAuthNotice(null);
    try {
      const profile = await loginWithPasswordCloud(rawIdentifier, password);
      setCurrentUser(profile);
      saveCloudCache({ profile });
      showToast(
        profile.role === 'admin'
          ? `Xin chào Quản lý ${profile.fullName}!`
          : `Xin chào ${profile.fullName}!`,
        'success'
      );
    } catch (err) {
      const parsed = parseFirebaseAuthError(err);
      if (parsed.notice) setAuthNotice(parsed.notice);
      showToast(parsed.toast, 'error');
    } finally {
      isAuthFlowActiveRef.current = false;
      setIsAuthBusy(false);
    }
  };

  const handleRegister = async (
    rawFullName: string,
    rawIdentifier: string,
    password: string,
    chosenRole: UserRole,
    hourlyRate?: HourlyRate
  ): Promise<boolean> => {
    const fullName = rawFullName.trim();
    const identifier = rawIdentifier.trim();
    if (!fullName || !identifier || password.length < 6) {
      showToast('Vui lòng nhập đầy đủ họ tên, tài khoản và mật khẩu tối thiểu 6 ký tự.', 'warning');
      return false;
    }

    isAuthFlowActiveRef.current = true;
    setIsAuthBusy(true);
    setAuthNotice(null);
    try {
      const profile = await registerWithPasswordCloud({
        fullName,
        rawIdentifier: identifier,
        password,
        chosenRole,
        hourlyRate,
      });
      setCurrentUser(profile);
      if (profile.role === 'admin') setHasAdminAccount(true);
      saveCloudCache({ profile, hasAdmin: profile.role === 'admin' ? true : hasAdminAccount });
      showToast(
        profile.role === 'admin'
          ? 'Đã tạo tài khoản Quản lý duy nhất trên hệ thống Firestore!'
          : `Đăng ký nhân viên (${formatVnd(profile.hourlyRate)}/h) và lưu lên hệ thống thành công!`,
        'success'
      );
      return true;
    } catch (err) {
      const parsed = parseFirebaseAuthError(err);
      if (parsed.notice) setAuthNotice(parsed.notice);
      showToast(parsed.toast, 'error');
      return false;
    } finally {
      isAuthFlowActiveRef.current = false;
      setIsAuthBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    isAuthFlowActiveRef.current = true;
    setIsAuthBusy(true);
    setAuthNotice(null);
    try {
      const outcome = await loginWithGoogleCloud();
      if (outcome.status === 'authenticated') {
        setCurrentUser(outcome.profile);
        saveCloudCache({ profile: outcome.profile });
        showToast(
          outcome.profile.role === 'admin'
            ? `Xin chào Quản lý ${outcome.profile.fullName}!`
            : `Xin chào ${outcome.profile.fullName}!`,
          'success'
        );
      } else {
        setStaffConfirmModal({
          open: true,
          email: outcome.email,
          suggestedName: outcome.suggestedName,
          hasAdmin: outcome.hasAdmin,
        });
      }
    } catch (err) {
      const parsed = parseFirebaseAuthError(err);
      if (parsed.notice) setAuthNotice(parsed.notice);
      showToast(parsed.toast, 'error');
    } finally {
      isAuthFlowActiveRef.current = false;
      setIsAuthBusy(false);
    }
  };

  const handleGoogleRegister = async (
    fullName: string,
    chosenRole: UserRole,
    hourlyRate?: HourlyRate
  ) => {
    isAuthFlowActiveRef.current = true;
    setIsAuthBusy(true);
    setAuthNotice(null);
    try {
      const profile = await registerWithGoogleCloud({ fullName, chosenRole, hourlyRate });
      setCurrentUser(profile);
      if (profile.role === 'admin') setHasAdminAccount(true);
      saveCloudCache({ profile, hasAdmin: profile.role === 'admin' ? true : hasAdminAccount });
      showToast(
        profile.role === 'admin'
          ? 'Đã tạo tài khoản Quản lý duy nhất bằng Gmail!'
          : `Xin chào ${profile.fullName}! Đã lưu mức lương ${formatVnd(profile.hourlyRate)}/giờ.`,
        'success'
      );
    } catch (err) {
      const parsed = parseFirebaseAuthError(err);
      if (parsed.notice) setAuthNotice(parsed.notice);
      showToast(parsed.toast, 'error');
    } finally {
      isAuthFlowActiveRef.current = false;
      setIsAuthBusy(false);
    }
  };

  const handleConfirmNewGoogleStaff = async (fullName: string, hourlyRate: HourlyRate) => {
    isAuthFlowActiveRef.current = true;
    try {
      const profile = await confirmCreateNewGoogleStaffCloud(fullName, hourlyRate);
      setStaffConfirmModal({ open: false, email: '', suggestedName: '', hasAdmin: false });
      setCurrentUser(profile);
      saveCloudCache({ profile });
      showToast(
        `Đã lưu hồ sơ Nhân viên (${formatVnd(hourlyRate)}/giờ) lên hệ thống chung!`,
        'success'
      );
    } catch (err) {
      const parsed = parseFirebaseAuthError(err);
      showToast(parsed.toast, 'error');
    } finally {
      isAuthFlowActiveRef.current = false;
    }
  };

  const handleCancelNewGoogleStaff = async () => {
    setStaffConfirmModal({ open: false, email: '', suggestedName: '', hasAdmin: false });
    await logoutCloud();
  };

  const handleLogout = async () => {
    await logoutCloud();
    setCurrentUser(null);
    setAccounts([]);
    setRecords([]);
    setWeeklyAssignments([]);
    setShiftRegistrations([]);
    setStaffDirectory([]);
    setPendingClubSwapRequests([]);
    setMySwapRequests([]);
    setAllSwapRequests([]);
    clearCloudCache();
    showToast('Đã đăng xuất.', 'info');
  };

  const handleChangePassword = async (oldPw: string, newPw: string): Promise<boolean> => {
    try {
      await changeOwnPasswordCloud(oldPw, newPw);
      showToast('Đã cập nhật mật khẩu thành công!', 'success');
      return true;
    } catch (err) {
      const parsed = parseFirebaseAuthError(err);
      showToast(parsed.toast, 'error');
      return false;
    }
  };

  const handleUpdateDisplayName = async (newName: string) => {
    if (!currentUser) return;
    await updateOwnDisplayNameCloud(currentUser.id, newName);
    showToast('Đã cập nhật tên hiển thị lên hệ thống chung.', 'success');
  };

  const handleAdminCreateStaff = async (payload: {
    fullName: string;
    identifier: string;
    password: string;
    hourlyRate: HourlyRate;
  }): Promise<boolean> => {
    try {
      const created = await adminCreateStaffAccountCloud({
        fullName: payload.fullName,
        rawIdentifier: payload.identifier,
        password: payload.password,
        hourlyRate: payload.hourlyRate,
      });
      showToast(
        `Đã thêm nhân viên "${created.fullName}" với mức lương ${formatVnd(created.hourlyRate)}/giờ.`,
        'success'
      );
      return true;
    } catch (err) {
      const parsed = parseFirebaseAuthError(err);
      showToast(parsed.toast, 'error');
      return false;
    }
  };

  const handleAdminEditStaff = async (
    uid: string,
    fullName: string,
    hourlyRate: HourlyRate,
    canManageSchedule: boolean,
    allowNightShift: boolean
  ): Promise<boolean> => {
    try {
      await adminUpdateStaffProfileCloud({
        uid,
        fullName,
        hourlyRate,
        canManageSchedule,
        allowNightShift,
      });
      showToast(
        `Đã cập nhật hồ sơ "${fullName}" (${formatVnd(hourlyRate)}/giờ)${canManageSchedule ? ' · Quản lý phân ca, đổi ca làm' : ''}${allowNightShift ? ' · Ca khuya (20h-01h00)' : ''}.`,
        'success'
      );
      return true;
    } catch {
      showToast('Không thể cập nhật hồ sơ nhân viên.', 'error');
      return false;
    }
  };

  const handleQuickToggleSchedulePermission = async (
    account: UserAccount,
    enabled: boolean
  ) => {
    try {
      await adminToggleSchedulePermissionCloud(account.id, enabled);
      showToast(
        enabled
          ? `Đã cấp quyền "Quản lý phân ca, đổi ca làm" cho "${account.fullName}".`
          : `Đã thu hồi quyền "Quản lý phân ca, đổi ca làm" của "${account.fullName}".`,
        enabled ? 'success' : 'info'
      );
    } catch {
      showToast('Không thể cập nhật quyền hạn nhân viên lúc này.', 'error');
    }
  };

  const handleQuickToggleNightShiftPermission = async (
    account: UserAccount,
    enabled: boolean
  ) => {
    try {
      await adminToggleNightShiftPermissionCloud(account.id, enabled);
      showToast(
        enabled
          ? `Đã chỉ định "${account.fullName}" được làm Ca khuya (20h-01h00).`
          : `Đã gỡ "${account.fullName}" khỏi danh sách Ca khuya (20h-01h00).`,
        enabled ? 'success' : 'info'
      );
    } catch {
      showToast('Không thể cập nhật danh sách Ca khuya lúc này.', 'error');
    }
  };

  const handleQuickChangeHourlyRate = async (account: UserAccount, nextRate: HourlyRate) => {
    try {
      await adminUpdateStaffProfileCloud({
        uid: account.id,
        fullName: account.fullName,
        hourlyRate: nextRate,
      });
      showToast(
        `Đã đổi mức lương của "${account.fullName}" thành ${formatVnd(nextRate)}/giờ.`,
        'success'
      );
    } catch {
      showToast('Không thể cập nhật mức lương lúc này.', 'error');
    }
  };

  const handleCopyPayrollSummary = async (rows: EmployeeSummary[], monthFilter: string) => {
    const text = formatPayrollClipboardText(rows, monthFilter);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Đã sao chép bảng tổng hợp lương vào bộ nhớ tạm!', 'success');
    } catch {
      showToast('Trình duyệt chưa cấp quyền sao chép tự động. Vui lòng dùng nút Xuất CSV.', 'warning');
    }
  };

  const handleExportExcel = async (monthFilter: string) => {
    try {
      const staffOnly = accounts.filter((a) => a.role !== 'admin');
      const res = await exportPayrollExcelWorkbook({
        monthFilter,
        staffAccounts: staffOnly,
        records,
        adjustments: payrollAdjustments,
      });
      showToast(
        `Đã xuất file Excel "${res.fileName}" (${res.sheetCount} tháng + sheet chi tiết điều chỉnh)!`,
        'success'
      );
    } catch {
      showToast('Không thể xuất file Excel lúc này. Vui lòng thử lại.', 'error');
    }
  };

  const handleSubmitShift = async (payload: {
    workDate: string;
    entryMode: AttendanceEntryMode;
    shifts: ShiftId[];
    overtimeMinutes: number;
    startTime?: string;
    endTime?: string;
    note: string;
  }): Promise<boolean> => {
    if (!currentUser) return false;
    if (!payload.workDate) {
      showToast('Vui lòng chọn ngày bắt đầu làm việc.', 'warning');
      return false;
    }
    if (payload.entryMode === 'standard') {
      if (payload.shifts.length === 0) {
        showToast(
          'Vui lòng chọn ít nhất một ca làm việc được phân công trong ngày này.',
          'warning'
        );
        return false;
      }
      if (currentUser.role === 'staff') {
        const assignedOnDate = new Set(
          myWeeklyAssignments
            .filter((a) => a.workDate === payload.workDate)
            .map((a) => a.shiftId)
        );
        const hasUnassignedShift = payload.shifts.some((shiftId) => !assignedOnDate.has(shiftId));
        if (hasUnassignedShift) {
          showToast(
            'Bạn không có lịch phân công làm việc trong ngày/ca này nên không thể chấm công. Vui lòng báo Quản lý bổ sung lịch tuần hoặc dùng Chấm công điều chỉnh.',
            'error'
          );
          return false;
        }
        const lockedMap = getLockedShiftsForDate(records, currentUser.id, payload.workDate);
        const dupShifts = payload.shifts.filter((sid) => lockedMap.has(sid));
        if (dupShifts.length > 0) {
          const labels = dupShifts.map((sid) => SHIFT_META[sid]?.label || sid).join(', ');
          showToast(
            `Bạn đã chấm công ${labels} ngày ${formatVnDate(payload.workDate)} rồi (Không thể chấm lại). Nếu phiếu cũ sai, vui lòng chờ Quản lý từ chối hoặc liên hệ Quản lý chỉnh sửa.`,
            'warning'
          );
          return false;
        }
      }
    } else if (!payload.note.trim()) {
      showToast(
        'Vui lòng nhập lý do chấm công điều chỉnh (VD: làm thay gấp, tăng ca đột xuất...).',
        'warning'
      );
      return false;
    } else if (currentUser.role === 'staff') {
      const start = (payload.startTime || '').trim();
      const end = (payload.endTime || '').trim();
      const dupCustom = records.some(
        (r) =>
          r.employeeId === currentUser.id &&
          r.workDate === payload.workDate &&
          r.status !== 'rejected' &&
          r.entryMode === 'custom_time' &&
          (r.startTime || '').trim() === start &&
          (r.endTime || '').trim() === end
      );
      if (dupCustom) {
        showToast(
          `Bạn đã gửi phiếu chấm công điều chỉnh khung giờ ${start} - ${end} ngày ${formatVnDate(payload.workDate)} rồi (Không thể chấm trùng).`,
          'warning'
        );
        return false;
      }
    }
    if (
      currentUser.role === 'staff' &&
      !currentUser.allowNightShift &&
      payload.shifts.includes('night')
    ) {
      showToast('Bạn chưa được quản lý chỉ định làm ca khuya 20h-01h00.', 'error');
      return false;
    }

    try {
      await createShiftRecordCloud({
        user: currentUser,
        workDate: payload.workDate,
        entryMode: payload.entryMode,
        shifts: payload.shifts,
        overtimeMinutes: payload.overtimeMinutes,
        startTime: payload.startTime,
        endTime: payload.endTime,
        note: payload.note,
      });
      showToast(
        payload.entryMode === 'custom_time'
          ? 'Đã gửi phiếu chấm công điều chỉnh tới Quản lý duyệt!'
          : 'Đã gửi phiếu chấm công trực tuyến tới Quản lý duyệt!',
        'success'
      );
      return true;
    } catch (err) {
      if (err instanceof Error && err.message === 'CUSTOM_TIME_NOTE_REQUIRED') {
        showToast('Vui lòng nhập lý do chấm công điều chỉnh.', 'warning');
      } else if (err instanceof Error && err.message.startsWith('DUPLICATE_SHIFT_RECORD')) {
        const rawIds = err.message.split(':')[1] || '';
        const labels = rawIds
          .split(',')
          .filter(Boolean)
          .map((sid) => SHIFT_META[sid as ShiftId]?.label || sid)
          .join(', ');
        showToast(
          `Ca ${labels || 'này'} ngày ${formatVnDate(payload.workDate)} đã được chấm công trước đó (Không thể chấm lại).`,
          'warning'
        );
      } else if (err instanceof Error && err.message === 'DUPLICATE_CUSTOM_TIME_RECORD') {
        showToast(
          `Phiếu chấm công điều chỉnh khung giờ này ngày ${formatVnDate(payload.workDate)} đã tồn tại (Không thể chấm trùng).`,
          'warning'
        );
      } else {
        showToast(
          'Không thể gửi phiếu chấm công. Vui lòng kiểm tra lại khung giờ hoặc lịch phân công.',
          'error'
        );
      }
      return false;
    }
  };

  const handleAdminSaveShiftRecord = async (payload: {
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
  }): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'admin') return false;
    try {
      if (payload.recordId) {
        await adminUpdateShiftRecordCloud({
          recordId: payload.recordId,
          workDate: payload.workDate,
          entryMode: payload.entryMode,
          shifts: payload.shifts,
          overtimeMinutes: payload.overtimeMinutes,
          startTime: payload.startTime,
          endTime: payload.endTime,
          note: payload.note,
          status: payload.status,
        });
        showToast('Đã cập nhật phiếu chấm công thành công!', 'success');
      } else {
        const employee = accounts.find((a) => a.id === payload.employeeId);
        if (!employee) {
          showToast('Không tìm thấy nhân viên đã chọn.', 'error');
          return false;
        }
        await adminCreateShiftRecordCloud({
          employee,
          workDate: payload.workDate,
          entryMode: payload.entryMode,
          shifts: payload.shifts,
          overtimeMinutes: payload.overtimeMinutes,
          startTime: payload.startTime,
          endTime: payload.endTime,
          note: payload.note,
          status: payload.status === 'pending' ? 'pending' : 'approved',
        });
        showToast(`Đã thêm phiếu chấm công cho "${employee.fullName}"!`, 'success');
      }
      return true;
    } catch {
      showToast('Không thể lưu phiếu chấm công. Vui lòng thử lại.', 'error');
      return false;
    }
  };

  const handleCancelPendingRecord = (recordId: string) => {
    setConfirmState({
      open: true,
      title: 'Thu hồi phiếu chấm công',
      message: 'Bạn có chắc muốn thu hồi và xóa phiếu chấm công đang chờ duyệt này?',
      confirmLabel: 'Thu hồi',
      destructive: true,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, open: false }));
        await cancelPendingShiftCloud(recordId);
        showToast('Đã thu hồi phiếu chấm công.', 'info');
      },
    });
  };

  const handleReviewRecord = async (recordId: string, decision: 'approved' | 'rejected') => {
    const previous = records;
    setRecords((prev) =>
      prev.map((rec) =>
        rec.id === recordId ? { ...rec, status: decision, reviewedAt: Date.now() } : rec
      )
    );
    try {
      await reviewShiftRecordCloud(recordId, decision);
      showToast(
        decision === 'approved' ? 'Đã duyệt phiếu chấm công!' : 'Đã từ chối phiếu chấm công.',
        decision === 'approved' ? 'success' : 'info'
      );
    } catch {
      setRecords(previous);
      showToast('Không thể cập nhật trạng thái phiếu chấm công. Vui lòng thử lại.', 'error');
    }
  };

  const handleApproveAllPending = () => {
    const pendingIds = records.filter((r) => r.status === 'pending').map((r) => r.id);
    if (pendingIds.length === 0) return;

    setConfirmState({
      open: true,
      title: 'Duyệt toàn bộ phiếu chờ',
      message: `Bạn có chắc muốn duyệt tất cả ${pendingIds.length} phiếu chấm công đang chờ?`,
      confirmLabel: 'Duyệt tất cả',
      destructive: false,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, open: false }));
        await approveAllPendingShiftsCloud(pendingIds);
        showToast(`Đã duyệt ${pendingIds.length} phiếu chấm công.`, 'success');
      },
    });
  };

  const handleSendPasswordReset = async (account: UserAccount) => {
    if (!account.email) return;
    try {
      await sendPasswordResetForStaffCloud(account.email);
      showToast(`Đã gửi email đặt lại mật khẩu tới ${account.email}.`, 'success');
    } catch {
      showToast('Không thể gửi email đặt lại mật khẩu lúc này.', 'error');
    }
  };

  const handleRequestDeleteAccount = (target: UserAccount) => {
    if (!currentUser || currentUser.role !== 'admin' || target.role === 'admin') return;
    setConfirmState({
      open: true,
      title: 'Xóa nhân viên khỏi hệ thống',
      message: `Xác nhận xóa tên & tài khoản của "${target.fullName}" khỏi hệ thống chung? Nhân viên này sẽ không còn truy cập được nữa.`,
      confirmLabel: 'Xóa nhân viên',
      destructive: true,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, open: false }));
        await deleteStaffMemberCloud(target.id);
        showToast(`Đã xóa nhân viên "${target.fullName}" khỏi hệ thống.`, 'info');
      },
    });
  };

  // ==================== WEEKLY SCHEDULE HANDLERS ====================
  const handleSaveStaffRegistrations = async (
    desiredSlots: Array<{ workDate: string; shiftId: ShiftId }>
  ) => {
    if (!currentUser) return;
    const myCurrentRegs = shiftRegistrations.filter((r) => r.employeeId === currentUser.id);
    const filteredDesired = currentUser.allowNightShift
      ? desiredSlots
      : desiredSlots.filter((slot) => {
          if (slot.shiftId !== 'night') return true;
          return myCurrentRegs.some(
            (r) => r.workDate === slot.workDate && r.shiftId === 'night'
          );
        });
    const result = await saveStaffWeekRegistrationsCloud({
      user: currentUser,
      weekStartDate: activeWeekStart,
      desiredSlots: filteredDesired,
      existingRegs: myCurrentRegs,
    });
    if (result.added === 0 && result.removed === 0) {
      showToast('Không có thay đổi đăng ký ca nào.', 'info');
      return;
    }
    showToast('Đã gửi đăng ký ca làm việc tuần lên hệ thống!', 'success');
  };

  const handleSaveWeeklyCell = async (params: {
    workDate: string;
    shiftId: ShiftId;
    targetEmployees: Array<{ employeeId: string; employeeName: string }>;
    currentCellAssignments: WeeklyAssignment[];
    cellRegistrations: ShiftRegistration[];
  }) => {
    await saveWeeklyCellAssignmentsCloud({
      weekStartDate: activeWeekStart,
      ...params,
    });
    showToast('Đã cập nhật phân công ca lên lịch tuần!', 'success');
  };

  const handleRemoveAssignment = async (
    assignment: WeeklyAssignment,
    matchingReg?: ShiftRegistration
  ) => {
    await removeWeeklyAssignmentCloud(assignment, matchingReg);
    showToast(`Đã gỡ "${assignment.employeeName}" khỏi ca trực.`, 'info');
  };

  const handleApproveRegistration = async (reg: ShiftRegistration) => {
    await approveShiftRegistrationCloud(reg);
    showToast(`Đã xếp lịch "${reg.employeeName}" vào ca đã đăng ký!`, 'success');
  };

  const handleApproveAllPendingRegistrations = async (pendingRegs: ShiftRegistration[]) => {
    if (pendingRegs.length === 0) return;
    await approveAllPendingRegistrationsCloud(pendingRegs);
    showToast(`Đã duyệt xếp lịch ${pendingRegs.length} nguyện vọng đăng ký ca!`, 'success');
  };

  const handleCancelDayRegistrations = async (regs: ShiftRegistration[]) => {
    if (regs.length === 0) return;
    try {
      await cancelStaffRegistrationsCloud(regs.map((r) => r.id));
      showToast('Đã hủy yêu cầu đăng ký. Ngày này đã mở khóa để bạn chọn ca khác.', 'info');
    } catch {
      showToast('Không thể hủy yêu cầu đăng ký lúc này.', 'error');
    }
  };

  const handleDismissRejectedRegistrations = async (regs: ShiftRegistration[]) => {
    if (regs.length === 0) return;
    try {
      await cancelStaffRegistrationsCloud(regs.map((r) => r.id));
    } catch {
      showToast('Không thể ẩn thông báo này lúc này.', 'error');
    }
  };

  const handleRejectRegistration = async (regId: string) => {
    try {
      await rejectShiftRegistrationCloud(regId);
      showToast('Đã từ chối yêu cầu đăng ký để nhân viên chọn ca khác.', 'info');
    } catch {
      showToast('Không thể từ chối yêu cầu đăng ký này.', 'error');
    }
  };

  const handleDeleteRegistration = async (regId: string) => {
    try {
      await deleteShiftRegistrationCloud(regId);
      showToast('Đã xóa mục đăng ký ca khỏi danh sách.', 'info');
    } catch {
      showToast('Không thể xóa mục đăng ký này.', 'error');
    }
  };

  // ==================== SHIFT SWAP / SUBSTITUTE HANDLERS ====================
  const handleCreateSwapRequest = async (params: {
    assignment: WeeklyAssignment;
    substitute: UserAccount;
    reason: string;
  }): Promise<boolean> => {
    if (!currentUser) return false;
    try {
      await createShiftSwapRequestCloud({
        requester: currentUser,
        assignment: params.assignment,
        substitute: params.substitute,
        reason: params.reason,
      });
      showToast(
        `Đã gửi yêu cầu đổi ca sang "${params.substitute.fullName}" tới Quản lý duyệt!`,
        'success'
      );
      return true;
    } catch {
      showToast('Không thể gửi yêu cầu đổi ca lúc này. Vui lòng thử lại.', 'error');
      return false;
    }
  };

  const handleCancelSwapRequest = async (swapId: string) => {
    try {
      await cancelShiftSwapRequestCloud(swapId);
      showToast('Đã hủy yêu cầu đổi ca.', 'info');
    } catch {
      showToast('Không thể hủy yêu cầu đổi ca lúc này.', 'error');
    }
  };

  const handleApproveSwapRequest = async (req: ShiftSwapRequest) => {
    try {
      await approveShiftSwapRequestCloud(req);
      showToast(
        `Đã duyệt đổi ca: ${req.substituteName} (thay ${req.requesterName})!`,
        'success'
      );
    } catch {
      showToast('Không thể duyệt yêu cầu đổi ca lúc này.', 'error');
    }
  };

  const handleRejectSwapRequest = async (swapId: string) => {
    try {
      await rejectShiftSwapRequestCloud(swapId);
      showToast('Đã từ chối yêu cầu đổi ca.', 'info');
    } catch {
      showToast('Không thể từ chối yêu cầu đổi ca lúc này.', 'error');
    }
  };

  // ==================== PAYROLL ADJUSTMENT HANDLERS ====================
  const handleAdminCreatePayrollAdjustment = async (payload: {
    employeeId: string;
    type: PayrollAdjustmentType;
    effectiveDate: string;
    amountVnd: number;
    reason: string;
  }): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'admin') return false;
    const employee = accounts.find((a) => a.id === payload.employeeId);
    if (!employee) {
      showToast('Không tìm thấy nhân viên đã chọn.', 'error');
      return false;
    }
    try {
      await adminCreatePayrollAdjustmentCloud({
        employee,
        type: payload.type,
        effectiveDate: payload.effectiveDate,
        amountVnd: payload.amountVnd,
        reason: payload.reason,
      });
      const label = PAYROLL_ADJUSTMENT_META[payload.type].label;
      showToast(`Đã ghi nhận ${label} cho "${employee.fullName}"!`, 'success');
      return true;
    } catch {
      showToast('Không thể lưu khoản điều chỉnh lương. Vui lòng thử lại.', 'error');
      return false;
    }
  };

  const handleReviewPayrollAdjustment = async (
    adjustmentId: string,
    decision: 'approved' | 'rejected'
  ) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    try {
      await adminReviewPayrollAdjustmentCloud(adjustmentId, decision);
      showToast(
        decision === 'approved'
          ? 'Đã duyệt phiếu tạm ứng lương & tự động trừ vào lương tháng!'
          : 'Đã từ chối yêu cầu tạm ứng lương.',
        decision === 'approved' ? 'success' : 'info'
      );
    } catch {
      showToast('Không thể cập nhật trạng thái phiếu tạm ứng.', 'error');
    }
  };

  const handleAdminUpdatePayrollAdjustment = async (payload: {
    adjustmentId: string;
    type: PayrollAdjustmentType;
    effectiveDate: string;
    amountVnd: number;
    reason: string;
  }): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'admin') return false;
    try {
      await adminUpdatePayrollAdjustmentCloud(payload);
      showToast('Đã cập nhật khoản tạm ứng / thưởng / phạt!', 'success');
      return true;
    } catch {
      showToast('Không thể cập nhật khoản mục này.', 'error');
      return false;
    }
  };

  const handleDeletePayrollAdjustment = (adjustment: PayrollAdjustment) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    const meta = PAYROLL_ADJUSTMENT_META[adjustment.type];
    setConfirmState({
      open: true,
      title: 'Xóa khoản mục lương',
      message: `Xác nhận xóa khoản ${meta.label} (${formatVnd(adjustment.amountVnd)}) của "${adjustment.employeeName}"? Lương thực nhận tháng tương ứng sẽ tự tính lại.`,
      confirmLabel: 'Xóa khoản mục',
      destructive: true,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, open: false }));
        try {
          await deletePayrollAdjustmentCloud(adjustment.id);
          showToast('Đã xóa khoản mục điều chỉnh lương.', 'info');
        } catch {
          showToast('Không thể xóa khoản mục này.', 'error');
        }
      },
    });
  };

  const handleStaffRequestAdvance = async (payload: {
    effectiveDate: string;
    amountVnd: number;
    reason: string;
  }): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'staff') return false;
    try {
      await staffRequestSalaryAdvanceCloud({
        user: currentUser,
        effectiveDate: payload.effectiveDate,
        amountVnd: payload.amountVnd,
        reason: payload.reason,
      });
      showToast('Đã gửi yêu cầu tạm ứng lương tới Quản lý duyệt!', 'success');
      return true;
    } catch {
      showToast('Không thể gửi yêu cầu tạm ứng lương. Vui lòng thử lại.', 'error');
      return false;
    }
  };

  const handleCancelPendingAdjustment = (adjustmentId: string) => {
    setConfirmState({
      open: true,
      title: 'Thu hồi yêu cầu tạm ứng',
      message: 'Bạn có chắc muốn thu hồi và xóa phiếu xin tạm ứng lương đang chờ duyệt này?',
      confirmLabel: 'Thu hồi',
      destructive: true,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, open: false }));
        try {
          await deletePayrollAdjustmentCloud(adjustmentId);
          showToast('Đã thu hồi phiếu xin tạm ứng lương.', 'info');
        } catch {
          showToast('Không thể thu hồi phiếu tạm ứng này.', 'error');
        }
      },
    });
  };

  const handlePreviewMonthCleanup = useCallback(
    (monthKey: string) => previewMonthShiftRecordsCleanupCloud(monthKey),
    []
  );

  const handleConfirmCleanupMonth = async (monthKey: string): Promise<boolean> => {
    if (!currentUser || currentUser.role !== 'admin') return false;
    try {
      const res = await deleteShiftRecordsByMonthCloud(monthKey);
      showToast(
        `Đã dọn sạch ${res.deletedCount} phiếu chấm công của ${formatMonthLabel(monthKey)}.`,
        'success'
      );
      return true;
    } catch {
      showToast('Không thể xóa phiếu chấm công của tháng đã chọn.', 'error');
      return false;
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-pt-bg text-zinc-200 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="text-sm font-bold text-pt-gold">PT Billiards Chấm Công</div>
          <div className="text-xs text-zinc-400">Đang kết nối dữ liệu Firestore...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-pt-bg text-[#f4f4f6]">
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {!currentUser ? (
        <AuthScreen
          hasAdminAccount={hasAdminAccount}
          syncStatus={syncStatus}
          authNotice={authNotice}
          isBusy={isAuthBusy}
          onRefreshLock={handleRefreshLock}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onGoogleLogin={handleGoogleLogin}
          onGoogleRegister={handleGoogleRegister}
        />
      ) : (
        <div className="relative min-h-screen flex flex-col">
          <div
            aria-hidden="true"
            className="fixed inset-0 pointer-events-none select-none opacity-[0.06] bg-center bg-no-repeat bg-contain"
            style={{ backgroundImage: "url('/assets/aistudio/image_ac2ae068.png')" }}
          />
          <HeaderBar
            user={currentUser}
            syncStatus={syncStatus}
            isRefreshing={isRefreshing}
            onRefreshData={handleRefreshWorkspaceData}
            onOpenChangePassword={() => setPasswordModalOpen(true)}
            onLogout={handleLogout}
          />
          <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            {currentUser.role === 'admin' ? (
              <AdminDashboard
                currentUser={currentUser}
                accounts={accounts}
                records={records}
                weekStartDate={activeWeekStart}
                onChangeWeek={setActiveWeekStart}
                weeklyAssignments={weeklyAssignments}
                allWeeklyAssignments={allClubWeeklyAssignments}
                allShiftRegistrations={shiftRegistrations}
                allSwapRequests={allSwapRequests}
                onSaveWeeklyCell={handleSaveWeeklyCell}
                onRemoveAssignment={handleRemoveAssignment}
                onApproveRegistration={handleApproveRegistration}
                onApproveAllPendingRegistrations={handleApproveAllPendingRegistrations}
                onRejectRegistration={handleRejectRegistration}
                onDeleteRegistration={handleDeleteRegistration}
                onApproveSwapRequest={handleApproveSwapRequest}
                onRejectSwapRequest={handleRejectSwapRequest}
                onReviewRecord={handleReviewRecord}
                onApproveAllPending={handleApproveAllPending}
                onOpenCreateShiftModal={() => setCreateShiftModalOpen(true)}
                onOpenEditShiftModal={(rec) => setEditingShiftRecord(rec)}
                onSendPasswordReset={handleSendPasswordReset}
                onRequestDeleteAccount={handleRequestDeleteAccount}
                onOpenCreateStaffModal={() => setCreateStaffModalOpen(true)}
                onOpenEditStaffModal={(acc) => setEditingStaffAccount(acc)}
                onQuickChangeHourlyRate={handleQuickChangeHourlyRate}
                onQuickToggleSchedulePermission={handleQuickToggleSchedulePermission}
                onQuickToggleNightShiftPermission={handleQuickToggleNightShiftPermission}
                onCopyPayrollSummary={handleCopyPayrollSummary}
                onExportExcel={handleExportExcel}
                payrollAdjustments={payrollAdjustments}
                onCreatePayrollAdjustment={handleAdminCreatePayrollAdjustment}
                onReviewPayrollAdjustment={handleReviewPayrollAdjustment}
                onEditPayrollAdjustment={(adj) => setEditingAdjustment(adj)}
                onDeletePayrollAdjustment={handleDeletePayrollAdjustment}
                monthScope={adminMonthScope}
                onChangeMonthScope={setAdminMonthScope}
                onOpenCleanupMonthModal={() => setCleanupMonthModalOpen(true)}
              />
            ) : (
              <StaffDashboard
                user={currentUser}
                records={records}
                staffDirectory={staffDirectory}
                weekStartDate={activeWeekStart}
                onChangeWeek={setActiveWeekStart}
                weeklyAssignments={weeklyAssignments}
                myWeeklyAssignments={myWeeklyAssignments}
                myShiftRegistrations={shiftRegistrations.filter(
                  (r) => r.employeeId === currentUser.id
                )}
                allShiftRegistrations={
                  currentUser.canManageSchedule ? shiftRegistrations : undefined
                }
                pendingClubSwapRequests={pendingClubSwapRequests}
                mySwapRequests={mySwapRequests}
                allSwapRequests={currentUser.canManageSchedule ? allSwapRequests : undefined}
                customTimeRecords={currentUser.canManageSchedule ? customTimeRecords : undefined}
                onReviewCustomTimeRecord={
                  currentUser.canManageSchedule ? handleReviewRecord : undefined
                }
                onSaveStaffRegistrations={handleSaveStaffRegistrations}
                onCancelDayRegistrations={handleCancelDayRegistrations}
                onDismissRejectedRegistrations={handleDismissRejectedRegistrations}
                onCreateSwapRequest={handleCreateSwapRequest}
                onCancelSwapRequest={handleCancelSwapRequest}
                onSaveWeeklyCell={currentUser.canManageSchedule ? handleSaveWeeklyCell : undefined}
                onRemoveAssignment={
                  currentUser.canManageSchedule ? handleRemoveAssignment : undefined
                }
                onApproveRegistration={
                  currentUser.canManageSchedule ? handleApproveRegistration : undefined
                }
                onApproveAllPendingRegistrations={
                  currentUser.canManageSchedule ? handleApproveAllPendingRegistrations : undefined
                }
                onRejectRegistration={
                  currentUser.canManageSchedule ? handleRejectRegistration : undefined
                }
                onDeleteRegistration={
                  currentUser.canManageSchedule ? handleDeleteRegistration : undefined
                }
                onApproveSwapRequest={
                  currentUser.canManageSchedule ? handleApproveSwapRequest : undefined
                }
                onRejectSwapRequest={
                  currentUser.canManageSchedule ? handleRejectSwapRequest : undefined
                }
                onSubmitShift={handleSubmitShift}
                onCancelPendingRecord={handleCancelPendingRecord}
                onUpdateDisplayName={handleUpdateDisplayName}
                payrollAdjustments={payrollAdjustments}
                onOpenRequestAdvanceModal={() => setAdvanceModalOpen(true)}
                onCancelPendingAdjustment={handleCancelPendingAdjustment}
              />
            )}
          </main>
        </div>
      )}

      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        onSubmit={handleChangePassword}
      />

      <NewGoogleStaffConfirmModal
        open={staffConfirmModal.open}
        email={staffConfirmModal.email}
        suggestedName={staffConfirmModal.suggestedName}
        hasAdmin={staffConfirmModal.hasAdmin}
        onCancelToRegister={handleCancelNewGoogleStaff}
        onConfirmStaff={handleConfirmNewGoogleStaff}
      />

      <EditStaffModal
        account={editingStaffAccount}
        onClose={() => setEditingStaffAccount(null)}
        onSubmit={handleAdminEditStaff}
      />

      <CreateStaffModal
        open={createStaffModalOpen}
        onClose={() => setCreateStaffModalOpen(false)}
        onSubmit={handleAdminCreateStaff}
      />

      <AdminShiftRecordModal
        open={createShiftModalOpen || editingShiftRecord !== null}
        editingRecord={editingShiftRecord}
        staffAccounts={accounts.filter((a) => a.role !== 'admin')}
        onClose={() => {
          setCreateShiftModalOpen(false);
          setEditingShiftRecord(null);
        }}
        onSubmit={handleAdminSaveShiftRecord}
      />

      <StaffAdvanceRequestModal
        open={advanceModalOpen}
        onClose={() => setAdvanceModalOpen(false)}
        onSubmit={handleStaffRequestAdvance}
      />

      <EditPayrollAdjustmentModal
        adjustment={editingAdjustment}
        onClose={() => setEditingAdjustment(null)}
        onSubmit={handleAdminUpdatePayrollAdjustment}
      />

      <CleanupMonthRecordsModal
        open={cleanupMonthModalOpen}
        onClose={() => setCleanupMonthModalOpen(false)}
        onPreviewMonth={handlePreviewMonthCleanup}
        onConfirmCleanupMonth={handleConfirmCleanupMonth}
      />

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        destructive={confirmState.destructive}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
        onConfirm={confirmState.onConfirm}
      />
    </div>
  );
}
