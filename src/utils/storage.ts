import { EmployeeSummary, HourlyRate, SHIFT_META, ShiftRecord, UserAccount } from '../types/attendance';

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

export function parseTimeToMinutes(timeStr: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr.trim());
  if (!match) return 0;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  return hh * 60 + mm;
}

export function calculateTimeRangeDuration(
  startTime: string,
  endTime: string
): { totalMinutes: number; crossesMidnight: boolean } {
  const startMins = parseTimeToMinutes(startTime);
  const endMins = parseTimeToMinutes(endTime);
  const crossesMidnight = endMins <= startMins;
  const totalMinutes = crossesMidnight ? endMins + 1440 - startMins : endMins - startMins;
  return { totalMinutes, crossesMidnight };
}

export function formatCustomTimeRangeLabel(
  startTime: string,
  endTime: string,
  crossesMidnight?: boolean
): string {
  return `${startTime} → ${endTime}${crossesMidnight ? ' (qua 0h)' : ''}`;
}

export function formatShiftRecordScheduleSummary(rec: ShiftRecord): string {
  if (rec.entryMode === 'custom_time' && rec.startTime && rec.endTime) {
    return `Điều chỉnh: ${formatCustomTimeRangeLabel(rec.startTime, rec.endTime, rec.crossesMidnight)}`;
  }
  const shiftLabels = (rec.shifts || []).map((s) => SHIFT_META[s]?.label || s).join(', ');
  const otText =
    (Number(rec.overtimeMinutes) || 0) > 0
      ? ` · Làm thêm ${formatDurationLabel(rec.overtimeMinutes)}`
      : '';
  return `${shiftLabels || 'Làm thêm ngoài ca'}${otText}`;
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

export function formatLocalIsoDate(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getYesterdayIsoDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return formatLocalIsoDate(d);
}

export function getDaysAgoIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - Math.max(0, Math.floor(days)));
  return formatLocalIsoDate(d);
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getPreviousMonthKey(monthKey: string = getCurrentMonthKey()): string {
  const parts = monthKey.split('-').map(Number);
  const year = parts[0] || new Date().getFullYear();
  const month = parts[1] || new Date().getMonth() + 1;
  const d = new Date(year, month - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getMonthDateBounds(monthKey: string): { startDate: string; endDate: string } {
  const parts = monthKey.split('-').map(Number);
  const year = parts[0] || new Date().getFullYear();
  const month = parts[1] || new Date().getMonth() + 1;
  const lastDay = new Date(year, month, 0).getDate();
  const paddedMonth = String(month).padStart(2, '0');
  return {
    startDate: `${year}-${paddedMonth}-01`,
    endDate: `${year}-${paddedMonth}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function getPastMonthOptions(count: number = 12): string[] {
  const current = getCurrentMonthKey();
  const result: string[] = [];
  let cursor = getPreviousMonthKey(current);
  for (let i = 0; i < count; i += 1) {
    result.push(cursor);
    cursor = getPreviousMonthKey(cursor);
  }
  return result;
}

export function exportSummaryToCsv(rows: EmployeeSummary[], monthFilter: string): void {
  const headers = [
    'Họ và tên',
    'Tài khoản',
    'Mức lương/giờ (VNĐ)',
    'Ca Sáng (5h)',
    'Ca Chiều (5h)',
    'Ca Tối (5h)',
    'Ca Khuya 20-01h (5h)',
    'Giờ ca chính',
    'Làm thêm ngoài ca (phút)',
    'Giờ điều chỉnh / làm khuya',
    'Tổng giờ làm',
    'Lương cơ bản (VNĐ)',
    'Tổng Thưởng (+) (VNĐ)',
    'Tổng Phạt (-) (VNĐ)',
    'Đã Tạm Ứng (-) (VNĐ)',
    'Lương thực nhận (VNĐ)',
  ];

  const totalMinutes = rows.reduce((s, r) => s + r.totalMinutes, 0);
  const totalBaseSalary = rows.reduce((s, r) => s + r.baseSalaryVnd, 0);
  const totalBonus = rows.reduce((s, r) => s + r.bonusVnd, 0);
  const totalPenalty = rows.reduce((s, r) => s + r.penaltyVnd, 0);
  const totalAdvance = rows.reduce((s, r) => s + r.advanceVnd, 0);
  const totalNetSalary = rows.reduce((s, r) => s + r.netSalaryVnd, 0);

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
        r.night,
        r.baseHours,
        r.overtimeMinutes,
        formatDecimalHours(r.adjustedMinutes),
        formatDecimalHours(r.totalMinutes),
        r.baseSalaryVnd,
        r.bonusVnd,
        r.penaltyVnd,
        r.advanceVnd,
        r.netSalaryVnd,
      ].join(',')
    ),
    [
      '"TỔNG CỘNG TOÀN QUÁN"',
      '""',
      '""',
      rows.reduce((s, r) => s + r.morning, 0),
      rows.reduce((s, r) => s + r.afternoon, 0),
      rows.reduce((s, r) => s + r.evening, 0),
      rows.reduce((s, r) => s + r.night, 0),
      rows.reduce((s, r) => s + r.baseHours, 0),
      rows.reduce((s, r) => s + r.overtimeMinutes, 0),
      formatDecimalHours(rows.reduce((s, r) => s + r.adjustedMinutes, 0)),
      formatDecimalHours(totalMinutes),
      totalBaseSalary,
      totalBonus,
      totalPenalty,
      totalAdvance,
      totalNetSalary,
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
  const totalBase = rows.reduce((s, r) => s + r.baseSalaryVnd, 0);
  const totalBonus = rows.reduce((s, r) => s + r.bonusVnd, 0);
  const totalPenalty = rows.reduce((s, r) => s + r.penaltyVnd, 0);
  const totalAdvance = rows.reduce((s, r) => s + r.advanceVnd, 0);
  const totalNet = rows.reduce((s, r) => s + r.netSalaryVnd, 0);

  const lines = [
    `BILLARDS PHI THUYỀN CLUB - BẢNG TỔNG HỢP LƯƠNG (${periodLabel})`,
    '----------------------------------------------------------------',
    ...rows.map(
      (r, idx) =>
        `${idx + 1}. ${r.name} | Lương/h: ${formatVnd(r.hourlyRate)} | Giờ: ${formatVnDecimalHours(r.totalMinutes)}h | Lương CB: ${formatVnd(r.baseSalaryVnd)} | Thưởng (+): ${formatVnd(r.bonusVnd)} | Phạt (-): ${formatVnd(r.penaltyVnd)} | Ứng (-): ${formatVnd(r.advanceVnd)} | Thực nhận: ${formatVnd(r.netSalaryVnd)}`
    ),
    '----------------------------------------------------------------',
    `TỔNG CỘNG TOÀN QUÁN: ${formatVnDecimalHours(totalMins)} giờ | Lương CB: ${formatVnd(totalBase)} | Thưởng: +${formatVnd(totalBonus)} | Phạt: -${formatVnd(totalPenalty)} | Tạm ứng: -${formatVnd(totalAdvance)} | THỰC NHẬN: ${formatVnd(totalNet)}`,
  ];

  return lines.join('\n');
}
