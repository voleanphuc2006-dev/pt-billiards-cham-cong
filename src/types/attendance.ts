export type UserRole = 'admin' | 'staff';

export type AuthProviderType = 'google' | 'password';

export type ShiftId = 'morning' | 'afternoon' | 'evening' | 'night';

export type RecordStatus = 'pending' | 'approved' | 'rejected';

export type SyncStatus = 'connecting' | 'online' | 'syncing' | 'offline';

export type HourlyRate = 16000 | 17000 | 18000 | 20000;

export const HOURLY_RATE_OPTIONS: HourlyRate[] = [16000, 17000, 18000, 20000];

export type RegistrationStatus = 'pending' | 'scheduled' | 'rejected';

export type AttendanceEntryMode = 'standard' | 'custom_time';

export interface UserAccount {
  id: string; // matches Firebase Auth UID
  fullName: string;
  username: string;
  email: string;
  role: UserRole;
  authProvider: AuthProviderType;
  hourlyRate: number; // 0 for admin, 16000 | 17000 | 18000 | 20000 for staff
  canManageSchedule?: boolean; // delegated permission: "Quản lý phân ca, đổi ca làm"
  allowNightShift?: boolean; // whitelist permission: "Ca khuya (20h-01h00)"
  createdAt: number;
  updatedAt?: number;
}

export interface ShiftRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeHandle: string;
  workDate: string; // YYYY-MM-DD
  shifts: ShiftId[];
  baseHours: number;
  overtimeMinutes: number;
  totalMinutes: number;
  entryMode?: AttendanceEntryMode;
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  crossesMidnight?: boolean;
  note: string;
  status: RecordStatus;
  createdAt: number;
  reviewedAt?: number;
  updatedAt?: number;
}

export interface ShiftRegistration {
  id: string;
  weekStartDate: string; // YYYY-MM-DD (Monday)
  workDate: string; // YYYY-MM-DD
  shiftId: ShiftId;
  employeeId: string;
  employeeName: string;
  status: RegistrationStatus;
  createdAt: number;
  updatedAt: number;
}

export interface WeeklyAssignment {
  id: string;
  weekStartDate: string; // YYYY-MM-DD (Monday)
  workDate: string; // YYYY-MM-DD
  shiftId: ShiftId;
  employeeId: string;
  employeeName: string;
  assignedBy: string;
  replacedFromId?: string;
  replacedFromName?: string;
  updatedAt: number;
}

export interface ShiftSwapRequest {
  id: string;
  weekStartDate: string; // YYYY-MM-DD (Monday)
  workDate: string; // YYYY-MM-DD
  shiftId: ShiftId;
  assignmentId: string;
  requesterId: string;
  requesterName: string;
  substituteId: string;
  substituteName: string;
  reason: string;
  status: RecordStatus; // 'pending' | 'approved' | 'rejected'
  createdAt: number;
  updatedAt: number;
  reviewedAt?: number;
  reviewedBy?: string;
}

export type PayrollAdjustmentType = 'advance' | 'bonus' | 'penalty';

export type PayrollAdjustmentSource = 'admin_entry' | 'staff_request';

export interface PayrollAdjustment {
  id: string;
  employeeId: string;
  employeeName: string;
  type: PayrollAdjustmentType;
  effectiveDate: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  amountVnd: number;
  reason: string;
  source: PayrollAdjustmentSource;
  status: RecordStatus; // 'pending' | 'approved' | 'rejected'
  createdBy: string;
  createdAt: number;
  updatedAt: number;
  reviewedAt?: number;
}

export const PAYROLL_ADJUSTMENT_META: Record<
  PayrollAdjustmentType,
  {
    label: string;
    shortLabel: string;
    sign: '+' | '-';
    description: string;
  }
> = {
  advance: {
    label: 'Tạm ứng lương',
    shortLabel: 'Tạm ứng (-)',
    sign: '-',
    description: 'Trừ vào lương thực nhận cuối tháng',
  },
  bonus: {
    label: 'Thưởng',
    shortLabel: 'Thưởng (+)',
    sign: '+',
    description: 'Cộng thêm vào lương (trực lễ, doanh thu, giữ khách...)',
  },
  penalty: {
    label: 'Phạt',
    shortLabel: 'Phạt (-)',
    sign: '-',
    description: 'Trừ vào lương (đi trễ không báo, bỏ ca, làm hỏng đồ...)',
  },
};

export interface EmployeeSummary {
  employeeId: string;
  name: string;
  handle: string;
  hourlyRate: number;
  morning: number;
  afternoon: number;
  evening: number;
  night: number;
  baseHours: number;
  overtimeMinutes: number;
  adjustedMinutes: number;
  totalMinutes: number;
  baseSalaryVnd: number;
  bonusVnd: number;
  penaltyVnd: number;
  advanceVnd: number;
  netSalaryVnd: number;
  totalSalaryVnd: number;
  approvedCount: number;
}

export interface MonthlyPayrollSummary {
  monthKey: string; // YYYY-MM
  approvedBaseHours: number;
  approvedOtMinutes: number;
  approvedAdjustedMinutes: number;
  approvedTotalMinutes: number;
  pendingTotalMinutes: number;
  pendingCount: number;
  approvedCount: number;
  baseSalaryVnd: number;
  bonusVnd: number;
  penaltyVnd: number;
  advanceVnd: number;
  netSalaryVnd: number;
  salaryVnd: number;
}

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

export interface ShiftDefinition {
  id: ShiftId;
  label: string;
  timeRange: string;
  hours: number;
}

export const SHIFT_META: Record<ShiftId, ShiftDefinition> = {
  morning: {
    id: 'morning',
    label: 'Ca Sáng',
    timeRange: '08:00 - 13:00',
    hours: 5,
  },
  afternoon: {
    id: 'afternoon',
    label: 'Ca Chiều',
    timeRange: '13:00 - 18:00',
    hours: 5,
  },
  evening: {
    id: 'evening',
    label: 'Ca Tối',
    timeRange: '18:00 - 23:00',
    hours: 5,
  },
  night: {
    id: 'night',
    label: 'Ca Khuya',
    timeRange: '20:00 - 01:00',
    hours: 5,
  },
};

export const SHIFT_ORDER: ShiftId[] = ['morning', 'afternoon', 'evening', 'night'];

export const OVERTIME_STEPS: number[] = Array.from({ length: 13 }, (_, idx) => idx * 15);

export interface LateNightPreset {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
}

export const LATE_NIGHT_PRESETS: LateNightPreset[] = [
  { id: '1800_0030', label: '18:00 - 00:30', startTime: '18:00', endTime: '00:30' },
  { id: '1900_0030', label: '19:00 - 00:30', startTime: '19:00', endTime: '00:30' },
  { id: '2000_0030', label: '20:00 - 00:30', startTime: '20:00', endTime: '00:30' },
  { id: '2100_0030', label: '21:00 - 00:30', startTime: '21:00', endTime: '00:30' },
  { id: '2130_0030', label: '21:30 - 00:30', startTime: '21:30', endTime: '00:30' },
  { id: '1800_0100', label: '18:00 - 01:00', startTime: '18:00', endTime: '01:00' },
];

export const QUARTER_HOUR_TIME_OPTIONS: string[] = Array.from({ length: 96 }, (_, idx) => {
  const hh = String(Math.floor(idx / 4)).padStart(2, '0');
  const mm = String((idx % 4) * 15).padStart(2, '0');
  return `${hh}:${mm}`;
});
