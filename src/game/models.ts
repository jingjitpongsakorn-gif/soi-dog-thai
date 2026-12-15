import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';
import type { FoodCartSpec, ShophouseSpec } from './worldData';

export interface DogRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  tailPivot: THREE.Group;
  earLeft: THREE.Group;
  earRight: THREE.Group;
  legs: THREE.Group[]; // [FL, FR, BL, BR]
  mouthGarland: THREE.Group;
  barkRing: THREE.Mesh;
  dashAura: THREE.Mesh;
  contactShadow: THREE.Mesh;
  /** Main fur material (tinted per breed). */
  furMaterial: THREE.MeshStandardMaterial;
  /** Scarf / collar material (tinted by equipped collar). */
  collarMaterial: THREE.MeshStandardMaterial;
  /** Breed-specific silhouette details, toggled with the selected loadout. */
  breedStyleGroups: THREE.Group[];
  breedScales: THREE.Vector3[];
}

export function createContactShadow(
  shadowMap: THREE.Texture,
  radius = 0.85,
  opacity = 0.44,
): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 24);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.025;
  return mesh;
}

/**
 * Somchai — High-detail sculpted Thai Soi Dog with brushed fur PBR textures, smooth organic head,
 * cheek tufts, expressive brow ridges, Thai phakhaoma scarf + golden bell, and dash aura.
 */
export function createDogModel(textures: ProceduralTexturePack): DogRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const furWarm = new THREE.MeshStandardMaterial({
    color: 0xf5c896,
    map: textures.furMap,
    bumpMap: textures.furBump,
    bumpScale: 0.022,
    roughness: 0.78,
    metalness: 0.03,
  });
  const furBelly = new THREE.MeshStandardMaterial({
    color: 0xf8ddb5,
    bumpMap: textures.furBump,
    bumpScale: 0.015,
    roughness: 0.84,
    metalness: 0.02,
  });
  const furDark = new THREE.MeshStandardMaterial({
    color: 0x8a4b1f,
    bumpMap: textures.furBump,
    bumpScale: 0.02,
    roughness: 0.76,
    metalness: 0.04,
  });
  const innerEarMat = new THREE.MeshStandardMaterial({ color: 0xe6a88c, roughness: 0.72 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.18, metalness: 0.12 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x100a08, roughness: 0.08, metalness: 0.25 });
  const eyeHighlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5, metalness: 0.08 });
  const collarTrimMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.35, metalness: 0.35 });
  const bellMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.18, metalness: 0.9 });

  // Torso (smooth capsule + subtle dorsal saddle fur marking)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.285, 0.58, 12, 18), furWarm);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.56, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), furDark);
  saddle.scale.set(0.92, 0.42, 1.35);
  saddle.position.set(0, 0.72, -0.02);
  bodyGroup.add(saddle);

  // Fluffy cream chest ruff & belly patch
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), furBelly);
  chest.scale.set(0.96, 0.98, 1.12);
  chest.position.set(0, 0.52, 0.25);
  bodyGroup.add(chest);

  // Red Thai Temple Scarf / Collar + Gold Trim + Brass Jingle Bell
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.048, 10, 22), collarMat);
  collar.rotation.x = Math.PI / 2 - 0.35;
  collar.position.set(0, 0.67, 0.35);
  bodyGroup.add(collar);

  const collarStripe = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.015, 8, 22), collarTrimMat);
  collarStripe.rotation.x = Math.PI / 2 - 0.35;
  collarStripe.position.set(0, 0.67, 0.355);
  bodyGroup.add(collarStripe);

  const bandana = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.26, 4), collarMat);
  bandana.rotation.x = Math.PI;
  bandana.rotation.y = Math.PI / 4;
  bandana.position.set(0, 0.5, 0.46);
  bodyGroup.add(bandana);

  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), bellMat);
  bell.position.set(0, 0.55, 0.52);
  bodyGroup.add(bell);

  // Sculpted Organic Head Group (rounded cranium + cheek puffs + snout)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.78, 0.42);
  bodyGroup.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.225, 16, 14), furWarm);
  cranium.scale.set(1.02, 0.94, 1.05);
  cranium.position.set(0, 0.08, 0.04);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Cute fluffy cheek tufts & light eyebrow dots (classic Thai soi dog charm!)
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), furBelly);
    cheek.scale.set(1.1, 0.85, 0.9);
    cheek.position.set(side * 0.14, 0.01, 0.08);
    headGroup.add(cheek);

    const brow = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), furBelly);
    brow.scale.set(1.1, 0.7, 0.6);
    brow.position.set(side * 0.095, 0.195, 0.215);
    headGroup.add(brow);
  }

  const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.098, 0.14, 10, 12), furBelly);
  snout.rotation.x = Math.PI / 2;
  snout.scale.set(1.12, 0.9, 1);
  snout.position.set(0, 0.01, 0.26);
  headGroup.add(snout);

  const snoutBridge = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), furWarm);
  snoutBridge.scale.set(0.85, 0.65, 1.3);
  snoutBridge.position.set(0, 0.085, 0.21);
  headGroup.add(snoutBridge);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), noseMat);
  nose.scale.set(1.22, 0.86, 0.85);
  nose.position.set(0, 0.05, 0.415);
  headGroup.add(nose);

  // Cute pink tongue peek
  const tongue = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.032, 0.06, 6, 8),
    new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.35 }),
  );
  tongue.rotation.x = Math.PI / 2 + 0.35;
  tongue.position.set(0, -0.072, 0.33);
  headGroup.add(tongue);

  // Expressive Eyes with glossy double catchlights
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), eyeMat);
    eye.position.set(side * 0.108, 0.125, 0.215);
    headGroup.add(eye);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), eyeHighlightMat);
    glint.position.set(side * 0.108 + 0.015, 0.142, 0.252);
    headGroup.add(glint);

    const glint2 = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), eyeHighlightMat);
    glint2.position.set(side * 0.108 - 0.012, 0.112, 0.254);
    headGroup.add(glint2);
  }

  // Perked-floppy Thai Soi Dog Ears with inner lining
  const makeEar = (side: number) => {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.15, 0.23, 0.02);
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.25, 6), furDark);
    outer.position.set(0, 0.09, 0);
    outer.rotation.z = -side * 0.22;
    outer.rotation.x = 0.16;
    earPivot.add(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.17, 6), innerEarMat);
    inner.position.set(side * 0.005, 0.075, 0.04);
    inner.rotation.z = -side * 0.22;
    inner.rotation.x = 0.18;
    earPivot.add(inner);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), furDark);
    tip.scale.set(0.95, 0.72, 1.15);
    tip.position.set(side * 0.05, 0.18, 0.05);
    earPivot.add(tip);
    headGroup.add(earPivot);
    return earPivot;
  };
  const earLeft = makeEar(-1);
  const earRight = makeEar(1);

  // Optional Marigold Garland held in mouth (visible when carrying quest item)
  const mouthGarland = new THREE.Group();
  mouthGarland.position.set(0, -0.04, 0.42);
  mouthGarland.visible = false;
  const gMat1 = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42, emissive: 0x92400e, emissiveIntensity: 0.28 });
  const gMat2 = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.42, emissive: 0xa16207, emissiveIntensity: 0.28 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), i % 2 === 0 ? gMat1 : gMat2);
    petal.position.set(Math.cos(a) * 0.145, -0.06 + Math.sin(a) * 0.12, 0.05);
    mouthGarland.add(petal);
  }
  headGroup.add(mouthGarland);

  // Fluffy Curly Thai Dog Tail Pivot
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.68, -0.44);
  bodyGroup.add(tailPivot);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.16, -0.15),
    new THREE.Vector3(0, 0.35, -0.09),
    new THREE.Vector3(0, 0.37, 0.07),
  ]);
  const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 16, 0.06, 10, false), furWarm);
  tailMesh.castShadow = true;
  tailPivot.add(tailMesh);

  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), furBelly);
  tailTip.position.set(0, 0.37, 0.07);
  tailPivot.add(tailTip);

  // 4 Articulated Legs with cream sock paws
  const legOffsets: [number, number, number][] = [
    [-0.17, 0.4, 0.28], // FL
    [0.17, 0.4, 0.28],  // FR
    [-0.17, 0.4, -0.28], // BL
    [0.17, 0.4, -0.28],  // BR
  ];
  const legs: THREE.Group[] = legOffsets.map(([lx, ly, lz]) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, ly, lz);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.058, 0.35, 10), furWarm);
    upper.position.y = -0.16;
    upper.castShadow = true;
    legPivot.add(upper);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), furBelly);
    paw.scale.set(1.05, 0.65, 1.32);
    paw.position.set(0, -0.35, 0.03);
    legPivot.add(paw);

    // Three little toe pads make the paws read clearly at the game's camera distance.
    const toeGeo = new THREE.SphereGeometry(0.027, 8, 7);
    for (const toeX of [-0.036, 0, 0.036]) {
      const toe = new THREE.Mesh(toeGeo, furBelly);
      toe.scale.set(1, 0.72, 1.2);
      toe.position.set(toeX, -0.355, 0.078);
      legPivot.add(toe);
    }

    bodyGroup.add(legPivot);
    return legPivot;
  });

  // Four optional coat styles share the same rig so breed changes preserve animation.
  const breedStyleGroups = Array.from({ length: 5 }, (_, i) => {
    const group = new THREE.Group();
    group.name = `breed-style-${i}`;
    group.visible = i === 0;
    bodyGroup.add(group);
    return group;
  });

  // Spotty: the familiar soi-dog patch over one eye and a saddle patch.
  const spotMat = new THREE.MeshStandardMaterial({ color: 0x704226, roughness: 0.88 });
  const eyePatch = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 12), spotMat);
  eyePatch.scale.set(0.075, 0.11, 0.025);
  eyePatch.position.set(-0.12, 0.95, 0.636);
  breedStyleGroups[0].add(eyePatch);
  const saddleSpot = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 12), spotMat);
  saddleSpot.scale.set(0.035, 0.095, 0.14);
  saddleSpot.position.set(-0.255, 0.64, -0.12);
  breedStyleGroups[0].add(saddleSpot);

  // Wind: swept cheek and hip tufts give the runner a lean, wind-cut outline.
  const windMat = new THREE.MeshStandardMaterial({ color: 0xf3eee2, roughness: 0.76 });
  for (const side of [-1, 1]) {
    const cheekFeather = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 7), windMat);
    cheekFeather.rotation.z = -side * 0.9;
    cheekFeather.position.set(side * 0.2, 0.82, 0.73);
    breedStyleGroups[1].add(cheekFeather);

    const hipFeather = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 7), windMat);
    hipFeather.rotation.z = side * 0.78;
    hipFeather.position.set(side * 0.23, 0.64, -0.35);
    breedStyleGroups[1].add(hipFeather);
  }

  // Bangkaew: a thick cream ruff and cheek tufts make this tank breed visibly stockier.
  const bangkaewRuffMat = new THREE.MeshStandardMaterial({ color: 0xd9d7cf, roughness: 0.92, bumpMap: textures.furBump, bumpScale: 0.018 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bangkaewRuffMat);
    tuft.scale.set(0.86, 1.08, 0.8);
    tuft.position.set(Math.cos(a) * 0.25, 0.58 + Math.sin(a) * 0.19, 0.4);
    breedStyleGroups[2].add(tuft);
  }
  for (const side of [-1, 1]) {
    const cheekTuft = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), bangkaewRuffMat);
    cheekTuft.position.set(side * 0.24, 0.77, 0.52);
    breedStyleGroups[2].add(cheekTuft);
  }

  // Fire Dog: a small ember crest and a row of warm flame-shaped back tufts.
  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.42,
    emissive: 0xc2410c,
    emissiveIntensity: 0.42,
  });
  const flameTipMat = new THREE.MeshStandardMaterial({ color: 0xffcf58, roughness: 0.46, emissive: 0xb45309, emissiveIntensity: 0.24 });
  for (let i = 0; i < 5; i++) {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.28 + (i % 2) * 0.07, 7), i % 2 ? flameMat : flameTipMat);
    flame.position.set(-0.2 + i * 0.1, 0.79, 0.12 - i * 0.085);
    flame.rotation.z = (i - 2) * 0.12;
    breedStyleGroups[3].add(flame);
  }
  const foreheadFlame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 7), flameTipMat);
  foreheadFlame.position.set(0, 1.08, 0.88);
  foreheadFlame.rotation.x = -0.28;
  breedStyleGroups[3].add(foreheadFlame);

  // Golden Retriever: warm feathering, broader ears and a soft plume tail.
  const goldenMat = new THREE.MeshStandardMaterial({ color: 0xf2c36c, roughness: 0.83, bumpMap: textures.furBump, bumpScale: 0.025 });
  const goldenLight = new THREE.MeshStandardMaterial({ color: 0xffe4a3, roughness: 0.86, bumpMap: textures.furBump, bumpScale: 0.02 });
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), goldenMat);
    ear.scale.set(0.72, 1.35, 0.58);
    ear.position.set(side * 0.18, 0.93, 0.4);
    breedStyleGroups[4].add(ear);
    const feather = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 8), goldenLight);
    feather.rotation.z = side * 0.8;
    feather.position.set(side * 0.25, 0.53, -0.26);
    breedStyleGroups[4].add(feather);
  }
  for (let i = 0; i < 3; i++) {
    const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), goldenLight);
    ruff.scale.set(0.75, 1.25, 0.75);
    ruff.position.set((i - 1) * 0.12, 0.59, 0.38);
    breedStyleGroups[4].add(ruff);
  }
  const goldenTail = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), goldenMat);
  goldenTail.scale.set(0.8, 1.5, 1.7);
  goldenTail.position.set(0, 0.9, -0.48);
  breedStyleGroups[4].add(goldenTail);

  // Breed proportions are applied to the animated rig, preserving shared gait and hitboxes.
  const breedScales = [
    new THREE.Vector3(1, 1, 1),
    new THREE.Vector3(0.7, 0.72, 0.72),
    new THREE.Vector3(1.12, 1.1, 1.12),
    new THREE.Vector3(1.02, 1.03, 1.02),
    new THREE.Vector3(1.04, 1.05, 1.05),
  ];

  // Expanding golden Bark Shockwave Ring attached to dog root
  const barkRingGeo = new THREE.RingGeometry(0.65, 0.98, 32);
  barkRingGeo.rotateX(-Math.PI / 2);
  const barkRingMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const barkRing = new THREE.Mesh(barkRingGeo, barkRingMat);
  barkRing.position.y = 0.25;
  barkRing.visible = false;
  root.add(barkRing);

  // Sleek Golden-Cyan Dash Speed Aura cone (visible during Soi Dash skill!)
  const dashAuraGeo = new THREE.ConeGeometry(0.65, 1.75, 16, 1, true);
  dashAuraGeo.rotateX(Math.PI / 2);
  const dashAuraMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const dashAura = new THREE.Mesh(dashAuraGeo, dashAuraMat);
  dashAura.position.set(0, 0.56, -0.15);
  dashAura.visible = false;
  root.add(dashAura);

  const contactShadow = createContactShadow(textures.contactShadowMap, 0.84, 0.5);
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    headGroup,
    tailPivot,
    earLeft,
    earRight,
    legs,
    mouthGarland,
    barkRing,
    dashAura,
    contactShadow,
    furMaterial: furWarm,
    collarMaterial: collarMat,
    breedStyleGroups,
    breedScales,
  };
}

/**
 * Iconic Bangkok Giant Swing (Sao Chingcha / เสาชิงช้า) — High-detail lacquered teakwood landmark framing the sunset!
 */
export function createGiantSwingLandmark(textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();

  const swingRed = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.teakMap,
    bumpMap: textures.teakBump,
    bumpScale: 0.04,
    roughness: 0.36,
    metalness: 0.08,
    emissive: 0x450a0a,
    emissiveIntensity: 0.3,
  });
  const swingDarkRed = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    map: textures.teakMap,
    bumpMap: textures.teakBump,
    bumpScale: 0.035,
    roughness: 0.44,
    metalness: 0.08,
    emissive: 0x260404,
    emissiveIntensity: 0.22,
  });
  const marbleWhite = new THREE.MeshStandardMaterial({
    color: 0xfaf3eb,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.015,
    roughness: 0.46,
    metalness: 0.06,
  });
  const stoneTrim = new THREE.MeshStandardMaterial({
    color: 0xe6d8c7,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.02,
    roughness: 0.65,
    metalness: 0.04,
  });
  const goldAccent = new THREE.MeshStandardMaterial({
    color: 0xf8c33c,
    roughness: 0.2,
    metalness: 0.88,
    emissive: 0x7a4206,
    emissiveIntensity: 0.28,
  });

  // 1. Stepped White Marble Plaza Platform (ฐานหินอ่อนเสาชิงช้า)
  const stepLower = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.48, 5.8), stoneTrim);
  stepLower.position.set(0, 0.24, 0);
  stepLower.receiveShadow = true;
  group.add(stepLower);

  const stepUpper = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.46, 4.4), marbleWhite);
  stepUpper.position.set(0, 0.71, 0);
  stepUpper.castShadow = true;
  stepUpper.receiveShadow = true;
  group.add(stepUpper);

  // Decorative white lotus stone bollards at the 4 terrace corners
  const cornerCoords: [number, number][] = [
    [-6.3, 2.4],
    [6.3, 2.4],
    [-6.3, -2.4],
    [6.3, -2.4],
  ];
  for (const [cx, cz] of cornerCoords) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.15, 8), marbleWhite);
    post.position.set(cx, 0.58, cz);
    post.castShadow = true;
    group.add(post);

    const lotusCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.34, 8), goldAccent);
    lotusCap.position.set(cx, 1.3, cz);
    group.add(lotusCap);
  }

  // Helper to place a cylindrical teak pole accurately between two 3D points
  const addTeakPole = (
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    rBottom: number,
    rTop: number,
    mat: THREE.Material,
  ) => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(rTop, rBottom, len, 14);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // 2. Two Soaring Slightly Inward-Leaning Vermilion-Red Main Pillars + Paired Side Buttress Struts (เสาตะเกียบ)
  const baseHalfX = 4.65;
  const topHalfX = 3.25;
  const pillarTopY = 16.5;

  for (const side of [-1, 1]) {
    // Sculpted white marble pedestal socket around each main pillar base
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.96, 1.05, 10), marbleWhite);
    plinth.position.set(side * baseHalfX, 1.35, 0);
    plinth.castShadow = true;
    group.add(plinth);

    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.08, 8, 16), goldAccent);
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.set(side * baseHalfX, 1.88, 0);
    group.add(goldRing);

    // Main Giant Swing Teak Pillar (leaning gracefully inward)
    const mainStart = new THREE.Vector3(side * baseHalfX, 0.9, 0);
    const mainEnd = new THREE.Vector3(side * topHalfX, pillarTopY, 0);
    addTeakPole(mainStart, mainEnd, 0.44, 0.28, swingRed);

    // Paired A-frame Side Buttress Struts (เสาตะเกียบ) bracing front (+Z) and back (-Z)
    for (const zSide of [-1, 1]) {
      const strutBase = new THREE.Vector3(side * (baseHalfX + 0.15), 0.9, zSide * 1.72);
      const strutTop = new THREE.Vector3(side * (baseHalfX - 0.88), 10.6, zSide * 0.26);
      addTeakPole(strutBase, strutTop, 0.22, 0.15, swingDarkRed);

      // Small stone collar at each buttress foot
      const strutFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.55, 8), marbleWhite);
      strutFoot.position.set(strutBase.x, 1.15, strutBase.z);
      group.add(strutFoot);
    }

    // Horizontal Cross-Ties binding the buttress struts & main pillar (iconic ladder rungs)
    const tieHeights = [3.6, 6.4, 9.2];
    for (const ty of tieHeights) {
      const t = (ty - 0.9) / (10.6 - 0.9);
      const tx = side * (baseHalfX + 0.15 - t * 1.03);
      const halfSpanZ = 1.72 - t * (1.72 - 0.26);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, halfSpanZ * 2 + 0.28), swingRed);
      tie.position.set(tx, ty, 0);
      tie.castShadow = true;
      group.add(tie);
    }
  }

  // 3. Monumental Carved Double Crossbeam & Thai Lattice Crown (ขื่อคู่และกระจังไม้แกะสลัก)
  // Lower horizontal crossbeam
  const lowerBeam = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.62, 0.72), swingRed);
  lowerBeam.position.set(0, 14.3, 0);
  lowerBeam.castShadow = true;
  group.add(lowerBeam);

  // Gold lower molding trim
  const lowerTrim = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.14, 0.78), goldAccent);
  lowerTrim.position.set(0, 13.95, 0);
  group.add(lowerTrim);

  // Upper projecting crossbeam (wider, with upturned traditional eaves tips)
  const upperBeam = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.74, 0.88), swingRed);
  upperBeam.position.set(0, 16.05, 0);
  upperBeam.castShadow = true;
  group.add(upperBeam);

  const upperTrim = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.16, 0.94), goldAccent);
  upperTrim.position.set(0, 16.46, 0);
  group.add(upperTrim);

  // Upturned sculpted Thai wing tips (หางหงส์) at both ends of the crossbeams
  for (const side of [-1, 1]) {
    const upperTip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.35, 4), swingRed);
    upperTip.position.set(side * 5.9, 16.55, 0);
    upperTip.rotation.z = -side * 0.68;
    group.add(upperTip);

    const upperTipGold = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.75, 4), goldAccent);
    upperTipGold.position.set(side * 6.28, 17.02, 0);
    upperTipGold.rotation.z = -side * 0.55;
    group.add(upperTipGold);

    const lowerTip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.95, 4), swingDarkRed);
    lowerTip.position.set(side * 5.0, 14.55, 0);
    lowerTip.rotation.z = -side * 0.75;
    group.add(lowerTip);
  }

  // Intricate Carved Lattice Balusters (ลูกกรงกระจัง) between lower & upper crossbeams
  for (let i = -5; i <= 5; i++) {
    const bx = i * 0.78;
    const isCenter = i === 0;
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(isCenter ? 0.44 : 0.22, 1.35, 0.34),
      i % 2 === 0 ? goldAccent : swingDarkRed,
    );
    bar.position.set(bx, 15.18, 0);
    group.add(bar);
  }

  // Ornate Central Carved Gable Crest (กระจังยอดกลาง) crowning the top beam
  const crownBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.42, 0.52), swingRed);
  crownBase.position.set(0, 16.7, 0);
  group.add(crownBase);

  const crownMid = new THREE.Mesh(new THREE.ConeGeometry(2.35, 1.75, 4), swingRed);
  crownMid.rotation.y = Math.PI / 4;
  crownMid.scale.set(1.25, 1, 0.26);
  crownMid.position.set(0, 17.65, 0);
  group.add(crownMid);

  const crownGoldSpire = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.85, 6), goldAccent);
  crownGoldSpire.position.set(0, 18.6, 0);
  group.add(crownGoldSpire);

  // Flanking flame-like carved Kanok teeth along the top beam ridge
  for (const kx of [-4.2, -3.2, -2.2, 2.2, 3.2, 4.2]) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.85, 4), goldAccent);
    tooth.position.set(kx, 16.95, 0);
    group.add(tooth);
  }

  // Ceremonial Brass Swing Hanging Hooks & carved gold corner brackets (ท้าวแขน)
  for (const hx of [-1.45, 1.45]) {
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 10, 16), goldAccent);
    hook.position.set(hx, 13.75, 0);
    group.add(hook);
  }
  for (const side of [-1, 1]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.45, 0.34), goldAccent);
    bracket.position.set(side * 2.9, 13.35, 0);
    bracket.rotation.z = side * 0.62;
    group.add(bracket);
  }

  // Ornamental Thai Golden Offering Urns flanking the marble plaza steps
  for (const ux of [-2.4, 2.4]) {
    const urn = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.55, 10), goldAccent);
    urn.position.set(ux, 1.2, 1.85);
    group.add(urn);
  }

  return group;
}

/**
 * Thai Shophouse (ตึกแถว) — High-detail weathered stucco, folding steel shop gate, corrugated awning ribs,
 * louvered wooden shutters, wrought-iron balcony railing, AC condenser grille & rooftop water tank.
 */
export function createShophouse(spec: ShophouseSpec, textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  group.position.set(spec.x, 0, spec.z);
  group.rotation.y = spec.rotationY;

  const wallMat = new THREE.MeshStandardMaterial({
    color: spec.wallColor,
    map: textures.stuccoMap,
    roughness: 0.86,
    metalness: 0.02,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.055,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xfff3e0, roughness: 0.72, metalness: 0.04 });
  const awningMat = new THREE.MeshStandardMaterial({ color: spec.awningColor, roughness: 0.38, metalness: 0.42 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.65, metalness: 0.05 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.4, metalness: 0.75 });
  const warmWindowMat = new THREE.MeshStandardMaterial({
    color: 0xffd584,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.92,
    roughness: 0.16,
    metalness: 0.1,
  });
  const acMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.48, metalness: 0.35 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.22, metalness: 0.85 });

  // Main building volume (local +Z is street-facing front)
  const body = new THREE.Mesh(new THREE.BoxGeometry(spec.width, spec.height, spec.depth), wallMat);
  body.position.y = spec.height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Decorative architectural pilasters on front corners
  for (const side of [-1, 1]) {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.32, spec.height, 0.18), trimMat);
    pilaster.position.set(side * (spec.width / 2 - 0.12), spec.height / 2, spec.depth / 2 + 0.04);
    group.add(pilaster);
  }

  // Roofline cornice parapet + mid-story belt molding
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(spec.width + 0.34, 0.56, spec.depth + 0.34), trimMat);
  parapet.position.y = spec.height + 0.26;
  group.add(parapet);

  const midLedge = new THREE.Mesh(new THREE.BoxGeometry(spec.width + 0.16, 0.22, spec.depth + 0.16), trimMat);
  midLedge.position.y = 3.85;
  group.add(midLedge);

  // Iconic Bangkok Stainless Rooftop Water Tank
  const waterTank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.15, 12), tankMat);
  waterTank.position.set(-spec.width * 0.26, spec.height + 1.05, -spec.depth * 0.15);
  group.add(waterTank);

  // Ground-floor warm shop interior doorway glow + metal folding gate ribs
  const storefront = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.68, 2.65, 0.16), warmWindowMat);
  storefront.position.set(0, 1.35, spec.depth / 2 + 0.02);
  group.add(storefront);

  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.74, 2.8, 0.1), ironMat);
  doorFrame.position.set(0, 1.4, spec.depth / 2);
  group.add(doorFrame);

  // Side steel accordion gate bars
  for (const side of [-1, 1]) {
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 2.62, 0.18), ironMat);
    gate.position.set(side * (spec.width * 0.31), 1.34, spec.depth / 2 + 0.06);
    group.add(gate);
  }

  // Slanted corrugated metal street awning + valance skirt & support struts
  const awning = new THREE.Mesh(new THREE.BoxGeometry(spec.width + 0.24, 0.15, 2.05), awningMat);
  awning.position.set(0, 3.06, spec.depth / 2 + 0.88);
  awning.rotation.x = 0.26;
  awning.castShadow = true;
  group.add(awning);

  const awningValance = new THREE.Mesh(new THREE.BoxGeometry(spec.width + 0.24, 0.24, 0.06), trimMat);
  awningValance.position.set(0, 2.74, spec.depth / 2 + 1.88);
  group.add(awningValance);

  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.4, 6), ironMat);
    strut.position.set(side * (spec.width * 0.44), 2.55, spec.depth / 2 + 0.65);
    strut.rotation.x = 0.85;
    group.add(strut);
  }

  // Second floor Thai wooden windows with louvered shutter frames & mullions
  for (const wx of [-spec.width * 0.24, spec.width * 0.24]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.72, 0.14), warmWindowMat);
    win.position.set(wx, 5.3, spec.depth / 2 + 0.03);
    group.add(win);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.94, 0.08), shutterMat);
    frame.position.set(wx, 5.3, spec.depth / 2 + 0.01);
    group.add(frame);

    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.74, 0.18), shutterMat);
    mullionV.position.set(wx, 5.3, spec.depth / 2 + 0.04);
    group.add(mullionV);

    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.08, 0.18), shutterMat);
    mullionH.position.set(wx, 5.35, spec.depth / 2 + 0.04);
    group.add(mullionH);

    // Open wooden shutters flanking each window
    for (const sSide of [-1, 1]) {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.76, 0.1), shutterMat);
      shutter.position.set(wx + sSide * 0.98, 5.3, spec.depth / 2 + 0.08);
      group.add(shutter);
    }
  }

  // Balcony ledge + wrought-iron railing + AC condenser with circular fan grille
  const balcony = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.86, 0.22, 0.82), trimMat);
  balcony.position.set(0, 4.12, spec.depth / 2 + 0.38);
  group.add(balcony);

  const railTop = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.84, 0.06, 0.06), ironMat);
  railTop.position.set(0, 4.82, spec.depth / 2 + 0.74);
  group.add(railTop);

  for (let r = -3; r <= 3; r++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.7, 0.05), ironMat);
    post.position.set(r * (spec.width * 0.12), 4.48, spec.depth / 2 + 0.74);
    group.add(post);
  }

  const acBox = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.64, 0.44), acMat);
  acBox.position.set(spec.width * 0.34, 4.54, spec.depth / 2 + 0.38);
  group.add(acBox);

  const acFan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 12), ironMat);
  acFan.rotation.x = Math.PI / 2;
  acFan.position.set(spec.width * 0.3, 4.54, spec.depth / 2 + 0.6);
  group.add(acFan);

  // High-DPI Glowing Thai Street Signboard
  const signTex = textures.createSignTexture(spec.signText, spec.signSubtext, spec.signBg, spec.signFg);
  const signMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: signTex,
    emissive: 0xffe0a6,
    emissiveMap: signTex,
    emissiveIntensity: 0.6,
    roughness: 0.26,
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.76, 1.28, 0.24), signMat);
  sign.position.set(0, 3.68, spec.depth / 2 + 0.24);
  group.add(sign);

  return group;
}

/**
 * 7-Soi Convenience Store with glowing tri-stripe canopy, visible bright interior & cool blue AC nap pad!
 */
export function createSevenSoiStore(
  x: number,
  z: number,
  width: number,
  depth: number,
  height: number,
  textures: ProceduralTexturePack,
): { group: THREE.Group; acPadRing: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf6efe7,
    map: textures.stuccoMap,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.02,
    roughness: 0.58,
    metalness: 0.06,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xc2f5ff,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.72,
    roughness: 0.1,
    metalness: 0.24,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.72 });
  const matGreen = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
  body.position.y = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Rooftop AC chiller units
  const roofUnitMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.45, metalness: 0.38 });
  for (const uz of [-1.8, 1.6]) {
    const unit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 1.6), roofUnitMat);
    unit.position.set(0, height + 0.38, uz);
    group.add(unit);
  }

  // Bright sliding glass doors facing +X (toward main soi)
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.85, depth * 0.76), glassMat);
  glass.position.set(width / 2 + 0.02, 1.46, 0);
  group.add(glass);

  // Horizontal & vertical aluminum door frame mullions + push bars
  for (const dz of [-2.2, -1.0, 1.0, 2.2]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, 0.1), frameMat);
    mullion.position.set(width / 2 + 0.05, 1.46, dz);
    group.add(mullion);
  }
  const transom = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, depth * 0.78), frameMat);
  transom.position.set(width / 2 + 0.06, 2.38, 0);
  group.add(transom);

  // Welcome rubber mat right outside the sliding doors
  const doorMat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 2.3), matGreen);
  doorMat.position.set(width / 2 + 0.75, 0.02, 0);
  group.add(doorMat);

  // Iconic tri-stripe 7-Soi glowing canopy
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sevenCanopyMap,
    emissive: 0xffffff,
    emissiveMap: textures.sevenCanopyMap,
    emissiveIntensity: 0.7,
    roughness: 0.22,
  });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.4, depth + 0.45), canopyMat);
  canopy.position.set(width / 2 + 0.44, 3.68, 0);
  group.add(canopy);

  // Cool glowing AC Nap Breeze Pad outside the automatic doors
  const padGeo = new THREE.RingGeometry(1.15, 1.78, 36);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const acPadRing = new THREE.Mesh(padGeo, padMat);
  acPadRing.position.set(width / 2 + 1.8, 0.04, 0);
  group.add(acPadRing);

  return { group, acPadRing };
}

/**
 * Thai Moo Ping Street Food Pushcart (รถเข็นหมูปิ้ง) with sizzling skewers on grill & warm hanging bulb!
 */
export function createFoodCart(spec: FoodCartSpec, textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  group.position.set(spec.x, 0, spec.z);
  group.rotation.y = spec.rotationY;

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e2e6, roughness: 0.22, metalness: 0.85 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.55, metalness: 0.65 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.72, metalness: 0.05 });
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 1.75,
    roughness: 0.55,
  });
  const porkMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.35, metalness: 0.08 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xfff7ed,
    transparent: true,
    opacity: 0.38,
    roughness: 0.08,
    metalness: 0.14,
  });
  const umbrellaMat = new THREE.MeshStandardMaterial({ color: spec.umbrellaColor, roughness: 0.52, metalness: 0.04 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.82, metalness: 0.1 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff7cc,
    emissive: 0xfbbf24,
    emissiveIntensity: 2.2,
  });

  // Main cart counter + stainless rim
  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.86, 1.12), steelMat);
  counter.position.y = 0.86;
  counter.castShadow = true;
  group.add(counter);

  // Wooden front skirt with High-DPI Thai street food sign
  const signTex = textures.createSignTexture(spec.label, 'MOO PING GRILL', '#7c2d12', '#fef08a');
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: signTex, roughness: 0.4 });
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.64, 0.08), skirtMat);
  skirt.position.set(0, 0.86, 0.57);
  group.add(skirt);

  // Glowing charcoal grill tray + iron grate + sizzling Moo Ping skewers
  const grill = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.16, 0.7), emberMat);
  grill.position.set(-0.36, 1.33, 0);
  group.add(grill);

  for (let i = -2; i <= 2; i++) {
    const skewer = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.44), porkMat);
    skewer.position.set(-0.36 + i * 0.16, 1.45, 0);
    group.add(skewer);
  }

  // Glass display case on right side with stainless corner frame
  const glassCase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.6, 0.74), glassMat);
  glassCase.position.set(0.44, 1.58, 0);
  group.add(glassCase);

  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.56), porkMat);
  tray.position.set(0.44, 1.38, 0);
  group.add(tray);

  // Two cart wheels with metallic hubs
  for (const wx of [-0.66, 0.66]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 18), wheelMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(wx, 0.36, 0.54);
    group.add(wheel);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 12), steelMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(wx, 0.36, 0.54);
    group.add(hub);
  }

  // Pushbar handle
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.05, 8), darkIronMat);
  handleBar.rotation.x = Math.PI / 2;
  handleBar.position.set(1.06, 1.18, 0);
  group.add(handleBar);

  // Tall market umbrella pole + multi-faceted canopy + warm hanging street-vendor bulb!
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 2.85, 10), woodMat);
  pole.position.set(0, 1.42, -0.35);
  group.add(pole);

  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.82, 0.58, 12), umbrellaMat);
  canopy.position.set(0, 2.88, -0.35);
  canopy.castShadow = true;
  group.add(canopy);

  const lampCord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.45, 6), darkIronMat);
  lampCord.position.set(0.15, 2.48, 0.15);
  group.add(lampCord);

  const vendorBulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), bulbMat);
  vendorBulb.position.set(0.15, 2.24, 0.15);
  group.add(vendorBulb);

  return group;
}

/**
 * Thai Spirit House (ศาลพระภูมิ) — Golden miniature shrine on pedestal with red offerings
 */
export function createSpiritHouse(x: number, z: number): { group: THREE.Group; shrineRing: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.25,
    metalness: 0.78,
    emissive: 0x78350f,
    emissiveIntensity: 0.25,
  });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xf3e5d0, roughness: 0.72, metalness: 0.05 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.15 });

  // Pedestal placed slightly to +X so dog stands comfortably at (x, z)
  const shrineOffset = 2.1;

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 0.4, 8), stoneMat);
  base.position.set(shrineOffset, 0.2, 0);
  group.add(base);

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.5, 10), stoneMat);
  pillar.position.set(shrineOffset, 1.15, 0);
  pillar.castShadow = true;
  group.add(pillar);

  const platform = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 1.5), goldMat);
  platform.position.set(shrineOffset, 1.95, 0);
  group.add(platform);

  const house = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.9, 0.95), redMat);
  house.position.set(shrineOffset, 2.48, 0);
  group.add(house);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.95, 4), goldMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(shrineOffset, 3.35, 0);
  roof.castShadow = true;
  group.add(roof);

  // Iconic Red Soda offering bottles on the terrace!
  for (const oz of [-0.35, 0.35]) {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.26, 8), redMat);
    bottle.position.set(shrineOffset - 0.56, 2.16, oz);
    group.add(bottle);
  }

  // Delivery zone glow ring in front of Spirit House
  const ringGeo = new THREE.RingGeometry(1.1, 1.65, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shrineRing = new THREE.Mesh(ringGeo, ringMat);
  shrineRing.position.set(0, 0.04, 0);
  group.add(shrineRing);

  return { group, shrineRing };
}

/**
 * Classic 3-Wheeled Thai Tuk-Tuk (ตุ๊กตุ๊ก) — Glossy blue lacquer, chrome trim, tinted windshield, taillights & hubs
 */
export function createTukTuk(shadowMap: THREE.Texture): { group: THREE.Group; wheels: THREE.Mesh[] } {
  const group = new THREE.Group();

  const bluePaint = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.18, metalness: 0.52 });
  const goldTrim = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.55, metalness: 0.12 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.12, metalness: 0.94 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.88, metalness: 0.05 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.6, metalness: 0.06 });
  const windshieldMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    transparent: true,
    opacity: 0.45,
    roughness: 0.08,
    metalness: 0.25,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 2.0,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xf87171,
    emissive: 0xdc2626,
    emissiveIntensity: 1.6,
  });

  // Lower chassis & front nose fairing (local +Z is forward)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.72, 2.62), bluePaint);
  chassis.position.set(0, 0.78, -0.1);
  chassis.castShadow = true;
  group.add(chassis);

  // Gold side pinstripe moldings
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 2.58), goldTrim);
    stripe.position.set(side * 0.79, 0.88, -0.1);
    group.add(stripe);
  }

  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.85, 14), bluePaint);
  nose.position.set(0, 0.84, 1.25);
  group.add(nose);

  // Curved chrome windshield frame + tinted glass
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.68, 0.06), windshieldMat);
  windshield.position.set(0, 1.56, 1.15);
  windshield.rotation.x = -0.18;
  group.add(windshield);

  const windshieldTop = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 0.1), chromeMat);
  windshieldTop.position.set(0, 1.9, 1.09);
  group.add(windshieldTop);

  // Gold Thai front & rear bumpers
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.18, 0.22), goldTrim);
  bumper.position.set(0, 0.48, 1.62);
  group.add(bumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 0.18), chromeMat);
  rearBumper.position.set(0, 0.48, -1.44);
  group.add(rearBumper);

  // Glowing round chrome-bezel headlights & red rear taillights
  for (const hx of [-0.38, 0.38]) {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 12), chromeMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(hx, 0.92, 1.6);
    group.add(bezel);

    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), headlightMat);
    lamp.position.set(hx, 0.92, 1.66);
    group.add(lamp);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.08), tailLightMat);
    tail.position.set(hx * 1.45, 0.84, -1.42);
    group.add(tail);
  }

  // Passenger bench seat + backrest cushion
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.42, 0.8), seatMat);
  seat.position.set(0, 1.22, -0.68);
  group.add(seat);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.45, 0.18), seatMat);
  backrest.position.set(0, 1.56, -1.04);
  group.add(backrest);

  // 4 Chrome Canopy Pillars + Curved Roof + Striped Trim
  const pillarCoords: [number, number][] = [
    [-0.68, 0.72],
    [0.68, 0.72],
    [-0.68, -1.15],
    [0.68, -1.15],
  ];
  for (const [px, pz] of pillarCoords) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.15, 8), chromeMat);
    p.position.set(px, 1.68, pz);
    group.add(p);
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.18, 2.38), roofMat);
  roof.position.set(0, 2.28, -0.2);
  roof.castShadow = true;
  group.add(roof);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 0.56), goldTrim);
  roofCap.position.set(0, 2.42, 0.75);
  group.add(roofCap);

  // 3 Wheels with gleaming chrome hubcaps
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.22, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.24, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const wheels: THREE.Mesh[] = [];
  const wheelPositions: [number, number, number][] = [
    [0, 0.36, 1.35],
    [-0.82, 0.36, -0.82],
    [0.82, 0.36, -0.82],
  ];
  for (const [wx, wy, wz] of wheelPositions) {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, wy, wz);
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    w.add(hub);
    group.add(w);
    wheels.push(w);
  }

  const shadow = createContactShadow(shadowMap, 1.88, 0.54);
  group.add(shadow);

  return { group, wheels };
}

/**
 * Thai Market Auntie with conical woven hat & broom (Patrol -> Telegraph -> Chase NPC)
 */
export function createAuntieModel(shadowMap: THREE.Texture): {
  group: THREE.Group;
  broomArm: THREE.Group;
  alertIcon: THREE.Mesh;
} {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd8a179, roughness: 0.72 });
  const blouseMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.78 });
  const apronMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.68 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xe7c280, roughness: 0.85 });
  const broomWood = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
  const broomStraw = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.9 });

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.85, 10), apronMat);
  skirt.position.y = 0.48;
  skirt.castShadow = true;
  group.add(skirt);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.62, 10), blouseMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), skinMat);
  head.position.y = 1.66;
  group.add(head);

  // Iconic Thai conical bamboo market hat (Ngob)
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.26, 12), hatMat);
  hat.position.y = 1.88;
  hat.castShadow = true;
  group.add(hat);

  // Animated Broom Arm
  const broomArm = new THREE.Group();
  broomArm.position.set(0.32, 1.32, 0.08);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 6), broomWood);
  handle.position.set(0, -0.2, 0.45);
  handle.rotation.x = 1.05;
  broomArm.add(handle);

  const bristles = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.38, 8), broomStraw);
  bristles.position.set(0, -0.6, 1.05);
  bristles.rotation.x = 1.05;
  broomArm.add(bristles);
  group.add(broomArm);

  // Overhead Exclamation Telegraph Cone (visible during telegraph/chase)
  const alertIcon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  alertIcon.position.y = 2.45;
  alertIcon.visible = false;
  group.add(alertIcon);

  group.add(createContactShadow(shadowMap, 0.62, 0.42));

  return { group, broomArm, alertIcon };
}

/**
 * 7-Soi Convenience Store Clerk / Guard (AC-nap quest disruptor on Medium & Hard)
 */
export function createGuardModel(shadowMap: THREE.Texture): {
  group: THREE.Group;
  armGroup: THREE.Group;
  alertIcon: THREE.Mesh;
} {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a27c, roughness: 0.72 });
  const trousersMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 });
  const vestGreenMat = new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.65 });
  const stripeOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
  const stripeRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.7 });
  const signMat = new THREE.MeshStandardMaterial({ color: 0xfef2f2, roughness: 0.5 });

  // Navy trousers / legs
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.84, 10), trousersMat);
  legs.position.y = 0.44;
  legs.castShadow = true;
  group.add(legs);

  // 7-Soi green uniform vest
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.26, 0.66, 10), vestGreenMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  group.add(torso);

  // Signature horizontal orange & red convenience-store uniform stripes
  const orangeBand = new THREE.Mesh(new THREE.CylinderGeometry(0.278, 0.275, 0.11, 10), stripeOrangeMat);
  orangeBand.position.y = 1.28;
  group.add(orangeBand);

  const redBand = new THREE.Mesh(new THREE.CylinderGeometry(0.274, 0.272, 0.08, 10), stripeRedMat);
  redBand.position.y = 1.17;
  group.add(redBand);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), skinMat);
  head.position.y = 1.68;
  group.add(head);

  // Green 7-Soi store cap + visor brim facing local +Z
  const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.14, 12), capMat);
  capCrown.position.y = 1.84;
  capCrown.castShadow = true;
  group.add(capCrown);

  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.24), stripeOrangeMat);
  capBrim.position.set(0, 1.79, 0.2);
  group.add(capBrim);

  // Animated shooing arm holding a red/white rolled newspaper / shooing sign
  const armGroup = new THREE.Group();
  armGroup.position.set(0.33, 1.34, 0.08);

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.42, 8), vestGreenMat);
  sleeve.position.set(0, -0.1, 0.16);
  sleeve.rotation.x = 1.15;
  armGroup.add(sleeve);

  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.85, 8), signMat);
  stick.position.set(0, -0.15, 0.56);
  stick.rotation.x = 1.05;
  armGroup.add(stick);

  const signPaddle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.05), stripeRedMat);
  signPaddle.position.set(0, 0.04, 0.88);
  signPaddle.rotation.x = -0.35;
  armGroup.add(signPaddle);

  const signBorder = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.06), signMat);
  signBorder.position.set(0, 0.04, 0.89);
  signBorder.rotation.x = -0.35;
  armGroup.add(signBorder);

  group.add(armGroup);

  // Overhead alert telegraph icon (visible during telegraph / disrupt)
  const alertIcon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.23, 0),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  alertIcon.position.y = 2.46;
  alertIcon.visible = false;
  group.add(alertIcon);

  group.add(createContactShadow(shadowMap, 0.62, 0.42));

  return { group, armGroup, alertIcon };
}

/**
 * Thai Soi Alley Cat (Distinct colors per archetype)
 */
export function createAlleyCatModel(
  archetype: 'dasher' | 'orbiter' | 'flanker',
  shadowMap: THREE.Texture,
): { group: THREE.Group; tail: THREE.Mesh } {
  const group = new THREE.Group();
  const coatColor = archetype === 'dasher' ? 0xea580c : archetype === 'orbiter' ? 0x262626 : 0xe7d6c1;
  const accentColor = archetype === 'flanker' ? 0x451a03 : 0xfef3c7;

  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.72, metalness: 0.04 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.75 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xa3e635 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.34, 6, 10), coatMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.32, 0);
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), coatMat);
  head.position.set(0, 0.45, 0.25);
  group.add(head);

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), accentMat);
  muzzle.position.set(0, 0.41, 0.39);
  group.add(muzzle);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.14, 4), accentMat);
    ear.position.set(side * 0.1, 0.62, 0.24);
    group.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMat);
    eye.position.set(side * 0.07, 0.47, 0.4);
    group.add(eye);
  }

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.45, 6), accentMat);
  tail.position.set(0, 0.54, -0.26);
  tail.rotation.x = -0.45;
  group.add(tail);

  group.add(createContactShadow(shadowMap, 0.45, 0.38));

  return { group, tail };
}

/**
 * Tropical Palm Tree (Multi-part curved trunk + 6 arched palm fronds)
 */
export function createPalmTree(scale = 1): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5338, roughness: 0.9, metalness: 0.02 });
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x2d6a36,
    roughness: 0.62,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.35, 2.2, 0.15),
    new THREE.Vector3(0.75, 4.6, 0.3),
    new THREE.Vector3(0.55, 6.8, 0.2),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.24, 7, false), trunkMat);
  trunk.castShadow = true;
  group.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(0.55, 6.8, 0.2);
  group.add(crown);

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.75, 3.1, 4), frondMat);
    frond.scale.set(0.45, 1, 0.15);
    frond.rotation.z = Math.PI / 2 - 0.38;
    const pivot = new THREE.Group();
    pivot.rotation.y = angle;
    frond.position.set(1.4, -0.2, 0);
    pivot.add(frond);
    crown.add(pivot);
  }

  group.scale.setScalar(scale);
  return group;
}

/**
 * Thai Soi Utility Pole & Warm Sunset Street Lantern
 */
export function createStreetLamp(x: number, z: number, facingX: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.88 });
  const armMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.45, metalness: 0.65 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffedd5,
    emissive: 0xfb923c,
    emissiveIntensity: 2.0,
  });

  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.4, 0.24), concreteMat);
  pole.position.y = 3.2;
  group.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.1), armMat);
  arm.position.set(facingX * 0.65, 6.1, 0);
  group.add(arm);

  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bulbMat);
  lantern.position.set(facingX * 1.25, 5.95, 0);
  group.add(lantern);

  return group;
}

/**
 * Collectible Pickups (Moo Ping Skewer, Temple Marigold Garland, Golden Fishball)
 */
export function createPickupModel(
  kind: 'moo_ping' | 'garland' | 'fishball',
  shadowMap: THREE.Texture,
): THREE.Group {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  inner.name = 'spinGroup';
  group.add(inner);

  if (kind === 'moo_ping') {
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 1.05, 6),
      new THREE.MeshStandardMaterial({ color: 0xe7c280, roughness: 0.7 }),
    );
    stick.rotation.z = 0.45;
    inner.add(stick);

    const porkMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      emissive: 0x9a3412,
      emissiveIntensity: 0.45,
      roughness: 0.32,
      metalness: 0.1,
    });
    for (let i = -1; i <= 1; i++) {
      const piece = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.18), porkMat);
      piece.position.set(-i * 0.11, i * 0.22 + 0.1, 0);
      piece.rotation.z = 0.45;
      inner.add(piece);
    }

    // Glowing halo ring beneath skewer so player spots it from down the soi
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.68, 20),
      new THREE.MeshBasicMaterial({ color: 0xfb923c, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.38;
    group.add(halo);
  } else if (kind === 'garland') {
    const m1 = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.6,
      roughness: 0.35,
    });
    const m2 = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xca8a04,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), i % 2 === 0 ? m1 : m2);
      flower.position.set(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0);
      inner.add(flower);
    }
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.85, 22),
      new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.78 }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.48;
    group.add(halo);
  } else {
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xeab308,
      emissiveIntensity: 0.45,
      roughness: 0.28,
    });
    for (let i = -1; i <= 1; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), ballMat);
      b.position.set(0, i * 0.22, 0);
      inner.add(b);
    }
  }

  const shadow = createContactShadow(shadowMap, 0.52, 0.36);
  shadow.position.y = -0.4;
  group.add(shadow);

  return group;
}
