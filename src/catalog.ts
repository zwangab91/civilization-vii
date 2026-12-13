export type Terrain = 'ocean' | 'grassland' | 'plains' | 'forest' | 'hills' | 'mountain' | 'desert';
export type UnitKind =
  | 'scout'
  | 'warrior'
  | 'settler'
  | 'builder'
  | 'archer'
  | 'cavalry'
  | 'siege'
  | 'galley'
  | 'frigate'
  | 'commander'
  | 'infantry'
  | 'artillery'
  | 'merchant';
export type Building =
  | 'granary'
  | 'library'
  | 'monument'
  | 'walls'
  | 'market'
  | 'observatory'
  | 'workshop'
  | 'temple'
  | 'university'
  | 'factory'
  | 'museum'
  | 'spaceport'
  | 'launch';
export type Product = UnitKind | Building;
export type Resource = 'wheat' | 'iron' | 'gold' | 'deer' | 'fish';
export type Age = 0 | 1 | 2;
export type SettlementKind = 'city' | 'town';
export type TownFocus = 'growth' | 'farming' | 'mining' | 'trade' | 'military';
export type LegacyPath = 'science' | 'culture' | 'economic' | 'military';
export interface LegacyRecord {
  age: Age;
  civilization: string;
  milestones: Record<LegacyPath, number>;
  points: number;
}
export interface Tile {
  id: number;
  q: number;
  r: number;
  terrain: Terrain;
  resource?: Resource;
  owner: number | null;
  revealed: boolean;
  improvement?: 'farm' | 'mine' | 'lumber' | 'fishery';
  settlementId?: number;
  district?: 'rural' | 'urban';
  buildings?: Building[];
  specialists?: number;
  independentId?: number;
}
export interface Unit {
  id: number;
  owner: number;
  kind: UnitKind;
  tile: number;
  hp: number;
  moves: number;
  fortified: boolean;
  commanderId?: number;
  experience?: number;
  promotions?: string[];
  homeCityId?: number;
  levyOrigin?: number;
  levyTurns?: number;
}
export interface City {
  id: number;
  name: string;
  owner: number;
  tile: number;
  population: number;
  food: number;
  production: Product;
  progress: number;
  buildings: Building[];
  hp: number;
  capital: boolean;
  kind: SettlementKind;
  focus: TownFocus;
  pendingGrowth: number;
  projectTile: number | null;
  projectProgress: Partial<Record<Product, number>>;
  celebrationProgress: number;
  celebrationTurns: number;
}
export interface Player {
  id: number;
  name: string;
  leader: string;
  color: string;
  gold: number;
  culture: number;
  science: number;
  research: string | null;
  researchProgress: number;
  techs: string[];
  age: Age;
  civilization: string;
  leaderId: string;
  civic: string | null;
  civicProgress: number;
  civics: string[];
  policies: string[];
  influence: number;
  resourceAssignments: Record<number, number>;
  legacies: LegacyRecord[];
  legacyPoints: number;
  legacyBonuses: LegacyPath[];
}
export interface Relation {
  player: number;
  status: 'peace' | 'war';
  favor: number;
  trade: number;
  met: boolean;
  agreements?: DiplomaticAgreement[];
  warSupport?: number;
  warTurns?: number;
  sanctionedBy?: number;
  sanctionsTurns?: number;
  offer?: AgreementKind;
  offerTurn?: number;
}
export type AgreementKind = 'research' | 'culture' | 'open-borders' | 'alliance';
export interface DiplomaticAgreement {
  kind: AgreementKind;
  remaining: number;
  supported: boolean;
}
export interface TradeRoute {
  id: number;
  owner: number;
  origin: number;
  destination: number;
  partner: number;
  path: number[];
  remaining: number;
}
export type IndependentKind = 'scientific' | 'cultural' | 'mercantile' | 'militaristic';
export interface IndependentPower {
  id: number;
  tile: number;
  name: string;
  kind: IndependentKind;
  temperament: 'welcoming' | 'hostile';
  hp: number;
  metBy: number[];
  hostileTo: number[];
  standing: Record<number, number>;
  envoys: Record<number, number>;
  suzerain: number | null;
  suzerainTurns: number;
  levyCooldown: number;
}
export interface GameEvent {
  turn: number;
  text: string;
  type: 'info' | 'good' | 'war';
}
export interface GameState {
  version: 2;
  seed: number;
  rng: number;
  turn: number;
  tiles: Tile[];
  units: Unit[];
  cities: City[];
  players: Player[];
  relations: Relation[];
  events: GameEvent[];
  nextId: number;
  winner: number | null;
  victory: string | null;
  age: Age;
  ageTurn: number;
  ageProgress: number;
  transition: { from: Age; to: Age } | null;
  tradeRoutes?: TradeRoute[];
  independentPowers?: IndependentPower[];
}
export interface Yields {
  food: number;
  production: number;
  gold: number;
  science: number;
  culture: number;
}
export const WIDTH = 26;
export const HEIGHT = 20;
export const TURN_LIMIT = 210;
export const CULTURE_TARGET = 900;
export const AGE_LENGTH = 65;
export const AGES = ['Antiquity', 'Exploration', 'Modern'] as const;
export const DIRECTIONS = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];
export const TERRAIN: Record<
  Terrain,
  { name: string; color: string; food: number; production: number; move: number; defense: number }
> = {
  ocean: { name: 'Coastal waters', color: '#4e919b', food: 1, production: 0, move: 2, defense: 0 },
  grassland: { name: 'Grassland', color: '#92aa72', food: 2, production: 0, move: 1, defense: 0 },
  plains: { name: 'Plains', color: '#b4b77e', food: 1, production: 1, move: 1, defense: 0 },
  forest: { name: 'Woodland', color: '#6d9368', food: 1, production: 2, move: 2, defense: 5 },
  hills: { name: 'Highlands', color: '#9caa80', food: 0, production: 2, move: 2, defense: 4 },
  mountain: { name: 'Mountains', color: '#9eaaa1', food: 0, production: 0, move: 99, defense: 0 },
  desert: { name: 'Desert', color: '#cfbf8a', food: 0, production: 1, move: 1, defense: 0 },
};
export const UNITS: Record<
  UnitKind,
  {
    name: string;
    cost: number;
    moves: number;
    strength: number;
    icon: string;
    description: string;
    tech?: string;
    age?: Age;
    domain?: 'land' | 'sea';
    range?: number;
    rangedStrength?: number;
    siegeBonus?: number;
    support?: boolean;
  }
> = {
  merchant: {
    name: 'Merchant',
    cost: 40,
    moves: 3,
    strength: 0,
    tech: 'currency',
    icon: 'coins',
    description:
      'Travel to a settlement and establish a map trade route. Foreign routes import its improved resources and produce gold.',
  },
  scout: {
    name: 'Scout',
    cost: 20,
    moves: 3,
    strength: 10,
    icon: 'binoculars',
    description: 'Explore farther. Reveals three rings of terrain.',
  },
  warrior: {
    name: 'Warrior',
    cost: 30,
    moves: 2,
    strength: 24,
    icon: 'swords',
    description: 'Defend your borders and capture rival cities.',
  },
  settler: {
    name: 'Settler',
    cost: 55,
    moves: 2,
    strength: 0,
    icon: 'flag',
    description: 'Found a new town at least four hexes from any settlement.',
  },
  builder: {
    name: 'Builder',
    cost: 25,
    moves: 2,
    strength: 0,
    icon: 'hammer',
    description: 'Create one permanent farm or mine in your territory.',
  },
  archer: {
    name: 'Archer',
    cost: 40,
    moves: 2,
    strength: 12,
    rangedStrength: 25,
    range: 2,
    tech: 'archery',
    icon: 'bow',
    description: 'Attack enemies two hexes away without retaliation. Cannot capture settlements.',
  },
  cavalry: {
    name: 'Cavalry',
    cost: 65,
    moves: 4,
    strength: 30,
    tech: 'bronze',
    icon: 'horse',
    description: 'Fast melee troops for flanking, pursuit, and taking settlements.',
  },
  siege: {
    name: 'Catapult',
    cost: 80,
    moves: 2,
    strength: 10,
    rangedStrength: 22,
    range: 2,
    siegeBonus: 20,
    tech: 'engineering',
    icon: 'crosshair',
    description: 'Ranged siege support. +20 strength against settlements. Cannot capture.',
  },
  galley: {
    name: 'Galley',
    cost: 45,
    moves: 3,
    strength: 28,
    tech: 'sailing',
    domain: 'sea',
    icon: 'ship',
    description: 'A melee warship. Built on coasts; sails without land navigation research.',
  },
  frigate: {
    name: 'Frigate',
    cost: 100,
    moves: 4,
    strength: 28,
    rangedStrength: 38,
    range: 2,
    tech: 'navigation',
    age: 1,
    domain: 'sea',
    icon: 'ship',
    description: 'A ranged warship for fleet combat and coastal bombardment.',
  },
  commander: {
    name: 'Army Commander',
    cost: 70,
    moves: 4,
    strength: 12,
    support: true,
    tech: 'bronze',
    icon: 'flag',
    description:
      'Pack adjacent land troops, carry them together, and deploy an army. Grants +3 strength within two hexes and earns experience from nearby battles.',
  },
  infantry: {
    name: 'Infantry',
    cost: 90,
    moves: 2,
    strength: 40,
    tech: 'gunpowder',
    age: 1,
    icon: 'swords',
    description: 'A strong melee formation for assaulting cities and holding the front.',
  },
  artillery: {
    name: 'Artillery',
    cost: 140,
    moves: 2,
    strength: 20,
    rangedStrength: 42,
    range: 3,
    siegeBonus: 25,
    tech: 'combustion',
    age: 2,
    icon: 'crosshair',
    description: 'Long-range bombardment with a powerful bonus against settlements.',
  },
};
export const BUILDINGS: Record<
  Building,
  {
    name: string;
    cost: number;
    icon: string;
    description: string;
    tech?: string;
    age?: Age;
    prerequisite?: Building;
    yieldType?: keyof Yields;
    yieldAmount?: number;
  }
> = {
  granary: {
    name: 'Granary',
    cost: 35,
    icon: 'wheat',
    description: '+3 food each turn. Grow your city faster.',
    tech: 'pottery',
  },
  library: {
    name: 'Library',
    cost: 45,
    icon: 'book-open',
    description: '+4 science each turn.',
    tech: 'writing',
  },
  monument: { name: 'Monument', cost: 30, icon: 'landmark', description: '+3 culture each turn.' },
  walls: {
    name: 'City walls',
    cost: 40,
    icon: 'shield',
    description: '+12 defense when this city is attacked.',
    tech: 'masonry',
  },
  market: {
    name: 'Market',
    cost: 50,
    icon: 'store',
    description: '+6 gold each turn.',
    tech: 'currency',
  },
  observatory: {
    name: 'Great Observatory',
    cost: 120,
    icon: 'telescope',
    description: '+8 science. Mountain adjacency adds +2 science per neighboring mountain.',
    tech: 'astronomy',
    age: 1,
    yieldType: 'science',
    yieldAmount: 8,
  },
  workshop: {
    name: 'Workshop',
    cost: 75,
    icon: 'cog',
    description: '+5 production. Adjacent mines add +1 production each.',
    tech: 'engineering',
    yieldType: 'production',
    yieldAmount: 5,
  },
  temple: {
    name: 'Temple',
    cost: 65,
    icon: 'landmark',
    description: '+4 culture and +4 happiness.',
    age: 1,
    yieldType: 'culture',
    yieldAmount: 4,
  },
  university: {
    name: 'University',
    cost: 100,
    icon: 'book-open',
    description: '+7 science. Adjacency to urban districts adds science.',
    tech: 'education',
    age: 1,
    yieldType: 'science',
    yieldAmount: 7,
  },
  factory: {
    name: 'Factory',
    cost: 140,
    icon: 'hammer',
    description: '+10 production. Adjacent mines add production.',
    tech: 'industrialization',
    age: 2,
    yieldType: 'production',
    yieldAmount: 10,
  },
  museum: {
    name: 'Museum',
    cost: 130,
    icon: 'landmark',
    description: '+8 culture each turn.',
    tech: 'archaeology',
    age: 2,
    yieldType: 'culture',
    yieldAmount: 8,
  },
  spaceport: {
    name: 'Spaceport',
    cost: 190,
    icon: 'telescope',
    description: 'Enables the Orbital Expedition victory project.',
    tech: 'rocketry',
    age: 2,
  },
  launch: {
    name: 'Orbital Expedition',
    cost: 300,
    icon: 'orbit',
    description: 'Launch a mission into orbit to win a scientific victory.',
    tech: 'rocketry',
    age: 2,
    prerequisite: 'spaceport',
  },
};
export const TECHS = [
  {
    id: 'archery',
    name: 'Archery',
    cost: 35,
    era: 0,
    requires: ['mining'],
    icon: 'bow',
    description: 'Train Archers for ranged attacks.',
  },
  {
    id: 'sailing',
    name: 'Sailing',
    cost: 35,
    era: 0,
    requires: ['pottery'],
    icon: 'ship',
    description: 'Build Galleys in coastal settlements.',
  },
  {
    id: 'pottery',
    name: 'Pottery',
    cost: 22,
    icon: 'amphora',
    requires: [],
    description: 'Unlock Granaries. More food, more possibility.',
    era: 0,
  },
  {
    id: 'mining',
    name: 'Mining',
    cost: 25,
    icon: 'pickaxe',
    requires: [],
    description: 'Builders can improve hills with mines.',
    era: 0,
  },
  {
    id: 'writing',
    name: 'Writing',
    cost: 34,
    icon: 'feather',
    requires: ['pottery'],
    description: 'Unlock Libraries and +1 science per city.',
    era: 0,
  },
  {
    id: 'bronze',
    name: 'Bronze working',
    cost: 38,
    icon: 'swords',
    requires: ['mining'],
    description: 'All military units gain +6 strength.',
    era: 0,
  },
  {
    id: 'masonry',
    name: 'Masonry',
    cost: 35,
    icon: 'brick-wall',
    requires: ['mining'],
    description: 'Unlock City walls and +1 production per city.',
    era: 0,
  },
  {
    id: 'currency',
    name: 'Currency',
    cost: 60,
    icon: 'coins',
    requires: ['writing'],
    description: 'Unlock Markets and +2 gold per city.',
    era: 0,
  },
  {
    id: 'philosophy',
    name: 'Philosophy',
    cost: 65,
    icon: 'landmark',
    requires: ['writing'],
    description: '+2 culture per city every turn.',
    era: 0,
  },
  {
    id: 'engineering',
    name: 'Engineering',
    cost: 70,
    icon: 'cog',
    requires: ['masonry', 'bronze'],
    description: '+3 production in every city.',
    era: 0,
  },
  {
    id: 'navigation',
    name: 'Navigation',
    cost: 85,
    icon: 'ship',
    requires: ['currency'],
    description: 'All units can cross coastal waters.',
    era: 1,
  },
  {
    id: 'mathematics',
    name: 'Mathematics',
    cost: 90,
    icon: 'orbit',
    requires: ['philosophy'],
    description: '+3 science in every city.',
    era: 1,
  },
  {
    id: 'astronomy',
    name: 'Astronomy',
    cost: 140,
    icon: 'telescope',
    requires: ['mathematics', 'engineering'],
    description: 'Unlock the Observatory and its mountain adjacency science.',
    era: 1,
  },
  {
    id: 'humanism',
    name: 'Humanism',
    cost: 130,
    icon: 'sun',
    requires: ['philosophy', 'currency'],
    description: '+4 culture in every city.',
    era: 1,
  },
  {
    id: 'cartography',
    name: 'Cartography',
    cost: 90,
    icon: 'map',
    requires: [],
    description: 'A new foundation for overseas exploration.',
    era: 1,
  },
  {
    id: 'education',
    name: 'Education',
    cost: 120,
    icon: 'book-open',
    requires: ['cartography'],
    description: 'Unlock Universities and urban science adjacency.',
    era: 1,
  },
  {
    id: 'gunpowder',
    name: 'Gunpowder',
    cost: 130,
    icon: 'swords',
    requires: ['cartography'],
    description: 'Military units gain +8 strength.',
    era: 1,
  },
  {
    id: 'industrialization',
    name: 'Industrialization',
    cost: 180,
    icon: 'cog',
    requires: [],
    description: 'Unlock Factories and a new industrial economy.',
    era: 2,
  },
  {
    id: 'electricity',
    name: 'Electricity',
    cost: 210,
    icon: 'sun',
    requires: ['industrialization'],
    description: '+5 science in every city.',
    era: 2,
  },
  {
    id: 'archaeology',
    name: 'Archaeology',
    cost: 180,
    icon: 'pickaxe',
    requires: [],
    description: 'Unlock Museums for culture.',
    era: 2,
  },
  {
    id: 'combustion',
    name: 'Combustion',
    cost: 220,
    icon: 'cog',
    requires: ['industrialization'],
    description: '+12 military strength and +2 production per city.',
    era: 2,
  },
  {
    id: 'flight',
    name: 'Flight',
    cost: 240,
    icon: 'feather',
    requires: ['electricity'],
    description: 'A prerequisite for the space program.',
    era: 2,
  },
  {
    id: 'rocketry',
    name: 'Rocketry',
    cost: 280,
    icon: 'telescope',
    requires: ['flight'],
    description: 'Unlock Spaceports and the Orbital Expedition.',
    era: 2,
  },
];
