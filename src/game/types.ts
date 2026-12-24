export type GamePhase = 'menu' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'classic' | 'nocoin';

export type PowerUpType = 'jetpack' | 'magnet' | 'sneakers' | 'multiplier';

export type MenuTab = 'none' | 'missions' | 'me' | 'shop' | 'ranks' | 'chat' | 'settings';

export type CharacterSkinId = 'classic' | 'skater' | 'solar' | 'night';

export type BoardSkinId = 'cyan' | 'fire' | 'lime' | 'gold';

export interface TrickEvent {
  id: number;
  label: string;
  bonus: number;
  color: string;
}

export interface CharacterSkin {
  id: CharacterSkinId;
  name: string;
  cost: number;
  cap: number;
  hoodie: number;
  vest: number;
  jeans: number;
  shoe: number;
  backpack: number;
  swatch: string;
}

export interface BoardSkin {
  id: BoardSkinId;
  name: string;
  cost: number;
  deck: number;
  stripe: number;
  thruster: number;
  swatch: string;
}

export interface MissionDef {
  id: string;
  title: string;
  target: number;
  rewardCoins: number;
  metric: 'runCoins' | 'runDistance' | 'useBoard' | 'pickPowerUp' | 'totalRuns' | 'noCoinDistance' | 'runBurlas';
}

export interface MissionState {
  id: string;
  title: string;
  progress: number;
  target: number;
  rewardCoins: number;
  completed: boolean;
}

export interface RunRecord {
  score: number;
  coins: number;
  distance: number;
  date: string;
}

export interface NoCoinAttempt {
  timeMs: number;
  distance: number;
  burlas: number;
  reason: 'coin' | 'train' | 'barrier' | 'inspector';
  date: string;
}

export interface ActivePowerUpHUD {
  type: PowerUpType;
  label: string;
  remaining: number;
  duration: number;
  color: string;
}

export interface PersistentSave {
  bestScore: number;
  noCoinBestScore: number;
  noCoinBestDistance: number;
  noCoinBestTimeMs: number;
  totalCoins: number;
  totalDistance: number;
  totalRuns: number;
  totalBurlas: number;
  hoverboards: number;
  keys: number;
  selectedSkin: CharacterSkinId;
  unlockedSkins: CharacterSkinId[];
  selectedBoard: BoardSkinId;
  unlockedBoards: BoardSkinId[];
  powerLevels: Record<PowerUpType, number>; // 1..5
  missionProgress: Record<string, number>;
  completedMissions: string[];
  topRuns: RunRecord[];
  noCoinHistory: NoCoinAttempt[];
  musicMuted: boolean;
}

export interface GameHudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  score: number;
  bestScore: number;
  noCoinBestScore: number;
  noCoinBestDistance: number;
  noCoinBestTimeMs: number;
  noCoinTimeMs: number;
  noCoinBeatBestTime: boolean;
  isNewBest: boolean;
  coins: number;
  totalCoins: number;
  totalDistance: number;
  totalRuns: number;
  totalBurlas: number;
  burlas: number;
  mysteryBoxes: number;
  combo: number;
  comboTimer: number;
  activeTrick: TrickEvent | null;
  keys: number;
  multiplier: number;
  baseMultiplier: number;
  speedKmh: number;
  speedRatio: number;
  distanceMeters: number;
  hoverboards: number;
  hoverboardActive: boolean;
  hoverboardRemaining: number;
  hoverboardDuration: number;
  inspectorClose: boolean;
  muted: boolean;
  musicMuted: boolean;
  reviveCountdown: number;
  onTrainRoof: boolean;
  activePowerUps: ActivePowerUpHUD[];
  crashReason: 'train' | 'barrier' | 'inspector' | 'coin' | null;
  revivedThisRun: boolean;
  contextLost: boolean;
  webglUnavailable: boolean;
  selectedSkin: CharacterSkinId;
  unlockedSkins: CharacterSkinId[];
  selectedBoard: BoardSkinId;
  unlockedBoards: BoardSkinId[];
  powerLevels: Record<PowerUpType, number>;
  missions: MissionState[];
  topRuns: RunRecord[];
  noCoinHistory: NoCoinAttempt[];
}

export const CHARACTER_SKINS: CharacterSkin[] = [
  {
    id: 'classic',
    name: 'Clássico',
    cost: 0,
    cap: 0xdc2626,
    hoodie: 0x0ea5e9,
    vest: 0xf8fafc,
    jeans: 0x1e3a8a,
    shoe: 0xef4444,
    backpack: 0xf59e0b,
    swatch: 'linear-gradient(135deg, #dc2626 0%, #0ea5e9 100%)',
  },
  {
    id: 'skater',
    name: 'Skatista',
    cost: 150,
    cap: 0x22c55e,
    hoodie: 0x1e293b,
    vest: 0xe2e8f0,
    jeans: 0x475569,
    shoe: 0x84cc16,
    backpack: 0x22c55e,
    swatch: 'linear-gradient(135deg, #22c55e 0%, #1e293b 100%)',
  },
  {
    id: 'solar',
    name: 'Solar',
    cost: 300,
    cap: 0xf59e0b,
    hoodie: 0xf97316,
    vest: 0xfef9c3,
    jeans: 0x0f766e,
    shoe: 0xfacc15,
    backpack: 0xea580c,
    swatch: 'linear-gradient(135deg, #facc15 0%, #f97316 100%)',
  },
  {
    id: 'night',
    name: 'Urbano',
    cost: 500,
    cap: 0x8b5cf6,
    hoodie: 0x06b6d4,
    vest: 0x0f172a,
    jeans: 0x312e81,
    shoe: 0xec4899,
    backpack: 0x8b5cf6,
    swatch: 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
  },
];

export const BOARD_SKINS: BoardSkin[] = [
  {
    id: 'cyan',
    name: 'Turquesa',
    cost: 0,
    deck: 0x06b6d4,
    stripe: 0xfacc15,
    thruster: 0xfde047,
    swatch: 'linear-gradient(135deg, #06b6d4 0%, #facc15 100%)',
  },
  {
    id: 'fire',
    name: 'Chama',
    cost: 120,
    deck: 0xef4444,
    stripe: 0xfde047,
    thruster: 0xf97316,
    swatch: 'linear-gradient(135deg, #ef4444 0%, #f97316 100%)',
  },
  {
    id: 'lime',
    name: 'Limão',
    cost: 220,
    deck: 0x84cc16,
    stripe: 0x0f172a,
    thruster: 0xbef264,
    swatch: 'linear-gradient(135deg, #84cc16 0%, #22c55e 100%)',
  },
  {
    id: 'gold',
    name: 'Ouro',
    cost: 400,
    deck: 0xfacc15,
    stripe: 0xffffff,
    thruster: 0x38bdf8,
    swatch: 'linear-gradient(135deg, #fde047 0%, #d97706 100%)',
  },
];

export const MISSIONS: MissionDef[] = [
  { id: 'coins_40', title: 'Colete 40 moedas em uma corrida', target: 40, rewardCoins: 100, metric: 'runCoins' },
  { id: 'dist_300', title: 'Percorra 300 m em uma corrida', target: 300, rewardCoins: 120, metric: 'runDistance' },
  { id: 'burlas_5', title: 'Faça 5 burlas em uma corrida', target: 5, rewardCoins: 140, metric: 'runBurlas' },
  { id: 'nocoin_200', title: 'Percorra 200 m no modo No Coin', target: 200, rewardCoins: 180, metric: 'noCoinDistance' },
  { id: 'use_board_1', title: 'Ative 1 prancha', target: 1, rewardCoins: 80, metric: 'useBoard' },
  { id: 'power_3', title: 'Pegue 3 poderes', target: 3, rewardCoins: 150, metric: 'pickPowerUp' },
  { id: 'runs_5', title: 'Complete 5 corridas', target: 5, rewardCoins: 200, metric: 'totalRuns' },
];

export const GAME_CONFIG = {
  laneWidth: 2.7,
  lanes: [-2.7, 0, 2.7] as const,
  baseSpeed: 21,
  maxSpeed: 48,
  speedAccelPerSec: 0.45,
  jetpackSpeedBonus: 14,
  jetpackHeight: 7.4,
  gravity: 48,
  jumpVelocity: 17.8,
  superJumpVelocity: 24.8,
  fastDropVelocity: -39,
  rollDuration: 0.72,
  coyoteTime: 0.12,
  comboDuration: 4.2,
  laneSwitchRate: 16.5,
  stumbleDuration: 5.2,
  invulnAfterBoardBreak: 1.6,
  hoverboardDuration: 30,
  hoverboardCost: 50,
  hoverboardPackCost: 220,
  hoverboardPackSize: 5,
  keyCost: 250,
  upgradeBaseCost: 120,
  maxPowerLevel: 5,
  trainWidth: 2.15,
  trainHeight: 3.15,
  trainLength: 14.5,
  rampLength: 6.2,
  chunkLength: 32,
  visibleChunksAhead: 7,
  visibleChunksBehind: 1,
  playerRadius: 0.36,
  playerStandHeight: 1.72,
  playerRollHeight: 0.78,
  coinPickupSqClassic: 1.48,
  coinPickupSqHover: 1.9,
  coinPickupSqNoCoin: 0.62,
  powerUpDurations: {
    jetpack: 8.5,
    magnet: 11.5,
    sneakers: 12.0,
    multiplier: 12.0,
  } as Record<PowerUpType, number>,
  powerUpLabels: {
    jetpack: 'Jetpack',
    magnet: 'Ímã',
    sneakers: 'Super Tênis',
    multiplier: '2× Pontos',
  } as Record<PowerUpType, string>,
  powerUpColors: {
    jetpack: '#f97316',
    magnet: '#ef4444',
    sneakers: '#84cc16',
    multiplier: '#eab308',
  } as Record<PowerUpType, string>,
} as const;

export const STORAGE_KEY = 'subway_dash_3d_save_v2';

export function getDefaultSave(): PersistentSave {
  return {
    bestScore: 0,
    noCoinBestScore: 0,
    noCoinBestDistance: 0,
    noCoinBestTimeMs: 0,
    totalCoins: 0,
    totalDistance: 0,
    totalRuns: 0,
    totalBurlas: 0,
    hoverboards: 3,
    keys: 3,
    selectedSkin: 'classic',
    unlockedSkins: ['classic'],
    selectedBoard: 'cyan',
    unlockedBoards: ['cyan'],
    powerLevels: { jetpack: 1, magnet: 1, sneakers: 1, multiplier: 1 },
    missionProgress: {},
    completedMissions: [],
    topRuns: [],
    noCoinHistory: [],
    musicMuted: false,
  };
}

export function loadSave(): PersistentSave {
  const defaults = getDefaultSave();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) || window.localStorage.getItem('subway_dash_3d_save_v1');
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistentSave>;
    const selectedSkin = CHARACTER_SKINS.some((s) => s.id === parsed.selectedSkin)
      ? (parsed.selectedSkin as CharacterSkinId)
      : 'classic';
    const selectedBoard = BOARD_SKINS.some((b) => b.id === parsed.selectedBoard)
      ? (parsed.selectedBoard as BoardSkinId)
      : 'cyan';
    const unlockedSkins = Array.isArray(parsed.unlockedSkins)
      ? Array.from(new Set<CharacterSkinId>(['classic', ...parsed.unlockedSkins.filter((id) => CHARACTER_SKINS.some((s) => s.id === id))]))
      : defaults.unlockedSkins;
    const unlockedBoards = Array.isArray(parsed.unlockedBoards)
      ? Array.from(new Set<BoardSkinId>(['cyan', ...parsed.unlockedBoards.filter((id) => BOARD_SKINS.some((b) => b.id === id))]))
      : defaults.unlockedBoards;
    const powerLevels: Record<PowerUpType, number> = {
      jetpack: Math.min(GAME_CONFIG.maxPowerLevel, Math.max(1, Number(parsed.powerLevels?.jetpack) || 1)),
      magnet: Math.min(GAME_CONFIG.maxPowerLevel, Math.max(1, Number(parsed.powerLevels?.magnet) || 1)),
      sneakers: Math.min(GAME_CONFIG.maxPowerLevel, Math.max(1, Number(parsed.powerLevels?.sneakers) || 1)),
      multiplier: Math.min(GAME_CONFIG.maxPowerLevel, Math.max(1, Number(parsed.powerLevels?.multiplier) || 1)),
    };
    return {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      noCoinBestScore: typeof parsed.noCoinBestScore === 'number' && Number.isFinite(parsed.noCoinBestScore) ? Math.max(0, Math.floor(parsed.noCoinBestScore)) : 0,
      noCoinBestDistance: typeof parsed.noCoinBestDistance === 'number' && Number.isFinite(parsed.noCoinBestDistance) ? Math.max(0, Math.floor(parsed.noCoinBestDistance)) : 0,
      noCoinBestTimeMs: typeof parsed.noCoinBestTimeMs === 'number' && Number.isFinite(parsed.noCoinBestTimeMs) ? Math.max(0, Math.floor(parsed.noCoinBestTimeMs)) : 0,
      totalCoins: typeof parsed.totalCoins === 'number' && Number.isFinite(parsed.totalCoins) ? Math.max(0, Math.floor(parsed.totalCoins)) : 0,
      totalDistance: typeof parsed.totalDistance === 'number' && Number.isFinite(parsed.totalDistance) ? Math.max(0, Math.floor(parsed.totalDistance)) : 0,
      totalRuns: typeof parsed.totalRuns === 'number' && Number.isFinite(parsed.totalRuns) ? Math.max(0, Math.floor(parsed.totalRuns)) : 0,
      totalBurlas: typeof parsed.totalBurlas === 'number' && Number.isFinite(parsed.totalBurlas) ? Math.max(0, Math.floor(parsed.totalBurlas)) : 0,
      hoverboards: typeof parsed.hoverboards === 'number' && Number.isFinite(parsed.hoverboards) ? Math.max(0, Math.floor(parsed.hoverboards)) : 3,
      keys: typeof parsed.keys === 'number' && Number.isFinite(parsed.keys) ? Math.max(0, Math.floor(parsed.keys)) : 3,
      selectedSkin,
      unlockedSkins,
      selectedBoard,
      unlockedBoards,
      powerLevels,
      missionProgress: parsed.missionProgress && typeof parsed.missionProgress === 'object' ? parsed.missionProgress : {},
      completedMissions: Array.isArray(parsed.completedMissions) ? parsed.completedMissions : [],
      topRuns: Array.isArray(parsed.topRuns) ? parsed.topRuns.slice(0, 5) : [],
      noCoinHistory: Array.isArray(parsed.noCoinHistory) ? parsed.noCoinHistory.slice(0, 8) : [],
      musicMuted: Boolean(parsed.musicMuted),
    };
  } catch {
    return defaults;
  }
}

export function persistSave(save: PersistentSave): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors in restricted sandboxes.
  }
}

export function getPowerUpDuration(type: PowerUpType, level: number): number {
  return GAME_CONFIG.powerUpDurations[type] + (Math.max(1, level) - 1) * 2.2;
}

export function getPowerUpUpgradeCost(level: number): number {
  return GAME_CONFIG.upgradeBaseCost * Math.max(1, level);
}

export function formatStopwatch(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const totalSec = Math.floor(safe / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const centis = Math.floor((safe % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}
