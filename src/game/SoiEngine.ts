import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoiAudio } from './audio';
import {
  buildHudSnapshot,
  createInitialSimulation,
  getActiveObjectiveTarget,
  loadBestScore,
  stepSimulation,
} from './logic';
import {
  createAlleyCatModel,
  createAuntieModel,
  createDogModel,
  createFoodCart,
  createGiantSwingLandmark,
  createGuardModel,
  createPalmTree,
  createPickupModel,
  createSevenSoiStore,
  createShophouse,
  createSpiritHouse,
  createStreetLamp,
  createTukTuk,
  type DogRig,
} from './models';
import { createProceduralTexturePack, type ProceduralTexturePack } from './textures';
import { createBattleSimulation, dailySeed, stepBattle, type BattleState } from './battle';
import { BREEDS, computeLoadout, ITEMS, type Loadout } from './stats';
import type {
  DifficultyLevel,
  GameOptions,
  GameOverPayload,
  GamePhase,
  HudSnapshot,
  InputState,
  SimEvent,
  SimulationState,
} from './types';
import {
  SHADE_ZONES,
  FOOD_CARTS,
  GIANT_SWING_LANDMARK,
  SEVEN_SOI_BUILDING,
  SHOPHOUSES,
  SPIRIT_HOUSE_SPOT,
  WORLD_COLLIDERS,
} from './worldData';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  scale: number;
  color: THREE.Color;
}

const PARTICLE_COUNT = 96;

// Reusable scratch math objects (Zero GC inside render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      (navigator.maxTouchPoints ?? 0) > 0,
  );
}

export class SoiEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onAudioToggle?: (muted: boolean) => void;

  private isSoftwareGl: boolean;
  private isTouchDevice: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTexturePack;
  private audio: SoiAudio;

  private difficulty: DifficultyLevel = 'medium';
  private sim: SimulationState;
  private dogRig!: DogRig;
  private pickupMeshes = new Map<string, THREE.Group>();
  private tukTukMeshes: { group: THREE.Group; wheels: THREE.Mesh[] }[] = [];
  private auntieMeshes: { group: THREE.Group; broomArm: THREE.Group; alertIcon: THREE.Mesh }[] = [];
  private guardMeshes: { group: THREE.Group; armGroup: THREE.Group; alertIcon: THREE.Mesh }[] = [];
  private catMeshes: { group: THREE.Group; tail: THREE.Mesh }[] = [];
  private botRigs: { rig: DogRig; hpBar: THREE.Group; hpFill: THREE.Mesh; breed: number }[] = [];
  private ringBand!: THREE.Mesh;
  private ringWall!: THREE.Mesh;
  private shadeMeshes: THREE.Mesh[] = [];
  private gameOptions: GameOptions = { mode: 'solo', ranked: false, loadout: computeLoadout(0, []) };
  private onGameOver?: (payload: GameOverPayload) => void;
  private acPadRing!: THREE.Mesh;
  private shrineRing!: THREE.Mesh;
  private objectiveBeacon!: THREE.Group;
  private dustMotes!: THREE.Points;

  // Pooled InstancedMesh particles
  private particleMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Input state
  private keys = new Set<string>();
  private jumpQueued = false;
  private barkQueued = false;
  private dashQueued = false;
  private skill1Queued = false;
  private skill2Queued = false;
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private virtualSprint = false;
  private virtualInteract = false;
  private isDraggingCamera = false;
  private cameraPointerId: number | null = null;
  private cameraPointerType = 'mouse';
  private lastPointerX = 0;
  private pointerMovedDist = 0;

  // Camera & animation state
  private cameraYaw = 0;
  private cameraPos = new THREE.Vector3(4.5, 3.2, 24.5);
  private cameraLook = new THREE.Vector3(0, 1.4, 14);
  private dogScaleX = 1;
  private dogScaleY = 1;
  private dogScaleZ = 1;
  private visualTime = 0;
  private lastTimestamp = 0;
  private hudEmitAccum = 0;
  private grillSmokeAccum = 0;
  private stepDustAccum = 0;
  private frameId = 0;
  private disposed = false;

  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    initialPhase: GamePhase,
    initialDifficulty: DifficultyLevel,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onAudioToggle?: (muted: boolean) => void,
    onGameOver?: (payload: GameOverPayload) => void,
  ) {
    this.onGameOver = onGameOver;
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onAudioToggle = onAudioToggle;
    this.difficulty = initialDifficulty;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isTouchDevice = detectTouchDevice();
    this.audio = new SoiAudio();
    this.sim = createInitialSimulation(initialPhase, 0, initialDifficulty);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe67e45);
    this.scene.fog = new THREE.FogExp2(0xe27742, 0.0112);

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.15, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    const maxDpr = this.isSoftwareGl ? 1 : this.isTouchDevice ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.isTouchDevice;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    // Mandatory studio environment reflection map via RoomEnvironment on all devices
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    this.textures = createProceduralTexturePack(this.renderer.capabilities.getMaxAnisotropy());

    this.buildLighting();
    this.buildSunsetSky();
    this.buildEnvironment();
    this.buildActors();
    this.buildParticlePool();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.snapCameraForPhase(initialPhase);
    this.syncDocumentState();
    this.emitHud();
    this.bindEvents();

    this.lastTimestamp = performance.now();
    this.startLoop();
  }

  private buildLighting(): void {
    // Warm/cool color-temperature contrast: low blazing orange-gold sun vs dusk twilight violet hemisphere fill
    const hemi = new THREE.HemisphereLight(0xffbe88, 0x42223d, 0.94);
    hemi.position.set(0, 45, 0);
    this.scene.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xffa14a, 2.48);
    sunLight.position.set(-14, 24, -46);
    sunLight.castShadow = !this.isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 115;
    const d = 34;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.022;
    this.scene.add(sunLight);

    // Warm golden bounce fill from opposite side so Somchai's sculpted fur & face read crisply toward camera
    const bounceFill = new THREE.DirectionalLight(0xffd4a8, 0.8);
    bounceFill.position.set(16, 12, 34);
    this.scene.add(bounceFill);

    // 4 unshadowed warm market / storefront accent PointLights (within budget of 4-6)
    const accentLights: [number, number, number, number, number][] = [
      [-8.5, 3.2, 5.0, 0x38bdf8, 6.5],   // 7-Soi cool AC doorway glow
      [13.5, 3.0, -6.0, 0xfbbf24, 5.5],  // Spirit House golden glow
      [-6.5, 2.8, 12.0, 0xf97316, 5.0],  // Moo Ping charcoal cart warm light
      [0.0, 8.5, -23.0, 0xff9233, 9.5],  // Giant Swing (Sao Chingcha) warm architectural uplight
    ];
    for (const [lx, ly, lz, color, intensity] of accentLights) {
      const pt = new THREE.PointLight(color, intensity, 16, 1.8);
      pt.position.set(lx, ly, lz);
      this.scene.add(pt);
    }
  }

  private buildSunsetSky(): void {
    // Rich blazing Thai golden-orange sunset gradient sky dome
    const skyGeo = new THREE.SphereGeometry(155, 28, 18);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uHorizon: { value: new THREE.Color(0xffad42) },
        uMid: { value: new THREE.Color(0xf97316) },
        uUpper: { value: new THREE.Color(0xc2410c) },
        uZenith: { value: new THREE.Color(0x3f1b38) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uHorizon;
        uniform vec3 uMid;
        uniform vec3 uUpper;
        uniform vec3 uZenith;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
          col = mix(col, uUpper, smoothstep(0.20, 0.56, h));
          col = mix(col, uZenith, smoothstep(0.48, 0.92, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyDome);

    // Blazing low orange-gold sun disc + soft layered halo behind the Temple Chedi
    const sunGroup = new THREE.Group();
    sunGroup.position.set(-4, 21, -112);

    const sunCore = new THREE.Mesh(
      new THREE.CircleGeometry(10.5, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff5c0, fog: false }),
    );
    sunGroup.add(sunCore);

    const sunHalo1 = new THREE.Mesh(
      new THREE.CircleGeometry(18.5, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffa63b,
        transparent: true,
        opacity: 0.48,
        fog: false,
        depthWrite: false,
      }),
    );
    sunHalo1.position.z = -0.5;
    sunGroup.add(sunHalo1);

    const sunHalo2 = new THREE.Mesh(
      new THREE.CircleGeometry(32, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        transparent: true,
        opacity: 0.22,
        fog: false,
        depthWrite: false,
      }),
    );
    sunHalo2.position.z = -1.0;
    sunGroup.add(sunHalo2);

    this.scene.add(sunGroup);

    // Stylized warm sunlit apricot-gold sunset clouds drifting high in the sky
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xfed7aa,
      transparent: true,
      opacity: 0.58,
      fog: false,
    });
    const cloudPositions: [number, number, number, number][] = [
      [-42, 34, -85, 1.4],
      [35, 38, -92, 1.6],
      [-18, 42, -72, 1.1],
      [48, 30, -55, 1.2],
      [-55, 29, -40, 1.3],
    ];
    for (const [cx, cy, cz, s] of cloudPositions) {
      const cGroup = new THREE.Group();
      cGroup.position.set(cx, cy, cz);
      const p1 = new THREE.Mesh(new THREE.SphereGeometry(5.5 * s, 10, 8), cloudMat);
      p1.scale.set(2.3, 0.42, 0.7);
      cGroup.add(p1);
      const p2 = new THREE.Mesh(new THREE.SphereGeometry(4.0 * s, 10, 8), cloudMat);
      p2.scale.set(1.8, 0.45, 0.7);
      p2.position.set(5.5 * s, 0.8, 0);
      cGroup.add(p2);
      this.scene.add(cGroup);
    }
  }

  private buildEnvironment(): void {
    // 1. Extended natural ground plane beyond playable bounds (blends into orange sunset fog)
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: 0x6f533e, roughness: 0.94, metalness: 0.02 }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.06;
    outerGround.receiveShadow = true;
    this.scene.add(outerGround);

    // 2. Playable Thai Neighborhood Sidewalk Plaza with paired sandstone bump map (offset +0.06 above outer ground)
    const plaza = new THREE.Mesh(
      new THREE.PlaneGeometry(62, 66),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.sidewalkMap,
        bumpMap: this.textures.sidewalkBump,
        bumpScale: 0.04,
        roughness: 0.82,
        metalness: 0.04,
      }),
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0;
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // 3. Main Thai Soi Asphalt Road with paired bump & sunset-catching roughness map
    const mainRoad = new THREE.Mesh(
      new THREE.PlaneGeometry(9.6, 56),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.roadMap,
        bumpMap: this.textures.roadBump,
        bumpScale: 0.036,
        roughnessMap: this.textures.roadRoughness,
        roughness: 0.92,
        metalness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    mainRoad.rotation.x = -Math.PI / 2;
    mainRoad.position.set(0, 0.022, 4);
    mainRoad.receiveShadow = true;
    this.scene.add(mainRoad);

    // Bangkok Zebra Crosswalk right before the Giant Swing Plaza
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    for (let cx = -3.4; cx <= 3.4; cx += 1.13) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 2.3), stripeMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(cx, 0.032, -16.8);
      stripe.receiveShadow = true;
      this.scene.add(stripe);
    }

    // 4. Shimmering Sunset Thai Klong (Water Canals) bordering the outer east & west edges
    const klongMat = new THREE.MeshStandardMaterial({
      color: 0xc2612d,
      roughness: 0.14,
      metalness: 0.72,
      emissive: 0x451a03,
      emissiveIntensity: 0.24,
    });
    for (const side of [-1, 1]) {
      const klong = new THREE.Mesh(new THREE.PlaneGeometry(18, 130), klongMat);
      klong.rotation.x = -Math.PI / 2;
      klong.position.set(side * 42, -0.02, 0);
      this.scene.add(klong);
    }

    // 5. Iconic Bangkok Giant Swing (Sao Chingcha / เสาชิงช้า) Landmark framing the blazing sunset!
    const giantSwing = createGiantSwingLandmark(this.textures);
    giantSwing.position.set(GIANT_SWING_LANDMARK.x, 0, GIANT_SWING_LANDMARK.z);
    this.scene.add(giantSwing);

    // 6. Thai Shophouses lining the soi
    for (const spec of SHOPHOUSES) {
      this.scene.add(createShophouse(spec, this.textures));
    }

    // 7. 7-Soi Convenience Store with cool blue AC nap pad
    const sevenSoi = createSevenSoiStore(
      SEVEN_SOI_BUILDING.x,
      SEVEN_SOI_BUILDING.z,
      SEVEN_SOI_BUILDING.width,
      SEVEN_SOI_BUILDING.depth,
      SEVEN_SOI_BUILDING.height,
      this.textures,
    );
    this.acPadRing = sevenSoi.acPadRing;
    this.scene.add(sevenSoi.group);

    // 8. Street Food Pushcarts (Moo Ping & Grilled Skewers)
    for (const cart of FOOD_CARTS) {
      this.scene.add(createFoodCart(cart, this.textures));
    }

    // 9. Thai Spirit House (San Phra Phum)
    const spirit = createSpiritHouse(SPIRIT_HOUSE_SPOT.x, SPIRIT_HOUSE_SPOT.z);
    this.shrineRing = spirit.shrineRing;
    this.scene.add(spirit.group);

    // 10. Street Lamps, Tangled Overhead Thai Wires & Warm Festive String Lights
    const lampCoords: [number, number, number][] = [
      [-6.2, 22, 1],
      [-6.2, 8, 1],
      [-6.2, -6, 1],
      [-6.2, -19, 1],
      [6.2, 22, -1],
      [6.2, 8, -1],
      [6.2, -6, -1],
      [6.2, -19, -1],
    ];
    for (const [lx, lz, dir] of lampCoords) {
      this.scene.add(createStreetLamp(lx, lz, dir));
    }

    // Overhead draped Thai utility wires & glowing warm sunset bulbs across the soi
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x1c1411 });
    const bulbGeo = new THREE.SphereGeometry(0.11, 7, 6);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const crossZs = [22, 8, -6, -19];
    for (const cz of crossZs) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-6.2, 5.9, cz),
        new THREE.Vector3(0, 5.1, cz),
        new THREE.Vector3(6.2, 5.9, cz),
      ]);
      const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.025, 4, false), wireMat);
      this.scene.add(wire);

      // Glowing festival lanterns along the wire
      for (let i = 1; i <= 5; i++) {
        const pt = curve.getPoint(i / 6);
        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        bulb.position.copy(pt).add(new THREE.Vector3(0, -0.14, 0));
        this.scene.add(bulb);
      }
    }

    // 11. Natural Tropical Perimeter: Palm Trees & Plastic Thai Street Stools (InstancedMesh)
    const palmSpots: [number, number, number, number][] = [
      [-23, 24, 1.15, 0.3],
      [-26, 11, 0.95, 1.4],
      [-24, -4, 1.25, 2.2],
      [-25, -22, 1.1, 0.8],
      [-14, -30, 1.2, 1.9],
      [14, -30, 1.15, 3.1],
      [24, 23, 1.1, 2.7],
      [26, 10, 1.0, 0.4],
      [25, -5, 1.22, 1.1],
      [24, -22, 1.05, 2.4],
      [-18, 31, 1.12, 0.6],
      [18, 31, 1.08, 1.7],
      [-31, 2, 1.35, 0.9],
      [31, -14, 1.3, 2.1],
    ];
    for (const [px, pz, sc, rot] of palmSpots) {
      const palm = createPalmTree(sc);
      palm.position.set(px, 0, pz);
      palm.rotation.y = rot;
      this.scene.add(palm);
    }

    // Instanced colorful Thai red/blue plastic street stools & potted terracotta planters
    const stoolGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.46, 8);
    const stoolMat = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.06 });
    const stoolCoords: [number, number, number][] = [
      [-8.8, 13.5, 0xdc2626],
      [-9.4, 14.1, 0x2563eb],
      [-8.6, 14.5, 0xdc2626],
      [9.1, 12.2, 0x2563eb],
      [9.8, 11.5, 0xdc2626],
      [-8.9, -3.4, 0xdc2626],
      [-9.5, -2.6, 0x2563eb],
      [9.2, -14.6, 0xdc2626],
      [9.9, -13.9, 0x2563eb],
      [-10.2, 19.5, 0xdc2626],
      [10.4, 19.2, 0x2563eb],
      [-10.0, -9.2, 0xdc2626],
    ];
    const stoolInst = new THREE.InstancedMesh(stoolGeo, stoolMat, stoolCoords.length);
    stoolCoords.forEach(([sx, sz, hex], idx) => {
      _dummy.position.set(sx, 0.23, sz);
      _dummy.rotation.set(0, idx * 0.7, 0);
      _dummy.scale.setScalar(0.95 + (idx % 3) * 0.06);
      _dummy.updateMatrix();
      stoolInst.setMatrixAt(idx, _dummy.matrix);
      stoolInst.setColorAt(idx, _color.setHex(hex));
    });
    stoolInst.instanceMatrix.needsUpdate = true;
    if (stoolInst.instanceColor) stoolInst.instanceColor.needsUpdate = true;
    stoolInst.computeBoundingSphere();
    this.scene.add(stoolInst);

    // Natural low wooden canal bollards along the south & side edges so perimeters feel authentic
    const bollardGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.05, 8);
    const bollardMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
    const bollardPositions: [number, number][] = [];
    for (let x = -28; x <= 28; x += 4) {
      bollardPositions.push([x, 30.2]);
    }
    for (let z = -28; z <= 28; z += 4.5) {
      bollardPositions.push([-30.2, z]);
      bollardPositions.push([30.2, z]);
    }
    const bollardInst = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardPositions.length);
    bollardPositions.forEach(([bx, bz], idx) => {
      _dummy.position.set(bx, 0.52, bz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 0.92 + (idx % 3) * 0.08, 1);
      _dummy.updateMatrix();
      bollardInst.setMatrixAt(idx, _dummy.matrix);
    });
    bollardInst.instanceMatrix.needsUpdate = true;
    bollardInst.computeBoundingSphere();
    this.scene.add(bollardInst);

    // Instanced Potted Thai Tropical Bougainvillea Planters along sidewalks (adds rich street life & color!)
    const potCoords: [number, number][] = [
      [-10.8, 16.5],
      [-10.8, 9.6],
      [-10.8, -0.5],
      [-10.8, -11.5],
      [10.8, 16.5],
      [10.8, 7.6],
      [10.8, -2.0],
      [10.8, -11.2],
      [-7.2, -20.5],
      [7.2, -20.5],
    ];
    const potGeo = new THREE.CylinderGeometry(0.36, 0.25, 0.56, 10);
    const potMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.84, metalness: 0.04 });
    const potInst = new THREE.InstancedMesh(potGeo, potMat, potCoords.length);

    const bushGeo = new THREE.DodecahedronGeometry(0.46, 1);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72, metalness: 0.04 });
    const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, potCoords.length);

    const bloomGeo = new THREE.DodecahedronGeometry(0.22, 0);
    const bloomMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      emissive: 0x9d174d,
      emissiveIntensity: 0.35,
      roughness: 0.5,
    });
    const bloomInst = new THREE.InstancedMesh(bloomGeo, bloomMat, potCoords.length);

    potCoords.forEach(([px, pz], idx) => {
      _dummy.position.set(px, 0.28, pz);
      _dummy.rotation.set(0, idx * 0.9, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      potInst.setMatrixAt(idx, _dummy.matrix);

      _dummy.position.set(px, 0.82, pz);
      _dummy.scale.set(1.05, 0.92, 1.05);
      _dummy.updateMatrix();
      bushInst.setMatrixAt(idx, _dummy.matrix);

      _dummy.position.set(px + (idx % 2 === 0 ? 0.16 : -0.16), 1.08, pz + 0.1);
      _dummy.scale.setScalar(0.95);
      _dummy.updateMatrix();
      bloomInst.setMatrixAt(idx, _dummy.matrix);
    });
    potInst.instanceMatrix.needsUpdate = true;
    bushInst.instanceMatrix.needsUpdate = true;
    bloomInst.instanceMatrix.needsUpdate = true;
    this.scene.add(potInst, bushInst, bloomInst);

    // Floating Golden-Hour Sunset Dust Motes drifting through the warm Bangkok air
    const moteSpriteCanvas = document.createElement('canvas');
    moteSpriteCanvas.width = 64;
    moteSpriteCanvas.height = 64;
    const mctx = moteSpriteCanvas.getContext('2d');
    if (mctx) {
      const grad = mctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(255, 250, 205, 1)');
      grad.addColorStop(0.4, 'rgba(253, 224, 71, 0.72)');
      grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      mctx.fillStyle = grad;
      mctx.fillRect(0, 0, 64, 64);
    }
    const moteTex = new THREE.CanvasTexture(moteSpriteCanvas);
    moteTex.colorSpace = THREE.SRGBColorSpace;

    const moteCount = 90;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = (Math.random() - 0.5) * 44;
      motePositions[i * 3 + 1] = 0.8 + Math.random() * 9.5;
      motePositions[i * 3 + 2] = (Math.random() - 0.5) * 52;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xfef08a,
      map: moteTex,
      size: 0.34,
      transparent: true,
      opacity: 0.72,
      alphaTest: 0.02,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustMotes = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.dustMotes);

    // 12. Soft Vertical Golden Quest Beacon (guides player smoothly toward active side quest!)
    this.objectiveBeacon = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.65, 11, 14, 1, true), beamMat);
    beam.position.y = 5.5;
    this.objectiveBeacon.add(beam);

    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.9, 4),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    arrow.rotation.x = Math.PI;
    arrow.position.y = 2.6;
    arrow.name = 'beaconArrow';
    this.objectiveBeacon.add(arrow);
    this.scene.add(this.objectiveBeacon);
  }

  private buildActors(): void {
    // Hero Protagonist: Somchai the Thai Soi Dog (High-detail fur PBR textures)
    this.dogRig = createDogModel(this.textures);
    this.scene.add(this.dogRig.root);

    // Pickups (Moo Ping skewers, Marigold Garland, Golden Fishballs)
    for (const p of this.sim.pickups) {
      const mesh = createPickupModel(p.kind, this.textures.contactShadowMap);
      mesh.position.set(p.x, p.y, p.z);
      this.pickupMeshes.set(p.id, mesh);
      this.scene.add(mesh);
    }

    // Pre-allocated max NPC pools so switching Easy/Medium/Hard never allocates/leaks GPU meshes
    const MAX_TUKTUKS = 2;
    for (let i = 0; i < MAX_TUKTUKS; i++) {
      const rig = createTukTuk(this.textures.contactShadowMap);
      const tt = this.sim.tukTuks[i];
      rig.group.visible = Boolean(tt);
      if (tt) {
        rig.group.position.set(tt.x, 0, tt.z);
      }
      this.tukTukMeshes.push(rig);
      this.scene.add(rig.group);
    }

    const MAX_AUNTIES = 3;
    for (let i = 0; i < MAX_AUNTIES; i++) {
      const rig = createAuntieModel(this.textures.contactShadowMap);
      const a = this.sim.aunties[i];
      rig.group.visible = Boolean(a);
      if (a) {
        rig.group.position.set(a.x, 0, a.z);
      }
      this.auntieMeshes.push(rig);
      this.scene.add(rig.group);
    }

    // 7-Soi Store Clerk / Guard (active on Medium & Hard to disrupt AC naps)
    const MAX_GUARDS = 1;
    for (let i = 0; i < MAX_GUARDS; i++) {
      const rig = createGuardModel(this.textures.contactShadowMap);
      const g = this.sim.guards[i];
      rig.group.visible = Boolean(g);
      if (g) {
        rig.group.position.set(g.x, 0, g.z);
      }
      this.guardMeshes.push(rig);
      this.scene.add(rig.group);
    }

    // Alley Cats
    for (const c of this.sim.cats) {
      const rig = createAlleyCatModel(c.archetype, this.textures.contactShadowMap);
      rig.group.position.set(c.x, 0, c.z);
      this.catMeshes.push(rig);
      this.scene.add(rig.group);
    }

    this.buildBattleActors();
  }

  /** Last Dog Standing: 7 bot dogs (player model, tinted, no shadows), sun ring, shade circles. */
  private buildBattleActors(): void {
    const barBg = new THREE.MeshBasicMaterial({ color: 0x1c0d09, transparent: true, opacity: 0.75, depthWrite: false, depthTest: false });
    const barGeo = new THREE.PlaneGeometry(1, 0.12);
    const fillGeo = new THREE.PlaneGeometry(1, 0.12);
    fillGeo.translate(0.5, 0, 0.001);
    for (let i = 0; i < 7; i++) {
      const rig = createDogModel(this.textures);
      rig.root.traverse((o) => {
        o.castShadow = false;
        o.receiveShadow = false;
      });
      // createDogModel builds fresh materials per call, so each bot can be tinted on its own.
      // Lighter shading for mobile: drop bump maps on bot materials.
      rig.root.traverse((o) => {
        const m = o as THREE.Mesh;
        const mat = m.isMesh ? (m.material as THREE.MeshStandardMaterial) : null;
        if (mat && !Array.isArray(mat) && mat.isMeshStandardMaterial && mat.bumpMap) {
          mat.bumpMap = null;
          mat.needsUpdate = true;
        }
      });
      rig.mouthGarland.visible = false;
      rig.root.visible = false;
      this.scene.add(rig.root);

      const hpBar = new THREE.Group();
      const bg = new THREE.Mesh(barGeo, barBg);
      bg.scale.set(1.04, 1.5, 1);
      // Both parts are transparent, drawn without depth test, with explicit order: background first, fill on top.
      // (An opaque fill was drawn before the transparent background, which then covered it, so the bar looked frozen.)
      bg.renderOrder = 20;
      const hpFill = new THREE.Mesh(
        fillGeo,
        new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, depthWrite: false, depthTest: false }),
      );
      hpFill.renderOrder = 21;
      hpFill.position.x = -0.5;
      hpBar.add(bg, hpFill);
      hpBar.visible = false;
      this.scene.add(hpBar);
      this.botRigs.push({ rig, hpBar, hpFill, breed: 0 });
    }

    const bandGeo = new THREE.RingGeometry(0.985, 1, 96);
    bandGeo.rotateX(-Math.PI / 2);
    this.ringBand = new THREE.Mesh(
      bandGeo,
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.ringBand.position.y = 0.05;
    this.ringBand.visible = false;
    this.scene.add(this.ringBand);

    const wallGeo = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true);
    wallGeo.translate(0, 0.5, 0);
    this.ringWall = new THREE.Mesh(
      wallGeo,
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.ringWall.visible = false;
    this.scene.add(this.ringWall);

    const shadeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.2, depthWrite: false });
    for (const z of SHADE_ZONES) {
      const geo = new THREE.CircleGeometry(z.r, 28);
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, shadeMat);
      m.position.set(z.x, 0.04, z.z);
      this.shadeMeshes.push(m);
      this.scene.add(m);
    }
  }

  /** Breed fur tint + collar colour from the first equipped item. */
  private retintRig(rig: DogRig, loadout: Loadout): void {
    rig.furMaterial.color.setHex(BREEDS[loadout.breed].color);
    rig.root.scale.copy(rig.breedScales[loadout.breed] ?? rig.breedScales[0]);
    rig.breedStyleGroups.forEach((group, index) => {
      group.visible = index === loadout.breed;
    });
    const item = loadout.items[0];
    rig.collarMaterial.color.setHex(item !== undefined ? ITEMS[item].color : 0xdc2626);
  }

  private buildParticlePool(): void {
    const geo = new THREE.DodecahedronGeometry(0.16, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82 });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, PARTICLE_COUNT);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.5,
        scale: 0,
        color: new THREE.Color(0xfbbf24),
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.0001);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setHex(0xfbbf24));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    hexColor: number,
    speed: number,
    upSpeed: number,
    maxAge: number,
    baseScale: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_COUNT;
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.75);
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.3;
      slot.y = y + Math.random() * 0.25;
      slot.z = z + (Math.random() - 0.5) * 0.3;
      slot.vx = Math.cos(a) * spd;
      slot.vy = upSpeed * (0.6 + Math.random() * 0.7);
      slot.vz = Math.sin(a) * spd;
      slot.age = 0;
      slot.maxAge = maxAge * (0.75 + Math.random() * 0.5);
      slot.scale = baseScale * (0.7 + Math.random() * 0.6);
      slot.color.setHex(hexColor);
    }
  }

  private updateParticles(dt: number): void {
    // Ambient warm charcoal grill smoke rising gently from street food carts
    this.grillSmokeAccum += dt;
    if (this.grillSmokeAccum >= 0.28) {
      this.grillSmokeAccum = 0;
      const cart = FOOD_CARTS[Math.floor(Math.random() * FOOD_CARTS.length)];
      this.spawnParticles(cart.x, 1.5, cart.z, 1, 0xffedd5, 0.35, 1.4, 1.35, 0.9);
    }

    let dirty = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const slot = this.particles[i];
      if (!slot.active) continue;
      dirty = true;
      slot.age += dt;
      if (slot.age >= slot.maxAge) {
        slot.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      slot.x += slot.vx * dt;
      slot.y += slot.vy * dt;
      slot.z += slot.vz * dt;
      slot.vy -= 2.4 * dt;

      const life = 1 - slot.age / slot.maxAge;
      _dummy.position.set(slot.x, slot.y, slot.z);
      _dummy.rotation.set(slot.age * 3, slot.age * 2, 0);
      _dummy.scale.setScalar(Math.max(0.01, slot.scale * life));
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, slot.color);
    }

    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  // --- Public Control Methods (called by React Shell / Touch Controls) ---

  public setDifficulty(level: DifficultyLevel): void {
    this.difficulty = level;
    this.audio.setBgmDifficulty(level);
    if (this.sim.phase === 'title') {
      this.sim = createInitialSimulation('title', this.sim.bestScore, level);
      this.resetPickupVisibility();
      this.syncDocumentState();
      this.emitHud();
    } else {
      this.sim.difficulty = level;
      this.syncDocumentState();
      this.emitHud();
    }
  }

  /** Mode + loadout for the next startGame() (App calls this whenever the title selection changes). */
  public setGameOptions(opts: GameOptions): void {
    this.gameOptions = opts;
    this.retintRig(this.dogRig, opts.loadout);
  }

  public getGameOptions(): GameOptions {
    return this.gameOptions;
  }

  public startGame(overrideDifficulty?: DifficultyLevel): void {
    if (overrideDifficulty) {
      this.difficulty = overrideDifficulty;
    }
    this.audio.unlock();
    this.audio.startBgm('playing', this.difficulty);
    this.keys.clear();
    this.jumpQueued = false;
    this.barkQueued = false;
    this.dashQueued = false;
    this.skill1Queued = false;
    this.skill2Queued = false;
    const opts = this.gameOptions;
    this.retintRig(this.dogRig, opts.loadout);
    for (const br of this.botRigs) br.breed = 0; // force bot retint (items may differ)
    if (opts.mode === 'battle') {
      const seed = opts.ranked ? dailySeed() : (Math.random() * 0x7fffffff) | 0;
      this.sim = createBattleSimulation(opts.loadout, seed, opts.ranked);
    } else {
      this.sim = createInitialSimulation('playing', loadBestScore(), this.difficulty, opts.loadout);
    }
    this.cameraYaw = 0;
    this.resetPickupVisibility();
    this.snapCameraForPhase('playing');
    this.syncDocumentState();
    this.emitHud();
    this.audio.playBark();
  }

  public resumeGame(): void {
    if (this.sim.phase !== 'paused') return;
    this.keys.clear();
    this.sim.phase = 'playing';
    this.audio.resumeBgm();
    this.syncDocumentState();
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.sim.phase !== 'playing') return;
    this.keys.clear();
    this.sim.phase = 'paused';
    this.audio.pauseBgm();
    this.syncDocumentState();
    this.emitHud();
  }

  public togglePause(): void {
    if (this.sim.phase === 'playing') this.pauseGame();
    else if (this.sim.phase === 'paused') this.resumeGame();
  }

  public returnToTitle(): void {
    this.keys.clear();
    this.sim = createInitialSimulation('title', loadBestScore(), this.difficulty);
    this.cameraYaw = 0;
    this.resetPickupVisibility();
    this.snapCameraForPhase('title');
    this.audio.startBgm('title', this.difficulty);
    this.syncDocumentState();
    this.emitHud();
  }

  public toggleMute(): boolean {
    const muted = this.audio.toggleMute();
    this.syncDocumentState();
    this.onAudioToggle?.(muted);
    return muted;
  }

  public isMuted(): boolean {
    return this.audio.isMuted();
  }

  public setVirtualMove(x: number, z: number): void {
    this.virtualMoveX = x;
    this.virtualMoveZ = z;
  }

  public setVirtualSprint(active: boolean): void {
    this.virtualSprint = active;
  }

  public setVirtualInteract(active: boolean): void {
    this.virtualInteract = active;
  }

  public triggerJump(): void {
    this.audio.unlock();
    this.jumpQueued = true;
  }

  /** Legacy name: the touch/click "bark" button now fires skill slot 1 (bark for mutt). */
  public triggerBark(): void {
    this.triggerSkill1();
  }

  public triggerSkill1(): void {
    this.audio.unlock();
    this.skill1Queued = true;
  }

  public triggerSkill2(): void {
    this.audio.unlock();
    this.skill2Queued = true;
  }

  public triggerDash(): void {
    this.audio.unlock();
    this.dashQueued = true;
  }

  public selectActiveQuest(index: number): void {
    if (index >= 0 && index < this.sim.quests.length && !this.sim.quests[index].completed) {
      this.sim.activeQuestIndex = index;
      this.emitHud();
    }
  }

  private resetPickupVisibility(): void {
    for (const p of this.sim.pickups) {
      const m = this.pickupMeshes.get(p.id);
      if (m) m.visible = !p.collected;
    }
  }

  private snapCameraForPhase(phase: GamePhase): void {
    if (phase === 'title') {
      // Frame Somchai on the right-center with Golden Temple Chedi & Orange Sun glowing ahead, leaving left sky calm for title
      this.cameraPos.set(-3.4, 2.5, 24.4);
      this.cameraLook.set(-1.1, 2.2, 8.0);
      this.camera.position.copy(this.cameraPos);
      this.camera.lookAt(this.cameraLook);
    } else {
      const p = this.sim.player;
      this.cameraPos.set(p.x, p.y + 4.3, p.z + 7.2);
      this.cameraLook.set(p.x, p.y + 1.2, p.z - 4.0);
      this.camera.position.copy(this.cameraPos);
      this.camera.lookAt(this.cameraLook);
    }
  }

  private syncDocumentState(): void {
    document.body.dataset.state = this.sim.phase;
    document.body.dataset.outcome = this.sim.outcome;
    document.body.dataset.difficulty = this.sim.difficulty;
    document.body.dataset.quests = `${this.sim.quests.filter((q) => q.completed).length}/${this.sim.quests.length}`;
    document.body.dataset.bgm = this.audio.isBgmActive() ? 'on' : 'off';
  }

  private emitHud(): void {
    this.onHudUpdate(buildHudSnapshot(this.sim, this.cameraYaw));
  }

  // --- Event Listeners (Window-scoped WASD/Arrows + Pointer Orbit/Bark + ResizeObserver) ---

  private isTypingInField(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    // Never hijack keystrokes while the player is typing their name on the Title screen!
    if (this.isTypingInField(e.target)) {
      if (code === 'Escape' && e.target instanceof HTMLElement) {
        e.target.blur();
      }
      return;
    }

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (this.sim.phase === 'title') {
      if (document.querySelector('[role="dialog"]')) {
        return;
      }
      // Ranked runs start only from the button (App gates them on wallet + bone).
      if ((code === 'Enter' || code === 'Space') && !this.gameOptions.ranked) {
        this.startGame();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.sim.phase === 'playing' || this.sim.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'KeyR' && !this.gameOptions.ranked && (this.sim.phase === 'playing' || this.sim.phase === 'paused' || this.sim.phase === 'gameover')) {
      this.startGame();
      return;
    }

    if (this.sim.phase !== 'playing') return;
    this.handleFirstGesture();

    if (!this.keys.has(code)) {
      if (code === 'Space') this.jumpQueued = true;
      if (code === 'KeyQ') this.skill1Queued = true;
      if (code === 'KeyE') this.skill2Queued = true;
      if (code === 'KeyC' || code === 'KeyV') this.dashQueued = true;
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.isDraggingCamera = false;
    this.cameraPointerId = null;
  };

  private handleVisibility = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.isDraggingCamera = false;
      this.cameraPointerId = null;
      this.audio.pauseBgm();
    } else if (this.sim.phase === 'playing' || this.sim.phase === 'title') {
      this.audio.resumeBgm();
    }
    this.syncDocumentState();
  };

  private handleFirstGesture = (): void => {
    if (this.disposed) return;
    this.audio.unlock();
    if (!this.audio.isBgmActive() && !this.audio.isMuted() && (this.sim.phase === 'title' || this.sim.phase === 'playing')) {
      this.audio.startBgm(this.sim.phase, this.difficulty);
      this.syncDocumentState();
    }
  };

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.sim.phase === 'playing') {
      e.preventDefault();
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.sim.phase !== 'playing') return;
    this.audio.unlock();
    if (e.pointerType !== 'touch') {
      if (e.button === 2) {
        this.dashQueued = true;
        return;
      }
      if (e.button !== 0) return;
    } else {
      if (this.cameraPointerId !== null || e.clientX < window.innerWidth * 0.5) return;
    }
    this.isDraggingCamera = true;
    this.cameraPointerId = e.pointerId;
    this.cameraPointerType = e.pointerType;
    this.lastPointerX = e.clientX;
    this.pointerMovedDist = 0;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDraggingCamera || this.sim.phase !== 'playing') return;
    if (this.cameraPointerId !== null && e.pointerId !== this.cameraPointerId) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    this.pointerMovedDist += Math.abs(dx);
    const sensitivity = this.cameraPointerType === 'touch' ? 0.0075 : 0.0055;
    this.cameraYaw -= dx * sensitivity;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.isDraggingCamera) return;
    if (this.cameraPointerId !== null && e.pointerId !== this.cameraPointerId) return;
    const wasTouch = this.cameraPointerType === 'touch';
    this.isDraggingCamera = false;
    this.cameraPointerId = null;
    // Quick click without drag triggers Bark!
    if (!wasTouch && this.pointerMovedDist < 8 && this.sim.phase === 'playing') {
      this.skill1Queued = true;
    }
  };

  private handlePointerCancel = (e: PointerEvent): void => {
    if (this.cameraPointerId !== null && e.pointerId === this.cameraPointerId) {
      this.isDraggingCamera = false;
      this.cameraPointerId = null;
    }
  };

  private handleResize = (): void => {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('pointerdown', this.handleFirstGesture, { passive: true });
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
    window.addEventListener('resize', this.handleResize);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerCancel);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
  }

  // --- Main Render & Simulation Loop (GPU rAF + Software-WebGL afterDraw Pacing) ---

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);
      this.visualTime += dt;

      this.updateFrame(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.frameId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private gatherInput(dt: number): InputState {
    // Optional keyboard camera orbit (J / L)
    if (this.keys.has('KeyJ')) this.cameraYaw += 1.9 * dt;
    if (this.keys.has('KeyL')) this.cameraYaw -= 1.9 * dt;

    let moveX = this.virtualMoveX;
    let moveZ = this.virtualMoveZ;

    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;

    const input: InputState = {
      moveX: Math.max(-1, Math.min(1, moveX)),
      moveZ: Math.max(-1, Math.min(1, moveZ)),
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint,
      interact: this.keys.has('KeyF') || this.virtualInteract,
      jumpHeld: this.keys.has('Space'),
      jumpJustPressed: this.jumpQueued,
      barkJustPressed: this.barkQueued,
      dashJustPressed: this.dashQueued,
      skill1JustPressed: this.skill1Queued,
      skill2JustPressed: this.skill2Queued,
      cameraYaw: this.cameraYaw,
    };

    this.jumpQueued = false;
    this.barkQueued = false;
    this.dashQueued = false;
    this.skill1Queued = false;
    this.skill2Queued = false;
    return input;
  }

  private isNearPlayer(ev: SimEvent, r = 16): boolean {
    return Math.hypot(ev.x - this.sim.player.x, ev.z - this.sim.player.z) <= r;
  }

  private spawnCone(ev: SimEvent, hex: number): void {
    const h = ev.heading ?? 0;
    for (let d = 0.8; d <= 5; d += 1.05) {
      this.spawnParticles(ev.x + Math.sin(h) * d, ev.y, ev.z + Math.cos(h) * d, 3, hex, 1.2 + d * 0.3, 1.2, 0.45, 0.6 + d * 0.12);
    }
  }

  private handleSimEvents(events: SimEvent[]): void {
    for (const ev of events) {
      const fromBot = ev.source !== undefined && ev.source !== 'player';
      if (fromBot && (ev.type === 'bark' || ev.type === 'dash')) {
        if (this.isNearPlayer(ev)) {
          if (ev.type === 'bark') this.audio.playBark();
          else this.audio.playDash();
        }
        this.spawnParticles(ev.x, ev.y, ev.z, 8, ev.type === 'bark' ? 0xfde047 : 0x38bdf8, 4.2, 1.4, 0.4, 0.5);
        continue;
      }
      switch (ev.type) {
        case 'fire_breath':
          if (this.isNearPlayer(ev)) this.audio.playDash();
          this.spawnCone(ev, 0xf97316);
          this.spawnCone(ev, 0xfde047);
          break;
        case 'frost_howl':
          if (this.isNearPlayer(ev)) this.audio.playBark();
          this.spawnParticles(ev.x, ev.y, ev.z, 22, 0x67e8f9, 6.5, 1.2, 0.6, 0.6);
          break;
        case 'mud_roll':
          if (this.isNearPlayer(ev)) this.audio.playLand();
          this.spawnParticles(ev.x, 0.2, ev.z, 16, 0x92400e, 3.2, 2.0, 0.6, 0.65);
          break;
        case 'heat_stroke':
          if (!fromBot) this.audio.playHurt(false);
          this.spawnParticles(ev.x, ev.y, ev.z, 12, 0xef4444, 2.2, 3.0, 0.7, 0.55);
          break;
        case 'skill_hit':
          this.spawnParticles(ev.x, ev.y, ev.z, 6, 0xfca5a5, 3.0, 2.0, 0.4, 0.5);
          break;
        case 'bot_down':
          if (ev.source === 'player') this.audio.playQuestComplete();
          this.spawnParticles(ev.x, ev.y, ev.z, 20, 0xfde047, 4.6, 3.6, 0.8, 0.7);
          break;
        case 'ring_shrink':
          this.audio.playGuardWarn();
          break;
        case 'jump':
          this.audio.playJump();
          this.dogScaleX = 0.84;
          this.dogScaleY = 1.2;
          this.dogScaleZ = 0.84;
          this.spawnParticles(ev.x, 0.1, ev.z, 5, 0xfdba74, 2.2, 1.8, 0.42, 0.65);
          break;
        case 'land':
          this.audio.playLand();
          this.dogScaleX = 1.22;
          this.dogScaleY = 0.78;
          this.dogScaleZ = 1.18;
          this.spawnParticles(ev.x, 0.1, ev.z, 6, 0xe7c280, 2.6, 1.2, 0.38, 0.6);
          break;
        case 'bark':
          this.audio.playBark();
          this.dogScaleX = 1.12;
          this.dogScaleY = 0.92;
          this.dogScaleZ = 1.12;
          this.spawnParticles(ev.x, ev.y, ev.z, 10, 0xfde047, 4.8, 1.6, 0.45, 0.55);
          break;
        case 'dash':
          this.audio.playDash();
          this.dogScaleX = 0.78;
          this.dogScaleY = 0.84;
          this.dogScaleZ = 1.38;
          this.spawnParticles(ev.x, ev.y, ev.z, 14, 0x38bdf8, 4.6, 1.8, 0.44, 0.65);
          break;
        case 'pickup_skewer':
          this.audio.playPickup(true);
          this.spawnParticles(ev.x, ev.y, ev.z, 14, 0xfb923c, 3.6, 3.2, 0.6, 0.7);
          break;
        case 'pickup_garland':
          this.audio.playPickup(true);
          this.spawnParticles(ev.x, ev.y, ev.z, 16, 0xfde047, 4.0, 3.6, 0.65, 0.75);
          break;
        case 'pickup_snack':
          this.audio.playPickup(false);
          this.spawnParticles(ev.x, ev.y, ev.z, 8, 0xfef08a, 3.0, 2.8, 0.5, 0.55);
          break;
        case 'tuk_tuk_honk':
          this.audio.playTukTukHonk();
          this.spawnParticles(ev.x, ev.y + 0.6, ev.z, 8, 0x60a5fa, 3.2, 2.4, 0.45, 0.6);
          break;
        case 'cat_scared':
          this.audio.playCatScared();
          this.spawnParticles(ev.x, ev.y, ev.z, 14, 0xf43f5e, 4.2, 3.0, 0.55, 0.65);
          break;
        case 'auntie_warn':
          this.audio.playAuntieWarn();
          break;
        case 'guard_warn':
          this.audio.playGuardWarn();
          this.spawnParticles(ev.x, ev.y + 0.5, ev.z, 8, 0x38bdf8, 2.8, 2.2, 0.42, 0.55);
          break;
        case 'guard_startled':
          this.audio.playPickup(false);
          this.spawnParticles(ev.x, ev.y + 0.4, ev.z, 12, 0xfde047, 3.8, 2.8, 0.48, 0.6);
          break;
        case 'player_hurt':
          this.audio.playHurt(this.difficulty === 'hard');
          this.spawnParticles(ev.x, ev.y, ev.z, 18, 0xef4444, 5.0, 3.4, 0.55, 0.75);
          break;
        case 'quest_complete':
          this.audio.playQuestComplete();
          this.spawnParticles(ev.x, ev.y, ev.z, 24, 0xfde047, 5.4, 4.8, 0.85, 0.85);
          break;
        case 'victory':
          this.audio.stopBgm();
          this.audio.playVictory();
          this.spawnParticles(ev.x, ev.y, ev.z, 32, 0xfbbf24, 6.2, 5.6, 1.1, 0.95);
          break;
        case 'defeat':
          this.audio.stopBgm();
          this.audio.playDefeat();
          break;
      }
    }
  }

  private updateFrame(dt: number): void {
    const prevPhase = this.sim.phase;
    const prevScore = this.sim.score;
    const prevHearts = this.sim.player.hearts;
    const prevQuests = this.sim.quests.filter((q) => q.completed).length;

    const input = this.gatherInput(dt);
    const events =
      this.sim.mode === 'battle' && this.sim.battle
        ? stepBattle(this.sim as BattleState, input, dt)
        : stepSimulation(this.sim, input, dt, WORLD_COLLIDERS);

    if (prevPhase === 'playing' && this.sim.phase === 'gameover') {
      this.emitGameOver();
    }

    if (events.length > 0) {
      this.handleSimEvents(events);
    }

    this.syncVisuals(dt);
    this.updateCamera(dt);
    this.updateParticles(dt);

    const nextQuests = this.sim.quests.filter((q) => q.completed).length;
    const importantChange =
      prevPhase !== this.sim.phase ||
      prevScore !== this.sim.score ||
      prevHearts !== this.sim.player.hearts ||
      prevQuests !== nextQuests ||
      events.length > 0;

    if (prevPhase !== this.sim.phase || prevQuests !== nextQuests) {
      this.syncDocumentState();
    }

    this.hudEmitAccum += dt;
    if (importantChange || this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private emitGameOver(): void {
    const sim = this.sim;
    const l = sim.loadout ?? this.gameOptions.loadout;
    const payload: GameOverPayload = {
      mode: sim.mode,
      ranked: Boolean(sim.battle?.ranked),
      score: Math.round(sim.score),
      elapsed: Math.round(sim.elapsedPlayTime * 10) / 10,
      breed: l.breed,
      power: l.power,
      items: [...l.items],
      kills: sim.battle?.kills ?? 0,
      won: sim.mode === 'battle' ? Boolean(sim.battle?.won) : false,
      seed: sim.battle?.seed ?? 0,
      placement: sim.battle?.placement ?? 0,
    };
    try {
      this.onGameOver?.(payload);
    } catch (err) {
      console.error('onGameOver handler failed', err);
    }
  }

  private syncBattleVisuals(dt: number): void {
    const battle = this.sim.mode === 'battle' ? this.sim.battle : null;
    this.ringBand.visible = Boolean(battle);
    this.ringWall.visible = Boolean(battle);
    if (battle) {
      const r = Math.max(0.05, battle.ring.radius);
      this.ringBand.position.set(battle.ring.x, 0.05, battle.ring.z);
      this.ringBand.scale.set(r, 1, r);
      this.ringWall.position.set(battle.ring.x, 0, battle.ring.z);
      this.ringWall.scale.set(r, 3, r);
      (this.ringBand.material as THREE.MeshBasicMaterial).opacity = 0.65 + Math.sin(this.visualTime * 4) * 0.2;
    }

    this.botRigs.forEach((br, idx) => {
      const bot = battle ? this.sim.bots[idx] : undefined;
      const show = Boolean(bot && bot.alive);
      br.rig.root.visible = show;
      br.hpBar.visible = show;
      if (!bot || !show) return;
      if (br.breed !== bot.breed + 1) {
        this.retintRig(br.rig, bot.loadout);
        br.breed = bot.breed + 1;
      }
      const rig = br.rig;
      rig.root.position.set(bot.x, 0, bot.z);
      rig.root.rotation.y = bot.heading;
      const stride = bot.distanceTraveled * 2.5;
      const amp = 0.6;
      rig.legs[0].rotation.x = Math.sin(stride) * amp;
      rig.legs[1].rotation.x = -Math.sin(stride) * amp;
      rig.legs[2].rotation.x = -Math.sin(stride) * amp;
      rig.legs[3].rotation.x = Math.sin(stride) * amp;
      rig.tailPivot.rotation.z = Math.sin(this.visualTime * 10 + idx) * 0.45;
      const stunned = bot.stunTimer > 0;
      rig.bodyGroup.rotation.z = stunned ? Math.sin(this.visualTime * 20) * 0.15 : 0;
      rig.bodyGroup.visible = !(bot.invulnTimer > 0.15 && Math.floor(this.visualTime * 16) % 2 === 0);
      rig.dashAura.visible = bot.dashActiveTimer > 0;
      if (bot.barkActiveTimer > 0) {
        const progress = 1 - bot.barkActiveTimer / 0.32;
        rig.barkRing.visible = true;
        rig.barkRing.scale.setScalar(1 + progress * 5.2);
        (rig.barkRing.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.85;
      } else {
        rig.barkRing.visible = false;
      }
      rig.headGroup.rotation.x = bot.barkActiveTimer > 0 ? -0.28 : 0;

      br.hpBar.position.set(bot.x, 1.75, bot.z);
      br.hpBar.quaternion.copy(this.camera.quaternion);
      br.hpFill.scale.x = Math.max(0.001, bot.hp / bot.maxHp);
      const heatHot = bot.heat > 70;
      (br.hpFill.material as THREE.MeshBasicMaterial).color.setHex(heatHot ? 0xf97316 : 0xef4444);
    });

    // Player status tells: mud shield (brown aura), stun wobble
    const p = this.sim.player;
    if (p.stunTimer > 0) {
      this.dogRig.bodyGroup.rotation.z = Math.sin(this.visualTime * 20) * 0.15;
    } else {
      this.dogRig.bodyGroup.rotation.z = 0;
    }
    if (p.mudShieldTimer > 0) {
      this.stepDustAccum += dt;
      if (this.stepDustAccum >= 0.12) {
        this.stepDustAccum = 0;
        this.spawnParticles(p.x, 0.3, p.z, 1, 0x92400e, 1.0, 0.8, 0.4, 0.45);
      }
    }

    // Solo-only actors hide in battle
    const solo = this.sim.mode !== 'battle';
    if (!solo) {
      for (const c of this.catMeshes) c.group.visible = false;
      for (const m of this.pickupMeshes.values()) m.visible = false;
    }
  }

  private syncVisuals(dt: number): void {
    const p = this.sim.player;
    const horizSpeed = Math.hypot(p.vx, p.vz);

    // Exponentially damp squash-and-stretch back to 1
    const scaleAlpha = 1 - Math.exp(-12 * dt);
    this.dogScaleX += (1 - this.dogScaleX) * scaleAlpha;
    this.dogScaleY += (1 - this.dogScaleY) * scaleAlpha;
    this.dogScaleZ += (1 - this.dogScaleZ) * scaleAlpha;

    this.dogRig.root.position.set(p.x, p.y, p.z);
    // On Title Screen, show Somchai in an adorable 3/4 hero pose facing toward the viewer
    this.dogRig.root.rotation.y = this.sim.phase === 'title' ? -0.55 : p.heading;

    // Grounded contact shadow stays flush on y=0.025 and shrinks gently while jumping
    this.dogRig.contactShadow.position.y = -p.y + 0.025;
    const shadowScale = Math.max(0.45, 1 - p.y * 0.2);
    this.dogRig.contactShadow.scale.setScalar(shadowScale);

    // Invulnerability blink feedback
    const blinkHidden = p.invulnTimer > 0 && Math.floor(this.visualTime * 16) % 2 === 0;
    this.dogRig.bodyGroup.visible = !blinkHidden;

    // Napping crouch pose vs active stride
    if (p.isNapping) {
      this.dogRig.bodyGroup.position.y = -0.22;
      this.dogRig.bodyGroup.scale.set(1.12, 0.72, 1.08);
    } else {
      const strideBob = p.grounded && horizSpeed > 0.3 ? Math.abs(Math.sin(p.distanceTraveled * 2.4)) * 0.08 : 0;
      this.dogRig.bodyGroup.position.y = strideBob;
      this.dogRig.bodyGroup.scale.set(this.dogScaleX, this.dogScaleY, this.dogScaleZ);
    }

    // Gait-synced 4-leg animation (distance-driven so Somchai never skates!)
    const stridePhase = p.distanceTraveled * 2.5;
    const strideAmp = p.grounded ? Math.min(0.75, horizSpeed * 0.09) : 0.45;
    this.dogRig.legs[0].rotation.x = Math.sin(stridePhase) * strideAmp;
    this.dogRig.legs[1].rotation.x = -Math.sin(stridePhase) * strideAmp;
    this.dogRig.legs[2].rotation.x = -Math.sin(stridePhase) * strideAmp;
    this.dogRig.legs[3].rotation.x = Math.sin(stridePhase) * strideAmp;

    // Joyful curly tail wag (faster when sprinting or on title screen!)
    const wagRate = p.isSprinting ? 18 : horizSpeed > 0.5 ? 13 : 7.5;
    this.dogRig.tailPivot.rotation.z = Math.sin(this.visualTime * wagRate) * 0.45;

    // Head panting & perked ear bounce
    this.dogRig.headGroup.rotation.x = Math.sin(this.visualTime * 4.5) * 0.05 + (p.barkActiveTimer > 0 ? -0.28 : 0);
    this.dogRig.earLeft.rotation.z = Math.sin(this.visualTime * 6 + 0.4) * 0.08;
    this.dogRig.earRight.rotation.z = -Math.sin(this.visualTime * 6) * 0.08;
    this.dogRig.mouthGarland.visible = p.carryingGarland;

    // Sprint zoomies dust puffs & Soi Dash cyan-gold trail
    if (p.isDashing) {
      this.dogRig.dashAura.visible = true;
      this.dogRig.dashAura.rotation.z = this.visualTime * 14;
      this.stepDustAccum += dt;
      if (this.stepDustAccum >= 0.04) {
        this.stepDustAccum = 0;
        this.spawnParticles(p.x, 0.35, p.z, 2, 0x38bdf8, 1.8, 1.2, 0.32, 0.55);
      }
    } else {
      this.dogRig.dashAura.visible = false;
      if (p.isSprinting && p.grounded && horizSpeed > 6) {
        this.stepDustAccum += dt;
        if (this.stepDustAccum >= 0.09) {
          this.stepDustAccum = 0;
          this.spawnParticles(p.x, 0.08, p.z, 2, 0xfdba74, 1.4, 1.0, 0.35, 0.52);
        }
      }
    }

    // Gentle drift of golden sunset dust motes
    if (this.dustMotes) {
      this.dustMotes.rotation.y = this.visualTime * 0.015;
      this.dustMotes.position.y = Math.sin(this.visualTime * 0.6) * 0.25;
    }

    // Expanding golden Bark Shockwave Ring
    if (p.barkActiveTimer > 0) {
      const progress = 1 - p.barkActiveTimer / 0.32;
      this.dogRig.barkRing.visible = true;
      const ringScale = 1 + progress * 5.2;
      this.dogRig.barkRing.scale.setScalar(ringScale);
      (this.dogRig.barkRing.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.85;
    } else {
      this.dogRig.barkRing.visible = false;
    }

    // Pickups floating spin
    for (const item of this.sim.pickups) {
      const mesh = this.pickupMeshes.get(item.id);
      if (!mesh) continue;
      mesh.visible = !item.collected;
      if (!item.collected) {
        const spin = mesh.getObjectByName('spinGroup');
        if (spin) {
          spin.rotation.y = this.visualTime * 2.2 + item.x;
          spin.position.y = Math.sin(this.visualTime * 3.2 + item.z) * 0.14;
        }
      }
    }

    // Tuk-Tuks (pool visibility tracks active difficulty count)
    this.tukTukMeshes.forEach((rig, idx) => {
      const tt = this.sim.tukTuks[idx];
      rig.group.visible = Boolean(tt);
      if (!tt) return;
      rig.group.position.set(tt.x, 0, tt.z);
      rig.group.rotation.y = tt.heading;
      for (const w of rig.wheels) {
        w.rotation.x += dt * tt.speed * 1.4;
      }
    });

    // Market Aunties (pool visibility tracks active difficulty count)
    this.auntieMeshes.forEach((rig, idx) => {
      const a = this.sim.aunties[idx];
      rig.group.visible = Boolean(a);
      if (!a) return;
      rig.group.position.set(a.x, 0, a.z);
      rig.group.rotation.y = a.heading;
      const isAlert = a.state === 'telegraph' || a.state === 'chase';
      rig.alertIcon.visible = isAlert;
      if (isAlert) {
        rig.alertIcon.rotation.y = this.visualTime * 6;
        rig.broomArm.rotation.x = Math.sin(this.visualTime * 18) * 0.65;
      } else {
        rig.broomArm.rotation.x = Math.sin(this.visualTime * 2.5) * 0.12;
      }
    });

    // 7-Soi Store Clerk / Guard (disrupts AC nap on Medium & Hard)
    this.guardMeshes.forEach((rig, idx) => {
      const g = this.sim.guards[idx];
      rig.group.visible = Boolean(g);
      if (!g) return;
      rig.group.position.set(g.x, 0, g.z);
      rig.group.rotation.y = g.heading;
      const isAlert = g.state === 'telegraph' || g.state === 'disrupt';
      rig.alertIcon.visible = isAlert;
      if (isAlert) {
        rig.alertIcon.rotation.y = this.visualTime * 7.5;
        rig.armGroup.rotation.x = Math.sin(this.visualTime * 20) * 0.78;
      } else if (g.state === 'stunned_retreat') {
        rig.armGroup.rotation.x = -0.85 + Math.sin(this.visualTime * 16) * 0.2;
      } else {
        rig.armGroup.rotation.x = Math.sin(this.visualTime * 2.2) * 0.1;
      }
    });

    // Alley Cats
    this.sim.cats.forEach((c, idx) => {
      const rig = this.catMeshes[idx];
      if (!rig) return;
      const visible = !c.chasedOff || c.fleeTimer > 0;
      rig.group.visible = visible;
      if (visible) {
        const hop = c.chasedOff ? Math.abs(Math.sin(this.visualTime * 18)) * 0.45 : Math.abs(Math.sin(this.visualTime * 4 + idx)) * 0.08;
        rig.group.position.set(c.x, hop, c.z);
        rig.group.rotation.y = c.heading;
        rig.tail.rotation.z = Math.sin(this.visualTime * 8 + idx) * 0.35;
      }
    });

    // Subtle shimmer on interactive ground rings
    const pulse = 0.6 + Math.sin(this.visualTime * 3.5) * 0.22;
    (this.acPadRing.material as THREE.MeshBasicMaterial).opacity = pulse;
    (this.shrineRing.material as THREE.MeshBasicMaterial).opacity = pulse;

    // Objective Beacon positioning above current active side quest target
    const showBeacon = this.sim.phase === 'playing' && this.sim.quests.some((q) => !q.completed);
    this.objectiveBeacon.visible = showBeacon;
    if (showBeacon) {
      const target = getActiveObjectiveTarget(this.sim);
      this.objectiveBeacon.position.set(target.x, 0, target.z);
      const arrow = this.objectiveBeacon.getObjectByName('beaconArrow');
      if (arrow) {
        arrow.rotation.y = this.visualTime * 2.4;
        arrow.position.y = 2.6 + Math.sin(this.visualTime * 4) * 0.3;
      }
    }

    this.syncBattleVisuals(dt);
  }

  private updateCamera(dt: number): void {
    if (this.sim.phase === 'title') {
      // Gentle cinematic sunset sway framing Somchai on right-center & Temple Chedi ahead
      const sway = Math.sin(this.visualTime * 0.35) * 1.1;
      _vec3A.set(-3.1 + sway, 2.45 + Math.sin(this.visualTime * 0.5) * 0.18, 24.1);
      _vec3B.set(-0.9, 2.25, 6.0);
      const damp = 1 - Math.exp(-3.5 * dt);
      this.cameraPos.lerp(_vec3A, damp);
      this.cameraLook.lerp(_vec3B, damp);
      this.camera.position.copy(this.cameraPos);
      this.camera.lookAt(this.cameraLook);
      return;
    }

    const p = this.sim.player;
    const distBack = p.isSprinting ? 7.8 : 6.9;
    const heightUp = 3.85;

    // Desired 3rd-person camera position behind current cameraYaw
    let desiredX = p.x + Math.sin(this.cameraYaw) * distBack;
    let desiredZ = p.z + Math.cos(this.cameraYaw) * distBack;
    const desiredY = p.y + heightUp;

    // Wall / shophouse pull-in check so camera never clips inside a building
    for (const box of WORLD_COLLIDERS) {
      if (
        desiredX > box.minX - 0.6 &&
        desiredX < box.maxX + 0.6 &&
        desiredZ > box.minZ - 0.6 &&
        desiredZ < box.maxZ + 0.6
      ) {
        desiredX = p.x + Math.sin(this.cameraYaw) * 3.1;
        desiredZ = p.z + Math.cos(this.cameraYaw) * 3.1;
        break;
      }
    }

    _vec3A.set(desiredX, desiredY, desiredZ);
    _vec3B.set(
      p.x - Math.sin(this.cameraYaw) * 3.2,
      p.y + 1.35,
      p.z - Math.cos(this.cameraYaw) * 3.2,
    );

    const posDamp = 1 - Math.exp(-9.5 * dt);
    const lookDamp = 1 - Math.exp(-12 * dt);
    this.cameraPos.lerp(_vec3A, posDamp);
    this.cameraLook.lerp(_vec3B, lookDamp);

    // Trauma-squared camera shake on hits/barks
    const shakeAmt = this.sim.cameraTrauma * this.sim.cameraTrauma * 0.42;
    _vec3C.set(
      (Math.random() * 2 - 1) * shakeAmt,
      (Math.random() * 2 - 1) * shakeAmt * 0.7,
      (Math.random() * 2 - 1) * shakeAmt,
    );

    this.camera.position.copy(this.cameraPos).add(_vec3C);
    this.camera.lookAt(this.cameraLook);

    // Dynamic FOV kick during Zoomies Sprint & Soi Dash
    const targetFov = p.isDashing ? 65 : p.isSprinting ? 60 : 54;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-8 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointerdown', this.handleFirstGesture);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    window.removeEventListener('resize', this.handleResize);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);

    this.resizeObserver?.disconnect();
    this.textures.dispose();
    this.audio.dispose();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
