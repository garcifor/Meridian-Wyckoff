import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { GLOBAL_ASSET_CATALOG } from '../../data/catalog';
import {
  assessExportCoverage,
  buildDownloadPayload,
  buildExportFilename,
  buildExportRows,
  computeDatePresetRange,
  computeExportSummaryStats,
  filterBarsByDateRange,
  generateCsvContent,
  generateExcelBuffer,
  generateTextContent,
  getIntervalMaxRetentionDays,
  resolveExportBarsFromAsset,
} from '../../utils/exportData';
import type { OHLCVBar } from '../../types/market';

test('exportData filters dates cleanly, computes summary stats, and builds CSV, TXT, and multi-sheet XLSX exports', () => {
  // 1. Date range preset computation
  assert.deepEqual(computeDatePresetRange('1M', '2026-11-19', '2024-01-01'), {
    startDate: '2026-10-19',
    endDate: '2026-11-19',
  });
  assert.deepEqual(computeDatePresetRange('6M', '2026-11-19', '2024-01-01'), {
    startDate: '2026-05-19',
    endDate: '2026-11-19',
  });
  assert.deepEqual(computeDatePresetRange('Todo', '2026-11-19', '2024-01-01'), {
    startDate: '2024-01-01',
    endDate: '2026-11-19',
  });

  // 2. Filtering daily, intraday, monthly, and invalid ranges
  const mixedBars: OHLCVBar[] = [
    { time: '2026-10-15', open: 10, high: 11, low: 9.5, close: 10.5, volume: 1000 },
    { time: '2026-11-01', open: 10.5, high: 12, low: 10, close: 11.5, volume: 2000 },
    { time: '2026-11-10', open: 11.5, high: 13, low: 11, close: 12.65, volume: 3000 },
    { time: '2026-11-25', open: 12.65, high: 14, low: 12, close: 13.5, volume: 4000 },
  ];
  const filteredDaily = filterBarsByDateRange(mixedBars, '2026-11-01', '2026-11-15');
  assert.equal(filteredDaily.length, 2);
  assert.equal(filteredDaily[0].time, '2026-11-01');
  assert.equal(filteredDaily[1].time, '2026-11-10');

  assert.deepEqual(filterBarsByDateRange(mixedBars, '2026-11-20', '2026-11-01'), []);

  const intraBars: OHLCVBar[] = [
    { time: '2026-11-18 16:00', open: 10, high: 10.5, low: 9.8, close: 10.2, volume: 100 },
    { time: '2026-11-19 09:30', open: 10.2, high: 10.8, low: 10.1, close: 10.7, volume: 200 },
    { time: '2026-11-19 15:00', open: 10.7, high: 11.0, low: 10.5, close: 10.9, volume: 300 },
  ];
  assert.equal(filterBarsByDateRange(intraBars, '2026-11-19', '2026-11-19').length, 2);

  const monthlyBars: OHLCVBar[] = [
    { time: '2026-08', open: 10, high: 12, low: 9, close: 11, volume: 500 },
    { time: '2026-10', open: 11, high: 13, low: 10, close: 12, volume: 600 },
    { time: '2026-12', open: 12, high: 14, low: 11, close: 13, volume: 700 },
  ];
  assert.equal(filterBarsByDateRange(monthlyBars, '2026-09-15', '2026-11-20').length, 1);

  // 3. Rows & summary stats
  const rows = buildExportRows(filteredDaily);
  assert.equal(rows[0].changePct, null);
  assert.equal(rows[1].changePct, 10);
  const stats = computeExportSummaryStats(rows);
  assert.equal(stats.count, 2);
  assert.equal(stats.minLow, 10);
  assert.equal(stats.maxHigh, 13);
  assert.equal(stats.latestClose, 12.65);
  assert.equal(stats.periodReturnPct, 10);
  assert.equal(stats.totalVolume, 5000);

  // 4. Asset resolution fallback & live reconciliation
  const san = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'SAN.MC')!;
  const weeklyResolved = resolveExportBarsFromAsset({ asset: san, interval: '1wk' });
  assert.ok(weeklyResolved.length > 10 && weeklyResolved.length < san.history.length);
  assert.equal(weeklyResolved[weeklyResolved.length - 1].close, san.price);

  // 5. Filename sanitization
  assert.equal(
    buildExportFilename({
      ticker: '^IBEX',
      interval: '1d',
      startDate: '2026-05-19',
      endDate: '2026-11-19',
      format: 'excel',
    }),
    'IBEX_1d_2026-05-19_2026-11-19.xlsx'
  );
  assert.equal(
    buildExportFilename({
      ticker: 'SAN.MC',
      interval: '1wk',
      startDate: '2026-01-01',
      endDate: '2026-11-19',
      format: 'csv',
    }),
    'SAN.MC_1wk_2026-01-01_2026-11-19.csv'
  );
  assert.equal(
    buildExportFilename({
      ticker: 'SAN.MC',
      interval: '1h',
      startDate: '2026-10-01',
      endDate: '2026-11-19',
      format: 'txt',
    }),
    'SAN.MC_1h_2026-10-01_2026-11-19.txt'
  );

  // 6. CSV with BOM & both delimiters
  const csvComma = generateCsvContent({ asset: san, rows, delimiter: ',', includeBom: true });
  assert.ok(csvComma.startsWith('\uFEFFTicker,ISIN,Divisa,Fecha_Hora'));
  assert.ok(csvComma.includes('SAN.MC,'));

  const csvSemicolon = generateCsvContent({ asset: san, rows, delimiter: ';', includeBom: false });
  assert.ok(csvSemicolon.startsWith('Ticker;ISIN;Divisa;Fecha_Hora'));
  assert.ok(csvSemicolon.includes('2026-11-10;11.5;13;11;12.65;3000;10'));

  // 7. TXT tab-delimited with metadata header
  const txt = generateTextContent({
    asset: san,
    rows,
    interval: '1d',
    startDate: '2026-11-01',
    endDate: '2026-11-15',
    sourceLabel: 'Yahoo Finance (en vivo)',
  });
  assert.ok(txt.includes('# Activo: Banco Santander'));
  assert.ok(txt.includes('Fecha_Hora\tApertura\tMaximo\tMinimo\tCierre\tVolumen\tVariacion_Pct'));
  assert.ok(txt.includes('2026-11-10\t11.5\t13\t11\t12.65\t3000\t10'));

  // 8. Excel workbook round-trip parse via XLSX
  const xlsxBuffer = generateExcelBuffer({
    asset: san,
    rows,
    interval: '1d',
    startDate: '2026-11-01',
    endDate: '2026-11-15',
    sourceLabel: 'Yahoo Finance (en vivo)',
  });
  const wb = XLSX.read(xlsxBuffer, { type: 'array' });
  assert.deepEqual(wb.SheetNames, ['Datos', 'Resumen']);
  const dataSheetAoA = XLSX.utils.sheet_to_json(wb.Sheets['Datos'], { header: 1 }) as unknown[][];
  assert.equal(dataSheetAoA.length, 3);
  assert.equal(dataSheetAoA[1][0], '2026-11-01');
  assert.equal(dataSheetAoA[2][4], 12.65);

  const summarySheetAoA = XLSX.utils.sheet_to_json(wb.Sheets['Resumen'], { header: 1 }) as unknown[][];
  assert.ok(summarySheetAoA.some((r) => r[0] === 'Ticker' && r[1] === 'SAN.MC'));
  assert.ok(summarySheetAoA.some((r) => r[0] === 'Registros exportados' && r[1] === 2));

  // 9. buildDownloadPayload integrates MIME types properly
  const payloadXlsx = buildDownloadPayload({
    asset: san,
    rows,
    interval: '1d',
    startDate: '2026-11-01',
    endDate: '2026-11-15',
    format: 'excel',
  });
  assert.equal(
    payloadXlsx.mimeType,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  assert.ok(payloadXlsx.data instanceof Uint8Array);
  assert.equal(payloadXlsx.rowCount, 2);
});

test('assessExportCoverage detects intraday retention truncation (e.g. 5Y + 4h) and recommends full-range interval', () => {
  assert.equal(getIntervalMaxRetentionDays('1m'), 7);
  assert.equal(getIntervalMaxRetentionDays('15m'), 60);
  assert.equal(getIntervalMaxRetentionDays('4h'), 730);
  assert.equal(getIntervalMaxRetentionDays('1d'), null);

  const partial4hRows = buildExportRows([
    { time: '2024-11-21 12:00', open: 343.74, high: 344.6, low: 338.1, close: 339.55, volume: 16882514 },
    { time: '2026-11-19 16:00', open: 373.0, high: 375.5, low: 371.2, close: 374.41, volume: 12000000 },
  ]);

  const truncated = assessExportCoverage({
    interval: '4h',
    requestedStartDate: '2021-11-20',
    requestedEndDate: '2026-11-20',
    rows: partial4hRows,
    referenceTodayIso: '2026-11-20',
  });
  assert.equal(truncated.isTruncatedByRetention, true);
  assert.equal(truncated.actualStartDate, '2024-11-21');
  assert.equal(truncated.actualEndDate, '2026-11-19');
  assert.equal(truncated.recommendedIntervalForFullRange, '1d');
  assert.ok(truncated.warningTitle?.includes('730 días'));
  assert.ok(truncated.warningMessage?.includes('2024-11-21'));

  // Medium range (6M + 15m) recommends 1h fallback
  const truncated15m = assessExportCoverage({
    interval: '15m',
    requestedStartDate: '2026-05-20',
    requestedEndDate: '2026-11-20',
    rows: partial4hRows,
    referenceTodayIso: '2026-11-20',
  });
  assert.equal(truncated15m.isTruncatedByRetention, true);
  assert.equal(truncated15m.recommendedIntervalForFullRange, '1h');

  // Matching 2Y window on 4h (2024-11-21 -> 2026-11-19) is NOT flagged as truncated
  const aligned4h = assessExportCoverage({
    interval: '4h',
    requestedStartDate: '2024-11-21',
    requestedEndDate: '2026-11-19',
    rows: partial4hRows,
    referenceTodayIso: '2026-11-20',
  });
  assert.equal(aligned4h.isTruncatedByRetention, false);
  assert.equal(aligned4h.warningTitle, null);

  // Daily 5Y is never truncated by intraday retention
  const fullDaily = assessExportCoverage({
    interval: '1d',
    requestedStartDate: '2021-11-20',
    requestedEndDate: '2026-11-20',
    rows: [{ time: '2021-11-22', open: 100, high: 105, low: 99, close: 102, volume: 1000, changePct: null }],
    referenceTodayIso: '2026-11-20',
  });
  assert.equal(fullDaily.isTruncatedByRetention, false);

  // Payload uses actual exported span in filename and records coverage note in Resumen sheet
  const tsla = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'TSLA')!;
  const truncatedPayload = buildDownloadPayload({
    asset: tsla,
    rows: partial4hRows,
    interval: '4h',
    startDate: '2021-11-20',
    endDate: '2026-11-20',
    format: 'excel',
    coverage: truncated,
  });
  assert.equal(truncatedPayload.filename, 'TSLA_4h_2024-11-21_2026-11-19.xlsx');
  const wb = XLSX.read(truncatedPayload.data, { type: 'array' });
  const resumen = XLSX.utils.sheet_to_json(wb.Sheets['Resumen'], { header: 1 }) as unknown[][];
  assert.ok(resumen.some((r) => r[0] === 'Cobertura real exportada' && String(r[1]).includes('2024-11-21')));
  assert.ok(resumen.some((r) => r[0] === 'Nota de cobertura' && String(r[1]).includes('730 días')));
});
