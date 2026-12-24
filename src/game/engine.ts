import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from './audio';
import {
  DogRig,
  InspectorRig,
  RunnerRig,
  applyBoardSkin,
  applyRunnerSkin,
  createCoinGeometry,
  createDogModel,
  createEnvironmentChunk,
  createHighBarrierModel,
  createInspectorModel,
  createLowBarrierModel,
  createMenuGraffitiMural,
  createMysteryBoxModel,
  createPbGateModel,
  createPowerUpModel,
  createRampModel,
  createRunnerModel,
  createTrainModel,
} from './models';
import { ProceduralTextureLibrary, createProceduralTextures } from './textures';
import {
  ActivePowerUpHUD,
  BOARD_SKINS,
  BoardSkinId,
  CHARACTER_SKINS,
  CharacterSkinId,
  GAME_CONFIG,
  GameHudSnapshot,
  GameMode,
  GamePhase,
  MISSIONS,
  MissionState,
  PersistentSave,
  PowerUpType,
  TrickEvent,
  getDefaultSave,
  getPowerUpDuration,
  getPowerUpUpgradeCost,
  loadSave,
  persistSave,
} from './types';

export type MenuPreviewMode = 'none' | 'skin' | 'board';

interface ObstacleEntity {
  id: number;
  kind: 'train' | 'ramp' | 'lowBarrier' | 'highBarrier';
  lane: number;
  z: number;
  halfLen: number;
  height: number;
  speed: number;
  hornPlayed: boolean;
  whooshPlayed: boolean;
  nearMissAwarded: boolean;
  clearedAwarded: boolean;
  mesh: THREE.Group;
  beacon: THREE.Mesh | null;
  stumbled: boolean;
}

interface CoinEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  dodged: boolean;
  mesh: THREE.Group;
}

interface PowerUpEntity {
  id: number;
  type: PowerUpType;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  mesh: THREE.Group;
}

interface MysteryBoxEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  mesh: THREE.Group;
}

interface Shockwave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface SpeedStreak {
  mesh: THREE.Mesh;
  speed: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SubwayGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: GameHudSnapshot) => void;
  private isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureLibrary;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private skyDome!: THREE.Mesh;
  private sunDisc!: THREE.Mesh;
  private sunHalo!: THREE.Mesh;
  private hoverGlow!: THREE.Mesh;
  private clouds: { group: THREE.Group; offsetX: number; offsetY: number; offsetZ: number; drift: number }[] = [];
  private birds: { group: THREE.Group; leftWing: THREE.Mesh; rightWing: THREE.Mesh; x: number; y: number; z: number; phase: number; speed: number }[] = [];
  private roofBeacons: THREE.Mesh[] = [];
  private overheadBanners: { obj: THREE.Object3D; chunk: THREE.Group; baseY: number }[] = [];
  private pbBannerObj: THREE.Object3D | null = null;
  private pbBannerBaseY = 5.6;
  private menuTagTrain: THREE.Group | null = null;
  private sprayMistAccum = 0;
  private startIntroActive = false;
  private startIntroTimer = 0;
  private pbGate: THREE.Group | null = null;
  private pbGatePassed = false;

  private runner!: RunnerRig;
  private runnerShadow!: THREE.Mesh;
  private inspector!: InspectorRig;
  private dog!: DogRig;

  private chunks: { group: THREE.Group; z: number }[] = [];
  private obstacles: ObstacleEntity[] = [];
  private coins: CoinEntity[] = [];
  private powerUps: PowerUpEntity[] = [];
  private mysteryBoxesList: MysteryBoxEntity[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private speedLines: SpeedStreak[] = [];

  private coinTemplate!: THREE.Group;
  private particleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  private shockwaveGeo = new THREE.RingGeometry(0.55, 0.78, 24);
  private speedLineGeo = new THREE.BoxGeometry(0.035, 0.035, 3.8);
  private nextEntityId = 1;

  // Game state
  private phase: GamePhase = 'menu';
  private mode: GameMode = 'classic';
  private previewMode: MenuPreviewMode = 'none';
  private save: PersistentSave = loadSave();
  private onSaveChange: ((save: PersistentSave) => void) | null = null;
  private onRunComplete: ((payload: {
    mode: GameMode;
    score: number;
    distance: number;
    burlas: number;
    timeMs: number;
    isNewBest: boolean;
    beatBestTime: boolean;
    save: PersistentSave;
  }) => void) | null = null;
  private score = 0;
  private runCoins = 0;
  private runPowerUps = 0;
  private runBoardsUsed = 0;
  private runBurlas = 0;
  private runMysteryBoxes = 0;
  private combo = 0;
  private comboTimer = 0;
  private activeTrick: TrickEvent | null = null;
  private trickSeq = 1;
  private distanceMeters = 0;
  private noCoinTimeMs = 0;
  private noCoinBeatBestTime = false;
  private isNewBest = false;
  private crashReason: GameHudSnapshot['crashReason'] = null;
  private revivedThisRun = false;
  private reviveCountdownTimer = 0;
  private lastReviveBeepStep = 0;
  private contextLost = false;
  private webglUnavailable = false;

  // Runner kinematics & pro burla tracking
  private lane = 1;
  private prevLane = 1;
  private lastLaneSwitchTime = -10;
  private lastFastDropTime = -10;
  private playerX = 0;
  private playerY = 0;
  private playerZ = 0;
  private playerVy = 0;
  private onGround = true;
  private onTrainRoof = false;
  private wasOnTrainRoof = false;
  private coyoteTimer = 0;
  private currentSpeed: number = GAME_CONFIG.baseSpeed;
  private laneTilt = 0;
  private rollTimer = 0;
  private rollElapsed = 0;
  private runCycle = 0;
  private lastStepIndex = -1;
  private bufferedJumpTimer = 0;
  private bufferedRollTimer = 0;
  private groundHeight = 0;
  private squashY = 1;
  private squashXZ = 1;
  private fovKick = 0;
  private trailAccum = 0;
  private landTimer = 0;
  private landHeavy = false;
  private lastStumbleAt = -10;
  private introZoomTimer = 0;

  // Chase / stumble / safety
  private stumbleTimer = 0;
  private invulnTimer = 0;
  private hoverboardActive = false;
  private hoverboardTimer = 0;
  private shakeIntensity = 0;
  private inspectorDist = 3.2;
  private crashAnimTimer = 0;
  private hitPauseTimer = 0;

  // Power-up timers
  private powerTimers: Record<PowerUpType, number> = {
    jetpack: 0,
    magnet: 0,
    sneakers: 0,
    multiplier: 0,
  };

  // World spawning
  private nextSpawnZ = -34;
  private lastHudPush = 0;
  private animTime = 0;
  private menuCameraAngle = 0;
  private lastTimestamp = 0;
  private frameId = 0;
  private disposed = false;

  // Pointer swipe tracking
  private pointerStartX = 0;
  private pointerStartY = 0;
  private pointerStartTime = 0;
  private pointerActive = false;
  private pointerId: number | null = null;
  private lastTapTime = 0;
  private lastSwipeTime = -1000;

  // Reusable math / lighting objects (zero GC in loop)
  private readonly _camPos = new THREE.Vector3();
  private readonly _camTarget = new THREE.Vector3();
  private readonly _dayFog = new THREE.Color(0xd8e9fa);
  private readonly _sunsetFog = new THREE.Color(0xfbbf8e);
  private readonly _duskFog = new THREE.Color(0x526d99);
  private readonly _daySky = new THREE.Color(0xbce0fd);
  private readonly _sunsetSky = new THREE.Color(0xf59e6d);
  private readonly _duskSky = new THREE.Color(0x31456e);
  private readonly _daySun = new THREE.Color(0xfff1d6);
  private readonly _sunsetSun = new THREE.Color(0xffb878);
  private readonly _duskSun = new THREE.Color(0xc4d9ff);
  private readonly _scratchFog = new THREE.Color();
  private readonly _scratchSky = new THREE.Color();
  private readonly _scratchSun = new THREE.Color();

  constructor(container: HTMLElement, onHudUpdate: (snapshot: GameHudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    if (!this.initThree()) {
      this.webglUnavailable = true;
      this.pushHud(true);
      return;
    }

    this.buildWorld();
    soundEngine.setMusicMuted(this.save.musicMuted);
    this.applySavedSkins();
    this.resetRunState('menu');
    this.bindEvents();
    this.pushHud(true);

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private initThree(): boolean {
    try {
      const w = Math.max(this.container.clientWidth, 1);
      const h = Math.max(this.container.clientHeight, 1);

      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(w, h);
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      this.container.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();
      this.scene.background = this._daySky.clone();
      this.scene.fog = new THREE.Fog(this._dayFog.getHex(), 48, 175);

      this.camera = new THREE.PerspectiveCamera(56, w / h, 0.2, 260);
      this.camera.position.set(1.9, 2.3, 4.9);
      this.camera.lookAt(0, 1.5, -3);

      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      this.hemiLight = new THREE.HemisphereLight(0xaad8ff, 0x9b7e5c, 0.94);
      this.scene.add(this.hemiLight);

      this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.15);
      this.keyLight.position.set(16, 28, 18);
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.width = 1024;
      this.keyLight.shadow.mapSize.height = 1024;
      this.keyLight.shadow.camera.near = 2;
      this.keyLight.shadow.camera.far = 90;
      const d = 22;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.025;
      this.scene.add(this.keyLight);
      this.scene.add(this.keyLight.target);

      const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.58);
      rimLight.position.set(-14, 14, -22);
      this.scene.add(rimLight);

      this.textures = createProceduralTextures(this.renderer);

      const skyGeo = new THREE.SphereGeometry(200, 24, 16);
      const skyMat = new THREE.MeshBasicMaterial({
        map: this.textures.skyDome,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      });
      this.skyDome = new THREE.Mesh(skyGeo, skyMat);
      this.scene.add(this.skyDome);

      // Glowing horizon sun disc + soft atmospheric halo that descend into sunset/dusk
      this.sunDisc = new THREE.Mesh(
        new THREE.CircleGeometry(14, 24),
        new THREE.MeshBasicMaterial({
          color: 0xfff5cc,
          fog: false,
          depthWrite: false,
          transparent: true,
          opacity: 0.92,
        }),
      );
      this.sunDisc.position.set(22, 46, -155);
      this.scene.add(this.sunDisc);

      this.sunHalo = new THREE.Mesh(
        new THREE.RingGeometry(13.5, 29, 32),
        new THREE.MeshBasicMaterial({
          color: 0xffe4a1,
          fog: false,
          depthWrite: false,
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
        }),
      );
      this.sunHalo.position.set(22, 46, -156);
      this.scene.add(this.sunHalo);

      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }

      return true;
    } catch {
      return false;
    }
  }

  private buildWorld(): void {
    this.coinTemplate = createCoinGeometry().coinMesh;

    const totalChunks = GAME_CONFIG.visibleChunksAhead + GAME_CONFIG.visibleChunksBehind;
    for (let i = 0; i < totalChunks; i++) {
      const z = (GAME_CONFIG.visibleChunksBehind - i) * GAME_CONFIG.chunkLength;
      const group = createEnvironmentChunk(this.textures, i);
      group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh && child.name === 'roofBeacon') {
          this.roofBeacons.push(child as THREE.Mesh);
        }
        if (child.name === 'overheadBanner') {
          this.overheadBanners.push({ obj: child, chunk: group, baseY: child.position.y });
        }
      });
      group.position.z = z;
      this.scene.add(group);
      this.chunks.push({ group, z });
    }

    // Staging train with vibrant street-art mural for the Subway Surfers menu & launch chase
    const tagTrain = createTrainModel(this.textures, 0, false);
    const mural = createMenuGraffitiMural();
    mural.position.set(GAME_CONFIG.trainWidth / 2 - 0.01, 1.78, 0.25);
    mural.rotation.y = Math.PI / 2;
    tagTrain.add(mural);
    tagTrain.position.set(-2.42, 0, -3.8);
    tagTrain.visible = false;
    this.scene.add(tagTrain);
    this.menuTagTrain = tagTrain;

    // Drifting stylized puffy clouds across the skyline
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0,
      fog: false,
      transparent: true,
      opacity: 0.92,
    });
    const puffGeo = new THREE.SphereGeometry(1, 10, 8);
    for (let i = 0; i < 8; i++) {
      const cg = new THREE.Group();
      const puffs: [number, number, number, number][] = [
        [0, 0, 0, 3.2],
        [2.8, -0.4, 0.3, 2.3],
        [-2.9, -0.35, -0.2, 2.45],
        [1.1, 1.15, -0.1, 2.1],
      ];
      puffs.forEach(([px, py, pz, r]) => {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        m.position.set(px, py, pz);
        m.scale.set(r * 1.35, r * 0.65, r * 0.85);
        cg.add(m);
      });
      const offsetX = -46 + (i % 4) * 30 + (Math.random() - 0.5) * 12;
      const offsetY = 26 + (i % 3) * 8;
      const offsetZ = -65 - i * 16;
      cg.position.set(offsetX, offsetY, offsetZ);
      this.scene.add(cg);
      this.clouds.push({ group: cg, offsetX, offsetY, offsetZ, drift: 0.7 + Math.random() * 0.9 });
    }

    // Soaring flocks of animated V-wing city birds overhead!
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.DoubleSide });
    const wingGeo = new THREE.PlaneGeometry(0.95, 0.32);
    for (let i = 0; i < 7; i++) {
      const bg = new THREE.Group();
      const leftWing = new THREE.Mesh(wingGeo, birdMat);
      leftWing.rotation.x = -Math.PI / 2;
      leftWing.position.x = -0.45;
      const rightWing = new THREE.Mesh(wingGeo, birdMat);
      rightWing.rotation.x = -Math.PI / 2;
      rightWing.position.x = 0.45;
      bg.add(leftWing, rightWing);
      const bx = -22 + Math.random() * 44;
      const by = 14 + Math.random() * 11;
      const bz = -28 - Math.random() * 75;
      bg.position.set(bx, by, bz);
      this.scene.add(bg);
      this.birds.push({ group: bg, leftWing, rightWing, x: bx, y: by, z: bz, phase: Math.random() * Math.PI * 2, speed: 6 + Math.random() * 5 });
    }

    this.runner = createRunnerModel();
    this.scene.add(this.runner.root);

    this.runnerShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({
        map: this.textures.shadowBlob,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    this.runnerShadow.rotation.x = -Math.PI / 2;
    this.runnerShadow.position.y = 0.04;
    this.scene.add(this.runnerShadow);

    // Dynamic neon plasma under-glow tracking beneath the hoverboard!
    this.hoverGlow = new THREE.Mesh(
      new THREE.CircleGeometry(1.15, 22),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    );
    this.hoverGlow.rotation.x = -Math.PI / 2;
    this.hoverGlow.position.y = 0.06;
    this.hoverGlow.visible = false;
    this.scene.add(this.hoverGlow);

    this.inspector = createInspectorModel();
    this.scene.add(this.inspector.root);

    this.dog = createDogModel();
    this.scene.add(this.dog.root);

    for (let i = 0; i < 84; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.5, gravity: 18 });
    }

    // Shockwave ring pool for landings, power-ups, board breaks, and coin-fail blast
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, life: 0, maxLife: 0.4, startScale: 0.4, endScale: 2.6 });
    }

    // 3D speed streak lines flying past camera edges at high speed
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    for (let i = 0; i < 18; i++) {
      const mesh = new THREE.Mesh(this.speedLineGeo, streakMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.speedLines.push({ mesh, speed: 45 + Math.random() * 28 });
    }
  }

  private applySavedSkins(): void {
    const skin = CHARACTER_SKINS.find((s) => s.id === this.save.selectedSkin) || CHARACTER_SKINS[0];
    const board = BOARD_SKINS.find((b) => b.id === this.save.selectedBoard) || BOARD_SKINS[0];
    applyRunnerSkin(this.runner, skin);
    applyBoardSkin(this.runner, board);
  }

  private clearDynamicEntities(): void {
    this.obstacles.forEach((o) => this.scene.remove(o.mesh));
    this.obstacles = [];
    this.coins.forEach((c) => this.scene.remove(c.mesh));
    this.coins = [];
    this.powerUps.forEach((p) => this.scene.remove(p.mesh));
    this.powerUps = [];
    this.mysteryBoxesList.forEach((b) => this.scene.remove(b.mesh));
    this.mysteryBoxesList = [];
    if (this.pbGate) {
      this.scene.remove(this.pbGate);
      this.pbGate = null;
    }
    this.particles.forEach((p) => {
      p.life = 0;
      p.mesh.visible = false;
    });
    this.shockwaves.forEach((s) => {
      s.life = 0;
      s.mesh.visible = false;
    });
    this.speedLines.forEach((s) => {
      s.mesh.visible = false;
    });
  }

  private spawnMenuShowcase(): void {
    this.spawnTrain(0, -24.5, false);
    this.spawnTrain(2, -16.5, false);
    this.spawnCoinLine(1, -12, 6, 2.5, 1.0);
    this.nextSpawnZ = -34;
    while (this.nextSpawnZ > -180) {
      this.spawnWave();
    }
  }

  private resetRunState(targetPhase: GamePhase): void {
    this.clearDynamicEntities();
    this.phase = targetPhase;
    this.score = 0;
    this.runCoins = 0;
    this.runPowerUps = 0;
    this.runBoardsUsed = 0;
    this.runBurlas = 0;
    this.runMysteryBoxes = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.activeTrick = null;
    this.distanceMeters = 0;
    this.noCoinTimeMs = 0;
    this.noCoinBeatBestTime = false;
    this.pbGatePassed = false;
    this.isNewBest = false;
    this.crashReason = null;
    this.revivedThisRun = false;
    this.reviveCountdownTimer = 0;
    this.lastReviveBeepStep = 0;

    this.lane = 1;
    this.prevLane = 1;
    this.lastLaneSwitchTime = -10;
    this.lastFastDropTime = -10;
    this.playerX = 0;
    this.playerY = 0;
    this.playerZ = 0;
    this.playerVy = 0;
    this.onGround = true;
    this.onTrainRoof = false;
    this.wasOnTrainRoof = false;
    this.coyoteTimer = 0;
    this.currentSpeed = GAME_CONFIG.baseSpeed;
    this.laneTilt = 0;
    this.rollTimer = 0;
    this.rollElapsed = 0;
    this.runCycle = 0;
    this.lastStepIndex = -1;
    this.bufferedJumpTimer = 0;
    this.bufferedRollTimer = 0;
    this.groundHeight = 0;
    this.squashY = 1;
    this.squashXZ = 1;
    this.fovKick = 0;
    this.trailAccum = 0;
    this.landTimer = 0;
    this.landHeavy = false;
    this.lastStumbleAt = -10;

    this.stumbleTimer = targetPhase === 'playing' ? 3.2 : 0;
    this.invulnTimer = 0;
    this.hoverboardActive = false;
    this.hoverboardTimer = 0;
    this.shakeIntensity = 0;
    this.inspectorDist = targetPhase === 'playing' ? 2.5 : 4.2;
    this.crashAnimTimer = 0;
    this.hitPauseTimer = 0;

    this.powerTimers = { jetpack: 0, magnet: 0, sneakers: 0, multiplier: 0 };

    // Reset daylight atmosphere
    this.updateAtmosphere(0);

    this.chunks.forEach((c, i) => {
      c.z = (GAME_CONFIG.visibleChunksBehind - i) * GAME_CONFIG.chunkLength;
      c.group.position.z = c.z;
    });

    // Reset all overhead billboards & banners back to their resting height
    for (let i = 0; i < this.overheadBanners.length; i++) {
      this.overheadBanners[i].obj.position.y = this.overheadBanners[i].baseY;
    }
    this.pbBannerObj = null;
    this.startIntroActive = false;
    this.startIntroTimer = 0;
    this.sprayMistAccum = 0;

    if (targetPhase === 'menu') {
      soundEngine.stopGroove();
      this.spawnMenuShowcase();
    } else {
      soundEngine.startGroove();
      // Place No Coin PB distance finish arch when player has a previous distance PB!
      if (this.mode === 'nocoin' && this.save.noCoinBestDistance >= 30) {
        this.pbGate = createPbGateModel(this.textures);
        this.pbGate.position.set(0, 0, -this.save.noCoinBestDistance);
        this.scene.add(this.pbGate);
        this.pbBannerObj = this.pbGate.getObjectByName('overheadBanner') || null;
        this.pbBannerBaseY = this.pbBannerObj ? this.pbBannerObj.position.y : 5.6;
      }
      this.nextSpawnZ = -26;
      while (this.nextSpawnZ > -220) {
        this.spawnWave();
      }
    }

    const showMenuScene = targetPhase === 'menu' && this.previewMode === 'none';
    if (this.menuTagTrain) {
      this.menuTagTrain.visible = showMenuScene;
      this.menuTagTrain.position.set(-2.42, 0, -3.8);
    }

    if (showMenuScene) {
      this.runner.root.position.set(-0.48, 0, -2.15);
      this.runner.root.rotation.set(0, Math.PI * 0.62, 0);
    } else {
      this.runner.root.position.set(0, 0, 0);
      this.runner.root.rotation.set(0, targetPhase === 'menu' ? Math.PI : 0, 0);
    }
    this.runner.root.scale.set(1, 1, 1);
    this.runner.body.visible = true;
    this.runner.body.position.set(0, 0.88, 0);
    this.runner.body.rotation.set(0, 0, 0);
    this.runner.torso.rotation.set(0, 0, 0);
    this.runner.head.rotation.set(0, 0, 0);
    this.runner.leftArm.rotation.set(0, 0, 0);
    this.runner.rightArm.rotation.set(0, 0, 0);
    this.runner.leftElbow.rotation.set(0, 0, 0);
    this.runner.rightElbow.rotation.set(0, 0, 0);
    this.runner.leftLeg.rotation.set(0, 0, 0);
    this.runner.rightLeg.rotation.set(0, 0, 0);
    this.runner.leftKnee.rotation.set(0, 0, 0);
    this.runner.rightKnee.rotation.set(0, 0, 0);
    this.runner.leftFoot.rotation.set(0, 0, 0);
    this.runner.rightFoot.rotation.set(0, 0, 0);
    this.runner.hoverboard.visible = targetPhase === 'menu' && this.previewMode === 'board';
    this.runner.hoverboard.rotation.set(0, 0, 0);
    this.runner.sprayCan.visible = showMenuScene;
    this.runner.jetpack.visible = false;
    this.runner.backpack.visible = true;
    this.runner.backpack.rotation.set(0, 0, 0);
    this.runner.magnetAura.visible = false;
    this.runner.sneakerGlowLeft.visible = false;
    this.runner.sneakerGlowRight.visible = false;
    this.camera.rotation.z = 0;

    this.inspector.body.rotation.set(0, 0, 0);
    this.inspector.torso.rotation.set(0, 0, 0);
    this.inspector.head.rotation.set(0, 0, 0);
    this.inspector.leftArm.rotation.set(0, 0, 0);
    this.inspector.rightArm.rotation.set(0, 0, 0);
    this.inspector.leftElbow.rotation.set(0, 0, 0);
    this.inspector.rightElbow.rotation.set(0, 0, 0);
    this.inspector.leftLeg.rotation.set(0, 0, 0);
    this.inspector.rightLeg.rotation.set(0, 0, 0);
    this.inspector.leftKnee.rotation.set(0, 0, 0);
    this.inspector.rightKnee.rotation.set(0, 0, 0);
    this.inspector.flashlightBeam.visible = showMenuScene;
    this.inspector.alertMark.visible = false;
    this.inspector.alertMark.scale.setScalar(1);
    this.dog.body.rotation.set(0, 0, 0);
    this.dog.head.rotation.set(0, 0, 0);
    this.dog.leftEar.rotation.set(0, 0, 0);
    this.dog.rightEar.rotation.set(0, 0, 0);

    if (targetPhase === 'menu') {
      this.inspector.root.visible = showMenuScene;
      this.dog.root.visible = showMenuScene;
      this.inspector.root.position.set(1.95, 0, -3.55);
      this.inspector.root.rotation.y = -0.82;
      this.dog.root.position.set(1.22, 0, -2.6);
      this.dog.root.rotation.y = -0.78;
    } else {
      this.inspector.root.visible = true;
      this.dog.root.visible = true;
      this.inspector.root.position.set(0, 0, this.inspectorDist);
      this.inspector.root.rotation.y = 0;
      this.dog.root.position.set(1.05, 0, this.inspectorDist - 0.35);
      this.dog.root.rotation.y = 0;
    }

    this.runnerShadow.position.set(showMenuScene ? -0.48 : 0, 0.04, showMenuScene ? -2.15 : 0);
    this.runnerShadow.scale.setScalar(1);

    this.pushHud(true);
  }

  private getBaseMultiplier(): number {
    return 1 + Math.floor(this.save.completedMissions.length / 2);
  }

  private computeMissionStates(): MissionState[] {
    return MISSIONS.map((m) => {
      const completed = this.save.completedMissions.includes(m.id);
      const progress = completed ? m.target : Math.min(m.target, this.save.missionProgress[m.id] || 0);
      return {
        id: m.id,
        title: m.title,
        progress,
        target: m.target,
        rewardCoins: m.rewardCoins,
        completed,
      };
    });
  }

  private updateMissionProgress(): void {
    let changed = false;
    const dist = Math.floor(this.distanceMeters);
    MISSIONS.forEach((m) => {
      if (this.save.completedMissions.includes(m.id)) return;
      let val = 0;
      if (m.metric === 'runCoins') val = this.runCoins;
      else if (m.metric === 'runDistance') val = dist;
      else if (m.metric === 'noCoinDistance') val = this.mode === 'nocoin' ? dist : 0;
      else if (m.metric === 'runBurlas') val = this.runBurlas;
      else if (m.metric === 'useBoard') val = (this.save.missionProgress[m.id] || 0) + this.runBoardsUsed;
      else if (m.metric === 'pickPowerUp') val = (this.save.missionProgress[m.id] || 0) + this.runPowerUps;
      else if (m.metric === 'totalRuns') val = this.save.totalRuns;

      const prev = this.save.missionProgress[m.id] || 0;
      const next = Math.min(m.target, Math.max(prev, val));
      if (next !== prev) {
        this.save.missionProgress[m.id] = next;
        changed = true;
      }
      if (next >= m.target) {
        this.save.completedMissions.push(m.id);
        this.save.totalCoins += m.rewardCoins;
        changed = true;
      }
    });
    if (changed) {
      persistSave(this.save);
    }
  }

  // ---------- BURLA / TRICK FEEDBACK ----------

  private awardBurla(label: string, baseBonus: number, color: string, particleHex: number): void {
    this.combo = this.comboTimer > 0 ? Math.min(this.combo + 1, 20) : 1;
    this.comboTimer = GAME_CONFIG.comboDuration;
    this.runBurlas += 1;
    const mult = this.getBaseMultiplier() * (this.powerTimers.multiplier > 0 ? 2 : 1);
    const totalBonus = Math.round(baseBonus * (1 + (this.combo - 1) * 0.25) * mult);
    this.score += totalBonus;
    this.activeTrick = {
      id: this.trickSeq++,
      label,
      bonus: totalBonus,
      color,
    };
    this.spawnBurst(this.playerX, this.playerY + 0.9, this.playerZ, particleHex, 6);
    soundEngine.playBurla(this.combo);
    this.pushHud(true);
  }

  // ---------- PUBLIC ACTIONS ----------

  public setMode(mode: GameMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    soundEngine.playLaneShift();
    this.pushHud(true);
  }

  public setMenuPreviewMode(mode: MenuPreviewMode): void {
    this.previewMode = mode;
    if (this.phase === 'menu') {
      const showScene = mode === 'none';
      this.runner.hoverboard.visible = mode === 'board';
      this.runner.sprayCan.visible = showScene;
      this.inspector.root.visible = showScene;
      this.inspector.flashlightBeam.visible = showScene;
      this.dog.root.visible = showScene;
      if (this.menuTagTrain) this.menuTagTrain.visible = showScene;
      if (showScene) {
        this.runner.root.position.set(-0.48, 0, -2.15);
        this.runner.root.rotation.y = Math.PI * 0.62;
        this.runnerShadow.position.set(-0.48, 0.04, -2.15);
      } else {
        this.runner.root.position.set(0, 0, 0);
        this.runner.root.rotation.y = Math.PI;
        this.runnerShadow.position.set(0, 0.04, 0);
      }
    }
  }

  public startGame(overrideMode?: GameMode): void {
    const fromMenu = this.phase === 'menu';
    if (overrideMode) this.mode = overrideMode;
    soundEngine.unlock();
    soundEngine.playWhistle();
    this.previewMode = 'none';
    this.resetRunState('playing');
    if (fromMenu) {
      // Subway Surfers chase launch: caught tagging the train wall, startle hop & sprint!
      this.startIntroActive = true;
      this.startIntroTimer = 0;
      this.introZoomTimer = 1.15;
      this.playerX = -0.45;
      this.playerZ = -2.0;
      this.playerVy = 7.8;
      this.onGround = false;
      this.inspectorDist = 1.9;
      this.runner.root.position.set(this.playerX, 0, this.playerZ);
      this.runner.root.rotation.y = Math.PI * 0.62;
      this.inspector.root.position.set(1.75, 0, -2.6);
      this.inspector.root.rotation.y = -0.55;
      this.inspector.alertMark.visible = true;
      this.inspector.alertMark.scale.setScalar(0.2);
      this.inspector.flashlightBeam.visible = true;
      this.dog.root.position.set(1.05, 0, -2.1);
      this.dog.root.rotation.y = -0.5;
      if (this.menuTagTrain) {
        this.menuTagTrain.visible = true;
        this.menuTagTrain.position.set(-2.42, 0, -3.8);
      }
      this.spawnBurst(-0.95, 1.45, -2.1, 0xfacc15, 7, 2.2);
      this.spawnBurst(-0.95, 1.45, -2.1, 0x38bdf8, 7, 2.0);
      this.fovKick = 7.5;
    } else {
      this.introZoomTimer = 0.25;
      this.fovKick = 5.5;
    }
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      soundEngine.stopGroove();
      this.pushHud(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTimestamp = performance.now();
      soundEngine.startGroove();
      this.pushHud(true);
    }
  }

  public returnToMenu(): void {
    soundEngine.stopGroove();
    this.previewMode = 'none';
    this.resetRunState('menu');
  }

  public toggleMute(): void {
    soundEngine.toggleMute();
    this.pushHud(true);
  }

  public setCloudCallbacks(
    onSaveChange: ((save: PersistentSave) => void) | null,
    onRunComplete:
      | ((payload: {
          mode: GameMode;
          score: number;
          distance: number;
          burlas: number;
          timeMs: number;
          isNewBest: boolean;
          beatBestTime: boolean;
          save: PersistentSave;
        }) => void)
      | null
  ): void {
    this.onSaveChange = onSaveChange;
    this.onRunComplete = onRunComplete;
  }

  private cloneSave(): PersistentSave {
    return {
      ...this.save,
      powerLevels: { ...this.save.powerLevels },
      unlockedSkins: [...this.save.unlockedSkins],
      unlockedBoards: [...this.save.unlockedBoards],
      completedMissions: [...this.save.completedMissions],
      missionProgress: { ...this.save.missionProgress },
      topRuns: [...this.save.topRuns],
      noCoinHistory: [...this.save.noCoinHistory],
    };
  }

  public getSave(): PersistentSave {
    return this.cloneSave();
  }

  public applyExternalSave(merged: PersistentSave): void {
    this.save = {
      ...merged,
      powerLevels: { ...merged.powerLevels },
      unlockedSkins: [...merged.unlockedSkins],
      unlockedBoards: [...merged.unlockedBoards],
      completedMissions: [...merged.completedMissions],
      missionProgress: { ...merged.missionProgress },
      topRuns: [...merged.topRuns],
      noCoinHistory: [...merged.noCoinHistory],
    };
    persistSave(this.save);
    soundEngine.setMusicMuted(this.save.musicMuted);
    const skin = CHARACTER_SKINS.find((s) => s.id === this.save.selectedSkin) || CHARACTER_SKINS[0];
    const board = BOARD_SKINS.find((b) => b.id === this.save.selectedBoard) || BOARD_SKINS[0];
    applyRunnerSkin(this.runner, skin);
    applyBoardSkin(this.runner, board);
    this.pushHud(true);
  }

  private notifySaveChange(): void {
    persistSave(this.save);
    this.onSaveChange?.(this.cloneSave());
  }

  public toggleMusic(): void {
    const muted = soundEngine.toggleMusic();
    this.save.musicMuted = muted;
    this.notifySaveChange();
    if (!muted && this.phase === 'playing') {
      soundEngine.startGroove();
    }
    this.pushHud(true);
  }

  public resetBestScore(): void {
    const fresh = getDefaultSave();
    fresh.totalCoins = this.save.totalCoins;
    fresh.hoverboards = this.save.hoverboards;
    fresh.keys = this.save.keys;
    fresh.selectedSkin = this.save.selectedSkin;
    fresh.unlockedSkins = this.save.unlockedSkins;
    fresh.selectedBoard = this.save.selectedBoard;
    fresh.unlockedBoards = this.save.unlockedBoards;
    fresh.powerLevels = this.save.powerLevels;
    this.save = fresh;
    this.notifySaveChange();
    this.pushHud(true);
  }

  public activateHoverboard(): void {
    if (this.phase !== 'playing') return;
    if (this.hoverboardActive || this.save.hoverboards <= 0) return;
    this.save.hoverboards -= 1;
    this.runBoardsUsed += 1;
    persistSave(this.save);
    this.hoverboardActive = true;
    this.hoverboardTimer = GAME_CONFIG.hoverboardDuration;
    this.runner.hoverboard.visible = true;
    this.fovKick = 5.5;
    this.spawnShockwave(this.playerX, this.playerY + 0.16, this.playerZ, 0x22d3ee, 0.5, 3.2, 0.42);
    this.spawnBurst(this.playerX, this.playerY + 0.3, this.playerZ, 0x06b6d4, 14);
    soundEngine.playHoverboardOn();
    this.pushHud(true);
  }

  public reviveWithKey(): void {
    if (this.phase !== 'gameover' || this.revivedThisRun || this.save.keys <= 0) return;
    if (this.crashReason === 'coin') return; // In No Coin mode, grabbing a coin ends the challenge honestly!
    this.save.keys -= 1;
    persistSave(this.save);
    this.revivedThisRun = true;
    this.phase = 'playing';
    this.crashReason = null;
    this.invulnTimer = 2.8;
    this.reviveCountdownTimer = 0.95;
    this.lastReviveBeepStep = 4;
    this.stumbleTimer = 0;
    this.inspectorDist = 6.5;
    this.runner.body.rotation.set(0, 0, 0);
    this.runner.body.position.y = 0.88;
    this.runner.torso.rotation.set(0, 0, 0);
    this.runner.head.rotation.set(0, 0, 0);
    this.runner.leftArm.rotation.set(0, 0, 0);
    this.runner.rightArm.rotation.set(0, 0, 0);
    this.runner.leftElbow.rotation.set(0.45, 0, 0);
    this.runner.rightElbow.rotation.set(0.45, 0, 0);
    this.runner.leftLeg.rotation.set(0, 0, 0);
    this.runner.rightLeg.rotation.set(0, 0, 0);
    this.runner.leftKnee.rotation.set(-0.15, 0, 0);
    this.runner.rightKnee.rotation.set(-0.15, 0, 0);
    this.runner.leftFoot.rotation.set(0, 0, 0);
    this.runner.rightFoot.rotation.set(0, 0, 0);
    this.runner.body.visible = true;
    this.inspector.root.rotation.y = 0;
    this.dog.root.rotation.y = 0;
    this.playerY = this.groundHeight;
    this.playerVy = 0;
    this.onGround = true;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (o.z < this.playerZ + 8 && o.z > this.playerZ - 36 && o.kind !== 'ramp') {
        this.scene.remove(o.mesh);
        this.obstacles.splice(i, 1);
      }
    }

    this.spawnShockwave(this.playerX, this.playerY + 0.15, this.playerZ, 0x38bdf8, 0.5, 4.0, 0.55);
    this.spawnBurst(this.playerX, this.playerY + 1.0, this.playerZ, 0x38bdf8, 22);
    soundEngine.startGroove();
    soundEngine.playPowerUp();
    this.lastTimestamp = performance.now();
    this.pushHud(true);
  }

  public buyHoverboard(): void {
    if (this.save.totalCoins < GAME_CONFIG.hoverboardCost) return;
    this.save.totalCoins -= GAME_CONFIG.hoverboardCost;
    this.save.hoverboards += 1;
    this.notifySaveChange();
    soundEngine.playPowerUp();
    this.pushHud(true);
  }

  public buyHoverboardPack(): void {
    if (this.save.totalCoins < GAME_CONFIG.hoverboardPackCost) return;
    this.save.totalCoins -= GAME_CONFIG.hoverboardPackCost;
    this.save.hoverboards += GAME_CONFIG.hoverboardPackSize;
    this.notifySaveChange();
    soundEngine.playPowerUp();
    this.pushHud(true);
  }

  public buyKey(): void {
    if (this.save.totalCoins < GAME_CONFIG.keyCost) return;
    this.save.totalCoins -= GAME_CONFIG.keyCost;
    this.save.keys += 1;
    this.notifySaveChange();
    soundEngine.playPowerUp();
    this.pushHud(true);
  }

  public upgradePowerUp(type: PowerUpType): void {
    const level = this.save.powerLevels[type] || 1;
    if (level >= GAME_CONFIG.maxPowerLevel) return;
    const cost = getPowerUpUpgradeCost(level);
    if (this.save.totalCoins < cost) return;
    this.save.totalCoins -= cost;
    this.save.powerLevels[type] = level + 1;
    this.notifySaveChange();
    soundEngine.playPowerUp();
    this.pushHud(true);
  }

  public selectOrBuySkin(id: CharacterSkinId): void {
    const skin = CHARACTER_SKINS.find((s) => s.id === id);
    if (!skin) return;
    if (!this.save.unlockedSkins.includes(id)) {
      if (this.save.totalCoins < skin.cost) return;
      this.save.totalCoins -= skin.cost;
      this.save.unlockedSkins.push(id);
      soundEngine.playPowerUp();
      this.spawnBurst(0, 1.3, 0, skin.cap, 16);
    } else {
      soundEngine.playLaneShift();
    }
    this.save.selectedSkin = id;
    this.notifySaveChange();
    applyRunnerSkin(this.runner, skin);
    this.pushHud(true);
  }

  public selectOrBuyBoard(id: BoardSkinId): void {
    const board = BOARD_SKINS.find((b) => b.id === id);
    if (!board) return;
    if (!this.save.unlockedBoards.includes(id)) {
      if (this.save.totalCoins < board.cost) return;
      this.save.totalCoins -= board.cost;
      this.save.unlockedBoards.push(id);
      soundEngine.playPowerUp();
      this.spawnBurst(0, 0.3, 0, board.deck, 16);
    } else {
      soundEngine.playLaneShift();
    }
    this.save.selectedBoard = id;
    this.notifySaveChange();
    applyBoardSkin(this.runner, board);
    this.pushHud(true);
  }

  public moveLane(dir: -1 | 1): void {
    if (this.phase !== 'playing') return;
    const next = THREE.MathUtils.clamp(this.lane + dir, 0, 2);
    if (next !== this.lane) {
      this.prevLane = this.lane;
      this.lane = next;
      this.lastLaneSwitchTime = this.animTime;
      const puffColor = this.hoverboardActive
        ? this.runner.materials.boardThruster.color.getHex()
        : this.onTrainRoof
          ? 0x38bdf8
          : 0xe2e8f0;
      this.spawnBurst(this.playerX - dir * 0.28, this.playerY + 0.14, this.playerZ + 0.2, puffColor, 4, 6);
      soundEngine.playLaneShift();
    }
  }

  public triggerJump(): void {
    if (this.phase !== 'playing') return;
    if (this.powerTimers.jetpack > 0) return;

    // Pro Burla: Cancel Roll into instant jump!
    const cancelledRoll = this.rollTimer > 0.08;
    const canCoyoteJump = !this.onGround && this.coyoteTimer > 0 && this.playerVy <= 0.5;

    if (this.onGround || canCoyoteJump) {
      if (cancelledRoll) {
        this.executeJump();
        this.awardBurla('CANCEL!', 65, '#38bdf8', 0x38bdf8);
        soundEngine.playCancel();
      } else if (canCoyoteJump) {
        this.executeJump();
        this.awardBurla('SALTO DE BORDA!', 80, '#a3e635', 0xa3e635);
      } else {
        this.executeJump();
      }
    } else {
      this.bufferedJumpTimer = 0.18;
    }
  }

  public triggerRoll(): void {
    if (this.phase !== 'playing') return;
    if (this.powerTimers.jetpack > 0) return;
    if (!this.onGround) {
      // Pro Burla: Fast-drop jump cancel straight into roll!
      const wasRisingOrHigh = this.playerY > this.groundHeight + 0.9 || this.playerVy > 2.5;
      this.playerVy = GAME_CONFIG.fastDropVelocity;
      this.bufferedRollTimer = 0.45;
      this.lastFastDropTime = this.animTime;
      if (wasRisingOrHigh) {
        soundEngine.playCancel();
      } else {
        soundEngine.playRoll();
      }
    } else {
      this.executeRoll();
    }
  }

  private executeJump(): void {
    const superJump = this.powerTimers.sneakers > 0;
    this.playerVy = superJump ? GAME_CONFIG.superJumpVelocity : GAME_CONFIG.jumpVelocity;
    this.onGround = false;
    this.coyoteTimer = 0;
    this.rollTimer = 0;
    this.rollElapsed = 0;
    this.runner.body.rotation.x = -0.12;
    this.bufferedJumpTimer = 0;
    this.squashY = superJump ? 1.32 : 1.24;
    this.squashXZ = superJump ? 0.82 : 0.86;
    if (superJump) {
      this.fovKick = 4.5;
      this.spawnShockwave(this.playerX, this.playerY + 0.08, this.playerZ, 0xa3e635, 0.4, 2.4, 0.34);
    }
    this.spawnBurst(this.playerX, this.playerY + 0.1, this.playerZ, 0xe2e8f0, 6);
    soundEngine.playJump(superJump);
  }

  private executeRoll(): void {
    const wasFastDrop = this.animTime - this.lastFastDropTime < 0.55;
    this.rollTimer = GAME_CONFIG.rollDuration;
    this.rollElapsed = 0;
    this.bufferedRollTimer = 0;
    this.squashY = 0.78;
    this.squashXZ = 1.18;
    this.spawnBurst(this.playerX, this.playerY + 0.12, this.playerZ + 0.25, 0xd6cfc2, 6);
    if (wasFastDrop) {
      this.awardBurla('DROP CANCEL!', 55, '#f59e0b', 0xf59e0b);
    } else {
      soundEngine.playRoll();
    }
  }

  // ---------- SPAWNER ----------

  private spawnCoin(x: number, y: number, z: number): void {
    const mesh = this.coinTemplate.clone();
    if (this.mode === 'nocoin') {
      const warn = mesh.getObjectByName('nocoinRing');
      if (warn) warn.visible = true;
    }
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.coins.push({ id: this.nextEntityId++, x, y, z, collected: false, dodged: false, mesh });
  }

  private spawnMysteryBox(lane: number, y: number, z: number): void {
    const mesh = createMysteryBoxModel(this.textures);
    mesh.position.set(GAME_CONFIG.lanes[lane], y, z);
    this.scene.add(mesh);
    this.mysteryBoxesList.push({
      id: this.nextEntityId++,
      x: GAME_CONFIG.lanes[lane],
      y,
      z,
      collected: false,
      mesh,
    });
  }

  private spawnCoinLine(lane: number, startZ: number, count: number, spacing: number, y: number): void {
    const x = GAME_CONFIG.lanes[lane];
    for (let i = 0; i < count; i++) {
      this.spawnCoin(x, y, startZ - i * spacing);
    }
  }

  private spawnCoinArc(lane: number, centerZ: number, baseY: number, height: number): void {
    const x = GAME_CONFIG.lanes[lane];
    const count = 5;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const z = centerZ + 4.4 - t * 8.8;
      const y = baseY + Math.sin(t * Math.PI) * height;
      this.spawnCoin(x, y, z);
    }
  }

  private spawnTrain(lane: number, zCenter: number, moving: boolean): void {
    const variant = Math.floor(Math.random() * this.textures.trainSides.length);
    const mesh = createTrainModel(this.textures, variant, moving);
    mesh.position.set(GAME_CONFIG.lanes[lane], 0, zCenter);
    const beacon = (mesh.getObjectByName('expressBeacon') as THREE.Mesh) || null;
    this.scene.add(mesh);
    this.obstacles.push({
      id: this.nextEntityId++,
      kind: 'train',
      lane,
      z: zCenter,
      halfLen: GAME_CONFIG.trainLength / 2,
      height: GAME_CONFIG.trainHeight,
      speed: moving ? 13 + Math.random() * 6.5 : 0,
      hornPlayed: false,
      whooshPlayed: false,
      nearMissAwarded: false,
      clearedAwarded: false,
      mesh,
      beacon,
      stumbled: false,
    });
  }

  private spawnRamp(lane: number, zCenter: number): void {
    const mesh = createRampModel(this.textures);
    mesh.position.set(GAME_CONFIG.lanes[lane], 0, zCenter);
    this.scene.add(mesh);
    this.obstacles.push({
      id: this.nextEntityId++,
      kind: 'ramp',
      lane,
      z: zCenter,
      halfLen: GAME_CONFIG.rampLength / 2,
      height: GAME_CONFIG.trainHeight,
      speed: 0,
      hornPlayed: true,
      whooshPlayed: true,
      nearMissAwarded: true,
      clearedAwarded: true,
      mesh,
      beacon: null,
      stumbled: false,
    });
  }

  private spawnBarrier(lane: number, z: number, kind: 'lowBarrier' | 'highBarrier'): void {
    const mesh = kind === 'lowBarrier' ? createLowBarrierModel(this.textures) : createHighBarrierModel(this.textures);
    mesh.position.set(GAME_CONFIG.lanes[lane], 0, z);
    this.scene.add(mesh);
    this.obstacles.push({
      id: this.nextEntityId++,
      kind,
      lane,
      z,
      halfLen: 0.45,
      height: kind === 'lowBarrier' ? 1.15 : 2.4,
      speed: 0,
      hornPlayed: true,
      whooshPlayed: true,
      nearMissAwarded: false,
      clearedAwarded: false,
      mesh,
      beacon: null,
      stumbled: false,
    });
  }

  private spawnPowerUp(lane: number, y: number, z: number): void {
    // In No Coin mode, never spawn Magnet so players don't accidentally sabotage their run!
    const pool: PowerUpType[] =
      this.mode === 'nocoin' ? ['jetpack', 'sneakers', 'multiplier'] : ['jetpack', 'magnet', 'sneakers', 'multiplier'];
    const type = pool[Math.floor(Math.random() * pool.length)];
    const mesh = createPowerUpModel(type);
    mesh.position.set(GAME_CONFIG.lanes[lane], y, z);
    this.scene.add(mesh);
    this.powerUps.push({
      id: this.nextEntityId++,
      type,
      x: GAME_CONFIG.lanes[lane],
      y,
      z,
      collected: false,
      mesh,
    });
  }

  private spawnWave(): void {
    const z = this.nextSpawnZ;
    const pattern = Math.random();
    const lanes = [0, 1, 2];
    const shuffle = () => lanes.sort(() => Math.random() - 0.5);

    if (z > -45) {
      this.spawnCoinLine(1, z + 6, 5, 2.3, 1.0);
      this.spawnBarrier(0, z - 8, 'lowBarrier');
      this.spawnCoinArc(0, z - 8, 1.0, 2.0);
      this.spawnBarrier(2, z - 8, 'highBarrier');
      this.spawnCoinLine(2, z - 4, 4, 2.2, 0.72);
      this.nextSpawnZ -= 30;
      return;
    }

    if (pattern < 0.22) {
      // Classic ramp onto long double-car train runway!
      shuffle();
      const rampLane = lanes[0];
      const otherLane = lanes[1];
      const freeLane = lanes[2];

      this.spawnRamp(rampLane, z);
      const train1Z = z - GAME_CONFIG.rampLength / 2 - GAME_CONFIG.trainLength / 2;
      this.spawnTrain(rampLane, train1Z, false);
      const isDoubleCar = Math.random() < 0.48;
      if (isDoubleCar) {
        const train2Z = train1Z - GAME_CONFIG.trainLength - 0.4;
        this.spawnTrain(rampLane, train2Z, false);
        this.spawnCoinLine(rampLane, train1Z + 4, 6, 2.2, GAME_CONFIG.trainHeight + 1.05);
        this.spawnPowerUp(rampLane, GAME_CONFIG.trainHeight + 1.35, train2Z);
        this.nextSpawnZ -= 48;
      } else {
        this.spawnCoinLine(rampLane, train1Z + 5.5, 6, 2.1, GAME_CONFIG.trainHeight + 1.05);
        this.nextSpawnZ -= 36;
      }

      if (Math.random() < 0.65) {
        this.spawnTrain(otherLane, train1Z - 2, false);
      } else {
        this.spawnBarrier(otherLane, z - 4, Math.random() < 0.5 ? 'lowBarrier' : 'highBarrier');
      }

      if (Math.random() < 0.35) {
        this.spawnPowerUp(freeLane, 1.25, z - 8);
      } else {
        this.spawnCoinLine(freeLane, z - 2, 5, 2.2, 1.0);
      }
    } else if (pattern < 0.48) {
      // Burla Slalom: Tight low + high barrier combos
      shuffle();
      this.spawnBarrier(lanes[0], z, 'lowBarrier');
      this.spawnCoinArc(lanes[0], z, 1.0, 2.05);
      this.spawnBarrier(lanes[1], z, 'highBarrier');
      this.spawnCoinLine(lanes[1], z + 3, 4, 2.2, 0.68);
      if (Math.random() < 0.65) {
        this.spawnBarrier(lanes[2], z - 9, 'lowBarrier');
        this.spawnCoinArc(lanes[2], z - 9, 1.0, 2.05);
      } else {
        this.spawnCoinLine(lanes[2], z + 4, 5, 2.2, 1.0);
      }
      this.nextSpawnZ -= 26;
    } else if (pattern < 0.74) {
      // Oncoming moving express train + side burla option
      shuffle();
      const movingLane = lanes[0];
      const safeLane = lanes[1];
      const sideLane = lanes[2];

      this.spawnTrain(movingLane, z - 28, true);
      this.spawnCoinLine(safeLane, z + 2, 5, 2.2, 1.0);
      if (Math.random() < 0.45) {
        this.spawnBarrier(sideLane, z - 4, 'lowBarrier');
      } else {
        this.spawnTrain(sideLane, z - 10, false);
      }
      if (Math.random() < 0.3) {
        this.spawnPowerUp(safeLane, 1.3, z - 14);
      }
      this.nextSpawnZ -= 33;
    } else {
      // Train canyon with coin line inside — awesome for No Coin roof/roll burlas!
      shuffle();
      const centerLane = lanes[0];
      const t1 = lanes[1];
      const t2 = lanes[2];
      this.spawnTrain(t1, z - 6, false);
      this.spawnTrain(t2, z - 6, false);
      if (Math.random() < 0.55) {
        this.spawnBarrier(centerLane, z - 6, Math.random() < 0.5 ? 'lowBarrier' : 'highBarrier');
      }
      this.spawnCoinLine(centerLane, z + 2, 6, 2.2, 1.0);
      if (Math.random() < 0.34) {
        this.spawnPowerUp(centerLane, 1.3, z - 13);
      } else if (Math.random() < 0.28) {
        this.spawnMysteryBox(centerLane, 1.25, z - 13);
      }
      this.nextSpawnZ -= 32;
    }

    // Occasional floating Mystery Box reward bonus along open routes
    if (z < -60 && Math.random() < 0.14) {
      this.spawnMysteryBox(lanes[Math.floor(Math.random() * 3)], 1.3, z - 16);
    }
  }

  private spawnJetpackCoins(): void {
    const startZ = this.playerZ - 26;
    const lane = Math.floor(Math.random() * 3);
    this.spawnCoinLine(lane, startZ, 6, 2.3, GAME_CONFIG.jetpackHeight + 0.85);
  }

  // ---------- ATMOSPHERE DAY -> SUNSET -> DUSK ----------

  private updateAtmosphere(dist: number): void {
    const cycle = (dist % 1400) / 1400; // 0..1 smooth loop
    if (cycle < 0.45) {
      this._scratchFog.copy(this._dayFog);
      this._scratchSky.copy(this._daySky);
      this._scratchSun.copy(this._daySun);
      this.keyLight.intensity = 2.15;
    } else if (cycle < 0.65) {
      const t = (cycle - 0.45) / 0.2;
      this._scratchFog.lerpColors(this._dayFog, this._sunsetFog, t);
      this._scratchSky.lerpColors(this._daySky, this._sunsetSky, t);
      this._scratchSun.lerpColors(this._daySun, this._sunsetSun, t);
      this.keyLight.intensity = THREE.MathUtils.lerp(2.15, 1.9, t);
    } else if (cycle < 0.85) {
      const t = (cycle - 0.65) / 0.2;
      this._scratchFog.lerpColors(this._sunsetFog, this._duskFog, t);
      this._scratchSky.lerpColors(this._sunsetSky, this._duskSky, t);
      this._scratchSun.lerpColors(this._sunsetSun, this._duskSun, t);
      this.keyLight.intensity = THREE.MathUtils.lerp(1.9, 1.45, t);
    } else {
      const t = (cycle - 0.85) / 0.15;
      this._scratchFog.lerpColors(this._duskFog, this._dayFog, t);
      this._scratchSky.lerpColors(this._duskSky, this._daySky, t);
      this._scratchSun.lerpColors(this._duskSun, this._daySun, t);
      this.keyLight.intensity = THREE.MathUtils.lerp(1.45, 2.15, t);
    }

    (this.scene.background as THREE.Color).copy(this._scratchSky);
    (this.scene.fog as THREE.Fog).color.copy(this._scratchFog);
    this.keyLight.color.copy(this._scratchSun);

    // Move & tint horizon sun disc smoothly across day -> sunset -> dusk
    if (this.sunDisc) {
      let sunY = 48;
      let sunOpacity = 0.85;
      if (cycle >= 0.45 && cycle < 0.65) {
        const t = (cycle - 0.45) / 0.2;
        sunY = THREE.MathUtils.lerp(48, 16, t);
      } else if (cycle >= 0.65 && cycle < 0.85) {
        const t = (cycle - 0.65) / 0.2;
        sunY = THREE.MathUtils.lerp(16, -8, t);
        sunOpacity = THREE.MathUtils.lerp(0.85, 0.15, t);
      } else if (cycle >= 0.85) {
        const t = (cycle - 0.85) / 0.15;
        sunY = THREE.MathUtils.lerp(-8, 48, t);
        sunOpacity = THREE.MathUtils.lerp(0.15, 0.85, t);
      }
      this.sunDisc.position.set(this.playerX + 20, sunY, this.playerZ - 155);
      const sunMat = this.sunDisc.material as THREE.MeshBasicMaterial;
      sunMat.color.copy(this._scratchSun);
      sunMat.opacity = sunOpacity;
      if (this.sunHalo) {
        this.sunHalo.position.set(this.playerX + 20, sunY, this.playerZ - 156);
        const haloMat = this.sunHalo.material as THREE.MeshBasicMaterial;
        haloMat.color.copy(this._scratchSun);
        haloMat.opacity = sunOpacity * 0.34;
        const pulse = 1 + Math.sin(this.animTime * 1.4) * 0.05;
        this.sunHalo.scale.setScalar(pulse);
      }
    }
    // Softly tint clouds to match sun temperature across day/sunset/dusk
    if (this.clouds.length > 0) {
      const cMat = this.clouds[0].group.children[0]
        ? ((this.clouds[0].group.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial)
        : null;
      if (cMat) {
        cMat.color.copy(this._scratchSun).lerp(new THREE.Color(0xffffff), cycle < 0.45 ? 0.65 : 0.25);
      }
    }
  }

  // ---------- PARTICLES & SHOCKWAVES ----------

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number, gravity = 18): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.life > 0) continue;
      p.life = 0.36 + Math.random() * 0.26;
      p.maxLife = p.life;
      p.gravity = gravity;
      p.mesh.visible = true;
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(1);
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      const angle = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 5.2;
      p.vx = Math.cos(angle) * spd;
      p.vy = gravity > 0 ? 2.6 + Math.random() * 4.8 : (Math.random() - 0.2) * 1.4;
      p.vz = Math.sin(angle) * spd;
      spawned++;
    }
  }

  private spawnShockwave(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    startScale: number,
    endScale: number,
    duration = 0.38,
  ): void {
    for (let i = 0; i < this.shockwaves.length; i++) {
      const s = this.shockwaves[i];
      if (s.life > 0) continue;
      s.life = duration;
      s.maxLife = duration;
      s.startScale = startScale;
      s.endScale = endScale;
      s.mesh.visible = true;
      s.mesh.position.set(x, y, z);
      s.mesh.scale.setScalar(startScale);
      const mat = s.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(colorHex);
      mat.opacity = 0.85;
      return;
    }
  }

  // ---------- COLLISIONS & SUPPORT ----------

  private computeGroundHeight(): { height: number; onTrain: boolean } {
    let support = 0;
    let onTrain = false;
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      const ox = GAME_CONFIG.lanes[o.lane];
      if (Math.abs(this.playerX - ox) > GAME_CONFIG.trainWidth * 0.56) continue;
      if (o.kind === 'ramp') {
        const frontZ = o.z + o.halfLen;
        const backZ = o.z - o.halfLen;
        if (this.playerZ <= frontZ + 0.22 && this.playerZ >= backZ - 0.35) {
          const t = THREE.MathUtils.clamp((frontZ - this.playerZ) / (o.halfLen * 2), 0, 1);
          const rampY = t * o.height;
          if (rampY > support) {
            support = rampY;
            onTrain = false;
          }
        }
      } else if (o.kind === 'train') {
        const frontZ = o.z + o.halfLen;
        const backZ = o.z - o.halfLen;
        if (this.playerZ <= frontZ + 0.18 && this.playerZ >= backZ - 0.18) {
          // Generous roof-vault forgiveness so skilled side jumps mount the train roof cleanly!
          if (this.playerY >= o.height - 1.12) {
            if (o.height > support) {
              support = o.height;
              onTrain = true;
            }
          }
        }
      }
    }
    return { height: support, onTrain };
  }

  private handleCrash(reason: 'train' | 'barrier' | 'inspector' | 'coin'): void {
    if (reason !== 'coin' && this.invulnTimer > 0) return;

    if (reason !== 'coin' && this.hoverboardActive) {
      this.hoverboardActive = false;
      this.hoverboardTimer = 0;
      this.runner.hoverboard.visible = false;
      this.invulnTimer = GAME_CONFIG.invulnAfterBoardBreak;
      this.shakeIntensity = 0.68;
      this.fovKick = -4.5;
      this.hitPauseTimer = 0.085;
      this.spawnShockwave(this.playerX, this.playerY + 0.35, this.playerZ, 0x22d3ee, 0.5, 4.4, 0.45);
      this.spawnBurst(this.playerX, this.playerY + 0.8, this.playerZ, 0x06b6d4, 22);
      this.spawnBurst(this.playerX, this.playerY + 0.8, this.playerZ, 0xfacc15, 16);
      soundEngine.playBoardBreak();
      this.activeTrick = { id: this.trickSeq++, label: 'PRANCHA SALVOU!', bonus: 0, color: '#22d3ee' };

      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const o = this.obstacles[i];
        if (o.z < this.playerZ + 6 && o.z > this.playerZ - 26 && o.kind !== 'ramp') {
          this.scene.remove(o.mesh);
          this.obstacles.splice(i, 1);
        }
      }
      this.pushHud(true);
      return;
    }

    this.phase = 'gameover';
    this.crashReason = reason;
    soundEngine.stopGroove();
    this.shakeIntensity = reason === 'coin' ? 0.62 : 0.9;
    this.crashAnimTimer = 0;
    this.inspectorDist = 1.05;
    this.spawnShockwave(
      this.playerX,
      this.playerY + 0.25,
      this.playerZ,
      reason === 'coin' ? 0xef4444 : 0xfacc15,
      0.4,
      reason === 'coin' ? 3.8 : 3.2,
      0.55,
    );
    this.spawnBurst(this.playerX, this.playerY + 0.9, this.playerZ, reason === 'coin' ? 0xef4444 : 0xfef08a, 22);
    if (reason === 'coin') {
      soundEngine.playCoinFail();
    } else {
      soundEngine.playGameOver();
    }

    const finalScore = Math.floor(this.score);
    const finalDist = Math.floor(this.distanceMeters);
    const finalTimeMs = Math.floor(this.noCoinTimeMs);
    const today = new Date();
    const dateLabel = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}`;

    if (this.mode === 'nocoin') {
      if (finalScore > this.save.noCoinBestScore) {
        this.save.noCoinBestScore = finalScore;
        this.isNewBest = true;
      }
      if (finalDist > this.save.noCoinBestDistance) {
        this.save.noCoinBestDistance = finalDist;
      }
      if (finalTimeMs > this.save.noCoinBestTimeMs) {
        this.save.noCoinBestTimeMs = finalTimeMs;
        this.noCoinBeatBestTime = true;
      }
      this.save.noCoinHistory = [
        {
          timeMs: finalTimeMs,
          distance: finalDist,
          burlas: this.runBurlas,
          reason,
          date: dateLabel,
        },
        ...this.save.noCoinHistory,
      ].slice(0, 8);
    } else {
      if (finalScore > this.save.bestScore) {
        this.save.bestScore = finalScore;
        this.isNewBest = true;
      }
      this.save.totalCoins += this.runCoins;
    }

    this.save.totalDistance += finalDist;
    this.save.totalRuns += 1;
    this.save.totalBurlas += this.runBurlas;

    const mergedRuns = [
      ...this.save.topRuns,
      { score: finalScore, coins: this.runCoins, distance: finalDist, date: dateLabel },
    ]
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    this.save.topRuns = mergedRuns;

    this.updateMissionProgress();
    persistSave(this.save);
    this.onRunComplete?.({
      mode: this.mode,
      score: finalScore,
      distance: finalDist,
      burlas: this.runBurlas,
      timeMs: finalTimeMs,
      isNewBest: this.isNewBest,
      beatBestTime: this.noCoinBeatBestTime,
      save: this.cloneSave(),
    });
    this.pushHud(true);
  }

  private handleStumble(): void {
    if (this.invulnTimer > 0) return;
    if (this.stumbleTimer > 0.15) {
      this.handleCrash('inspector');
      return;
    }
    this.stumbleTimer = GAME_CONFIG.stumbleDuration;
    this.lastStumbleAt = this.animTime;
    this.shakeIntensity = 0.4;
    this.lane = this.prevLane;
    this.spawnBurst(this.playerX, this.playerY + 0.9, this.playerZ, 0xf97316, 10);
    soundEngine.playStumble();
    soundEngine.playWhistle();
  }

  private checkCollisions(): void {
    if (this.powerTimers.jetpack > 0) return;

    const isRolling = this.rollTimer > 0;
    const pHeadY = this.playerY + (isRolling ? GAME_CONFIG.playerRollHeight : GAME_CONFIG.playerStandHeight);
    const pFootY = this.playerY;

    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (o.kind === 'ramp') continue;

      const ox = GAME_CONFIG.lanes[o.lane];
      const dx = Math.abs(this.playerX - ox);
      const halfW = o.kind === 'train' ? GAME_CONFIG.trainWidth * 0.48 : 0.98;
      const frontZ = o.z + o.halfLen;
      const backZ = o.z - o.halfLen;

      // Late train dodge burla (just switched out of oncoming train lane right in front!)
      if (
        o.kind === 'train' &&
        o.speed > 0 &&
        !o.nearMissAwarded &&
        this.playerZ < frontZ &&
        this.playerZ > frontZ - 4.2 &&
        dx > halfW &&
        dx < 3.4 &&
        this.animTime - this.lastLaneSwitchTime < 0.55
      ) {
        o.nearMissAwarded = true;
        this.fovKick = Math.max(this.fovKick, 4.2);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.2);
        this.awardBurla('QUASE!', 95, '#f43f5e', 0xf43f5e);
      }

      // Clean barrier burla detection
      if (
        (o.kind === 'lowBarrier' || o.kind === 'highBarrier') &&
        !o.clearedAwarded &&
        dx <= halfW + 0.25 &&
        this.playerZ < backZ - 0.35
      ) {
        o.clearedAwarded = true;
        if (o.kind === 'lowBarrier' && pFootY >= 0.9) {
          this.awardBurla('SALTO LIMPO!', 45, '#fde047', 0xfde047);
        } else if (o.kind === 'highBarrier' && isRolling) {
          this.awardBurla('ROLOU!', 45, '#38bdf8', 0x38bdf8);
        }
      }

      if (dx > halfW + GAME_CONFIG.playerRadius * 0.65) continue;

      const overlapZ = this.playerZ - GAME_CONFIG.playerRadius <= frontZ && this.playerZ + GAME_CONFIG.playerRadius >= backZ;
      if (!overlapZ) continue;

      if (o.kind === 'train') {
        if (pFootY >= o.height - 1.05) {
          // Safe roof landing / vault!
          if (!o.clearedAwarded && pFootY < o.height + 0.25) {
            o.clearedAwarded = true;
            if (this.animTime - this.lastLaneSwitchTime < 0.45) {
              this.awardBurla('TETO!', 70, '#22d3ee', 0x22d3ee);
            }
          }
          continue;
        }
        const prevCenterDist = Math.abs(this.playerZ - frontZ);
        const lateralMovingInto = Math.abs(this.playerX - GAME_CONFIG.lanes[this.lane]) > 0.35;
        if (prevCenterDist > 1.35 && lateralMovingInto && !o.stumbled) {
          o.stumbled = true;
          this.handleStumble();
          return;
        }
        this.handleCrash('train');
        return;
      }

      if (o.kind === 'lowBarrier') {
        if (pFootY >= 0.92) continue;
        if (o.stumbled) continue;
        o.stumbled = true;
        this.handleCrash('barrier');
        return;
      }

      if (o.kind === 'highBarrier') {
        if (isRolling || pHeadY <= 1.12) continue;
        if (pFootY >= 2.2) continue;
        if (o.stumbled) continue;
        o.stumbled = true;
        this.handleCrash('barrier');
        return;
      }
    }
  }

  // ---------- MAIN TICK ----------

  private update(dt: number): void {
    this.animTime += dt;

    if (this.phase === 'menu') {
      this.menuCameraAngle += dt * 0.35;
      this.animateRunnerMenu(dt);
      this.updateCollectiblesSpin(dt);
      this.updateSkyDetails(dt);
      this.updateParticles(dt);
      this.updateShockwaves(dt);
      this.updateCameraMenu(dt);
      return;
    }

    if (this.phase === 'paused') {
      return;
    }

    if (this.phase === 'gameover') {
      this.crashAnimTimer += dt;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.2);
      this.updateParticles(dt);
      this.updateShockwaves(dt);
      this.inspector.root.position.set(
        THREE.MathUtils.damp(this.inspector.root.position.x, this.playerX + 0.62, 7, dt),
        this.groundHeight,
        THREE.MathUtils.damp(this.inspector.root.position.z, this.playerZ + 1.18, 7, dt),
      );
      this.inspector.root.rotation.y = THREE.MathUtils.damp(this.inspector.root.rotation.y, 0.45, 7, dt);
      this.dog.root.position.set(
        THREE.MathUtils.damp(this.dog.root.position.x, this.playerX - 0.88, 7, dt),
        this.groundHeight,
        THREE.MathUtils.damp(this.dog.root.position.z, this.playerZ + 0.92, 7, dt),
      );
      this.dog.root.rotation.y = THREE.MathUtils.damp(this.dog.root.rotation.y, -0.55, 7, dt);
      this.animateGameOver(dt);
      this.updateCameraPlaying(dt);
      return;
    }

    if (this.reviveCountdownTimer > 0) {
      this.reviveCountdownTimer = Math.max(0, this.reviveCountdownTimer - dt);
      const step = Math.ceil(this.reviveCountdownTimer * 3);
      if (step < this.lastReviveBeepStep) {
        this.lastReviveBeepStep = step;
        soundEngine.playCountdownBeep(step === 0);
      }
      this.updateParticles(dt);
      this.updateShockwaves(dt);
      this.updateCameraPlaying(dt);
      this.pushHud(false);
      return;
    }

    if (this.hitPauseTimer > 0) {
      this.hitPauseTimer -= dt;
      this.updateParticles(dt);
      this.updateShockwaves(dt);
      return;
    }

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.combo = 0;
        this.activeTrick = null;
      }
    }

    // Power-up countdowns
    (Object.keys(this.powerTimers) as PowerUpType[]).forEach((k) => {
      if (this.powerTimers[k] > 0) {
        this.powerTimers[k] = Math.max(0, this.powerTimers[k] - dt);
      }
    });
    const jetpackOn = this.powerTimers.jetpack > 0;
    const magnetOn = this.powerTimers.magnet > 0 && this.mode !== 'nocoin';
    const sneakersOn = this.powerTimers.sneakers > 0;
    const multOn = this.powerTimers.multiplier > 0;

    if (this.hoverboardActive) {
      this.hoverboardTimer -= dt;
      if (this.hoverboardTimer <= 0) {
        this.hoverboardActive = false;
        this.runner.hoverboard.visible = false;
      }
    }

    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.bufferedJumpTimer > 0) this.bufferedJumpTimer -= dt;
    if (this.bufferedRollTimer > 0) this.bufferedRollTimer -= dt;
    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    this.currentSpeed = Math.min(GAME_CONFIG.maxSpeed, this.currentSpeed + GAME_CONFIG.speedAccelPerSec * dt);
    const activeSpeed = this.currentSpeed + (jetpackOn ? GAME_CONFIG.jetpackSpeedBonus : 0);
    const speedRatio = THREE.MathUtils.clamp((activeSpeed - GAME_CONFIG.baseSpeed) / (GAME_CONFIG.maxSpeed - GAME_CONFIG.baseSpeed), 0, 1);
    soundEngine.setGrooveIntensity(speedRatio);

    const dz = activeSpeed * dt;
    this.playerZ -= dz;
    this.distanceMeters += dz;

    // Celebrate sprinting past the glowing No Coin PB Distance Finish Arch!
    if (this.pbGate && !this.pbGatePassed && this.playerZ <= this.pbGate.position.z) {
      this.pbGatePassed = true;
      this.fovKick = 5.0;
      this.spawnShockwave(this.playerX, this.playerY + 0.3, this.playerZ, 0x34d399, 0.6, 5.2, 0.6);
      this.spawnBurst(this.playerX, this.playerY + 1.8, this.playerZ, 0x34d399, 20);
      this.spawnBurst(this.playerX, this.playerY + 1.8, this.playerZ, 0xfde047, 16);
      this.activeTrick = { id: this.trickSeq++, label: 'PASSOU DO PB!', bonus: 200, color: '#34d399' };
      this.score += 200;
      soundEngine.playMysteryBox();
    }
    if (this.mode === 'nocoin') {
      this.noCoinTimeMs += dt * 1000;
      if (
        !this.noCoinBeatBestTime &&
        this.save.noCoinBestTimeMs > 0 &&
        this.noCoinTimeMs > this.save.noCoinBestTimeMs
      ) {
        this.noCoinBeatBestTime = true;
        this.activeTrick = {
          id: this.trickSeq++,
          label: 'RECORDE DE TEMPO!',
          bonus: 150,
          color: '#34d399',
        };
        this.score += 150;
        soundEngine.playPowerUp();
      }
    }
    const scoreMult = this.getBaseMultiplier() * (multOn ? 2 : 1);
    this.score += dz * 1.15 * scoreMult;

    this.updateAtmosphere(this.distanceMeters);

    const targetX = GAME_CONFIG.lanes[this.lane];
    const prevX = this.playerX;
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, GAME_CONFIG.laneSwitchRate, dt);
    const vx = (this.playerX - prevX) / Math.max(dt, 0.001);
    this.laneTilt = THREE.MathUtils.damp(this.laneTilt, THREE.MathUtils.clamp(-vx * 0.03, -0.34, 0.34), 13, dt);

    if (jetpackOn) {
      this.playerY = THREE.MathUtils.damp(this.playerY, GAME_CONFIG.jetpackHeight, 5.5, dt);
      this.playerVy = 0;
      this.onGround = false;
      this.rollTimer = 0;
      if (Math.random() < dt * (this.mode === 'nocoin' ? 0.65 : 1.6)) {
        this.spawnJetpackCoins();
      }
    } else {
      const support = this.computeGroundHeight();
      const prevOnGround = this.onGround;
      this.groundHeight = support.height;

      // Grant coyote time when stepping off a train roof edge!
      if (prevOnGround && this.wasOnTrainRoof && this.playerY > this.groundHeight + 0.15) {
        this.coyoteTimer = GAME_CONFIG.coyoteTime;
      }
      this.wasOnTrainRoof = support.onTrain;
      this.onTrainRoof = support.onTrain && this.onGround;

      if (!this.onGround || this.playerY > this.groundHeight + 0.06) {
        this.onGround = false;
        const preVy = this.playerVy;
        this.playerVy -= GAME_CONFIG.gravity * dt;
        this.playerY += this.playerVy * dt;
        if (this.playerY <= this.groundHeight) {
          this.playerY = this.groundHeight;
          this.playerVy = 0;
          this.onGround = true;
          this.coyoteTimer = 0;
          const heavyLand = preVy < -24;
          this.landTimer = heavyLand ? 0.22 : 0.14;
          this.landHeavy = heavyLand;
          this.squashY = heavyLand ? 0.7 : 0.84;
          this.squashXZ = heavyLand ? 1.22 : 1.12;
          if (heavyLand) {
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
            this.spawnShockwave(this.playerX, this.groundHeight + 0.07, this.playerZ, 0xe2e8f0, 0.35, 2.2, 0.3);
          }
          this.spawnBurst(this.playerX, this.groundHeight + 0.08, this.playerZ, 0xd6cfc2, heavyLand ? 8 : 4);
          soundEngine.playLand(heavyLand, support.onTrain);
          if (this.bufferedRollTimer > 0) {
            this.executeRoll();
          } else if (this.bufferedJumpTimer > 0) {
            this.executeJump();
          }
        }
      } else {
        this.playerY = this.groundHeight;
        this.playerVy = 0;
        if (this.bufferedJumpTimer > 0) {
          this.executeJump();
        }
      }
    }

    if (this.rollTimer > 0) {
      this.rollTimer = Math.max(0, this.rollTimer - dt);
      this.rollElapsed += dt;
      if (this.rollTimer === 0) {
        this.rollElapsed = 0;
        this.runner.body.rotation.x = 0;
      }
    }

    if (this.landTimer > 0) this.landTimer = Math.max(0, this.landTimer - dt);

    // Smoothly settle squash-and-stretch and FOV kick back to neutral
    this.squashY = THREE.MathUtils.damp(this.squashY, 1, 14, dt);
    this.squashXZ = THREE.MathUtils.damp(this.squashXZ, 1, 14, dt);
    this.fovKick = THREE.MathUtils.damp(this.fovKick, 0, 7, dt);

    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (o.speed > 0) {
        o.z += o.speed * dt;
        o.mesh.position.z = o.z;
        if (o.beacon) {
          o.beacon.visible = Math.floor(this.animTime * 10) % 2 === 0;
        }
        const dist = this.playerZ - o.z;
        if (!o.hornPlayed && dist > 18 && dist < 72) {
          o.hornPlayed = true;
          soundEngine.playTrainHorn();
        }
        // Doppler rush whoosh right as oncoming express train sweeps past!
        if (!o.whooshPlayed && dist < 6 && dist > -4 && o.lane !== this.lane) {
          o.whooshPlayed = true;
          soundEngine.playTrainWhoosh();
        }
      }
    }

    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i];
      if (c.z > this.playerZ + GAME_CONFIG.chunkLength * 1.5) {
        let minZ = c.z;
        for (let j = 0; j < this.chunks.length; j++) {
          if (this.chunks[j].z < minZ) minZ = this.chunks[j].z;
        }
        c.z = minZ - GAME_CONFIG.chunkLength;
        c.group.position.z = c.z;
      }
    }

    this.updateOverheadBanners(dt, jetpackOn);

    while (this.nextSpawnZ > this.playerZ - 210) {
      this.spawnWave();
    }
    this.pruneEntities();

    // Update coins & No Coin dodge / fail checks!
    const magnetRange = magnetOn ? 11.5 : 0;
    const pickupSq =
      this.mode === 'nocoin'
        ? GAME_CONFIG.coinPickupSqNoCoin
        : this.hoverboardActive
          ? GAME_CONFIG.coinPickupSqHover
          : GAME_CONFIG.coinPickupSqClassic;

    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (c.collected) continue;
      c.mesh.rotation.y += dt * 3.4;

      if (magnetOn) {
        const dx = this.playerX - c.x;
        const dy = this.playerY + 1.0 - c.y;
        const dzC = this.playerZ - c.z;
        const distSq = dx * dx + dy * dy + dzC * dzC;
        if (distSq < magnetRange * magnetRange) {
          const pull = 1 - Math.exp(-13 * dt);
          c.x += dx * pull;
          c.y += dy * pull;
          c.z += dzC * pull;
          c.mesh.position.set(c.x, c.y, c.z);
        }
      }

      const pdx = this.playerX - c.x;
      const pdy = this.playerY + (this.rollTimer > 0 ? 0.45 : 0.95) - c.y;
      const pdz = this.playerZ - c.z;
      const distSq = pdx * pdx + pdy * pdy + pdz * pdz;

      if (distSq < pickupSq) {
        c.collected = true;
        if (this.mode === 'nocoin') {
          // Keep the touched coin visible, enlarged & bright red to mark exact failure spot!
          const hitMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
          c.mesh.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              (child as THREE.Mesh).material = hitMat;
            }
          });
          c.mesh.scale.setScalar(1.65);
          c.mesh.visible = true;
          this.handleCrash('coin');
          return;
        }
        c.mesh.visible = false;
        this.runCoins += 1;
        this.score += 12 * scoreMult;
        this.spawnBurst(c.x, c.y, c.z, 0xfacc15, 5);
        soundEngine.playCoin();
      } else if (
        this.mode === 'nocoin' &&
        !c.dodged &&
        this.playerZ < c.z - 0.5 &&
        Math.abs(this.playerX - c.x) < 1.35 &&
        Math.abs(this.playerY + 0.9 - c.y) < 1.45
      ) {
        c.dodged = true;
        if (Math.random() < 0.35) {
          this.awardBurla('DESVIO!', 35, '#22d3ee', 0x22d3ee);
        }
      }
    }

    for (let i = 0; i < this.powerUps.length; i++) {
      const p = this.powerUps[i];
      if (p.collected) continue;
      p.mesh.rotation.y += dt * 2.4;
      p.mesh.position.y = p.y + Math.sin(this.animTime * 4 + p.id) * 0.18;

      const pdx = this.playerX - p.x;
      const pdy = this.playerY + 1.0 - p.mesh.position.y;
      const pdz = this.playerZ - p.z;
      if (pdx * pdx + pdy * pdy + pdz * pdz < 1.95) {
        p.collected = true;
        p.mesh.visible = false;
        this.runPowerUps += 1;
        this.fovKick = 4.2;
        const dur = getPowerUpDuration(p.type, this.save.powerLevels[p.type] || 1);
        this.powerTimers[p.type] = dur;
        if (p.type === 'jetpack') {
          this.onGround = false;
          this.rollTimer = 0;
          this.rollElapsed = 0;
          if (this.mode !== 'nocoin') this.spawnJetpackCoins();
        }
        const pColor = new THREE.Color(GAME_CONFIG.powerUpColors[p.type]).getHex();
        this.spawnShockwave(p.x, this.playerY + 0.3, p.z, pColor, 0.4, 2.8, 0.4);
        this.spawnBurst(p.x, p.mesh.position.y, p.z, pColor, 14);
        soundEngine.playPowerUp();
        this.pushHud(true);
      }
    }

    // Mystery Box collectibles & surprise rewards!
    for (let i = 0; i < this.mysteryBoxesList.length; i++) {
      const b = this.mysteryBoxesList[i];
      if (b.collected) continue;
      b.mesh.rotation.y += dt * 2.8;
      b.mesh.rotation.x = Math.sin(this.animTime * 2.5 + b.id) * 0.16;
      b.mesh.position.y = b.y + Math.sin(this.animTime * 4.2 + b.id) * 0.22;

      const bdx = this.playerX - b.x;
      const bdy = this.playerY + 1.0 - b.mesh.position.y;
      const bdz = this.playerZ - b.z;
      if (bdx * bdx + bdy * bdy + bdz * bdz < 2.2) {
        b.collected = true;
        b.mesh.visible = false;
        this.runMysteryBoxes += 1;
        this.fovKick = 5.0;
        this.spawnShockwave(b.x, b.mesh.position.y, b.z, 0xfde047, 0.4, 3.6, 0.45);
        this.spawnBurst(b.x, b.mesh.position.y, b.z, 0xa855f7, 12);
        this.spawnBurst(b.x, b.mesh.position.y, b.z, 0xfde047, 12);
        soundEngine.playMysteryBox();

        const roll = Math.random();
        if (this.mode === 'nocoin') {
          if (roll < 0.45) {
            this.save.hoverboards += 1;
            this.activeTrick = { id: this.trickSeq++, label: 'CAIXA: +1 PRANCHA!', bonus: 150, color: '#22d3ee' };
            this.score += 150;
          } else if (roll < 0.72) {
            this.save.keys += 1;
            this.activeTrick = { id: this.trickSeq++, label: 'CAIXA: +1 CHAVE!', bonus: 200, color: '#38bdf8' };
            this.score += 200;
          } else {
            this.activeTrick = { id: this.trickSeq++, label: 'CAIXA: +400 PTS!', bonus: 400, color: '#fde047' };
            this.score += 400;
          }
        } else {
          if (roll < 0.42) {
            const bonusCoins = 60 + Math.floor(Math.random() * 60);
            this.save.totalCoins += bonusCoins;
            this.activeTrick = { id: this.trickSeq++, label: `CAIXA: +${bonusCoins} MOEDAS!`, bonus: 120, color: '#facc15' };
            this.score += 120;
          } else if (roll < 0.76) {
            this.save.hoverboards += 1;
            this.activeTrick = { id: this.trickSeq++, label: 'CAIXA: +1 PRANCHA!', bonus: 120, color: '#22d3ee' };
            this.score += 120;
          } else {
            this.save.keys += 1;
            this.activeTrick = { id: this.trickSeq++, label: 'CAIXA: +1 CHAVE!', bonus: 180, color: '#38bdf8' };
            this.score += 180;
          }
        }
        persistSave(this.save);
        this.pushHud(true);
      }
    }

    this.checkCollisions();

    this.runner.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.runner.root.rotation.y = THREE.MathUtils.damp(this.runner.root.rotation.y, 0, this.startIntroActive ? 9 : 14, dt);
    this.runner.root.rotation.z = this.laneTilt;
    this.runner.root.scale.set(this.squashXZ, this.squashY, this.squashXZ);
    this.runner.jetpack.visible = jetpackOn;
    this.runner.backpack.visible = !jetpackOn;
    this.runner.magnetAura.visible = magnetOn;
    this.runner.magnetAura.rotation.z += dt * 4.5;
    this.runner.sneakerGlowLeft.visible = sneakersOn;
    this.runner.sneakerGlowRight.visible = sneakersOn;

    // Continuous hoverboard plasma trail, train-roof metallic sparks, fever sparks & jetpack exhaust
    const feverOn = this.combo >= 4 && this.comboTimer > 0;
    this.trailAccum += dt;
    if (this.trailAccum > (feverOn ? 0.038 : 0.052)) {
      this.trailAccum = 0;
      if (this.hoverboardActive) {
        this.spawnBurst(this.playerX, this.playerY + 0.14, this.playerZ + 0.95, this.runner.materials.boardThruster.color.getHex(), 1, 2);
      } else if (jetpackOn) {
        this.spawnBurst(this.playerX + (Math.random() - 0.5) * 0.3, this.playerY + 0.3, this.playerZ + 0.35, 0xf97316, 1, 3);
      } else if (sneakersOn && this.onGround) {
        this.spawnBurst(this.playerX + (Math.random() - 0.5) * 0.3, this.groundHeight + 0.09, this.playerZ + 0.3, 0xa3e635, 1, 5);
      } else if (this.onTrainRoof && this.onGround && !this.rollTimer) {
        this.spawnBurst(this.playerX + (Math.random() - 0.5) * 0.28, this.groundHeight + 0.08, this.playerZ + 0.35, 0x7dd3fc, 1, 9);
      } else if (feverOn && this.onGround) {
        this.spawnBurst(this.playerX + (Math.random() - 0.5) * 0.45, this.groundHeight + 0.35, this.playerZ + 0.4, Math.random() < 0.5 ? 0xfacc15 : 0x22d3ee, 1, 2);
      } else if (this.onGround && speedRatio > 0.25 && !this.rollTimer) {
        this.spawnBurst(this.playerX + (Math.random() - 0.5) * 0.24, this.groundHeight + 0.06, this.playerZ + 0.35, 0xc5bfb4, 1, 4);
      }
    }

    if (this.invulnTimer > 0) {
      this.runner.body.visible = Math.floor(this.invulnTimer * 16) % 2 === 0;
    } else {
      this.runner.body.visible = true;
    }

    this.animateRunnerActive(dt, jetpackOn, activeSpeed, speedRatio);

    const shadowScale = THREE.MathUtils.clamp(1 - (this.playerY - this.groundHeight) * 0.14, 0.35, 1.0);
    this.runnerShadow.position.set(this.playerX, this.groundHeight + 0.05, this.playerZ);
    this.runnerShadow.scale.setScalar(shadowScale);
    (this.runnerShadow.material as THREE.MeshBasicMaterial).opacity = 0.55 * shadowScale;

    if (this.hoverGlow) {
      this.hoverGlow.visible = this.hoverboardActive;
      if (this.hoverboardActive) {
        this.hoverGlow.position.set(this.playerX, this.groundHeight + 0.065, this.playerZ);
        const hMat = this.hoverGlow.material as THREE.MeshBasicMaterial;
        hMat.color.copy(this.runner.materials.boardThruster.color);
        const pulse = 0.92 + Math.sin(this.animTime * 14) * 0.12;
        this.hoverGlow.scale.setScalar(shadowScale * pulse);
        hMat.opacity = 0.38 * shadowScale;
      }
    }

    if (this.startIntroActive) {
      this.startIntroTimer += dt;
      const p = this.startIntroTimer;
      // Spring-pop the guard's exclamation mark (!) and briefly track flashlight
      if (p < 0.72) {
        const popScale = p < 0.16 ? THREE.MathUtils.lerp(0.2, 1.38, p / 0.16) : p < 0.28 ? THREE.MathUtils.lerp(1.38, 1.0, (p - 0.16) / 0.12) : Math.max(0.01, 1 - Math.max(0, p - 0.5) / 0.22);
        this.inspector.alertMark.visible = true;
        this.inspector.alertMark.scale.setScalar(popScale);
        this.inspector.alertMark.position.y = 2.38 + Math.sin(p * 18) * 0.06;
      } else {
        this.inspector.alertMark.visible = false;
      }
      this.inspector.flashlightBeam.visible = p < 0.55;
      if (p >= 1.15 || this.playerZ < -26) {
        this.startIntroActive = false;
        this.inspector.alertMark.visible = false;
        this.inspector.flashlightBeam.visible = false;
        if (this.menuTagTrain) this.menuTagTrain.visible = false;
      }
    }

    const targetInspectorDist = jetpackOn ? 14 : this.stumbleTimer > 0 ? 2.15 : 6.4;
    this.inspectorDist = THREE.MathUtils.damp(this.inspectorDist, targetInspectorDist, 3.6, dt);
    const inspX = THREE.MathUtils.damp(this.inspector.root.position.x, this.playerX, 5.2, dt);
    const inspZ = this.playerZ + this.inspectorDist;
    this.inspector.root.position.set(inspX, this.groundHeight, inspZ);
    this.inspector.root.rotation.y = THREE.MathUtils.damp(this.inspector.root.rotation.y, 0, 8, dt);
    this.animateInspector(dt);

    this.dog.root.position.set(inspX + 0.95, this.groundHeight, inspZ - 0.45);
    this.dog.root.rotation.y = THREE.MathUtils.damp(this.dog.root.rotation.y, 0, 8, dt);
    this.animateDog(dt);

    this.skyDome.position.set(this.playerX, 0, this.playerZ - 18);
    this.keyLight.position.set(this.playerX + 16, 28, this.playerZ + 16);
    this.keyLight.target.position.set(this.playerX, 0, this.playerZ - 10);

    this.updateSkyDetails(dt);
    this.updateParticles(dt);
    this.updateShockwaves(dt);
    this.updateSpeedLines(dt, speedRatio, jetpackOn || this.hoverboardActive || feverOn);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.8);
    if (this.introZoomTimer > 0) this.introZoomTimer = Math.max(0, this.introZoomTimer - dt);
    this.updateCameraPlaying(dt);

    const now = performance.now();
    if (now - this.lastHudPush > 75) {
      this.pushHud(false);
    }
  }

  private animateGameOver(dt: number): void {
    const r = this.runner;
    const t = this.crashAnimTimer;
    const coinFail = this.crashReason === 'coin';

    if (coinFail) {
      // Shocked face-palm / hands-up disbelief when touching a forbidden coin!
      r.body.position.y = THREE.MathUtils.damp(r.body.position.y, 0.84, 8, dt);
      r.body.rotation.x = THREE.MathUtils.damp(r.body.rotation.x, -0.1, 8, dt);
      r.torso.rotation.x = THREE.MathUtils.damp(r.torso.rotation.x, -0.18 + Math.sin(t * 6) * 0.04, 8, dt);
      r.torso.rotation.y = THREE.MathUtils.damp(r.torso.rotation.y, 0, 8, dt);
      r.head.rotation.x = THREE.MathUtils.damp(r.head.rotation.x, 0.16, 8, dt);
      r.head.rotation.y = Math.sin(t * 7.5) * 0.34;
      r.leftArm.rotation.x = THREE.MathUtils.damp(r.leftArm.rotation.x, 2.35, 10, dt);
      r.rightArm.rotation.x = THREE.MathUtils.damp(r.rightArm.rotation.x, 2.35, 10, dt);
      r.leftArm.rotation.z = THREE.MathUtils.damp(r.leftArm.rotation.z, -0.32, 10, dt);
      r.rightArm.rotation.z = THREE.MathUtils.damp(r.rightArm.rotation.z, 0.32, 10, dt);
      r.leftElbow.rotation.x = THREE.MathUtils.damp(r.leftElbow.rotation.x, 0.72, 10, dt);
      r.rightElbow.rotation.x = THREE.MathUtils.damp(r.rightElbow.rotation.x, 0.72, 10, dt);
      r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, 0.25, 8, dt);
      r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, -0.1, 8, dt);
      r.leftKnee.rotation.x = THREE.MathUtils.damp(r.leftKnee.rotation.x, -0.45, 8, dt);
      r.rightKnee.rotation.x = THREE.MathUtils.damp(r.rightKnee.rotation.x, -0.3, 8, dt);
    } else {
      // Dramatic stumble-down crouch with head shake
      r.body.position.y = THREE.MathUtils.damp(r.body.position.y, 0.56, 8, dt);
      r.body.rotation.x = THREE.MathUtils.damp(r.body.rotation.x, -0.38, 8, dt);
      r.torso.rotation.x = THREE.MathUtils.damp(r.torso.rotation.x, -0.45, 8, dt);
      r.torso.rotation.y = THREE.MathUtils.damp(r.torso.rotation.y, 0, 8, dt);
      r.head.rotation.x = THREE.MathUtils.damp(r.head.rotation.x, 0.35 + Math.sin(t * 4) * 0.05, 8, dt);
      r.head.rotation.y = Math.sin(t * 6.5) * 0.28;
      r.leftArm.rotation.x = THREE.MathUtils.damp(r.leftArm.rotation.x, 1.3, 8, dt);
      r.rightArm.rotation.x = THREE.MathUtils.damp(r.rightArm.rotation.x, 1.05, 8, dt);
      r.leftArm.rotation.z = THREE.MathUtils.damp(r.leftArm.rotation.z, -0.4, 8, dt);
      r.rightArm.rotation.z = THREE.MathUtils.damp(r.rightArm.rotation.z, 0.38, 8, dt);
      r.leftElbow.rotation.x = THREE.MathUtils.damp(r.leftElbow.rotation.x, 1.15, 8, dt);
      r.rightElbow.rotation.x = THREE.MathUtils.damp(r.rightElbow.rotation.x, 1.05, 8, dt);
      r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, 0.85, 8, dt);
      r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, 0.65, 8, dt);
      r.leftKnee.rotation.x = THREE.MathUtils.damp(r.leftKnee.rotation.x, -1.25, 8, dt);
      r.rightKnee.rotation.x = THREE.MathUtils.damp(r.rightKnee.rotation.x, -1.05, 8, dt);
    }

    r.scarf.rotation.x = THREE.MathUtils.damp(r.scarf.rotation.x, 0.28 + Math.sin(t * 3) * 0.08, 6, dt);
    r.scarfTailA.rotation.x = Math.sin(t * 3.5) * 0.1;
    r.scarfTailB.rotation.x = Math.sin(t * 3.5 + 1.1) * 0.1;

    // Inspector scolding with flashlight beam shake!
    const insp = this.inspector;
    insp.body.position.y = THREE.MathUtils.damp(insp.body.position.y, 0.95 + Math.abs(Math.sin(t * 6)) * 0.04, 10, dt);
    insp.body.rotation.x = THREE.MathUtils.damp(insp.body.rotation.x, -0.08, 8, dt);
    insp.torso.rotation.y = Math.sin(t * 3.5) * 0.16;
    insp.head.rotation.y = Math.sin(t * 5) * 0.18;
    insp.head.rotation.x = 0.08;
    insp.leftArm.rotation.x = 1.65 + Math.sin(t * 10) * 0.35;
    insp.leftElbow.rotation.x = 0.85 + Math.cos(t * 10) * 0.22;
    insp.rightArm.rotation.x = 0.92 + Math.sin(t * 4) * 0.14;
    insp.rightElbow.rotation.x = 0.72;
    insp.leftLeg.rotation.x = THREE.MathUtils.damp(insp.leftLeg.rotation.x, 0.08, 8, dt);
    insp.rightLeg.rotation.x = THREE.MathUtils.damp(insp.rightLeg.rotation.x, -0.08, 8, dt);
    insp.leftKnee.rotation.x = THREE.MathUtils.damp(insp.leftKnee.rotation.x, -0.1, 8, dt);
    insp.rightKnee.rotation.x = THREE.MathUtils.damp(insp.rightKnee.rotation.x, -0.1, 8, dt);

    // Dog hopping happily & barking with flopping ears!
    const dog = this.dog;
    const hop = Math.abs(Math.sin(t * 11));
    dog.body.position.y = 0.42 + hop * 0.16;
    dog.body.rotation.x = Math.sin(t * 11) * 0.16;
    dog.head.rotation.x = -0.18 - hop * 0.22;
    dog.head.rotation.y = Math.sin(t * 5) * 0.18;
    dog.leftEar.rotation.z = -0.12 - hop * 0.35;
    dog.rightEar.rotation.z = 0.12 + hop * 0.35;
    dog.tail.rotation.y = Math.sin(t * 22) * 0.65;
    dog.legs.forEach((leg, i) => {
      leg.rotation.x = (i < 2 ? 0.35 : -0.35) * hop;
    });
  }

  private animateRunnerMenu(dt: number): void {
    const t = this.animTime;
    this.runCycle += dt * 3.1;
    const isBoard = this.previewMode === 'board';
    const isSkin = this.previewMode === 'skin';
    const isWardrobe = isBoard || isSkin;
    const r = this.runner;
    r.hoverboard.visible = isBoard;
    r.sprayCan.visible = !isWardrobe;

    if (isWardrobe) {
      const targetRotY = Math.PI + Math.sin(t * 0.85) * 0.48;
      r.root.position.x = THREE.MathUtils.damp(r.root.position.x, 0, 8, dt);
      r.root.position.z = THREE.MathUtils.damp(r.root.position.z, 0, 8, dt);
      r.root.rotation.y = THREE.MathUtils.damp(r.root.rotation.y, targetRotY, 6, dt);
      r.root.rotation.z = THREE.MathUtils.damp(r.root.rotation.z, 0, 8, dt);
    } else {
      r.root.position.x = THREE.MathUtils.damp(r.root.position.x, -0.48, 8, dt);
      r.root.position.z = THREE.MathUtils.damp(r.root.position.z, -2.15, 8, dt);
      // Angled toward the graffiti mural wall with occasional nervous glances toward the guard
      const glanceCycle = Math.sin(t * 1.15);
      const glance = glanceCycle > 0.72 ? (glanceCycle - 0.72) / 0.28 : 0;
      const targetRotY = Math.PI * 0.62 - glance * 0.22;
      r.root.rotation.y = THREE.MathUtils.damp(r.root.rotation.y, targetRotY, 6, dt);
      r.root.rotation.z = THREE.MathUtils.damp(r.root.rotation.z, 0, 8, dt);
    }

    // Gentle city breeze scarf motion
    r.scarf.rotation.x = THREE.MathUtils.damp(r.scarf.rotation.x, 0.1 + Math.sin(t * 3.2) * 0.08, 8, dt);
    r.scarf.rotation.y = Math.sin(t * 2.1) * 0.18;
    r.scarfTailA.rotation.x = Math.sin(t * 4.2) * 0.12;
    r.scarfTailB.rotation.x = Math.sin(t * 4.2 + 1.3) * 0.14;
    r.backpack.rotation.x = Math.sin(t * 2.5) * 0.03;

    if (isBoard) {
      // Live floating hover-surf stance with balanced knee flex & flowing arms!
      const bob = Math.sin(t * 3.8);
      r.hoverboard.position.y = 0.16 + bob * 0.045;
      r.hoverboard.rotation.z = Math.sin(t * 2.1) * 0.08;
      r.hoverboard.rotation.x = Math.cos(t * 2.7) * 0.04;
      r.body.position.y = THREE.MathUtils.damp(r.body.position.y, 0.99 + bob * 0.045, 10, dt);
      r.body.rotation.x = THREE.MathUtils.damp(r.body.rotation.x, -0.06, 8, dt);
      r.body.rotation.y = THREE.MathUtils.damp(r.body.rotation.y, 0.82, 8, dt);
      r.body.rotation.z = Math.sin(t * 2.1) * 0.06;
      r.torso.rotation.x = THREE.MathUtils.damp(r.torso.rotation.x, -0.1, 8, dt);
      r.torso.rotation.y = THREE.MathUtils.damp(r.torso.rotation.y, -0.25 + Math.sin(t * 1.9) * 0.08, 8, dt);
      r.torso.rotation.z = -Math.sin(t * 2.1) * 0.05;
      r.head.rotation.y = THREE.MathUtils.damp(r.head.rotation.y, -0.56 + Math.sin(t * 1.2) * 0.14, 7, dt);
      r.head.rotation.x = 0.06 + Math.sin(t * 2.4) * 0.04;
      r.leftArm.rotation.z = -0.78 + Math.sin(t * 2.6) * 0.1;
      r.rightArm.rotation.z = 0.72 - Math.sin(t * 2.6) * 0.1;
      r.leftArm.rotation.x = 0.22;
      r.rightArm.rotation.x = -0.14;
      r.leftElbow.rotation.x = 0.45 + Math.sin(t * 2.6) * 0.1;
      r.rightElbow.rotation.x = 0.55 - Math.sin(t * 2.6) * 0.1;
      r.leftLeg.rotation.x = 0.26;
      r.rightLeg.rotation.x = -0.24;
      r.leftKnee.rotation.x = -0.48 - bob * 0.08;
      r.rightKnee.rotation.x = -0.34 - bob * 0.08;
      r.leftFoot.rotation.x = 0.2;
      r.rightFoot.rotation.x = 0.14;
    } else if (isSkin) {
      // Clean showcase idle for wardrobe character selection
      const sway = Math.sin(t * 1.75);
      const bounce = Math.abs(Math.sin(t * 3.5));
      const lookWave = Math.sin(t * 0.95);
      r.body.position.y = THREE.MathUtils.damp(r.body.position.y, 0.855 + bounce * 0.042, 10, dt);
      r.body.rotation.x = THREE.MathUtils.damp(r.body.rotation.x, -0.02, 8, dt);
      r.body.rotation.y = THREE.MathUtils.damp(r.body.rotation.y, sway * 0.12, 8, dt);
      r.body.rotation.z = THREE.MathUtils.damp(r.body.rotation.z, sway * 0.055, 8, dt);
      r.torso.rotation.x = THREE.MathUtils.damp(r.torso.rotation.x, -0.04 + Math.sin(t * 3.5) * 0.025, 8, dt);
      r.torso.rotation.y = -sway * 0.16;
      r.torso.rotation.z = -sway * 0.06;
      r.head.rotation.y = lookWave * 0.28;
      r.head.rotation.x = 0.04 + Math.sin(t * 2.2) * 0.045;
      r.head.rotation.z = -sway * 0.05 + lookWave * 0.06;
      r.leftArm.rotation.x = 0.12 + sway * 0.1;
      r.leftArm.rotation.z = -0.22 - bounce * 0.05;
      r.leftElbow.rotation.x = 0.52 + bounce * 0.18;
      const waveLift = Math.max(0, Math.sin(t * 1.15 - 0.6));
      r.rightArm.rotation.x = THREE.MathUtils.damp(r.rightArm.rotation.x, 0.45 + waveLift * 0.88, 7, dt);
      r.rightArm.rotation.z = 0.24 + waveLift * 0.18;
      r.rightElbow.rotation.x = THREE.MathUtils.damp(r.rightElbow.rotation.x, 0.95 + Math.sin(t * 5.2) * waveLift * 0.28, 8, dt);
      r.leftLeg.rotation.x = 0.14 + sway * 0.06;
      r.rightLeg.rotation.x = -0.08 - sway * 0.06;
      r.leftKnee.rotation.x = -0.2 - Math.max(0, sway) * 0.18;
      r.rightKnee.rotation.x = -0.16 - Math.max(0, -sway) * 0.18;
      r.leftFoot.rotation.x = 0.06;
      r.rightFoot.rotation.x = 0.08;
    } else {
      // Classic Subway Surfers menu animation: actively spray-painting the train mural & looking over shoulder!
      const groove = Math.abs(Math.sin(t * 3.8));
      const sprayArcX = Math.sin(t * 4.4);
      const sprayArcY = Math.sin(t * 8.8);
      const glanceCycle = Math.sin(t * 1.15);
      const glance = glanceCycle > 0.72 ? (glanceCycle - 0.72) / 0.28 : 0;

      r.body.position.y = THREE.MathUtils.damp(r.body.position.y, 0.8 + groove * 0.055, 10, dt);
      r.body.rotation.x = THREE.MathUtils.damp(r.body.rotation.x, -0.12 + sprayArcY * 0.025, 8, dt);
      r.body.rotation.y = THREE.MathUtils.damp(r.body.rotation.y, sprayArcX * 0.09, 8, dt);
      r.body.rotation.z = THREE.MathUtils.damp(r.body.rotation.z, -sprayArcX * 0.05, 8, dt);

      r.torso.rotation.x = THREE.MathUtils.damp(r.torso.rotation.x, -0.14 + sprayArcY * 0.06, 8, dt);
      r.torso.rotation.y = THREE.MathUtils.damp(r.torso.rotation.y, sprayArcX * 0.24 - glance * 0.42, 8, dt);
      r.torso.rotation.z = -sprayArcX * 0.05;

      // Head tracks spray can, then quickly glances over shoulder toward the flashlight guard!
      r.head.rotation.y = THREE.MathUtils.damp(r.head.rotation.y, glance > 0.05 ? -0.95 * glance : sprayArcX * 0.18, 9, dt);
      r.head.rotation.x = THREE.MathUtils.damp(r.head.rotation.x, 0.06 + sprayArcY * 0.06, 8, dt);
      r.head.rotation.z = glance * 0.08;

      // Right arm sweeps spray can in lively figure-8 graffiti arcs
      r.rightArm.rotation.x = 1.48 + sprayArcY * 0.26;
      r.rightArm.rotation.z = 0.22 + sprayArcX * 0.38;
      r.rightElbow.rotation.x = 0.58 + Math.cos(t * 4.4) * 0.28;

      // Left arm balanced on hip / bouncing to the beat
      r.leftArm.rotation.x = 0.22 + groove * 0.12;
      r.leftArm.rotation.z = -0.32 - groove * 0.08;
      r.leftElbow.rotation.x = 0.72 + groove * 0.15;

      // Low athletic street-tagger stance
      r.leftLeg.rotation.x = 0.38;
      r.rightLeg.rotation.x = -0.18;
      r.leftKnee.rotation.x = -0.52 - groove * 0.12;
      r.rightKnee.rotation.x = -0.34 - groove * 0.12;
      r.leftFoot.rotation.x = 0.14;
      r.rightFoot.rotation.x = 0.22;

      // Colorful neon spray mist puffing against the train mural
      this.sprayMistAccum += dt;
      if (this.sprayMistAccum > 0.13) {
        this.sprayMistAccum = 0;
        const colors = [0x38bdf8, 0xfacc15, 0xfb7185, 0xa3e635];
        const hex = colors[Math.floor(t * 2.4) % colors.length];
        this.spawnBurst(-1.18, 1.55 + sprayArcY * 0.34, -2.28 + sprayArcX * 0.48, hex, 2, 1.4);
      }
    }

    if (!isWardrobe) {
      // Inspector stalking closer with sweeping flashlight beam!
      const insp = this.inspector;
      const inspStep = Math.sin(t * 2.6);
      insp.root.visible = true;
      insp.flashlightBeam.visible = true;
      insp.body.position.y = 0.94 + Math.abs(inspStep) * 0.032;
      insp.torso.rotation.y = Math.sin(t * 1.3) * 0.22;
      insp.head.rotation.y = Math.sin(t * 1.65 + 0.4) * 0.26;
      insp.head.rotation.x = 0.06 + inspStep * 0.03;
      insp.leftArm.rotation.x = 0.14 + Math.sin(t * 2.1) * 0.12;
      insp.leftArm.rotation.z = -0.22;
      insp.leftElbow.rotation.x = 0.48;
      // Sweeping flashlight beam across the train wall & runner
      insp.rightArm.rotation.x = 1.18 + Math.sin(t * 2.1) * 0.14;
      insp.rightArm.rotation.z = 0.12 + Math.sin(t * 1.35) * 0.24;
      insp.rightElbow.rotation.x = 0.42;
      insp.leftLeg.rotation.x = inspStep * 0.14;
      insp.rightLeg.rotation.x = -inspStep * 0.14;
      insp.leftKnee.rotation.x = -0.1 - Math.max(0, inspStep) * 0.12;
      insp.rightKnee.rotation.x = -0.1 - Math.max(0, -inspStep) * 0.12;

      // Dog eager & ready to chase: fast tail wag, bouncing head, flopping ears
      const dog = this.dog;
      dog.root.visible = true;
      const dBounce = Math.abs(Math.sin(t * 5.2));
      dog.body.position.y = 0.42 + dBounce * 0.075;
      dog.body.rotation.x = -0.06 + dBounce * 0.09;
      dog.head.rotation.x = -0.12 + Math.sin(t * 3.8) * 0.1;
      dog.head.rotation.y = Math.sin(t * 2.0) * 0.28;
      dog.leftEar.rotation.z = -0.08 - dBounce * 0.24;
      dog.rightEar.rotation.z = 0.08 + dBounce * 0.24;
      dog.tail.rotation.y = Math.sin(t * 16) * 0.62;
    }
  }

  private animateRunnerActive(dt: number, jetpackOn: boolean, speed: number, speedRatio: number): void {
    const r = this.runner;
    const t = this.animTime;

    // Dynamic wind-whipped dual-ribbon scarf secondary motion!
    const flutterFreq = 14 + speedRatio * 10;
    const scarfTargetX = -(0.16 + speedRatio * 0.4) + Math.sin(t * flutterFreq) * 0.16;
    r.scarf.rotation.x = THREE.MathUtils.damp(r.scarf.rotation.x, scarfTargetX, 14, dt);
    r.scarf.rotation.y = THREE.MathUtils.damp(r.scarf.rotation.y, -this.laneTilt * 1.15 + Math.cos(t * 10) * 0.14, 12, dt);
    r.scarfTailA.rotation.x = Math.sin(t * (flutterFreq + 3)) * 0.22;
    r.scarfTailA.rotation.y = Math.cos(t * 12) * 0.18;
    r.scarfTailB.rotation.x = Math.sin(t * (flutterFreq + 1.5) + 1.4) * 0.26;
    r.scarfTailB.rotation.y = Math.sin(t * 11 + 0.8) * 0.2;

    if (jetpackOn) {
      // Heroic horizontal jetpack glide leaning forward into the wind!
      const bob = Math.sin(t * 7.5);
      r.body.position.y = THREE.MathUtils.damp(r.body.position.y, 0.94 + bob * 0.055, 10, dt);
      r.body.rotation.x = THREE.MathUtils.damp(r.body.rotation.x, -0.32, 10, dt);
      r.body.rotation.y = THREE.MathUtils.damp(r.body.rotation.y, 0, 10, dt);
      r.body.rotation.z = THREE.MathUtils.damp(r.body.rotation.z, 0, 10, dt);
      r.torso.rotation.x = THREE.MathUtils.damp(r.torso.rotation.x, -0.44, 10, dt);
      r.torso.rotation.y = THREE.MathUtils.damp(r.torso.rotation.y, 0, 10, dt);
      r.torso.rotation.z = THREE.MathUtils.damp(r.torso.rotation.z, this.laneTilt * 0.4, 10, dt);
      r.head.rotation.x = THREE.MathUtils.damp(r.head.rotation.x, 0.62 + bob * 0.04, 10, dt);
      r.head.rotation.y = THREE.MathUtils.damp(r.head.rotation.y, -this.laneTilt * 0.65, 10, dt);
      r.head.rotation.z = THREE.MathUtils.damp(r.head.rotation.z, 0, 10, dt);
      r.leftArm.rotation.x = THREE.MathUtils.damp(r.leftArm.rotation.x, -0.58 + bob * 0.06, 10, dt);
      r.rightArm.rotation.x = THREE.MathUtils.damp(r.rightArm.rotation.x, -0.58 - bob * 0.06, 10, dt);
      r.leftArm.rotation.z = THREE.MathUtils.damp(r.leftArm.rotation.z, -0.52, 10, dt);
      r.rightArm.rotation.z = THREE.MathUtils.damp(r.rightArm.rotation.z, 0.52, 10, dt);
      r.leftElbow.rotation.x = THREE.MathUtils.damp(r.leftElbow.rotation.x, 0.35, 10, dt);
      r.rightElbow.rotation.x = THREE.MathUtils.damp(r.rightElbow.rotation.x, 0.35, 10, dt);
      r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, -0.28 + bob * 0.08, 10, dt);
      r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, -0.14 - bob * 0.08, 10, dt);
      r.leftKnee.rotation.x = THREE.MathUtils.damp(r.leftKnee.rotation.x, -0.42, 10, dt);
      r.rightKnee.rotation.x = THREE.MathUtils.damp(r.rightKnee.rotation.x, -0.58, 10, dt);
      r.leftFoot.rotation.x = THREE.MathUtils.damp(r.leftFoot.rotation.x, -0.35, 10, dt);
      r.rightFoot.rotation.x = THREE.MathUtils.damp(r.rightFoot.rotation.x, -0.35, 10, dt);
      r.leftFlame.scale.set(1, 0.85 + Math.random() * 0.55, 1);
      r.rightFlame.scale.set(1, 0.85 + Math.random() * 0.55, 1);
      return;
    }

    if (this.rollTimer > 0) {
      // Tight tucked FORWARD somersault (0 -> -2π) diving cleanly head-first along -Z!
      const p = THREE.MathUtils.clamp(this.rollElapsed / GAME_CONFIG.rollDuration, 0, 1);
      const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      r.body.position.y = 0.48 + Math.sin(p * Math.PI) * 0.14;
      r.body.rotation.x = -eased * Math.PI * 2;
      r.body.rotation.y = 0;
      r.body.rotation.z = 0;
      r.torso.rotation.set(-0.55, 0, 0);
      r.head.rotation.set(-0.48, 0, 0);
      r.leftArm.rotation.set(1.25, 0, -0.22);
      r.rightArm.rotation.set(1.25, 0, 0.22);
      r.leftElbow.rotation.x = 1.45;
      r.rightElbow.rotation.x = 1.45;
      r.leftLeg.rotation.x = 1.45;
      r.rightLeg.rotation.x = 1.45;
      r.leftKnee.rotation.x = -1.85;
      r.rightKnee.rotation.x = -1.85;
      r.leftFoot.rotation.x = -0.3;
      r.rightFoot.rotation.x = -0.3;
      return;
    }

    if (this.hoverboardActive) {
      // Dynamic sideways snowboard carve with bent knees & fluid balancing arms!
      const carveBob = Math.sin(t * 7.2);
      r.hoverboard.position.y = 0.14 + carveBob * 0.032;
      r.hoverboard.rotation.y = THREE.MathUtils.damp(r.hoverboard.rotation.y, this.laneTilt * 0.9, 12, dt);
      r.hoverboard.rotation.z = THREE.MathUtils.damp(r.hoverboard.rotation.z, this.laneTilt * 0.55, 12, dt);
      r.hoverboard.rotation.x = this.onGround ? carveBob * 0.04 : THREE.MathUtils.clamp(this.playerVy * -0.025, -0.32, 0.32);

      r.body.position.y = THREE.MathUtils.damp(r.body.position.y, 0.98 + carveBob * 0.035, 12, dt);
      r.body.rotation.x = THREE.MathUtils.damp(r.body.rotation.x, -0.06, 12, dt);
      r.body.rotation.y = THREE.MathUtils.damp(r.body.rotation.y, 0.88, 10, dt);
      r.body.rotation.z = THREE.MathUtils.damp(r.body.rotation.z, this.laneTilt * 0.35, 12, dt);

      r.torso.rotation.x = THREE.MathUtils.damp(r.torso.rotation.x, -0.14 - speedRatio * 0.08, 10, dt);
      r.torso.rotation.y = THREE.MathUtils.damp(r.torso.rotation.y, -0.26, 10, dt);
      r.torso.rotation.z = THREE.MathUtils.damp(r.torso.rotation.z, -this.laneTilt * 0.3, 10, dt);

      r.head.rotation.y = THREE.MathUtils.damp(r.head.rotation.y, -0.62 - this.laneTilt * 0.55, 12, dt);
      r.head.rotation.x = THREE.MathUtils.damp(r.head.rotation.x, 0.14, 10, dt);
      r.head.rotation.z = 0;

      const armFlow = Math.sin(t * 5.2) * 0.1;
      r.leftArm.rotation.z = THREE.MathUtils.damp(r.leftArm.rotation.z, -0.92 + armFlow, 12, dt);
      r.rightArm.rotation.z = THREE.MathUtils.damp(r.rightArm.rotation.z, 0.88 + armFlow, 12, dt);
      r.leftArm.rotation.x = THREE.MathUtils.damp(r.leftArm.rotation.x, 0.18 + this.laneTilt * 0.5, 10, dt);
      r.rightArm.rotation.x = THREE.MathUtils.damp(r.rightArm.rotation.x, -0.16 - this.laneTilt * 0.5, 10, dt);
      r.leftElbow.rotation.x = THREE.MathUtils.damp(r.leftElbow.rotation.x, 0.42, 10, dt);
      r.rightElbow.rotation.x = THREE.MathUtils.damp(r.rightElbow.rotation.x, 0.54, 10, dt);

      r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, 0.34, 12, dt);
      r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, -0.26, 12, dt);
      r.leftKnee.rotation.x = THREE.MathUtils.damp(r.leftKnee.rotation.x, -0.62 - carveBob * 0.08, 12, dt);
      r.rightKnee.rotation.x = THREE.MathUtils.damp(r.rightKnee.rotation.x, -0.46 - carveBob * 0.08, 12, dt);
      r.leftFoot.rotation.x = THREE.MathUtils.damp(r.leftFoot.rotation.x, 0.28, 10, dt);
      r.rightFoot.rotation.x = THREE.MathUtils.damp(r.rightFoot.rotation.x, 0.2, 10, dt);
      return;
    }

    // Reset hip yaw/roll smoothly from hoverboard/roll
    r.body.rotation.x = THREE.MathUtils.damp(r.body.rotation.x, 0, 14, dt);

    if (!this.onGround) {
      // Three-stage athletic jump animation: Explosive takeoff -> Ninja tuck apex -> Landing prep stretch!
      const isRising = this.playerVy > 4.5;
      const isApex = !isRising && this.playerVy >= -4.5;

      if (isRising) {
        r.body.position.y = THREE.MathUtils.damp(r.body.position.y, 0.94, 12, dt);
        r.torso.rotation.x = THREE.MathUtils.damp(r.torso.rotation.x, -0.26, 12, dt);
        r.torso.rotation.y = THREE.MathUtils.damp(r.torso.rotation.y, 0.16, 10, dt);
        r.torso.rotation.z = THREE.MathUtils.damp(r.torso.rotation.z, this.laneTilt * 0.3, 12, dt);
        r.head.rotation.x = THREE.MathUtils.damp(r.head.rotation.x, 0.22, 12, dt);
        r.head.rotation.y = THREE.MathUtils.damp(r.head.rotation.y, -this.laneTilt * 0.7, 12, dt);
        // Lead knee drives high with deep tuck; trail leg sweeps back!
        r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, 1.15, 14, dt);
        r.leftKnee.rotation.x = THREE.MathUtils.damp(r.leftKnee.rotation.x, -1.35, 14, dt);
        r.leftFoot.rotation.x = THREE.MathUtils.damp(r.leftFoot.rotation.x, -0.25, 12, dt);
        r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, -0.58, 12, dt);
        r.rightKnee.rotation.x = THREE.MathUtils.damp(r.rightKnee.rotation.x, -0.82, 12, dt);
        r.rightFoot.rotation.x = THREE.MathUtils.damp(r.rightFoot.rotation.x, -0.45, 12, dt);
        // Opposite arms whip upward for lift
        r.leftArm.rotation.x = THREE.MathUtils.damp(r.leftArm.rotation.x, -0.65, 14, dt);
        r.leftArm.rotation.z = THREE.MathUtils.damp(r.leftArm.rotation.z, -0.35, 12, dt);
        r.leftElbow.rotation.x = THREE.MathUtils.damp(r.leftElbow.rotation.x, 1.05, 14, dt);
        r.rightArm.rotation.x = THREE.MathUtils.damp(r.rightArm.rotation.x, 1.32, 14, dt);
        r.rightArm.rotation.z = THREE.MathUtils.damp(r.rightArm.rotation.z, 0.35, 12, dt);
        r.rightElbow.rotation.x = THREE.MathUtils.damp(r.rightElbow.rotation.x, 1.12, 14, dt);
      } else if (isApex) {
        r.body.position.y = THREE.MathUtils.damp(r.body.position.y, 0.96, 12, dt);
        r.torso.rotation.x = THREE.MathUtils.damp(r.torso.rotation.x, -0.36, 12, dt);
        r.torso.rotation.y = THREE.MathUtils.damp(r.torso.rotation.y, 0.05, 10, dt);
        r.head.rotation.x = THREE.MathUtils.damp(r.head.rotation.x, 0.28, 12, dt);
        // Tight parkour mid-air tuck!
        r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, 1.28, 12, dt);
        r.leftKnee.rotation.x = THREE.MathUtils.damp(r.leftKnee.rotation.x, -1.55, 12, dt);
        r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, 0.72, 12, dt);
        r.rightKnee.rotation.x = THREE.MathUtils.damp(r.rightKnee.rotation.x, -1.35, 12, dt);
        r.leftArm.rotation.x = THREE.MathUtils.damp(r.leftArm.rotation.x, 0.48, 12, dt);
        r.rightArm.rotation.x = THREE.MathUtils.damp(r.rightArm.rotation.x, 0.58, 12, dt);
        r.leftArm.rotation.z = THREE.MathUtils.damp(r.leftArm.rotation.z, -0.78, 12, dt);
        r.rightArm.rotation.z = THREE.MathUtils.damp(r.rightArm.rotation.z, 0.78, 12, dt);
        r.leftElbow.rotation.x = THREE.MathUtils.damp(r.leftElbow.rotation.x, 0.95, 12, dt);
        r.rightElbow.rotation.x = THREE.MathUtils.damp(r.rightElbow.rotation.x, 0.95, 12, dt);
      } else {
        // Descending anticipation stretch toward the ground!
        r.body.position.y = THREE.MathUtils.damp(r.body.position.y, 0.9, 12, dt);
        r.torso.rotation.x = THREE.MathUtils.damp(r.torso.rotation.x, -0.18, 12, dt);
        r.head.rotation.x = THREE.MathUtils.damp(r.head.rotation.x, 0.08, 12, dt);
        r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, 0.42, 12, dt);
        r.leftKnee.rotation.x = THREE.MathUtils.damp(r.leftKnee.rotation.x, -0.35, 12, dt);
        r.leftFoot.rotation.x = THREE.MathUtils.damp(r.leftFoot.rotation.x, 0.28, 12, dt);
        r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, -0.16, 12, dt);
        r.rightKnee.rotation.x = THREE.MathUtils.damp(r.rightKnee.rotation.x, -0.45, 12, dt);
        r.rightFoot.rotation.x = THREE.MathUtils.damp(r.rightFoot.rotation.x, 0.16, 12, dt);
        r.leftArm.rotation.x = THREE.MathUtils.damp(r.leftArm.rotation.x, -0.25, 12, dt);
        r.rightArm.rotation.x = THREE.MathUtils.damp(r.rightArm.rotation.x, -0.25, 12, dt);
        r.leftArm.rotation.z = THREE.MathUtils.damp(r.leftArm.rotation.z, -0.88, 12, dt);
        r.rightArm.rotation.z = THREE.MathUtils.damp(r.rightArm.rotation.z, 0.88, 12, dt);
        r.leftElbow.rotation.x = THREE.MathUtils.damp(r.leftElbow.rotation.x, 0.65, 12, dt);
        r.rightElbow.rotation.x = THREE.MathUtils.damp(r.rightElbow.rotation.x, 0.65, 12, dt);
      }
      r.body.rotation.y = THREE.MathUtils.damp(r.body.rotation.y, 0, 10, dt);
      r.body.rotation.z = THREE.MathUtils.damp(r.body.rotation.z, 0, 10, dt);
      r.backpack.rotation.x = THREE.MathUtils.clamp(this.playerVy * 0.015, -0.22, 0.22);
      return;
    }

    // Dynamic full-body sprint cycle with hip sway, counter-twisting chest, bent elbows, knees & ankle push-off!
    this.runCycle += dt * (speed * 0.56);
    const stepIndex = Math.floor(this.runCycle / Math.PI);
    if (stepIndex !== this.lastStepIndex) {
      this.lastStepIndex = stepIndex;
      soundEngine.playFootstep(this.onTrainRoof);
    }

    const s = Math.sin(this.runCycle);
    const c = Math.cos(this.runCycle);
    const landDip = this.landTimer > 0 ? (this.landTimer / (this.landHeavy ? 0.22 : 0.14)) * (this.landHeavy ? 0.24 : 0.12) : 0;

    // Pelvis bounces lowest on footstrike (|s|=0) and highest mid-flight (|s|=1)!
    r.body.position.y = 0.84 + Math.abs(s) * 0.135 - landDip;
    r.body.rotation.y = -s * 0.14;
    r.body.rotation.z = c * 0.06;

    // Upper torso counter-twists smoothly against hips & leans forward (-rx -> -Z)
    const leanFwd = -(0.22 + speedRatio * 0.15) - landDip * 1.1;
    r.torso.rotation.x = THREE.MathUtils.damp(r.torso.rotation.x, leanFwd + Math.abs(c) * 0.04, 16, dt);
    r.torso.rotation.y = s * 0.24;
    r.torso.rotation.z = -c * 0.055 + this.laneTilt * 0.28;

    // Head stays level looking down the track, looks into lane switches, and glances back briefly after a stumble!
    const stumbleGlance =
      t - this.lastStumbleAt < 0.7 ? Math.sin(((t - this.lastStumbleAt) / 0.7) * Math.PI) * 1.05 : 0;
    r.head.rotation.x = THREE.MathUtils.damp(r.head.rotation.x, -leanFwd * 0.82 + Math.sin(this.runCycle * 2) * 0.032, 16, dt);
    r.head.rotation.y = THREE.MathUtils.damp(r.head.rotation.y, -s * 0.16 - this.laneTilt * 0.75 + stumbleGlance, 14, dt);
    r.head.rotation.z = THREE.MathUtils.damp(r.head.rotation.z, c * 0.035 - this.laneTilt * 0.18, 12, dt);

    // Opposite athletic arm drive with bent pumping elbows & slight outward flare on side dashes!
    const dashArmFlare = Math.abs(this.laneTilt) * 0.55;
    r.leftArm.rotation.x = -s * 0.92 + 0.05;
    r.rightArm.rotation.x = s * 0.92 + 0.05;
    r.leftArm.rotation.z = THREE.MathUtils.damp(r.leftArm.rotation.z, -(0.14 + Math.abs(s) * 0.06 + dashArmFlare), 14, dt);
    r.rightArm.rotation.z = THREE.MathUtils.damp(r.rightArm.rotation.z, 0.14 + Math.abs(s) * 0.06 + dashArmFlare, 14, dt);
    r.leftElbow.rotation.x = 0.88 + Math.max(0, -s) * 0.62;
    r.rightElbow.rotation.x = 0.88 + Math.max(0, s) * 0.62;

    // Legs with realistic bent knees during recovery swing & ankle push-off!
    r.leftLeg.rotation.x = s * 0.96 + 0.08 + landDip * 1.2;
    r.rightLeg.rotation.x = -s * 0.96 + 0.08 + landDip * 1.2;
    const leftFold = Math.max(0, -s * 0.65 + c * 0.76);
    const rightFold = Math.max(0, s * 0.65 - c * 0.76);
    r.leftKnee.rotation.x = -(0.16 + Math.pow(leftFold, 1.15) * 1.26 + landDip * 1.8);
    r.rightKnee.rotation.x = -(0.16 + Math.pow(rightFold, 1.15) * 1.26 + landDip * 1.8);
    r.leftFoot.rotation.x = -s * 0.34 + 0.12;
    r.rightFoot.rotation.x = s * 0.34 + 0.12;

    // Backpack secondary bounce
    r.backpack.rotation.x = Math.sin(this.runCycle * 2 - 0.55) * 0.06;
  }

  private animateInspector(dt: number): void {
    const insp = this.inspector;
    const cyc = this.runCycle * 0.92 + 0.55;
    const s = Math.sin(cyc);
    const c = Math.cos(cyc);

    insp.body.position.y = 0.92 + Math.abs(s) * 0.105;
    insp.body.rotation.x = -0.06;
    insp.body.rotation.y = -s * 0.14;
    insp.body.rotation.z = c * 0.075;

    insp.torso.rotation.x = -0.18 + Math.abs(c) * 0.03;
    insp.torso.rotation.y = s * 0.22;
    insp.head.rotation.x = 0.16 + Math.sin(cyc * 2) * 0.03;
    insp.head.rotation.y = -s * 0.16;

    // Burly bent-elbow jog while holding flashlight forward scanning tracks!
    insp.leftArm.rotation.x = -s * 0.85;
    insp.leftArm.rotation.z = -0.18;
    insp.leftElbow.rotation.x = 0.92 + Math.max(0, -s) * 0.45;

    insp.rightArm.rotation.x = THREE.MathUtils.damp(insp.rightArm.rotation.x, 0.82 + s * 0.24, 12, dt);
    insp.rightArm.rotation.z = 0.18;
    insp.rightElbow.rotation.x = 0.58 + Math.sin(this.animTime * 4) * 0.12;

    insp.leftLeg.rotation.x = s * 0.88 + 0.08;
    insp.rightLeg.rotation.x = -s * 0.88 + 0.08;
    insp.leftKnee.rotation.x = -(0.18 + Math.pow(Math.max(0, -s * 0.65 + c * 0.76), 1.15) * 1.15);
    insp.rightKnee.rotation.x = -(0.18 + Math.pow(Math.max(0, s * 0.65 - c * 0.76), 1.15) * 1.15);
  }

  private animateDog(dt: number): void {
    const dog = this.dog;
    const cyc = this.runCycle * 1.38;
    const frontS = Math.sin(cyc);
    const backS = Math.sin(cyc - 1.15);
    const bounce = Math.abs(Math.sin(cyc * 0.5));

    dog.body.position.y = 0.41 + bounce * 0.12;
    dog.body.rotation.x = Math.cos(cyc) * 0.22;
    dog.head.rotation.x = -Math.cos(cyc) * 0.14 - 0.08;
    dog.head.rotation.y = Math.sin(this.animTime * 4) * 0.08;

    // Floppy ears trail & bounce with gallop!
    const earFlop = Math.sin(cyc - 0.5) * 0.34;
    dog.leftEar.rotation.z = -0.15 - Math.max(0, earFlop);
    dog.rightEar.rotation.z = 0.15 + Math.max(0, earFlop);
    dog.leftEar.rotation.x = earFlop * 0.45;
    dog.rightEar.rotation.x = earFlop * 0.45;

    dog.tail.rotation.y = Math.sin(this.animTime * 18) * 0.58;
    // Bounding gallop pairs (front pair slightly staggered, back pair driving!)
    dog.legs[0].rotation.x = frontS * 0.98;
    dog.legs[1].rotation.x = Math.sin(cyc + 0.35) * 0.98;
    dog.legs[2].rotation.x = -backS * 0.98;
    dog.legs[3].rotation.x = -Math.sin(cyc - 0.8) * 0.98;
    void dt;
  }

  private updateCollectiblesSpin(dt: number): void {
    for (let i = 0; i < this.coins.length; i++) {
      if (!this.coins[i].collected) this.coins[i].mesh.rotation.y += dt * 3;
    }
    for (let i = 0; i < this.powerUps.length; i++) {
      const p = this.powerUps[i];
      if (!p.collected) {
        p.mesh.rotation.y += dt * 2.2;
        p.mesh.position.y = p.y + Math.sin(this.animTime * 3.5 + p.id) * 0.16;
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 6;
      p.mesh.scale.setScalar(Math.max(0.01, p.life / p.maxLife));
    }
  }

  private updateShockwaves(dt: number): void {
    for (let i = 0; i < this.shockwaves.length; i++) {
      const s = this.shockwaves[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        continue;
      }
      const t = 1 - s.life / s.maxLife;
      const scale = THREE.MathUtils.lerp(s.startScale, s.endScale, 1 - (1 - t) * (1 - t));
      s.mesh.scale.setScalar(scale);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }
  }

  private updateSpeedLines(dt: number, speedRatio: number, boostActive: boolean): void {
    const show = boostActive || speedRatio > 0.35;
    for (let i = 0; i < this.speedLines.length; i++) {
      const s = this.speedLines[i];
      if (!show) {
        s.mesh.visible = false;
        continue;
      }
      if (!s.mesh.visible || s.mesh.position.z > this.playerZ + 12) {
        const side = Math.random() < 0.5 ? -1 : 1;
        s.mesh.position.set(
          this.playerX + side * (3.6 + Math.random() * 4.2),
          this.playerY + 1.2 + Math.random() * 4.8,
          this.playerZ - 18 - Math.random() * 34,
        );
        s.mesh.visible = true;
      }
      s.mesh.position.z += (s.speed + speedRatio * 24) * dt;
    }
  }

  private updateOverheadBanners(dt: number, jetpackOn: boolean): void {
    // Lift overhead billboards far above the jetpack sky-coin lane well ahead of the player
    for (let i = 0; i < this.overheadBanners.length; i++) {
      const b = this.overheadBanners[i];
      const worldZ = b.chunk.position.z + b.obj.position.z;
      const distAhead = this.playerZ - worldZ;
      const shouldLift = jetpackOn && distAhead > -12 && distAhead < 195;
      const targetY = shouldLift ? b.baseY + 13.0 : b.baseY;
      b.obj.position.y = THREE.MathUtils.damp(b.obj.position.y, targetY, shouldLift ? 5.5 : 4.2, dt);
    }
    if (this.pbBannerObj && this.pbGate) {
      const distAhead = this.playerZ - this.pbGate.position.z;
      const shouldLift = jetpackOn && distAhead > -12 && distAhead < 175;
      const targetY = shouldLift ? this.pbBannerBaseY + 11.5 : this.pbBannerBaseY;
      this.pbBannerObj.position.y = THREE.MathUtils.damp(this.pbBannerObj.position.y, targetY, shouldLift ? 5.5 : 4.2, dt);
    }
  }

  private updateCameraMenu(dt: number): void {
    const isWardrobe = this.previewMode === 'skin' || this.previewMode === 'board';
    const sway = Math.sin(this.menuCameraAngle) * 0.48;
    if (isWardrobe) {
      this._camPos.set(sway * 0.4 + 0.35, 1.85, 4.1);
      this._camTarget.set(0, 0.85, 0);
    } else {
      this._camPos.set(2.35 + sway, 2.08 + Math.sin(this.menuCameraAngle * 1.4) * 0.16, 4.35);
      this._camTarget.set(-0.62, 1.52, -2.55);
    }
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this._camPos.x, 5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this._camPos.y, 5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this._camPos.z, 5, dt);
    this.camera.lookAt(this._camTarget);
    this.camera.rotation.z = THREE.MathUtils.damp(this.camera.rotation.z, 0, 6, dt);

    const targetFov = isWardrobe ? 44 : 50;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();
  }

  private updateSkyDetails(dt: number): void {
    // Drift fluffy skyline clouds relative to the runner
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.offsetX += c.drift * dt;
      if (c.offsetX > 60) c.offsetX = -60;
      c.group.position.set(this.playerX + c.offsetX, c.offsetY, this.playerZ + c.offsetZ);
    }

    // Flap & glide animated city bird flocks overhead
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      b.phase += dt * 7.8;
      const flap = Math.sin(b.phase) * 0.52;
      b.leftWing.rotation.y = flap;
      b.rightWing.rotation.y = -flap;
      b.x += Math.sin(this.animTime * 0.5 + i) * dt * 2.4;
      b.z += b.speed * dt;
      if (b.z > 20) {
        b.z = -95 - Math.random() * 25;
        b.x = -26 + Math.random() * 52;
      }
      b.group.position.set(this.playerX + b.x, b.y + Math.sin(b.phase * 0.5) * 0.45, this.playerZ + b.z);
    }

    // Async blinking aviation red beacons atop skyline antennas
    const pulseOn = Math.floor(this.animTime * 1.8);
    for (let i = 0; i < this.roofBeacons.length; i++) {
      this.roofBeacons[i].visible = (pulseOn + i) % 2 === 0;
    }
  }

  private updateCameraPlaying(dt: number): void {
    const jetpackOn = this.powerTimers.jetpack > 0;
    const baseFov = jetpackOn ? 70 : THREE.MathUtils.clamp(57 + (this.currentSpeed - GAME_CONFIG.baseSpeed) * 0.45, 57, 70);
    const feverFov = this.combo >= 4 && this.comboTimer > 0 ? 3.5 : 0;
    const targetFov = THREE.MathUtils.clamp(baseFov + this.fovKick + feverFov, 50, 80);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    const shakeX = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
    const shakeY = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;

    // Dramatic launch swoop swinging from menu angle around to chase camera!
    const introRate = this.introZoomTimer > 0 ? 5.2 : 8;
    const targetCamX = this.playerX * 0.62 + shakeX;
    const targetCamY = this.playerY * 0.72 + (jetpackOn ? 4.8 : 5.4) + shakeY;
    const targetCamZ = this.playerZ + (this.phase === 'gameover' ? 7.8 : 9.6);

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, introRate, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, this.introZoomTimer > 0 ? 4.5 : 7, dt);
    this.camera.position.z = this.introZoomTimer > 0
      ? THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 5.5, dt)
      : targetCamZ;

    this._camTarget.set(this.playerX * 0.48, this.playerY * 0.62 + 1.9, this.playerZ - 12);
    this.camera.lookAt(this._camTarget);
    this.camera.rotation.z = THREE.MathUtils.damp(this.camera.rotation.z, -this.laneTilt * 0.14, 8, dt);
  }

  private pruneEntities(): void {
    const behindCutoff = this.playerZ + 22;
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (o.z - o.halfLen > behindCutoff) {
        this.scene.remove(o.mesh);
        this.obstacles.splice(i, 1);
      }
    }
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      if (c.collected || c.z > behindCutoff) {
        this.scene.remove(c.mesh);
        this.coins.splice(i, 1);
      }
    }
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const p = this.powerUps[i];
      if (p.collected || p.z > behindCutoff) {
        this.scene.remove(p.mesh);
        this.powerUps.splice(i, 1);
      }
    }
    for (let i = this.mysteryBoxesList.length - 1; i >= 0; i--) {
      const b = this.mysteryBoxesList[i];
      if (b.collected || b.z > behindCutoff) {
        this.scene.remove(b.mesh);
        this.mysteryBoxesList.splice(i, 1);
      }
    }
  }

  // ---------- RENDER LOOP (Software WebGL Safe) ----------

  private scheduleNextFrame(): void {
    if (this.disposed || this.contextLost) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed || this.contextLost) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTimestamp) / 1000, 0.05);
    this.lastTimestamp = now;

    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  // ---------- HUD BRIDGE ----------

  private pushHud(force: boolean): void {
    const now = performance.now();
    const minInterval = this.mode === 'nocoin' && this.phase === 'playing' ? 40 : 70;
    if (!force && now - this.lastHudPush < minInterval) return;
    this.lastHudPush = now;

    const activePowerUps: ActivePowerUpHUD[] = [];
    (['jetpack', 'magnet', 'sneakers', 'multiplier'] as PowerUpType[]).forEach((type) => {
      const rem = this.powerTimers[type];
      if (rem > 0) {
        activePowerUps.push({
          type,
          label: GAME_CONFIG.powerUpLabels[type],
          remaining: rem,
          duration: getPowerUpDuration(type, this.save.powerLevels[type] || 1),
          color: GAME_CONFIG.powerUpColors[type],
        });
      }
    });

    const baseMultiplier = this.getBaseMultiplier();
    const activeSpeed = this.currentSpeed + (this.powerTimers.jetpack > 0 ? GAME_CONFIG.jetpackSpeedBonus : 0);
    const speedRatio = THREE.MathUtils.clamp((activeSpeed - GAME_CONFIG.baseSpeed) / (GAME_CONFIG.maxSpeed - GAME_CONFIG.baseSpeed), 0, 1);

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      score: Math.floor(this.score),
      bestScore: Math.max(this.save.bestScore, this.phase === 'playing' && this.mode === 'classic' ? Math.floor(this.score) : 0),
      noCoinBestScore: Math.max(this.save.noCoinBestScore, this.phase === 'playing' && this.mode === 'nocoin' ? Math.floor(this.score) : 0),
      noCoinBestDistance: this.save.noCoinBestDistance,
      noCoinBestTimeMs: this.save.noCoinBestTimeMs,
      noCoinTimeMs: Math.floor(this.noCoinTimeMs),
      noCoinBeatBestTime: this.noCoinBeatBestTime,
      isNewBest: this.isNewBest,
      coins: this.runCoins,
      totalCoins: this.save.totalCoins,
      totalDistance: this.save.totalDistance,
      totalRuns: this.save.totalRuns,
      totalBurlas: this.save.totalBurlas,
      burlas: this.runBurlas,
      mysteryBoxes: this.runMysteryBoxes,
      combo: this.combo,
      comboTimer: this.comboTimer,
      activeTrick: this.activeTrick,
      keys: this.save.keys,
      multiplier: baseMultiplier * (this.powerTimers.multiplier > 0 ? 2 : 1),
      baseMultiplier,
      speedKmh: Math.round(activeSpeed * 3.1),
      speedRatio,
      distanceMeters: Math.floor(this.distanceMeters),
      hoverboards: this.save.hoverboards,
      hoverboardActive: this.hoverboardActive,
      hoverboardRemaining: this.hoverboardTimer,
      hoverboardDuration: GAME_CONFIG.hoverboardDuration,
      inspectorClose: this.stumbleTimer > 0 && this.powerTimers.jetpack <= 0,
      muted: soundEngine.isMuted(),
      musicMuted: soundEngine.isMusicMuted(),
      reviveCountdown: Math.ceil(this.reviveCountdownTimer * 3),
      onTrainRoof: this.onTrainRoof,
      activePowerUps,
      crashReason: this.crashReason,
      revivedThisRun: this.revivedThisRun,
      contextLost: this.contextLost,
      webglUnavailable: this.webglUnavailable,
      selectedSkin: this.save.selectedSkin,
      unlockedSkins: this.save.unlockedSkins,
      selectedBoard: this.save.selectedBoard,
      unlockedBoards: this.save.unlockedBoards,
      powerLevels: { ...this.save.powerLevels },
      missions: this.computeMissionStates(),
      topRuns: this.save.topRuns,
      noCoinHistory: this.save.noCoinHistory,
    });
  }

  // ---------- INPUT & EVENTS ----------

  private handleResize = (): void => {
    if (!this.renderer || this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }

    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;

    if (e.code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (e.code === 'KeyR' && (this.phase === 'playing' || this.phase === 'gameover' || this.phase === 'paused')) {
      this.startGame();
      return;
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (e.code === 'Enter') {
      if (this.phase === 'menu' || this.phase === 'gameover') {
        this.startGame();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        this.moveLane(-1);
        break;
      case 'ArrowRight':
      case 'KeyD':
        this.moveLane(1);
        break;
      case 'ArrowUp':
      case 'KeyW':
      case 'Space':
        this.triggerJump();
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.triggerRoll();
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'KeyE':
      case 'KeyH':
        this.activateHoverboard();
        break;
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing' || !e.isPrimary) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, select, a, [role="dialog"]')) return;
    soundEngine.unlock();
    this.pointerActive = true;
    this.pointerId = e.pointerId;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.pointerStartTime = performance.now();
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerActive || e.pointerId !== this.pointerId || this.phase !== 'playing') {
      if (e.pointerId === this.pointerId) {
        this.pointerActive = false;
        this.pointerId = null;
      }
      return;
    }
    this.pointerActive = false;
    this.pointerId = null;
    const now = performance.now();
    const dx = e.clientX - this.pointerStartX;
    const dy = e.clientY - this.pointerStartY;
    const elapsed = now - this.pointerStartTime;
    const dist = Math.hypot(dx, dy);

    const minSwipe = 24;
    if (elapsed <= 450 && (Math.abs(dx) >= minSwipe || Math.abs(dy) >= minSwipe)) {
      this.lastSwipeTime = now;
      this.lastTapTime = 0;
      if (Math.abs(dx) > Math.abs(dy)) {
        this.moveLane(dx > 0 ? 1 : -1);
      } else if (dy < 0) {
        this.triggerJump();
      } else {
        this.triggerRoll();
      }
      return;
    }

    // Strict double-tap only: short crisp taps, tiny movement, and clear cooldown after any swipe
    if (elapsed < 210 && dist < 12 && now - this.lastSwipeTime > 380) {
      const gap = now - this.lastTapTime;
      if (gap >= 60 && gap < 260) {
        this.activateHoverboard();
        this.lastTapTime = 0;
      } else {
        this.lastTapTime = now;
      }
    } else {
      this.lastTapTime = 0;
    }
  };

  private handlePointerCancel = (e: PointerEvent): void => {
    if (e.pointerId === this.pointerId) {
      this.pointerActive = false;
      this.pointerId = null;
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.pushHud(true);
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.lastTimestamp = performance.now();
    this.pushHud(true);
    this.scheduleNextFrame();
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerCancel);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  public dispose(): void {
    this.disposed = true;
    soundEngine.stopGroove();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);

    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('pointerdown', this.handlePointerDown);
      canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.textures?.dispose();
      this.particleGeo.dispose();
      this.shockwaveGeo.dispose();
      this.speedLineGeo.dispose();
      this.renderer.dispose();
      canvas.remove();
    }
  }
}
