import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';
import { LeagueId, Match, Venue } from '../types/tournament';
import { LEAGUE_CONFIGS, formatIndonesianDate, formatShortTableDate } from '../data/seedData';

function formatScoreCell(m: Match): string {
  if (m.homeScore !== null && m.awayScore !== null) {
    return `${m.homeScore} - ${m.awayScore}`;
  }
  return m.time || '15.30';
}

function getMatchDisplayPair(m: Match): string {
  const h = m.homeSourceType === 'slot' && m.homeSlot ? `[${m.homeSlot}] ${m.homeTeamName}` : m.homeTeamName;
  const a = m.awaySourceType === 'slot' && m.awaySlot ? `[${m.awaySlot}] ${m.awayTeamName}` : m.awayTeamName;
  return `${h} vs ${a}`;
}

// ============================================================================
// 1. BRACKET EXPORTS (Excel, PDF, Word)
// ============================================================================

export function exportBracketExcel(leagueId: LeagueId, matches: Match[]) {
  const league = LEAGUE_CONFIGS[leagueId];
  const leagueMatches = matches
    .filter((m) => m.leagueId === leagueId)
    .sort((a, b) => a.order - b.order);

  const rows: (string | number)[][] = [
    [`BAGAN PERTANDINGAN SEPAKBOLA ${league.name.toUpperCase()} 2026`],
    ['PSSI KABUPATEN TEMANGGUNG · SISTEM GUGUR (KNOCKOUT)'],
    [],
    ['Babak', 'Kode', 'Tim Tuan Rumah', 'Skor', 'Tim Tamu', 'Tanggal', 'Jam', 'Lapangan', 'Status'],
    ...leagueMatches.map((m) => [
      m.roundLabel,
      m.matchCode,
      m.homeSourceType === 'slot' && m.homeSlot ? `[${m.homeSlot}] ${m.homeTeamName}` : m.homeTeamName,
      m.homeScore !== null && m.awayScore !== null ? `${m.homeScore} - ${m.awayScore}` : '-',
      m.awaySourceType === 'slot' && m.awaySlot ? `[${m.awaySlot}] ${m.awayTeamName}` : m.awayTeamName,
      formatIndonesianDate(m.date),
      `${m.time} WIB`,
      m.venueName,
      m.status === 'completed' ? 'Selesai' : m.status === 'live' ? 'Berlangsung' : 'Terjadwal',
    ]),
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 20 },
    { wch: 13 },
    { wch: 30 },
    { wch: 10 },
    { wch: 30 },
    { wch: 20 },
    { wch: 12 },
    { wch: 24 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, league.shortName);
  XLSX.writeFile(wb, `Bagan_${league.shortName.replace(/\s+/g, '_')}_PSSI_Temanggung_2026.xlsx`);
}

export function exportBracketPDF(leagueId: LeagueId, matches: Match[]) {
  const league = LEAGUE_CONFIGS[leagueId];
  const leagueMatches = matches
    .filter((m) => m.leagueId === leagueId)
    .sort((a, b) => a.order - b.order);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(37, 36, 58);
  doc.text(`BAGAN PERTANDINGAN ${league.name.toUpperCase()} 2026`, 14, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 100, 120);
  doc.text('Asosiasi Kabupaten PSSI Temanggung · Sistem Gugur (Knockout System)', 14, 22);

  autoTable(doc, {
    startY: 28,
    head: [['Babak', 'Kode', 'Tim 1', 'Skor', 'Tim 2', 'Tanggal', 'Jam', 'Lapangan']],
    body: leagueMatches.map((m) => [
      m.roundLabel,
      m.matchCode,
      m.homeSourceType === 'slot' && m.homeSlot ? `[${m.homeSlot}] ${m.homeTeamName}` : m.homeTeamName,
      formatScoreCell(m),
      m.awaySourceType === 'slot' && m.awaySlot ? `[${m.awaySlot}] ${m.awayTeamName}` : m.awayTeamName,
      formatShortTableDate(m.date),
      `${m.time} WIB`,
      m.venueName,
    ]),
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [122, 14, 34], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 245, 246] },
  });

  doc.save(`Bagan_${league.shortName.replace(/\s+/g, '_')}_PSSI_Temanggung_2026.pdf`);
}

export async function exportBracketWord(leagueId: LeagueId, matches: Match[]) {
  const league = LEAGUE_CONFIGS[leagueId];
  const leagueMatches = matches
    .filter((m) => m.leagueId === leagueId)
    .sort((a, b) => a.order - b.order);

  const headerCells = ['Babak', 'Kode', 'Tim 1', 'Skor', 'Tim 2', 'Tanggal & Lapangan'].map(
    (label) =>
      new TableCell({
        shading: { fill: '7A0E22' },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: label, bold: true, color: 'FFFFFF', size: 20, font: 'Calibri' })],
          }),
        ],
      })
  );

  const dataRows = leagueMatches.map(
    (m) =>
      new TableRow({
        children: [
          m.roundLabel,
          m.matchCode,
          m.homeSourceType === 'slot' && m.homeSlot ? `[${m.homeSlot}] ${m.homeTeamName}` : m.homeTeamName,
          formatScoreCell(m),
          m.awaySourceType === 'slot' && m.awaySlot ? `[${m.awaySlot}] ${m.awayTeamName}` : m.awayTeamName,
          `${formatShortTableDate(m.date)} · ${m.venueName}`,
        ].map(
          (val) =>
            new TableCell({
              children: [
                new Paragraph({
                  children: [new TextRun({ text: String(val), size: 19, font: 'Calibri' })],
                }),
              ],
            })
        ),
      })
  );

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: `BAGAN PERTANDINGAN ${league.name.toUpperCase()} 2026`,
                bold: true,
                size: 28,
                color: '25243A',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 240 },
            children: [
              new TextRun({
                text: 'PSSI Kabupaten Temanggung · Sistem Gugur (Knockout System)',
                size: 20,
                color: '85859A',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [new TableRow({ children: headerCells }), ...dataRows],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `Bagan_${league.shortName.replace(/\s+/g, '_')}_PSSI_Temanggung_2026.docx`);
}

// ============================================================================
// 2. SCHEDULE & RESULTS EXPORTS (Excel, PDF Serif, Word Serif)
// ============================================================================

export function exportScheduleExcel(
  venues: Venue[],
  dates: string[],
  matches: Match[]
) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Matriks Jadwal (sesuai tabel PDF)
  const matrixHeader = ['No', 'Lapangan', ...dates.map((d) => formatShortTableDate(d))];
  const matrixRows: (string | number)[][] = [
    ['JADWAL PERTANDINGAN SEPAKBOLA PSSI KABUPATEN TEMANGGUNG 2026'],
    ['Liga 1, Liga 2, dan Liga 3'],
    [],
    matrixHeader,
    ...venues.map((v, idx) => [
      idx + 1,
      v.name,
      ...dates.map((d) => {
        const cellMatches = matches.filter((m) => m.venueId === v.id && m.date === d);
        if (cellMatches.length === 0) return '-';
        return cellMatches
          .map((m) => `${LEAGUE_CONFIGS[m.leagueId].shortName}: ${getMatchDisplayPair(m)} (${m.matchCode})`)
          .join(' | ');
      }),
    ]),
  ];
  const wsMatrix = XLSX.utils.aoa_to_sheet(matrixRows);
  wsMatrix['!cols'] = [{ wch: 5 }, { wch: 24 }, ...dates.map(() => ({ wch: 32 }))];
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'Matriks Jadwal');

  // Sheet 2: Jadwal & Hasil Lengkap
  const sorted = [...matches].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  const fixtureRows: (string | number)[][] = [
    ['JADWAL & HASIL PERTANDINGAN LENGKAP PSSI TEMANGGUNG 2026'],
    [],
    ['Hari & Tanggal', 'Jam', 'Liga', 'Babak', 'Kode', 'Lapangan', 'Tim Tuan Rumah', 'Skor', 'Tim Tamu', 'Status'],
    ...sorted.map((m) => [
      formatIndonesianDate(m.date, true),
      `${m.time} WIB`,
      LEAGUE_CONFIGS[m.leagueId].shortName,
      m.roundLabel,
      m.matchCode,
      m.venueName,
      m.homeTeamName,
      m.homeScore !== null && m.awayScore !== null ? `${m.homeScore} - ${m.awayScore}` : 'vs',
      m.awayTeamName,
      m.status === 'completed' ? 'Selesai' : m.status === 'live' ? 'Berlangsung' : 'Terjadwal',
    ]),
  ];
  const wsFixtures = XLSX.utils.aoa_to_sheet(fixtureRows);
  wsFixtures['!cols'] = [
    { wch: 26 },
    { wch: 11 },
    { wch: 10 },
    { wch: 18 },
    { wch: 12 },
    { wch: 22 },
    { wch: 28 },
    { wch: 10 },
    { wch: 28 },
    { wch: 13 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFixtures, 'Jadwal & Hasil');

  XLSX.writeFile(wb, 'Jadwal_Pertandingan_PSSI_Temanggung_2026.xlsx');
}

export function exportSchedulePDFSerif(
  venues: Venue[],
  dates: string[],
  matches: Match[]
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  // Serif header ('times')
  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(30, 30, 45);
  doc.text('JADWAL PERTANDINGAN SEPAKBOLA KABUPATEN TEMANGGUNG', 148.5, 16, { align: 'center' });

  doc.setFont('times', 'italic');
  doc.setFontSize(11);
  doc.setTextColor(90, 90, 110);
  doc.text('Kompetisi Resmi Liga 1, Liga 2, dan Liga 3 · PSSI Kabupaten Temanggung Tahun 2026', 148.5, 22, {
    align: 'center',
  });

  // Page 1: Matrix Table with Times Serif
  autoTable(doc, {
    startY: 28,
    head: [['No', 'Lapangan', ...dates.map((d) => formatShortTableDate(d))]],
    body: venues.map((v, idx) => [
      String(idx + 1),
      v.name,
      ...dates.map((d) => {
        const cellMatches = matches.filter((m) => m.venueId === v.id && m.date === d);
        if (cellMatches.length === 0) return '—';
        return cellMatches
          .map((m) => `${LEAGUE_CONFIGS[m.leagueId].shortName}\n${getMatchDisplayPair(m)} (${m.matchCode})`)
          .join('\n\n');
      }),
    ]),
    styles: { font: 'times', fontSize: 8.5, cellPadding: 2.5, valign: 'middle' },
    headStyles: { fillColor: [28, 11, 16], textColor: 255, font: 'times', fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [251, 246, 247] },
  });

  // Page 2: Detailed Matchday Fixtures & Scores (Serif)
  doc.addPage('a4', 'landscape');
  doc.setFont('times', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(30, 30, 45);
  doc.text('DAFTAR JADWAL & HASIL PERTANDINGAN RESMI', 148.5, 16, { align: 'center' });

  const sorted = [...matches].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  autoTable(doc, {
    startY: 24,
    head: [['Hari & Tanggal', 'Jam', 'Liga', 'Babak (Kode)', 'Lapangan', 'Tim Tuan Rumah', 'Skor', 'Tim Tamu']],
    body: sorted.map((m) => [
      formatIndonesianDate(m.date, true),
      `${m.time} WIB`,
      LEAGUE_CONFIGS[m.leagueId].shortName,
      `${m.roundLabel} (${m.matchCode})`,
      m.venueName,
      m.homeTeamName,
      m.homeScore !== null && m.awayScore !== null ? `${m.homeScore} - ${m.awayScore}` : 'vs',
      m.awayTeamName,
    ]),
    styles: { font: 'times', fontSize: 9, cellPadding: 2.8, valign: 'middle' },
    headStyles: { fillColor: [122, 14, 34], textColor: 255, font: 'times', fontStyle: 'bold' },
    columnStyles: { 6: { halign: 'center', fontStyle: 'bold' } },
    alternateRowStyles: { fillColor: [251, 246, 247] },
  });

  doc.save('Jadwal_Hasil_PSSI_Temanggung_2026_Serif.pdf');
}

export async function exportScheduleWordSerif(
  venues: Venue[],
  dates: string[],
  matches: Match[]
) {
  const SERIF_FONT = 'Georgia';
  const sorted = [...matches].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);

  const cellBorder = {
    top: { style: BorderStyle.SINGLE, size: 4, color: 'D5D6E3' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: 'D5D6E3' },
    left: { style: BorderStyle.SINGLE, size: 4, color: 'D5D6E3' },
    right: { style: BorderStyle.SINGLE, size: 4, color: 'D5D6E3' },
  };

  // Matrix Table
  const matrixHead = ['No', 'Lapangan', ...dates.map((d) => formatShortTableDate(d))].map(
    (label) =>
      new TableCell({
        shading: { fill: '1C0B10' },
        borders: cellBorder,
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ text: label, bold: true, color: 'FFFFFF', font: SERIF_FONT, size: 18 }),
            ],
          }),
        ],
      })
  );

  const matrixBody = venues.map(
    (v, idx) =>
      new TableRow({
        children: [
          new TableCell({
            borders: cellBorder,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: String(idx + 1), font: SERIF_FONT, size: 17 })],
              }),
            ],
          }),
          new TableCell({
            borders: cellBorder,
            children: [
              new Paragraph({
                children: [new TextRun({ text: v.name, bold: true, font: SERIF_FONT, size: 17 })],
              }),
            ],
          }),
          ...dates.map((d) => {
            const cellMatches = matches.filter((m) => m.venueId === v.id && m.date === d);
            const paras =
              cellMatches.length === 0
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [new TextRun({ text: '—', color: '85859A', font: SERIF_FONT, size: 17 })],
                    }),
                  ]
                : cellMatches.map(
                    (m) =>
                      new Paragraph({
                        spacing: { after: 60 },
                        children: [
                          new TextRun({
                            text: `${LEAGUE_CONFIGS[m.leagueId].shortName}: `,
                            bold: true,
                            font: SERIF_FONT,
                            size: 16,
                          }),
                          new TextRun({
                            text: `${getMatchDisplayPair(m)} (${m.matchCode})`,
                            font: SERIF_FONT,
                            size: 16,
                          }),
                        ],
                      })
                  );
            return new TableCell({ borders: cellBorder, children: paras });
          }),
        ],
      })
  );

  // Fixtures Table
  const fixHead = ['Hari & Tanggal', 'Jam', 'Liga', 'Lapangan', 'Pertandingan & Skor'].map(
    (label) =>
      new TableCell({
        shading: { fill: '7A0E22' },
        borders: cellBorder,
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ text: label, bold: true, color: 'FFFFFF', font: SERIF_FONT, size: 18 }),
            ],
          }),
        ],
      })
  );

  const fixBody = sorted.map(
    (m) =>
      new TableRow({
        children: [
          formatIndonesianDate(m.date, true),
          `${m.time} WIB`,
          LEAGUE_CONFIGS[m.leagueId].shortName,
          m.venueName,
          `${m.homeTeamName}  ${
            m.homeScore !== null && m.awayScore !== null ? `[${m.homeScore} - ${m.awayScore}]` : 'vs'
          }  ${m.awayTeamName}`,
        ].map(
          (txt) =>
            new TableCell({
              borders: cellBorder,
              children: [
                new Paragraph({
                  children: [new TextRun({ text: txt, font: SERIF_FONT, size: 17 })],
                }),
              ],
            })
        ),
      })
  );

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: 'JADWAL & HASIL PERTANDINGAN PSSI KABUPATEN TEMANGGUNG',
                bold: true,
                font: SERIF_FONT,
                size: 28,
                color: '25243A',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 280 },
            children: [
              new TextRun({
                text: 'Kompetisi Resmi Liga 1, Liga 2, dan Liga 3 Tahun 2026',
                italics: true,
                font: SERIF_FONT,
                size: 20,
                color: '66667A',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: 'I. Matriks Jadwal Lapangan',
                bold: true,
                font: SERIF_FONT,
                size: 22,
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [new TableRow({ children: matrixHead }), ...matrixBody],
          }),
          new Paragraph({
            spacing: { before: 320, after: 120 },
            children: [
              new TextRun({
                text: 'II. Daftar Pertandingan & Skor Resmi',
                bold: true,
                font: SERIF_FONT,
                size: 22,
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [new TableRow({ children: fixHead }), ...fixBody],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, 'Jadwal_Hasil_PSSI_Temanggung_2026_Serif.docx');
}
