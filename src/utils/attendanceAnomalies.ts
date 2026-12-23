import { SHIFT_META, ShiftId, ShiftRecord, WeeklyAssignment } from '../types/attendance';

export interface RecordAnomalyInfo {
  recordId: string;
  isUnknownName: boolean;
  unknownShifts: ShiftId[];
  isDuplicate: boolean;
  duplicateCount: number;
  duplicateDetail: string;
  hasAnomaly: boolean;
}

export interface AnomalySummary {
  byRecordId: Map<string, RecordAnomalyInfo>;
  totalAnomalies: number;
  unknownCount: number;
  duplicateCount: number;
}

export interface DuplicateShiftLockInfo {
  record: ShiftRecord;
  shiftId: ShiftId;
  createdAt: number;
  status: 'pending' | 'approved';
}

export function normalizeNameKey(name: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Checks whether a given employee matches a weekly assignment entry by UID or exact normalized name.
 */
function assignmentMatchesEmployee(
  assignment: WeeklyAssignment,
  employeeId: string,
  employeeName: string
): boolean {
  if (assignment.employeeId && employeeId && assignment.employeeId === employeeId) {
    return true;
  }
  const aName = normalizeNameKey(assignment.employeeName);
  const eName = normalizeNameKey(employeeName);
  return Boolean(aName && eName && aName === eName);
}

/**
 * Returns a map of ShiftId -> lock info for all shifts that the user already clocked in
 * (status 'pending' or 'approved') on the specified workDate.
 * Rejected records intentionally do NOT lock the shift so staff can resubmit corrected slips.
 */
export function getLockedShiftsForDate(
  records: ShiftRecord[],
  employeeId: string,
  workDate: string
): Map<ShiftId, DuplicateShiftLockInfo> {
  const locked = new Map<ShiftId, DuplicateShiftLockInfo>();
  if (!workDate || !employeeId) return locked;

  // Sort oldest-first so the earliest valid check-in timestamp is shown cleanly
  const sorted = [...records]
    .filter(
      (r) =>
        r.employeeId === employeeId &&
        r.workDate === workDate &&
        (r.status === 'pending' || r.status === 'approved') &&
        r.entryMode !== 'custom_time'
    )
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

  sorted.forEach((rec) => {
    (rec.shifts || []).forEach((shiftId) => {
      if (!locked.has(shiftId)) {
        locked.set(shiftId, {
          record: rec,
          shiftId,
          createdAt: rec.createdAt || 0,
          status: rec.status === 'approved' ? 'approved' : 'pending',
        });
      }
    });
  });

  return locked;
}

/**
 * Cross-references attendance records against official weekly_assignments and checks for:
 * 1. "TÊN LẠ - KHÔNG CÓ TRONG LỊCH" (employee not assigned on that date/shift)
 * 2. "CHẤM DƯ (Trùng X lần)" (2+ active pending/approved slips on the same employee + date + shift)
 */
export function detectAttendanceAnomalies(
  records: ShiftRecord[],
  assignments: WeeklyAssignment[]
): AnomalySummary {
  const byRecordId = new Map<string, RecordAnomalyInfo>();

  // Index assignments by workDate for fast lookup
  const assignmentsByDate = new Map<string, WeeklyAssignment[]>();
  assignments.forEach((a) => {
    if (!a.workDate) return;
    const list = assignmentsByDate.get(a.workDate) ?? [];
    list.push(a);
    assignmentsByDate.set(a.workDate, list);
  });

  // Track duplicate counts strictly among active (pending/approved) records
  const shiftOccurrenceCounts = new Map<string, number>();
  const customRangeOccurrenceCounts = new Map<string, number>();

  records.forEach((rec) => {
    if (rec.status === 'rejected') return;
    const empKey = rec.employeeId || normalizeNameKey(rec.employeeName);
    if (!empKey || !rec.workDate) return;

    if (rec.entryMode === 'custom_time') {
      const rangeKey = `${empKey}__${rec.workDate}__custom__${rec.startTime || ''}__${rec.endTime || ''}`;
      customRangeOccurrenceCounts.set(
        rangeKey,
        (customRangeOccurrenceCounts.get(rangeKey) ?? 0) + 1
      );
    } else {
      (rec.shifts || []).forEach((shiftId) => {
        const slotKey = `${empKey}__${rec.workDate}__${shiftId}`;
        shiftOccurrenceCounts.set(slotKey, (shiftOccurrenceCounts.get(slotKey) ?? 0) + 1);
      });
    }
  });

  let totalAnomalies = 0;
  let unknownCount = 0;
  let duplicateCount = 0;

  records.forEach((rec) => {
    // Rejected slips are already handled/dismissed: never flag or count them as anomalies
    if (rec.status === 'rejected') {
      byRecordId.set(rec.id, {
        recordId: rec.id,
        isUnknownName: false,
        unknownShifts: [],
        isDuplicate: false,
        duplicateCount: 1,
        duplicateDetail: '',
        hasAnomaly: false,
      });
      return;
    }

    const dayAssignments = assignmentsByDate.get(rec.workDate) ?? [];
    const empKey = rec.employeeId || normalizeNameKey(rec.employeeName);

    let isUnknownName = false;
    const unknownShifts: ShiftId[] = [];

    if (rec.entryMode === 'custom_time') {
      // Custom-time slip: flag if employee has NO assignment at all on that date
      const hasAnyOnDay = dayAssignments.some((a) =>
        assignmentMatchesEmployee(a, rec.employeeId, rec.employeeName)
      );
      if (!hasAnyOnDay) {
        isUnknownName = true;
      }
    } else {
      const shifts = rec.shifts || [];
      if (shifts.length === 0) {
        const hasAnyOnDay = dayAssignments.some((a) =>
          assignmentMatchesEmployee(a, rec.employeeId, rec.employeeName)
        );
        if (!hasAnyOnDay) isUnknownName = true;
      } else {
        shifts.forEach((shiftId) => {
          const matched = dayAssignments.some(
            (a) =>
              a.shiftId === shiftId &&
              assignmentMatchesEmployee(a, rec.employeeId, rec.employeeName)
          );
          if (!matched) {
            isUnknownName = true;
            unknownShifts.push(shiftId);
          }
        });
      }
    }

    let isDuplicate = false;
    let maxDupCount = 1;
    const dupLabels: string[] = [];

    if (empKey && rec.workDate) {
      if (rec.entryMode === 'custom_time') {
        const rangeKey = `${empKey}__${rec.workDate}__custom__${rec.startTime || ''}__${rec.endTime || ''}`;
        const count = customRangeOccurrenceCounts.get(rangeKey) ?? 0;
        if (count >= 2) {
          isDuplicate = true;
          maxDupCount = Math.max(maxDupCount, count);
          dupLabels.push(`điều chỉnh ${rec.startTime || ''}-${rec.endTime || ''}`);
        }
      } else {
        (rec.shifts || []).forEach((shiftId) => {
          const slotKey = `${empKey}__${rec.workDate}__${shiftId}`;
          const count = shiftOccurrenceCounts.get(slotKey) ?? 0;
          if (count >= 2) {
            isDuplicate = true;
            maxDupCount = Math.max(maxDupCount, count);
            dupLabels.push(SHIFT_META[shiftId]?.label || shiftId);
          }
        });
      }
    }

    const hasAnomaly = isUnknownName || isDuplicate;
    if (hasAnomaly) {
      totalAnomalies += 1;
      if (isUnknownName) unknownCount += 1;
      if (isDuplicate) duplicateCount += 1;
    }

    byRecordId.set(rec.id, {
      recordId: rec.id,
      isUnknownName,
      unknownShifts,
      isDuplicate,
      duplicateCount: maxDupCount,
      duplicateDetail: dupLabels.join(', '),
      hasAnomaly,
    });
  });

  return {
    byRecordId,
    totalAnomalies,
    unknownCount,
    duplicateCount,
  };
}

export function formatTimeClockVi(timestampMs: number): string {
  if (!timestampMs) return '';
  const d = new Date(timestampMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} (${dd}/${mo})`;
}
