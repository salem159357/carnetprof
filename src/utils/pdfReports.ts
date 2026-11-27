import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AdminDocCategory,
  AdminDocument,
  AppLanguage,
  AttendanceRecord,
  AttendanceStatus,
  EvalConfig,
  GradeRecord,
  Period,
  SchoolClass,
  ScheduleSlot,
  StatReportField,
  Student,
  TeacherAbsence,
} from '../types';
import { computeStudentAverage } from './grades';
import {
  DAY_NAMES_BY_LANG,
  getLocalizedAppreciation,
  getLocalizedDocCategory,
  getLocalizedStatus,
  t,
} from '../i18n/translations';

function pdfSafe(text: string | number | null | undefined): string {
  if (text === null || text === undefined) return '-';
  return String(text)
    .replace(/—/g, '-')
    .replace(/×/g, 'x')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/•/g, '-')
    .replace(/’/g, "'")
    .replace(/É/g, 'E')
    .replace(/é/g, 'e')
    .replace(/è/g, 'e')
    .replace(/ê/g, 'e')
    .replace(/à/g, 'a')
    .replace(/â/g, 'a')
    .replace(/ù/g, 'u')
    .replace(/û/g, 'u')
    .replace(/î/g, 'i')
    .replace(/ï/g, 'i')
    .replace(/ô/g, 'o')
    .replace(/ç/g, 'c');
}

function fmtPdfNum(val: number | null): string {
  if (val === null || Number.isNaN(val)) return '-';
  return val.toFixed(2).replace(/\.00$/, '');
}

// ============================================================================
// ARABIC RTL CANVAS RENDERER FOR PERFECT SHAPING IN PDF
// ============================================================================
function createRtlPageCanvas(landscape = false): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
} {
  const w = landscape ? 1754 : 1240;
  const h = landscape ? 1240 : 1754;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  return { canvas, ctx, w, h };
}

function drawRtlText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: { font?: string; color?: string; align?: CanvasTextAlign } = {}
) {
  ctx.save();
  ctx.direction = 'rtl';
  ctx.font = options.font || '24px "Cairo", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = options.color || '#0f172a';
  ctx.textAlign = options.align || 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function wrapRtlText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string
): string[] {
  ctx.save();
  ctx.font = font;
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  ctx.restore();
  return lines.length > 0 ? lines : ['-'];
}

function drawRtlTableToDoc(params: {
  doc: jsPDF;
  landscape?: boolean;
  title: string;
  subtitle: string;
  headers: string[];
  rows: string[][];
  colWidthsRatio?: number[];
  kpiLines?: Array<{ label: string; value: string }>;
}) {
  const { doc, landscape = false, title, subtitle, headers, rows, colWidthsRatio, kpiLines } = params;
  const marginX = 64;
  const headerTop = 180;
  const rowHeight = 52;
  const pageW = landscape ? 1754 : 1240;
  const pageH = landscape ? 1240 : 1754;
  const tableW = pageW - marginX * 2;
  const ratios =
    colWidthsRatio && colWidthsRatio.length === headers.length
      ? colWidthsRatio
      : headers.map(() => 1 / headers.length);
  const colWidths = ratios.map((r) => r * tableW);

  let rowIdx = 0;
  let pageCount = 0;

  while (rowIdx < rows.length || pageCount === 0) {
    if (pageCount > 0) doc.addPage();
    pageCount++;

    const { canvas, ctx } = createRtlPageCanvas(landscape);

    // Top banner
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, pageW, 138);
    drawRtlText(ctx, title, pageW - marginX, 28, {
      font: 'bold 34px "Cairo", sans-serif',
      color: '#ffffff',
    });
    drawRtlText(ctx, subtitle, pageW - marginX, 82, {
      font: '22px "Cairo", sans-serif',
      color: '#dbeafe',
    });

    let y = headerTop;

    if (pageCount === 1 && kpiLines && kpiLines.length > 0) {
      const kpiW = tableW / Math.min(kpiLines.length, 3);
      kpiLines.forEach((k, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const bx = pageW - marginX - (col + 1) * kpiW + 8;
        const by = y + row * 94;
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.fillRect(bx, by, kpiW - 16, 80);
        ctx.strokeRect(bx, by, kpiW - 16, 80);
        drawRtlText(ctx, k.label, bx + kpiW - 30, by + 12, {
          font: '18px "Cairo", sans-serif',
          color: '#64748b',
        });
        drawRtlText(ctx, k.value, bx + kpiW - 30, by + 40, {
          font: 'bold 24px "Cairo", sans-serif',
          color: '#0f172a',
        });
      });
      y += Math.ceil(kpiLines.length / 3) * 94 + 24;
    }

    // Table header (RTL: col 0 on the right)
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(marginX, y, tableW, rowHeight);
    let cursorRight = pageW - marginX;
    headers.forEach((h, i) => {
      const cw = colWidths[i];
      drawRtlText(ctx, h, cursorRight - 14, y + 13, {
        font: 'bold 20px "Cairo", sans-serif',
        color: '#ffffff',
      });
      cursorRight -= cw;
    });
    y += rowHeight;

    while (rowIdx < rows.length && y + rowHeight < pageH - 90) {
      const r = rows[rowIdx];
      ctx.fillStyle = rowIdx % 2 === 0 ? '#ffffff' : '#f8fafc';
      ctx.fillRect(marginX, y, tableW, rowHeight);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(marginX, y, tableW, rowHeight);

      let cellRight = pageW - marginX;
      r.forEach((cell, i) => {
        const cw = colWidths[i];
        const maxChars = Math.max(8, Math.floor(cw / 12));
        const clipped = cell.length > maxChars ? `${cell.slice(0, maxChars - 1)}…` : cell;
        drawRtlText(ctx, clipped, cellRight - 12, y + 14, {
          font: '19px "Cairo", sans-serif',
          color: '#0f172a',
        });
        cellRight -= cw;
      });

      y += rowHeight;
      rowIdx++;
    }

    drawRtlText(
      ctx,
      `${t('ar', 'pdfGeneratedOn')} ${new Date().toLocaleDateString('ar-MA')} · CarnetPro`,
      pageW - marginX,
      pageH - 54,
      { font: '18px "Cairo", sans-serif', color: '#64748b' }
    );

    const mmW = landscape ? 297 : 210;
    const mmH = landscape ? 210 : 297;
    doc.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, mmW, mmH);
  }
}

function drawRtlBulletinPage(
  doc: jsPDF,
  params: {
    student: Student;
    cls: SchoolClass;
    yearLabel: string;
    period: Period;
    grade: GradeRecord | undefined;
    config: EvalConfig;
    attendance: AttendanceRecord[];
    schoolName: string;
    teacherName: string;
    rank?: number;
    classSize?: number;
    classAverage?: number | null;
  }
) {
  const {
    student,
    cls,
    yearLabel,
    period,
    grade,
    config,
    attendance,
    schoolName,
    teacherName,
    rank,
    classSize,
    classAverage,
  } = params;

  const avgInfo = computeStudentAverage(grade, config);
  const studentAtt = attendance.filter((a) => a.studentId === student.id && a.periodId === period.id);
  const absCount = studentAtt.filter((a) => a.status === 'absent').length;
  const unjCount = studentAtt.filter((a) => a.status === 'absent' && !a.justified).length;
  const lateCount = studentAtt.filter((a) => a.status === 'late').length;

  const { canvas, ctx, w, h } = createRtlPageCanvas(false);
  const m = 68;

  // Header
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(0, 0, w, 195);
  drawRtlText(ctx, schoolName || t('ar', 'pdfSchool'), w - m, 30, {
    font: 'bold 36px "Cairo", sans-serif',
    color: '#ffffff',
  });
  drawRtlText(
    ctx,
    `${t('ar', 'pdfBulletinTitle')} - ${period.name} (${yearLabel})`,
    w - m,
    92,
    { font: '24px "Cairo", sans-serif', color: '#dbeafe' }
  );
  drawRtlText(ctx, `${t('ar', 'pdfTeacher')}: ${teacherName}`, w - m, 136, {
    font: '22px "Cairo", sans-serif',
    color: '#bfdbfe',
  });

  // Student Card
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.fillRect(m, 228, w - m * 2, 165);
  ctx.strokeRect(m, 228, w - m * 2, 165);

  const stuFull = student.isRepeater
    ? `${student.lastName} ${student.firstName} (${t('ar', 'repeaterLabel')})`
    : `${student.lastName} ${student.firstName}`;
  drawRtlText(ctx, stuFull, w - m - 24, 248, {
    font: 'bold 30px "Cairo", sans-serif',
  });
  drawRtlText(ctx, `${t('ar', 'pdfMatricule')}: ${student.matricule}`, w - m - 24, 298, {
    font: '22px "Cairo", sans-serif',
    color: '#334155',
  });
  drawRtlText(ctx, `${t('ar', 'pdfClass')}: ${cls.name} (${cls.subject})`, w - m - 24, 338, {
    font: '22px "Cairo", sans-serif',
    color: '#334155',
  });

  drawRtlText(
    ctx,
    `${t('ar', 'pdfRank')}: ${rank && classSize ? `${rank} / ${classSize}` : '-'}`,
    m + 410,
    252,
    { font: '22px "Cairo", sans-serif', color: '#334155' }
  );
  drawRtlText(
    ctx,
    `${t('ar', 'pdfClassAvg')}: ${classAverage !== null && classAverage !== undefined ? `${classAverage.toFixed(2)} / 20` : '-'}`,
    m + 410,
    298,
    { font: '22px "Cairo", sans-serif', color: '#334155' }
  );
  drawRtlText(
    ctx,
    `${t('ar', 'pdfContact')}: ${student.parentContact || '-'}`,
    m + 410,
    338,
    { font: '22px "Cairo", sans-serif', color: '#334155' }
  );

  // Table
  const tableY = 428;
  const tableW = w - m * 2;
  const colWidths = [tableW * 0.3, tableW * 0.24, tableW * 0.26, tableW * 0.2];
  const headers = [
    t('ar', 'pdfEvalCol'),
    t('ar', 'pdfIncludedCol'),
    t('ar', 'pdfRawCol'),
    t('ar', 'pdfRetainedCol'),
  ];
  const rows = [
    [
      config.eval1Label,
      config.includeEval1 ? t('ar', 'pdfIncludedYes') : t('ar', 'pdfIncludedNo'),
      fmtPdfNum(grade?.eval1 ?? null),
      grade?.eval1 !== null && grade?.eval1 !== undefined
        ? `${fmtPdfNum(grade.eval1)} / 20`
        : t('ar', 'pdfEmpty'),
    ],
    [
      config.eval2Label,
      config.includeEval2 ? t('ar', 'pdfIncludedYes') : t('ar', 'pdfIncludedNo'),
      fmtPdfNum(grade?.eval2 ?? null),
      grade?.eval2 !== null && grade?.eval2 !== undefined
        ? `${fmtPdfNum(grade.eval2)} / 20`
        : t('ar', 'pdfEmpty'),
    ],
    [
      `${config.eval3Label} (+/-)`,
      config.includeEval3 ? t('ar', 'pdfIncludedYes') : t('ar', 'pdfIncludedNo'),
      `${fmtPdfNum(grade?.eval3 ?? null)} (${(grade?.bonusPoints ?? 0) >= 0 ? '+' : ''}${grade?.bonusPoints ?? 0})`,
      avgInfo.effectiveEval3 !== null
        ? `${fmtPdfNum(avgInfo.effectiveEval3)} / 20`
        : avgInfo.pendingBonus
          ? `${(grade?.bonusPoints ?? 0) >= 0 ? '+' : ''}${grade?.bonusPoints ?? 0}`
          : t('ar', 'pdfEmpty'),
    ],
    [
      config.eval4Label,
      t('ar', 'pdfCoeff2'),
      fmtPdfNum(grade?.eval4 ?? null),
      grade?.eval4 !== null && grade?.eval4 !== undefined
        ? `${fmtPdfNum(grade.eval4)} / 20 (×2)`
        : t('ar', 'pdfEmpty'),
    ],
  ];

  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(m, tableY, tableW, 58);
  let rx = w - m;
  headers.forEach((hd, i) => {
    drawRtlText(ctx, hd, rx - 14, tableY + 15, {
      font: 'bold 21px "Cairo", sans-serif',
      color: '#ffffff',
    });
    rx -= colWidths[i];
  });

  let cy = tableY + 58;
  rows.forEach((r, rIdx) => {
    ctx.fillStyle = rIdx % 2 === 0 ? '#ffffff' : '#f8fafc';
    ctx.fillRect(m, cy, tableW, 60);
    ctx.strokeStyle = '#cbd5e1';
    ctx.strokeRect(m, cy, tableW, 60);
    let cx = w - m;
    r.forEach((cell, i) => {
      drawRtlText(ctx, cell, cx - 14, cy + 16, {
        font: '20px "Cairo", sans-serif',
        color: '#0f172a',
      });
      cx -= colWidths[i];
    });
    cy += 60;
  });

  // Average Box
  cy += 36;
  ctx.fillStyle = '#eff6ff';
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 2;
  ctx.fillRect(m, cy, tableW, 155);
  ctx.strokeRect(m, cy, tableW, 155);

  drawRtlText(
    ctx,
    `${t('ar', 'pdfGeneralAvg')}: ${avgInfo.average !== null ? `${avgInfo.average.toFixed(2)} / 20` : '-'}`,
    w - m - 24,
    cy + 20,
    { font: 'bold 30px "Cairo", sans-serif', color: '#1e3a8a' }
  );
  drawRtlText(ctx, `${t('ar', 'pdfFormula')}: ${avgInfo.formulaText}`, w - m - 24, cy + 72, {
    font: '20px "Cairo", sans-serif',
    color: '#334155',
  });
  drawRtlText(
    ctx,
    `${t('ar', 'pdfMention')}: ${getLocalizedAppreciation('ar', avgInfo.average)}`,
    w - m - 24,
    cy + 110,
    { font: 'bold 22px "Cairo", sans-serif', color: '#1e3a8a' }
  );

  // Attendance
  cy += 195;
  drawRtlText(ctx, t('ar', 'pdfAttendance'), w - m, cy, {
    font: 'bold 25px "Cairo", sans-serif',
  });
  drawRtlText(
    ctx,
    `${t('ar', 'pdfAbsences')}: ${absCount} (${unjCount} ${t('ar', 'pdfUnjustified')})  |  ${t('ar', 'pdfLates')}: ${lateCount}`,
    w - m,
    cy + 42,
    { font: '22px "Cairo", sans-serif', color: '#334155' }
  );

  // Appreciation
  cy += 110;
  drawRtlText(ctx, t('ar', 'pdfAppreciation'), w - m, cy, {
    font: 'bold 25px "Cairo", sans-serif',
  });
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#cbd5e1';
  ctx.strokeRect(m, cy + 44, tableW, 145);
  const appText = grade?.appreciation?.trim() || getLocalizedAppreciation('ar', avgInfo.average);
  const wrapped = wrapRtlText(ctx, appText, tableW - 48, '22px "Cairo", sans-serif');
  wrapped.slice(0, 3).forEach((line, idx) => {
    drawRtlText(ctx, line, w - m - 24, cy + 64 + idx * 36, {
      font: '22px "Cairo", sans-serif',
      color: '#0f172a',
    });
  });

  // Footer
  drawRtlText(ctx, t('ar', 'pdfSignature'), m + 220, h - 130, {
    font: 'bold 22px "Cairo", sans-serif',
    color: '#334155',
  });
  drawRtlText(
    ctx,
    `${t('ar', 'pdfGeneratedOn')} ${new Date().toLocaleDateString('ar-MA')} · CarnetPro`,
    w - m,
    h - 66,
    { font: '19px "Cairo", sans-serif', color: '#64748b' }
  );

  doc.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, 210, 297);
}

// ============================================================================
// LATIN (FR / EN) VECTOR BULLETIN RENDERER
// ============================================================================
function drawBulletinPage(
  doc: jsPDF,
  params: {
    student: Student;
    cls: SchoolClass;
    yearLabel: string;
    period: Period;
    grade: GradeRecord | undefined;
    config: EvalConfig;
    attendance: AttendanceRecord[];
    schoolName: string;
    teacherName: string;
    rank?: number;
    classSize?: number;
    classAverage?: number | null;
    lang?: AppLanguage;
  }
) {
  const {
    student,
    cls,
    yearLabel,
    period,
    grade,
    config,
    attendance,
    schoolName,
    teacherName,
    rank,
    classSize,
    classAverage,
    lang = 'fr',
  } = params;

  if (lang === 'ar') {
    drawRtlBulletinPage(doc, params);
    return;
  }

  const avgInfo = computeStudentAverage(grade, config);
  const studentAtt = attendance.filter((a) => a.studentId === student.id && a.periodId === period.id);
  const absCount = studentAtt.filter((a) => a.status === 'absent').length;
  const unjCount = studentAtt.filter((a) => a.status === 'absent' && !a.justified).length;
  const lateCount = studentAtt.filter((a) => a.status === 'late').length;

  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(pdfSafe(schoolName || t(lang, 'pdfSchool')), 14, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `${pdfSafe(t(lang, 'pdfBulletinTitle'))} - ${pdfSafe(period.name)} (${pdfSafe(yearLabel)})`,
    14,
    21
  );
  doc.text(`${pdfSafe(t(lang, 'pdfTeacher'))} : ${pdfSafe(teacherName)}`, 14, 27);

  doc.setTextColor(15, 23, 42);
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 38, 182, 28, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  const stuLabel = student.isRepeater
    ? `${student.lastName.toUpperCase()} ${student.firstName} (${t(lang, 'repeaterLabel')})`
    : `${student.lastName.toUpperCase()} ${student.firstName}`;
  doc.text(pdfSafe(stuLabel), 18, 47);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${pdfSafe(t(lang, 'pdfMatricule'))} : ${pdfSafe(student.matricule)}`, 18, 54);
  doc.text(
    `${pdfSafe(t(lang, 'pdfClass'))} : ${pdfSafe(cls.name)} (${pdfSafe(cls.subject)})`,
    18,
    60
  );

  doc.text(
    `${pdfSafe(t(lang, 'pdfRank'))} : ${rank && classSize ? `${rank} / ${classSize}` : '-'}`,
    125,
    47
  );
  doc.text(
    `${pdfSafe(t(lang, 'pdfClassAvg'))} : ${classAverage !== null && classAverage !== undefined ? `${classAverage.toFixed(2)} / 20` : '-'}`,
    125,
    54
  );
  doc.text(
    `${pdfSafe(t(lang, 'pdfContact'))} : ${pdfSafe(student.parentContact || '-')}`,
    125,
    60
  );

  const rows: string[][] = [
    [
      pdfSafe(config.eval1Label),
      pdfSafe(config.includeEval1 ? t(lang, 'pdfIncludedYes') : t(lang, 'pdfIncludedNo')),
      fmtPdfNum(grade?.eval1 ?? null),
      grade?.eval1 !== null && grade?.eval1 !== undefined
        ? `${fmtPdfNum(grade.eval1)} / 20`
        : pdfSafe(t(lang, 'pdfEmpty')),
    ],
    [
      pdfSafe(config.eval2Label),
      pdfSafe(config.includeEval2 ? t(lang, 'pdfIncludedYes') : t(lang, 'pdfIncludedNo')),
      fmtPdfNum(grade?.eval2 ?? null),
      grade?.eval2 !== null && grade?.eval2 !== undefined
        ? `${fmtPdfNum(grade.eval2)} / 20`
        : pdfSafe(t(lang, 'pdfEmpty')),
    ],
    [
      `${pdfSafe(config.eval3Label)} + Pts (+/-)`,
      pdfSafe(config.includeEval3 ? t(lang, 'pdfIncludedYes') : t(lang, 'pdfIncludedNo')),
      `${fmtPdfNum(grade?.eval3 ?? null)} (${(grade?.bonusPoints ?? 0) >= 0 ? '+' : ''}${grade?.bonusPoints ?? 0} pts)`,
      avgInfo.effectiveEval3 !== null
        ? `${fmtPdfNum(avgInfo.effectiveEval3)} / 20`
        : avgInfo.pendingBonus
          ? `${(grade?.bonusPoints ?? 0) >= 0 ? '+' : ''}${grade?.bonusPoints ?? 0} pts`
          : pdfSafe(t(lang, 'pdfEmpty')),
    ],
    [
      pdfSafe(config.eval4Label),
      pdfSafe(t(lang, 'pdfCoeff2')),
      fmtPdfNum(grade?.eval4 ?? null),
      grade?.eval4 !== null && grade?.eval4 !== undefined
        ? `${fmtPdfNum(grade.eval4)} / 20 (x2)`
        : pdfSafe(t(lang, 'pdfEmpty')),
    ],
  ];

  autoTable(doc, {
    startY: 74,
    head: [
      [
        pdfSafe(t(lang, 'pdfEvalCol')),
        pdfSafe(t(lang, 'pdfIncludedCol')),
        pdfSafe(t(lang, 'pdfRawCol')),
        pdfSafe(t(lang, 'pdfRetainedCol')),
      ],
    ],
    body: rows,
    theme: 'grid',
    headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 9.5 },
    bodyStyles: { fontSize: 9.5, textColor: [15, 23, 42] },
    margin: { left: 14, right: 14 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 130;

  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.roundedRect(14, finalY + 8, 182, 26, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 58, 138);
  doc.text(
    `${pdfSafe(t(lang, 'pdfGeneralAvg'))} : ${avgInfo.average !== null ? `${avgInfo.average.toFixed(2)} / 20` : '-'}`,
    18,
    finalY + 18
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(`${pdfSafe(t(lang, 'pdfFormula'))} : ${pdfSafe(avgInfo.formulaText)}`, 18, finalY + 25);
  doc.text(
    `${pdfSafe(t(lang, 'pdfMention'))} : ${pdfSafe(getLocalizedAppreciation(lang, avgInfo.average))}`,
    18,
    finalY + 30
  );

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(pdfSafe(t(lang, 'pdfAttendance')), 14, finalY + 46);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `${pdfSafe(t(lang, 'pdfAbsences'))} : ${absCount} (${unjCount} ${pdfSafe(t(lang, 'pdfUnjustified'))})   |   ${pdfSafe(t(lang, 'pdfLates'))} : ${lateCount}`,
    14,
    finalY + 53
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(pdfSafe(t(lang, 'pdfAppreciation')), 14, finalY + 66);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const appreciationText =
    grade?.appreciation?.trim() || getLocalizedAppreciation(lang, avgInfo.average);
  const splitApp = doc.splitTextToSize(pdfSafe(appreciationText), 178);
  doc.rect(14, finalY + 70, 182, 24);
  doc.text(splitApp, 18, finalY + 77);

  const locale = lang === 'en' ? 'en-US' : 'fr-FR';
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${pdfSafe(t(lang, 'pdfGeneratedOn'))} ${new Date().toLocaleDateString(locale)} - CarnetPro`,
    14,
    282
  );
  doc.text(pdfSafe(t(lang, 'pdfSignature')), 150, 270);
}

// ============================================================================
// PUBLIC EXPORT FUNCTIONS
// ============================================================================
export function exportStudentBulletinPdf(params: {
  student: Student;
  cls: SchoolClass;
  yearLabel: string;
  period: Period;
  grade: GradeRecord | undefined;
  config: EvalConfig;
  attendance: AttendanceRecord[];
  schoolName: string;
  teacherName: string;
  rank?: number;
  classSize?: number;
  classAverage?: number | null;
  lang?: AppLanguage;
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawBulletinPage(doc, params);
  const filename = `Bulletin_${params.student.lastName}_${params.student.firstName}_${params.period.name}.pdf`.replace(
    /\s+/g,
    '_'
  );
  doc.save(filename);
}

export function exportClassBulletinsPdf(params: {
  students: Student[];
  cls: SchoolClass;
  yearLabel: string;
  period: Period;
  grades: GradeRecord[];
  config: EvalConfig;
  attendance: AttendanceRecord[];
  schoolName: string;
  teacherName: string;
  lang?: AppLanguage;
}) {
  if (params.students.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const averages = params.students.map((st) => {
    const g = params.grades.find((gr) => gr.studentId === st.id && gr.periodId === params.period.id);
    const avg = computeStudentAverage(g, params.config).average;
    return { id: st.id, avg };
  });

  const validAvgs = averages.map((a) => a.avg).filter((v): v is number => v !== null);
  const classAverage =
    validAvgs.length > 0
      ? Number((validAvgs.reduce((s, v) => s + v, 0) / validAvgs.length).toFixed(2))
      : null;

  const sortedIds = [...averages]
    .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1))
    .map((a) => a.id);

  params.students.forEach((student, idx) => {
    if (idx > 0) doc.addPage();
    const grade = params.grades.find(
      (g) => g.studentId === student.id && g.periodId === params.period.id
    );
    const rank = sortedIds.indexOf(student.id) + 1;
    drawBulletinPage(doc, {
      student,
      cls: params.cls,
      yearLabel: params.yearLabel,
      period: params.period,
      grade,
      config: params.config,
      attendance: params.attendance,
      schoolName: params.schoolName,
      teacherName: params.teacherName,
      rank,
      classSize: params.students.length,
      classAverage,
      lang: params.lang,
    });
  });

  const filename = `Bulletins_${params.cls.name}_${params.period.name}.pdf`.replace(/\s+/g, '_');
  doc.save(filename);
}

export function exportGradesListPdf(params: {
  cls: SchoolClass;
  yearLabel: string;
  period: Period;
  students: Student[];
  grades: GradeRecord[];
  config: EvalConfig;
  lang?: AppLanguage;
}) {
  const lang = params.lang || 'fr';
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  const headers = [
    t(lang, 'pdfMatricule'),
    t(lang, 'pdfStudentCol'),
    params.config.eval1Label,
    params.config.eval2Label,
    params.config.eval3Label,
    '+/-',
    t(lang, 'pdfEff3'),
    params.config.eval4Label,
    t(lang, 'pdfGeneralAvg'),
    t(lang, 'pdfMention'),
  ];

  const rows = params.students.map((s) => {
    const g = params.grades.find((gr) => gr.studentId === s.id && gr.periodId === params.period.id);
    const avg = computeStudentAverage(g, params.config);
    return [
      s.matricule,
      `${s.lastName} ${s.firstName}`,
      fmtPdfNum(g?.eval1 ?? null),
      fmtPdfNum(g?.eval2 ?? null),
      fmtPdfNum(g?.eval3 ?? null),
      `${(g?.bonusPoints ?? 0) >= 0 ? '+' : ''}${g?.bonusPoints ?? 0}`,
      avg.effectiveEval3 !== null ? fmtPdfNum(avg.effectiveEval3) : '-',
      fmtPdfNum(g?.eval4 ?? null),
      avg.average !== null ? `${avg.average.toFixed(2)}` : '-',
      getLocalizedAppreciation(lang, avg.average),
    ];
  });

  if (lang === 'ar') {
    drawRtlTableToDoc({
      doc,
      landscape: true,
      title: `${t('ar', 'pdfGradesListTitle')} - ${params.cls.name} (${params.cls.subject})`,
      subtitle: `${t('ar', 'pdfYear')}: ${params.yearLabel} | ${t('ar', 'pdfPeriod')}: ${params.period.name} | ${params.students.length}`,
      headers,
      rows,
      colWidthsRatio: [0.11, 0.19, 0.08, 0.08, 0.08, 0.07, 0.08, 0.09, 0.1, 0.12],
    });
    doc.save(`Notes_${params.cls.name}_${params.period.name}.pdf`.replace(/\s+/g, '_'));
    return;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(
    `${pdfSafe(t(lang, 'pdfGradesListTitle'))} - ${pdfSafe(params.cls.name)} (${pdfSafe(params.cls.subject)})`,
    14,
    15
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `${pdfSafe(t(lang, 'pdfYear'))} : ${pdfSafe(params.yearLabel)}  |  ${pdfSafe(t(lang, 'pdfPeriod'))} : ${pdfSafe(params.period.name)}  |  ${params.students.length}`,
    14,
    22
  );

  autoTable(doc, {
    startY: 28,
    head: [headers.map((h) => pdfSafe(h))],
    body: rows.map((r) => r.map((c) => pdfSafe(c))),
    theme: 'striped',
    headStyles: { fillColor: [30, 58, 138], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    margin: { left: 14, right: 14 },
  });

  doc.save(`Notes_${params.cls.name}_${params.period.name}.pdf`.replace(/\s+/g, '_'));
}

export function exportAttendanceReportPdf(params: {
  title: string;
  subtitle: string;
  lang?: AppLanguage;
  records: Array<{
    date: string;
    studentName: string;
    matricule: string;
    className: string;
    status: string;
    justified: boolean;
    reason: string;
  }>;
}) {
  const lang = params.lang || 'fr';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const headers = [
    t(lang, 'pdfDateCol'),
    t(lang, 'pdfMatricule'),
    t(lang, 'pdfStudentCol'),
    t(lang, 'pdfClass'),
    t(lang, 'pdfStatusCol'),
    t(lang, 'pdfJustifiedCol'),
    t(lang, 'pdfReasonCol'),
  ];

  const rows = params.records.map((r) => [
    r.date,
    r.matricule,
    r.studentName,
    r.className,
    getLocalizedStatus(lang, r.status as AttendanceStatus),
    r.justified ? t(lang, 'pdfYes') : t(lang, 'pdfNo'),
    r.reason || '-',
  ]);

  if (lang === 'ar') {
    drawRtlTableToDoc({
      doc,
      landscape: false,
      title: params.title,
      subtitle: params.subtitle,
      headers,
      rows,
      colWidthsRatio: [0.13, 0.13, 0.2, 0.14, 0.12, 0.1, 0.18],
    });
    doc.save(`Rapport_Absences_${new Date().toISOString().slice(0, 10)}.pdf`);
    return;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(pdfSafe(params.title), 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(pdfSafe(params.subtitle), 14, 22);

  autoTable(doc, {
    startY: 28,
    head: [headers.map((h) => pdfSafe(h))],
    body: rows.map((r) => r.map((c) => pdfSafe(c))),
    theme: 'striped',
    headStyles: { fillColor: [30, 58, 138], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    margin: { left: 14, right: 14 },
  });

  doc.save(`Rapport_Absences_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportStatisticsReportPdf(params: {
  scopeLabel: string;
  lang?: AppLanguage;
  includeKpis?: boolean;
  selectedFields?: StatReportField[];
  kpis: Array<{ label: string; value: string }>;
  rows: Array<{
    matricule: string;
    name: string;
    className: string;
    isRepeater: boolean;
    e1: string;
    e2: string;
    e3: string;
    e4: string;
    average: string;
    rank: string;
    appreciation: string;
    bonus: string;
    absences: string;
    lates: string;
  }>;
}) {
  const lang = params.lang || 'fr';
  const includeKpis = params.includeKpis ?? true;
  const fields: StatReportField[] =
    params.selectedFields && params.selectedFields.length > 0
      ? params.selectedFields
      : ['matricule', 'className', 'average', 'bonus', 'absences', 'lates'];

  const headers: string[] = [t(lang, 'pdfStudentCol')];
  if (fields.includes('matricule')) headers.push(t(lang, 'pdfMatricule'));
  if (fields.includes('className')) headers.push(t(lang, 'pdfClass'));
  if (fields.includes('isRepeater')) headers.push(t(lang, 'repeaterShort'));
  if (fields.includes('eval1')) headers.push(t(lang, 'fieldEval1'));
  if (fields.includes('eval2')) headers.push(t(lang, 'fieldEval2'));
  if (fields.includes('eval3')) headers.push(t(lang, 'fieldEval3'));
  if (fields.includes('eval4')) headers.push(t(lang, 'fieldEval4'));
  if (fields.includes('bonus')) headers.push('+/-');
  if (fields.includes('average')) headers.push(t(lang, 'pdfGeneralAvg'));
  if (fields.includes('rank')) headers.push(t(lang, 'pdfRank'));
  if (fields.includes('appreciation')) headers.push(t(lang, 'pdfMention'));
  if (fields.includes('absences')) headers.push(t(lang, 'pdfAbsences'));
  if (fields.includes('lates')) headers.push(t(lang, 'pdfLates'));

  const landscape = headers.length > 7;
  const doc = new jsPDF({
    orientation: landscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const rows = params.rows.map((r) => {
    const out: string[] = [r.name];
    if (fields.includes('matricule')) out.push(r.matricule);
    if (fields.includes('className')) out.push(r.className);
    if (fields.includes('isRepeater')) out.push(r.isRepeater ? t(lang, 'pdfYes') : t(lang, 'pdfNo'));
    if (fields.includes('eval1')) out.push(r.e1);
    if (fields.includes('eval2')) out.push(r.e2);
    if (fields.includes('eval3')) out.push(r.e3);
    if (fields.includes('eval4')) out.push(r.e4);
    if (fields.includes('bonus')) out.push(r.bonus);
    if (fields.includes('average')) out.push(r.average);
    if (fields.includes('rank')) out.push(r.rank);
    if (fields.includes('appreciation')) out.push(r.appreciation);
    if (fields.includes('absences')) out.push(r.absences);
    if (fields.includes('lates')) out.push(r.lates);
    return out;
  });

  if (lang === 'ar') {
    drawRtlTableToDoc({
      doc,
      landscape,
      title: `${t('ar', 'pdfStatsTitle')} - CarnetPro`,
      subtitle: params.scopeLabel,
      headers,
      rows,
      kpiLines: includeKpis ? params.kpis : undefined,
    });
    doc.save(`Statistiques_${new Date().toISOString().slice(0, 10)}.pdf`);
    return;
  }

  const locale = lang === 'en' ? 'en-US' : 'fr-FR';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`${pdfSafe(t(lang, 'pdfStatsTitle'))} - CarnetPro`, 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(pdfSafe(params.scopeLabel), 14, 22);
  doc.text(`${pdfSafe(t(lang, 'pdfGeneratedOn'))} ${new Date().toLocaleDateString(locale)}`, 14, 27);

  let startTableY = 33;
  if (includeKpis && params.kpis.length > 0) {
    autoTable(doc, {
      startY: 33,
      head: [[lang === 'en' ? 'Metric' : 'Indicateur', lang === 'en' ? 'Value' : 'Valeur']],
      body: params.kpis.map((k) => [pdfSafe(k.label), pdfSafe(k.value)]),
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 138], fontSize: 9 },
      bodyStyles: { fontSize: 9 },
      margin: { left: 14, right: 14 },
    });
    startTableY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 80) + 8;
  }

  autoTable(doc, {
    startY: startTableY,
    head: [headers.map((h) => pdfSafe(h))],
    body: rows.map((r) => r.map((c) => pdfSafe(c))),
    theme: 'striped',
    headStyles: { fillColor: [30, 58, 138], fontSize: landscape ? 8 : 8.5 },
    bodyStyles: { fontSize: landscape ? 8 : 8.5 },
    margin: { left: 14, right: 14 },
  });

  doc.save(`Statistiques_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportTeacherAbsencesPdf(params: {
  teacherName: string;
  yearLabel: string;
  absences: TeacherAbsence[];
  classes: SchoolClass[];
  lang?: AppLanguage;
}) {
  const lang = params.lang || 'fr';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const headers = [
    t(lang, 'pdfDateCol'),
    t(lang, 'pdfHoursCol'),
    t(lang, 'pdfClass'),
    t(lang, 'pdfJustifiedCol'),
    t(lang, 'pdfReasonCol'),
    t(lang, 'pdfReplacementCol'),
  ];
  const rows = params.absences.map((a) => {
    const cls = params.classes.find((c) => c.id === a.classId);
    const dateRange = a.endDate && a.endDate !== a.date ? `${a.date} -> ${a.endDate}` : a.date;
    return [
      dateRange,
      `${a.hoursMissed}h`,
      cls?.name || t(lang, 'allClassesOption'),
      a.justified ? t(lang, 'pdfYes') : t(lang, 'pdfNo'),
      a.reason || '-',
      a.replacementNote || '-',
    ];
  });

  if (lang === 'ar') {
    drawRtlTableToDoc({
      doc,
      landscape: false,
      title: `${t('ar', 'pdfTeacherAbsTitle')} - ${params.teacherName}`,
      subtitle: `${t('ar', 'pdfYear')}: ${params.yearLabel} | ${params.absences.length}`,
      headers,
      rows,
      colWidthsRatio: [0.18, 0.09, 0.17, 0.11, 0.23, 0.22],
    });
    doc.save(`Absences_Prof_${new Date().toISOString().slice(0, 10)}.pdf`);
    return;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(pdfSafe(`${t(lang, 'pdfTeacherAbsTitle')} - ${params.teacherName}`), 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(pdfSafe(`${t(lang, 'pdfYear')} : ${params.yearLabel} | ${params.absences.length}`), 14, 22);
  autoTable(doc, {
    startY: 28,
    head: [headers.map((h) => pdfSafe(h))],
    body: rows.map((r) => r.map((c) => pdfSafe(c))),
    theme: 'striped',
    headStyles: { fillColor: [30, 58, 138], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    margin: { left: 14, right: 14 },
  });
  doc.save(`Absences_Prof_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportAdminDocumentsPdf(params: {
  schoolName: string;
  documents: AdminDocument[];
  lang?: AppLanguage;
}) {
  const lang = params.lang || 'fr';
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const headers = [
    t(lang, 'pdfDateCol'),
    t(lang, 'pdfRefCol'),
    t(lang, 'pdfCategoryCol'),
    t(lang, 'pdfTitleCol'),
    t(lang, 'pdfSchool'),
    t(lang, 'pdfNotesCol'),
  ];
  const rows = params.documents.map((d) => [
    d.docDate,
    d.referenceCode || '-',
    getLocalizedDocCategory(lang, d.category as AdminDocCategory),
    d.title,
    d.schoolName || '-',
    d.description || '-',
  ]);

  if (lang === 'ar') {
    drawRtlTableToDoc({
      doc,
      landscape: true,
      title: `${t('ar', 'pdfDocsArchiveTitle')} - ${params.schoolName}`,
      subtitle: `${params.documents.length}`,
      headers,
      rows,
      colWidthsRatio: [0.11, 0.12, 0.15, 0.24, 0.15, 0.23],
    });
    doc.save(`Archives_Administratives_${new Date().toISOString().slice(0, 10)}.pdf`);
    return;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(pdfSafe(`${t(lang, 'pdfDocsArchiveTitle')} - ${params.schoolName}`), 14, 15);
  autoTable(doc, {
    startY: 22,
    head: [headers.map((h) => pdfSafe(h))],
    body: rows.map((r) => r.map((c) => pdfSafe(c))),
    theme: 'striped',
    headStyles: { fillColor: [30, 58, 138], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    margin: { left: 14, right: 14 },
  });
  doc.save(`Archives_Administratives_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportSchedulePdf(params: {
  yearLabel: string;
  slots: ScheduleSlot[];
  classes: SchoolClass[];
  lang?: AppLanguage;
}) {
  const lang = params.lang || 'fr';
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const dayNames = DAY_NAMES_BY_LANG[lang].full;

  const sorted = [...params.slots].sort((a, b) =>
    a.dayOfWeek !== b.dayOfWeek ? a.dayOfWeek - b.dayOfWeek : a.startTime.localeCompare(b.startTime)
  );

  const headers = [
    t(lang, 'pdfDayCol'),
    t(lang, 'pdfTimeCol'),
    t(lang, 'pdfClass'),
    t(lang, 'pdfSubjectCol'),
    t(lang, 'pdfRoomCol'),
    t(lang, 'pdfReminderCol'),
    t(lang, 'pdfNotesCol'),
  ];

  const rows = sorted.map((s) => {
    const cls = params.classes.find((c) => c.id === s.classId);
    return [
      dayNames[s.dayOfWeek] || String(s.dayOfWeek),
      `${s.startTime} - ${s.endTime}`,
      cls?.name || '-',
      cls?.subject || '-',
      s.room || cls?.room || '-',
      s.reminderEnabled ? `${s.reminderMinutes} min` : t(lang, 'pdfNo'),
      s.notes || '-',
    ];
  });

  if (lang === 'ar') {
    drawRtlTableToDoc({
      doc,
      landscape: true,
      title: `${t('ar', 'pdfScheduleTitle')} - ${params.yearLabel}`,
      subtitle: `${sorted.length} ${t('ar', 'navSchedule')}`,
      headers,
      rows,
      colWidthsRatio: [0.12, 0.14, 0.16, 0.16, 0.12, 0.12, 0.18],
    });
    doc.save(`Emploi_du_temps_${params.yearLabel}.pdf`.replace(/\s+/g, '_'));
    return;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(
    `${pdfSafe(t(lang, 'pdfScheduleTitle'))} - ${pdfSafe(params.yearLabel)}`,
    14,
    15
  );

  autoTable(doc, {
    startY: 22,
    head: [headers.map((h) => pdfSafe(h))],
    body: rows.map((r) => r.map((c) => pdfSafe(c))),
    theme: 'striped',
    headStyles: { fillColor: [30, 58, 138], fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 14, right: 14 },
  });

  doc.save(`Emploi_du_temps_${params.yearLabel}.pdf`.replace(/\s+/g, '_'));
}
