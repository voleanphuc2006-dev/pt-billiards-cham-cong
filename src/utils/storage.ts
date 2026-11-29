import { EmployeeSummary, HourlyRate, ShiftRecord, UserAccount } from '../types/attendance';

const CACHE_KEYS = {
  PROFILE: 'pt_billiards_cloud_profile_cache_v1',
  ACCOUNTS: 'pt_billiards_cloud_accounts_cache_v1',
  RECORDS: 'pt_billiards_cloud_records_cache_v1',
  HAS_ADMIN: 'pt_billiards_cloud_has_admin_cache_v1',
} as const;

export function saveCloudCache(data: {
  profile?: UserAccount | null;
  accounts?: UserAccount[];
  records?: ShiftRecord[];
  hasAdmin?: boolean;
}): void {
  try {
    if (data.profile !== undefined) {
      window.localStorage.setItem(CACHE_KEYS.PROFILE, JSON.stringify(data.profile));
    }
    if (data.accounts !== undefined) {
      window.localStorage.setItem(CACHE_KEYS.ACCOUNTS, JSON.stringify(data.accounts));
    }
    if (data.records !== undefined) {
      window.localStorage.setItem(CACHE_KEYS.RECORDS, JSON.stringify(data.records));
    }
    if (data.hasAdmin !== undefined) {
      window.localStorage.setItem(CACHE_KEYS.HAS_ADMIN, JSON.stringify(data.hasAdmin));
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadCloudCache(): {
  profile: UserAccount | null;
  accounts: UserAccount[];
  records: ShiftRecord[];
  hasAdmin: boolean;
} {
  try {
    const profileRaw = window.localStorage.getItem(CACHE_KEYS.PROFILE);
    const accountsRaw = window.localStorage.getItem(CACHE_KEYS.ACCOUNTS);
    const recordsRaw = window.localStorage.getItem(CACHE_KEYS.RECORDS);
    const hasAdminRaw = window.localStorage.getItem(CACHE_KEYS.HAS_ADMIN);
    return {
      profile: profileRaw ? (JSON.parse(profileRaw) as UserAccount | null) : null,
      accounts: accountsRaw ? (JSON.parse(accountsRaw) as UserAccount[]) : [],
      records: recordsRaw ? (JSON.parse(recordsRaw) as ShiftRecord[]) : [],
      hasAdmin: hasAdminRaw ? Boolean(JSON.parse(hasAdminRaw)) : false,
    };
  } catch {
    return { profile: null, accounts: [], records: [], hasAdmin: false };
  }
}

export function clearCloudCache(): void {
  try {
    window.localStorage.removeItem(CACHE_KEYS.PROFILE);
    window.localStorage.removeItem(CACHE_KEYS.ACCOUNTS);
    window.localStorage.removeItem(CACHE_KEYS.RECORDS);
  } catch {
    // Ignore
  }
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function normalizeStaffHourlyRate(value: unknown): HourlyRate {
  const num = Number(value);
  if (num === 17000) return 17000;
  if (num === 18000) return 18000;
  if (num === 20000) return 20000;
  return 16000;
}

export function calculateSalaryVnd(totalMinutes: number, hourlyRate: number): number {
  const mins = Math.max(0, Number(totalMinutes) || 0);
  const rate = Math.max(0, Number(hourlyRate) || 0);
  return Math.round((mins / 60) * rate);
}

export function formatVnd(amount: number): string {
  const safe = Math.round(Number(amount) || 0);
  return `${safe.toLocaleString('vi-VN')}đ`;
}

export function formatDurationLabel(totalMins: number): string {
  const mins = Math.max(0, Number(totalMins) || 0);
  if (mins === 0) return '0 phút';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} phút`;
  if (m === 0) return `${h} giờ`;
  return `${h} giờ ${m} phút`;
}

export function formatDecimalHours(totalMins: number): string {
  const mins = Math.max(0, Number(totalMins) || 0);
  const val = mins / 60;
  return Number.isInteger(val) ? String(val) : String(Math.round(val * 100) / 100);
}

export function formatVnDecimalHours(totalMins: number): string {
  return formatDecimalHours(totalMins).replace('.', ',');
}

export function formatVnDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoDate;
}

export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-');
  return y && m ? `Tháng ${m}/${y}` : ym;
}

export function exportSummaryToCsv(rows: EmployeeSummary[], monthFilter: string): void {
  const headers = [
    'Họ và tên',
    'Tài khoản',
    'Mức lương/giờ (VNĐ)',
    'Ca Sáng (5h)',
    'Ca Chiều (5h)',
    'Ca Tối (5h)',
    'Giờ ca chính',
    'Làm thêm ngoài ca (phút)',
    'Tổng giờ làm',
    'Tiền lương nhận được (VNĐ)',
  ];

  const totalMinutes = rows.reduce((s, r) => s + r.totalMinutes, 0);
  const totalSalary = rows.reduce((s, r) => s + r.totalSalaryVnd, 0);

  const csvLines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        `"${r.name.replace(/"/g, '""')}"`,
        `"${r.handle.replace(/"/g, '""')}"`,
        r.hourlyRate,
        r.morning,
        r.afternoon,
        r.evening,
        r.baseHours,
        r.overtimeMinutes,
        formatDecimalHours(r.totalMinutes),
        r.totalSalaryVnd,
      ].join(',')
    ),
    [
      '"TỔNG CỘNG TOÀN QUÁN"',
      '""',
      '""',
      rows.reduce((s, r) => s + r.morning, 0),
      rows.reduce((s, r) => s + r.afternoon, 0),
      rows.reduce((s, r) => s + r.evening, 0),
      rows.reduce((s, r) => s + r.baseHours, 0),
      rows.reduce((s, r) => s + r.overtimeMinutes, 0),
      formatDecimalHours(totalMinutes),
      totalSalary,
    ].join(','),
  ];

  const bom = '\uFEFF';
  const blob = new Blob([bom + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const suffix = monthFilter === 'all' ? 'tat-ca' : monthFilter;
  link.href = url;
  link.download = `pt-billiards-bang-luong-${suffix}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function formatPayrollClipboardText(rows: EmployeeSummary[], monthFilter: string): string {
  const periodLabel = monthFilter === 'all' ? 'Tất cả các tháng' : formatMonthLabel(monthFilter);
  const totalMins = rows.reduce((s, r) => s + r.totalMinutes, 0);
  const totalPay = rows.reduce((s, r) => s + r.totalSalaryVnd, 0);

  const lines = [
    `BILLARDS PHI THUYỀN CLUB - BẢNG TỔNG HỢP LƯƠNG (${periodLabel})`,
    '----------------------------------------------------------------',
    ...rows.map(
      (r, idx) =>
        `${idx + 1}. ${r.name} | Lương/giờ: ${formatVnd(r.hourlyRate)} | Tổng giờ: ${formatVnDecimalHours(r.totalMinutes)} giờ | Nhận: ${formatVnd(r.totalSalaryVnd)}`
    ),
    '----------------------------------------------------------------',
    `TỔNG CỘNG TOÀN QUÁN: ${formatVnDecimalHours(totalMins)} giờ | Tổng chi trả: ${formatVnd(totalPay)}`,
  ];

  return lines.join('\n');
}
