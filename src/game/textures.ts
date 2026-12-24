import * as THREE from 'three';

export interface ProceduralTextureLibrary {
  trackBed: THREE.CanvasTexture;
  brickWalls: THREE.CanvasTexture[];
  buildingFacades: THREE.CanvasTexture[];
  trainSides: THREE.CanvasTexture[];
  trainFronts: THREE.CanvasTexture[];
  hazardStripe: THREE.CanvasTexture;
  signLow: THREE.CanvasTexture;
  signHigh: THREE.CanvasTexture;
  billboards: THREE.CanvasTexture[];
  shadowBlob: THREE.CanvasTexture;
  skyDome: THREE.CanvasTexture;
  concreteSidewalk: THREE.CanvasTexture;
  tunnelWall: THREE.CanvasTexture;
  mysteryBox: THREE.CanvasTexture;
  pbBanner: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finishTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrap = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function createTrackBedTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Warm sandy-gray gravel base
  ctx.fillStyle = '#9c8f7d';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle darker gravel beds under each of the 3 rails
  const trackCenters = [85, 256, 427];
  trackCenters.forEach((cx) => {
    const grad = ctx.createLinearGradient(cx - 72, 0, cx + 72, 0);
    grad.addColorStop(0, 'rgba(72, 62, 52, 0)');
    grad.addColorStop(0.25, 'rgba(65, 55, 46, 0.35)');
    grad.addColorStop(0.5, 'rgba(54, 45, 38, 0.48)');
    grad.addColorStop(0.75, 'rgba(65, 55, 46, 0.35)');
    grad.addColorStop(1, 'rgba(72, 62, 52, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 72, 0, 144, 512);
  });

  // Gravel pebbles noise (deterministic pseudo-random)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1 + rand() * 2.4;
    const shade = Math.floor(110 + rand() * 68);
    ctx.fillStyle = `rgba(${shade}, ${shade - 10}, ${shade - 22}, 0.52)`;
    ctx.fillRect(x, y, r, r);
  }

  // Painted concrete tie bands across each lane for crisp speed perception
  for (let y = 16; y < 512; y += 64) {
    trackCenters.forEach((cx) => {
      // Soft contact shadow under sleeper
      ctx.fillStyle = 'rgba(30, 22, 16, 0.42)';
      ctx.fillRect(cx - 56, y + 6, 112, 16);
      // Wooden tie
      ctx.fillStyle = '#6f4e37';
      ctx.fillRect(cx - 54, y, 108, 18);
      ctx.fillStyle = '#8b6549';
      ctx.fillRect(cx - 54, y + 2, 108, 5);
      // Metal tie plates
      ctx.fillStyle = '#475569';
      ctx.fillRect(cx - 38, y + 2, 12, 14);
      ctx.fillRect(cx + 26, y + 2, 12, 14);
    });
  }

  return finishTexture(c, maxAniso, 1, 2, true);
}

function createBrickGraffitiTexture(maxAniso: number, variant: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const brickBase = variant === 0 ? '#a95843' : variant === 1 ? '#b56e45' : '#8a5042';
  ctx.fillStyle = '#cbbba5';
  ctx.fillRect(0, 0, 512, 256);

  const brickH = 22;
  const brickW = 54;
  let seed = 400 + variant * 97;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let row = 0; row < 12; row++) {
    const offset = row % 2 === 0 ? 0 : -brickW / 2;
    for (let col = -1; col < 11; col++) {
      const tint = (rand() - 0.5) * 26;
      const base = new THREE.Color(brickBase);
      const r = Math.min(255, Math.max(0, Math.round(base.r * 255 + tint)));
      const g = Math.min(255, Math.max(0, Math.round(base.g * 255 + tint * 0.7)));
      const b = Math.min(255, Math.max(0, Math.round(base.b * 255 + tint * 0.6)));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(col * brickW + offset + 2, row * brickH + 2, brickW - 4, brickH - 4);
    }
  }

  // Sun-bleached top coping & damp lower grime
  ctx.fillStyle = 'rgba(255,245,220,0.28)';
  ctx.fillRect(0, 0, 512, 22);
  const grime = ctx.createLinearGradient(0, 175, 0, 256);
  grime.addColorStop(0, 'rgba(38,28,22,0)');
  grime.addColorStop(1, 'rgba(38,28,22,0.48)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 175, 512, 81);

  // Vibrant street-art geometric graffiti piece
  const palettes = [
    ['#0ea5e9', '#facc15', '#f97316', '#ffffff'],
    ['#ec4899', '#22d3ee', '#a3e635', '#0f172a'],
    ['#f59e0b', '#3b82f6', '#ef4444', '#ffffff'],
  ];
  const pal = palettes[variant % palettes.length];
  ctx.save();
  ctx.globalAlpha = 0.88;
  // Spray splash shapes
  ctx.fillStyle = pal[0];
  ctx.beginPath();
  ctx.ellipse(170, 138, 92, 52, -0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pal[1];
  ctx.beginPath();
  ctx.moveTo(220, 182);
  ctx.lineTo(310, 62);
  ctx.lineTo(420, 118);
  ctx.lineTo(350, 198);
  ctx.closePath();
  ctx.fill();

  // Bold block tag letters
  ctx.font = 'italic 900 72px Archivo, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#0f172a';
  ctx.lineJoin = 'round';
  const word = variant === 0 ? 'DASH!' : variant === 1 ? 'SURF!' : 'RUN!';
  ctx.strokeText(word, 128, 162);
  ctx.fillStyle = pal[3];
  ctx.fillText(word, 128, 162);

  // Accent spray dots
  ctx.fillStyle = pal[2];
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.arc(85 + rand() * 340, 58 + rand() * 145, 3 + rand() * 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  return finishTexture(c, maxAniso, 1, 1, false);
}

function createBuildingFacade(maxAniso: number, palette: { wall: string; trim: string; window: string; lit: string }): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = palette.wall;
  ctx.fillRect(0, 0, 256, 512);

  // Vertical architectural bands
  ctx.fillStyle = palette.trim;
  ctx.fillRect(0, 0, 16, 512);
  ctx.fillRect(240, 0, 16, 512);
  ctx.fillRect(0, 0, 256, 22);

  // Horizontal cornices
  for (let y = 84; y < 512; y += 84) {
    ctx.fillStyle = palette.trim;
    ctx.fillRect(0, y, 256, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, y + 8, 256, 5);
  }

  // Sunlit window grid
  let seed = palette.wall.charCodeAt(1) * 31;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 28 + col * 52;
      const wy = 28 + row * 84;
      // Window frame shadow
      ctx.fillStyle = 'rgba(15,23,42,0.28)';
      ctx.fillRect(wx - 2, wy - 2, 42, 52);
      // Glass pane
      const isLit = rand() > 0.62;
      ctx.fillStyle = isLit ? palette.lit : palette.window;
      ctx.fillRect(wx, wy, 38, 48);
      // Sky reflection diagonal stripe
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(wx, wy + 18);
      ctx.lineTo(wx + 22, wy);
      ctx.lineTo(wx + 34, wy);
      ctx.lineTo(wx, wy + 29);
      ctx.closePath();
      ctx.fill();
      // Mullion
      ctx.fillStyle = palette.trim;
      ctx.fillRect(wx, wy + 23, 38, 3);
      ctx.fillRect(wx + 18, wy, 3, 48);
    }
  }

  return finishTexture(c, maxAniso, 1, 1, false);
}

function createTrainSideTexture(
  maxAniso: number,
  bodyColor: string,
  stripeColor: string,
  lowerColor: string,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  // Upper metal body
  ctx.fillStyle = bodyColor;
  ctx.fillRect(0, 0, 512, 256);

  // Lower skirt band
  ctx.fillStyle = lowerColor;
  ctx.fillRect(0, 182, 512, 74);

  // Crisp racing stripe
  ctx.fillStyle = stripeColor;
  ctx.fillRect(0, 160, 512, 22);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 152, 512, 8);

  // Roof bevel shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 0, 512, 18);

  // Side doors & windows
  const doorPositions = [88, 356];
  doorPositions.forEach((dx) => {
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(dx, 32, 68, 214);
    ctx.strokeStyle = 'rgba(15,23,42,0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(dx + 2, 32, 64, 214);
    ctx.beginPath();
    ctx.moveTo(dx + 34, 32);
    ctx.lineTo(dx + 34, 246);
    ctx.stroke();

    // Door windows
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(dx + 9, 52, 20, 74);
    ctx.fillRect(dx + 39, 52, 20, 74);
    ctx.fillStyle = 'rgba(186,230,253,0.45)';
    ctx.fillRect(dx + 11, 54, 7, 46);
    ctx.fillRect(dx + 41, 54, 7, 46);
  });

  // Passenger windows
  const winPositions = [18, 178, 266, 444];
  winPositions.forEach((wx) => {
    const w = wx === 18 || wx === 444 ? 54 : 70;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(wx, 52, w, 68);
    const glass = ctx.createLinearGradient(wx, 52, wx, 120);
    glass.addColorStop(0, '#38bdf8');
    glass.addColorStop(0.55, '#1e3a5f');
    glass.addColorStop(1, '#0f172a');
    ctx.fillStyle = glass;
    ctx.fillRect(wx + 4, 56, w - 8, 60);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(wx + 8, 59, 14, 50);
  });

  // Subtle horizontal corrugation ribs on lower steel
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  for (let y = 196; y < 246; y += 12) {
    ctx.fillRect(0, y, 512, 3);
  }

  return finishTexture(c, maxAniso, 1, 1, false);
}

function createTrainFrontTexture(
  maxAniso: number,
  bodyColor: string,
  stripeColor: string,
  routeLabel: string,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = bodyColor;
  ctx.fillRect(0, 0, 256, 256);

  // Dark upper header / destination display
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(28, 20, 200, 34);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 20px Archivo, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(routeLabel, 128, 44);

  // Wide panoramic cab windshield
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(20, 64, 216, 84);
  const glass = ctx.createLinearGradient(0, 64, 0, 148);
  glass.addColorStop(0, '#7dd3fc');
  glass.addColorStop(0.4, '#1e3a5f');
  glass.addColorStop(1, '#0b1220');
  ctx.fillStyle = glass;
  ctx.fillRect(26, 70, 204, 72);

  // Windshield glare
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.moveTo(42, 142);
  ctx.lineTo(106, 70);
  ctx.lineTo(138, 70);
  ctx.lineTo(74, 142);
  ctx.closePath();
  ctx.fill();

  // Center pillar
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(123, 70, 10, 72);

  // High-contrast front chevron stripe
  ctx.fillStyle = stripeColor;
  ctx.fillRect(0, 162, 256, 26);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 155, 256, 7);

  // Headlight bezels
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(54, 212, 20, 0, Math.PI * 2);
  ctx.arc(202, 212, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(54, 212, 14, 0, Math.PI * 2);
  ctx.arc(202, 212, 14, 0, Math.PI * 2);
  ctx.fill();

  // Center number badge
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(96, 198, 64, 28);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px Archivo, sans-serif';
  ctx.fillText('METRO', 128, 218);

  return finishTexture(c, maxAniso, 1, 1, false);
}

function createHazardStripeTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#18181b';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 24, 64);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x + 24, 0);
    ctx.closePath();
    ctx.fill();
  }
  return finishTexture(c, maxAniso, 1, 1, true);
}

function createBarrierSignTexture(maxAniso: number, arrowDir: 'up' | 'down'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = arrowDir === 'up' ? '#ef4444' : '#f59e0b';
  ctx.fillRect(0, 0, 512, 160);

  // Diagonal white warning stripes at edges
  ctx.fillStyle = '#fef2f2';
  for (let x = -40; x < 560; x += 86) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 36, 0);
    ctx.lineTo(x - 10, 160);
    ctx.lineTo(x - 46, 160);
    ctx.closePath();
    ctx.fill();
  }

  // Center sign bar
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(96, 18, 320, 124);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(102, 24, 308, 112);

  // Arrow + Portuguese cue
  ctx.fillStyle = arrowDir === 'up' ? '#fde047' : '#38bdf8';
  ctx.beginPath();
  if (arrowDir === 'up') {
    ctx.moveTo(156, 44);
    ctx.lineTo(192, 92);
    ctx.lineTo(170, 92);
    ctx.lineTo(170, 118);
    ctx.lineTo(142, 118);
    ctx.lineTo(142, 92);
    ctx.lineTo(120, 92);
  } else {
    ctx.moveTo(156, 118);
    ctx.lineTo(192, 70);
    ctx.lineTo(170, 70);
    ctx.lineTo(170, 44);
    ctx.lineTo(142, 44);
    ctx.lineTo(142, 70);
    ctx.lineTo(120, 70);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 900 44px Archivo, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(arrowDir === 'up' ? 'PULE!' : 'ROLE!', 218, 96);

  return finishTexture(c, maxAniso, 1, 1, false);
}

function createBillboardTexture(maxAniso: number, title: string, subtitle: string, bg: string, accent: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Geometric burst
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(310, 0);
  ctx.lineTo(512, 0);
  ctx.lineTo(512, 256);
  ctx.lineTo(240, 256);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 484, 228);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 900 68px Archivo, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 36, 130);
  ctx.fillStyle = '#fef08a';
  ctx.font = '800 30px Plus Jakarta Sans, sans-serif';
  ctx.fillText(subtitle, 38, 182);

  return finishTexture(c, maxAniso, 1, 1, false);
}

function createShadowBlobTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.65)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.25)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return finishTexture(c, maxAniso, 1, 1, false);
}

function createSkyDomeTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1e6ec7');
  grad.addColorStop(0.32, '#4ba8f5');
  grad.addColorStop(0.54, '#a6ddff');
  grad.addColorStop(0.68, '#ffe7c2');
  grad.addColorStop(0.76, '#f6c38d');
  grad.addColorStop(1, '#d8b493');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Soft stylized sunlit clouds
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  const clouds = [
    [60, 72, 46, 16],
    [95, 65, 34, 18],
    [220, 88, 56, 18],
    [260, 82, 38, 18],
    [390, 68, 64, 18],
    [435, 62, 36, 20],
  ];
  clouds.forEach(([x, y, rx, ry]) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Warm sun glow near upper horizon
  const sun = ctx.createRadialGradient(256, 128, 6, 256, 128, 86);
  sun.addColorStop(0, 'rgba(255, 252, 224, 0.92)');
  sun.addColorStop(0.3, 'rgba(255, 232, 168, 0.45)');
  sun.addColorStop(1, 'rgba(255, 232, 168, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(140, 20, 232, 200);

  return finishTexture(c, maxAniso, 1, 1, false);
}

function createSidewalkTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#c5bfb4';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(71, 65, 58, 0.25)';
  ctx.lineWidth = 4;
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.stroke();
  // Subtle concrete edge warning stripe
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 14, 256);
  return finishTexture(c, maxAniso, 1, 4, true);
}

function createTunnelWallTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 512, 256);

  // Subway ceramic tile grid
  const tw = 64;
  const th = 32;
  for (let row = 0; row < 8; row++) {
    const off = row % 2 === 0 ? 0 : -tw / 2;
    for (let col = -1; col < 9; col++) {
      const shade = 58 + ((row * 7 + col * 13) % 16);
      ctx.fillStyle = `rgb(${shade}, ${shade + 12}, ${shade + 26})`;
      ctx.fillRect(col * tw + off + 2, row * th + 2, tw - 4, th - 4);
    }
  }

  // Iconic horizontal subway accent band
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 108, 512, 22);
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, 130, 512, 10);

  // Lower grime + overhead warm strip reflection
  const grime = ctx.createLinearGradient(0, 168, 0, 256);
  grime.addColorStop(0, 'rgba(15,23,42,0)');
  grime.addColorStop(1, 'rgba(15,23,42,0.58)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 168, 512, 88);

  return finishTexture(c, maxAniso, 2, 1, true);
}

function createMysteryBoxTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#a855f7');
  grad.addColorStop(0.5, '#6366f1');
  grad.addColorStop(1, '#ec4899');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 22;
  ctx.strokeRect(12, 12, 232, 232);

  // Corner bolts
  ctx.fillStyle = '#fef08a';
  [
    [34, 34],
    [222, 34],
    [34, 222],
    [222, 222],
  ].forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.font = 'italic 900 156px Archivo, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#0f172a';
  ctx.strokeText('?', 128, 136);
  ctx.fillStyle = '#fef08a';
  ctx.fillText('?', 128, 136);

  return finishTexture(c, maxAniso, 1, 1, false);
}

function createPbBannerTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#059669';
  ctx.fillRect(0, 0, 512, 128);

  // Checkered edge stripes
  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? '#ffffff' : '#0f172a';
    ctx.fillRect(x, 0, 32, 18);
    ctx.fillStyle = (x / 32) % 2 === 1 ? '#ffffff' : '#0f172a';
    ctx.fillRect(x, 110, 32, 18);
  }

  ctx.font = 'italic 900 54px Archivo, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#064e3b';
  ctx.strokeText('RECORDE PB!', 256, 66);
  ctx.fillStyle = '#fef08a';
  ctx.fillText('RECORDE PB!', 256, 66);

  return finishTexture(c, maxAniso, 1, 1, false);
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureLibrary {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const trackBed = createTrackBedTexture(maxAniso);
  const brickWalls = [
    createBrickGraffitiTexture(maxAniso, 0),
    createBrickGraffitiTexture(maxAniso, 1),
    createBrickGraffitiTexture(maxAniso, 2),
  ];
  const buildingFacades = [
    createBuildingFacade(maxAniso, { wall: '#e2d2bc', trim: '#b7a38a', window: '#355c7d', lit: '#fde68a' }),
    createBuildingFacade(maxAniso, { wall: '#c77d63', trim: '#995843', window: '#2d475e', lit: '#fed7aa' }),
    createBuildingFacade(maxAniso, { wall: '#8cb3b8', trim: '#5d8489', window: '#1e3a4c', lit: '#e0f2fe' }),
    createBuildingFacade(maxAniso, { wall: '#d8cfc4', trim: '#9c9388', window: '#334155', lit: '#fef08a' }),
  ];
  const trainSides = [
    createTrainSideTexture(maxAniso, '#1d6ec2', '#facc15', '#334155'),
    createTrainSideTexture(maxAniso, '#d13438', '#fef08a', '#27272a'),
    createTrainSideTexture(maxAniso, '#eab308', '#1e40af', '#3f3f46'),
    createTrainSideTexture(maxAniso, '#0f766e', '#fb923c', '#1e293b'),
  ];
  const trainFronts = [
    createTrainFrontTexture(maxAniso, '#1d6ec2', '#facc15', 'LINHA 01'),
    createTrainFrontTexture(maxAniso, '#d13438', '#fef08a', 'EXPRESSO'),
    createTrainFrontTexture(maxAniso, '#eab308', '#1e40af', 'CENTRAL'),
    createTrainFrontTexture(maxAniso, '#0f766e', '#fb923c', 'PARQUE'),
  ];
  const hazardStripe = createHazardStripeTexture(maxAniso);
  const signLow = createBarrierSignTexture(maxAniso, 'up');
  const signHigh = createBarrierSignTexture(maxAniso, 'down');
  const billboards = [
    createBillboardTexture(maxAniso, 'SURF!', 'PRANCHAS URBANAS', '#0284c7', '#f97316'),
    createBillboardTexture(maxAniso, 'METRÔ', 'CORRA SEM PARAR', '#be123c', '#eab308'),
    createBillboardTexture(maxAniso, 'SPRAY', 'ARTE DE RUA', '#0f766e', '#a3e635'),
  ];
  const shadowBlob = createShadowBlobTexture(maxAniso);
  const skyDome = createSkyDomeTexture(maxAniso);
  const concreteSidewalk = createSidewalkTexture(maxAniso);
  const tunnelWall = createTunnelWallTexture(maxAniso);
  const mysteryBox = createMysteryBoxTexture(maxAniso);
  const pbBanner = createPbBannerTexture(maxAniso);

  const all: THREE.Texture[] = [
    trackBed,
    ...brickWalls,
    ...buildingFacades,
    ...trainSides,
    ...trainFronts,
    hazardStripe,
    signLow,
    signHigh,
    ...billboards,
    shadowBlob,
    skyDome,
    concreteSidewalk,
    tunnelWall,
    mysteryBox,
    pbBanner,
  ];

  return {
    trackBed,
    brickWalls,
    buildingFacades,
    trainSides,
    trainFronts,
    hazardStripe,
    signLow,
    signHigh,
    billboards,
    shadowBlob,
    skyDome,
    concreteSidewalk,
    tunnelWall,
    mysteryBox,
    pbBanner,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
