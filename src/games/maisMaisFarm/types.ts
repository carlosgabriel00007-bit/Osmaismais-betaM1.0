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
