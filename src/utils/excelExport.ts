import ExcelJS from 'exceljs';
import {
  PAYROLL_ADJUSTMENT_META,
  PayrollAdjustment,
  ShiftRecord,
  UserAccount,
} from '../types/attendance';
import {
  formatMonthLabel,
  formatVnDate,
  getCurrentMonthKey,
  normalizeStaffHourlyRate,
} from './storage';

type DeductionBucket = 'bu_hang' | 'ung_rieng' | 'no_ung_phat' | 'thuong';

function removeVietnameseAccents(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function classifyAdjustmentBucket(adj: PayrollAdjustment): DeductionBucket {
  if (adj.type === 'bonus') return 'thuong';
  const normalized = removeVietnameseAccents(adj.reason);
  if (
    normalized.includes('bu hang') ||
    normalized.includes('den hang') ||
    normalized.includes('thieu hang') ||
    normalized.includes('mat hang') ||
    normalized.includes('hong do') ||
    normalized.includes('bu nuoc')
  ) {
    return 'bu_hang';
  }
  if (
    normalized.includes('ung rieng') ||
    normalized.includes('anh tu') ||
    normalized.includes('a tu') ||
    normalized.includes('a.tu') ||
    normalized.includes('quan ly') ||
    normalized.includes('chu quan')
  ) {
    return 'ung_rieng';
  }
  return 'no_ung_phat';
}

const BUCKET_LABEL: Record<DeductionBucket, string> = {
  bu_hang: 'Bù hàng',
  ung_rieng: 'Ứng riêng (anh Tú / quản lý)',
  no_ung_phat: 'Nợ/ứng/phạt',
  thuong: 'Thưởng',
};

const THIN_BLACK_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

const TOTAL_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'medium', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

const COLORS = {
  greenHeader: 'FF92D050',
  greenSubHeader: 'FFA9D08E',
  orangeHeader: 'FFF4B084',
  yellowHeader: 'FFFFFF00',
  lightYellowTotal: 'FFFFF2CC',
  lightCreamBanner: 'FFFDF6E3',
  softGray: 'FFF5F5F5',
  redText: 'FFC00000',
  darkText: 'FF111111',
  mutedText: 'FF555555',
};

const WEEKDAY_LABELS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function columnLetter(colIndex1Based: number): string {
  let num = colIndex1Based;
  let result = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    num = Math.floor((num - 1) / 26);
  }
  return result;
}

interface StaffExportRow {
  employeeId: string;
  name: string;
  hourlyRate: number;
  fixedSalaryVnd?: number;
  isFixedSalary: boolean;
  dailyHours: Record<number, number>; // day 1..31 -> hours
  totalHours: number;
  buHang: number;
  ungRieng: number;
  noUngPhat: number;
  thuong: number;
}

function populateMonthlyPayrollSheet(
  wb: ExcelJS.Workbook,
  monthKey: string,
  staffAccounts: UserAccount[],
  records: ShiftRecord[],
  adjustments: PayrollAdjustment[]
): void {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr) || new Date().getFullYear();
  const month = Number(monthStr) || new Date().getMonth() + 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  const paddedMonth = String(month).padStart(2, '0');

  const sheetName = `Thang_${paddedMonth}_${year}`.slice(0, 31);
  const ws = wb.addWorksheet(sheetName, {
    views: [{ showGridLines: true, state: 'normal' }],
    pageSetup: {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9, // A4
      margins: {
        left: 0.25,
        right: 0.25,
        top: 0.35,
        bottom: 0.35,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  // Collect approved shift records & approved adjustments for this month
  const monthRecords = records.filter(
    (r) => r.status === 'approved' && r.workDate && r.workDate.startsWith(`${year}-${paddedMonth}-`)
  );
  const monthAdjustments = adjustments.filter(
    (a) =>
      a.status === 'approved' &&
      (a.monthKey === `${year}-${paddedMonth}` ||
        (a.effectiveDate && a.effectiveDate.startsWith(`${year}-${paddedMonth}-`)))
  );

  const staffById = new Map<string, UserAccount>();
  staffAccounts.forEach((acc) => staffById.set(acc.id, acc));

  const rowMap = new Map<string, StaffExportRow>();

  const ensureRow = (employeeId: string, fallbackName: string): StaffExportRow => {
    const existing = rowMap.get(employeeId);
    if (existing) return existing;
    const acc = staffById.get(employeeId) as
      | (UserAccount & { salaryType?: 'hourly' | 'fixed'; fixedSalaryVnd?: number })
      | undefined;
    const isFixedSalary =
      acc?.salaryType === 'fixed' && Number(acc?.fixedSalaryVnd) > 0;
    const rate = acc ? normalizeStaffHourlyRate(acc.hourlyRate) : 16000;
    const fresh: StaffExportRow = {
      employeeId,
      name: acc?.fullName || fallbackName,
      hourlyRate: rate,
      fixedSalaryVnd: isFixedSalary ? Number(acc?.fixedSalaryVnd) : undefined,
      isFixedSalary,
      dailyHours: {},
      totalHours: 0,
      buHang: 0,
      ungRieng: 0,
      noUngPhat: 0,
      thuong: 0,
    };
    rowMap.set(employeeId, fresh);
    return fresh;
  };

  staffAccounts.forEach((staff) => {
    ensureRow(staff.id, staff.fullName);
  });

  monthRecords.forEach((rec) => {
    const dayNum = Number(rec.workDate.split('-')[2]);
    if (!dayNum || dayNum < 1 || dayNum > daysInMonth) return;
    const row = ensureRow(rec.employeeId, rec.employeeName);
    const hours = Math.round(((Number(rec.totalMinutes) || 0) / 60) * 100) / 100;
    row.dailyHours[dayNum] = Math.round(((row.dailyHours[dayNum] || 0) + hours) * 100) / 100;
    row.totalHours = Math.round((row.totalHours + hours) * 100) / 100;
  });

  monthAdjustments.forEach((adj) => {
    const row = ensureRow(adj.employeeId, adj.employeeName);
    const amt = Math.max(0, Math.round(Number(adj.amountVnd) || 0));
    const bucket = classifyAdjustmentBucket(adj);
    if (bucket === 'bu_hang') row.buHang += amt;
    else if (bucket === 'ung_rieng') row.ungRieng += amt;
    else if (bucket === 'no_ung_phat') row.noUngPhat += amt;
    else if (bucket === 'thuong') row.thuong += amt;
  });

  const rows = Array.from(rowMap.values()).sort(
    (a, b) => b.totalHours - a.totalHours || a.name.localeCompare(b.name, 'vi')
  );

  // ==================== PART 1: DAILY HOURS TABLE ====================
  // Columns: A (STT), B (TÊN), C..[2+daysInMonth] (days 1..lastDay), [3+daysInMonth] (TỔNG SỐ GIỜ)
  const firstDayColIdx = 3;
  const lastDayColIdx = 2 + daysInMonth;
  const part1TotalColIdx = lastDayColIdx + 1;
  const part1TotalColLetter = columnLetter(part1TotalColIdx);

  // Row 1: Main Title Banner
  ws.mergeCells(1, 1, 1, part1TotalColIdx);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = `BILLARDS PHI THUYỀN CLUB — BẢNG CHẤM CÔNG & TỔNG KẾT TIỀN LƯƠNG THÁNG ${paddedMonth}/${year}`;
  titleCell.font = { name: 'Arial', size: 15, bold: true, color: { argb: COLORS.redText } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.lightCreamBanner } };
  ws.getRow(1).height = 30;
  for (let c = 1; c <= part1TotalColIdx; c += 1) {
    ws.getCell(1, c).border = THIN_BLACK_BORDER;
  }

  // Row 2: Subtitle / Part 1 Label
  ws.mergeCells(2, 1, 2, part1TotalColIdx);
  const subCell = ws.getCell(2, 1);
  subCell.value = `PHẦN 1: BẢNG CHI TIẾT TỔNG SỐ GIỜ LÀM THEO TỪNG NGÀY (THÁNG ${paddedMonth}/${year})`;
  subCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: COLORS.darkText } };
  subCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.softGray } };
  ws.getRow(2).height = 22;
  for (let c = 1; c <= part1TotalColIdx; c += 1) {
    ws.getCell(2, c).border = THIN_BLACK_BORDER;
  }

  // Row 3 & Row 4: Daily matrix headers (Day number + Weekday)
  ws.mergeCells(3, 1, 4, 1);
  ws.getCell(3, 1).value = 'STT';
  ws.mergeCells(3, 2, 4, 2);
  ws.getCell(3, 2).value = 'TÊN NHÂN VIÊN';
  ws.mergeCells(3, part1TotalColIdx, 4, part1TotalColIdx);
  ws.getCell(3, part1TotalColIdx).value = 'TỔNG SỐ GIỜ';

  for (let d = 1; d <= daysInMonth; d += 1) {
    const colIdx = firstDayColIdx + d - 1;
    const dateObj = new Date(year, month - 1, d);
    const wdLabel = WEEKDAY_LABELS_SHORT[dateObj.getDay()];
    const dayCell = ws.getCell(3, colIdx);
    const wdCell = ws.getCell(4, colIdx);
    dayCell.value = d;
    wdCell.value = wdLabel;

    const isWeekend = dateObj.getDay() === 0;
    dayCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: isWeekend ? COLORS.orangeHeader : COLORS.greenHeader },
    };
    wdCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: isWeekend ? COLORS.orangeHeader : COLORS.greenSubHeader },
    };
    dayCell.font = { name: 'Arial', size: 10, bold: true, color: { argb: COLORS.darkText } };
    wdCell.font = { name: 'Arial', size: 9, bold: isWeekend, color: { argb: COLORS.darkText } };
    dayCell.alignment = { horizontal: 'center', vertical: 'middle' };
    wdCell.alignment = { horizontal: 'center', vertical: 'middle' };
    dayCell.border = THIN_BLACK_BORDER;
    wdCell.border = THIN_BLACK_BORDER;
  }

  for (const colIdx of [1, 2, part1TotalColIdx]) {
    for (let r = 3; r <= 4; r += 1) {
      const cell = ws.getCell(r, colIdx);
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: COLORS.greenHeader },
      };
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: COLORS.darkText } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = THIN_BLACK_BORDER;
    }
  }
  ws.getRow(3).height = 20;
  ws.getRow(4).height = 18;

  // Part 1 Data Rows
  const part1StartRow = 5;
  const employeePart1Row = new Map<string, number>();

  rows.forEach((emp, idx) => {
    const r = part1StartRow + idx;
    employeePart1Row.set(emp.employeeId, r);
    const excelRow = ws.getRow(r);
    excelRow.height = 20;

    const sttCell = ws.getCell(r, 1);
    sttCell.value = idx + 1;
    sttCell.alignment = { horizontal: 'center', vertical: 'middle' };
    sttCell.font = { name: 'Arial', size: 10, color: { argb: COLORS.darkText } };
    sttCell.border = THIN_BLACK_BORDER;

    const nameCell = ws.getCell(r, 2);
    nameCell.value = emp.name;
    nameCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 0.5 };
    nameCell.font = { name: 'Arial', size: 10, bold: true, color: { argb: COLORS.darkText } };
    nameCell.border = THIN_BLACK_BORDER;

    for (let d = 1; d <= daysInMonth; d += 1) {
      const colIdx = firstDayColIdx + d - 1;
      const val = emp.dailyHours[d];
      const cell = ws.getCell(r, colIdx);
      if (val && val > 0) {
        cell.value = val;
        cell.numFmt = '0.0';
        cell.font = { name: 'Arial', size: 9.5, color: { argb: COLORS.darkText } };
      } else {
        cell.value = null;
      }
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = THIN_BLACK_BORDER;
      if (idx % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAFAFA' } };
      }
    }

    const totalCell = ws.getCell(r, part1TotalColIdx);
    const firstDayLet = columnLetter(firstDayColIdx);
    const lastDayLet = columnLetter(lastDayColIdx);
    totalCell.value = {
      formula: `SUM(${firstDayLet}${r}:${lastDayLet}${r})`,
      result: emp.totalHours,
    };
    totalCell.numFmt = '0.0';
    totalCell.font = { name: 'Arial', size: 10, bold: true, color: { argb: COLORS.darkText } };
    totalCell.alignment = { horizontal: 'center', vertical: 'middle' };
    totalCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAEB' } };
    totalCell.border = THIN_BLACK_BORDER;
  });

  // Part 1 Footer Total Row ("TỔNG SỐ GIỜ")
  const part1EndRow = part1StartRow + rows.length - 1;
  const part1TotalRow = part1StartRow + Math.max(rows.length, 1);

  ws.mergeCells(part1TotalRow, 1, part1TotalRow, 2);
  const p1Label = ws.getCell(part1TotalRow, 1);
  p1Label.value = 'TỔNG SỐ GIỜ';
  p1Label.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: COLORS.redText } };
  p1Label.alignment = { horizontal: 'center', vertical: 'middle' };
  p1Label.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.lightYellowTotal } };
  ws.getCell(part1TotalRow, 1).border = TOTAL_BORDER;
  ws.getCell(part1TotalRow, 2).border = TOTAL_BORDER;

  for (let d = 1; d <= daysInMonth; d += 1) {
    const colIdx = firstDayColIdx + d - 1;
    const colLet = columnLetter(colIdx);
    const sumForDay = rows.reduce((s, emp) => s + (emp.dailyHours[d] || 0), 0);
    const cell = ws.getCell(part1TotalRow, colIdx);
    if (rows.length > 0) {
      cell.value = {
        formula: `SUM(${colLet}${part1StartRow}:${colLet}${part1EndRow})`,
        result: Math.round(sumForDay * 100) / 100,
      };
    } else {
      cell.value = 0;
    }
    cell.numFmt = '0.0';
    cell.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: COLORS.darkText } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.lightYellowTotal } };
    cell.border = TOTAL_BORDER;
  }

  const grandHours = rows.reduce((s, emp) => s + emp.totalHours, 0);
  const p1GrandCell = ws.getCell(part1TotalRow, part1TotalColIdx);
  if (rows.length > 0) {
    p1GrandCell.value = {
      formula: `SUM(${part1TotalColLetter}${part1StartRow}:${part1TotalColLetter}${part1EndRow})`,
      result: Math.round(grandHours * 100) / 100,
    };
  } else {
    p1GrandCell.value = 0;
  }
  p1GrandCell.numFmt = '0.0';
  p1GrandCell.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: COLORS.redText } };
  p1GrandCell.alignment = { horizontal: 'center', vertical: 'middle' };
  p1GrandCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.lightYellowTotal } };
  p1GrandCell.border = TOTAL_BORDER;
  ws.getRow(part1TotalRow).height = 24;

  // ==================== PART 2: SIDE-BY-SIDE PAYROLL SUMMARY ====================
  // Left Main Table: A..H (8 cols)
  //   A: STT | B: TÊN | C: TIỀN/TIẾNG | D: TỔNG GIỜ | E: SỐ TIỀN | F: Trừ lại | G: Cộng thêm | H: THỰC NHẬN
  // Spacer: I (col 9)
  // Right Detail Table: J..M (4 cols)
  //   J: Bù hàng | K: Ứng riêng (anh Tú / quản lý) | L: Nợ/ứng/phạt | M: Thưởng

  const p2GroupRow = part1TotalRow + 2;
  const p2HeaderRow = p2GroupRow + 1;
  ws.getRow(part1TotalRow + 1).height = 16;

  // Left section title banner (A..H)
  ws.mergeCells(p2GroupRow, 1, p2GroupRow, 8);
  const p2Title = ws.getCell(p2GroupRow, 1);
  p2Title.value = `TỔNG KẾT TIỀN LƯƠNG NHÂN VIÊN — THÁNG ${paddedMonth}/${year}`;
  p2Title.font = { name: 'Arial', size: 13, bold: true, color: { argb: COLORS.redText } };
  p2Title.alignment = { horizontal: 'center', vertical: 'middle' };
  p2Title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.lightCreamBanner } };
  for (let c = 1; c <= 8; c += 1) {
    ws.getCell(p2GroupRow, c).border = THIN_BLACK_BORDER;
  }

  // Right table group headers: "Trừ lại" (J..L) and "Cộng thêm" (M)
  ws.mergeCells(p2GroupRow, 10, p2GroupRow, 12);
  const deductGroupCell = ws.getCell(p2GroupRow, 10);
  deductGroupCell.value = 'Trừ lại';
  deductGroupCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: COLORS.darkText } };
  deductGroupCell.alignment = { horizontal: 'center', vertical: 'middle' };
  deductGroupCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.orangeHeader } };
  for (let c = 10; c <= 12; c += 1) {
    ws.getCell(p2GroupRow, c).border = THIN_BLACK_BORDER;
  }

  const addGroupCell = ws.getCell(p2GroupRow, 13);
  addGroupCell.value = 'Cộng thêm';
  addGroupCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: COLORS.darkText } };
  addGroupCell.alignment = { horizontal: 'center', vertical: 'middle' };
  addGroupCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.orangeHeader } };
  addGroupCell.border = THIN_BLACK_BORDER;
  ws.getRow(p2GroupRow).height = 26;

  // Column headers for Left Main Table (A..H)
  const leftHeaders = [
    'STT',
    'TÊN',
    'TIỀN/TIẾNG',
    'TỔNG GIỜ',
    'SỐ TIỀN',
    'Trừ lại',
    'Cộng thêm',
    'THỰC NHẬN',
  ];
  leftHeaders.forEach((label, idx) => {
    const colIdx = idx + 1;
    const cell = ws.getCell(p2HeaderRow, colIdx);
    cell.value = label;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.greenHeader } };
    cell.font = {
      name: 'Arial',
      size: 10,
      bold: true,
      color: { argb: label === 'THỰC NHẬN' ? COLORS.redText : COLORS.darkText },
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = THIN_BLACK_BORDER;
  });

  // Column headers for Right Detail Table (J..M)
  const rightHeaders: Array<{ col: number; label: string; color: string }> = [
    { col: 10, label: 'Bù hàng', color: COLORS.greenHeader },
    { col: 11, label: 'Ứng riêng\n(anh Tú / quản lý)', color: COLORS.greenHeader },
    { col: 12, label: 'Nợ/ứng/phạt', color: COLORS.greenHeader },
    { col: 13, label: 'Thưởng', color: COLORS.yellowHeader },
  ];
  rightHeaders.forEach(({ col, label, color }) => {
    const cell = ws.getCell(p2HeaderRow, col);
    cell.value = label;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: COLORS.darkText } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = THIN_BLACK_BORDER;
  });
  ws.getRow(p2HeaderRow).height = 30;

  // Part 2 Data Rows
  const p2StartRow = p2HeaderRow + 1;
  let sumBaseSalary = 0;
  let sumDeduct = 0;
  let sumAdd = 0;
  let sumNet = 0;
  let sumBuHang = 0;
  let sumUngRieng = 0;
  let sumNoUngPhat = 0;
  let sumThuong = 0;

  rows.forEach((emp, idx) => {
    const r = p2StartRow + idx;
    const p1Row = employeePart1Row.get(emp.employeeId) ?? part1StartRow;
    ws.getRow(r).height = 22;

    const baseSalary = emp.isFixedSalary
      ? Math.round(emp.fixedSalaryVnd || 0)
      : Math.round(emp.totalHours * emp.hourlyRate);
    const totalDeduct = emp.buHang + emp.ungRieng + emp.noUngPhat;
    const totalAdd = emp.thuong;
    const netSalary = baseSalary - totalDeduct + totalAdd;

    sumBaseSalary += baseSalary;
    sumDeduct += totalDeduct;
    sumAdd += totalAdd;
    sumNet += netSalary;
    sumBuHang += emp.buHang;
    sumUngRieng += emp.ungRieng;
    sumNoUngPhat += emp.noUngPhat;
    sumThuong += emp.thuong;

    const rowBg = idx % 2 === 1 ? 'FFFAFAFA' : 'FFFFFFFF';

    // A: STT
    const cStt = ws.getCell(r, 1);
    cStt.value = idx + 1;
    cStt.alignment = { horizontal: 'center', vertical: 'middle' };
    cStt.font = { name: 'Arial', size: 10, color: { argb: COLORS.darkText } };
    cStt.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
    cStt.border = THIN_BLACK_BORDER;

    // B: TÊN
    const cName = ws.getCell(r, 2);
    cName.value = emp.name;
    cName.alignment = { horizontal: 'left', vertical: 'middle', indent: 0.5 };
    cName.font = { name: 'Arial', size: 10, bold: true, color: { argb: COLORS.darkText } };
    cName.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
    cName.border = THIN_BLACK_BORDER;

    // C: TIỀN/TIẾNG (supports numeric hourly rate or "Cố định")
    const cRate = ws.getCell(r, 3);
    if (emp.isFixedSalary) {
      cRate.value = 'Cố định';
      cRate.alignment = { horizontal: 'center', vertical: 'middle' };
      cRate.font = { name: 'Arial', size: 10, bold: true, color: { argb: COLORS.redText } };
    } else {
      cRate.value = emp.hourlyRate;
      cRate.numFmt = '#,##0';
      cRate.alignment = { horizontal: 'right', vertical: 'middle' };
      cRate.font = { name: 'Arial', size: 10, color: { argb: COLORS.darkText } };
    }
    cRate.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
    cRate.border = THIN_BLACK_BORDER;

    // D: TỔNG GIỜ (linked formula to Part 1)
    const cHours = ws.getCell(r, 4);
    cHours.value = {
      formula: `${part1TotalColLetter}${p1Row}`,
      result: emp.totalHours,
    };
    cHours.numFmt = '0.0';
    cHours.alignment = { horizontal: 'center', vertical: 'middle' };
    cHours.font = { name: 'Arial', size: 10, bold: true, color: { argb: COLORS.darkText } };
    cHours.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
    cHours.border = THIN_BLACK_BORDER;

    // E: SỐ TIỀN (Excel formula: fixed amount OR hourlyRate * totalHours)
    const cBase = ws.getCell(r, 5);
    cBase.value = emp.isFixedSalary
      ? baseSalary
      : {
          formula: `IF(ISNUMBER(C${r}),ROUND(C${r}*D${r},0),${baseSalary})`,
          result: baseSalary,
        };
    cBase.numFmt = '#,##0';
    cBase.alignment = { horizontal: 'right', vertical: 'middle' };
    cBase.font = { name: 'Arial', size: 10, color: { argb: COLORS.darkText } };
    cBase.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
    cBase.border = THIN_BLACK_BORDER;

    // F: Trừ lại (linked formula SUM(J:L))
    const cDed = ws.getCell(r, 6);
    cDed.value = {
      formula: `SUM(J${r}:L${r})`,
      result: totalDeduct,
    };
    cDed.numFmt = '#,##0';
    cDed.alignment = { horizontal: 'right', vertical: 'middle' };
    cDed.font = {
      name: 'Arial',
      size: 10,
      bold: totalDeduct > 0,
      color: { argb: totalDeduct > 0 ? COLORS.redText : COLORS.mutedText },
    };
    cDed.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
    cDed.border = THIN_BLACK_BORDER;

    // G: Cộng thêm (linked formula M{r})
    const cAdd = ws.getCell(r, 7);
    cAdd.value = {
      formula: `M${r}`,
      result: totalAdd,
    };
    cAdd.numFmt = '#,##0';
    cAdd.alignment = { horizontal: 'right', vertical: 'middle' };
    cAdd.font = {
      name: 'Arial',
      size: 10,
      bold: totalAdd > 0,
      color: { argb: totalAdd > 0 ? COLORS.redText : COLORS.mutedText },
    };
    cAdd.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
    cAdd.border = THIN_BLACK_BORDER;

    // H: THỰC NHẬN (= SỐ TIỀN - Trừ lại + Cộng thêm)
    const cNet = ws.getCell(r, 8);
    cNet.value = {
      formula: `E${r}-F${r}+G${r}`,
      result: netSalary,
    };
    cNet.numFmt = '#,##0';
    cNet.alignment = { horizontal: 'right', vertical: 'middle' };
    cNet.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: COLORS.redText } };
    cNet.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBE6' } };
    cNet.border = THIN_BLACK_BORDER;

    // Right Detail Table cells (J..M)
    const rightValues = [
      { col: 10, value: emp.buHang },
      { col: 11, value: emp.ungRieng },
      { col: 12, value: emp.noUngPhat },
      { col: 13, value: emp.thuong },
    ];
    rightValues.forEach(({ col, value }) => {
      const cell = ws.getCell(r, col);
      cell.value = value > 0 ? value : 0;
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.font = {
        name: 'Arial',
        size: 10,
        bold: value > 0,
        color: { argb: value > 0 ? COLORS.redText : COLORS.mutedText },
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
      cell.border = THIN_BLACK_BORDER;
    });
  });

  // Part 2 Bottom Total Row (synchronized light yellow row for both left & right tables)
  const p2EndRow = p2StartRow + rows.length - 1;
  const p2TotalRow = p2StartRow + Math.max(rows.length, 1);
  ws.getRow(p2TotalRow).height = 25;

  ws.mergeCells(p2TotalRow, 1, p2TotalRow, 3);
  const p2TotLabel = ws.getCell(p2TotalRow, 1);
  p2TotLabel.value = 'TỔNG CỘNG';
  p2TotLabel.font = { name: 'Arial', size: 11, bold: true, color: { argb: COLORS.redText } };
  p2TotLabel.alignment = { horizontal: 'center', vertical: 'middle' };
  for (let c = 1; c <= 3; c += 1) {
    const cell = ws.getCell(p2TotalRow, c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.lightYellowTotal } };
    cell.border = TOTAL_BORDER;
  }

  const p2SumCols: Array<{ col: number; fmt: string; result: number; red?: boolean }> = [
    { col: 4, fmt: '0.0', result: Math.round(grandHours * 100) / 100 },
    { col: 5, fmt: '#,##0', result: sumBaseSalary },
    { col: 6, fmt: '#,##0', result: sumDeduct, red: sumDeduct > 0 },
    { col: 7, fmt: '#,##0', result: sumAdd, red: sumAdd > 0 },
    { col: 8, fmt: '#,##0', result: sumNet, red: true },
    { col: 10, fmt: '#,##0', result: sumBuHang, red: sumBuHang > 0 },
    { col: 11, fmt: '#,##0', result: sumUngRieng, red: sumUngRieng > 0 },
    { col: 12, fmt: '#,##0', result: sumNoUngPhat, red: sumNoUngPhat > 0 },
    { col: 13, fmt: '#,##0', result: sumThuong, red: sumThuong > 0 },
  ];

  p2SumCols.forEach(({ col, fmt, result, red }) => {
    const letCol = columnLetter(col);
    const cell = ws.getCell(p2TotalRow, col);
    if (rows.length > 0) {
      cell.value = {
        formula: `SUM(${letCol}${p2StartRow}:${letCol}${p2EndRow})`,
        result,
      };
    } else {
      cell.value = 0;
    }
    cell.numFmt = fmt;
    cell.alignment = { horizontal: col === 4 ? 'center' : 'right', vertical: 'middle' };
    cell.font = {
      name: 'Arial',
      size: col === 8 ? 11 : 10,
      bold: true,
      color: { argb: red ? COLORS.redText : COLORS.darkText },
    };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.lightYellowTotal } };
    cell.border = TOTAL_BORDER;
  });

  // Set carefully balanced column widths so nothing truncates with ###
  const maxNameLen = rows.reduce((max, r) => Math.max(max, r.name.length), 16);
  ws.getColumn(1).width = 6; // STT
  ws.getColumn(2).width = Math.max(22, Math.min(34, maxNameLen + 5)); // TÊN
  ws.getColumn(3).width = 13; // TIỀN/TIẾNG / Ngày 1
  ws.getColumn(4).width = 11; // TỔNG GIỜ / Ngày 2
  ws.getColumn(5).width = 15; // SỐ TIỀN / Ngày 3
  ws.getColumn(6).width = 13; // Trừ lại / Ngày 4
  ws.getColumn(7).width = 13; // Cộng thêm / Ngày 5
  ws.getColumn(8).width = 16; // THỰC NHẬN / Ngày 6
  ws.getColumn(9).width = 5.5; // Spacer between Left & Right tables (and Day 7)
  ws.getColumn(10).width = 13; // Bù hàng / Ngày 8
  ws.getColumn(11).width = 20; // Ứng riêng (anh Tú / quản lý) / Ngày 9
  ws.getColumn(12).width = 14; // Nợ/ứng/phạt / Ngày 10
  ws.getColumn(13).width = 14; // Thưởng / Ngày 11

  for (let c = 14; c <= part1TotalColIdx; c += 1) {
    ws.getColumn(c).width = c === part1TotalColIdx ? 13 : 5.5;
  }

  // Footnote explaining formulas & buckets
  const noteRow = p2TotalRow + 2;
  ws.mergeCells(noteRow, 1, noteRow, 13);
  const noteCell = ws.getCell(noteRow, 1);
  noteCell.value =
    'Ghi chú: Toàn bộ cột TỔNG GIỜ, SỐ TIỀN, Trừ lại, Cộng thêm, THỰC NHẬN và dòng TỔNG CỘNG đều sử dụng công thức Excel tự động. Phân loại khoản trừ dựa theo nội dung ghi chú (Bù hàng / Ứng riêng anh Tú / Nợ-ứng-phạt) — xem chi tiết ở sheet Chi_Tiet_Dieu_Chinh.';
  noteCell.font = { name: 'Arial', size: 9, italic: true, color: { argb: COLORS.mutedText } };
  noteCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  ws.getRow(noteRow).height = 24;
}

function populateAdjustmentsAuditSheet(
  wb: ExcelJS.Workbook,
  months: string[],
  adjustments: PayrollAdjustment[]
): void {
  const monthSet = new Set(months);
  const filtered = adjustments
    .filter((a) => {
      if (a.status !== 'approved') return false;
      const m = a.monthKey || (a.effectiveDate ? a.effectiveDate.slice(0, 7) : '');
      return monthSet.has(m);
    })
    .sort((a, b) => (a.effectiveDate || '').localeCompare(b.effectiveDate || ''));

  const ws = wb.addWorksheet('Chi_Tiet_Dieu_Chinh', {
    views: [{ showGridLines: true }],
  });

  ws.mergeCells('A1:G1');
  const title = ws.getCell('A1');
  title.value = 'CHI TIẾT CÁC KHOẢN TẠM ỨNG, BÙ HÀNG, PHẠT & THƯỞNG ĐÃ DUYỆT';
  title.font = { name: 'Arial', size: 13, bold: true, color: { argb: COLORS.redText } };
  title.alignment = { horizontal: 'center', vertical: 'middle' };
  title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.lightCreamBanner } };
  ws.getRow(1).height = 28;
  for (let c = 1; c <= 7; c += 1) ws.getCell(1, c).border = THIN_BLACK_BORDER;

  const headers = [
    'STT',
    'Ngày',
    'Tháng',
    'Nhân viên',
    'Loại khoản',
    'Cột tổng hợp Excel',
    'Số tiền (VNĐ)',
  ];
  const headerWithReason = [...headers, 'Nội dung / Lý do'];
  ws.getRow(2).height = 24;
  headerWithReason.forEach((h, i) => {
    const cell = ws.getCell(2, i + 1);
    cell.value = h;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.greenHeader } };
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: COLORS.darkText } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = THIN_BLACK_BORDER;
  });

  filtered.forEach((adj, idx) => {
    const r = 3 + idx;
    const bucket = classifyAdjustmentBucket(adj);
    const meta = PAYROLL_ADJUSTMENT_META[adj.type];
    ws.getRow(r).height = 20;

    const vals: Array<string | number> = [
      idx + 1,
      formatVnDate(adj.effectiveDate),
      formatMonthLabel(adj.monthKey || adj.effectiveDate.slice(0, 7)),
      adj.employeeName,
      meta.label,
      BUCKET_LABEL[bucket],
      adj.amountVnd,
      adj.reason,
    ];
    vals.forEach((v, i) => {
      const cell = ws.getCell(r, i + 1);
      cell.value = v;
      cell.border = THIN_BLACK_BORDER;
      cell.font = {
        name: 'Arial',
        size: 10,
        bold: i === 6,
        color: { argb: i === 6 ? COLORS.redText : COLORS.darkText },
      };
      if (i === 6) {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else if (i === 0 || i === 1 || i === 2) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      }
    });
  });

  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 13;
  ws.getColumn(3).width = 15;
  ws.getColumn(4).width = 24;
  ws.getColumn(5).width = 16;
  ws.getColumn(6).width = 28;
  ws.getColumn(7).width = 16;
  ws.getColumn(8).width = 36;
}

/**
 * Generates and downloads a formatted Excel (.xlsx) workbook containing:
 * - Part 1: Daily worked hours matrix with SUM formulas & bold total row
 * - Part 2: Side-by-side Employee Payroll Summary + Deductions/Bonuses detail with real Excel formulas
 * - Audit sheet: Itemized approved advances, bonuses & penalties
 */
export async function exportPayrollExcelWorkbook(params: {
  monthFilter: string;
  staffAccounts: UserAccount[];
  records: ShiftRecord[];
  adjustments: PayrollAdjustment[];
}): Promise<{ fileName: string; sheetCount: number }> {
  const { monthFilter, staffAccounts, records, adjustments } = params;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Billards Phi Thuyền Club';
  wb.created = new Date();

  let targetMonths: string[] = [];
  if (monthFilter !== 'all' && /^\d{4}-\d{2}$/.test(monthFilter)) {
    targetMonths = [monthFilter];
  } else {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.workDate && r.workDate.length >= 7) set.add(r.workDate.slice(0, 7));
    });
    adjustments.forEach((a) => {
      const m = a.monthKey || (a.effectiveDate ? a.effectiveDate.slice(0, 7) : '');
      if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
    });
    if (set.size === 0) set.add(getCurrentMonthKey());
    targetMonths = Array.from(set).sort().reverse();
  }

  targetMonths.forEach((monthKey) => {
    populateMonthlyPayrollSheet(wb, monthKey, staffAccounts, records, adjustments);
  });

  populateAdjustmentsAuditSheet(wb, targetMonths, adjustments);

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const suffix = monthFilter === 'all' ? 'tat-ca-thang' : monthFilter;
  const fileName = `PT-Billiards-Bang-Luong-${suffix}.xlsx`;
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { fileName, sheetCount: targetMonths.length };
}
