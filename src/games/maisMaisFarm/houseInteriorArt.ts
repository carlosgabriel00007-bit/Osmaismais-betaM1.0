import { FURNITURE_CATALOG } from './catalog';
import {
  drawFarmer,
  drawOutlinedRect,
  drawParticlesAndPopups,
  drawRemoteFarmer,
  FarmerRenderState,
  FarmParticle,
  getDayCycleInfo,
  px,
  RemoteFarmerRenderState,
  WORLD_H,
  WORLD_W,
} from './pixelArt';
import {
  FloatingPopup,
  FloorId,
  FurnitureId,
  HouseInteriorState,
  PlacedFurniture,
  WallpaperId,
} from './types';

export const ROOM_X = 76;
export const ROOM_W = 488; // ends at 564
export const WALL_Y = 38;
export const WALL_H = 92; // floor starts at y = 130
export const FLOOR_Y = 130;
export const FLOOR_H = 204; // ends at 334

export const HOUSE_DOOR_RECT = {
  x: 286,
  y: 320,
  w: 68,
  h: 22,
  cx: 320,
  cy: 330,
};

export interface HouseRenderInput {
  interior: HouseInteriorState;
  farmName: string;
  farmer: FarmerRenderState;
  remotePlayers: RemoteFarmerRenderState[];
  selectedRemoteUid: string | null;
  decorateMode: boolean;
  placingItemId: FurnitureId | null;
  selectedPlacedId: string | null;
  hoverWorldPos: { x: number; y: number } | null;
  popups: FloatingPopup[];
  particles: FarmParticle[];
  nowMs: number;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  coreColor = '#FFFFFF'
) {
  px(ctx, cx - radius, cy - 1, radius * 2, 2, color);
  px(ctx, cx - 1, cy - radius, 2, radius * 2, color);
  const mid = Math.max(2, Math.floor(radius * 0.45));
  px(ctx, cx - mid, cy - mid, mid * 2, mid * 2, color);
  px(ctx, cx - 1, cy - 1, 2, 2, coreColor);
}

function drawWallpaper(
  ctx: CanvasRenderingContext2D,
  wallpaper: WallpaperId,
  nowMs: number
) {
  if (wallpaper === 'os_mais_mais_tag') {
    // Deep Y2K Urban Brick Mural with "OS MAIS MAIS" Street-Chrome Graffiti Tag
    px(ctx, ROOM_X, WALL_Y, ROOM_W, WALL_H, '#07122B');
    // Subtle staggered midnight bricks
    for (let row = 0; row < 7; row++) {
      const by = WALL_Y + row * 13;
      const offset = (row % 2) * 18;
      px(ctx, ROOM_X, by + 12, ROOM_W, 1, '#0F234D');
      for (let bx = ROOM_X + offset; bx < ROOM_X + ROOM_W; bx += 36) {
        px(ctx, bx, by, 1, 13, '#0F234D');
        if ((bx + row) % 5 === 0) {
          px(ctx, bx + 2, by + 2, 30, 8, 'rgba(30, 58, 138, 0.25)');
        }
      }
    }

    // Electric Y2K Spray-Paint Glow Aura behind tag
    const aura = ctx.createRadialGradient(320, 82, 12, 320, 82, 175);
    aura.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
    aura.addColorStop(0.55, 'rgba(0, 102, 255, 0.20)');
    aura.addColorStop(1, 'rgba(7, 18, 43, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(ROOM_X, WALL_Y, ROOM_W, WALL_H);

    // Spray splatter dots left & right
    const splatters = [
      [152, 62, 3, '#38BDF8'],
      [164, 96, 2, '#FACC15'],
      [178, 54, 2, '#60A5FA'],
      [464, 58, 3, '#38BDF8'],
      [476, 94, 2, '#FACC15'],
      [452, 100, 2, '#60A5FA'],
    ] as const;
    splatters.forEach(([sx, sy, sz, col]) => px(ctx, sx, sy, sz, sz, col));

    // Animated Y2K Chrome Stars flanking the mural
    const pulse = Math.sin(nowMs / 380) > 0;
    drawFourPointStar(ctx, 136, 82, pulse ? 10 : 8, '#38BDF8', '#FFFFFF');
    drawFourPointStar(ctx, 162, 62, 5, '#FACC15', '#FFFBEB');
    drawFourPointStar(ctx, 504, 82, pulse ? 10 : 8, '#38BDF8', '#FFFFFF');
    drawFourPointStar(ctx, 478, 62, 5, '#FACC15', '#FFFBEB');

    // Golden Pixel Crown right above the tag
    const crownX = 307;
    const crownY = 44;
    px(ctx, crownX, crownY + 8, 26, 4, '#B45309');
    px(ctx, crownX + 1, crownY + 4, 4, 5, '#FACC15');
    px(ctx, crownX + 11, crownY + 1, 4, 8, '#FACC15');
    px(ctx, crownX + 21, crownY + 4, 4, 5, '#FACC15');
    px(ctx, crownX + 1, crownY + 6, 24, 5, '#FDE047');
    px(ctx, crownX + 12, crownY + 7, 2, 2, '#38BDF8');

    // Huge 3D Layered Graffiti Tag: "OS MAIS MAIS"
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '900 28px "Space Grotesk", "Plus Jakarta Sans", sans-serif';

    // Thick black-blue 3D extruded shadow
    ctx.fillStyle = '#030816';
    ctx.fillText('OS MAIS MAIS', 323, 88);
    ctx.fillStyle = '#0037B8';
    ctx.fillText('OS MAIS MAIS', 321, 86);

    // Chrome sky-to-white vertical gradient face
    const textGrad = ctx.createLinearGradient(0, 62, 0, 90);
    textGrad.addColorStop(0, '#FFFFFF');
    textGrad.addColorStop(0.42, '#7DD3FC');
    textGrad.addColorStop(0.7, '#0066FF');
    textGrad.addColorStop(1, '#E0F2FE');
    ctx.fillStyle = textGrad;
    ctx.fillText('OS MAIS MAIS', 320, 84);

    // Spray drips below tag
    px(ctx, 242, 87, 2, 7, '#38BDF8');
    px(ctx, 294, 87, 2, 10, '#60A5FA');
    px(ctx, 354, 87, 2, 6, '#38BDF8');
    px(ctx, 398, 87, 2, 8, '#7DD3FC');

    // Stylish underline & subtitle badge
    px(ctx, 212, 95, 216, 3, '#0066FF');
    px(ctx, 224, 95, 192, 1, '#7DD3FC');
    ctx.font = 'bold 9px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FDE047';
    ctx.fillText('★ CLUBE OFICIAL Y2K ★', 320, 111);
    ctx.restore();
  } else if (wallpaper === 'sky_clouds') {
    px(ctx, ROOM_X, WALL_Y, ROOM_W, WALL_H, '#60A5FA');
    px(ctx, ROOM_X, WALL_Y, ROOM_W, 28, '#3B82F6');
    [
      [130, 64],
      [256, 54],
      [392, 68],
      [496, 56],
    ].forEach(([cx, cy]) => {
      px(ctx, cx - 18, cy, 36, 12, '#FFFFFF');
      px(ctx, cx - 10, cy - 6, 22, 10, '#FFFFFF');
      px(ctx, cx - 16, cy + 10, 32, 3, '#DBEAFE');
    });
  } else if (wallpaper === 'starry_y2k') {
    px(ctx, ROOM_X, WALL_Y, ROOM_W, WALL_H, '#1E1B4B');
    px(ctx, ROOM_X, WALL_Y, ROOM_W, 30, '#0F172A');
    for (let i = 0; i < 18; i++) {
      const sx = ROOM_X + 20 + ((i * 53) % (ROOM_W - 40));
      const sy = WALL_Y + 12 + ((i * 29) % (WALL_H - 28));
      const bright = Math.sin(nowMs / 400 + i) > 0;
      px(ctx, sx, sy, 2, 2, bright ? '#FEF08A' : '#93C5FD');
    }
    drawFourPointStar(ctx, 495, 68, 6, '#FACC15');
  } else if (wallpaper === 'sakura_pastel') {
    px(ctx, ROOM_X, WALL_Y, ROOM_W, WALL_H, '#FCE7F3');
    for (let sx = ROOM_X; sx < ROOM_X + ROOM_W; sx += 24) {
      px(ctx, sx, WALL_Y, 10, WALL_H, '#FBCFE8');
    }
    for (let i = 0; i < 8; i++) {
      const fx = ROOM_X + 34 + i * 60;
      const fy = WALL_Y + 26 + (i % 2) * 28;
      px(ctx, fx - 3, fy, 6, 6, '#F472B6');
      px(ctx, fx - 1, fy + 2, 2, 2, '#FEF08A');
    }
  } else if (wallpaper === 'emerald_brick') {
    px(ctx, ROOM_X, WALL_Y, ROOM_W, WALL_H, '#065F46');
    for (let row = 0; row < 7; row++) {
      const by = WALL_Y + row * 13;
      const offset = (row % 2) * 16;
      px(ctx, ROOM_X, by + 12, ROOM_W, 1, '#064E3B');
      for (let bx = ROOM_X + offset; bx < ROOM_X + ROOM_W; bx += 32) {
        px(ctx, bx, by, 1, 13, '#064E3B');
        px(ctx, bx + 2, by + 2, 10, 2, '#10B981');
      }
    }
  } else {
    // Classic Stardew cedar wood cabin
    px(ctx, ROOM_X, WALL_Y, ROOM_W, WALL_H, '#A1622B');
    for (let wy = WALL_Y; wy < WALL_Y + WALL_H; wy += 16) {
      px(ctx, ROOM_X, wy, ROOM_W, 2, '#78350F');
      px(ctx, ROOM_X, wy + 2, ROOM_W, 2, '#B47036');
    }
    for (let wx = ROOM_X + 60; wx < ROOM_X + ROOM_W; wx += 96) {
      px(ctx, wx, WALL_Y, 6, WALL_H, '#854D27');
    }
  }

  // Top crown molding & bottom wooden baseboard
  px(ctx, ROOM_X, WALL_Y, ROOM_W, 5, '#451A03');
  px(ctx, ROOM_X, WALL_Y + WALL_H - 6, ROOM_W, 6, '#5C3317');
  px(ctx, ROOM_X, WALL_Y + WALL_H - 2, ROOM_W, 2, '#2A180D');
}

function drawFloor(ctx: CanvasRenderingContext2D, floor: FloorId) {
  if (floor === 'checker_y2k') {
    const size = 24;
    for (let y = FLOOR_Y; y < FLOOR_Y + FLOOR_H; y += size) {
      for (let x = ROOM_X; x < ROOM_X + ROOM_W; x += size) {
        const even = (Math.floor(x / size) + Math.floor(y / size)) % 2 === 0;
        px(ctx, x, y, Math.min(size, ROOM_X + ROOM_W - x), Math.min(size, FLOOR_Y + FLOOR_H - y), even ? '#F1F5F9' : '#1E3A8A');
      }
    }
  } else if (floor === 'emerald_tile') {
    const size = 24;
    px(ctx, ROOM_X, FLOOR_Y, ROOM_W, FLOOR_H, '#A7F3D0');
    for (let y = FLOOR_Y; y < FLOOR_Y + FLOOR_H; y += size) {
      px(ctx, ROOM_X, y, ROOM_W, 2, '#059669');
      for (let x = ROOM_X; x < ROOM_X + ROOM_W; x += size) {
        px(ctx, x, y, 2, Math.min(size, FLOOR_Y + FLOOR_H - y), '#059669');
        px(ctx, x + 4, y + 4, 8, 4, '#ECFDF5');
      }
    }
  } else if (floor === 'warm_carpet') {
    px(ctx, ROOM_X, FLOOR_Y, ROOM_W, FLOOR_H, '#881337');
    px(ctx, ROOM_X + 10, FLOOR_Y + 10, ROOM_W - 20, FLOOR_H - 20, '#9F1239');
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.strokeRect(ROOM_X + 12, FLOOR_Y + 12, ROOM_W - 24, FLOOR_H - 24);
    for (let y = FLOOR_Y + 28; y < FLOOR_Y + FLOOR_H - 20; y += 34) {
      for (let x = ROOM_X + 32; x < ROOM_X + ROOM_W - 24; x += 48) {
        px(ctx, x - 3, y, 6, 4, '#BE123C');
      }
    }
  } else if (floor === 'marble_chrome') {
    px(ctx, ROOM_X, FLOOR_Y, ROOM_W, FLOOR_H, '#F8FAFC');
    for (let y = FLOOR_Y; y < FLOOR_Y + FLOOR_H; y += 34) {
      px(ctx, ROOM_X, y, ROOM_W, 1, '#CBD5E1');
      for (let x = ROOM_X + ((y % 68) === 0 ? 0 : 24); x < ROOM_X + ROOM_W; x += 48) {
        px(ctx, x, y, 1, Math.min(34, FLOOR_Y + FLOOR_H - y), '#CBD5E1');
        px(ctx, x + 8, y + 10, 14, 2, '#BAE6FD');
      }
    }
  } else {
    // Oak plank classic floor
    px(ctx, ROOM_X, FLOOR_Y, ROOM_W, FLOOR_H, '#C68246');
    for (let y = FLOOR_Y; y < FLOOR_Y + FLOOR_H; y += 17) {
      px(ctx, ROOM_X, y, ROOM_W, 2, '#854D27');
      px(ctx, ROOM_X, y + 2, ROOM_W, 2, '#D99B5E');
      const offset = (Math.floor(y / 17) % 2) * 26;
      for (let x = ROOM_X + offset; x < ROOM_X + ROOM_W; x += 52) {
        px(ctx, x, y, 2, 17, '#854D27');
      }
    }
  }
}

export function drawFurnitureItem(
  ctx: CanvasRenderingContext2D,
  item: PlacedFurniture,
  nowMs: number,
  selected: boolean
) {
  const def = FURNITURE_CATALOG[item.itemId];
  if (!def) return;
  const cx = Math.round(item.x);
  const cy = Math.round(item.y);
  const x = Math.round(cx - def.w / 2);
  const y = Math.round(cy - def.h / 2);

  if (item.itemId === 'rug_star') {
    drawOutlinedRect(ctx, x, y, def.w, def.h, '#1E3A8A', '#0F172A');
    px(ctx, x + 5, y + 5, def.w - 10, def.h - 10, '#2563EB');
    px(ctx, x - 3, y + 6, 3, def.h - 12, '#FACC15');
    px(ctx, x + def.w, y + 6, 3, def.h - 12, '#FACC15');
    drawFourPointStar(ctx, cx, cy, 12, '#FACC15', '#FFFBEB');
  } else if (item.itemId === 'rug_crimson') {
    drawOutlinedRect(ctx, x, y, def.w, def.h, '#881337', '#4C0519');
    px(ctx, x + 5, y + 5, def.w - 10, def.h - 10, '#BE123C');
    px(ctx, x + 10, y + 10, def.w - 20, def.h - 20, '#F59E0B');
    px(ctx, x + 13, y + 13, def.w - 26, def.h - 26, '#9F1239');
    px(ctx, x - 3, y + 6, 3, def.h - 12, '#FDE68A');
    px(ctx, x + def.w, y + 6, 3, def.h - 12, '#FDE68A');
  } else if (item.itemId === 'poster_mais_mais') {
    const glow = Math.sin(nowMs / 320) > 0;
    drawOutlinedRect(ctx, x, y, def.w, def.h, '#091632', glow ? '#38BDF8' : '#0066FF');
    px(ctx, x + 3, y + 3, def.w - 6, def.h - 6, '#0F2557');
    drawFourPointStar(ctx, cx, y + 11, 5, '#FACC15');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('OS MAIS', cx, y + 22);
    ctx.fillStyle = '#38BDF8';
    ctx.fillText('MAIS ★', cx, y + 30);
  } else if (item.itemId === 'window_valley') {
    const { phase } = getDayCycleInfo(nowMs);
    const skyCol =
      phase === 'night' ? '#0B1736' : phase === 'sunset' ? '#F97316' : '#38BDF8';
    drawOutlinedRect(ctx, x, y, def.w, def.h, '#78350F', '#2A180D');
    px(ctx, x + 5, y + 5, def.w - 10, def.h - 10, skyCol);
    if (phase === 'night') {
      px(ctx, x + 12, y + 10, 2, 2, '#FEF08A');
      px(ctx, x + 28, y + 15, 2, 2, '#FFFFFF');
    } else {
      px(ctx, x + 10, y + 10, 12, 5, '#FFFFFF');
      px(ctx, x + 22, y + 16, 10, 4, '#FFFFFF');
    }
    // Cross muntins + cozy curtains
    px(ctx, cx - 1, y + 4, 2, def.h - 8, '#78350F');
    px(ctx, x + 4, cy - 1, def.w - 8, 2, '#78350F');
    px(ctx, x + 3, y + 4, 6, def.h - 9, '#DC2626');
    px(ctx, x + def.w - 9, y + 4, 6, def.h - 9, '#DC2626');
  } else if (item.itemId === 'retro_clock') {
    drawOutlinedRect(ctx, x, y, def.w, def.h, '#78350F', '#2A180D');
    px(ctx, x + 4, y + 4, def.w - 8, 14, '#FFFBEB');
    px(ctx, cx - 1, y + 7, 2, 5, '#0F172A');
    px(ctx, cx, y + 10, 4, 2, '#0F172A');
    const swing = Math.round(Math.sin(nowMs / 240) * 4);
    px(ctx, cx - 1 + swing, y + 20, 2, 9, '#FACC15');
    px(ctx, cx - 2 + swing, y + 28, 4, 4, '#F59E0B');
  } else if (item.itemId === 'trophy_shelf') {
    drawOutlinedRect(ctx, x, y + 18, def.w, 6, '#92400E', '#451A03');
    // Trophy 1
    px(ctx, x + 7, y + 5, 8, 8, '#FACC15');
    px(ctx, x + 9, y + 13, 4, 5, '#B45309');
    // Blue Y2K Star
    drawFourPointStar(ctx, cx, y + 10, 6, '#38BDF8', '#FFFFFF');
    // Trophy 2
    px(ctx, x + def.w - 15, y + 6, 8, 7, '#FDE047');
    px(ctx, x + def.w - 13, y + 13, 4, 5, '#B45309');
  } else if (item.itemId === 'cozy_bed') {
    px(ctx, x + 2, y + def.h - 3, def.w - 4, 6, 'rgba(15, 23, 42, 0.25)');
    drawOutlinedRect(ctx, x, y, def.w, def.h, '#78350F', '#2A180D');
    // Headboard & Mattress
    px(ctx, x + 3, y + 3, def.w - 6, 10, '#92400E');
    px(ctx, x + 4, y + 12, def.w - 8, def.h - 18, '#F8FAFC');
    // Fluffy Pillow
    drawOutlinedRect(ctx, x + 10, y + 13, def.w - 20, 10, '#FFFBEB', '#CBD5E1');
    // Cozy Blue Blanket
    px(ctx, x + 4, y + 26, def.w - 8, def.h - 32, '#2563EB');
    px(ctx, x + 4, y + 26, def.w - 8, 5, '#60A5FA');
  } else if (item.itemId === 'fireplace') {
    drawOutlinedRect(ctx, x, y, def.w, def.h, '#64748B', '#1E293B');
    px(ctx, x + 4, y + 4, def.w - 8, 8, '#94A3B8');
    // Hearth mantle
    drawOutlinedRect(ctx, x - 3, y + 14, def.w + 6, 6, '#78350F', '#2A180D');
    // Firebox + Animated Pixel Flames
    px(ctx, x + 9, y + 24, def.w - 18, def.h - 26, '#1E1B18');
    const flicker = Math.sin(nowMs / 110) * 3;
    px(ctx, cx - 10, y + 40, 20, 12, '#DC2626');
    px(ctx, cx - 7, y + 34 + flicker * 0.4, 14, 15, '#F97316');
    px(ctx, cx - 4, y + 38 - flicker * 0.3, 8, 10, '#FEF08A');
  } else if (item.itemId === 'arcade_cabinet') {
    px(ctx, x + 2, y + def.h - 2, def.w - 4, 5, 'rgba(15, 23, 42, 0.28)');
    drawOutlinedRect(ctx, x, y, def.w, def.h, '#1E3A8A', '#0F172A');
    // Marquee
    px(ctx, x + 3, y + 3, def.w - 6, 8, '#38BDF8');
    // Animated CRT Screen
    px(ctx, x + 4, y + 14, def.w - 8, 18, '#020617');
    const barX = x + 6 + Math.floor(((nowMs / 90) % 16));
    px(ctx, barX, y + 22, 6, 4, '#4ADE80');
    px(ctx, x + 12, y + 17, 4, 4, '#FACC15');
    // Control deck + joystick
    px(ctx, x + 2, y + 34, def.w - 4, 6, '#2563EB');
    px(ctx, x + 8, y + 31, 3, 5, '#EF4444');
    px(ctx, x + 20, y + 35, 3, 2, '#FACC15');
    px(ctx, x + 25, y + 35, 3, 2, '#4ADE80');
  } else if (item.itemId === 'tv_retro') {
    // Stand
    drawOutlinedRect(ctx, x + 4, y + 26, def.w - 8, 18, '#78350F', '#2A180D');
    // TV Box
    drawOutlinedRect(ctx, x, y + 4, def.w, 26, '#475569', '#0F172A');
    const pulseScreen = Math.sin(nowMs / 180) > 0;
    px(ctx, x + 4, y + 8, def.w - 14, 18, pulseScreen ? '#0284C7' : '#0369A1');
    px(ctx, x + 7, y + 11, 8, 3, '#BAE6FD');
    // Dials & Antenna
    px(ctx, x + def.w - 7, y + 10, 3, 3, '#CBD5E1');
    px(ctx, x + def.w - 7, y + 16, 3, 3, '#FACC15');
    px(ctx, cx - 5, y, 2, 5, '#94A3B8');
    px(ctx, cx + 4, y, 2, 5, '#94A3B8');
  } else if (item.itemId === 'sofa_blue') {
    px(ctx, x + 2, y + def.h - 2, def.w - 4, 5, 'rgba(15, 23, 42, 0.25)');
    drawOutlinedRect(ctx, x, y, def.w, def.h, '#1E40AF', '#0F172A');
    px(ctx, x + 4, y + 4, def.w - 8, 12, '#2563EB');
    px(ctx, x + 8, y + 14, def.w - 16, 15, '#3B82F6');
    // Pillows
    px(ctx, x + 10, y + 8, 10, 8, '#FACC15');
    px(ctx, x + def.w - 20, y + 8, 10, 8, '#38BDF8');
  } else if (item.itemId === 'wood_table') {
    px(ctx, x + 2, y + def.h - 3, def.w - 4, 5, 'rgba(15, 23, 42, 0.25)');
    px(ctx, x + 6, y + 20, 5, 15, '#78350F');
    px(ctx, x + def.w - 11, y + 20, 5, 15, '#78350F');
    drawOutlinedRect(ctx, x, y + 6, def.w, 16, '#B45309', '#451A03');
    px(ctx, x + 8, y + 8, def.w - 16, 10, '#FFFBEB');
    // Teapot + mug
    px(ctx, x + 14, y + 4, 8, 7, '#0284C7');
    px(ctx, x + 26, y + 6, 5, 5, '#EF4444');
  } else if (item.itemId === 'potted_plant') {
    px(ctx, x + 3, y + def.h - 2, def.w - 6, 4, 'rgba(15, 23, 42, 0.25)');
    drawOutlinedRect(ctx, x + 5, y + 20, def.w - 10, 14, '#B45309', '#451A03');
    px(ctx, x + 3, y + 18, def.w - 6, 4, '#D97706');
    px(ctx, cx - 1, y + 8, 2, 12, '#15803D');
    px(ctx, cx - 8, y + 11, 7, 4, '#22C55E');
    px(ctx, cx + 1, y + 11, 7, 4, '#22C55E');
    // Sunflower bloom
    px(ctx, cx - 5, y + 1, 10, 10, '#FACC15');
    px(ctx, cx - 2, y + 4, 4, 4, '#78350F');
  } else if (item.itemId === 'boombox_y2k') {
    px(ctx, x + 2, y + def.h - 2, def.w - 4, 4, 'rgba(15, 23, 42, 0.25)');
    px(ctx, x + 8, y, def.w - 16, 4, '#64748B');
    drawOutlinedRect(ctx, x, y + 4, def.w, def.h - 6, '#CBD5E1', '#334155');
    const beat = Math.sin(nowMs / 130) > 0;
    px(ctx, x + 3, y + 8, 9, 9, '#0F172A');
    px(ctx, x + 5, y + 10, 5, 5, beat ? '#38BDF8' : '#0066FF');
    px(ctx, x + def.w - 12, y + 8, 9, 9, '#0F172A');
    px(ctx, x + def.w - 10, y + 10, 5, 5, beat ? '#38BDF8' : '#0066FF');
    px(ctx, cx - 4, y + 9, 8, 5, '#1E293B');
    // Floating music note
    const noteY = y - 6 - Math.round((nowMs / 160) % 8);
    px(ctx, cx + 4, noteY, 2, 6, '#38BDF8');
    px(ctx, cx + 2, noteY + 4, 4, 3, '#38BDF8');
  }

  if (selected) {
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 3, y - 3, def.w + 6, def.h + 6);
  }
}

export function renderHouseInterior(ctx: CanvasRenderingContext2D, input: HouseRenderInput) {
  ctx.imageSmoothingEnabled = false;

  // Outer cabin darkness frame
  px(ctx, 0, 0, WORLD_W, WORLD_H, '#1E1108');
  drawOutlinedRect(ctx, ROOM_X - 8, WALL_Y - 8, ROOM_W + 16, WALL_H + FLOOR_H + 16, '#451A03', '#0F0703');

  drawWallpaper(ctx, input.interior.wallpaper, input.nowMs);
  drawFloor(ctx, input.interior.floor);

  // Subtle placement grid in Decorate Mode
  if (input.decorateMode) {
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.22)';
    ctx.lineWidth = 1;
    for (let gx = ROOM_X + 24; gx < ROOM_X + ROOM_W; gx += 24) {
      ctx.beginPath();
      ctx.moveTo(gx, WALL_Y);
      ctx.lineTo(gx, FLOOR_Y + FLOOR_H);
      ctx.stroke();
    }
    for (let gy = WALL_Y + 24; gy < FLOOR_Y + FLOOR_H; gy += 24) {
      ctx.beginPath();
      ctx.moveTo(ROOM_X, gy);
      ctx.lineTo(ROOM_X + ROOM_W, gy);
      ctx.stroke();
    }
    // Highlight wall/floor split line
    px(ctx, ROOM_X, FLOOR_Y - 1, ROOM_W, 2, 'rgba(56, 189, 248, 0.55)');
  }

  // Exit Doormat at bottom center
  drawOutlinedRect(
    ctx,
    HOUSE_DOOR_RECT.x,
    HOUSE_DOOR_RECT.y,
    HOUSE_DOOR_RECT.w,
    HOUSE_DOOR_RECT.h,
    '#B45309',
    '#451A03'
  );
  px(ctx, HOUSE_DOOR_RECT.x + 5, HOUSE_DOOR_RECT.y + 4, HOUSE_DOOR_RECT.w - 10, HOUSE_DOOR_RECT.h - 8, '#D97706');
  ctx.fillStyle = '#FFFBEB';
  ctx.font = 'bold 9px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SAÍDA ↓', HOUSE_DOOR_RECT.cx, HOUSE_DOOR_RECT.cy + 3);

  // Layer 1: Wall items + Rugs (always underneath characters)
  const wallAndRugs = input.interior.placed.filter((p) => {
    const zone = FURNITURE_CATALOG[p.itemId]?.zone;
    return zone === 'wall' || zone === 'rug';
  });
  wallAndRugs.forEach((p) => {
    drawFurnitureItem(ctx, p, input.nowMs, input.selectedPlacedId === p.id);
  });

  // Layer 2: Floor furniture & Farmers sorted by bottom Y for natural 2.5D depth
  const floorItems = input.interior.placed.filter(
    (p) => FURNITURE_CATALOG[p.itemId]?.zone === 'floor'
  );
  type RenderSprite =
    | { sortY: number; kind: 'furniture'; item: PlacedFurniture }
    | { sortY: number; kind: 'remote'; remote: RemoteFarmerRenderState }
    | { sortY: number; kind: 'local'; farmer: FarmerRenderState };

  const sprites: RenderSprite[] = [];
  floorItems.forEach((item) => {
    const h = FURNITURE_CATALOG[item.itemId]?.h || 32;
    sprites.push({ sortY: item.y + h / 2, kind: 'furniture', item });
  });
  input.remotePlayers.forEach((remote) => {
    sprites.push({ sortY: remote.y + 12, kind: 'remote', remote });
  });
  sprites.push({ sortY: input.farmer.y + 12, kind: 'local', farmer: input.farmer });
  sprites.sort((a, b) => a.sortY - b.sortY);

  sprites.forEach((s) => {
    if (s.kind === 'furniture') {
      drawFurnitureItem(ctx, s.item, input.nowMs, input.selectedPlacedId === s.item.id);
    } else if (s.kind === 'remote') {
      drawRemoteFarmer(ctx, s.remote, input.selectedRemoteUid === s.remote.uid, input.nowMs);
    } else {
      drawFarmer(ctx, s.farmer, input.nowMs);
    }
  });

  // Ghost preview when placing an item in Decorate Mode
  if (input.decorateMode && input.placingItemId && input.hoverWorldPos) {
    const def = FURNITURE_CATALOG[input.placingItemId];
    if (def) {
      const gx = Math.max(92, Math.min(548, Math.round(input.hoverWorldPos.x / 12) * 12));
      const gy =
        def.zone === 'wall'
          ? Math.max(76, Math.min(112, Math.round(input.hoverWorldPos.y / 12) * 12))
          : Math.max(152, Math.min(316, Math.round(input.hoverWorldPos.y / 12) * 12));
      ctx.save();
      ctx.globalAlpha = 0.65;
      drawFurnitureItem(ctx, { id: 'ghost', itemId: input.placingItemId, x: gx, y: gy }, input.nowMs, true);
      ctx.restore();
    }
  }

  // Room nameplate banner on top wood frame
  ctx.fillStyle = '#FEF08A';
  ctx.font = 'bold 10px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Interior · ${input.farmName}`, WORLD_W / 2, 24);

  drawParticlesAndPopups(ctx, input.particles, input.popups, input.nowMs);
}
