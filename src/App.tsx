/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  Ban,
  Check,
  Cloud,
  Crown,
  Flame,
  Globe,
  KeyRound,
  LogIn,
  LogOut,
  Magnet,
  MessageCircle,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Target,
  Timer,
  Trophy,
  User,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { GlobalChatPanel } from './components/GlobalChatPanel';
import {
  fetchClassicLeaderboard,
  fetchNoCoinLeaderboard,
  loadCloudSave,
  mergeSaves,
  submitClassicLeaderboard,
  submitNoCoinLeaderboard,
  subscribeGlobalChat,
  syncCloudSave,
  type ClassicLeaderboardRow,
  type GlobalChatRow,
  type NoCoinLeaderboardRow,
} from './game/cloud';
import { SubwayGameEngine } from './game/engine';
import {
  BOARD_SKINS,
  CHARACTER_SKINS,
  GAME_CONFIG,
  GameHudSnapshot,
  MenuTab,
  PersistentSave,
  PowerUpType,
  formatStopwatch,
  getPowerUpUpgradeCost,
} from './game/types';
import { auth, getDisplayUsername, signOutUser } from './lib/firebase';

const INITIAL_HUD: GameHudSnapshot = {
  phase: 'menu',
  mode: 'classic',
  score: 0,
  bestScore: 0,
  noCoinBestScore: 0,
  noCoinBestDistance: 0,
  noCoinBestTimeMs: 0,
  noCoinTimeMs: 0,
  noCoinBeatBestTime: false,
  isNewBest: false,
  coins: 0,
  totalCoins: 0,
  totalDistance: 0,
  totalRuns: 0,
  totalBurlas: 0,
  burlas: 0,
  mysteryBoxes: 0,
  combo: 0,
  comboTimer: 0,
  activeTrick: null,
  keys: 3,
  multiplier: 1,
  baseMultiplier: 1,
  speedKmh: 65,
  speedRatio: 0,
  distanceMeters: 0,
  hoverboards: 3,
  hoverboardActive: false,
  hoverboardRemaining: 0,
  hoverboardDuration: GAME_CONFIG.hoverboardDuration,
  inspectorClose: false,
  muted: false,
  musicMuted: false,
  reviveCountdown: 0,
  onTrainRoof: false,
  activePowerUps: [],
  crashReason: null,
  revivedThisRun: false,
  contextLost: false,
  webglUnavailable: false,
  selectedSkin: 'classic',
  unlockedSkins: ['classic'],
  selectedBoard: 'cyan',
  unlockedBoards: ['cyan'],
  powerLevels: { jetpack: 1, magnet: 1, sneakers: 1, multiplier: 1 },
  missions: [],
  topRuns: [],
  noCoinHistory: [],
};

function CoinGlyph({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#f59e0b" stroke="#78350f" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="7.4" fill="#facc15" />
      <path d="M12 7.2l1.35 3.1 3.35.3-2.55 2.2.78 3.28L12 14.34l-2.93 1.74.78-3.28-2.55-2.2 3.35-.3L12 7.2z" fill="#fef08a" />
    </svg>
  );
}

function PowerUpIcon({ type, className = 'w-4 h-4' }: { type: PowerUpType; className?: string }) {
  switch (type) {
    case 'jetpack':
      return <Flame className={`${className} shrink-0`} />;
    case 'magnet':
      return <Magnet className={`${className} shrink-0`} />;
    case 'sneakers':
      return <Zap className={`${className} shrink-0`} />;
    case 'multiplier':
      return <span className="font-display text-xs font-black italic leading-none">2×</span>;
  }
}

function formatNumber(n: number): string {
  return n.toLocaleString('pt-BR');
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SubwayGameEngine | null>(null);
  const [hud, setHud] = useState<GameHudSnapshot>(INITIAL_HUD);
  const [menuTab, setMenuTab] = useState<MenuTab>('none');
  const [wardrobeSubTab, setWardrobeSubTab] = useState<'skin' | 'board'>('skin');
  const [ranksSubTab, setRanksSubTab] = useState<'global' | 'local'>('global');
  const [globalMode, setGlobalMode] = useState<'classic' | 'nocoin'>('classic');
  const [showHints, setShowHints] = useState(true);

  // Firebase Auth, Cloud Sync & Global Chat state
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [classicBoard, setClassicBoard] = useState<ClassicLeaderboardRow[]>([]);
  const [noCoinBoard, setNoCoinBoard] = useState<NoCoinLeaderboardRow[]>([]);
  const [boardLoading, setBoardLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<GlobalChatRow[]>([]);
  const [chatLoading, setChatLoading] = useState(true);
  const [chatError, setChatError] = useState<string | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const syncTimerRef = useRef<number | null>(null);
  const userRef = useRef<FirebaseUser | null>(null);
  const authEpochRef = useRef(0);
  const noticeTimerRef = useRef<number | null>(null);
  const menuTabRef = useRef<MenuTab>('none');
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const chatBootedRef = useRef(false);

  const clearPendingSync = () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
  };

  const flashCloudNotice = (msg: string) => {
    setCloudNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => setCloudNotice(null), 4200);
  };

  const refreshLeaderboards = async (targetMode: 'classic' | 'nocoin' = globalMode) => {
    setBoardLoading(true);
    try {
      if (targetMode === 'classic') {
        const rows = await fetchClassicLeaderboard(15);
        setClassicBoard(rows);
      } else {
        const rows = await fetchNoCoinLeaderboard(15);
        setNoCoinBoard(rows);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('Quota exceeded')) {
        flashCloudNotice('Limite diário gratuito do banco atingido. Volta amanhã.');
      } else {
        flashCloudNotice('Não foi possível carregar o ranking online agora.');
      }
    } finally {
      setBoardLoading(false);
    }
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new SubwayGameEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    const scheduleCloudSync = (save: PersistentSave) => {
      const activeUser = userRef.current;
      if (!activeUser || auth.currentUser?.uid !== activeUser.uid) return;
      const epoch = authEpochRef.current;
      clearPendingSync();
      syncTimerRef.current = window.setTimeout(() => {
        syncTimerRef.current = null;
        const currentUser = userRef.current;
        if (
          !currentUser ||
          authEpochRef.current !== epoch ||
          auth.currentUser?.uid !== currentUser.uid
        ) {
          return;
        }
        syncCloudSave(currentUser, save).catch(() => {
          // Structured error already logged by handleFirestoreError
        });
      }, 1500);
    };

    engine.setCloudCallbacks(scheduleCloudSync, (payload) => {
      const activeUser = userRef.current;
      if (!activeUser || auth.currentUser?.uid !== activeUser.uid) return;
      const epoch = authEpochRef.current;
      clearPendingSync();
      void (async () => {
        try {
          await syncCloudSave(activeUser, payload.save);
          if (authEpochRef.current !== epoch || auth.currentUser?.uid !== activeUser.uid) return;
          if (payload.mode === 'classic' && payload.save.bestScore > 0) {
            await submitClassicLeaderboard(
              activeUser,
              payload.save.bestScore,
              payload.distance,
              payload.save.totalBurlas,
              payload.save.selectedSkin
            );
          } else if (payload.mode === 'nocoin' && payload.save.noCoinBestTimeMs > 0) {
            await submitNoCoinLeaderboard(
              activeUser,
              payload.save.noCoinBestTimeMs,
              payload.save.noCoinBestScore,
              payload.save.noCoinBestDistance,
              payload.burlas,
              payload.save.selectedSkin
            );
          }
        } catch (error) {
          const msg = error instanceof Error ? error.message : '';
          if (msg.includes('Quota exceeded')) {
            flashCloudNotice('Limite diário gratuito do banco atingido. Volta amanhã.');
          }
        }
      })();
    });

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      engine.setCloudCallbacks(null, null);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Auth readiness & automatic cloud merge on sign-in
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      const epoch = ++authEpochRef.current;
      setFbUser(user);
      userRef.current = user;
      setAuthReady(true);

      if (!user) {
        clearPendingSync();
        return;
      }

      if (engineRef.current) {
        void (async () => {
          try {
            const localSave = engineRef.current?.getSave();
            if (!localSave) return;
            const cloudData = await loadCloudSave(user);
            if (authEpochRef.current !== epoch || auth.currentUser?.uid !== user.uid) return;
            const merged = cloudData ? mergeSaves(localSave, cloudData) : localSave;
            engineRef.current?.applyExternalSave(merged);
            await syncCloudSave(user, merged, cloudData !== null);
            if (authEpochRef.current !== epoch || auth.currentUser?.uid !== user.uid) return;
            if (merged.bestScore > 0) {
              await submitClassicLeaderboard(
                user,
                merged.bestScore,
                merged.totalDistance > 0 ? Math.min(1000000, merged.totalDistance) : 0,
                merged.totalBurlas,
                merged.selectedSkin
              );
            }
            if (authEpochRef.current !== epoch || auth.currentUser?.uid !== user.uid) return;
            if (merged.noCoinBestTimeMs > 0) {
              await submitNoCoinLeaderboard(
                user,
                merged.noCoinBestTimeMs,
                merged.noCoinBestScore,
                merged.noCoinBestDistance,
                merged.totalBurlas,
                merged.selectedSkin
              );
            }
            if (authEpochRef.current === epoch && auth.currentUser?.uid === user.uid) {
              flashCloudNotice('Progresso sincronizado na nuvem!');
            }
          } catch (error) {
            if (authEpochRef.current !== epoch || auth.currentUser?.uid !== user.uid) return;
            const msg = error instanceof Error ? error.message : '';
            if (msg.includes('Quota exceeded')) {
              flashCloudNotice('Limite diário gratuito do banco atingido. Volta amanhã.');
            }
          }
        })();
      }
    });
    return unsubscribe;
  }, []);

  // Keep menuTabRef synced and clear unread chat count on open
  useEffect(() => {
    menuTabRef.current = menuTab;
    if (menuTab === 'chat') {
      setUnreadChatCount(0);
    }
  }, [menuTab]);

  // Live global chat stream while in menu
  useEffect(() => {
    if (hud.phase !== 'menu') return;
    setChatLoading(true);
    setChatError(null);
    const unsubscribe = subscribeGlobalChat(
      (rows) => {
        setChatLoading(false);
        setChatError(null);
        if (!chatBootedRef.current) {
          chatBootedRef.current = true;
          for (const r of rows) seenMsgIdsRef.current.add(r.id);
        } else {
          let newIncoming = 0;
          for (const r of rows) {
            if (!seenMsgIdsRef.current.has(r.id)) {
              seenMsgIdsRef.current.add(r.id);
              if (r.authorId !== userRef.current?.uid) newIncoming += 1;
            }
          }
          if (newIncoming > 0 && menuTabRef.current !== 'chat') {
            setUnreadChatCount((prev) => Math.min(99, prev + newIncoming));
          }
        }
        setChatMessages(rows);
      },
      (err) => {
        setChatLoading(false);
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('Quota exceeded')) {
          setChatError('Limite diário gratuito do banco atingido. Volta amanhã.');
        } else {
          setChatError('Não foi possível conectar ao chat global agora.');
        }
      },
      40
    );
    return unsubscribe;
  }, [hud.phase]);

  // Fetch public leaderboard on-demand when Recordes -> Global is opened
  useEffect(() => {
    if (menuTab === 'ranks' && ranksSubTab === 'global') {
      void refreshLeaderboards(globalMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuTab, ranksSubTab, globalMode]);

  useEffect(() => {
    if (hud.phase === 'playing') {
      setMenuTab('none');
      setShowHints(true);
      const timer = window.setTimeout(() => setShowHints(false), 5500);
      return () => window.clearTimeout(timer);
    }
  }, [hud.phase]);

  // Keep 3D menu preview synced when opening/closing Wardrobe ("Eu") tab
  useEffect(() => {
    if (hud.phase !== 'menu') {
      engineRef.current?.setMenuPreviewMode('none');
      return;
    }
    if (menuTab === 'me') {
      engineRef.current?.setMenuPreviewMode(wardrobeSubTab);
    } else {
      engineRef.current?.setMenuPreviewMode('none');
    }
  }, [hud.phase, menuTab, wardrobeSubTab]);

  const openAuthModal = () => {
    setAuthModalOpen(true);
  };

  const handleSignOut = async () => {
    try {
      authEpochRef.current += 1;
      userRef.current = null;
      clearPendingSync();
      await signOutUser();
      flashCloudNotice('Você saiu da conta na nuvem.');
    } catch {
      flashCloudNotice('Erro ao sair da conta.');
    }
  };

  const toggleTab = (tab: MenuTab) => {
    setMenuTab((prev) => (prev === tab ? 'none' : tab));
  };

  const handleStartFromMenu = () => {
    setMenuTab('none');
    engineRef.current?.startGame();
  };

  const crashTitle =
    hud.crashReason === 'coin'
      ? `Pegou uma moeda em ${formatStopwatch(hud.noCoinTimeMs)}!`
      : hud.crashReason === 'train'
        ? 'Atropelado pelo trem'
        : hud.crashReason === 'inspector'
          ? 'O guarda pegou você'
          : 'Bateu na barreira';

  const canRevive = !hud.revivedThisRun && hud.keys > 0 && hud.crashReason !== 'coin';
  const completedMissionsCount = hud.missions.filter((m) => m.completed).length;
  const activeModeBest = hud.mode === 'nocoin' ? hud.noCoinBestScore : hud.bestScore;
  const feverActive = hud.phase === 'playing' && hud.combo >= 4 && hud.comboTimer > 0;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#1e4a7a] text-white">
      {/* Dedicated WebGL container */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {/* WebGL unavailable fallback */}
      {hud.webglUnavailable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900 p-6 text-center">
          <div className="max-w-sm space-y-3 rounded-2xl bg-slate-800 p-8 shadow-2xl">
            <h1 className="font-display text-2xl font-black italic text-amber-400">
              WebGL indisponível
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Seu navegador não conseguiu iniciar a renderização 3D. Ative a aceleração de hardware e recarregue a página.
            </p>
          </div>
        </div>
      )}

      {/* Context lost banner */}
      {hud.contextLost && !hud.webglUnavailable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-6 text-center">
          <p className="text-base font-semibold text-white">Restaurando gráficos 3D…</p>
        </div>
      )}

      {/* ==================== REDESIGNED SUBWAY DASH START MENU ==================== */}
      {hud.phase === 'menu' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between menu-scrim">
          {/* Sleek Frosted Top Bar */}
          <div className="pointer-events-auto flex items-center justify-between gap-2 px-3 pt-3 sm:px-5 sm:pt-4">
            {/* Top-left: Settings + Account chip */}
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => toggleTab('settings')}
                aria-label="Configurações"
                className={`subway-plate flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 transition-all hover:scale-105 active:scale-95 cursor-pointer ${
                  menuTab === 'settings' ? 'ring-2 ring-amber-400 text-amber-300' : 'text-white'
                }`}
              >
                <Settings className="h-5 w-5" />
              </button>

              {authReady && (
                fbUser ? (
                  <button
                    type="button"
                    onClick={() => setMenuTab('settings')}
                    className="subway-plate flex h-11 items-center gap-2 rounded-xl border border-emerald-400/35 pl-2 pr-3 text-xs font-extrabold text-white transition-all hover:scale-105 active:scale-95 cursor-pointer min-w-0"
                    title="Conta conectada"
                  >
                    <span
                      className="h-6 w-6 shrink-0 rounded-lg border border-white/25"
                      style={{
                        background:
                          CHARACTER_SKINS.find((s) => s.id === hud.selectedSkin)?.swatch ||
                          CHARACTER_SKINS[0].swatch,
                      }}
                    />
                    <span className="truncate max-w-[96px] sm:max-w-[140px]">
                      {getDisplayUsername(fbUser)}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openAuthModal}
                    className="subway-plate flex h-11 items-center gap-1.5 rounded-xl border border-sky-400/45 px-3 sm:px-4 text-xs font-extrabold text-sky-200 transition-all hover:scale-105 hover:text-white active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <LogIn className="h-4 w-4 text-sky-300 shrink-0" />
                    <span>Entrar</span>
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => toggleTab('ranks')}
                className="subway-plate hidden lg:flex h-11 items-center gap-2 rounded-xl border border-white/15 px-3.5 text-sm font-extrabold text-white transition-all hover:scale-105 active:scale-95 cursor-pointer shrink-0"
                title="Ver recordes"
              >
                <Crown className="h-4 w-4 text-amber-400 shrink-0" />
                <span className="tabular-nums">{formatNumber(hud.bestScore)}</span>
                <span className="text-white/30">·</span>
                <span className="font-display text-xs font-black italic text-sky-300">
                  {hud.baseMultiplier}×
                </span>
              </button>
            </div>

            {/* Top-right: Keys · Coins · Hoverboards */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMenuTab('shop')}
                className="subway-plate flex h-11 items-center gap-1.5 rounded-xl border border-white/15 pl-2.5 pr-1.5 text-sm font-extrabold text-white transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                title="Comprar chaves na loja"
              >
                <KeyRound className="h-4 w-4 text-cyan-300 shrink-0" />
                <span className="tabular-nums min-w-[18px] text-center">{formatNumber(hud.keys)}</span>
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500 text-slate-950">
                  <Plus className="h-3.5 w-3.5 stroke-[3]" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMenuTab('shop')}
                className="subway-plate flex h-11 items-center gap-1.5 rounded-xl border border-white/15 pl-2.5 pr-1.5 text-sm font-extrabold text-white transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                title="Abrir loja"
              >
                <CoinGlyph className="h-5 w-5 shrink-0" />
                <span className="tabular-nums min-w-[24px] text-center">{formatNumber(hud.totalCoins)}</span>
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500 text-slate-950">
                  <Plus className="h-3.5 w-3.5 stroke-[3]" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMenuTab('shop')}
                className="subway-plate hidden sm:flex h-11 items-center gap-1.5 rounded-xl border border-white/15 pl-2.5 pr-1.5 text-sm font-extrabold text-white transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                title="Comprar pranchas na loja"
              >
                <Shield className="h-4 w-4 text-lime-300 shrink-0" />
                <span className="tabular-nums min-w-[18px] text-center">{formatNumber(hud.hoverboards)}</span>
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500 text-slate-950">
                  <Plus className="h-3.5 w-3.5 stroke-[3]" />
                </span>
              </button>
            </div>
          </div>

          {/* Transient cloud sync notice */}
          {cloudNotice && (
            <div className="pointer-events-none fixed left-1/2 top-16 -translate-x-1/2 z-40 rounded-xl border border-emerald-400/40 bg-slate-950/90 px-4 py-2 text-xs font-bold text-emerald-200 shadow-lg whitespace-nowrap">
              {cloudNotice}
            </div>
          )}

          {/* Center live showcase: crafted emblem, mode switch, left quick rail, bold hero PLAY button */}
          {menuTab === 'none' && (
            <div className="pointer-events-none relative flex flex-1 flex-col items-center justify-between px-4 py-2 sm:py-4">
              {/* Quiet Left Quick Rail on idle screen */}
              <div className="pointer-events-auto absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 hidden sm:flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => setMenuTab('chat')}
                  className="subway-plate relative flex h-12 w-12 items-center justify-center rounded-xl border border-white/15 text-sky-300 transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                  aria-label="Abrir chat global"
                  title="Chat global"
                >
                  <MessageCircle className="h-5 w-5" />
                  {unreadChatCount > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black text-white shadow">
                      {unreadChatCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRanksSubTab('global');
                    setMenuTab('ranks');
                  }}
                  className="subway-plate flex h-12 w-12 items-center justify-center rounded-xl border border-white/15 text-amber-300 transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                  aria-label="Abrir ranking online"
                  title="Ranking online"
                >
                  <Globe className="h-5 w-5" />
                </button>
              </div>

              {/* Crafted Subway Dash Street-Art Emblem + Mode Selector */}
              <div className="flex flex-col items-center gap-3 mt-1 sm:mt-2">
                <div className="relative -rotate-2 select-none flex flex-col items-center">
                  {/* Decorative speed slashes behind wordmark */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-x-8 top-1/2 -z-10 h-6 -translate-y-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-amber-400/25 to-transparent blur-sm"
                  />
                  <span className="subway-logo-top font-display text-6xl sm:text-7xl md:text-[5.5rem] font-black italic tracking-tight leading-[0.84]">
                    SUBWAY
                  </span>
                  <div className="-mt-2 sm:-mt-3 flex items-center gap-2 rotate-1">
                    <span className="subway-logo-bottom dash-badge btn-shimmer inline-flex items-center rounded-xl px-6 sm:px-8 py-1 font-display text-2xl sm:text-4xl font-black italic tracking-[0.12em] text-white border-[3px] border-slate-950">
                      DASH
                    </span>
                  </div>
                </div>

                {/* Tactile frosted mode rail */}
                <div className="pointer-events-auto subway-plate inline-flex items-center gap-1 rounded-xl border border-white/15 p-1">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.setMode('classic')}
                    className={`rounded-lg px-4 py-1.5 text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer ${
                      hud.mode === 'classic'
                        ? 'bg-amber-400 text-slate-950 shadow-sm'
                        : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    Clássico
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.setMode('nocoin')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer ${
                      hud.mode === 'nocoin'
                        ? 'bg-rose-500 text-white shadow-sm'
                        : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    <Ban className="h-3.5 w-3.5 shrink-0" />
                    No Coin
                  </button>
                </div>
              </div>

              {/* Open canvas tap target + crisp dominant hero PLAY CTA */}
              <div className="pointer-events-auto flex w-full flex-1 flex-col items-center justify-end gap-2.5 pb-2 sm:pb-4">
                <button
                  type="button"
                  onClick={handleStartFromMenu}
                  aria-label="Jogar agora"
                  className={`btn-shimmer animate-play-float inline-flex items-center justify-center gap-3 rounded-2xl border-[3px] border-slate-950 px-10 sm:px-14 py-3.5 sm:py-4 font-display text-2xl sm:text-3xl font-black italic tracking-wide transition-transform hover:scale-[1.04] active:translate-y-1 cursor-pointer whitespace-nowrap ${
                    hud.mode === 'nocoin'
                      ? 'hero-play-nocoin text-white'
                      : 'hero-play-classic text-slate-950'
                  }`}
                >
                  <Play className="h-6 w-6 sm:h-7 sm:w-7 fill-current shrink-0" />
                  {hud.mode === 'nocoin' ? 'JOGAR NO COIN' : 'JOGAR'}
                </button>

                <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-xs sm:text-sm font-bold text-white/95 hud-text-shadow tabular-nums">
                  {hud.mode === 'nocoin' ? (
                    <>
                      <span className="text-emerald-300">PB {formatStopwatch(hud.noCoinBestTimeMs)}</span>
                      <span className="text-white/45" aria-hidden="true">·</span>
                      <span>Recorde {formatNumber(hud.noCoinBestScore)}</span>
                      <span className="text-white/45" aria-hidden="true">·</span>
                      <span className="text-cyan-200">{formatNumber(hud.totalBurlas)} burlas</span>
                    </>
                  ) : (
                    <>
                      <span className="text-amber-300">Recorde {formatNumber(hud.bestScore)}</span>
                      <span className="text-white/45" aria-hidden="true">·</span>
                      <span className="text-sky-200">Multiplicador {hud.baseMultiplier}×</span>
                      <span className="text-white/45" aria-hidden="true">·</span>
                      <span>{formatNumber(hud.totalRuns)} corridas</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Active Drawer Panel (keeps 3D runner clearly visible above on "Eu"!) */}
          {menuTab !== 'none' && (
            <div className="pointer-events-auto flex flex-1 flex-col items-center justify-end px-3 pb-3 sm:px-6 sm:pb-4 overflow-hidden">
              <div
                className={`animate-modal-pop w-full max-w-lg rounded-2xl border border-white/15 bg-slate-950/88 backdrop-blur-xl shadow-2xl overflow-hidden flex flex-col ${
                  menuTab === 'me' ? 'max-h-[46vh]' : 'max-h-[70vh]'
                }`}
              >
                {/* Drawer Header */}
                <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/55 px-4 py-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {menuTab === 'missions' && <Target className="h-5 w-5 text-lime-400 shrink-0" />}
                    {menuTab === 'me' && <User className="h-5 w-5 text-sky-400 shrink-0" />}
                    {menuTab === 'shop' && <ShoppingBag className="h-5 w-5 text-amber-400 shrink-0" />}
                    {menuTab === 'ranks' && <Trophy className="h-5 w-5 text-yellow-400 shrink-0" />}
                    {menuTab === 'chat' && <MessageCircle className="h-5 w-5 text-sky-300 shrink-0" />}
                    {menuTab === 'settings' && <Settings className="h-5 w-5 text-slate-300 shrink-0" />}
                    <h2 className="font-display text-lg sm:text-xl font-black italic text-white truncate">
                      {menuTab === 'missions' && 'Missões'}
                      {menuTab === 'me' && 'Eu'}
                      {menuTab === 'shop' && 'Loja'}
                      {menuTab === 'ranks' && 'Recordes'}
                      {menuTab === 'chat' && 'Chat Global'}
                      {menuTab === 'settings' && 'Configurações'}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleStartFromMenu}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 font-display text-xs font-black italic text-slate-950 transition-colors hover:bg-amber-300 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Jogar
                    </button>
                    <button
                      type="button"
                      onClick={() => setMenuTab('none')}
                      aria-label="Fechar painel"
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Drawer Body */}
                <div className="overflow-y-auto p-4 space-y-3">
                  {/* MISSÕES */}
                  {menuTab === 'missions' && (
                    <>
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-300 px-1">
                        <span>Multiplicador atual: <strong className="text-amber-300">{hud.baseMultiplier}×</strong></span>
                        <span>{completedMissionsCount}/{hud.missions.length} concluídas</span>
                      </div>
                      <div className="space-y-2.5">
                        {hud.missions.map((m) => {
                          const pct = Math.max(0, Math.min(100, (m.progress / m.target) * 100));
                          return (
                            <div
                              key={m.id}
                              className={`rounded-xl border p-3 ${
                                m.completed
                                  ? 'border-emerald-500/40 bg-emerald-950/35'
                                  : 'border-white/10 bg-slate-800/75'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-bold text-white">{m.title}</span>
                                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-300 shrink-0 tabular-nums">
                                  {m.completed ? (
                                    <>
                                      <Check className="h-4 w-4 text-emerald-400" />
                                      <span className="text-emerald-300">Feito</span>
                                    </>
                                  ) : (
                                    <>
                                      <CoinGlyph className="h-4 w-4" />+{m.rewardCoins}
                                    </>
                                  )}
                                </span>
                              </div>
                              <div className="mt-2 flex items-center gap-2">
                                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-950/80">
                                  <div
                                    className={`h-full rounded-full transition-[width] duration-300 ${
                                      m.completed ? 'bg-emerald-400' : 'bg-lime-400'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="text-xs font-bold tabular-nums text-slate-300 w-14 text-right">
                                  {m.progress}/{m.target}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}

                  {/* EU (Personagens & Pranchas) */}
                  {menuTab === 'me' && (
                    <>
                      <div className="flex gap-1.5 rounded-xl bg-slate-950/70 p-1">
                        <button
                          type="button"
                          onClick={() => setWardrobeSubTab('skin')}
                          className={`flex-1 rounded-lg py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                            wardrobeSubTab === 'skin'
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Personagens
                        </button>
                        <button
                          type="button"
                          onClick={() => setWardrobeSubTab('board')}
                          className={`flex-1 rounded-lg py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                            wardrobeSubTab === 'board'
                              ? 'bg-cyan-400 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Pranchas
                        </button>
                      </div>

                      {wardrobeSubTab === 'skin' ? (
                        <div className="grid grid-cols-2 gap-2.5">
                          {CHARACTER_SKINS.map((skin) => {
                            const unlocked = hud.unlockedSkins.includes(skin.id);
                            const selected = hud.selectedSkin === skin.id;
                            const canBuy = hud.totalCoins >= skin.cost;
                            return (
                              <button
                                key={skin.id}
                                type="button"
                                onClick={() => engineRef.current?.selectOrBuySkin(skin.id)}
                                disabled={!unlocked && !canBuy}
                                className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-transform active:scale-95 ${
                                  selected
                                    ? 'border-amber-400 bg-sky-950/70'
                                    : unlocked
                                      ? 'border-white/15 bg-slate-800/80 hover:bg-slate-800 cursor-pointer'
                                      : canBuy
                                        ? 'border-white/10 bg-slate-800/60 hover:bg-slate-800 cursor-pointer'
                                        : 'border-white/5 bg-slate-900/60 opacity-60 cursor-not-allowed'
                                }`}
                              >
                                <span
                                  className="h-10 w-10 shrink-0 rounded-xl border-2 border-white/25"
                                  style={{ background: skin.swatch }}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-sm font-extrabold text-white">{skin.name}</div>
                                  <div className="text-xs font-bold">
                                    {selected ? (
                                      <span className="text-amber-300">Equipado</span>
                                    ) : unlocked ? (
                                      <span className="text-sky-300">Selecionar</span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-amber-300 tabular-nums">
                                        <CoinGlyph className="h-3.5 w-3.5" />
                                        {skin.cost}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2.5">
                          {BOARD_SKINS.map((board) => {
                            const unlocked = hud.unlockedBoards.includes(board.id);
                            const selected = hud.selectedBoard === board.id;
                            const canBuy = hud.totalCoins >= board.cost;
                            return (
                              <button
                                key={board.id}
                                type="button"
                                onClick={() => engineRef.current?.selectOrBuyBoard(board.id)}
                                disabled={!unlocked && !canBuy}
                                className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-transform active:scale-95 ${
                                  selected
                                    ? 'border-cyan-300 bg-cyan-950/60'
                                    : unlocked
                                      ? 'border-white/15 bg-slate-800/80 hover:bg-slate-800 cursor-pointer'
                                      : canBuy
                                        ? 'border-white/10 bg-slate-800/60 hover:bg-slate-800 cursor-pointer'
                                        : 'border-white/5 bg-slate-900/60 opacity-60 cursor-not-allowed'
                                }`}
                              >
                                <span
                                  className="h-10 w-10 shrink-0 rounded-xl border-2 border-white/25"
                                  style={{ background: board.swatch }}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-sm font-extrabold text-white">{board.name}</div>
                                  <div className="text-xs font-bold">
                                    {selected ? (
                                      <span className="text-cyan-300">Equipada</span>
                                    ) : unlocked ? (
                                      <span className="text-sky-300">Selecionar</span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-amber-300 tabular-nums">
                                        <CoinGlyph className="h-3.5 w-3.5" />
                                        {board.cost}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}

                  {/* LOJA */}
                  {menuTab === 'shop' && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <button
                          type="button"
                          onClick={() => engineRef.current?.buyHoverboard()}
                          disabled={hud.totalCoins < GAME_CONFIG.hoverboardCost}
                          className="flex flex-col items-center gap-1.5 rounded-xl border border-white/10 bg-slate-800/80 p-3 text-center transition-transform hover:bg-slate-800 active:scale-95 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Shield className="h-6 w-6 text-lime-400" />
                          <span className="text-sm font-extrabold text-white">+1 Prancha</span>
                          <span className="inline-flex items-center gap-1 text-xs font-black text-amber-300 tabular-nums">
                            <CoinGlyph className="h-3.5 w-3.5" />
                            {GAME_CONFIG.hoverboardCost}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => engineRef.current?.buyHoverboardPack()}
                          disabled={hud.totalCoins < GAME_CONFIG.hoverboardPackCost}
                          className="flex flex-col items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-slate-800/80 p-3 text-center transition-transform hover:bg-slate-800 active:scale-95 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Shield className="h-6 w-6 text-cyan-300" />
                          <span className="text-sm font-extrabold text-white">+{GAME_CONFIG.hoverboardPackSize} Pranchas</span>
                          <span className="inline-flex items-center gap-1 text-xs font-black text-amber-300 tabular-nums">
                            <CoinGlyph className="h-3.5 w-3.5" />
                            {GAME_CONFIG.hoverboardPackCost}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => engineRef.current?.buyKey()}
                          disabled={hud.totalCoins < GAME_CONFIG.keyCost}
                          className="flex flex-col items-center gap-1.5 rounded-xl border border-white/10 bg-slate-800/80 p-3 text-center transition-transform hover:bg-slate-800 active:scale-95 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <KeyRound className="h-6 w-6 text-cyan-400" />
                          <span className="text-sm font-extrabold text-white">+1 Chave</span>
                          <span className="inline-flex items-center gap-1 text-xs font-black text-amber-300 tabular-nums">
                            <CoinGlyph className="h-3.5 w-3.5" />
                            {GAME_CONFIG.keyCost}
                          </span>
                        </button>
                      </div>

                      <div className="pt-1 text-xs font-bold text-slate-400">Melhorias de poderes</div>
                      <div className="space-y-2">
                        {(['jetpack', 'magnet', 'sneakers', 'multiplier'] as PowerUpType[]).map((type) => {
                          const level = hud.powerLevels[type] || 1;
                          const maxed = level >= GAME_CONFIG.maxPowerLevel;
                          const cost = getPowerUpUpgradeCost(level);
                          const color = GAME_CONFIG.powerUpColors[type];
                          return (
                            <div
                              key={type}
                              className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-800/75 px-3 py-2.5"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-950/70"
                                  style={{ color }}
                                >
                                  <PowerUpIcon type={type} className="h-5 w-5" />
                                </span>
                                <div className="min-w-0">
                                  <div className="text-sm font-extrabold text-white truncate">
                                    {GAME_CONFIG.powerUpLabels[type]}
                                  </div>
                                  <div className="mt-1 flex items-center gap-1">
                                    {Array.from({ length: GAME_CONFIG.maxPowerLevel }).map((_, i) => (
                                      <span
                                        key={i}
                                        className="h-1.5 w-4 rounded-full"
                                        style={{ backgroundColor: i < level ? color : 'rgba(255,255,255,0.16)' }}
                                      />
                                    ))}
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => engineRef.current?.upgradePowerUp(type)}
                                disabled={maxed || hud.totalCoins < cost}
                                className={`shrink-0 rounded-lg px-3 py-2 text-xs font-black tabular-nums ${
                                  maxed
                                    ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                                    : hud.totalCoins >= cost
                                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                                      : 'bg-slate-700/70 text-slate-400 cursor-not-allowed'
                                }`}
                              >
                                {maxed ? 'Máx.' : (
                                  <span className="inline-flex items-center gap-1">
                                    <CoinGlyph className="h-3.5 w-3.5" />
                                    {cost}
                                  </span>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}

                  {/* RECORDES (Global Online + Meus Recordes) */}
                  {menuTab === 'ranks' && (
                    <>
                      <div className="flex gap-1.5 rounded-xl bg-slate-950/70 p-1">
                        <button
                          type="button"
                          onClick={() => setRanksSubTab('global')}
                          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                            ranksSubTab === 'global'
                              ? 'bg-amber-400 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          <Globe className="h-4 w-4 shrink-0" />
                          Ranking Online
                        </button>
                        <button
                          type="button"
                          onClick={() => setRanksSubTab('local')}
                          className={`flex-1 rounded-lg py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                            ranksSubTab === 'local'
                              ? 'bg-sky-400 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Meus Recordes
                        </button>
                      </div>

                      {ranksSubTab === 'global' ? (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="inline-flex gap-1 rounded-lg bg-slate-800/80 p-1">
                              <button
                                type="button"
                                onClick={() => setGlobalMode('classic')}
                                className={`rounded-md px-3 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
                                  globalMode === 'classic'
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'text-slate-300 hover:text-white'
                                }`}
                              >
                                Clássico
                              </button>
                              <button
                                type="button"
                                onClick={() => setGlobalMode('nocoin')}
                                className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
                                  globalMode === 'nocoin'
                                    ? 'bg-rose-500 text-white'
                                    : 'text-slate-300 hover:text-white'
                                }`}
                              >
                                <Ban className="h-3 w-3" />
                                No Coin
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => void refreshLeaderboards(globalMode)}
                              disabled={boardLoading}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-800/80 px-2.5 py-1.5 text-xs font-bold text-sky-300 hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                              title="Atualizar ranking"
                            >
                              <RotateCcw className={`h-3.5 w-3.5 ${boardLoading ? 'animate-spin' : ''}`} />
                              Atualizar
                            </button>
                          </div>

                          {!fbUser && authReady && (
                            <button
                              type="button"
                              onClick={openAuthModal}
                              className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-400/40 bg-sky-950/45 px-3 py-2.5 text-xs font-extrabold text-sky-200 hover:bg-sky-900/50 cursor-pointer"
                            >
                              <LogIn className="h-4 w-4 shrink-0" />
                              Entrar ou criar conta para aparecer no ranking
                            </button>
                          )}

                          {boardLoading ? (
                            <p className="rounded-xl bg-slate-800/50 p-5 text-center text-sm text-slate-300">
                              Carregando ranking global…
                            </p>
                          ) : globalMode === 'classic' ? (
                            classicBoard.length === 0 ? (
                              <p className="rounded-xl bg-slate-800/50 p-5 text-center text-sm text-slate-300">
                                Ninguém entrou no ranking Clássico ainda. Seja o primeiro!
                              </p>
                            ) : (
                              <div className="space-y-1.5">
                                {classicBoard.map((row, idx) => {
                                  const isMe = fbUser?.uid === row.userId;
                                  const skinSwatch =
                                    CHARACTER_SKINS.find((s) => s.id === row.skinId)?.swatch ||
                                    CHARACTER_SKINS[0].swatch;
                                  return (
                                    <div
                                      key={row.userId}
                                      className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm border ${
                                        isMe
                                          ? 'border-amber-400/60 bg-amber-950/35'
                                          : 'border-white/5 bg-slate-800/75'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <span
                                          className={`font-display text-base font-black italic w-6 shrink-0 ${
                                            idx === 0
                                              ? 'text-yellow-300'
                                              : idx === 1
                                                ? 'text-slate-200'
                                                : idx === 2
                                                  ? 'text-amber-500'
                                                  : 'text-slate-400'
                                          }`}
                                        >
                                          #{idx + 1}
                                        </span>
                                        <span
                                          className="h-6 w-6 rounded-lg border border-white/20 shrink-0"
                                          style={{ background: skinSwatch }}
                                        />
                                        <span className="truncate font-extrabold text-white">
                                          {row.playerName}
                                          {isMe ? ' (Você)' : ''}
                                        </span>
                                      </div>
                                      <div className="text-right shrink-0 ml-2 tabular-nums">
                                        <div className="font-display text-base font-black italic text-amber-300 leading-tight">
                                          {formatNumber(row.score)}
                                        </div>
                                        <div className="text-[10px] font-semibold text-slate-400">
                                          {formatNumber(row.burlas)} burlas
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )
                          ) : noCoinBoard.length === 0 ? (
                            <p className="rounded-xl bg-rose-950/25 border border-rose-500/20 p-5 text-center text-sm text-slate-300">
                              Ninguém marcou tempo no ranking No Coin ainda. Seja o primeiro!
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {noCoinBoard.map((row, idx) => {
                                const isMe = fbUser?.uid === row.userId;
                                const skinSwatch =
                                  CHARACTER_SKINS.find((s) => s.id === row.skinId)?.swatch ||
                                  CHARACTER_SKINS[0].swatch;
                                return (
                                  <div
                                    key={row.userId}
                                    className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm border ${
                                      isMe
                                        ? 'border-emerald-400/60 bg-emerald-950/35'
                                        : 'border-rose-500/20 bg-rose-950/25'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <span
                                        className={`font-display text-base font-black italic w-6 shrink-0 ${
                                          idx === 0
                                            ? 'text-yellow-300'
                                            : idx === 1
                                              ? 'text-slate-200'
                                              : idx === 2
                                                ? 'text-amber-500'
                                                : 'text-slate-400'
                                        }`}
                                      >
                                        #{idx + 1}
                                      </span>
                                      <span
                                        className="h-6 w-6 rounded-lg border border-white/20 shrink-0"
                                        style={{ background: skinSwatch }}
                                      />
                                      <span className="truncate font-extrabold text-white">
                                        {row.playerName}
                                        {isMe ? ' (Você)' : ''}
                                      </span>
                                    </div>
                                    <div className="text-right shrink-0 ml-2 tabular-nums">
                                      <div className="font-display text-base font-black italic text-emerald-300 leading-tight">
                                        {formatStopwatch(row.timeMs)}
                                      </div>
                                      <div className="text-[10px] font-semibold text-rose-200/80">
                                        {formatNumber(row.distance)} m · {row.burlas} burlas
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                            <div className="rounded-xl bg-slate-800/75 p-2.5">
                              <div className="text-[11px] font-semibold text-slate-400">Clássico</div>
                              <div className="font-display text-lg font-black italic text-amber-300 tabular-nums">
                                {formatNumber(hud.bestScore)}
                              </div>
                            </div>
                            <div className="rounded-xl bg-rose-950/45 border border-rose-500/25 p-2.5">
                              <div className="text-[11px] font-semibold text-rose-200">No Coin</div>
                              <div className="font-display text-lg font-black italic text-rose-300 tabular-nums">
                                {formatNumber(hud.noCoinBestScore)}
                              </div>
                            </div>
                            <div className="rounded-xl bg-slate-800/75 p-2.5">
                              <div className="text-[11px] font-semibold text-slate-400">Burlas</div>
                              <div className="font-display text-lg font-black italic text-cyan-300 tabular-nums">
                                {formatNumber(hud.totalBurlas)}
                              </div>
                            </div>
                            <div className="rounded-xl bg-slate-800/75 p-2.5">
                              <div className="text-[11px] font-semibold text-slate-400">Distância</div>
                              <div className="font-display text-lg font-black italic text-sky-200 tabular-nums">
                                {formatNumber(hud.totalDistance)} m
                              </div>
                            </div>
                          </div>

                          <div className="pt-1 text-xs font-bold text-slate-400">Suas 5 melhores corridas</div>
                          {hud.topRuns.length === 0 ? (
                            <p className="rounded-xl bg-slate-800/50 p-4 text-center text-sm text-slate-300">
                              Nenhuma corrida registrada ainda. Toque em Jogar para estrear o placar!
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {hud.topRuns.map((run, idx) => (
                                <div
                                  key={`${run.score}-${idx}`}
                                  className="flex items-center justify-between rounded-xl bg-slate-800/75 px-3 py-2 text-sm"
                                >
                                  <div className="flex items-center gap-3">
                                    <span
                                      className={`font-display text-base font-black italic w-6 ${
                                        idx === 0 ? 'text-amber-300' : 'text-slate-400'
                                      }`}
                                    >
                                      #{idx + 1}
                                    </span>
                                    <span className="font-display text-base font-black italic text-white tabular-nums">
                                      {formatNumber(run.score)}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-300 tabular-nums">
                                    <span>{run.distance} m</span>
                                    <span className="text-white/30">·</span>
                                    <span className="inline-flex items-center gap-1 text-amber-300">
                                      <CoinGlyph className="h-3.5 w-3.5" />
                                      {run.coins}
                                    </span>
                                    <span className="text-slate-400">{run.date}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="pt-2 flex items-center justify-between text-xs font-bold text-rose-300">
                            <span>Histórico No Coin</span>
                            <span className="inline-flex items-center gap-1 tabular-nums text-emerald-300">
                              <Timer className="h-3.5 w-3.5" />
                              PB {formatStopwatch(hud.noCoinBestTimeMs)}
                            </span>
                          </div>
                          {hud.noCoinHistory.length === 0 ? (
                            <p className="rounded-xl bg-rose-950/25 border border-rose-500/20 p-3 text-center text-xs text-slate-300">
                              Nenhuma tentativa No Coin ainda. O cronômetro para no exato instante em que você tocar em uma moeda.
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {hud.noCoinHistory.map((item, idx) => {
                                const reasonLabel =
                                  item.reason === 'coin'
                                    ? 'Moeda'
                                    : item.reason === 'train'
                                      ? 'Trem'
                                      : item.reason === 'inspector'
                                        ? 'Guarda'
                                        : 'Barreira';
                                return (
                                  <div
                                    key={`${item.timeMs}-${item.date}-${idx}`}
                                    className="flex items-center justify-between rounded-xl bg-rose-950/30 border border-rose-500/20 px-3 py-2 text-xs"
                                  >
                                    <div className="flex items-center gap-2.5">
                                      <span className="font-display text-sm sm:text-base font-black italic text-white tabular-nums">
                                        {formatStopwatch(item.timeMs)}
                                      </span>
                                      <span
                                        className={`font-bold ${
                                          item.reason === 'coin' ? 'text-rose-300' : 'text-amber-200'
                                        }`}
                                      >
                                        {reasonLabel}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2 font-semibold text-slate-300 tabular-nums">
                                      <span>{item.distance} m</span>
                                      <span className="text-white/25">·</span>
                                      <span className="text-cyan-300">{item.burlas} burlas</span>
                                      <span className="hidden sm:inline text-slate-400">{item.date}</span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )}

                  {/* CHAT GLOBAL */}
                  {menuTab === 'chat' && (
                    <GlobalChatPanel
                      messages={chatMessages}
                      user={fbUser}
                      selectedSkin={hud.selectedSkin}
                      bestScore={hud.bestScore}
                      loading={chatLoading}
                      error={chatError}
                      onOpenAuth={openAuthModal}
                    />
                  )}

                  {/* CONFIGURAÇÕES */}
                  {menuTab === 'settings' && (
                    <div className="space-y-3">
                      {/* Conta na Nuvem (Nome + Senha / Google) */}
                      <div className="rounded-xl border border-emerald-400/25 bg-slate-900/80 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-sm font-extrabold text-white">
                            <Cloud className={`h-4 w-4 ${fbUser ? 'text-emerald-400' : 'text-slate-400'}`} />
                            Conta Online
                          </span>
                          <span className={`text-xs font-bold ${fbUser ? 'text-emerald-300' : 'text-slate-400'}`}>
                            {fbUser ? 'Conectada' : 'Offline'}
                          </span>
                        </div>
                        {fbUser ? (
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="h-8 w-8 shrink-0 rounded-lg border border-white/20"
                                style={{
                                  background:
                                    CHARACTER_SKINS.find((s) => s.id === hud.selectedSkin)?.swatch ||
                                    CHARACTER_SKINS[0].swatch,
                                }}
                              />
                              <div className="min-w-0">
                                <div className="truncate text-sm font-extrabold text-white">
                                  {getDisplayUsername(fbUser)}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  Progresso sincronizado online
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={handleSignOut}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-950/70 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-900 cursor-pointer"
                            >
                              <LogOut className="h-3.5 w-3.5" />
                              Sair
                            </button>
                          </div>
                        ) : (
                          <>
                            <p className="text-xs leading-relaxed text-slate-300">
                              Crie sua conta com nome e senha para salvar progresso na nuvem, conversar no chat global e disputar o ranking.
                            </p>
                            <button
                              type="button"
                              onClick={openAuthModal}
                              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300 cursor-pointer"
                            >
                              <LogIn className="h-4 w-4" />
                              Entrar ou criar conta
                            </button>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => engineRef.current?.toggleMute()}
                        className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-slate-800/80 px-4 py-3 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          {hud.muted ? <VolumeX className="h-5 w-5 text-slate-400" /> : <Volume2 className="h-5 w-5 text-emerald-400" />}
                          Efeitos sonoros
                        </span>
                        <span className={hud.muted ? 'text-slate-400' : 'text-emerald-300'}>
                          {hud.muted ? 'Desligado' : 'Ligado'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => engineRef.current?.toggleMusic()}
                        className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-slate-800/80 px-4 py-3 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Music className={`h-5 w-5 ${hud.musicMuted ? 'text-slate-400' : 'text-sky-400'}`} />
                          Trilha sonora
                        </span>
                        <span className={hud.musicMuted ? 'text-slate-400' : 'text-sky-300'}>
                          {hud.musicMuted ? 'Desligada' : 'Ligada'}
                        </span>
                      </button>

                      <div className="rounded-xl border border-white/10 bg-slate-800/50 p-3.5 text-xs leading-relaxed text-slate-300 space-y-1">
                        <div className="font-bold text-white">Controles e Burlas</div>
                        <p>Setas ou WASD: desviar, pular e rolar (deslize no celular).</p>
                        <p><strong>Cancelamento:</strong> aperte ↑ durante a rolagem ou ↓ no ar para cair rápido.</p>
                        <p><strong>Salto de borda:</strong> pule logo após sair do teto de um trem.</p>
                        <p><strong>R:</strong> reiniciar rápido · <strong>Shift / E:</strong> prancha · <strong>P:</strong> pausar.</p>
                      </div>

                      <button
                        type="button"
                        onClick={() => engineRef.current?.resetBestScore()}
                        className="w-full rounded-xl border border-red-500/30 bg-red-950/40 px-4 py-2.5 text-xs font-bold text-red-200 hover:bg-red-950/70 cursor-pointer"
                      >
                        Zerar recordes e missões
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Refined Frosted 5-Tab Bottom Navigation Dock */}
          <div className="pointer-events-auto menu-dock border-t border-white/15 px-2 py-2 sm:px-4">
            <div className="mx-auto flex max-w-xl items-center justify-between gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => toggleTab('missions')}
                className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-2 px-1 transition-all active:scale-95 cursor-pointer ${
                  menuTab === 'missions'
                    ? 'bg-lime-400 text-slate-950 shadow-sm'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Target className="h-5 w-5" />
                <span className="text-[11px] font-extrabold whitespace-nowrap">Missões</span>
              </button>

              <button
                type="button"
                onClick={() => toggleTab('me')}
                className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-2 px-1 transition-all active:scale-95 cursor-pointer ${
                  menuTab === 'me'
                    ? 'bg-sky-400 text-slate-950 shadow-sm'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <User className="h-5 w-5" />
                <span className="text-[11px] font-extrabold whitespace-nowrap">Eu</span>
              </button>

              <button
                type="button"
                onClick={() => toggleTab('shop')}
                className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-2 px-1 transition-all active:scale-95 cursor-pointer ${
                  menuTab === 'shop'
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <ShoppingBag className="h-5 w-5" />
                <span className="text-[11px] font-extrabold whitespace-nowrap">Loja</span>
              </button>

              <button
                type="button"
                onClick={() => toggleTab('ranks')}
                className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-2 px-1 transition-all active:scale-95 cursor-pointer ${
                  menuTab === 'ranks'
                    ? 'bg-yellow-300 text-slate-950 shadow-sm'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Trophy className="h-5 w-5" />
                <span className="text-[11px] font-extrabold whitespace-nowrap">Recordes</span>
              </button>

              <button
                type="button"
                onClick={() => toggleTab('chat')}
                className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-2 px-1 transition-all active:scale-95 cursor-pointer ${
                  menuTab === 'chat'
                    ? 'bg-cyan-400 text-slate-950 shadow-sm'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <MessageCircle className="h-5 w-5" />
                <span className="text-[11px] font-extrabold whitespace-nowrap">Chat</span>
                {unreadChatCount > 0 && menuTab !== 'chat' && (
                  <span className="absolute right-2 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white">
                    {unreadChatCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle crimson danger flash vignette when touching a coin in No Coin mode */}
      {hud.phase === 'gameover' && hud.crashReason === 'coin' && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background: 'radial-gradient(circle at center, transparent 42%, rgba(239, 68, 68, 0.48) 100%)',
          }}
        />
      )}

      {/* Revive 3-2-1 Countdown */}
      {hud.phase === 'playing' && hud.reviveCountdown > 0 && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center">
          <span
            key={hud.reviveCountdown}
            className="animate-countdown-pop font-display text-8xl font-black italic text-amber-300 subway-logo-top tabular-nums"
          >
            {hud.reviveCountdown}
          </span>
        </div>
      )}

      {/* Subtle high-speed edge vignette during fast runs */}
      {hud.phase === 'playing' && hud.speedRatio > 0.2 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-200"
          style={{
            opacity: Math.min(0.48, (hud.speedRatio - 0.2) * 0.62),
            background:
              hud.hoverboardActive
                ? 'radial-gradient(circle at center, transparent 60%, rgba(34, 211, 238, 0.4) 100%)'
                : 'radial-gradient(circle at center, transparent 62%, rgba(14, 165, 233, 0.36) 100%)',
          }}
        />
      )}

      {/* Fever mode gold/cyan aura pulse */}
      {feverActive && (
        <div
          className="pointer-events-none fixed inset-0 z-10 animate-fever-pulse"
          style={{
            background:
              'radial-gradient(circle at center, transparent 58%, rgba(250, 204, 21, 0.26) 84%, rgba(34, 211, 238, 0.38) 100%)',
          }}
        />
      )}

      {/* Inspector close danger vignette pulse after stumbling */}
      {hud.phase === 'playing' && hud.inspectorClose && (
        <div
          className="pointer-events-none fixed inset-0 z-10 animate-danger-pulse"
          style={{
            background:
              'radial-gradient(circle at center, transparent 52%, rgba(251, 113, 133, 0.34) 85%, rgba(244, 63, 94, 0.48) 100%)',
          }}
        />
      )}

      {/* Floating burla / combo trick callout */}
      {hud.phase === 'playing' && hud.activeTrick && (
        <div
          key={hud.activeTrick.id}
          className={`pointer-events-none fixed left-1/2 z-30 animate-trick-pop flex flex-col items-center whitespace-nowrap ${
            hud.mode === 'nocoin' ? 'top-40 sm:top-32' : 'top-24'
          }`}
        >
          <span
            className="font-display text-2xl sm:text-3xl font-black italic tracking-wide subway-logo-bottom"
            style={{ color: hud.activeTrick.color }}
          >
            {hud.activeTrick.label}
          </span>
          {hud.activeTrick.bonus > 0 && (
            <span className="text-xs sm:text-sm font-black text-white hud-text-shadow tabular-nums">
              +{hud.activeTrick.bonus} pts{hud.combo > 1 ? ` · Combo ${hud.combo}×` : ''}
            </span>
          )}
        </div>
      )}

      {/* ==================== IN-GAME HUD ==================== */}
      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <>
          <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-4 p-4 sm:p-5">
            {/* Live No Coin centisecond stopwatch + PB progress bar & delta */}
            {hud.mode === 'nocoin' && (
              <div className="pointer-events-none fixed left-1/2 top-16 sm:top-4 -translate-x-1/2 z-20 flex flex-col items-center">
                <div
                  className={`subway-plate flex flex-col items-center rounded-xl border px-3.5 py-1.5 sm:py-2 ${
                    hud.noCoinBeatBestTime
                      ? 'animate-pb-glow border-emerald-400/85 text-emerald-300'
                      : 'border-rose-400/50 text-white'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Timer
                      className={`h-4 w-4 sm:h-5 sm:w-5 shrink-0 ${
                        hud.noCoinBeatBestTime ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    />
                    <span className="font-display text-xl sm:text-2xl font-black italic tracking-wide tabular-nums leading-none">
                      {formatStopwatch(hud.noCoinTimeMs)}
                    </span>
                  </div>
                  {hud.noCoinBestTimeMs > 0 && (
                    <div className="mt-1.5 h-1.5 w-full min-w-[108px] overflow-hidden rounded-full bg-white/15">
                      <div
                        className={`h-full rounded-full transition-[width] duration-75 ${
                          hud.noCoinBeatBestTime ? 'bg-emerald-400' : 'bg-rose-400'
                        }`}
                        style={{
                          width: `${Math.min(100, (hud.noCoinTimeMs / hud.noCoinBestTimeMs) * 100)}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
                {hud.noCoinBestTimeMs > 0 && (
                  <span
                    className={`mt-1 text-[11px] font-extrabold hud-text-shadow tabular-nums whitespace-nowrap ${
                      hud.noCoinBeatBestTime ? 'text-emerald-300' : 'text-amber-200'
                    }`}
                  >
                    {hud.noCoinBeatBestTime
                      ? `+${formatStopwatch(hud.noCoinTimeMs - hud.noCoinBestTimeMs)} acima do PB`
                      : `PB ${formatStopwatch(hud.noCoinBestTimeMs)}`}
                  </span>
                )}
              </div>
            )}

            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                aria-label={hud.phase === 'paused' ? 'Retomar jogo' : 'Pausar jogo'}
                className="subway-plate flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 text-white transition-transform active:scale-95 cursor-pointer"
              >
                {hud.phase === 'paused' ? <Play className="h-5 w-5 fill-current" /> : <Pause className="h-5 w-5" />}
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                aria-label="Reiniciar rápido"
                title="Reiniciar rápido (R)"
                className="subway-plate flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 text-amber-300 transition-transform active:scale-95 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.muted ? 'Ativar som' : 'Silenciar som'}
                className="subway-plate flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 text-white transition-transform active:scale-95 cursor-pointer"
              >
                {hud.muted ? <VolumeX className="h-5 w-5 text-slate-300" /> : <Volume2 className="h-5 w-5" />}
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleMusic()}
                aria-label={hud.musicMuted ? 'Ativar trilha sonora' : 'Silenciar trilha sonora'}
                title={hud.musicMuted ? 'Ativar trilha sonora' : 'Silenciar trilha sonora'}
                className={`subway-plate hidden sm:flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 transition-transform active:scale-95 cursor-pointer ${
                  hud.musicMuted ? 'text-slate-400' : 'text-sky-300'
                }`}
              >
                <Music className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.activateHoverboard()}
                disabled={!hud.hoverboardActive && hud.hoverboards <= 0}
                className={`flex h-11 items-center gap-2 rounded-xl px-3.5 text-sm font-extrabold whitespace-nowrap shrink-0 transition-transform active:scale-95 ${
                  hud.hoverboardActive
                    ? 'bg-cyan-400 text-slate-950 border border-slate-950 shadow-lg'
                    : hud.hoverboards > 0
                      ? 'subway-plate border border-white/15 text-lime-300 cursor-pointer'
                      : 'bg-slate-950/45 border border-white/10 text-slate-400 cursor-not-allowed'
                }`}
                title="Ativar prancha (Shift ou duplo toque)"
              >
                <Shield className="h-4 w-4 shrink-0" />
                <span className="tabular-nums">
                  {hud.hoverboardActive ? `${Math.ceil(hud.hoverboardRemaining)}s` : hud.hoverboards}
                </span>
              </button>
            </div>

          <div className="flex flex-col items-end gap-1.5">
            {hud.mode === 'nocoin' && (
              <div className="inline-flex items-center gap-1.5 text-xs font-black tracking-wide text-rose-300 hud-text-shadow">
                <Ban className="h-3.5 w-3.5 shrink-0" />
                NO COIN
              </div>
            )}

            <div className="flex items-baseline gap-2.5">
              <span
                className={`font-display text-lg sm:text-xl font-black italic ${
                  feverActive ? 'animate-score-glow text-cyan-300' : 'text-amber-300 hud-text-shadow'
                }`}
              >
                {hud.multiplier}×
              </span>
              <span
                className={`font-display text-3xl sm:text-4xl font-black italic tracking-tight tabular-nums ${
                  feverActive ? 'animate-score-glow text-amber-200' : 'text-white hud-text-shadow'
                }`}
              >
                {String(hud.score).padStart(6, '0')}
              </span>
            </div>

            <div className="flex items-center gap-3 text-sm font-extrabold text-white hud-text-shadow">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <CoinGlyph className="h-5 w-5" />
                {formatNumber(hud.coins)}
              </span>
              <span className="text-white/50" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums text-cyan-200">
                <Sparkles className="h-4 w-4" />
                {hud.burlas}
              </span>
              <span className="text-white/50" aria-hidden="true">·</span>
              <span className="tabular-nums text-sky-100">{formatNumber(hud.distanceMeters)} m</span>
            </div>

            {hud.combo > 1 && hud.comboTimer > 0 && (
              <div
                className={`subway-plate flex items-center gap-2 rounded-lg border px-2.5 py-1 ${
                  feverActive
                    ? 'border-amber-300/75 shadow-[0_0_16px_rgba(34,211,238,0.45)]'
                    : 'border-cyan-400/35'
                }`}
              >
                <span
                  className={`font-display text-xs font-black italic whitespace-nowrap ${
                    feverActive ? 'text-amber-300' : 'text-cyan-300'
                  }`}
                >
                  {feverActive ? `FEBRE ${hud.combo}×` : `Combo ${hud.combo}×`}
                </span>
                <div className="w-16 h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      feverActive
                        ? 'bg-gradient-to-r from-amber-300 to-cyan-300'
                        : 'bg-cyan-400'
                    }`}
                    style={{ width: `${Math.min(100, (hud.comboTimer / GAME_CONFIG.comboDuration) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {hud.activePowerUps.length > 0 && (
              <div className="mt-1 flex flex-col items-end gap-1.5">
                {hud.activePowerUps.map((p) => {
                  const pct = Math.max(0, Math.min(100, (p.remaining / p.duration) * 100));
                  return (
                    <div
                      key={p.type}
                      className="subway-plate flex items-center gap-2 rounded-lg border border-white/15 px-2.5 py-1.5"
                    >
                      <span style={{ color: p.color }}>
                        <PowerUpIcon type={p.type} />
                      </span>
                      <div className="w-20 h-2 rounded-full bg-white/15 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-[width] duration-75"
                          style={{ width: `${pct}%`, backgroundColor: p.color }}
                        />
                      </div>
                      <span className="w-6 text-right text-xs font-bold tabular-nums text-white">
                        {Math.ceil(p.remaining)}s
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Unobtrusive bottom-left live speedometer */}
        <div className="pointer-events-none fixed bottom-4 left-4 z-20 hidden sm:flex flex-col gap-1">
          <div className="flex items-baseline gap-1 hud-text-shadow">
            <span className="font-display text-2xl font-black italic text-white tabular-nums leading-none">
              {hud.speedKmh}
            </span>
            <span className="text-[11px] font-bold text-sky-200">km/h</span>
            {hud.onTrainRoof && (
              <span className="ml-1.5 text-[11px] font-extrabold text-cyan-300">· TETO</span>
            )}
          </div>
          <div
            className={`h-1.5 w-24 overflow-hidden rounded-full bg-slate-950/55 transition-shadow ${
              hud.hoverboardActive
                ? 'ring-1 ring-cyan-300/70 shadow-[0_0_12px_rgba(34,211,238,0.65)]'
                : hud.speedRatio > 0.7
                  ? 'ring-1 ring-rose-400/60 shadow-[0_0_10px_rgba(251,113,133,0.55)]'
                  : ''
            }`}
          >
            <div
              className={`h-full rounded-full transition-[width] duration-100 ${
                hud.hoverboardActive
                  ? 'bg-gradient-to-r from-cyan-400 to-sky-200'
                  : hud.speedRatio > 0.72
                    ? 'bg-gradient-to-r from-amber-400 to-rose-400'
                    : hud.speedRatio > 0.35
                      ? 'bg-amber-400'
                      : 'bg-sky-400'
              }`}
              style={{ width: `${Math.max(12, Math.round(hud.speedRatio * 100))}%` }}
            />
          </div>
        </div>
        </>
      )}

      {/* Subtle transient controls hint */}
      {hud.phase === 'playing' && showHints && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex justify-center px-4">
          <div className="rounded-xl bg-slate-950/75 px-4 py-2 text-xs sm:text-sm font-semibold text-white whitespace-nowrap">
            ← → Desviar · ↑ Pular (cancela rolagem) · ↓ Cair/Rolar · R Reiniciar
          </div>
        </div>
      )}

      {/* ==================== PAUSE MODAL ==================== */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="animate-modal-pop w-full max-w-xs rounded-2xl border-2 border-slate-950 bg-slate-900/95 p-7 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-black italic text-white">Pausado</h2>
            <p className="mt-1.5 text-sm font-semibold text-slate-300 tabular-nums">
              {formatNumber(hud.score)} pts · {formatNumber(hud.coins)} moedas
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 font-display text-lg font-black italic text-slate-950 shadow-[0_4px_0_#b45309] transition-transform hover:bg-amber-300 active:translate-y-0.5 cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" />
                Continuar
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-800 px-5 py-3 text-sm font-bold text-white hover:bg-slate-700 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Reiniciar corrida
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="w-full rounded-xl px-5 py-2.5 text-sm font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                Voltar ao menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== GAME OVER / SALVAR-ME ==================== */}
      {hud.phase === 'gameover' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 p-4">
          <div className="animate-modal-pop w-full max-w-sm rounded-2xl border-2 border-slate-950 bg-slate-900/95 p-6 sm:p-7 text-center shadow-2xl">
            <p
              className={`text-xs font-extrabold tracking-wide ${
                hud.crashReason === 'coin' && !hud.noCoinBeatBestTime ? 'text-rose-400' : 'text-amber-400'
              }`}
            >
              {hud.mode === 'nocoin' && hud.noCoinBeatBestTime
                ? hud.crashReason === 'coin'
                  ? `Novo recorde de tempo! Moeda em ${formatStopwatch(hud.noCoinTimeMs)}`
                  : 'Novo recorde de tempo!'
                : hud.isNewBest && hud.crashReason !== 'coin'
                  ? 'Novo recorde!'
                  : crashTitle}
            </p>
            <h2 className="mt-1 font-display text-4xl font-black italic text-white">
              Fim de jogo
            </h2>

            {hud.mode === 'nocoin' && (
              <div
                className={`mt-4 rounded-xl border p-3.5 ${
                  hud.noCoinBeatBestTime
                    ? 'border-emerald-400/50 bg-emerald-950/35'
                    : hud.crashReason === 'coin'
                      ? 'border-rose-500/45 bg-rose-950/35'
                      : 'border-white/15 bg-slate-800/70'
                }`}
              >
                <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-300">
                  <Timer
                    className={`h-4 w-4 ${
                      hud.noCoinBeatBestTime ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  />
                  <span>Tempo sem moeda</span>
                </div>
                <div
                  className={`mt-1 font-display text-4xl font-black italic tabular-nums ${
                    hud.noCoinBeatBestTime ? 'text-emerald-300' : 'text-white'
                  }`}
                >
                  {formatStopwatch(hud.noCoinTimeMs)}
                </div>
                <div className="mt-1 text-xs font-bold text-amber-200 tabular-nums">
                  Recorde de tempo: {formatStopwatch(hud.noCoinBestTimeMs)}
                </div>
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-4 border-y border-white/10 py-4">
              <div>
                <div className="text-xs font-semibold text-slate-400">Pontuação</div>
                <div className="font-display text-3xl font-black italic text-white tabular-nums">
                  {formatNumber(hud.score)}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-400">
                  {hud.mode === 'nocoin' ? 'Recorde No Coin' : 'Recorde'}
                </div>
                <div className="font-display text-3xl font-black italic text-amber-300 tabular-nums">
                  {formatNumber(activeModeBest)}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-400">Burlas</div>
                <div className="mt-0.5 inline-flex items-center justify-center gap-1.5 text-lg font-extrabold text-cyan-300 tabular-nums">
                  <Sparkles className="h-4 w-4" />
                  {formatNumber(hud.burlas)}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-400">Distância</div>
                <div className="mt-0.5 text-lg font-extrabold text-sky-200 tabular-nums">
                  {formatNumber(hud.distanceMeters)} m
                </div>
              </div>
            </div>

            <div className="mt-3.5 flex items-center justify-between text-xs font-bold text-slate-300">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <CoinGlyph className="h-4 w-4" />
                {formatNumber(hud.totalCoins)}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <KeyRound className="h-3.5 w-3.5 text-cyan-300" />
                {hud.keys}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Shield className="h-3.5 w-3.5 text-lime-300" />
                {hud.hoverboards}
              </span>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              {canRevive && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.reviveWithKey()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-6 py-3 font-display text-lg font-black italic text-slate-950 shadow-[0_4px_0_#047857] transition-transform hover:bg-emerald-300 active:translate-y-0.5 cursor-pointer"
                >
                  <KeyRound className="h-5 w-5" />
                  Salvar-me (1 Chave)
                </button>
              )}

              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 font-display text-xl font-black italic text-slate-950 shadow-[0_5px_0_#b45309] transition-transform hover:bg-amber-300 active:translate-y-0.5 cursor-pointer"
              >
                <RotateCcw className="h-5 w-5" />
                Jogar novamente
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.startGame(hud.mode === 'nocoin' ? 'classic' : 'nocoin')}
                className="w-full rounded-xl border border-white/10 bg-slate-800/80 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-slate-700 transition-colors cursor-pointer"
              >
                {hud.mode === 'nocoin' ? 'Alternar para Clássico' : 'Tentar modo No Coin'}
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="w-full rounded-xl px-5 py-2 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                Voltar ao menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Username + Password Auth Modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(msg) => flashCloudNotice(msg)}
      />
    </div>
  );
}
