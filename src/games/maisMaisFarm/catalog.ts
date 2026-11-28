import {
  AnimalType,
  BuildingType,
  CropId,
  FarmProfileDoc,
  FarmStats,
  FloorId,
  FurnitureId,
  HouseInteriorState,
  WallpaperId,
} from './types';

export interface CropDefinition {
  id: CropId;
  name: string;
  growSeconds: number;
  seedCost: number;
  sellPrice: number;
  xpReward: number;
  unlockLevel: number;
  colorPrimary: string;
  colorAccent: string;
  description: string;
}

export const CROP_CATALOG: Record<CropId, CropDefinition> = {
  wheat: {
    id: 'wheat',
    name: 'Trigo Dourado',
    growSeconds: 18,
    seedCost: 8,
    sellPrice: 22,
    xpReward: 12,
    unlockLevel: 1,
    colorPrimary: '#F59E0B',
    colorAccent: '#FDE68A',
    description: 'Cresce rápido e garante giro constante de ++COINS.',
  },
  corn: {
    id: 'corn',
    name: 'Milho Solar',
    growSeconds: 28,
    seedCost: 14,
    sellPrice: 36,
    xpReward: 18,
    unlockLevel: 1,
    colorPrimary: '#EAB308',
    colorAccent: '#22C55E',
    description: 'Espigas doces com ótimo rendimento para iniciantes.',
  },
  strawberry: {
    id: 'strawberry',
    name: 'Morango Y2K',
    growSeconds: 42,
    seedCost: 24,
    sellPrice: 64,
    xpReward: 28,
    unlockLevel: 2,
    colorPrimary: '#EF4444',
    colorAccent: '#FCA5A5',
    description: 'Fruta premiada muito procurada no mercado do clube.',
  },
  blueberry: {
    id: 'blueberry',
    name: 'Mirtilo Elétrico',
    growSeconds: 56,
    seedCost: 34,
    sellPrice: 92,
    xpReward: 38,
    unlockLevel: 3,
    colorPrimary: '#0066FF',
    colorAccent: '#93C5FD',
    description: 'Bagas azul-elétricas energizadas com alto XP.',
  },
  pumpkin: {
    id: 'pumpkin',
    name: 'Abóbora Real',
    growSeconds: 72,
    seedCost: 48,
    sellPrice: 132,
    xpReward: 52,
    unlockLevel: 4,
    colorPrimary: '#EA580C',
    colorAccent: '#FDBA74',
    description: 'Colheita robusta de alto valor comercial.',
  },
  starfruit: {
    id: 'starfruit',
    name: 'Fruta-Estrela',
    growSeconds: 95,
    seedCost: 75,
    sellPrice: 220,
    xpReward: 85,
    unlockLevel: 5,
    colorPrimary: '#38BDF8',
    colorAccent: '#E0F2FE',
    description: 'Relíquia luminosa oficial do clube OS MAIS MAIS.',
  },
};

export interface AnimalDefinition {
  type: AnimalType;
  name: string;
  cost: number;
  produceSeconds: number;
  productKey: string;
  productName: string;
  sellPrice: number;
  xpReward: number;
  unlockLevel: number;
  description: string;
}

export const ANIMAL_CATALOG: Record<AnimalType, AnimalDefinition> = {
  chicken: {
    type: 'chicken',
    name: 'Galinha Caipira',
    cost: 90,
    produceSeconds: 26,
    productKey: 'prod_egg',
    productName: 'Ovo Caipira',
    sellPrice: 26,
    xpReward: 15,
    unlockLevel: 1,
    description: 'Bota ovos frescos rapidamente no cercado.',
  },
  cow: {
    type: 'cow',
    name: 'Vaca Leiteira',
    cost: 220,
    produceSeconds: 42,
    productKey: 'prod_milk',
    productName: 'Leite Fresco',
    sellPrice: 54,
    xpReward: 30,
    unlockLevel: 2,
    description: 'Produz garrafas de leite muito valorizadas.',
  },
  sheep: {
    type: 'sheep',
    name: 'Ovelha Prata',
    cost: 340,
    produceSeconds: 56,
    productKey: 'prod_wool',
    productName: 'Lã Prateada',
    sellPrice: 82,
    xpReward: 44,
    unlockLevel: 3,
    description: 'Fios macios prateados exclusivos do clube.',
  },
};

export interface BuildingDefinition {
  type: BuildingType;
  name: string;
  cost: number;
  unlockLevel: number;
  bonusText: string;
  description: string;
}

export const BUILDING_CATALOG: Record<BuildingType, BuildingDefinition> = {
  barn: {
    type: 'barn',
    name: 'Celeiro Cromado',
    cost: 160,
    unlockLevel: 1,
    bonusText: '+20% ++COINS nas vendas',
    description: 'Armazena sua produção e aumenta o lucro de colheitas e produtos.',
  },
  windmill: {
    type: 'windmill',
    name: 'Moinho Azul',
    cost: 240,
    unlockLevel: 2,
    bonusText: '-20% tempo de cultivo',
    description: 'Acelera o crescimento de todas as plantações da fazenda.',
  },
  well: {
    type: 'well',
    name: 'Poço Artesiano',
    cost: 190,
    unlockLevel: 1,
    bonusText: '+8 XP extra ao regar',
    description: 'Água pura mineral que fortalece o solo e gera XP bônus.',
  },
  shield: {
    type: 'shield',
    name: 'Torre Anti-Furto',
    cost: 320,
    unlockLevel: 2,
    bonusText: 'Protege contra furtos',
    description: 'Sistema Y2K que bloqueia 75% das tentativas de furto de rivais.',
  },
};

export interface FarmMissionDef {
  id: string;
  title: string;
  description: string;
  target: number;
  statKey: keyof FarmStats;
  rewardCoins: number;
  rewardXp: number;
}

export const FARM_MISSIONS: FarmMissionDef[] = [
  {
    id: 'm_plant_5',
    title: 'Primeiras Sementes',
    description: 'Plante 5 sementes em seus canteiros.',
    target: 5,
    statKey: 'planted',
    rewardCoins: 45,
    rewardXp: 40,
  },
  {
    id: 'm_water_6',
    title: 'Guardião da Água',
    description: 'Regue 6 plantações para acelerar o cultivo.',
    target: 6,
    statKey: 'watered',
    rewardCoins: 55,
    rewardXp: 50,
  },
  {
    id: 'm_harvest_10',
    title: 'Colheita Abundante',
    description: 'Colha 10 plantações maduras.',
    target: 10,
    statKey: 'harvested',
    rewardCoins: 95,
    rewardXp: 85,
  },
  {
    id: 'm_animals_5',
    title: 'Amigo dos Animais',
    description: 'Colete 5 produções de seus animais.',
    target: 5,
    statKey: 'animalsCollected',
    rewardCoins: 110,
    rewardXp: 90,
  },
  {
    id: 'm_visit_2',
    title: 'Vizinho Curioso',
    description: 'Visite 2 fazendas de membros do clube.',
    target: 2,
    statKey: 'visitsDone',
    rewardCoins: 80,
    rewardXp: 70,
  },
  {
    id: 'm_alliance_1',
    title: 'Aliança Estratégica',
    description: 'Forme 1 aliança ativa com outro fazendeiro.',
    target: 1,
    statKey: 'alliancesCount',
    rewardCoins: 150,
    rewardXp: 120,
  },
];

export function xpNeededForLevel(level: number): number {
  return Math.max(100, level * 110);
}

export function computeLevelState(totalXp: number): {
  level: number;
  xpIntoLevel: number;
  xpForNext: number;
  progressPct: number;
} {
  let lvl = 1;
  let remaining = Math.max(0, totalXp);
  while (remaining >= xpNeededForLevel(lvl) && lvl < 500) {
    remaining -= xpNeededForLevel(lvl);
    lvl += 1;
  }
  const xpForNext = xpNeededForLevel(lvl);
  return {
    level: lvl,
    xpIntoLevel: remaining,
    xpForNext,
    progressPct: Math.min(100, Math.round((remaining / xpForNext) * 100)),
  };
}

export function getPlotProgress(
  plantedAtMs: number,
  cropId: CropId,
  watered: boolean,
  fertilized: boolean,
  hasWindmill: boolean,
  nowMs: number
): { progress: number; stage: 0 | 1 | 2 | 3; ready: boolean; remainingSec: number } {
  const def = CROP_CATALOG[cropId];
  let multiplier = 1;
  if (watered) multiplier *= 0.72;
  if (fertilized) multiplier *= 0.75;
  if (hasWindmill) multiplier *= 0.8;

  const durationMs = Math.max(5000, def.growSeconds * 1000 * multiplier);
  const elapsed = Math.max(0, nowMs - plantedAtMs);
  const progress = Math.min(1, elapsed / durationMs);
  const remainingSec = Math.max(0, Math.ceil((durationMs - elapsed) / 1000));

  let stage: 0 | 1 | 2 | 3 = 0;
  if (progress >= 1) stage = 3;
  else if (progress >= 0.6) stage = 2;
  else if (progress >= 0.25) stage = 1;

  return {
    progress,
    stage,
    ready: progress >= 1,
    remainingSec,
  };
}

export function createStarterFarmProfile(user: {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
}): Omit<FarmProfileDoc, 'createdAt' | 'updatedAt'> {
  const now = Date.now();
  const plots = Array.from({ length: 12 }, (_, idx) => ({
    id: idx,
    cropId: (idx < 3 ? 'wheat' : null) as CropId | null,
    plantedAtMs: idx < 3 ? now - 16000 : 0,
    watered: idx < 3,
    fertilized: false,
    stolen: false,
  }));

  return {
    uid: user.uid,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    farmName: `Fazenda de ${user.displayName.split(' ')[0]}`.slice(0, 40),
    coins: 160,
    xp: 25,
    level: 1,
    plots,
    animals: [
      {
        id: 'a_starter_1',
        type: 'chicken',
        name: 'Pipoca',
        x: 470,
        y: 235,
        lastCollectedMs: now - 20000,
      },
    ],
    buildings: [],
    inventory: {
      seed_wheat: 6,
      seed_corn: 2,
      fertilizer: 2,
    },
    missions: {},
    stats: {
      harvested: 0,
      watered: 0,
      planted: 0,
      animalsCollected: 0,
      visitsDone: 0,
      theftsDone: 0,
      alliancesCount: 0,
    },
    houseInterior: createDefaultHouseInterior(),
  };
}

export interface WallpaperDefinition {
  id: WallpaperId;
  name: string;
  cost: number;
  isFreeTag?: boolean;
  previewBg: string;
  previewAccent: string;
  description: string;
}

export const WALLPAPER_CATALOG: Record<WallpaperId, WallpaperDefinition> = {
  wood_cabin: {
    id: 'wood_cabin',
    name: 'Cabana de Madeira',
    cost: 0,
    previewBg: '#9A5B2A',
    previewAccent: '#D99B52',
    description: 'Tábuas rústicas clássicas estilo Stardew.',
  },
  os_mais_mais_tag: {
    id: 'os_mais_mais_tag',
    name: 'Mural Graffiti "OS MAIS MAIS"',
    cost: 0,
    isFreeTag: true,
    previewBg: '#0B1D42',
    previewAccent: '#38BDF8',
    description: 'Arte exclusiva de parede com a tag neon cromada "OS MAIS MAIS", coroa e estrelas Y2K. Grátis para todo membro!',
  },
  sky_clouds: {
    id: 'sky_clouds',
    name: 'Céu de Nuvens',
    cost: 45,
    previewBg: '#60A5FA',
    previewAccent: '#F8FAFC',
    description: 'Papel azul-celeste com nuvens macias de verão.',
  },
  starry_y2k: {
    id: 'starry_y2k',
    name: 'Noite Estrelada Y2K',
    cost: 75,
    previewBg: '#1E1B4B',
    previewAccent: '#FDE047',
    description: 'Azul profundo com constelações douradas brilhantes.',
  },
  sakura_pastel: {
    id: 'sakura_pastel',
    name: 'Floral Primavera',
    cost: 65,
    previewBg: '#FBCFE8',
    previewAccent: '#F43F5E',
    description: 'Tom pastel delicado com flores de cerejeira.',
  },
  emerald_brick: {
    id: 'emerald_brick',
    name: 'Tijolo Esmeralda',
    cost: 90,
    previewBg: '#065F46',
    previewAccent: '#34D399',
    description: 'Tijolinhos envernizados em verde esmeralda luxo.',
  },
};

export interface FloorDefinition {
  id: FloorId;
  name: string;
  cost: number;
  previewBg: string;
  previewAccent: string;
  description: string;
}

export const FLOOR_CATALOG: Record<FloorId, FloorDefinition> = {
  oak_plank: {
    id: 'oak_plank',
    name: 'Tábua de Carvalho',
    cost: 0,
    previewBg: '#C07A42',
    previewAccent: '#8B4A1E',
    description: 'Assoalho clássico de madeira quente.',
  },
  checker_y2k: {
    id: 'checker_y2k',
    name: 'Quadriculado Retrô',
    cost: 55,
    previewBg: '#E2E8F0',
    previewAccent: '#1E3A8A',
    description: 'Piso xadrez creme e azul-marinho super estiloso.',
  },
  emerald_tile: {
    id: 'emerald_tile',
    name: 'Azulejo Esmeralda',
    cost: 70,
    previewBg: '#D1FAE5',
    previewAccent: '#059669',
    description: 'Cerâmica fresca com detalhes esmeralda.',
  },
  warm_carpet: {
    id: 'warm_carpet',
    name: 'Carpete Bordô Real',
    cost: 85,
    previewBg: '#881337',
    previewAccent: '#F59E0B',
    description: 'Carpete macio com acabamento dourado.',
  },
  marble_chrome: {
    id: 'marble_chrome',
    name: 'Mármore Cromado',
    cost: 120,
    previewBg: '#F1F5F9',
    previewAccent: '#38BDF8',
    description: 'Piso claro de alto padrão com reflexo azulado.',
  },
};

export type FurniturePlacementZone = 'wall' | 'floor' | 'rug';

export interface FurnitureDefinition {
  id: FurnitureId;
  name: string;
  cost: number;
  isFreeTag?: boolean;
  zone: FurniturePlacementZone;
  w: number;
  h: number;
  color: string;
  description: string;
}

export const FURNITURE_CATALOG: Record<FurnitureId, FurnitureDefinition> = {
  poster_mais_mais: {
    id: 'poster_mais_mais',
    name: 'Quadro Neon "OS MAIS MAIS"',
    cost: 0,
    isFreeTag: true,
    zone: 'wall',
    w: 58,
    h: 34,
    color: '#0066FF',
    description: 'Placa luminosa exclusiva com a tag OS MAIS MAIS. Grátis na loja!',
  },
  window_valley: {
    id: 'window_valley',
    name: 'Janela do Vale',
    cost: 40,
    zone: 'wall',
    w: 44,
    h: 38,
    color: '#38BDF8',
    description: 'Mostra o céu do vale ao vivo (dia, pôr do sol ou noite).',
  },
  retro_clock: {
    id: 'retro_clock',
    name: 'Relógio Cuco',
    cost: 50,
    zone: 'wall',
    w: 24,
    h: 34,
    color: '#B45309',
    description: 'Relógio artesanal de parede com pêndulo animado.',
  },
  trophy_shelf: {
    id: 'trophy_shelf',
    name: 'Estante de Troféus',
    cost: 85,
    zone: 'wall',
    w: 46,
    h: 28,
    color: '#FACC15',
    description: 'Prateleira com taças douradas e estrela do clube.',
  },
  cozy_bed: {
    id: 'cozy_bed',
    name: 'Cama Aconchegante',
    cost: 75,
    zone: 'floor',
    w: 52,
    h: 56,
    color: '#2563EB',
    description: 'Cama de madeira maciça com edredom azul e travesseiro.',
  },
  fireplace: {
    id: 'fireplace',
    name: 'Lareira Quentinha',
    cost: 110,
    zone: 'floor',
    w: 52,
    h: 58,
    color: '#DC2626',
    description: 'Fogo crepitante em pixel art que aquece toda a casa.',
  },
  arcade_cabinet: {
    id: 'arcade_cabinet',
    name: 'Fliperama ++ARCADE',
    cost: 145,
    zone: 'floor',
    w: 36,
    h: 56,
    color: '#3B82F6',
    description: 'Máquina arcade Y2K com tela animada!',
  },
  tv_retro: {
    id: 'tv_retro',
    name: 'TV Tubo & Console',
    cost: 95,
    zone: 'floor',
    w: 46,
    h: 44,
    color: '#64748B',
    description: 'Televisão clássica dos anos 2000 com videogame ligado.',
  },
  sofa_blue: {
    id: 'sofa_blue',
    name: 'Sofá do Clube',
    cost: 80,
    zone: 'floor',
    w: 64,
    h: 36,
    color: '#1D4ED8',
    description: 'Sofá confortável azul-elétrico para receber visitas.',
  },
  wood_table: {
    id: 'wood_table',
    name: 'Mesa de Café',
    cost: 45,
    zone: 'floor',
    w: 46,
    h: 36,
    color: '#92400E',
    description: 'Mesa rústica servida com bule e caneca fumegante.',
  },
  potted_plant: {
    id: 'potted_plant',
    name: 'Vaso Girassol',
    cost: 30,
    zone: 'floor',
    w: 26,
    h: 36,
    color: '#16A34A',
    description: 'Planta vibrante para dar vida ao cantinho da casa.',
  },
  boombox_y2k: {
    id: 'boombox_y2k',
    name: 'Boombox Cromado',
    cost: 90,
    zone: 'floor',
    w: 36,
    h: 28,
    color: '#94A3B8',
    description: 'Som retrô prateado com notas musicais flutuantes.',
  },
  rug_star: {
    id: 'rug_star',
    name: 'Tapete Estrela Y2K',
    cost: 60,
    zone: 'rug',
    w: 96,
    h: 58,
    color: '#0066FF',
    description: 'Tapete azul com estrela brilhante no centro.',
  },
  rug_crimson: {
    id: 'rug_crimson',
    name: 'Tapete Persa Bordô',
    cost: 45,
    zone: 'rug',
    w: 96,
    h: 58,
    color: '#9F1239',
    description: 'Tapete clássico de fazenda com bordas douradas.',
  },
};

export function createDefaultHouseInterior(): HouseInteriorState {
  return {
    wallpaper: 'wood_cabin',
    floor: 'oak_plank',
    ownedWallpapers: ['wood_cabin'],
    ownedFloors: ['oak_plank'],
    ownedFurniture: {
      cozy_bed: 1,
      window_valley: 1,
      wood_table: 1,
      rug_crimson: 1,
    },
    placed: [
      { id: 'f_init_window', itemId: 'window_valley', x: 250, y: 84 },
      { id: 'f_init_rug', itemId: 'rug_crimson', x: 320, y: 245 },
      { id: 'f_init_bed', itemId: 'cozy_bed', x: 112, y: 175 },
      { id: 'f_init_table', itemId: 'wood_table', x: 320, y: 242 },
    ],
  };
}

export function normalizeHouseInterior(raw?: HouseInteriorState): HouseInteriorState {
  if (!raw) return createDefaultHouseInterior();
  return {
    wallpaper: WALLPAPER_CATALOG[raw.wallpaper] ? raw.wallpaper : 'wood_cabin',
    floor: FLOOR_CATALOG[raw.floor] ? raw.floor : 'oak_plank',
    ownedWallpapers: Array.isArray(raw.ownedWallpapers) && raw.ownedWallpapers.length > 0
      ? raw.ownedWallpapers
      : ['wood_cabin'],
    ownedFloors: Array.isArray(raw.ownedFloors) && raw.ownedFloors.length > 0
      ? raw.ownedFloors
      : ['oak_plank'],
    ownedFurniture: raw.ownedFurniture && typeof raw.ownedFurniture === 'object' ? raw.ownedFurniture : {},
    placed: Array.isArray(raw.placed) ? raw.placed : [],
  };
}
