import { Timestamp } from 'firebase/firestore';

export type CropId =
  | 'wheat'
  | 'corn'
  | 'strawberry'
  | 'blueberry'
  | 'pumpkin'
  | 'starfruit';

export type AnimalType = 'chicken' | 'cow' | 'sheep';

export type BuildingType = 'barn' | 'windmill' | 'well' | 'shield';

export type ToolType = 'hand' | 'water' | 'seed' | 'fertilizer';

export type FarmScene = 'exterior' | 'house';

export type WallpaperId =
  | 'wood_cabin'
  | 'os_mais_mais_tag'
  | 'sky_clouds'
  | 'starry_y2k'
  | 'sakura_pastel'
  | 'emerald_brick';

export type FloorId =
  | 'oak_plank'
  | 'checker_y2k'
  | 'emerald_tile'
  | 'warm_carpet'
  | 'marble_chrome';

export type FurnitureId =
  | 'poster_mais_mais'
  | 'window_valley'
  | 'retro_clock'
  | 'trophy_shelf'
  | 'cozy_bed'
  | 'fireplace'
  | 'arcade_cabinet'
  | 'tv_retro'
  | 'sofa_blue'
  | 'wood_table'
  | 'potted_plant'
  | 'boombox_y2k'
  | 'rug_star'
  | 'rug_crimson';

export interface PlacedFurniture {
  id: string;
  itemId: FurnitureId;
  x: number;
  y: number;
}

export interface HouseInteriorState {
  wallpaper: WallpaperId;
  floor: FloorId;
  ownedWallpapers: WallpaperId[];
  ownedFloors: FloorId[];
  ownedFurniture: Record<string, number>;
  placed: PlacedFurniture[];
}

export interface FarmPlot {
  id: number;
  cropId: CropId | null;
  plantedAtMs: number;
  watered: boolean;
  fertilized: boolean;
  stolen?: boolean;
}

export interface FarmAnimal {
  id: string;
  type: AnimalType;
  name: string;
  x: number;
  y: number;
  lastCollectedMs: number;
}

export interface FarmBuilding {
  id: string;
  type: BuildingType;
  level: number;
}

export type FarmInventory = Record<string, number>;

export type FarmMissionsState = Record<string, boolean>;

export interface FarmStats {
  harvested: number;
  watered: number;
  planted: number;
  animalsCollected: number;
  visitsDone: number;
  theftsDone: number;
  alliancesCount: number;
}

export interface FarmProfileDoc {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  farmName: string;
  coins: number;
  xp: number;
  level: number;
  plots: FarmPlot[];
  animals: FarmAnimal[];
  buildings: FarmBuilding[];
  inventory: FarmInventory;
  missions: FarmMissionsState;
  stats: FarmStats;
  houseInterior?: HouseInteriorState;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FarmAllianceDoc {
  id: string;
  users: [string, string];
  requesterId: string;
  recipientId: string;
  status: 'pending' | 'active';
  bonusPct: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type FarmEmoteType = '' | 'wave' | 'heart' | 'star' | 'clap' | 'gift' | 'water';

export interface FarmEventDoc {
  id: string;
  targetUid: string;
  actorUid: string;
  actorName: string;
  actorAvatarUrl: string;
  type: 'visit' | 'water_help' | 'theft' | 'gift' | 'compliment';
  coinsDelta: number;
  plotIndex: number;
  cropName: string;
  applied: boolean;
  createdAt?: Timestamp;
}

export interface FarmPresenceDoc {
  uid: string;
  farmHostUid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  x: number;
  y: number;
  tx?: number;
  ty?: number;
  vx?: number;
  vy?: number;
  scene?: FarmScene;
  facing: 'left' | 'right';
  moving: boolean;
  emote: FarmEmoteType;
  emoteAtMs: number;
  lastMessage: string;
  lastMessageAtMs: number;
  updatedAt?: Timestamp;
}

export interface FarmChatMessageDoc {
  id: string;
  farmHostUid: string;
  senderUid: string;
  senderName: string;
  senderAvatarUrl: string;
  text: string;
  kind: 'chat' | 'emote' | 'action';
  createdAt?: Timestamp;
}

export interface FloatingPopup {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  createdAt: number;
}
