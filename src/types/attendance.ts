export type UserRole = 'admin' | 'staff';

export type AuthProviderType = 'google' | 'password';

export type ShiftId = 'morning' | 'afternoon' | 'evening';

export type RecordStatus = 'pending' | 'approved' | 'rejected';

export type SyncStatus = 'connecting' | 'online' | 'syncing' | 'offline';

export type HourlyRate = 16000 | 17000 | 18000 | 20000;

export const HOURLY_RATE_OPTIONS: HourlyRate[] = [16000, 17000, 18000, 20000];

export type RegistrationStatus = 'pending' | 'scheduled';

export interface UserAccount {
  id: string; // matches Firebase Auth UID
  fullName: string;
  username: string;
  email: string;
  role: UserRole;
  authProvider: AuthProviderType;
  hourlyRate: number; // 0 for admin, 16000 | 17000 | 18000 | 20000 for staff
  canManageSchedule?: boolean; // delegated permission: "Quản lý phân ca, đổi ca làm"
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
  note: string;
  status: RecordStatus;
  createdAt: number;
  reviewedAt?: number;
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

export interface EmployeeSummary {
  employeeId: string;
  name: string;
  handle: string;
  hourlyRate: number;
  morning: number;
  afternoon: number;
  evening: number;
  baseHours: number;
  overtimeMinutes: number;
  totalMinutes: number;
  totalSalaryVnd: number;
  approvedCount: number;
}

export interface MonthlyPayrollSummary {
  monthKey: string; // YYYY-MM
  approvedBaseHours: number;
  approvedOtMinutes: number;
  approvedTotalMinutes: number;
  pendingTotalMinutes: number;
  pendingCount: number;
  approvedCount: number;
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
};

export const OVERTIME_STEPS: number[] = Array.from({ length: 13 }, (_, idx) => idx * 15);
