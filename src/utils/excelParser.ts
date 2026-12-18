import * as XLSX from 'xlsx';
import type {
  ColumnDataType,
  ColumnProfile,
  ParsedSheet,
  ParsedWorkbook,
} from '../types/excel';

export function indexToColumnLetter(index: number): string {
  let letter = '';
  let n = index;
  while (n >= 0) {
    letter = String.fromCharCode((n % 26) + 65) + letter;
    n = Math.floor(n / 26) - 1;
  }
  return letter;
}

function formatCellValue(raw: unknown): string | number | boolean | null {
  if (raw === null || raw === undefined || raw === '') {
    return null;
  }
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    const yyyy = raw.getFullYear();
    const mm = String(raw.getMonth() + 1).padStart(2, '0');
    const dd = String(raw.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'boolean') {
    return raw;
  }
  const str = String(raw).trim();
  return str === '' ? null : str;
}

function isIsoDateLike(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(value);
}

function parseLooseNumber(val: string | number | boolean | null): number | null {
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[,\s]/g, '');
    if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
      const parsed = Number(cleaned);
      return Number.isFinite(parsed) ? parsed : null;
    }
  }
  return null;
}

function profileColumn(
  colIndex: number,
  name: string,
  rows: (string | number | boolean | null)[][]
): ColumnProfile {
  let nonEmptyCount = 0;
  let emptyCount = 0;
  let numCount = 0;
  let dateCount = 0;
  let boolCount = 0;
  let textCount = 0;

  const uniqueSet = new Set<string>();
  const samples: string[] = [];
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;

  for (let r = 0; r < rows.length; r++) {
    const val = rows[r]?.[colIndex] ?? null;
    if (val === null || val === '') {
      emptyCount++;
      continue;
    }

    nonEmptyCount++;
    const strVal = String(val);
    if (uniqueSet.size < 5000) {
      uniqueSet.add(strVal);
    }
    if (samples.length < 4 && !samples.includes(strVal)) {
      samples.push(strVal);
    }

    if (typeof val === 'boolean') {
      boolCount++;
    } else if (typeof val === 'number') {
      numCount++;
      sum += val;
      if (val < min) min = val;
      if (val > max) max = val;
    } else if (isIsoDateLike(strVal)) {
      dateCount++;
    } else {
      const numericCandidate = parseLooseNumber(val);
      if (numericCandidate !== null && strVal.length <= 18) {
        numCount++;
        sum += numericCandidate;
        if (numericCandidate < min) min = numericCandidate;
        if (numericCandidate > max) max = numericCandidate;
      } else {
        textCount++;
      }
    }
  }

  let type: ColumnDataType = 'empty';
  if (nonEmptyCount > 0) {
    const typesPresent = [
      numCount > 0 ? 'number' : null,
      dateCount > 0 ? 'date' : null,
      boolCount > 0 ? 'boolean' : null,
      textCount > 0 ? 'text' : null,
    ].filter(Boolean) as ColumnDataType[];

    if (typesPresent.length === 1) {
      type = typesPresent[0];
    } else if (numCount / nonEmptyCount >= 0.85) {
      type = 'number';
    } else if (dateCount / nonEmptyCount >= 0.85) {
      type = 'date';
    } else {
      type = 'mixed';
    }
  }

  const profile: ColumnProfile = {
    index: colIndex,
    name,
    letter: indexToColumnLetter(colIndex),
    type,
    nonEmptyCount,
    emptyCount,
    uniqueCount: uniqueSet.size,
    sampleValues: samples,
  };

  if (numCount > 0 && (type === 'number' || numCount >= nonEmptyCount * 0.5)) {
    profile.sum = Math.round(sum * 1000) / 1000;
    profile.avg = Math.round((sum / numCount) * 1000) / 1000;
    profile.min = min;
    profile.max = max;
  }

  return profile;
}

export function parseWorkbookBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  fileSize: number
): ParsedWorkbook {
  const wb = XLSX.read(buffer, {
    type: 'array',
    cellDates: true,
    cellNF: false,
    cellText: false,
  });

  if (!wb.SheetNames || wb.SheetNames.length === 0) {
    throw new Error('Tệp Excel không chứa trang tính (sheet) nào.');
  }

  const sheets: ParsedSheet[] = wb.SheetNames.map((sheetName) => {
    const worksheet = wb.Sheets[sheetName];
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      defval: null,
      blankrows: false,
      raw: true,
    });

    if (!aoa || aoa.length === 0) {
      return {
        name: sheetName,
        rowCount: 0,
        colCount: 0,
        headers: [],
        rows: [],
        columns: [],
      };
    }

    const maxCols = aoa.reduce((acc, row) => Math.max(acc, Array.isArray(row) ? row.length : 0), 0);
    if (maxCols === 0) {
      return {
        name: sheetName,
        rowCount: 0,
        colCount: 0,
        headers: [],
        rows: [],
        columns: [],
      };
    }

    const rawHeaderRow = Array.isArray(aoa[0]) ? aoa[0] : [];
    const seenHeaders = new Map<string, number>();
    const headers: string[] = [];

    for (let c = 0; c < maxCols; c++) {
      const cell = formatCellValue(rawHeaderRow[c]);
      const baseName = cell !== null ? String(cell) : `Cột ${indexToColumnLetter(c)}`;
      const count = seenHeaders.get(baseName) ?? 0;
      seenHeaders.set(baseName, count + 1);
      headers.push(count === 0 ? baseName : `${baseName} (${count + 1})`);
    }

    const dataRows: (string | number | boolean | null)[][] = [];
    for (let r = 1; r < aoa.length; r++) {
      const rawRow = Array.isArray(aoa[r]) ? aoa[r] : [];
      const normalizedRow: (string | number | boolean | null)[] = [];
      let hasAnyValue = false;

      for (let c = 0; c < maxCols; c++) {
        const val = formatCellValue(rawRow[c]);
        if (val !== null) hasAnyValue = true;
        normalizedRow.push(val);
      }

      if (hasAnyValue) {
        dataRows.push(normalizedRow);
      }
    }

    const columns = headers.map((headerName, colIndex) =>
      profileColumn(colIndex, headerName, dataRows)
    );

    return {
      name: sheetName,
      rowCount: dataRows.length,
      colCount: maxCols,
      headers,
      rows: dataRows,
      columns,
    };
  });

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    fileName,
    fileSize,
    sheetNames: wb.SheetNames,
    sheets,
    parsedAt: new Date().toISOString(),
  };
}

function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildWorkbookApiPayload(workbook: ParsedWorkbook, activeSheetIndex: number) {
  const activeSheet = workbook.sheets[activeSheetIndex] ?? workbook.sheets[0];

  const MAX_SAMPLE_ROWS = 150;
  const MAX_CSV_CHARS = 24000;

  const lines: string[] = [];
  lines.push(activeSheet.headers.map(escapeCsvCell).join(','));

  let sampledRowsCount = 0;
  let totalChars = lines[0].length;

  const rowLimit = Math.min(activeSheet.rows.length, MAX_SAMPLE_ROWS);
  for (let i = 0; i < rowLimit; i++) {
    const line = activeSheet.rows[i].map(escapeCsvCell).join(',');
    if (totalChars + line.length + 1 > MAX_CSV_CHARS && sampledRowsCount >= 10) {
      break;
    }
    lines.push(line);
    totalChars += line.length + 1;
    sampledRowsCount++;
  }

  return {
    fileName: workbook.fileName,
    fileSize: workbook.fileSize,
    activeSheetName: activeSheet.name,
    allSheetsSummary: workbook.sheets.map((s) => ({
      name: s.name,
      rowCount: s.rowCount,
      colCount: s.colCount,
      headers: s.headers,
    })),
    activeSheet: {
      name: activeSheet.name,
      rowCount: activeSheet.rowCount,
      colCount: activeSheet.colCount,
      headers: activeSheet.headers,
      columns: activeSheet.columns.map((c) => ({
        name: c.name,
        letter: c.letter,
        type: c.type,
        nonEmptyCount: c.nonEmptyCount,
        emptyCount: c.emptyCount,
        uniqueCount: c.uniqueCount,
        sum: c.sum,
        avg: c.avg,
        min: c.min,
        max: c.max,
      })),
      sampleCsv: lines.join('\n'),
      sampledRowsCount,
    },
  };
}

export function exportSheetToCsv(sheet: ParsedSheet, fileNamePrefix: string) {
  const rows = [
    sheet.headers.map(escapeCsvCell).join(','),
    ...sheet.rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const csvContent = '\uFEFF' + rows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeBase = fileNamePrefix.replace(/\.[^/.]+$/, '');
  a.href = url;
  a.download = `${safeBase}-${sheet.name}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function createSampleExcelWorkbook(): { buffer: ArrayBuffer; fileName: string; fileSize: number } {
  const salesRows = [
    ['Mã đơn', 'Ngày bán', 'Khu vực', 'Kênh bán', 'Nhóm sản phẩm', 'Số lượng', 'Đơn giá (VNĐ)', 'Doanh thu (VNĐ)', 'Trạng thái'],
    ['DH-2401', '2026-10-02', 'Hà Nội', 'Trực tiếp', 'Thiết bị văn phòng', 12, 2450000, 29400000, 'Hoàn tất'],
    ['DH-2402', '2026-10-05', 'TP.HCM', 'Thương mại điện tử', 'Phụ kiện thông minh', 35, 680000, 23800000, 'Hoàn tất'],
    ['DH-2403', '2026-10-08', 'Đà Nẵng', 'Đại lý', 'Thiết bị văn phòng', 8, 3100000, 24800000, 'Hoàn tất'],
    ['DH-2404', '2026-10-12', 'TP.HCM', 'Trực tiếp', 'Giải pháp lưu trữ', 5, 6400000, 32000000, 'Hoàn tất'],
    ['DH-2405', '2026-10-15', 'Cần Thơ', 'Thương mại điện tử', 'Phụ kiện thông minh', 18, 720000, 12960000, 'Đang giao'],
    ['DH-2406', '2026-10-19', 'Hà Nội', 'Đại lý', 'Giải pháp lưu trữ', 10, 5900000, 59000000, 'Hoàn tất'],
    ['DH-2407', '2026-10-22', 'Hải Phòng', 'Trực tiếp', 'Thiết bị văn phòng', 6, 2600000, 15600000, 'Hoàn hàng'],
    ['DH-2408', '2026-10-25', 'TP.HCM', 'Thương mại điện tử', 'Thiết bị văn phòng', 22, 2350000, 51700000, 'Hoàn tất'],
    ['DH-2409', '2026-10-29', 'Hà Nội', 'Thương mại điện tử', 'Phụ kiện thông minh', 44, 650000, 28600000, 'Hoàn tất'],
    ['DH-2410', '2026-11-03', 'Đà Nẵng', 'Trực tiếp', 'Giải pháp lưu trữ', 7, 6200000, 43400000, 'Hoàn tất'],
    ['DH-2411', '2026-11-07', 'TP.HCM', 'Đại lý', 'Thiết bị văn phòng', 16, 2400000, 38400000, 'Hoàn tất'],
    ['DH-2412', '2026-11-11', 'Bình Dương', 'Đại lý', 'Phụ kiện thông minh', 29, 690000, 20010000, 'Chờ xác nhận'],
    ['DH-2413', '2026-11-14', 'Hà Nội', 'Trực tiếp', 'Giải pháp lưu trữ', 11, 6100000, 67100000, 'Hoàn tất'],
    ['DH-2414', '2026-11-18', 'TP.HCM', 'Trực tiếp', 'Thiết bị văn phòng', 19, 2550000, 48450000, 'Hoàn tất'],
    ['DH-2415', '2026-11-22', 'Cần Thơ', 'Đại lý', 'Phụ kiện thông minh', 14, 710000, 9940000, 'Hoàn tất'],
    ['DH-2416', '2026-11-26', 'Hà Nội', 'Thương mại điện tử', 'Thiết bị văn phòng', 27, 2380000, 64260000, 'Hoàn tất'],
    ['DH-2417', '2026-12-01', 'TP.HCM', 'Đại lý', 'Giải pháp lưu trữ', 15, 6050000, 90750000, 'Hoàn tất'],
    ['DH-2418', '2026-12-05', 'Đà Nẵng', 'Thương mại điện tử', 'Phụ kiện thông minh', 31, 670000, 20770000, 'Đang giao'],
  ];

  const inventoryRows = [
    ['Mã SKU', 'Tên sản phẩm', 'Nhóm hàng', 'Tồn kho đầu kỳ', 'Nhập trong kỳ', 'Xuất trong kỳ', 'Tồn cuối kỳ', 'Cảnh báo'],
    ['SKU-101', 'Máy quét tài liệu Pro X2', 'Thiết bị văn phòng', 45, 30, 52, 23, 'Bình thường'],
    ['SKU-102', 'Đế sạc đa năng USB-C 100W', 'Phụ kiện thông minh', 120, 80, 171, 29, 'Sắp hết hàng'],
    ['SKU-103', 'NAS Doanh nghiệp 4-Bay', 'Giải pháp lưu trữ', 28, 25, 48, 5, 'Cần nhập gấp'],
    ['SKU-104', 'Bàn phím cơ không dây Silent', 'Phụ kiện thông minh', 95, 40, 62, 73, 'Bình thường'],
    ['SKU-105', 'Máy in nhãn nhiệt tốc độ cao', 'Thiết bị văn phòng', 60, 20, 58, 22, 'Sắp hết hàng'],
  ];

  const wb = XLSX.utils.book_new();
  const wsSales = XLSX.utils.aoa_to_sheet(salesRows);
  const wsInventory = XLSX.utils.aoa_to_sheet(inventoryRows);
  XLSX.utils.book_append_sheet(wb, wsSales, 'Doanh thu Q4');
  XLSX.utils.book_append_sheet(wb, wsInventory, 'Tồn kho sản phẩm');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return {
    buffer: out,
    fileName: 'Bao_cao_Kinh_doanh_Q4_2026.xlsx',
    fileSize: out.byteLength,
  };
}
