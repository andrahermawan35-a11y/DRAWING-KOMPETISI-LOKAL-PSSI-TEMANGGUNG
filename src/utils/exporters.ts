import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';
import { LeagueId, Match, Venue } from '../types/tournament';
import {
  LEAGUE_CONFIGS,
  compareMatchDates,
  formatIndonesianDate,
  formatShortTableDate,
} from '../data/seedData';

function formatScoreCell(m: Match): string {
  if (m.homeScore !== null && m.awayScore !== null) {
    return `${m.homeScore} - ${m.awayScore}`;
  }
  return m.time || '15.30';
}

function getPreviewMatchLabel(m: Match): string {
  const h =
    m.homeSourceType === 'slot' && m.homeSlot && !m.homeTeamId
      ? String(m.homeSlot)
      : m.homeTeamId
      ? m.homeTeamName
      : m.homeFromMatch || m.homeTeamName;

  const a =
    m.awaySourceType === 'slot' && m.awaySlot && !m.awayTeamId
      ? String(m.awaySlot)
      : m.awayTeamId
      ? m.awayTeamName
      : m.awayFromMatch || m.awayTeamName;

  return `${h} vs ${a}`;
}

function getMatchDisplayPair(m: Match): string {
  const h = m.homeSourceType === 'slot' && m.homeSlot ? `[${m.homeSlot}] ${m.homeTeamName}` : m.homeTeamName;
  const a = m.awaySourceType === 'slot' && m.awaySlot ? `[${m.awaySlot}] ${m.awayTeamName}` : m.awayTeamName;
  return `${h} vs ${a}`;
}

function matchesVenue(m: Match, v: Venue): boolean {
  return m.venueId === v.id || m.venueName.toLowerCase() === v.name.toLowerCase();
}

// ============================================================================
// BRACKET GEOMETRY (100% Identical to BracketView.tsx Preview)
// ============================================================================

const CARD_W = 264;
const CARD_H = 114;
const COL_GAP = 56;
const R16_PITCH = 130;

interface ConnectorLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  gold?: boolean;
}

interface PlacedCard {
  match?: Match;
  fallbackTitle: string;
  x: number;
  y: number;
}

interface RoundHeaderSpec {
  title: string;
  subtitle: string;
  x: number;
  isFinal?: boolean;
}

interface BracketRenderModel {
  numCols: number;
  treeWidth: number;
  treeHeight: number;
  finalColX: number;
  finalCenter: number;
  roundHeaders: RoundHeaderSpec[];
  lines: ConnectorLine[];
  cards: PlacedCard[];
  customCards: PlacedCard[];
  customHeaderY: number | null;
  championName: string | null;
  totalWidth: number;
  totalHeight: number;
  padX: number;
  bannerTop: number;
  bannerHeight: number;
  roundHeaderTop: number;
  roundHeaderHeight: number;
  treeTop: number;
}

function buildBracketRenderModel(leagueId: LeagueId, matches: Match[]): BracketRenderModel {
  const leagueMatches = matches
    .filter((m) => m.leagueId === leagueId)
    .sort((a, b) => a.order - b.order);

  const findByCode = (code: string) => leagueMatches.find((m) => m.matchCode === code);

  const standardCodes =
    leagueId === 'liga3'
      ? ['A', 'B', 'C', 'D', 'I', 'E', 'F', 'J', 'K', 'G', 'H', 'L', 'M', 'N', 'O', 'P', 'Semifinal 1', 'Semifinal 2', 'Final']
      : ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'Semifinal 1', 'Semifinal 2', 'Final'];

  const customMatches = leagueMatches.filter((m) => !standardCodes.includes(m.matchCode));

  const finalMatch = findByCode('Final');
  const championName =
    finalMatch?.winnerSide === 'home'
      ? finalMatch.homeTeamName
      : finalMatch?.winnerSide === 'away'
      ? finalMatch.awayTeamName
      : null;

  const colX = (colIdx: number) => colIdx * (CARD_W + COL_GAP);
  const treeHeight = 7 * R16_PITCH + CARD_H; // 1024

  const r16Centers = Array.from({ length: 8 }, (_, i) => i * R16_PITCH + CARD_H / 2);
  const qfCenters = [
    (r16Centers[0] + r16Centers[1]) / 2,
    (r16Centers[2] + r16Centers[3]) / 2,
    (r16Centers[4] + r16Centers[5]) / 2,
    (r16Centers[6] + r16Centers[7]) / 2,
  ];
  const sfCenters = [(qfCenters[0] + qfCenters[1]) / 2, (qfCenters[2] + qfCenters[3]) / 2];
  const finalCenter = (sfCenters[0] + sfCenters[1]) / 2;

  const lines: ConnectorLine[] = [];
  const cards: PlacedCard[] = [];

  const r16Codes =
    leagueId === 'liga3'
      ? ['I', 'E', 'F', 'J', 'K', 'G', 'H', 'L']
      : ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const qfCodes = leagueId === 'liga3' ? ['M', 'N', 'O', 'P'] : ['I', 'J', 'K', 'L'];

  const numCols = leagueId === 'liga3' ? 5 : 4;
  const treeWidth = colX(numCols - 1) + CARD_W;

  const roundHeaders: RoundHeaderSpec[] = [];
  if (leagueId === 'liga3') {
    roundHeaders.push({
      title: 'BABAK PENDAHULUAN',
      subtitle: 'Tgl 10 Des 2026',
      x: colX(0),
    });
  }
  roundHeaders.push({
    title: 'BABAK 16 BESAR',
    subtitle:
      leagueId === 'liga1'
        ? '12 & 13 Des 2026'
        : leagueId === 'liga2'
        ? '11 & 12 Des 2026'
        : '10 & 11 Des 2026',
    x: colX(leagueId === 'liga3' ? 1 : 0),
  });
  roundHeaders.push({
    title: 'PEREMPAT FINAL (8 BESAR)',
    subtitle:
      leagueId === 'liga1' ? '15 Des 2026' : leagueId === 'liga2' ? '14 Des 2026' : '13 Des 2026',
    x: colX(leagueId === 'liga3' ? 2 : 1),
  });
  roundHeaders.push({
    title: 'SEMIFINAL',
    subtitle: 'Stadion Bhumi Phala · Tanggal Menyusul',
    x: colX(leagueId === 'liga3' ? 3 : 2),
  });
  roundHeaders.push({
    title: 'FINAL & JUARA',
    subtitle: 'Stadion Bhumi Phala · Tanggal Menyusul',
    x: colX(numCols - 1),
    isFinal: true,
  });

  if (leagueId === 'liga3') {
    const preSpecs = [
      { code: 'A', r16Idx: 0 },
      { code: 'B', r16Idx: 3 },
      { code: 'C', r16Idx: 4 },
      { code: 'D', r16Idx: 7 },
    ];
    preSpecs.forEach(({ code, r16Idx }) => {
      lines.push({
        x1: colX(0) + CARD_W,
        y1: r16Centers[r16Idx],
        x2: colX(1),
        y2: r16Centers[r16Idx],
      });
      cards.push({
        match: findByCode(code),
        fallbackTitle: `Match ${code}`,
        x: colX(0),
        y: r16Centers[r16Idx] - CARD_H / 2,
      });
    });

    r16Centers.forEach((cy, idx) => {
      lines.push({
        x1: colX(1) + CARD_W,
        y1: cy,
        x2: colX(2),
        y2: qfCenters[Math.floor(idx / 2)],
      });
    });
    qfCenters.forEach((cy, idx) => {
      lines.push({
        x1: colX(2) + CARD_W,
        y1: cy,
        x2: colX(3),
        y2: sfCenters[Math.floor(idx / 2)],
      });
    });
    sfCenters.forEach((cy) => {
      lines.push({
        x1: colX(3) + CARD_W,
        y1: cy,
        x2: colX(4),
        y2: finalCenter,
        gold: true,
      });
    });
  } else {
    r16Centers.forEach((cy, idx) => {
      lines.push({
        x1: colX(0) + CARD_W,
        y1: cy,
        x2: colX(1),
        y2: qfCenters[Math.floor(idx / 2)],
      });
    });
    qfCenters.forEach((cy, idx) => {
      lines.push({
        x1: colX(1) + CARD_W,
        y1: cy,
        x2: colX(2),
        y2: sfCenters[Math.floor(idx / 2)],
      });
    });
    sfCenters.forEach((cy) => {
      lines.push({
        x1: colX(2) + CARD_W,
        y1: cy,
        x2: colX(3),
        y2: finalCenter,
        gold: true,
      });
    });
  }

  r16Codes.forEach((code, idx) => {
    cards.push({
      match: findByCode(code),
      fallbackTitle: `Match ${code}`,
      x: colX(leagueId === 'liga3' ? 1 : 0),
      y: r16Centers[idx] - CARD_H / 2,
    });
  });

  qfCodes.forEach((code, idx) => {
    cards.push({
      match: findByCode(code),
      fallbackTitle: `Match ${code}`,
      x: colX(leagueId === 'liga3' ? 2 : 1),
      y: qfCenters[idx] - CARD_H / 2,
    });
  });

  ['Semifinal 1', 'Semifinal 2'].forEach((code, idx) => {
    cards.push({
      match: findByCode(code),
      fallbackTitle: code,
      x: colX(leagueId === 'liga3' ? 3 : 2),
      y: sfCenters[idx] - CARD_H / 2,
    });
  });

  const finalColX = colX(numCols - 1);
  cards.push({
    match: finalMatch,
    fallbackTitle: 'Final',
    x: finalColX,
    y: finalCenter - CARD_H / 2,
  });

  const padX = 36;
  const bannerTop = 28;
  const bannerHeight = 82;
  const roundHeaderTop = bannerTop + bannerHeight + 22;
  const roundHeaderHeight = 52;
  const treeTop = roundHeaderTop + roundHeaderHeight + 24;

  const customCards: PlacedCard[] = [];
  let customHeaderY: number | null = null;
  let extraHeight = 0;

  if (customMatches.length > 0) {
    customHeaderY = treeTop + treeHeight + 30;
    const rowsStartY = customHeaderY + 34;
    customMatches.forEach((m, idx) => {
      const col = idx % numCols;
      const row = Math.floor(idx / numCols);
      customCards.push({
        match: m,
        fallbackTitle: m.matchCode,
        x: colX(col),
        y: rowsStartY + row * (CARD_H + 18) - treeTop,
      });
    });
    const totalCustomRows = Math.ceil(customMatches.length / numCols);
    extraHeight = 30 + 34 + totalCustomRows * (CARD_H + 18);
  }

  return {
    numCols,
    treeWidth,
    treeHeight,
    finalColX,
    finalCenter,
    roundHeaders,
    lines,
    cards,
    customCards,
    customHeaderY,
    championName,
    totalWidth: treeWidth + padX * 2,
    totalHeight: treeTop + treeHeight + extraHeight + 34,
    padX,
    bannerTop,
    bannerHeight,
    roundHeaderTop,
    roundHeaderHeight,
    treeTop,
  };
}

// ============================================================================
// HIGH-DPI CANVAS BRACKET RENDERER (Used for Word .docx Preview-Exact Output)
// ============================================================================

function drawRoundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fitCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function drawTrophyIconCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const s = size / 24;
  ctx.translate(cx - 12 * s, cy - 12 * s);
  ctx.scale(s, s);
  // Cup bowl
  ctx.beginPath();
  ctx.moveTo(7, 4);
  ctx.lineTo(17, 4);
  ctx.lineTo(16, 11);
  ctx.quadraticCurveTo(16, 15, 12, 15);
  ctx.quadraticCurveTo(8, 15, 8, 11);
  ctx.closePath();
  ctx.stroke();
  // Handles
  ctx.beginPath();
  ctx.moveTo(7, 6);
  ctx.lineTo(4.5, 6);
  ctx.quadraticCurveTo(3.5, 9.5, 7, 10.5);
  ctx.moveTo(17, 6);
  ctx.lineTo(19.5, 6);
  ctx.quadraticCurveTo(20.5, 9.5, 17, 10.5);
  ctx.stroke();
  // Stem & base
  ctx.beginPath();
  ctx.moveTo(12, 15);
  ctx.lineTo(12, 19);
  ctx.moveTo(8, 21);
  ctx.lineTo(16, 21);
  ctx.moveTo(9.5, 19);
  ctx.lineTo(14.5, 19);
  ctx.stroke();
  ctx.restore();
}

function drawCanvasCard(
  ctx: CanvasRenderingContext2D,
  card: PlacedCard,
  ox: number,
  oy: number
) {
  const x = ox + card.x;
  const y = oy + card.y;
  const m = card.match;

  if (!m) {
    ctx.save();
    drawRoundRectPath(ctx, x, y, CARD_W, CARD_H, 10);
    ctx.fillStyle = '#160B0E';
    ctx.fill();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = '#6E1A2A';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#D6B4BB';
    ctx.font = '600 13px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${card.fallbackTitle} (Kosong)`, x + CARD_W / 2, y + CARD_H / 2);
    ctx.restore();
    return;
  }

  const homeWon = m.winnerSide === 'home';
  const awayWon = m.winnerSide === 'away';
  const isLive = m.status === 'live';

  ctx.save();
  // Card outer shadow + clip
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  drawRoundRectPath(ctx, x, y, CARD_W, CARD_H, 10);
  ctx.fillStyle = '#1B0A0F';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.save();
  drawRoundRectPath(ctx, x, y, CARD_W, CARD_H, 10);
  ctx.clip();

  // 1. Header bar (h=26)
  const hdrGrad = ctx.createLinearGradient(x, y, x + CARD_W, y);
  hdrGrad.addColorStop(0, '#8B0F24');
  hdrGrad.addColorStop(1, '#4A0814');
  ctx.fillStyle = hdrGrad;
  ctx.fillRect(x, y, CARD_W, 26);

  ctx.strokeStyle = 'rgba(200,30,58,0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 26);
  ctx.lineTo(x + CARD_W, y + 26);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 11.5px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const codeText = `MATCH ${m.matchCode.toUpperCase()}`;
  ctx.fillText(codeText, x + 10, y + 13);

  if (m.status === 'completed' || m.status === 'live') {
    const badgeLabel = m.status === 'completed' ? 'Selesai' : 'Live';
    const badgeW = m.status === 'completed' ? 46 : 32;
    const bx = x + 14 + ctx.measureText(codeText).width;
    drawRoundRectPath(ctx, bx, y + 5, badgeW, 16, 4);
    ctx.fillStyle = m.status === 'completed' ? '#059669' : '#F59E0B';
    ctx.fill();
    ctx.fillStyle = m.status === 'completed' ? '#FFFFFF' : '#11080A';
    ctx.font = '700 10px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(badgeLabel, bx + badgeW / 2, y + 13.5);
  }

  // 2. Home KPI Row (h=33)
  const drawTeamRow = (
    rowY: number,
    isHome: boolean,
    won: boolean,
    sourceType: Match['homeSourceType'],
    slot: number | null,
    teamId: string | null,
    teamName: string,
    score: number | null
  ) => {
    const rowGrad = ctx.createLinearGradient(x, rowY, x + CARD_W, rowY);
    if (won) {
      rowGrad.addColorStop(0, '#0B3B2A');
      rowGrad.addColorStop(1, '#08241A');
    } else if (isHome) {
      rowGrad.addColorStop(0, '#2E0B13');
      rowGrad.addColorStop(1, '#17090C');
    } else {
      rowGrad.addColorStop(0, '#240910');
      rowGrad.addColorStop(1, '#12070A');
    }
    ctx.fillStyle = rowGrad;
    ctx.fillRect(x, rowY, CARD_W, 33);

    ctx.strokeStyle = '#3D141D';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, rowY + 33);
    ctx.lineTo(x + CARD_W, rowY + 33);
    ctx.stroke();

    let textX = x + 10;
    if (sourceType === 'slot' && slot !== null) {
      drawRoundRectPath(ctx, textX, rowY + 5.5, 22, 22, 5);
      ctx.fillStyle = isHome ? '#C81E3A' : '#9E142C';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 11.5px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(slot), textX + 11, rowY + 17);
      textX += 29;
    }

    // Score box on right
    const scoreBoxW = 28;
    const scoreBoxX = x + CARD_W - 10 - scoreBoxW;
    drawRoundRectPath(ctx, scoreBoxX, rowY + 5, scoreBoxW, 23, 4);
    ctx.fillStyle = '#0B0708';
    ctx.fill();
    ctx.strokeStyle = '#5C1A28';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#FCD34D';
    ctx.font = '800 13px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(score !== null ? String(score) : '—', scoreBoxX + scoreBoxW / 2, rowY + 17);

    // Team name
    const maxTextW = scoreBoxX - textX - 8;
    ctx.fillStyle = won ? '#6EE7B7' : teamId ? '#FFFFFF' : '#E6CFD4';
    ctx.font = won ? '800 13px Inter, Arial, sans-serif' : teamId ? '700 13px Inter, Arial, sans-serif' : '600 12.5px Inter, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitCanvasText(ctx, teamName, maxTextW), textX, rowY + 17);
  };

  drawTeamRow(
    y + 26,
    true,
    homeWon,
    m.homeSourceType,
    m.homeSlot,
    m.homeTeamId,
    m.homeTeamName,
    m.homeScore
  );
  drawTeamRow(
    y + 59,
    false,
    awayWon,
    m.awaySourceType,
    m.awaySlot,
    m.awayTeamId,
    m.awayTeamName,
    m.awayScore
  );

  // 3. Footer bar (h=22)
  const fy = y + 92;
  ctx.fillStyle = '#0D0709';
  ctx.fillRect(x, fy, CARD_W, 22);

  const dateStr = m.date ? formatShortTableDate(m.date) : 'Tanggal menyusul';
  ctx.font = '600 10.5px Inter, Arial, sans-serif';
  ctx.fillStyle = '#FCD34D';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(dateStr, x + CARD_W - 10, fy + 11.5);

  const dateW = ctx.measureText(dateStr).width;
  ctx.fillStyle = '#FF6B81';
  ctx.beginPath();
  ctx.arc(x + 13, fy + 11, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#F5E7EA';
  ctx.textAlign = 'left';
  const maxVenueW = CARD_W - dateW - 32;
  ctx.fillText(fitCanvasText(ctx, m.venueName, maxVenueW), x + 20, fy + 11.5);

  ctx.restore(); // end clip

  // Outer border
  drawRoundRectPath(ctx, x, y, CARD_W, CARD_H, 10);
  ctx.strokeStyle = isLive ? '#F59E0B' : '#9E142C';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

async function renderBracketToPngBytes(
  leagueId: LeagueId,
  matches: Match[]
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const league = LEAGUE_CONFIGS[leagueId];
  const model = buildBracketRenderModel(leagueId, matches);
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(model.totalWidth * scale);
  canvas.height = Math.round(model.totalHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia di browser.');

  ctx.scale(scale, scale);

  // Outer canvas background (#0F080A)
  ctx.fillStyle = '#0F080A';
  ctx.fillRect(0, 0, model.totalWidth, model.totalHeight);

  // Subtle frame border
  drawRoundRectPath(ctx, 8, 8, model.totalWidth - 16, model.totalHeight - 16, 16);
  ctx.strokeStyle = '#521824';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Title Banner (Maroon to Black Gradient matching BracketView)
  const bx = model.padX;
  const by = model.bannerTop;
  const bw = model.treeWidth;
  const bh = model.bannerHeight;
  const bannerGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
  bannerGrad.addColorStop(0, '#8F1126');
  bannerGrad.addColorStop(0.55, '#4A0814');
  bannerGrad.addColorStop(1, '#12080A');

  drawRoundRectPath(ctx, bx, by, bw, bh, 14);
  ctx.fillStyle = bannerGrad;
  ctx.fill();
  ctx.strokeStyle = '#C81E3A';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Trophy badge on left of banner
  drawRoundRectPath(ctx, bx + 18, by + 17, 48, 48, 12);
  ctx.fillStyle = '#2B070E';
  ctx.fill();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  drawTrophyIconCanvas(ctx, bx + 42, by + 41, 26, '#FCD34D');

  // League-Specific Title & Subtitle
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FCD34D';
  ctx.font = '700 12px Inter, Arial, sans-serif';
  ctx.fillText(
    'ASOSIASI KABUPATEN PSSI TEMANGGUNG · SISTEM GUGUR (KNOCKOUT)',
    bx + 80,
    by + 23
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 22px Inter, Arial, sans-serif';
  ctx.fillText(
    `BAGAN PERTANDINGAN SEPAKBOLA ${league.shortName.toUpperCase()} TEMANGGUNG 2026`,
    bx + 80,
    by + 48
  );

  ctx.fillStyle = '#F3DCE0';
  ctx.font = '500 12.5px Inter, Arial, sans-serif';
  const leagueMatchCount = matches.filter((m) => m.leagueId === leagueId).length;
  ctx.fillText(
    `Kompetisi Resmi ${league.name} · ${league.expectedTeams} Tim Peserta · ${leagueMatchCount} Pertandingan`,
    bx + 80,
    by + 67
  );

  // Right Pill Badge inside Banner
  const pillText = league.shortName.toUpperCase();
  drawRoundRectPath(ctx, bx + bw - 148, by + 23, 128, 36, 10);
  ctx.fillStyle = '#F59E0B';
  ctx.fill();
  ctx.fillStyle = '#11080A';
  ctx.font = '800 15px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(pillText, bx + bw - 84, by + 42);

  // Round Headers
  model.roundHeaders.forEach((rh) => {
    const rx = model.padX + rh.x;
    const ry = model.roundHeaderTop;
    const g = ctx.createLinearGradient(rx, ry, rx + CARD_W, ry);
    if (rh.isFinal) {
      g.addColorStop(0, '#B45309');
      g.addColorStop(1, '#6E0D1E');
    } else {
      g.addColorStop(0, '#5C0A16');
      g.addColorStop(1, '#2B070E');
    }
    drawRoundRectPath(ctx, rx, ry, CARD_W, model.roundHeaderHeight, 11);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = rh.isFinal ? '#F59E0B' : '#9E142C';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 13px Inter, Arial, sans-serif';
    ctx.fillText(rh.title, rx + CARD_W / 2, ry + 19);

    ctx.fillStyle = rh.isFinal ? '#FEF3C7' : '#FCD34D';
    ctx.font = '600 11.5px Inter, Arial, sans-serif';
    ctx.fillText(rh.subtitle, rx + CARD_W / 2, ry + 37);
  });

  // Orthogonal Connecting Lines
  const ox = model.padX;
  const oy = model.treeTop;

  model.lines.forEach((ln) => {
    const x1 = ox + ln.x1;
    const y1 = oy + ln.y1;
    const x2 = ox + ln.x2;
    const y2 = oy + ln.y2;
    const midX = x1 + (x2 - x1) / 2;

    ctx.save();
    ctx.beginPath();
    if (Math.abs(y1 - y2) < 1) {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    } else {
      ctx.moveTo(x1, y1);
      ctx.lineTo(midX, y1);
      ctx.lineTo(midX, y2);
      ctx.lineTo(x2, y2);
    }
    ctx.strokeStyle = ln.gold ? '#F59E0B' : '#E11D48';
    ctx.lineWidth = ln.gold ? 3 : 2.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.fillStyle = ln.gold ? '#F59E0B' : '#FF6B81';
    ctx.beginPath();
    ctx.arc(x1, y1, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x2, y2, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Connector from Final down to JUARA KPI Card
  const finalCenterX = ox + model.finalColX + CARD_W / 2;
  const finalBottomY = oy + model.finalCenter + CARD_H / 2;
  const juaraY = finalBottomY + 34;
  ctx.save();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(finalCenterX, finalBottomY);
  ctx.lineTo(finalCenterX, juaraY);
  ctx.stroke();
  ctx.restore();

  // Draw all Match Solid KPI Cards
  model.cards.forEach((card) => drawCanvasCard(ctx, card, ox, oy));

  // Solid JUARA KPI Card
  const jx = ox + model.finalColX;
  const jh = 104;
  const jGrad = ctx.createLinearGradient(jx, juaraY, jx + CARD_W, juaraY + jh);
  jGrad.addColorStop(0, '#7A0E22');
  jGrad.addColorStop(0.5, '#3A0812');
  jGrad.addColorStop(1, '#11080A');

  drawRoundRectPath(ctx, jx, juaraY, CARD_W, jh, 12);
  ctx.fillStyle = jGrad;
  ctx.fill();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  drawTrophyIconCanvas(ctx, jx + CARD_W / 2, juaraY + 28, 28, '#FCD34D');

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FCD34D';
  ctx.font = '800 12px Inter, Arial, sans-serif';
  ctx.fillText(`JUARA ${league.shortName.toUpperCase()} 2026`, jx + CARD_W / 2, juaraY + 56);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 15.5px Inter, Arial, sans-serif';
  ctx.fillText(
    fitCanvasText(ctx, model.championName || 'Menunggu Hasil Final', CARD_W - 24),
    jx + CARD_W / 2,
    juaraY + 80
  );

  // Custom added matches section if any
  if (model.customHeaderY !== null && model.customCards.length > 0) {
    ctx.strokeStyle = '#4D1622';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ox, model.customHeaderY - 12);
    ctx.lineTo(ox + model.treeWidth, model.customHeaderY - 12);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 16px Inter, Arial, sans-serif';
    ctx.fillText('Pertandingan Tambahan', ox, model.customHeaderY + 10);

    model.customCards.forEach((card) => drawCanvasCard(ctx, card, ox, oy));
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Gagal merender gambar bagan.');
  const buf = await blob.arrayBuffer();
  return { bytes: new Uint8Array(buf), width: model.totalWidth, height: model.totalHeight };
}

// ============================================================================
// 1. BRACKET EXPORTS (Excel, Vector Precision PDF, Exact Visual Word)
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
      m.date ? formatIndonesianDate(m.date) : 'Tanggal menyusul',
      m.time ? `${m.time} WIB` : '-',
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

function fitPdfText(doc: jsPDF, text: string, maxWidth: number): string {
  if (doc.getTextWidth(text) <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && doc.getTextWidth(`${trimmed}...`) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

export function exportBracketPDF(leagueId: LeagueId, matches: Match[]) {
  const league = LEAGUE_CONFIGS[leagueId];
  const model = buildBracketRenderModel(leagueId, matches);

  // Landscape A3 gives crisp, spacious vector print fidelity on 1 single page
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // Fill entire page with dark maroon-black preview canvas background
  doc.setFillColor(15, 8, 10); // #0F080A
  doc.rect(0, 0, pageW, pageH, 'F');

  const margin = 18;
  const availW = pageW - margin * 2;
  const availH = pageH - margin * 2;
  const scale = Math.min(availW / model.totalWidth, availH / model.totalHeight);

  const renderW = model.totalWidth * scale;
  const renderH = model.totalHeight * scale;
  const baseX = (pageW - renderW) / 2;
  const baseY = (pageH - renderH) / 2;

  const px = (val: number) => baseX + val * scale;
  const py = (val: number) => baseY + val * scale;
  const sc = (val: number) => val * scale;

  // Outer card frame
  doc.setDrawColor(82, 24, 36); // #521824
  doc.setLineWidth(1.2);
  doc.roundedRect(px(6), py(6), sc(model.totalWidth - 12), sc(model.totalHeight - 12), sc(14), sc(14), 'S');

  // Top Banner with league-specific title
  const bx = px(model.padX);
  const by = py(model.bannerTop);
  const bw = sc(model.treeWidth);
  const bh = sc(model.bannerHeight);

  doc.setFillColor(110, 13, 30); // #6E0D1E
  doc.setDrawColor(200, 30, 58); // #C81E3A
  doc.setLineWidth(1.2);
  doc.roundedRect(bx, by, bw, bh, sc(12), sc(12), 'FD');

  // Accent right panel in banner
  doc.setFillColor(43, 7, 14); // #2B070E
  doc.roundedRect(bx + bw * 0.62, by + 1, bw * 0.38 - 1, bh - 2, sc(10), sc(10), 'F');

  // Trophy crest box inside banner
  doc.setFillColor(43, 7, 14);
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(1);
  doc.roundedRect(bx + sc(18), by + sc(17), sc(48), sc(48), sc(10), sc(10), 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(8, sc(13)));
  doc.setTextColor(252, 211, 77); // #FCD34D
  doc.text('PSSI', bx + sc(42), by + sc(45), { align: 'center' });

  // Banner Typography
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(7, sc(11)));
  doc.setTextColor(252, 211, 77);
  doc.text(
    'ASOSIASI KABUPATEN PSSI TEMANGGUNG  ·  SISTEM GUGUR (KNOCKOUT)',
    bx + sc(80),
    by + sc(24)
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(10, sc(20)));
  doc.setTextColor(255, 255, 255);
  doc.text(
    `BAGAN PERTANDINGAN SEPAKBOLA ${league.shortName.toUpperCase()} TEMANGGUNG 2026`,
    bx + sc(80),
    by + sc(49)
  );

  const leagueMatchCount = matches.filter((m) => m.leagueId === leagueId).length;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(Math.max(7, sc(11.5)));
  doc.setTextColor(243, 220, 224);
  doc.text(
    `Kompetisi Resmi ${league.name}  ·  ${league.expectedTeams} Tim Peserta  ·  ${leagueMatchCount} Pertandingan`,
    bx + sc(80),
    by + sc(69)
  );

  // Right Pill inside banner
  doc.setFillColor(245, 158, 11);
  doc.roundedRect(bx + bw - sc(144), by + sc(23), sc(124), sc(36), sc(8), sc(8), 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(8, sc(14)));
  doc.setTextColor(17, 8, 10);
  doc.text(league.shortName.toUpperCase(), bx + bw - sc(82), by + sc(46), { align: 'center' });

  // Round Column Headers
  model.roundHeaders.forEach((rh) => {
    const rx = px(model.padX + rh.x);
    const ry = py(model.roundHeaderTop);
    const rw = sc(CARD_W);
    const rhh = sc(model.roundHeaderHeight);

    if (rh.isFinal) {
      doc.setFillColor(164, 68, 14);
      doc.setDrawColor(245, 158, 11);
    } else {
      doc.setFillColor(92, 10, 22);
      doc.setDrawColor(158, 20, 44);
    }
    doc.setLineWidth(1);
    doc.roundedRect(rx, ry, rw, rhh, sc(9), sc(9), 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(7, sc(12)));
    doc.setTextColor(255, 255, 255);
    doc.text(rh.title, rx + rw / 2, ry + sc(21), { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(Math.max(6.5, sc(10.5)));
    if (rh.isFinal) {
      doc.setTextColor(254, 243, 199);
    } else {
      doc.setTextColor(252, 211, 77);
    }
    doc.text(rh.subtitle, rx + rw / 2, ry + sc(39), { align: 'center' });
  });

  // Orthogonal Connecting Lines
  const ox = model.padX;
  const oy = model.treeTop;

  model.lines.forEach((ln) => {
    const x1 = px(ox + ln.x1);
    const y1 = py(oy + ln.y1);
    const x2 = px(ox + ln.x2);
    const y2 = py(oy + ln.y2);
    const midX = (x1 + x2) / 2;

    if (ln.gold) {
      doc.setDrawColor(245, 158, 11);
      doc.setFillColor(245, 158, 11);
      doc.setLineWidth(Math.max(1.2, sc(2.8)));
    } else {
      doc.setDrawColor(225, 29, 72);
      doc.setFillColor(255, 107, 129);
      doc.setLineWidth(Math.max(1.0, sc(2.3)));
    }

    if (Math.abs(y1 - y2) < 0.5) {
      doc.line(x1, y1, x2, y2);
    } else {
      doc.line(x1, y1, midX, y1);
      doc.line(midX, y1, midX, y2);
      doc.line(midX, y2, x2, y2);
    }
    doc.circle(x1, y1, Math.max(1.4, sc(3.2)), 'F');
    doc.circle(x2, y2, Math.max(1.4, sc(3.2)), 'F');
  });

  // Connector from Final down to JUARA KPI
  const finalCenterX = px(ox + model.finalColX + CARD_W / 2);
  const finalBottomY = py(oy + model.finalCenter + CARD_H / 2);
  const juaraTopY = py(oy + model.finalCenter + CARD_H / 2 + 34);
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(Math.max(1.2, sc(2.8)));
  doc.line(finalCenterX, finalBottomY, finalCenterX, juaraTopY);

  // Draw Match Cards (Solid KPI Cards)
  const drawPdfCard = (card: PlacedCard) => {
    const cx = px(ox + card.x);
    const cy = py(oy + card.y);
    const cw = sc(CARD_W);
    const ch = sc(CARD_H);
    const m = card.match;

    if (!m) {
      doc.setFillColor(22, 11, 14);
      doc.setDrawColor(110, 26, 42);
      doc.setLineWidth(0.8);
      doc.roundedRect(cx, cy, cw, ch, sc(8), sc(8), 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(Math.max(6.5, sc(12)));
      doc.setTextColor(214, 180, 187);
      doc.text(`${card.fallbackTitle} (Kosong)`, cx + cw / 2, cy + ch / 2 + sc(3), {
        align: 'center',
      });
      return;
    }

    const homeWon = m.winnerSide === 'home';
    const awayWon = m.winnerSide === 'away';
    const isLive = m.status === 'live';

    // Card Base
    doc.setFillColor(27, 10, 15);
    doc.roundedRect(cx, cy, cw, ch, sc(8), sc(8), 'F');

    // Header Bar (h=26)
    doc.setFillColor(122, 14, 34);
    doc.roundedRect(cx, cy, cw, sc(26), sc(8), sc(8), 'F');
    doc.rect(cx, cy + sc(14), cw, sc(12), 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(6, sc(11)));
    doc.setTextColor(255, 255, 255);
    const matchLbl = `MATCH ${m.matchCode.toUpperCase()}`;
    doc.text(matchLbl, cx + sc(10), cy + sc(16.5));

    if (m.status === 'completed' || m.status === 'live') {
      const badgeLbl = m.status === 'completed' ? 'Selesai' : 'Live';
      const badgeX = cx + sc(16) + doc.getTextWidth(matchLbl);
      const badgeW = sc(m.status === 'completed' ? 42 : 30);
      if (m.status === 'completed') doc.setFillColor(5, 150, 105);
      else doc.setFillColor(245, 158, 11);
      doc.roundedRect(badgeX, cy + sc(5.5), badgeW, sc(15), sc(3), sc(3), 'F');
      doc.setFontSize(Math.max(5.5, sc(9)));
      if (m.status === 'completed') doc.setTextColor(255, 255, 255);
      else doc.setTextColor(17, 8, 10);
      doc.text(badgeLbl, badgeX + badgeW / 2, cy + sc(15.5), { align: 'center' });
    }

    // Team Row Drawer
    const drawTeamStrip = (
      rowOffset: number,
      isHome: boolean,
      won: boolean,
      sourceType: Match['homeSourceType'],
      slot: number | null,
      teamId: string | null,
      teamName: string,
      score: number | null
    ) => {
      const ry = cy + sc(rowOffset);
      const rh = sc(33);
      if (won) doc.setFillColor(11, 59, 42);
      else if (isHome) doc.setFillColor(46, 11, 19);
      else doc.setFillColor(34, 9, 16);
      doc.rect(cx, ry, cw, rh, 'F');

      // Row divider
      doc.setDrawColor(61, 20, 29);
      doc.setLineWidth(0.6);
      doc.line(cx, ry + rh, cx + cw, ry + rh);

      let tx = cx + sc(10);
      if (sourceType === 'slot' && slot !== null) {
        if (isHome) doc.setFillColor(200, 30, 58);
        else doc.setFillColor(158, 20, 44);
        doc.roundedRect(tx, ry + sc(6), sc(21), sc(21), sc(4), sc(4), 'F');
        doc.setFont('courier', 'bold');
        doc.setFontSize(Math.max(6, sc(11)));
        doc.setTextColor(255, 255, 255);
        doc.text(String(slot), tx + sc(10.5), ry + sc(20), { align: 'center' });
        tx += sc(27);
      }

      // Score Box
      const sbW = sc(27);
      const sbX = cx + cw - sc(9) - sbW;
      doc.setFillColor(11, 7, 8);
      doc.setDrawColor(92, 26, 40);
      doc.setLineWidth(0.6);
      doc.roundedRect(sbX, ry + sc(5.5), sbW, sc(22), sc(4), sc(4), 'FD');
      doc.setFont('courier', 'bold');
      doc.setFontSize(Math.max(6.5, sc(12)));
      doc.setTextColor(252, 211, 77);
      doc.text(score !== null ? String(score) : '-', sbX + sbW / 2, ry + sc(20), {
        align: 'center',
      });

      // Team Name
      const maxTextW = sbX - tx - sc(6);
      doc.setFont('helvetica', won || teamId ? 'bold' : 'normal');
      doc.setFontSize(Math.max(6.5, sc(12)));
      if (won) doc.setTextColor(110, 231, 183);
      else if (teamId) doc.setTextColor(255, 255, 255);
      else doc.setTextColor(230, 207, 212);
      doc.text(fitPdfText(doc, teamName, maxTextW), tx, ry + sc(20.5));
    };

    drawTeamStrip(
      26,
      true,
      homeWon,
      m.homeSourceType,
      m.homeSlot,
      m.homeTeamId,
      m.homeTeamName,
      m.homeScore
    );
    drawTeamStrip(
      59,
      false,
      awayWon,
      m.awaySourceType,
      m.awaySlot,
      m.awayTeamId,
      m.awayTeamName,
      m.awayScore
    );

    // Footer Bar (h=22)
    const fy = cy + sc(92);
    doc.setFillColor(13, 7, 9);
    doc.roundedRect(cx, fy, cw, sc(22), sc(8), sc(8), 'F');
    doc.rect(cx, fy, cw, sc(10), 'F');

    const dateStr = m.date ? formatShortTableDate(m.date) : 'Tanggal menyusul';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(5.5, sc(9.8)));
    doc.setTextColor(252, 211, 77);
    doc.text(dateStr, cx + cw - sc(9), fy + sc(14), { align: 'right' });

    const dW = doc.getTextWidth(dateStr);
    doc.setFillColor(255, 107, 129);
    doc.circle(cx + sc(12), fy + sc(11), Math.max(1.2, sc(2.4)), 'F');

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(245, 231, 234);
    const maxVW = cw - dW - sc(30);
    doc.text(fitPdfText(doc, m.venueName, maxVW), cx + sc(18), fy + sc(14));

    // Card Border
    if (isLive) doc.setDrawColor(245, 158, 11);
    else doc.setDrawColor(158, 20, 44);
    doc.setLineWidth(1.2);
    doc.roundedRect(cx, cy, cw, ch, sc(8), sc(8), 'S');
  };

  model.cards.forEach(drawPdfCard);

  // JUARA KPI Box below Final
  const jx = px(ox + model.finalColX);
  const jw = sc(CARD_W);
  const jh = sc(102);
  doc.setFillColor(68, 10, 22);
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(1.4);
  doc.roundedRect(jx, juaraTopY, jw, jh, sc(10), sc(10), 'FD');

  doc.setFillColor(245, 158, 11);
  doc.roundedRect(jx + jw / 2 - sc(26), juaraTopY + sc(12), sc(52), sc(20), sc(5), sc(5), 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(6, sc(10)));
  doc.setTextColor(17, 8, 10);
  doc.text('TROFI', jx + jw / 2, juaraTopY + sc(25), { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(6.5, sc(11.5)));
  doc.setTextColor(252, 211, 77);
  doc.text(`JUARA ${league.shortName.toUpperCase()} 2026`, jx + jw / 2, juaraTopY + sc(52), {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(7.5, sc(14.5)));
  doc.setTextColor(255, 255, 255);
  doc.text(
    fitPdfText(doc, model.championName || 'Menunggu Hasil Final', jw - sc(22)),
    jx + jw / 2,
    juaraTopY + sc(78),
    { align: 'center' }
  );

  // Extra matches if added manually
  if (model.customHeaderY !== null && model.customCards.length > 0) {
    const chY = py(model.customHeaderY);
    doc.setDrawColor(77, 22, 34);
    doc.setLineWidth(1);
    doc.line(px(ox), chY - sc(12), px(ox + model.treeWidth), chY - sc(12));

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(8, sc(15)));
    doc.setTextColor(255, 255, 255);
    doc.text('Pertandingan Tambahan', px(ox), chY + sc(10));

    model.customCards.forEach(drawPdfCard);
  }

  doc.save(`Bagan_${league.shortName.replace(/\s+/g, '_')}_PSSI_Temanggung_2026.pdf`);
}

export async function exportBracketWord(leagueId: LeagueId, matches: Match[]) {
  const league = LEAGUE_CONFIGS[leagueId];
  const { bytes, width, height } = await renderBracketToPngBytes(leagueId, matches);

  // Fit high-DPI rendered bracket diagram proportionally inside A4 Landscape Word page
  const maxWidthPx = 1045;
  const maxHeightPx = 730;
  const ratio = Math.min(maxWidthPx / width, maxHeightPx / height);
  const targetW = Math.round(width * ratio);
  const targetH = Math.round(height * ratio);

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 11906, // 210mm portrait -> swapped to height by LANDSCAPE
              height: 16838, // 297mm portrait -> swapped to width by LANDSCAPE
              orientation: PageOrientation.LANDSCAPE,
            },
            margin: {
              top: 280,
              bottom: 280,
              left: 320,
              right: 320,
            },
          },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
            children: [
              new ImageRun({
                type: 'png',
                data: bytes,
                transformation: {
                  width: targetW,
                  height: targetH,
                },
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `Bagan_${league.shortName.replace(/\s+/g, '_')}_PSSI_Temanggung_2026.docx`);
}

// ============================================================================
// 2. SCHEDULE & RESULTS EXPORTS (Excel, Preview-Matched PDF & Word Serif)
// ============================================================================

export function exportScheduleExcel(
  venues: Venue[],
  dates: string[],
  matches: Match[]
) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Matriks Jadwal (sesuai preview ScheduleView)
  const matrixHeader = ['No', 'Lapangan', ...dates.map((d) => formatShortTableDate(d))];
  const matrixRows: (string | number)[][] = [
    ['JADWAL PERTANDINGAN SEPAKBOLA PSSI KABUPATEN TEMANGGUNG 2026'],
    ['Matriks Jadwal Lapangan × Tanggal (Liga 1, Liga 2, dan Liga 3)'],
    [],
    matrixHeader,
    ...venues.map((v, idx) => {
      const venueTotal = matches.filter((m) => matchesVenue(m, v)).length;
      return [
        idx + 1,
        `${v.name} (${venueTotal} Laga)`,
        ...dates.map((d) => {
          const cellMatches = matches
            .filter((m) => matchesVenue(m, v) && m.date === d)
            .sort((a, b) => a.order - b.order);
          if (cellMatches.length === 0) return '-';
          return cellMatches
            .map((m) => {
              const scoreTxt =
                m.homeScore !== null && m.awayScore !== null
                  ? ` [Skor: ${m.homeScore} - ${m.awayScore}]`
                  : '';
              return `${LEAGUE_CONFIGS[m.leagueId].shortName}: ${getMatchDisplayPair(m)} (${m.matchCode})${scoreTxt}`;
            })
            .join(' | ');
        }),
      ];
    }),
  ];
  const wsMatrix = XLSX.utils.aoa_to_sheet(matrixRows);
  wsMatrix['!cols'] = [{ wch: 5 }, { wch: 28 }, ...dates.map(() => ({ wch: 34 }))];
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'Matriks Jadwal');

  // Sheet 2: Jadwal & Hasil Lengkap
  const sorted = [...matches].sort((a, b) => compareMatchDates(a.date, b.date) || a.order - b.order);
  const fixtureRows: (string | number)[][] = [
    ['JADWAL & HASIL PERTANDINGAN LENGKAP PSSI TEMANGGUNG 2026'],
    [],
    ['Hari & Tanggal', 'Jam', 'Liga', 'Babak', 'Kode', 'Lapangan', 'Tim Tuan Rumah', 'Skor', 'Tim Tamu', 'Status'],
    ...sorted.map((m) => [
      m.date ? formatIndonesianDate(m.date, true) : 'Tanggal Belum Ditentukan',
      m.time ? `${m.time} WIB` : '-',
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
  const pageW = doc.internal.pageSize.getWidth();

  // Header Banner matching Maroon-Black Preview
  doc.setFillColor(74, 8, 20);
  doc.rect(0, 0, pageW, 25, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 24.2, pageW, 0.8, 'F');

  doc.setFont('times', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text('JADWAL PERTANDINGAN SEPAKBOLA TEMANGGUNG', pageW / 2, 11.5, { align: 'center' });

  doc.setFont('times', 'italic');
  doc.setFontSize(10);
  doc.setTextColor(252, 211, 77);
  doc.text(
    'Matriks Jadwal Lapangan × Tanggal · Kompetisi Resmi Liga 1, Liga 2, dan Liga 3 PSSI Temanggung 2026',
    pageW / 2,
    18.5,
    { align: 'center' }
  );

  // Page 1: Matriks Jadwal Lapangan × Tanggal (matching preview grid & venue counts)
  autoTable(doc, {
    startY: 30,
    margin: { left: 10, right: 10 },
    head: [['No', 'Lapangan', ...dates.map((d) => formatShortTableDate(d))]],
    body: venues.map((v, idx) => {
      const venueTotal = matches.filter((m) => matchesVenue(m, v)).length;
      return [
        String(idx + 1),
        `${v.name.replace('Lapangan ', '')}\n(${venueTotal} Pertandingan)`,
        ...dates.map((d) => {
          const cellMatches = matches
            .filter((m) => matchesVenue(m, v) && m.date === d)
            .sort((a, b) => a.order - b.order);
          if (cellMatches.length === 0) return '—';
          return cellMatches
            .map((m) => {
              const scoreLine =
                m.homeScore !== null && m.awayScore !== null
                  ? `\nSkor: ${m.homeScore} - ${m.awayScore}`
                  : '';
              return `${LEAGUE_CONFIGS[m.leagueId].shortName} (${m.matchCode})\n${getPreviewMatchLabel(m)}${scoreLine}`;
            })
            .join('\n\n');
        }),
      ];
    }),
    styles: {
      font: 'times',
      fontSize: 8.2,
      cellPadding: 2.3,
      valign: 'middle',
      lineColor: [215, 195, 200],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [110, 13, 30],
      textColor: 255,
      font: 'times',
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10, fontStyle: 'bold' },
      1: { cellWidth: 34, fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [251, 246, 247] },
  });

  // Page 2+: Matchweek Feed grouped identically by Hari & Tanggal
  doc.addPage('a4', 'landscape');
  doc.setFillColor(74, 8, 20);
  doc.rect(0, 0, pageW, 23, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 22.2, pageW, 0.8, 'F');

  doc.setFont('times', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(255, 255, 255);
  doc.text('JADWAL PERTANDINGAN & HASIL RESMI (MATCHWEEK FEED)', pageW / 2, 11, { align: 'center' });

  doc.setFont('times', 'italic');
  doc.setFontSize(9.8);
  doc.setTextColor(252, 211, 77);
  doc.text('PSSI Kabupaten Temanggung · Musim Kompetisi 2026', pageW / 2, 17.5, { align: 'center' });

  const sorted = [...matches].sort((a, b) => compareMatchDates(a.date, b.date) || a.order - b.order);
  const grouped = new Map<string, Match[]>();
  sorted.forEach((m) => {
    const key = m.date || '';
    const list = grouped.get(key) || [];
    list.push(m);
    grouped.set(key, list);
  });

  const feedBody: (string | { content: string; colSpan?: number; styles?: Record<string, unknown> })[][] = [];
  Array.from(grouped.entries())
    .sort(([d1], [d2]) => compareMatchDates(d1, d2))
    .forEach(([dateStr, dayMatches]) => {
      feedBody.push([
        {
          content: dateStr
            ? `${formatIndonesianDate(dateStr, true).toUpperCase()}   —   ${dayMatches.length} PERTANDINGAN`
            : `JADWAL STADION · TANGGAL BELUM DITENTUKAN   —   ${dayMatches.length} PERTANDINGAN`,
          colSpan: 7,
          styles: {
            fillColor: [122, 14, 34],
            textColor: [252, 211, 77],
            fontStyle: 'bold',
            fontSize: 9.2,
            halign: 'left',
          },
        },
      ]);
      dayMatches.forEach((m) => {
        const hasScore = m.homeScore !== null && m.awayScore !== null;
        feedBody.push([
          LEAGUE_CONFIGS[m.leagueId].shortName,
          `${m.roundLabel} (${m.matchCode})`,
          m.time ? `${m.time} WIB` : 'Menyusul',
          m.venueName,
          {
            content: m.homeTeamName,
            styles: {
              halign: 'right',
              fontStyle: m.winnerSide === 'home' ? 'bold' : 'normal',
            },
          },
          {
            content: hasScore ? `${m.homeScore} - ${m.awayScore}` : m.time || 'TBA',
            styles: {
              halign: 'center',
              fontStyle: 'bold',
              fillColor: hasScore ? [254, 243, 199] : [248, 244, 245],
              textColor: hasScore ? [122, 14, 34] : [45, 30, 35],
            },
          },
          {
            content: m.awayTeamName,
            styles: {
              halign: 'left',
              fontStyle: m.winnerSide === 'away' ? 'bold' : 'normal',
            },
          },
        ]);
      });
    });

  autoTable(doc, {
    startY: 28,
    margin: { left: 10, right: 10 },
    head: [['Liga', 'Babak (Kode)', 'Jam', 'Lapangan', 'Tim Tuan Rumah', 'Skor / Jam', 'Tim Tamu']],
    body: feedBody,
    styles: {
      font: 'times',
      fontSize: 8.8,
      cellPadding: 2.6,
      valign: 'middle',
      lineColor: [215, 195, 200],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [28, 11, 16],
      textColor: 255,
      font: 'times',
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 18, fontStyle: 'bold', halign: 'center' },
      1: { cellWidth: 42 },
      2: { cellWidth: 22, halign: 'center' },
      3: { cellWidth: 42 },
      5: { cellWidth: 24, halign: 'center' },
    },
  });

  doc.save('Jadwal_Hasil_PSSI_Temanggung_2026_Serif.pdf');
}

export async function exportScheduleWordSerif(
  venues: Venue[],
  dates: string[],
  matches: Match[]
) {
  const SERIF_FONT = 'Georgia';
  const sorted = [...matches].sort((a, b) => compareMatchDates(a.date, b.date) || a.order - b.order);

  const cellBorder = {
    top: { style: BorderStyle.SINGLE, size: 4, color: 'D5C5C9' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: 'D5C5C9' },
    left: { style: BorderStyle.SINGLE, size: 4, color: 'D5C5C9' },
    right: { style: BorderStyle.SINGLE, size: 4, color: 'D5C5C9' },
  };

  // Matrix Table matching ScheduleView Section 1
  const matrixHead = ['No', 'Lapangan', ...dates.map((d) => formatShortTableDate(d))].map(
    (label) =>
      new TableCell({
        shading: { fill: '6E0D1E' },
        borders: cellBorder,
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ text: label, bold: true, color: 'FFFFFF', font: SERIF_FONT, size: 17 }),
            ],
          }),
        ],
      })
  );

  const matrixBody = venues.map((v, idx) => {
    const venueTotal = matches.filter((m) => matchesVenue(m, v)).length;
    return new TableRow({
      children: [
        new TableCell({
          borders: cellBorder,
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: String(idx + 1), bold: true, font: SERIF_FONT, size: 17 })],
            }),
          ],
        }),
        new TableCell({
          borders: cellBorder,
          children: [
            new Paragraph({
              children: [
                new TextRun({ text: v.name.replace('Lapangan ', ''), bold: true, font: SERIF_FONT, size: 17 }),
              ],
            }),
            new Paragraph({
              children: [
                new TextRun({
                  text: `${venueTotal} Pertandingan`,
                  color: '7A0E22',
                  bold: true,
                  font: SERIF_FONT,
                  size: 14,
                }),
              ],
            }),
          ],
        }),
        ...dates.map((d) => {
          const cellMatches = matches
            .filter((m) => matchesVenue(m, v) && m.date === d)
            .sort((a, b) => a.order - b.order);
          const paras =
            cellMatches.length === 0
              ? [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new TextRun({ text: '—', color: '85859A', font: SERIF_FONT, size: 17 })],
                  }),
                ]
              : cellMatches.map((m) => {
                  const scoreTxt =
                    m.homeScore !== null && m.awayScore !== null
                      ? ` [Skor: ${m.homeScore} - ${m.awayScore}]`
                      : '';
                  return new Paragraph({
                    spacing: { after: 60 },
                    children: [
                      new TextRun({
                        text: `${LEAGUE_CONFIGS[m.leagueId].shortName} (${m.matchCode}): `,
                        bold: true,
                        color: '7A0E22',
                        font: SERIF_FONT,
                        size: 15,
                      }),
                      new TextRun({
                        text: `${getPreviewMatchLabel(m)}${scoreTxt}`,
                        font: SERIF_FONT,
                        size: 15,
                      }),
                    ],
                  });
                });
          return new TableCell({ borders: cellBorder, children: paras });
        }),
      ],
    });
  });

  // Matchweek Feed grouped by Hari & Tanggal matching ScheduleView Section 2
  const grouped = new Map<string, Match[]>();
  sorted.forEach((m) => {
    const key = m.date || '';
    const list = grouped.get(key) || [];
    list.push(m);
    grouped.set(key, list);
  });

  const fixHead = ['Liga', 'Babak (Kode)', 'Jam', 'Lapangan', 'Tim Tuan Rumah', 'Skor / Jam', 'Tim Tamu'].map(
    (label) =>
      new TableCell({
        shading: { fill: '1C0B10' },
        borders: cellBorder,
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ text: label, bold: true, color: 'FFFFFF', font: SERIF_FONT, size: 17 }),
            ],
          }),
        ],
      })
  );

  const fixRows: TableRow[] = [new TableRow({ children: fixHead })];
  Array.from(grouped.entries())
    .sort(([d1], [d2]) => compareMatchDates(d1, d2))
    .forEach(([dateStr, dayMatches]) => {
      fixRows.push(
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 7,
              shading: { fill: '7A0E22' },
              borders: cellBorder,
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: dateStr
                        ? `${formatIndonesianDate(dateStr, true).toUpperCase()}  —  ${dayMatches.length} PERTANDINGAN`
                        : `JADWAL STADION · TANGGAL BELUM DITENTUKAN  —  ${dayMatches.length} PERTANDINGAN`,
                      bold: true,
                      color: 'FCD34D',
                      font: SERIF_FONT,
                      size: 17,
                    }),
                  ],
                }),
              ],
            }),
          ],
        })
      );

      dayMatches.forEach((m) => {
        const hasScore = m.homeScore !== null && m.awayScore !== null;
        fixRows.push(
          new TableRow({
            children: [
              new TableCell({
                borders: cellBorder,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        text: LEAGUE_CONFIGS[m.leagueId].shortName,
                        bold: true,
                        font: SERIF_FONT,
                        size: 16,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                borders: cellBorder,
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: `${m.roundLabel} (${m.matchCode})`,
                        font: SERIF_FONT,
                        size: 16,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                borders: cellBorder,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new TextRun({ text: m.time ? `${m.time} WIB` : 'Menyusul', font: SERIF_FONT, size: 16 })],
                  }),
                ],
              }),
              new TableCell({
                borders: cellBorder,
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: m.venueName, font: SERIF_FONT, size: 16 })],
                  }),
                ],
              }),
              new TableCell({
                borders: cellBorder,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        text: m.homeTeamName,
                        bold: m.winnerSide === 'home',
                        font: SERIF_FONT,
                        size: 16,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                shading: { fill: hasScore ? 'FEF3C7' : 'F8F4F5' },
                borders: cellBorder,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        text: hasScore ? `${m.homeScore} - ${m.awayScore}` : m.time || 'TBA',
                        bold: true,
                        color: hasScore ? '7A0E22' : '2D1E23',
                        font: SERIF_FONT,
                        size: 16,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                borders: cellBorder,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.LEFT,
                    children: [
                      new TextRun({
                        text: m.awayTeamName,
                        bold: m.winnerSide === 'away',
                        font: SERIF_FONT,
                        size: 16,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          })
        );
      });
    });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 11906,
              height: 16838,
              orientation: PageOrientation.LANDSCAPE,
            },
            margin: {
              top: 520,
              bottom: 520,
              left: 520,
              right: 520,
            },
          },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: 'JADWAL PERTANDINGAN SEPAKBOLA KABUPATEN TEMANGGUNG',
                bold: true,
                font: SERIF_FONT,
                size: 28,
                color: '7A0E22',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 240 },
            children: [
              new TextRun({
                text: 'Kompetisi Resmi Liga 1, Liga 2, dan Liga 3 Tahun 2026',
                italics: true,
                font: SERIF_FONT,
                size: 20,
                color: '5A4A4E',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 100 },
            children: [
              new TextRun({
                text: 'I. Matriks Jadwal Lapangan × Tanggal',
                bold: true,
                font: SERIF_FONT,
                size: 22,
                color: '25243A',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [new TableRow({ children: matrixHead }), ...matrixBody],
          }),
          new Paragraph({
            spacing: { before: 320, after: 100 },
            children: [
              new TextRun({
                text: 'II. Jadwal Pertandingan & Hasil Resmi (Matchweek Feed)',
                bold: true,
                font: SERIF_FONT,
                size: 22,
                color: '25243A',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: fixRows,
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, 'Jadwal_Hasil_PSSI_Temanggung_2026_Serif.docx');
}
