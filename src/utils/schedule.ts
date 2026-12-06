import { ShiftId } from '../types/attendance';

export interface WeekDayColumn {
  dateIso: string; // YYYY-MM-DD
  dayIndex: number; // 0..6 (Mon..Sun)
  dayLabel: string; // 'Thứ 2', ..., 'Chủ Nhật'
  shortDate: string; // '30/11'
  headerLabel: string; // 'Thứ 2 (30/11)'
}

const WEEKDAY_LABELS = [
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
  'Chủ Nhật',
] as const;

function parseLocalIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatLocalIso(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getMondayIsoDate(input?: Date | string): string {
  const base =
    typeof input === 'string'
      ? parseLocalIso(input)
      : input
        ? new Date(input.getFullYear(), input.getMonth(), input.getDate())
        : new Date();

  const day = base.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffToMonday);
  return formatLocalIso(monday);
}

export function shiftWeekIsoDate(mondayIso: string, deltaWeeks: number): string {
  const monday = parseLocalIso(mondayIso);
  const shifted = new Date(
    monday.getFullYear(),
    monday.getMonth(),
    monday.getDate() + deltaWeeks * 7
  );
  return formatLocalIso(shifted);
}

export function getWeekDays(mondayIso: string): WeekDayColumn[] {
  const monday = parseLocalIso(mondayIso);
  return WEEKDAY_LABELS.map((dayLabel, idx) => {
    const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
    const dateIso = formatLocalIso(dt);
    const dd = String(dt.getDate()).padStart(2, '0');
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const shortDate = `${dd}/${mm}`;
    return {
      dateIso,
      dayIndex: idx,
      dayLabel,
      shortDate,
      headerLabel: `${dayLabel} (${shortDate})`,
    };
  });
}

export function formatWeekRangeLabel(mondayIso: string): string {
  const monday = parseLocalIso(mondayIso);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const fmt = (d: Date) =>
    `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  return `${fmt(monday)} – ${fmt(sunday)}`;
}

export function buildSlotDocId(workDate: string, shiftId: ShiftId, employeeId: string): string {
  const safeEmp = employeeId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'staff';
  return `${workDate}_${shiftId}_${safeEmp}`;
}

export function slugifyCustomEmployeeId(name: string): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `custom_${normalized || Date.now().toString(36)}`;
}

export function formatWorkDateWeekdayShort(isoDate: string): string {
  if (!isoDate || isoDate.length < 10) return isoDate;
  const dt = parseLocalIso(isoDate);
  const jsDay = dt.getDay(); // 0=Sun..6=Sat
  const label = jsDay === 0 ? 'Chủ Nhật' : `Thứ ${jsDay + 1}`;
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  return `${label} (${dd}/${mm})`;
}

export function formatWorkDateWeekdayFull(isoDate: string): string {
  if (!isoDate || isoDate.length < 10) return isoDate;
  const dt = parseLocalIso(isoDate);
  const jsDay = dt.getDay();
  const label = jsDay === 0 ? 'Chủ Nhật' : `Thứ ${jsDay + 1}`;
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  return `${label} (${dd}/${mm}/${dt.getFullYear()})`;
}

export function formatDateTimeShort(ms: number): string {
  if (!ms) return '';
  const dt = new Date(ms);
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${hh}:${min} · ${dd}/${mm}/${yyyy}`;
}

