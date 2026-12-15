import * as THREE from 'three';

export interface ProceduralTexturePack {
  roadMap: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  roadRoughness: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  stuccoMap: THREE.CanvasTexture;
  stuccoBump: THREE.CanvasTexture;
  teakMap: THREE.CanvasTexture;
  teakBump: THREE.CanvasTexture;
  furMap: THREE.CanvasTexture;
  furBump: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  sevenCanopyMap: THREE.CanvasTexture;
  createSignTexture: (title: string, subtitle: string, bg: string, fg: string) => THREE.CanvasTexture;
  dispose: () => void;
}

// Deterministic fast PRNG so procedural textures look sharp and consistent every frame/load
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export function createProceduralTexturePack(maxAnisotropy: number): ProceduralTexturePack {
  const disposable: THREE.Texture[] = [];
  const aniso = Math.min(16, Math.max(1, maxAnisotropy));

  const register = (tex: THREE.CanvasTexture, isColor: boolean, repeatX = 1, repeatY = 1) => {
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = aniso;
    tex.needsUpdate = true;
    disposable.push(tex);
    return tex;
  };

  // 1. High-Detail 1024x1024 Thai Soi Asphalt Road Albedo
  const randRoad = createRng(101);
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 1024;
  roadCanvas.height = 1024;
  const rctx = roadCanvas.getContext('2d')!;
  rctx.fillStyle = '#3c3330';
  rctx.fillRect(0, 0, 1024, 1024);

  // Subtle sun-baked asphalt tonal variation
  for (let i = 0; i < 240; i++) {
    const x = randRoad() * 1024;
    const y = randRoad() * 1024;
    const rad = 18 + randRoad() * 55;
    const g = rctx.createRadialGradient(x, y, 2, x, y, rad);
    const bright = randRoad() > 0.5;
    g.addColorStop(0, bright ? 'rgba(92, 74, 65, 0.14)' : 'rgba(26, 20, 18, 0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    rctx.fillStyle = g;
    rctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Fine mineral aggregate grit
  for (let i = 0; i < 26000; i++) {
    const x = randRoad() * 1024;
    const y = randRoad() * 1024;
    const v = 38 + Math.floor(randRoad() * 46);
    rctx.fillStyle = `rgb(${v + 10}, ${v + 3}, ${v})`;
    rctx.fillRect(x, y, 2, 2);
  }

  // Worn rubber tire tracks in both lanes
  const trackGradL = rctx.createLinearGradient(175, 0, 365, 0);
  trackGradL.addColorStop(0, 'rgba(20, 15, 14, 0)');
  trackGradL.addColorStop(0.5, 'rgba(20, 15, 14, 0.34)');
  trackGradL.addColorStop(1, 'rgba(20, 15, 14, 0)');
  rctx.fillStyle = trackGradL;
  rctx.fillRect(175, 0, 190, 1024);

  const trackGradR = rctx.createLinearGradient(659, 0, 849, 0);
  trackGradR.addColorStop(0, 'rgba(20, 15, 14, 0)');
  trackGradR.addColorStop(0.5, 'rgba(20, 15, 14, 0.34)');
  trackGradR.addColorStop(1, 'rgba(20, 15, 14, 0)');
  rctx.fillStyle = trackGradR;
  rctx.fillRect(659, 0, 190, 1024);

  // Subtle tar-sealed asphalt cracks
  rctx.strokeStyle = 'rgba(18, 14, 13, 0.58)';
  rctx.lineWidth = 2.2;
  for (let c = 0; c < 7; c++) {
    let cx = 90 + randRoad() * 844;
    let cy = randRoad() * 1024;
    rctx.beginPath();
    rctx.moveTo(cx, cy);
    for (let s = 0; s < 8; s++) {
      cx += (randRoad() - 0.5) * 44;
      cy += 18 + randRoad() * 34;
      rctx.lineTo(cx, cy);
    }
    rctx.stroke();
  }

  // Cast-iron street storm drain grates along the gutters
  for (const gx of [46, 940]) {
    rctx.fillStyle = '#252120';
    rctx.fillRect(gx, 440, 38, 84);
    rctx.strokeStyle = '#524946';
    rctx.lineWidth = 3;
    rctx.strokeRect(gx, 440, 38, 84);
    rctx.fillStyle = '#141110';
    for (let gy = 448; gy < 518; gy += 11) {
      rctx.fillRect(gx + 5, gy, 28, 5);
    }
  }

  // Painted Thai red-white curb strips with realistic edge scuffs
  for (let y = 0; y < 1024; y += 128) {
    const isRed = (y / 128) % 2 === 0;
    rctx.fillStyle = isRed ? '#c63826' : '#f2e5d2';
    rctx.fillRect(0, y, 36, 128);
    rctx.fillRect(988, y, 36, 128);
    // Curb inner shadow bevel
    rctx.fillStyle = 'rgba(20, 10, 8, 0.35)';
    rctx.fillRect(36, y, 8, 128);
    rctx.fillRect(980, y, 8, 128);
  }
  // Scuffs over curb paint
  for (let i = 0; i < 650; i++) {
    const sideX = randRoad() > 0.5 ? randRoad() * 36 : 988 + randRoad() * 36;
    rctx.fillStyle = 'rgba(54, 42, 36, 0.35)';
    rctx.fillRect(sideX, randRoad() * 1024, 3 + randRoad() * 5, 2);
  }

  // Dashed golden-amber center road divider with weathered paint texture
  rctx.fillStyle = '#eab308';
  for (let y = 24; y < 1024; y += 192) {
    rctx.fillRect(498, y, 28, 112);
    // Subtle road grit over paint
    rctx.fillStyle = 'rgba(60, 50, 44, 0.22)';
    for (let k = 0; k < 24; k++) {
      rctx.fillRect(498 + randRoad() * 28, y + randRoad() * 112, 3, 2);
    }
    rctx.fillStyle = '#eab308';
  }
  const roadMap = register(new THREE.CanvasTexture(roadCanvas), true, 1, 7);

  // 2. High-Detail Road Bump & Roughness Maps (512x512)
  const randRoadB = createRng(202);
  const roadBumpCanvas = document.createElement('canvas');
  roadBumpCanvas.width = 512;
  roadBumpCanvas.height = 512;
  const rbctx = roadBumpCanvas.getContext('2d')!;
  rbctx.fillStyle = '#808080';
  rbctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18000; i++) {
    const v = 72 + Math.floor(randRoadB() * 112);
    rbctx.fillStyle = `rgb(${v},${v},${v})`;
    rbctx.fillRect(randRoadB() * 512, randRoadB() * 512, 2, 2);
  }
  const roadBump = register(new THREE.CanvasTexture(roadBumpCanvas), false, 2, 14);

  const roadRoughCanvas = document.createElement('canvas');
  roadRoughCanvas.width = 512;
  roadRoughCanvas.height = 512;
  const rrctx = roadRoughCanvas.getContext('2d')!;
  rrctx.fillStyle = '#d4d4d4'; // Rough matte asphalt baseline (~0.83)
  rrctx.fillRect(0, 0, 512, 512);
  // Smoother polished tire-wear lanes catch the warm orange sunset glow!
  rrctx.fillStyle = '#929292';
  rrctx.fillRect(92, 0, 86, 512);
  rrctx.fillRect(334, 0, 86, 512);
  for (let i = 0; i < 9000; i++) {
    const v = 160 + Math.floor(randRoadB() * 75);
    rrctx.fillStyle = `rgb(${v},${v},${v})`;
    rrctx.fillRect(randRoadB() * 512, randRoadB() * 512, 3, 3);
  }
  const roadRoughness = register(new THREE.CanvasTexture(roadRoughCanvas), false, 1, 7);

  // 3. 1024x1024 Bangkok Sidewalk Warm Sandstone Paving Blocks + Paired Bump Map
  const randSw = createRng(303);
  const swCanvas = document.createElement('canvas');
  swCanvas.width = 1024;
  swCanvas.height = 1024;
  const sctx = swCanvas.getContext('2d')!;
  sctx.fillStyle = '#7e5e47';
  sctx.fillRect(0, 0, 1024, 1024);

  const swBumpCanvas = document.createElement('canvas');
  swBumpCanvas.width = 512;
  swBumpCanvas.height = 512;
  const swbctx = swBumpCanvas.getContext('2d')!;
  swbctx.fillStyle = '#404040'; // Recessed mortar grooves
  swbctx.fillRect(0, 0, 512, 512);

  const tileSize = 128;
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 8; gy++) {
      const x = gx * tileSize;
      const y = gy * tileSize;
      const checker = (gx + gy) % 2 === 0 ? 7 : -7;
      const jitter = Math.floor((randSw() - 0.5) * 14);
      const r = Math.min(240, Math.max(150, 206 + checker + jitter));
      const g = Math.min(210, Math.max(120, 166 + checker + jitter));
      const b = Math.min(180, Math.max(95, 130 + checker + jitter));

      // Main sandstone block face
      sctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      sctx.fillRect(x + 4, y + 4, tileSize - 8, tileSize - 8);

      // Sunlit top-left bevel highlight & bottom-right bevel shadow
      sctx.fillStyle = 'rgba(255, 240, 220, 0.28)';
      sctx.fillRect(x + 4, y + 4, tileSize - 8, 4);
      sctx.fillRect(x + 4, y + 4, 4, tileSize - 8);
      sctx.fillStyle = 'rgba(65, 42, 28, 0.28)';
      sctx.fillRect(x + 4, y + tileSize - 8, tileSize - 8, 4);
      sctx.fillRect(x + tileSize - 8, y + 4, 4, tileSize - 8);

      // Subtle inner decorative square score line typical of Bangkok sidewalk tiles
      sctx.strokeStyle = 'rgba(110, 82, 60, 0.24)';
      sctx.lineWidth = 2;
      sctx.strokeRect(x + 22, y + 22, tileSize - 44, tileSize - 44);

      // Matching bump block
      const bx = gx * 64;
      const by = gy * 64;
      const bv = 195 + Math.floor((randSw() - 0.5) * 24);
      swbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      swbctx.fillRect(bx + 2, by + 2, 60, 60);
    }
  }

  // Natural sandy stone micro-grain across sidewalk
  for (let i = 0; i < 16000; i++) {
    const x = randSw() * 1024;
    const y = randSw() * 1024;
    sctx.fillStyle = randSw() > 0.5 ? 'rgba(255, 244, 226, 0.14)' : 'rgba(92, 62, 42, 0.15)';
    sctx.fillRect(x, y, 2, 2);
  }

  const sidewalkMap = register(new THREE.CanvasTexture(swCanvas), true, 13, 13);
  const sidewalkBump = register(new THREE.CanvasTexture(swBumpCanvas), false, 13, 13);

  // 4. Aged Bangkok Shophouse Stucco Albedo & Plaster Bump (512x512)
  const randSt = createRng(404);
  const stuccoColorCanvas = document.createElement('canvas');
  stuccoColorCanvas.width = 512;
  stuccoColorCanvas.height = 512;
  const stcctx = stuccoColorCanvas.getContext('2d')!;
  stcctx.fillStyle = '#f5f0e8';
  stcctx.fillRect(0, 0, 512, 512);

  // Subtle vertical tropical weathering streaks from top & bottom dampness
  const topWeather = stcctx.createLinearGradient(0, 0, 0, 120);
  topWeather.addColorStop(0, 'rgba(96, 74, 58, 0.24)');
  topWeather.addColorStop(1, 'rgba(96, 74, 58, 0)');
  stcctx.fillStyle = topWeather;
  stcctx.fillRect(0, 0, 512, 120);

  const botWeather = stcctx.createLinearGradient(0, 410, 0, 512);
  botWeather.addColorStop(0, 'rgba(84, 62, 48, 0)');
  botWeather.addColorStop(1, 'rgba(84, 62, 48, 0.26)');
  stcctx.fillStyle = botWeather;
  stcctx.fillRect(0, 410, 512, 102);

  for (let i = 0; i < 8500; i++) {
    const x = randSt() * 512;
    const y = randSt() * 512;
    stcctx.fillStyle = randSt() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(120,96,78,0.10)';
    stcctx.fillRect(x, y, 3, 2);
  }
  const stuccoMap = register(new THREE.CanvasTexture(stuccoColorCanvas), true, 2, 2);

  const stuccoBumpCanvas = document.createElement('canvas');
  stuccoBumpCanvas.width = 512;
  stuccoBumpCanvas.height = 512;
  const stctx = stuccoBumpCanvas.getContext('2d')!;
  stctx.fillStyle = '#808080';
  stctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 11000; i++) {
    const v = 96 + Math.floor(randSt() * 64);
    stctx.fillStyle = `rgb(${v},${v},${v})`;
    stctx.fillRect(randSt() * 512, randSt() * 512, 4, 2);
  }
  const stuccoBump = register(new THREE.CanvasTexture(stuccoBumpCanvas), false, 2, 2);

  // 5. Lacquered Vermilion Teak Woodgrain (Giant Swing เสาชิงช้า)
  const randTeak = createRng(505);
  const teakCanvas = document.createElement('canvas');
  teakCanvas.width = 512;
  teakCanvas.height = 512;
  const tctx = teakCanvas.getContext('2d')!;
  tctx.fillStyle = '#c81e1e';
  tctx.fillRect(0, 0, 512, 512);

  const teakBumpCanvas = document.createElement('canvas');
  teakBumpCanvas.width = 512;
  teakBumpCanvas.height = 512;
  const tbctx = teakBumpCanvas.getContext('2d')!;
  tbctx.fillStyle = '#808080';
  tbctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 2) {
    const wave = Math.sin(x * 0.08) * 14 + (randTeak() - 0.5) * 24;
    const r = Math.min(235, Math.max(145, Math.round(198 + wave)));
    const g = Math.min(60, Math.max(18, Math.round(30 + wave * 0.35)));
    const b = Math.min(52, Math.max(16, Math.round(28 + wave * 0.3)));
    tctx.fillStyle = `rgb(${r},${g},${b})`;
    tctx.fillRect(x, 0, 2, 512);

    const bv = Math.min(210, Math.max(60, Math.round(128 + wave * 1.6)));
    tbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    tbctx.fillRect(x, 0, 2, 512);
  }
  // Subtle horizontal teak joinery & lacquered sheen bands
  for (let i = 0; i < 180; i++) {
    tctx.fillStyle = randTeak() > 0.5 ? 'rgba(255, 200, 120, 0.08)' : 'rgba(60, 8, 8, 0.16)';
    tctx.fillRect(randTeak() * 512, randTeak() * 512, 2 + randTeak() * 4, 24 + randTeak() * 90);
  }
  const teakMap = register(new THREE.CanvasTexture(teakCanvas), true, 1, 3);
  const teakBump = register(new THREE.CanvasTexture(teakBumpCanvas), false, 1, 3);

  // 6. Soft Brushed Golden Dog Fur Texture (Somchai Hero Coat)
  const randFur = createRng(606);
  const furCanvas = document.createElement('canvas');
  furCanvas.width = 512;
  furCanvas.height = 512;
  const fctx = furCanvas.getContext('2d')!;
  fctx.fillStyle = '#df9042';
  fctx.fillRect(0, 0, 512, 512);

  const furBumpCanvas = document.createElement('canvas');
  furBumpCanvas.width = 512;
  furBumpCanvas.height = 512;
  const fbctx = furBumpCanvas.getContext('2d')!;
  fbctx.fillStyle = '#808080';
  fbctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 9500; i++) {
    const x = randFur() * 512;
    const y = randFur() * 512;
    const len = 8 + randFur() * 14;
    const light = randFur() > 0.45;
    fctx.strokeStyle = light ? 'rgba(255, 218, 165, 0.24)' : 'rgba(154, 82, 28, 0.22)';
    fctx.lineWidth = 1.6;
    fctx.beginPath();
    fctx.moveTo(x, y);
    fctx.lineTo(x + (randFur() - 0.5) * 4, y + len);
    fctx.stroke();

    const bv = light ? 168 : 96;
    fbctx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    fbctx.lineWidth = 1.4;
    fbctx.beginPath();
    fbctx.moveTo(x, y);
    fbctx.lineTo(x + (randFur() - 0.5) * 4, y + len);
    fbctx.stroke();
  }
  const furMap = register(new THREE.CanvasTexture(furCanvas), true, 2, 2);
  const furBump = register(new THREE.CanvasTexture(furBumpCanvas), false, 2, 2);

  // 7. Soft Radial Contact Shadow Disc (256x256)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const shctx = shadowCanvas.getContext('2d')!;
  const grad = shctx.createRadialGradient(128, 128, 16, 128, 128, 122);
  grad.addColorStop(0, 'rgba(18, 7, 3, 0.76)');
  grad.addColorStop(0.55, 'rgba(18, 7, 3, 0.34)');
  grad.addColorStop(1, 'rgba(18, 7, 3, 0.0)');
  shctx.fillStyle = grad;
  shctx.fillRect(0, 0, 256, 256);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  disposable.push(contactShadowMap);

  // 8. 7-Soi Mart High-DPI Tri-Stripe Glowing Canopy Texture (1024x320)
  const sevenCanvas = document.createElement('canvas');
  sevenCanvas.width = 1024;
  sevenCanvas.height = 320;
  const sev = sevenCanvas.getContext('2d')!;
  sev.fillStyle = '#fffaf2';
  sev.fillRect(0, 0, 1024, 320);
  sev.fillStyle = '#ea580c';
  sev.fillRect(0, 24, 1024, 52);
  sev.fillStyle = '#15803d';
  sev.fillRect(0, 90, 1024, 140);
  sev.fillStyle = '#dc2626';
  sev.fillRect(0, 244, 1024, 50);

  // Subtle backlit lightbox panel seams
  sev.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  sev.lineWidth = 4;
  for (const sx of [256, 512, 768]) {
    sev.beginPath();
    sev.moveTo(sx, 0);
    sev.lineTo(sx, 320);
    sev.stroke();
  }

  sev.fillStyle = '#ffffff';
  sev.shadowColor = 'rgba(0, 0, 0, 0.35)';
  sev.shadowBlur = 10;
  sev.font = 'bold 92px Outfit, sans-serif';
  sev.textAlign = 'center';
  sev.textBaseline = 'middle';
  sev.fillText('7-SOI MART · 24H', 512, 162);
  const sevenCanopyMap = register(new THREE.CanvasTexture(sevenCanvas), true, 1, 1);

  // 9. High-DPI Dynamic Thai Street Sign Factory (1024x384)
  const createSignTexture = (title: string, subtitle: string, bg: string, fg: string) => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 384;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 384);

    // Subtle lightbox gradient glow
    const lg = ctx.createLinearGradient(0, 0, 0, 384);
    lg.addColorStop(0, 'rgba(255,255,255,0.14)');
    lg.addColorStop(0.5, 'rgba(255,255,255,0)');
    lg.addColorStop(1, 'rgba(0,0,0,0.2)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, 1024, 384);

    // Double Thai ornamental border
    ctx.strokeStyle = fg;
    ctx.lineWidth = 12;
    ctx.strokeRect(18, 18, 988, 348);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, 952, 312);

    ctx.fillStyle = fg;
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 12;
    ctx.font = 'bold 108px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 512, 152);

    ctx.shadowBlur = 4;
    ctx.font = '700 52px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(subtitle, 512, 276);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    disposable.push(tex);
    return tex;
  };

  return {
    roadMap,
    roadBump,
    roadRoughness,
    sidewalkMap,
    sidewalkBump,
    stuccoMap,
    stuccoBump,
    teakMap,
    teakBump,
    furMap,
    furBump,
    contactShadowMap,
    sevenCanopyMap,
    createSignTexture,
    dispose: () => {
      for (const t of disposable) t.dispose();
    },
  };
}
