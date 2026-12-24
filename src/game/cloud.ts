import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, getDisplayUsername, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BOARD_SKINS,
  CHARACTER_SKINS,
  GAME_CONFIG,
  type BoardSkinId,
  type CharacterSkinId,
  type PersistentSave,
  type PowerUpType,
} from './types';

function isActiveUser(user: User): boolean {
  return Boolean(auth.currentUser && auth.currentUser.uid === user.uid);
}

// Synced verbatim with firebase-blueprint.json & firestore.rules
const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const DISPLAY_NAME_MAX = 60;
const PLAYER_NAME_MAX = 40;
const CHAT_NAME_MAX = 30;
const CHAT_TEXT_MAX = 200;
const VALID_SKINS: readonly CharacterSkinId[] = ['classic', 'skater', 'solar', 'night'];
const VALID_BOARDS: readonly BoardSkinId[] = ['cyan', 'fire', 'lime', 'gold'];
const VALID_MISSION_IDS: readonly string[] = [
  'coins_40',
  'dist_300',
  'burlas_5',
  'nocoin_200',
  'use_board_1',
  'power_3',
  'runs_5',
];

export interface GlobalChatRow {
  id: string;
  authorId: string;
  authorName: string;
  skinId: CharacterSkinId;
  bestScore: number;
  text: string;
  createdAtMs: number;
}

export interface ClassicLeaderboardRow {
  userId: string;
  playerName: string;
  skinId: CharacterSkinId;
  score: number;
  distance: number;
  burlas: number;
}

export interface NoCoinLeaderboardRow {
  userId: string;
  playerName: string;
  skinId: CharacterSkinId;
  timeMs: number;
  score: number;
  distance: number;
  burlas: number;
}

function clampInt(val: unknown, minVal: number, maxVal: number, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(minVal, Math.min(maxVal, Math.floor(num)));
}

function sanitizeName(raw: string | null | undefined, maxLen: number): string {
  const cleaned = (raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  if (!cleaned) return 'Corredor';
  return cleaned.slice(0, maxLen);
}

function sanitizeSkin(val: unknown): CharacterSkinId {
  return VALID_SKINS.includes(val as CharacterSkinId) ? (val as CharacterSkinId) : 'classic';
}

function sanitizeBoard(val: unknown): BoardSkinId {
  return VALID_BOARDS.includes(val as BoardSkinId) ? (val as BoardSkinId) : 'cyan';
}

function sanitizeUnlockedSkins(list: unknown): CharacterSkinId[] {
  const filtered = Array.isArray(list)
    ? list.filter((id): id is CharacterSkinId => CHARACTER_SKINS.some((s) => s.id === id))
    : [];
  return Array.from(new Set<CharacterSkinId>(['classic', ...filtered])).slice(0, 10);
}

function sanitizeUnlockedBoards(list: unknown): BoardSkinId[] {
  const filtered = Array.isArray(list)
    ? list.filter((id): id is BoardSkinId => BOARD_SKINS.some((b) => b.id === id))
    : [];
  return Array.from(new Set<BoardSkinId>(['cyan', ...filtered])).slice(0, 10);
}

function sanitizeMissionProgress(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 20);
  for (const [k, v] of entries) {
    if (VALID_MISSION_IDS.includes(k)) {
      out[k] = clampInt(v, 0, 1000000, 0);
    }
  }
  return out;
}

function sanitizeCompletedMissions(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const clean = list.filter((id): id is string => typeof id === 'string' && VALID_MISSION_IDS.includes(id));
  return Array.from(new Set(clean)).slice(0, 20);
}

function sanitizePowerLevels(raw: unknown): Record<PowerUpType, number> {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<PowerUpType, unknown>>;
  return {
    jetpack: clampInt(src.jetpack, 1, GAME_CONFIG.maxPowerLevel, 1),
    magnet: clampInt(src.magnet, 1, GAME_CONFIG.maxPowerLevel, 1),
    sneakers: clampInt(src.sneakers, 1, GAME_CONFIG.maxPowerLevel, 1),
    multiplier: clampInt(src.multiplier, 1, GAME_CONFIG.maxPowerLevel, 1),
  };
}

export function mergeSaves(local: PersistentSave, cloud: Record<string, unknown>): PersistentSave {
  const cloudProgress = sanitizeMissionProgress(cloud.missionProgress);
  const mergedProgress: Record<string, number> = { ...local.missionProgress };
  for (const [k, v] of Object.entries(cloudProgress)) {
    mergedProgress[k] = Math.max(mergedProgress[k] || 0, v);
  }
  const cloudCompleted = sanitizeCompletedMissions(cloud.completedMissions);
  const mergedCompleted = Array.from(new Set([...local.completedMissions, ...cloudCompleted])).slice(0, 20);
  const cloudPowers = sanitizePowerLevels(cloud.powerLevels);
  const mergedPowers: Record<PowerUpType, number> = {
    jetpack: Math.max(local.powerLevels.jetpack || 1, cloudPowers.jetpack),
    magnet: Math.max(local.powerLevels.magnet || 1, cloudPowers.magnet),
    sneakers: Math.max(local.powerLevels.sneakers || 1, cloudPowers.sneakers),
    multiplier: Math.max(local.powerLevels.multiplier || 1, cloudPowers.multiplier),
  };
  const mergedSkins = sanitizeUnlockedSkins([
    ...local.unlockedSkins,
    ...(Array.isArray(cloud.unlockedSkins) ? cloud.unlockedSkins : []),
  ]);
  const mergedBoards = sanitizeUnlockedBoards([
    ...local.unlockedBoards,
    ...(Array.isArray(cloud.unlockedBoards) ? cloud.unlockedBoards : []),
  ]);
  const preferredSkin = sanitizeSkin(local.selectedSkin);
  const preferredBoard = sanitizeBoard(local.selectedBoard);

  return {
    ...local,
    bestScore: Math.max(local.bestScore, clampInt(cloud.bestScore, 0, 50000000)),
    noCoinBestScore: Math.max(local.noCoinBestScore, clampInt(cloud.noCoinBestScore, 0, 50000000)),
    noCoinBestDistance: Math.max(local.noCoinBestDistance, clampInt(cloud.noCoinBestDistance, 0, 1000000)),
    noCoinBestTimeMs: Math.max(local.noCoinBestTimeMs, clampInt(cloud.noCoinBestTimeMs, 0, 36000000)),
    totalCoins: Math.max(local.totalCoins, clampInt(cloud.totalCoins, 0, 50000000)),
    totalDistance: Math.max(local.totalDistance, clampInt(cloud.totalDistance, 0, 50000000)),
    totalRuns: Math.max(local.totalRuns, clampInt(cloud.totalRuns, 0, 1000000)),
    totalBurlas: Math.max(local.totalBurlas, clampInt(cloud.totalBurlas, 0, 10000000)),
    hoverboards: Math.max(local.hoverboards, clampInt(cloud.hoverboards, 0, 10000)),
    keys: Math.max(local.keys, clampInt(cloud.keys, 0, 10000)),
    selectedSkin: mergedSkins.includes(preferredSkin) ? preferredSkin : sanitizeSkin(cloud.selectedSkin),
    unlockedSkins: mergedSkins,
    selectedBoard: mergedBoards.includes(preferredBoard) ? preferredBoard : sanitizeBoard(cloud.selectedBoard),
    unlockedBoards: mergedBoards,
    powerLevels: mergedPowers,
    missionProgress: mergedProgress,
    completedMissions: mergedCompleted,
    musicMuted: typeof cloud.musicMuted === 'boolean' && local.totalRuns === 0 ? cloud.musicMuted : local.musicMuted,
  };
}

export async function loadCloudSave(user: User): Promise<Record<string, unknown> | null> {
  if (!isActiveUser(user) || !ID_PATTERN.test(user.uid)) return null;
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (!snap.exists()) return null;
    return snap.data() as Record<string, unknown>;
  } catch (error) {
    if (!isActiveUser(user)) return null;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncCloudSave(
  user: User,
  save: PersistentSave,
  knownExists?: boolean
): Promise<void> {
  if (!isActiveUser(user) || !ID_PATTERN.test(user.uid)) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = sanitizeName(getDisplayUsername(user), DISPLAY_NAME_MAX);
  const payload = {
    displayName,
    bestScore: clampInt(save.bestScore, 0, 50000000),
    noCoinBestScore: clampInt(save.noCoinBestScore, 0, 50000000),
    noCoinBestDistance: clampInt(save.noCoinBestDistance, 0, 1000000),
    noCoinBestTimeMs: clampInt(save.noCoinBestTimeMs, 0, 36000000),
    totalCoins: clampInt(save.totalCoins, 0, 50000000),
    totalDistance: clampInt(save.totalDistance, 0, 50000000),
    totalRuns: clampInt(save.totalRuns, 0, 1000000),
    totalBurlas: clampInt(save.totalBurlas, 0, 10000000),
    hoverboards: clampInt(save.hoverboards, 0, 10000),
    keys: clampInt(save.keys, 0, 10000),
    selectedSkin: sanitizeSkin(save.selectedSkin),
    unlockedSkins: sanitizeUnlockedSkins(save.unlockedSkins),
    selectedBoard: sanitizeBoard(save.selectedBoard),
    unlockedBoards: sanitizeUnlockedBoards(save.unlockedBoards),
    powerLevels: sanitizePowerLevels(save.powerLevels),
    missionProgress: sanitizeMissionProgress(save.missionProgress),
    completedMissions: sanitizeCompletedMissions(save.completedMissions),
    musicMuted: Boolean(save.musicMuted),
  };

  let op: OperationType = OperationType.WRITE;
  try {
    let exists = knownExists;
    if (exists === undefined) {
      op = OperationType.GET;
      const existing = await getDoc(ref);
      if (!isActiveUser(user)) return;
      exists = existing.exists();
    }
    if (!exists) {
      op = OperationType.CREATE;
      await setDoc(ref, {
        ownerId: user.uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      op = OperationType.UPDATE;
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (!isActiveUser(user)) return;
    handleFirestoreError(error, op, path, {
      bestScore: payload.bestScore,
      noCoinBestTimeMs: payload.noCoinBestTimeMs,
      totalCoins: payload.totalCoins,
      nameLen: displayName.length,
      skinId: payload.selectedSkin,
      boardId: payload.selectedBoard,
      missionsLen: payload.completedMissions.length,
    });
  }
}

export async function submitClassicLeaderboard(
  user: User,
  score: number,
  distance: number,
  burlas: number,
  skinId: CharacterSkinId
): Promise<boolean> {
  const safeScore = clampInt(score, 0, 50000000);
  const activeUid = auth.currentUser?.uid;
  if (safeScore <= 0 || !activeUid || activeUid !== user.uid || !ID_PATTERN.test(activeUid)) {
    return false;
  }

  const path = `leaderboard_classic/${activeUid}`;
  const ref = doc(db, 'leaderboard_classic', activeUid);
  const playerName = sanitizeName(getDisplayUsername(user), PLAYER_NAME_MAX);
  const safeSkin = sanitizeSkin(skinId);
  const safeDist = clampInt(distance, 0, 1000000);
  const safeBurlas = clampInt(burlas, 0, 100000);

  let op: OperationType = OperationType.GET;
  try {
    const snap = await getDoc(ref);
    if (!isActiveUser(user)) return false;
    if (!snap.exists()) {
      op = OperationType.CREATE;
      await setDoc(ref, {
        userId: activeUid,
        playerName,
        skinId: safeSkin,
        score: safeScore,
        distance: safeDist,
        burlas: safeBurlas,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return true;
    }
    const prevScore = clampInt(snap.data().score, 0, 50000000);
    if (safeScore > prevScore) {
      op = OperationType.UPDATE;
      await updateDoc(ref, {
        playerName,
        skinId: safeSkin,
        score: safeScore,
        distance: safeDist,
        burlas: safeBurlas,
        updatedAt: serverTimestamp(),
      });
      return true;
    }
    return false;
  } catch (error) {
    if (!isActiveUser(user)) return false;
    handleFirestoreError(error, op, path, {
      score: safeScore,
      distance: safeDist,
      burlas: safeBurlas,
      nameLen: playerName.length,
      skinId: safeSkin,
      uidMatch: auth.currentUser?.uid === activeUid,
    });
  }
}

export async function submitNoCoinLeaderboard(
  user: User,
  timeMs: number,
  score: number,
  distance: number,
  burlas: number,
  skinId: CharacterSkinId
): Promise<boolean> {
  const safeTime = clampInt(timeMs, 0, 36000000);
  const activeUid = auth.currentUser?.uid;
  if (safeTime <= 0 || !activeUid || activeUid !== user.uid || !ID_PATTERN.test(activeUid)) {
    return false;
  }

  const path = `leaderboard_nocoin/${activeUid}`;
  const ref = doc(db, 'leaderboard_nocoin', activeUid);
  const playerName = sanitizeName(getDisplayUsername(user), PLAYER_NAME_MAX);
  const safeSkin = sanitizeSkin(skinId);
  const safeScore = clampInt(score, 0, 50000000);
  const safeDist = clampInt(distance, 0, 1000000);
  const safeBurlas = clampInt(burlas, 0, 100000);

  let op: OperationType = OperationType.GET;
  try {
    const snap = await getDoc(ref);
    if (!isActiveUser(user)) return false;
    if (!snap.exists()) {
      op = OperationType.CREATE;
      await setDoc(ref, {
        userId: activeUid,
        playerName,
        skinId: safeSkin,
        timeMs: safeTime,
        score: safeScore,
        distance: safeDist,
        burlas: safeBurlas,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return true;
    }
    const prevTime = clampInt(snap.data().timeMs, 0, 36000000);
    if (safeTime > prevTime) {
      op = OperationType.UPDATE;
      await updateDoc(ref, {
        playerName,
        skinId: safeSkin,
        timeMs: safeTime,
        score: safeScore,
        distance: safeDist,
        burlas: safeBurlas,
        updatedAt: serverTimestamp(),
      });
      return true;
    }
    return false;
  } catch (error) {
    if (!isActiveUser(user)) return false;
    handleFirestoreError(error, op, path, {
      timeMs: safeTime,
      score: safeScore,
      distance: safeDist,
      burlas: safeBurlas,
      nameLen: playerName.length,
      skinId: safeSkin,
      uidMatch: auth.currentUser?.uid === activeUid,
    });
  }
}

export async function fetchClassicLeaderboard(maxCount = 15): Promise<ClassicLeaderboardRow[]> {
  const path = 'leaderboard_classic';
  try {
    const q = query(
      collection(db, path),
      where('score', '>', 0),
      orderBy('score', 'desc'),
      limit(Math.min(25, Math.max(1, maxCount)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        userId: String(data.userId || d.id),
        playerName: sanitizeName(typeof data.playerName === 'string' ? data.playerName : '', PLAYER_NAME_MAX),
        skinId: sanitizeSkin(data.skinId),
        score: clampInt(data.score, 0, 50000000),
        distance: clampInt(data.distance, 0, 1000000),
        burlas: clampInt(data.burlas, 0, 100000),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchNoCoinLeaderboard(maxCount = 15): Promise<NoCoinLeaderboardRow[]> {
  const path = 'leaderboard_nocoin';
  try {
    const q = query(
      collection(db, path),
      where('timeMs', '>', 0),
      orderBy('timeMs', 'desc'),
      limit(Math.min(25, Math.max(1, maxCount)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        userId: String(data.userId || d.id),
        playerName: sanitizeName(typeof data.playerName === 'string' ? data.playerName : '', PLAYER_NAME_MAX),
        skinId: sanitizeSkin(data.skinId),
        timeMs: clampInt(data.timeMs, 0, 36000000),
        score: clampInt(data.score, 0, 50000000),
        distance: clampInt(data.distance, 0, 1000000),
        burlas: clampInt(data.burlas, 0, 100000),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeGlobalChat(
  onUpdate: (messages: GlobalChatRow[]) => void,
  onError: (err: unknown) => void,
  maxCount = 40
): () => void {
  const path = 'global_chat';
  const q = query(
    collection(db, path),
    where('createdAt', '>', new Date(0)),
    orderBy('createdAt', 'desc'),
    limit(Math.min(50, Math.max(5, maxCount)))
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const seen = new Set<string>();
      const rows: GlobalChatRow[] = [];
      for (const d of snapshot.docs) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        const data = d.data();
        const ts = data.createdAt;
        const createdAtMs =
          ts instanceof Timestamp
            ? ts.toMillis()
            : typeof ts?.toMillis === 'function'
              ? Number(ts.toMillis())
              : Date.now();
        rows.push({
          id: d.id,
          authorId: String(data.authorId || ''),
          authorName: sanitizeName(typeof data.authorName === 'string' ? data.authorName : '', CHAT_NAME_MAX),
          skinId: sanitizeSkin(data.skinId),
          bestScore: clampInt(data.bestScore, 0, 50000000),
          text: String(data.text || '').slice(0, CHAT_TEXT_MAX),
          createdAtMs,
        });
      }
      rows.reverse();
      onUpdate(rows);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function sendGlobalChatMessage(
  user: User,
  rawText: string,
  skinId: CharacterSkinId,
  bestScore: number
): Promise<void> {
  const cleaned = rawText.replace(/[\r\n]+/g, ' ').trim().slice(0, CHAT_TEXT_MAX);
  if (!cleaned || !isActiveUser(user) || !ID_PATTERN.test(user.uid)) return;
  const path = 'global_chat';
  try {
    await addDoc(collection(db, path), {
      authorId: user.uid,
      authorName: sanitizeName(getDisplayUsername(user), CHAT_NAME_MAX),
      skinId: sanitizeSkin(skinId),
      bestScore: clampInt(bestScore, 0, 50000000),
      text: cleaned,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (!isActiveUser(user)) return;
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteGlobalChatMessage(messageId: string): Promise<void> {
  if (!auth.currentUser || !ID_PATTERN.test(messageId)) return;
  const path = `global_chat/${messageId}`;
  try {
    await deleteDoc(doc(db, 'global_chat', messageId));
  } catch (error) {
    if (!auth.currentUser) return;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
