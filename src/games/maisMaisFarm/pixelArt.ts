import { ANIMAL_CATALOG, CROP_CATALOG, getPlotProgress } from './catalog';
import {
  AnimalType,
  CropId,
  FarmAnimal,
  FarmBuilding,
  FarmEmoteType,
  FarmPlot,
  FloatingPopup,
  ToolType,
} from './types';

export const WORLD_W = 640;
export const WORLD_H = 400;

export const PLOT_START_X = 76;
export const PLOT_START_Y = 178;
export const PLOT_W = 60;
export const PLOT_H = 50;
export const PLOT_GAP_X = 12;
export const PLOT_GAP_Y = 12;
export const PLOT_COLS = 4;

export interface PlotRect {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export function getPlotRect(index: number): PlotRect {
  const col = index % PLOT_COLS;
  const row = Math.floor(index / PLOT_COLS);
  const x = PLOT_START_X + col * (PLOT_W + PLOT_GAP_X);
  const y = PLOT_START_Y + row * (PLOT_H + PLOT_GAP_Y);
  return {
    index,
    x,
    y,
    w: PLOT_W,
    h: PLOT_H,
    cx: x + PLOT_W / 2,
    cy: y + PLOT_H / 2,
  };
}

export type WorldHotspotId = 'farmhouse' | 'mailbox' | 'shipping_bin' | 'notice_board';

export interface WorldHotspot {
  id: WorldHotspotId;
  x: number;
  y: number;
  w: number;
  h: number;
  walkX: number;
  walkY: number;
  label: string;
}

export const WORLD_HOTSPOTS: WorldHotspot[] = [
  {
    id: 'farmhouse',
    x: 68,
    y: 68,
    w: 94,
    h: 74,
    walkX: 115,
    walkY: 152,
    label: 'Casa da Fazenda',
  },
  {
    id: 'mailbox',
    x: 166,
    y: 114,
    w: 18,
    h: 28,
    walkX: 175,
    walkY: 152,
    label: 'Caixa de Correio',
  },
  {
    id: 'shipping_bin',
    x: 188,
    y: 116,
    w: 30,
    h: 26,
    walkX: 203,
    walkY: 152,
    label: 'Caixa de Vendas',
  },
  {
    id: 'notice_board',
    x: 224,
    y: 104,
    w: 30,
    h: 38,
    walkX: 239,
    walkY: 152,
    label: 'Quadro de Missões',
  },
];

export function getHotspotAt(wx: number, wy: number): WorldHotspot | null {
  // Check smaller foreground hotspots first so they aren't shadowed by farmhouse
  for (let i = WORLD_HOTSPOTS.length - 1; i >= 0; i--) {
    const hs = WORLD_HOTSPOTS[i];
    if (wx >= hs.x && wx <= hs.x + hs.w && wy >= hs.y && wy <= hs.y + hs.h) {
      return hs;
    }
  }
  return null;
}

export interface FarmParticle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  createdAt: number;
  lifeMs: number;
  gravity?: number;
}

export interface FarmerRenderState {
  x: number;
  y: number;
  facing: 'left' | 'right';
  moving: boolean;
  actionTick: number;
  swingUntilMs: number;
  activeTool: ToolType;
  name: string;
  emote?: FarmEmoteType;
  emoteAtMs?: number;
  lastMessage?: string;
  lastMessageAtMs?: number;
}

export interface RemoteFarmerRenderState {
  uid: string;
  x: number;
  y: number;
  facing: 'left' | 'right';
  moving: boolean;
  actionTick: number;
  name: string;
  isHost: boolean;
  emote: FarmEmoteType;
  emoteAtMs: number;
  lastMessage: string;
  lastMessageAtMs: number;
}

export interface WorldRenderInput {
  plots: FarmPlot[];
  animals: FarmAnimal[];
  buildings: FarmBuilding[];
  farmer: FarmerRenderState;
  remotePlayers: RemoteFarmerRenderState[];
  selectedRemoteUid: string | null;
  selectedPlotIndex: number | null;
  selectedAnimalId: string | null;
  popups: FloatingPopup[];
  particles: FarmParticle[];
  nowMs: number;
  isVisiting: boolean;
  hasAllianceWithHost: boolean;
  unreadEventsCount: number;
}

export type DayPhase = 'morning' | 'afternoon' | 'sunset' | 'night';

export function getDayCycleInfo(nowMs: number): {
  phase: DayPhase;
  label: string;
  clockText: string;
  t: number;
} {
  // 180-second gentle Stardew-like cycle (6:00 -> 24:00)
  const cycleMs = 180_000;
  const t = (nowMs % cycleMs) / cycleMs;
  const totalGameMinutes = Math.floor(6 * 60 + t * 18 * 60); // 06:00 .. 24:00
  const hh = Math.floor(totalGameMinutes / 60) % 24;
  const mm = Math.floor((totalGameMinutes % 60) / 10) * 10;
  const clockText = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

  if (t < 0.25) return { phase: 'morning', label: 'Manhã', clockText, t };
  if (t < 0.62) return { phase: 'afternoon', label: 'Tarde', clockText, t };
  if (t < 0.82) return { phase: 'sunset', label: 'Entardecer', clockText, t };
  return { phase: 'night', label: 'Noite', clockText, t };
}

export function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function drawOutlinedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = '#2A180D'
) {
  px(ctx, x - 1, y - 1, w + 2, h + 2, outline);
  px(ctx, x, y, w, h, fill);
}

function drawSkyAndTerrain(
  ctx: CanvasRenderingContext2D,
  nowMs: number,
  isVisiting: boolean,
  phase: DayPhase
) {
  // 1. Stepped Stardew sky palette by time-of-day
  const palettes: Record<DayPhase, string[]> = {
    morning: ['#3B82F6', '#60A5FA', '#93C5FD', '#BAE6FD', '#FEF3C7'],
    afternoon: ['#1D63D8', '#3B82F6', '#60A5FA', '#93C5FD', '#DBEAFE'],
    sunset: ['#312E81', '#7C3AED', '#DB2777', '#F97316', '#FDE047'],
    night: ['#060E24', '#0B1736', '#13244E', '#1E3A6E', '#294880'],
  };
  const skyBands = isVisiting && phase !== 'night'
    ? ['#1E3A8A', '#2563EB', '#3B82F6', '#60A5FA', '#BAE6FD']
    : palettes[phase];

  skyBands.forEach((col, i) => {
    px(ctx, 0, i * 13, WORLD_W, 14, col);
  });

  // 2. Sun or Crescent Moon & Twinkling Stars
  if (phase === 'night' || phase === 'sunset') {
    const stars = [
      [38, 12],
      [96, 22],
      [165, 10],
      [258, 16],
      [340, 9],
      [428, 20],
      [512, 13],
      [602, 18],
    ];
    stars.forEach(([sx, sy], idx) => {
      const tw = Math.sin(nowMs / 420 + idx * 1.4) > 0;
      const col = tw ? '#FFFBEB' : '#BAE6FD';
      px(ctx, sx, sy, 2, 2, col);
      if (tw && idx % 2 === 0) {
        px(ctx, sx - 2, sy, 6, 2, col);
        px(ctx, sx, sy - 2, 2, 6, col);
      }
    });
  }

  if (phase === 'night') {
    // Pixel crescent moon
    px(ctx, 560, 12, 18, 18, '#FEF9C3');
    px(ctx, 566, 12, 14, 14, '#0B1736');
  } else {
    // Warm pixel sun
    const sunColor = phase === 'sunset' ? '#FB923C' : '#FACC15';
    const sunRim = phase === 'sunset' ? '#FDE047' : '#FEF08A';
    const sunY = phase === 'sunset' ? 28 : 12;
    px(ctx, 558, sunY - 2, 24, 24, sunRim);
    px(ctx, 562, sunY + 2, 16, 16, sunColor);
  }

  // Drifting fluffy Stardew clouds
  const drift = Math.floor((nowMs / 95) % (WORLD_W + 140)) - 70;
  const cloudCol = phase === 'night' ? '#475569' : phase === 'sunset' ? '#FDBA74' : '#FFFFFF';
  const cloudShade = phase === 'night' ? '#334155' : phase === 'sunset' ? '#FB7185' : '#DBEAFE';
  [
    { x: drift, y: 16 },
    { x: (drift + 240) % (WORLD_W + 140) - 70, y: 26 },
    { x: (drift + 460) % (WORLD_W + 140) - 70, y: 12 },
  ].forEach((c) => {
    px(ctx, c.x, c.y + 6, 48, 10, cloudCol);
    px(ctx, c.x + 8, c.y, 28, 10, cloudCol);
    px(ctx, c.x + 4, c.y + 14, 40, 3, cloudShade);
  });

  // Distant Stardew Valley mountain ridge & pine hills
  px(ctx, 0, 50, WORLD_W, 18, '#3B7A57');
  px(ctx, 25, 42, 110, 16, '#2E6B4B');
  px(ctx, 180, 46, 140, 14, '#3B7A57');
  px(ctx, 360, 40, 120, 18, '#2E6B4B');
  px(ctx, 515, 45, 110, 16, '#3B7A57');
  // Snow/mist cap on mountain peaks
  px(ctx, 64, 42, 24, 4, '#A7F3D0');
  px(ctx, 408, 40, 28, 4, '#A7F3D0');

  // Main warm lush meadow ground
  px(ctx, 0, 62, WORLD_W, WORLD_H - 62, '#5DBB4E');

  // Rich pixel grass tiles, tufts, clovers, and tiny wildflowers
  for (let gx = 0; gx < WORLD_W; gx += 32) {
    for (let gy = 64; gy < WORLD_H; gy += 32) {
      if (((gx + gy) / 32) % 2 === 0) {
        px(ctx, gx, gy, 32, 32, '#57B349');
      }
      const hash = (gx * 13 + gy * 29) % 17;
      if (hash < 4) {
        // Grass blade cluster
        px(ctx, gx + 8, gy + 18, 2, 4, '#3A8E34');
        px(ctx, gx + 11, gy + 16, 2, 6, '#3A8E34');
        px(ctx, gx + 14, gy + 19, 2, 3, '#72D35F');
      } else if (hash === 5 || hash === 6) {
        // Wildflower (yellow or daisy white or blue)
        const petal = hash === 5 ? '#FDE047' : '#FFFBEB';
        px(ctx, gx + 20, gy + 12, 2, 4, '#2F7D2A');
        px(ctx, gx + 18, gy + 10, 6, 2, petal);
        px(ctx, gx + 20, gy + 8, 2, 6, petal);
        px(ctx, gx + 20, gy + 10, 2, 2, '#F59E0B');
      } else if (hash === 9) {
        // Tiny pebble
        px(ctx, gx + 12, gy + 24, 5, 3, '#94A3B8');
        px(ctx, gx + 13, gy + 24, 3, 2, '#CBD5E1');
      }
    }
  }

  // Cobblestone Courtyard in front of Farmhouse & Buildings
  px(ctx, 64, 134, 336, 30, '#8D7B68');
  px(ctx, 66, 136, 332, 26, '#C2B29F');
  for (let sx = 70; sx < 390; sx += 16) {
    px(ctx, sx, 138, 12, 8, '#D6C7B5');
    px(ctx, sx + 4, 149, 10, 8, '#B3A28E');
  }

  // Warm Dirt Path around plots & connecting to bridge and pasture
  px(ctx, 50, 232, 28, 22, '#9C6B3E');
  px(ctx, 50, 234, 28, 18, '#D49B63');
  px(ctx, 368, 152, 28, 210, '#9C6B3E');
  px(ctx, 370, 152, 24, 208, '#D49B63');
  // Path stepping stones
  for (let py = 166; py < 350; py += 26) {
    px(ctx, 375, py, 10, 8, '#E6BA80');
    px(ctx, 381, py + 12, 8, 6, '#C48A52');
  }

  // Sparkling Pelican-Town-style River on Left (x: 0..48)
  px(ctx, 0, 62, 50, WORLD_H - 62, '#3B7A57'); // bank grass
  px(ctx, 0, 62, 46, WORLD_H - 62, '#855832'); // mud bank
  px(ctx, 0, 62, 42, WORLD_H - 62, '#1D74C9');
  px(ctx, 4, 62, 34, WORLD_H - 62, '#2B8BE6');
  const ripple = Math.floor((nowMs / 210) % 28);
  for (let ry = 76; ry < WORLD_H - 10; ry += 30) {
    px(ctx, 8, ry + (ripple % 12), 14, 2, '#BAE6FD');
    px(ctx, 20, ry + 14 - (ripple % 10), 10, 2, '#E0F2FE');
  }
  // Lily pads & tiny swimming pixel duck on river
  px(ctx, 14, 120, 10, 8, '#16A34A');
  px(ctx, 18, 122, 4, 3, '#F472B6');
  px(ctx, 18, 310, 11, 8, '#16A34A');
  const duckY = 175 + Math.round(Math.sin(nowMs / 1300) * 18);
  px(ctx, 18, duckY, 10, 6, '#FFFFFF');
  px(ctx, 24, duckY - 4, 5, 5, '#15803D');
  px(ctx, 29, duckY - 2, 3, 2, '#F59E0B');

  // Wooden Plank Bridge with Railings over River (y: 224..260)
  px(ctx, 0, 224, 52, 36, '#5C3317');
  px(ctx, 0, 227, 50, 30, '#A05A2C');
  for (let bx = 4; bx < 48; bx += 7) {
    px(ctx, bx, 228, 5, 28, '#C87D44');
    px(ctx, bx + 5, 228, 2, 28, '#7A401B');
  }
  // Bridge top/bottom handrails
  px(ctx, 0, 223, 52, 4, '#7A401B');
  px(ctx, 0, 256, 52, 4, '#7A401B');
  px(ctx, 44, 219, 6, 8, '#5C3317');
  px(ctx, 44, 255, 6, 8, '#5C3317');

  // Lush Stardew Oak & Pine Trees framing the valley
  const trees = [
    { x: 598, y: 66, type: 'oak' },
    { x: 616, y: 112, type: 'pine' },
    { x: 610, y: 344, type: 'oak' },
    { x: 48, y: 350, type: 'pine' },
    { x: 44, y: 74, type: 'oak' },
  ];
  trees.forEach(({ x: tx, y: ty, type }) => {
    // Ground shadow
    px(ctx, tx - 2, ty + 32, 22, 5, 'rgba(15, 23, 42, 0.22)');
    // Trunk
    px(ctx, tx + 6, ty + 20, 6, 14, '#5C3317');
    px(ctx, tx + 7, ty + 20, 4, 14, '#854D27');
    if (type === 'oak') {
      px(ctx, tx - 2, ty + 4, 22, 18, '#14532D');
      px(ctx, tx, ty + 6, 18, 14, '#15803D');
      px(ctx, tx + 2, ty + 2, 14, 12, '#22C55E');
      px(ctx, tx + 4, ty + 4, 6, 4, '#4ADE80');
    } else {
      px(ctx, tx, ty + 14, 18, 10, '#14532D');
      px(ctx, tx + 2, ty + 7, 14, 10, '#166534');
      px(ctx, tx + 5, ty, 8, 9, '#16A34A');
    }
  });

  // Animal Pasture (Right side: x 404..606, y 154..358)
  px(ctx, 404, 154, 202, 204, '#8CD668');
  px(ctx, 410, 160, 190, 192, '#78C857');
  // Clover & grass patches inside pasture
  px(ctx, 428, 186, 42, 24, '#5DBB4E');
  px(ctx, 524, 280, 48, 28, '#5DBB4E');
  // Hay bales in corner of pasture
  drawOutlinedRect(ctx, 420, 166, 22, 14, '#EAB308', '#78350F');
  px(ctx, 422, 168, 18, 4, '#FEF08A');
  px(ctx, 426, 166, 2, 14, '#B45309');
  px(ctx, 434, 166, 2, 14, '#B45309');

  // Wooden Pasture Fence with Gate Opening on Left
  for (let fx = 404; fx <= 598; fx += 24) {
    px(ctx, fx, 148, 6, 15, '#5C3317');
    px(ctx, fx + 1, 149, 4, 12, '#B45309');
    px(ctx, fx, 348, 6, 15, '#5C3317');
    px(ctx, fx + 1, 349, 4, 12, '#B45309');
  }
  px(ctx, 404, 153, 200, 4, '#92400E');
  px(ctx, 404, 353, 200, 4, '#92400E');
  for (let fy = 166; fy <= 338; fy += 28) {
    if (fy < 220 || fy > 270) {
      px(ctx, 404, fy, 5, 11, '#92400E');
    }
    px(ctx, 599, fy, 5, 11, '#92400E');
  }
  px(ctx, 405, 154, 3, 72, '#78350F');
  px(ctx, 405, 272, 3, 84, '#78350F');
  px(ctx, 600, 154, 3, 202, '#78350F');

  // Stone Water Trough inside pasture
  drawOutlinedRect(ctx, 538, 172, 44, 18, '#64748B', '#334155');
  px(ctx, 542, 176, 36, 10, '#0284C7');
  px(ctx, 544, 178, 22, 3, '#7DD3FC');

  // Pathway Wooden Lantern Posts (glow warmly at sunset/night!)
  const lanternLit = phase === 'sunset' || phase === 'night';
  [
    [60, 140],
    [382, 140],
    [382, 346],
  ].forEach(([lx, ly]) => {
    px(ctx, lx, ly, 4, 16, '#451A03');
    px(ctx, lx - 2, ly - 5, 8, 6, lanternLit ? '#FDE047' : '#CBD5E1');
    if (lanternLit) {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.24)';
      ctx.beginPath();
      ctx.arc(lx + 2, ly - 2, 18, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function drawBuildingsAndHotspots(
  ctx: CanvasRenderingContext2D,
  buildings: FarmBuilding[],
  nowMs: number,
  phase: DayPhase,
  unreadEventsCount: number
) {
  const hasBarn = buildings.some((b) => b.type === 'barn');
  const hasWindmill = buildings.some((b) => b.type === 'windmill');
  const hasWell = buildings.some((b) => b.type === 'well');
  const hasShield = buildings.some((b) => b.type === 'shield');
  const lit = phase === 'sunset' || phase === 'night';

  // 1. Cozy Farmhouse OR Upgraded Barn (x: 68..162, y: 68..142)
  // Chimney smoke puffs
  for (let i = 0; i < 3; i++) {
    const cycle = ((nowMs / 1100 + i * 0.33) % 1);
    const sx = 144 + Math.sin(cycle * 6) * 4;
    const sy = 64 - cycle * 24;
    const size = 4 + Math.floor(cycle * 5);
    ctx.globalAlpha = Math.max(0, (1 - cycle) * 0.65);
    px(ctx, sx, sy, size, size, '#F8FAFC');
    ctx.globalAlpha = 1;
  }

  if (hasBarn) {
    // Upgraded Stardew Red & Timber Barn with Y2K Emblem
    drawOutlinedRect(ctx, 72, 92, 86, 48, '#DC2626', '#450A0A');
    px(ctx, 74, 94, 82, 44, '#EF4444');
    // Chimney
    drawOutlinedRect(ctx, 140, 66, 10, 18, '#991B1B', '#450A0A');
    // Shingled silver-slate roof
    drawOutlinedRect(ctx, 66, 82, 98, 12, '#64748B', '#1E293B');
    drawOutlinedRect(ctx, 74, 72, 82, 11, '#94A3B8', '#1E293B');
    drawOutlinedRect(ctx, 86, 65, 58, 8, '#CBD5E1', '#1E293B');
    // Barn white cross-braced double doors
    drawOutlinedRect(ctx, 100, 108, 30, 32, '#FFFBEB', '#451A03');
    px(ctx, 103, 111, 24, 28, '#991B1B');
    px(ctx, 114, 111, 2, 28, '#FFFBEB');
    px(ctx, 104, 116, 22, 2, '#FFFBEB');
    // Hayloft window
    drawOutlinedRect(ctx, 108, 95, 14, 10, lit ? '#FDE047' : '#38BDF8', '#451A03');
  } else {
    // Cozy Stardew Timber Farmhouse
    drawOutlinedRect(ctx, 74, 94, 82, 46, '#F5DEB3', '#451A03');
    // Log corner beams
    px(ctx, 74, 94, 5, 46, '#854D27');
    px(ctx, 151, 94, 5, 46, '#854D27');
    // Stone foundation
    px(ctx, 74, 134, 82, 6, '#64748B');
    // Chimney
    drawOutlinedRect(ctx, 138, 66, 10, 18, '#B45309', '#451A03');
    // Shingled cedar/cobalt Stardew roof
    drawOutlinedRect(ctx, 68, 84, 94, 12, '#9A3412', '#431407');
    drawOutlinedRect(ctx, 76, 74, 78, 11, '#C2410C', '#431407');
    drawOutlinedRect(ctx, 88, 68, 54, 7, '#EA580C', '#431407');
    // Porch & Wooden Door
    px(ctx, 102, 136, 26, 6, '#A16207');
    drawOutlinedRect(ctx, 106, 112, 18, 24, '#78350F', '#451A03');
    px(ctx, 120, 123, 2, 2, '#FACC15'); // brass doorknob
    // Lit Windows with Flower Boxes
    const winCol = lit ? '#FDE047' : '#7DD3FC';
    drawOutlinedRect(ctx, 83, 106, 14, 14, winCol, '#451A03');
    px(ctx, 89, 106, 2, 14, '#78350F');
    px(ctx, 83, 112, 14, 2, '#78350F');
    px(ctx, 82, 120, 16, 4, '#15803D');
    px(ctx, 85, 119, 3, 2, '#EF4444');
    px(ctx, 92, 119, 3, 2, '#FDE047');

    drawOutlinedRect(ctx, 133, 106, 14, 14, winCol, '#451A03');
    px(ctx, 139, 106, 2, 14, '#78350F');
    px(ctx, 133, 112, 14, 2, '#78350F');
    px(ctx, 132, 120, 16, 4, '#15803D');
    px(ctx, 136, 119, 3, 2, '#60A5FA');
    px(ctx, 142, 119, 3, 2, '#F472B6');
  }

  // 2. Interactive Mailbox (Correio) (x: 168, y: 116)
  px(ctx, 173, 126, 4, 15, '#78350F');
  drawOutlinedRect(ctx, 168, 116, 14, 11, '#94A3B8', '#1E293B');
  px(ctx, 170, 118, 10, 3, '#E2E8F0');
  // Red mail flag raised if unread events exist!
  const flagUp = unreadEventsCount > 0;
  px(ctx, 180, flagUp ? 111 : 120, 3, 7, '#EF4444');

  // 3. Interactive Shipping Bin (Caixa de Vendas) (x: 190, y: 118)
  drawOutlinedRect(ctx, 190, 120, 26, 20, '#B45309', '#451A03');
  px(ctx, 188, 117, 30, 5, '#D97706');
  px(ctx, 194, 125, 18, 2, '#78350F');
  px(ctx, 194, 132, 18, 2, '#78350F');
  px(ctx, 201, 122, 4, 4, '#FACC15'); // gold clasp

  // 4. Interactive Notice Board (Quadro de Missões) (x: 224, y: 106)
  px(ctx, 228, 124, 4, 16, '#78350F');
  px(ctx, 246, 124, 4, 16, '#78350F');
  drawOutlinedRect(ctx, 225, 106, 28, 20, '#92400E', '#451A03');
  px(ctx, 228, 109, 22, 14, '#D97706');
  // Pinned parchment notes
  px(ctx, 230, 111, 8, 9, '#FEF3C7');
  px(ctx, 240, 112, 8, 7, '#DBEAFE');
  px(ctx, 233, 110, 2, 2, '#EF4444');
  px(ctx, 243, 111, 2, 2, '#0066FF');

  // 5. Windmill (x: 266, y: 66)
  if (hasWindmill) {
    drawOutlinedRect(ctx, 272, 86, 24, 54, '#E2E8F0', '#334155');
    px(ctx, 276, 88, 16, 50, '#F8FAFC');
    drawOutlinedRect(ctx, 270, 76, 28, 11, '#1D4ED8', '#1E3A8A');
    px(ctx, 280, 122, 8, 18, '#78350F');
    const cx = 284;
    const cy = 84;
    const angle = (nowMs / 480) % (Math.PI * 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    px(ctx, -2, -24, 4, 48, '#78350F');
    px(ctx, -24, -2, 48, 4, '#78350F');
    px(ctx, -5, -22, 6, 16, '#FFFBEB');
    px(ctx, -1, 6, 6, 16, '#FFFBEB');
    px(ctx, -22, -5, 16, 6, '#FFFBEB');
    px(ctx, 6, -1, 16, 6, '#FFFBEB');
    ctx.restore();
    px(ctx, cx - 3, cy - 3, 6, 6, '#0B1730');
  }

  // 6. Stone Well (x: 314, y: 94)
  if (hasWell) {
    drawOutlinedRect(ctx, 314, 116, 32, 22, '#64748B', '#1E293B');
    px(ctx, 318, 120, 24, 10, '#0284C7');
    px(ctx, 317, 98, 4, 20, '#78350F');
    px(ctx, 339, 98, 4, 20, '#78350F');
    drawOutlinedRect(ctx, 310, 90, 40, 10, '#9A3412', '#431407');
    px(ctx, 328, 102, 4, 12, '#D97706'); // rope
  }

  // 7. Anti-Theft Shield Tower (x: 358, y: 74)
  if (hasShield) {
    drawOutlinedRect(ctx, 360, 92, 20, 48, '#475569', '#0F172A');
    px(ctx, 364, 94, 12, 44, '#94A3B8');
    const pulse = Math.sin(nowMs / 250) > 0 ? '#38BDF8' : '#0066FF';
    drawOutlinedRect(ctx, 364, 77, 12, 13, pulse, '#0F172A');
    px(ctx, 368, 70, 4, 7, '#FFFFFF');
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(370, 83, 15 + Math.sin(nowMs / 300) * 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawCropSprite(
  ctx: CanvasRenderingContext2D,
  rect: PlotRect,
  cropId: CropId,
  stage: 0 | 1 | 2 | 3,
  nowMs: number
) {
  const cx = rect.cx;
  const baseY = rect.y + rect.h - 10;
  const sway = stage >= 2 ? Math.round(Math.sin(nowMs / 380 + rect.index) * 1.4) : 0;

  if (stage === 0) {
    // Mounds & freshly planted seeds
    px(ctx, cx - 12, baseY - 5, 6, 3, '#422815');
    px(ctx, cx - 11, baseY - 6, 3, 3, '#FEF08A');
    px(ctx, cx - 2, baseY - 4, 6, 3, '#422815');
    px(ctx, cx, baseY - 6, 3, 3, '#FDE047');
    px(ctx, cx + 8, baseY - 5, 6, 3, '#422815');
    px(ctx, cx + 9, baseY - 6, 3, 3, '#FEF08A');
    return;
  }

  if (stage === 1) {
    // Tender twin-leaf sprouts
    [-12, 0, 12].forEach((ox) => {
      px(ctx, cx + ox - 1, baseY - 11, 2, 10, '#15803D');
      px(ctx, cx + ox - 5, baseY - 13, 4, 4, '#4ADE80');
      px(ctx, cx + ox + 1, baseY - 14, 4, 4, '#86EFAC');
    });
    return;
  }

  if (stage === 2) {
    // Leafy growing foliage
    [-14, 0, 14].forEach((ox) => {
      px(ctx, cx + ox - 3 + sway, baseY - 20, 6, 18, '#14532D');
      px(ctx, cx + ox - 6 + sway, baseY - 18, 12, 10, '#16A34A');
      px(ctx, cx + ox - 4 + sway, baseY - 22, 8, 5, '#4ADE80');
    });
    return;
  }

  // Stage 3: Full detailed Stardew-style ripe crops with outlines
  if (cropId === 'wheat') {
    [-15, -5, 5, 15].forEach((ox) => {
      px(ctx, cx + ox - 2 + sway, baseY - 26, 4, 24, '#B45309');
      px(ctx, cx + ox - 4 + sway, baseY - 31, 8, 13, '#92400E');
      px(ctx, cx + ox - 3 + sway, baseY - 30, 6, 11, '#FBBF24');
      px(ctx, cx + ox - 2 + sway, baseY - 32, 4, 4, '#FEF08A');
    });
  } else if (cropId === 'corn') {
    [-12, 2, 14].forEach((ox) => {
      px(ctx, cx + ox - 2 + sway, baseY - 30, 4, 28, '#14532D');
      px(ctx, cx + ox - 5 + sway, baseY - 24, 10, 14, '#15803D');
      px(ctx, cx + ox - 4 + sway, baseY - 22, 8, 11, '#FACC15');
      px(ctx, cx + ox - 2 + sway, baseY - 25, 4, 4, '#FEF08A');
    });
  } else if (cropId === 'strawberry') {
    [-11, 5].forEach((ox) => {
      px(ctx, cx + ox - 9, baseY - 20, 18, 14, '#14532D');
      px(ctx, cx + ox - 7, baseY - 18, 14, 11, '#16A34A');
      drawOutlinedRect(ctx, cx + ox - 4, baseY - 13, 7, 8, '#EF4444', '#7F1D1D');
      px(ctx, cx + ox - 2, baseY - 11, 2, 2, '#FEF08A');
      px(ctx, cx + ox + 1, baseY - 8, 2, 2, '#FEF08A');
    });
  } else if (cropId === 'blueberry') {
    [-11, 5].forEach((ox) => {
      px(ctx, cx + ox - 9, baseY - 22, 18, 16, '#14532D');
      px(ctx, cx + ox - 7, baseY - 20, 14, 13, '#15803D');
      drawOutlinedRect(ctx, cx + ox - 5, baseY - 17, 5, 5, '#2563EB', '#1E3A8A');
      drawOutlinedRect(ctx, cx + ox + 2, baseY - 14, 5, 5, '#38BDF8', '#1E3A8A');
      drawOutlinedRect(ctx, cx + ox - 1, baseY - 10, 4, 4, '#1D4ED8', '#1E3A8A');
    });
  } else if (cropId === 'pumpkin') {
    px(ctx, cx - 18, baseY - 15, 36, 6, '#15803D');
    drawOutlinedRect(ctx, cx - 13, baseY - 20, 26, 17, '#EA580C', '#7C2D12');
    px(ctx, cx - 8, baseY - 21, 16, 17, '#F97316');
    px(ctx, cx - 3, baseY - 20, 6, 16, '#FB923C');
    px(ctx, cx - 2, baseY - 26, 4, 6, '#16A34A');
  } else if (cropId === 'starfruit') {
    px(ctx, cx - 14, baseY - 16, 28, 12, '#15803D');
    const glow = Math.sin(nowMs / 200) > 0 ? '#FEF08A' : '#FFFFFF';
    drawOutlinedRect(ctx, cx - 4 + sway, baseY - 31, 8, 20, '#FACC15', '#854D0E');
    drawOutlinedRect(ctx, cx - 11 + sway, baseY - 24, 22, 6, '#38BDF8', '#0369A1');
    px(ctx, cx - 2 + sway, baseY - 26, 4, 8, glow);
  }

  // Ripe gentle golden sparkle
  if (Math.sin(nowMs / 260 + rect.index * 1.3) > 0.1) {
    const sy = rect.y + 5 + Math.round(Math.sin(nowMs / 220 + rect.index) * 2);
    px(ctx, cx - 1, sy - 4, 2, 8, '#FEF9C3');
    px(ctx, cx - 4, sy - 1, 8, 2, '#FEF9C3');
  }
}

function drawPlots(
  ctx: CanvasRenderingContext2D,
  plots: FarmPlot[],
  hasWindmill: boolean,
  selectedPlotIndex: number | null,
  nowMs: number
) {
  plots.forEach((plot, idx) => {
    const rect = getPlotRect(idx);
    const isSelected = selectedPlotIndex === idx;

    // Raised wooden/earth Stardew garden frame
    px(ctx, rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 6, '#4A2B11');
    px(ctx, rect.x - 2, rect.y - 2, rect.w + 4, rect.h + 4, isSelected ? '#FACC15' : '#854D27');

    // Tilled soil (dark moist vs dry warm earth)
    const soilColor = plot.watered ? '#563319' : '#946233';
    const furrowColor = plot.watered ? '#3B210E' : '#744820';
    px(ctx, rect.x, rect.y, rect.w, rect.h, soilColor);
    for (let fy = rect.y + 8; fy < rect.y + rect.h - 6; fy += 10) {
      px(ctx, rect.x + 5, fy, rect.w - 10, 3, furrowColor);
    }

    // Golden nutrient flecks if fertilized
    if (plot.fertilized) {
      px(ctx, rect.x + 8, rect.y + 6, 3, 3, '#FDE047');
      px(ctx, rect.x + rect.w - 12, rect.y + 12, 3, 3, '#FACC15');
      px(ctx, rect.x + 14, rect.y + rect.h - 14, 3, 3, '#FDE047');
    }

    if (plot.cropId) {
      const state = getPlotProgress(
        plot.plantedAtMs,
        plot.cropId,
        plot.watered,
        plot.fertilized,
        hasWindmill,
        nowMs
      );
      drawCropSprite(ctx, rect, plot.cropId, state.stage, nowMs);

      if (!state.ready) {
        px(ctx, rect.x + 6, rect.y + rect.h - 6, rect.w - 12, 4, '#1E293B');
        px(
          ctx,
          rect.x + 6,
          rect.y + rect.h - 6,
          Math.max(2, Math.round((rect.w - 12) * state.progress)),
          4,
          plot.watered ? '#38BDF8' : '#FBBF24'
        );
      } else {
        px(ctx, rect.x + 6, rect.y + rect.h - 6, rect.w - 12, 4, '#22C55E');
      }
    }

    if (isSelected) {
      // Crisp animated Stardew corner selector brackets
      const pulse = Math.sin(nowMs / 180) > 0 ? '#FFFFFF' : '#FEF08A';
      px(ctx, rect.x - 5, rect.y - 5, 10, 3, pulse);
      px(ctx, rect.x - 5, rect.y - 5, 3, 10, pulse);
      px(ctx, rect.x + rect.w - 5, rect.y - 5, 10, 3, pulse);
      px(ctx, rect.x + rect.w + 2, rect.y - 5, 3, 10, pulse);
      px(ctx, rect.x - 5, rect.y + rect.h + 2, 10, 3, pulse);
      px(ctx, rect.x - 5, rect.y + rect.h - 5, 3, 10, pulse);
      px(ctx, rect.x + rect.w - 5, rect.y + rect.h + 2, 10, 3, pulse);
      px(ctx, rect.x + rect.w + 2, rect.y + rect.h - 5, 3, 10, pulse);
    }
  });
}

function drawAnimalSprite(
  ctx: CanvasRenderingContext2D,
  animal: FarmAnimal,
  idx: number,
  selected: boolean,
  nowMs: number
) {
  const def = ANIMAL_CATALOG[animal.type];
  const ready = nowMs - animal.lastCollectedMs >= def.produceSeconds * 1000;

  const bob = Math.round(Math.sin(nowMs / 240 + idx * 1.7) * 1.5);
  const wanderX = animal.x + Math.round(Math.sin(nowMs / 1800 + idx * 2.1) * 14);
  const wanderY = animal.y + Math.round(Math.cos(nowMs / 2200 + idx * 1.4) * 9);
  const ax = Math.max(424, Math.min(576, wanderX));
  const ay = Math.max(194, Math.min(328, wanderY)) + bob;
  const blink = (Math.floor(nowMs / 120) + idx * 7) % 29 === 0;

  // Soft shadow
  px(ctx, ax - 10, ay + 9, 20, 4, 'rgba(15, 23, 42, 0.25)');

  if (selected) {
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(ax - 15), Math.round(ay - 15), 30, 30);
  }

  const drawType = (t: AnimalType) => {
    if (t === 'chicken') {
      drawOutlinedRect(ctx, ax - 7, ay - 4, 14, 11, '#FFFBEB', '#451A03');
      drawOutlinedRect(ctx, ax - 5, ay - 9, 8, 6, '#FFFFFF', '#451A03');
      px(ctx, ax - 3, ay - 12, 4, 3, '#EF4444'); // comb
      px(ctx, ax + 3, ay - 7, 4, 3, '#F59E0B'); // beak
      if (!blink) px(ctx, ax + 1, ay - 7, 2, 2, '#0B1730');
      px(ctx, ax - 4, ay + 7, 2, 3, '#D97706');
      px(ctx, ax + 2, ay + 7, 2, 3, '#D97706');
    } else if (t === 'cow') {
      drawOutlinedRect(ctx, ax - 12, ay - 6, 24, 14, '#FFFFFF', '#1E293B');
      px(ctx, ax - 8, ay - 4, 7, 6, '#334155');
      px(ctx, ax + 2, ay, 6, 5, '#334155');
      drawOutlinedRect(ctx, ax + 8, ay - 10, 10, 9, '#FFFFFF', '#1E293B');
      px(ctx, ax + 12, ay - 4, 6, 4, '#FDA4AF');
      if (!blink) px(ctx, ax + 12, ay - 8, 2, 2, '#0B1730');
      px(ctx, ax - 10, ay + 8, 3, 5, '#334155');
      px(ctx, ax + 6, ay + 8, 3, 5, '#334155');
    } else {
      drawOutlinedRect(ctx, ax - 11, ay - 7, 22, 14, '#F1F5F9', '#334155');
      px(ctx, ax - 8, ay - 9, 16, 13, '#FFFFFF');
      drawOutlinedRect(ctx, ax + 8, ay - 6, 8, 8, '#334155', '#0F172A');
      if (!blink) px(ctx, ax + 12, ay - 4, 2, 2, '#FFFFFF');
      px(ctx, ax - 8, ay + 7, 3, 4, '#334155');
      px(ctx, ax + 5, ay + 7, 3, 4, '#334155');
    }
  };

  drawType(animal.type);

  // Stardew-style ready speech bubble with tiny golden egg/product icon
  if (ready) {
    const by = ay - 26 + Math.round(Math.sin(nowMs / 210 + idx) * 2);
    drawOutlinedRect(ctx, ax - 9, by, 18, 12, '#FFFBEB', '#451A03');
    px(ctx, ax - 2, by + 12, 4, 3, '#FFFBEB');
    px(ctx, ax - 3, by + 3, 6, 6, '#FACC15');
    px(ctx, ax - 1, by + 4, 2, 2, '#FFFFFF');
  }
}

const VISITOR_SHIRT_PALETTES = [
  { shirt: '#7C3AED', overalls: '#312E81', hat: '#F472B6', ribbon: '#FFFBEB' },
  { shirt: '#0D9488', overalls: '#134E4A', hat: '#38BDF8', ribbon: '#0B1730' },
  { shirt: '#EA580C', overalls: '#7C2D12', hat: '#FEF08A', ribbon: '#EF4444' },
  { shirt: '#DB2777', overalls: '#831843', hat: '#E2E8F0', ribbon: '#0066FF' },
];

function getPaletteForUid(uid: string) {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  return VISITOR_SHIRT_PALETTES[hash % VISITOR_SHIRT_PALETTES.length];
}

function drawSpeechAndEmote(
  ctx: CanvasRenderingContext2D,
  fx: number,
  fy: number,
  name: string,
  badgeText: string | null,
  emote: FarmEmoteType | undefined,
  emoteAtMs: number | undefined,
  lastMessage: string | undefined,
  lastMessageAtMs: number | undefined,
  nowMs: number
) {
  // Nameplate below feet
  const shortName = name.split(' ')[0].slice(0, 12);
  const fullLabel = badgeText ? `${shortName} · ${badgeText}` : shortName;
  ctx.font = 'bold 9px "Plus Jakarta Sans", sans-serif';
  const nw = Math.min(92, ctx.measureText(fullLabel).width + 8);
  const nx = Math.max(2, Math.min(WORLD_W - nw - 2, fx - nw / 2));
  px(ctx, nx, fy + 16, nw, 11, 'rgba(11, 23, 48, 0.72)');
  ctx.fillStyle = badgeText === 'Dono' ? '#FDE047' : '#FFFBEB';
  ctx.textAlign = 'center';
  ctx.fillText(fullLabel, nx + nw / 2, fy + 24);

  // Active Speech Bubble (lasts 5 seconds)
  const hasSpeech =
    Boolean(lastMessage) && Boolean(lastMessageAtMs) && nowMs - (lastMessageAtMs || 0) < 5200;
  if (hasSpeech && lastMessage) {
    const trimmed = lastMessage.length > 26 ? `${lastMessage.slice(0, 25)}…` : lastMessage;
    ctx.font = 'bold 9px "Plus Jakarta Sans", sans-serif';
    const bw = Math.min(156, Math.max(36, ctx.measureText(trimmed).width + 12));
    const bx = Math.max(4, Math.min(WORLD_W - bw - 4, fx - bw / 2));
    const by = Math.max(4, fy - 42);
    drawOutlinedRect(ctx, bx, by, bw, 15, '#FFFBEB', '#451A03');
    px(ctx, fx - 2, by + 15, 4, 3, '#FFFBEB');
    ctx.fillStyle = '#451A03';
    ctx.textAlign = 'center';
    ctx.fillText(trimmed, bx + bw / 2, by + 10);
    return;
  }

  // Active Emote Icon (lasts 3.2 seconds)
  if (emote && emoteAtMs && nowMs - emoteAtMs < 3200) {
    const bob = Math.round(Math.sin(nowMs / 160) * 2);
    const ey = fy - 42 + bob;
    drawOutlinedRect(ctx, fx - 9, ey, 18, 14, '#FFFBEB', '#451A03');
    px(ctx, fx - 2, ey + 14, 4, 2, '#FFFBEB');
    const symbolMap: Record<Exclude<FarmEmoteType, ''>, string> = {
      wave: '👋',
      heart: '❤️',
      star: '⭐',
      clap: '👏',
      gift: '🎁',
      water: '💧',
    };
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(symbolMap[emote] || '✨', fx, ey + 11);
  }
}

export function drawRemoteFarmer(
  ctx: CanvasRenderingContext2D,
  remote: RemoteFarmerRenderState,
  selected: boolean,
  nowMs: number
) {
  const fx = Math.round(remote.x);
  const fy = Math.round(remote.y);
  const step = remote.moving ? Math.sin(remote.actionTick * 0.35) * 3 : 0;
  const pal = remote.isHost
    ? { shirt: '#DC2626', overalls: '#2563EB', hat: '#FACC15', ribbon: '#0066FF' }
    : getPaletteForUid(remote.uid);

  if (selected) {
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2;
    ctx.strokeRect(fx - 13, fy - 24, 26, 40);
  }

  // Ground shadow
  px(ctx, fx - 9, fy + 12, 18, 5, 'rgba(11, 23, 48, 0.28)');

  // Boots & Legs
  px(ctx, fx - 5, fy + 5 + step, 4, 8, pal.overalls);
  px(ctx, fx - 5, fy + 11 + step, 4, 3, '#451A03');
  px(ctx, fx + 1, fy + 5 - step, 4, 8, pal.overalls);
  px(ctx, fx + 1, fy + 11 - step, 4, 3, '#451A03');

  // Shirt + Overalls
  drawOutlinedRect(ctx, fx - 7, fy - 5, 14, 11, pal.overalls, '#1E293B');
  px(ctx, fx - 6, fy - 5, 12, 4, pal.shirt);

  // Arm
  const armSide = remote.facing === 'right' ? 7 : -10;
  px(ctx, fx + armSide, fy - 4, 3, 7, '#FDBA74');

  // Head
  drawOutlinedRect(ctx, fx - 6, fy - 16, 12, 11, '#FED7AA', '#451A03');
  const eyeX = remote.facing === 'right' ? fx + 1 : fx - 4;
  px(ctx, eyeX, fy - 12, 2, 2, '#0B1730');
  px(ctx, eyeX + (remote.facing === 'right' ? -1 : 1), fy - 9, 2, 1, '#FB7185');

  // Hat
  drawOutlinedRect(ctx, fx - 9, fy - 18, 18, 3, pal.hat, '#451A03');
  drawOutlinedRect(ctx, fx - 6, fy - 23, 12, 5, pal.hat, '#451A03');
  px(ctx, fx - 6, fy - 19, 12, 2, pal.ribbon);

  drawSpeechAndEmote(
    ctx,
    fx,
    fy,
    remote.name,
    remote.isHost ? 'Dono' : 'Visita',
    remote.emote,
    remote.emoteAtMs,
    remote.lastMessage,
    remote.lastMessageAtMs,
    nowMs
  );
}

export function drawFarmer(ctx: CanvasRenderingContext2D, farmer: FarmerRenderState, nowMs: number) {
  const fx = Math.round(farmer.x);
  const fy = Math.round(farmer.y);
  const step = farmer.moving ? Math.sin(farmer.actionTick * 0.38) * 3 : 0;
  const swinging = nowMs < farmer.swingUntilMs;
  const swingAngle = swinging ? Math.sin((farmer.swingUntilMs - nowMs) * 0.04) * 5 : 0;

  // Ground shadow
  px(ctx, fx - 9, fy + 12, 18, 5, 'rgba(11, 23, 48, 0.28)');

  // Boots & Denim Overalls Legs
  px(ctx, fx - 5, fy + 5 + step, 4, 8, '#1E3A8A');
  px(ctx, fx - 5, fy + 11 + step, 4, 3, '#451A03');
  px(ctx, fx + 1, fy + 5 - step, 4, 8, '#1E3A8A');
  px(ctx, fx + 1, fy + 11 - step, 4, 3, '#451A03');

  // Red flannel shirt + Blue overalls torso
  drawOutlinedRect(ctx, fx - 7, fy - 5, 14, 11, '#2563EB', '#1E293B');
  px(ctx, fx - 6, fy - 5, 12, 4, '#DC2626');
  px(ctx, fx - 4, fy - 5, 2, 10, '#1D4ED8');
  px(ctx, fx + 2, fy - 5, 2, 10, '#1D4ED8');

  // Arms + Active Tool Held
  const armSide = farmer.facing === 'right' ? 7 : -10;
  px(ctx, fx + armSide, fy - 4 + swingAngle, 3, 7, '#FDBA74');
  if (farmer.activeTool === 'water') {
    const canX = farmer.facing === 'right' ? fx + 9 : fx - 15;
    drawOutlinedRect(ctx, canX, fy - 1 + swingAngle, 6, 5, '#38BDF8', '#0369A1');
  } else if (farmer.activeTool === 'seed') {
    const bagX = farmer.facing === 'right' ? fx + 9 : fx - 14;
    drawOutlinedRect(ctx, bagX, fy - 1 + swingAngle, 5, 6, '#D97706', '#78350F');
  }

  // Head & Friendly Face
  drawOutlinedRect(ctx, fx - 6, fy - 16, 12, 11, '#FED7AA', '#451A03');
  const eyeX = farmer.facing === 'right' ? fx + 1 : fx - 4;
  px(ctx, eyeX, fy - 12, 2, 2, '#0B1730');
  px(ctx, eyeX + (farmer.facing === 'right' ? -1 : 1), fy - 9, 2, 1, '#FB7185'); // rosy cheek

  // Cozy Stardew Straw Hat with Blue Ribbon
  drawOutlinedRect(ctx, fx - 9, fy - 18, 18, 3, '#FDE047', '#78350F');
  drawOutlinedRect(ctx, fx - 6, fy - 23, 12, 5, '#FACC15', '#78350F');
  px(ctx, fx - 6, fy - 19, 12, 2, '#0066FF');

  drawSpeechAndEmote(
    ctx,
    fx,
    fy,
    farmer.name,
    null,
    farmer.emote,
    farmer.emoteAtMs,
    farmer.lastMessage,
    farmer.lastMessageAtMs,
    nowMs
  );
}

function drawAmbientLife(ctx: CanvasRenderingContext2D, nowMs: number, phase: DayPhase) {
  if (phase === 'night' || phase === 'sunset') {
    // Golden fireflies drifting gently across the valley
    for (let i = 0; i < 8; i++) {
      const fx = 90 + ((i * 73 + Math.sin(nowMs / 1100 + i) * 35) % 500);
      const fy = 150 + ((i * 47 + Math.cos(nowMs / 950 + i * 2) * 24) % 210);
      const alpha = 0.4 + 0.6 * Math.abs(Math.sin(nowMs / 350 + i));
      ctx.globalAlpha = alpha;
      px(ctx, fx, fy, 3, 3, '#FEF08A');
      ctx.globalAlpha = 1;
    }
  } else {
    // Colorful pixel butterflies fluttering near crops & flowers
    const colors = ['#F472B6', '#38BDF8', '#FEF08A'];
    for (let i = 0; i < 3; i++) {
      const bx = 110 + i * 155 + Math.sin(nowMs / 800 + i * 2) * 32;
      const by = 185 + i * 48 + Math.cos(nowMs / 620 + i) * 18;
      const wing = Math.sin(nowMs / 90 + i) > 0 ? 4 : 2;
      px(ctx, bx - wing, by, wing, 3, colors[i]);
      px(ctx, bx + 1, by, wing, 3, colors[i]);
      px(ctx, bx, by, 1, 3, '#1E293B');
    }
  }
}

export function drawParticlesAndPopups(
  ctx: CanvasRenderingContext2D,
  particles: FarmParticle[],
  popups: FloatingPopup[],
  nowMs: number
) {
  particles.forEach((pt) => {
    const age = nowMs - pt.createdAt;
    if (age >= pt.lifeMs) return;
    const t = age / pt.lifeMs;
    const sec = age / 1000;
    const x = pt.x + pt.vx * sec;
    const y = pt.y + pt.vy * sec + 0.5 * (pt.gravity ?? 80) * sec * sec;
    ctx.globalAlpha = Math.max(0, 1 - t);
    px(ctx, x, y, pt.size, pt.size, pt.color);
    ctx.globalAlpha = 1;
  });

  ctx.font = 'bold 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  popups.forEach((p) => {
    const age = nowMs - p.createdAt;
    if (age > 1150) return;
    const progress = age / 1150;
    const py = p.y - progress * 26;
    ctx.globalAlpha = Math.max(0, 1 - progress);
    ctx.fillStyle = '#2A180D';
    ctx.fillText(p.text, Math.round(p.x) + 1, Math.round(py) + 1);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, Math.round(p.x), Math.round(py));
    ctx.globalAlpha = 1;
  });
}

function drawSelectedPlotTooltip(
  ctx: CanvasRenderingContext2D,
  plots: FarmPlot[],
  selectedPlotIndex: number | null,
  hasWindmill: boolean,
  nowMs: number
) {
  if (selectedPlotIndex === null) return;
  const plot = plots[selectedPlotIndex];
  if (!plot || !plot.cropId) return;
  const rect = getPlotRect(selectedPlotIndex);
  const def = CROP_CATALOG[plot.cropId];
  const state = getPlotProgress(
    plot.plantedAtMs,
    plot.cropId,
    plot.watered,
    plot.fertilized,
    hasWindmill,
    nowMs
  );
  const label = state.ready
    ? `${def.name} · Pronto!`
    : `${def.name} · ${state.remainingSec}s`;

  ctx.font = 'bold 10px "Plus Jakarta Sans", sans-serif';
  const w = Math.min(136, ctx.measureText(label).width + 14);
  const tx = Math.max(4, Math.min(WORLD_W - w - 4, rect.cx - w / 2));
  const ty = Math.max(4, rect.y - 22);

  drawOutlinedRect(ctx, tx, ty, w, 16, '#FFFBEB', '#5C3317');
  ctx.fillStyle = state.ready ? '#15803D' : '#451A03';
  ctx.textAlign = 'center';
  ctx.fillText(label, tx + w / 2, ty + 11);
}

export function renderFarmWorld(ctx: CanvasRenderingContext2D, input: WorldRenderInput) {
  ctx.imageSmoothingEnabled = false;
  const { phase } = getDayCycleInfo(input.nowMs);

  drawSkyAndTerrain(ctx, input.nowMs, input.isVisiting, phase);

  const hasWindmill = input.buildings.some((b) => b.type === 'windmill');
  drawBuildingsAndHotspots(
    ctx,
    input.buildings,
    input.nowMs,
    phase,
    input.unreadEventsCount
  );
  drawPlots(ctx, input.plots, hasWindmill, input.selectedPlotIndex, input.nowMs);

  input.animals.forEach((animal, idx) => {
    drawAnimalSprite(
      ctx,
      animal,
      idx,
      input.selectedAnimalId === animal.id,
      input.nowMs
    );
  });

  input.remotePlayers.forEach((remote) => {
    drawRemoteFarmer(ctx, remote, input.selectedRemoteUid === remote.uid, input.nowMs);
  });

  drawFarmer(ctx, input.farmer, input.nowMs);
  drawAmbientLife(ctx, input.nowMs, phase);

  // Warm sunset / cool night atmospheric tint over the valley
  if (phase === 'sunset') {
    ctx.fillStyle = 'rgba(249, 115, 22, 0.10)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  } else if (phase === 'night') {
    ctx.fillStyle = 'rgba(11, 23, 54, 0.24)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  drawSelectedPlotTooltip(ctx, input.plots, input.selectedPlotIndex, hasWindmill, input.nowMs);
  drawParticlesAndPopups(ctx, input.particles, input.popups, input.nowMs);
}
