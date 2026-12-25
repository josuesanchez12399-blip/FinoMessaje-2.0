import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { KartEventPayload, KartPosPayload } from '../types';
import {
  playBoostSound,
  playCountdownBeep,
  playGameLoseSound,
  playGameWinSound,
  playItemPickupSound,
  playLapChime,
  playSpinOutSound,
} from '../utils/gameAudio';
import { useLandscapeLock } from '../utils/useLandscapeLock';

export type KartItemKind = 'none' | 'turbo' | 'banana' | 'emp';

interface KartRace3DProps {
  myName: string;
  rivalName: string;
  isHost: boolean;
  isSolo: boolean;
  remotePosRef?: React.MutableRefObject<KartPosPayload | null>;
  remoteEventsRef?: React.MutableRefObject<KartEventPayload[]>;
  onSendPos?: (pos: KartPosPayload) => void;
  onSendEvent?: (ev: KartEventPayload) => void;
  onRaceFinish?: (myTimeMs: number, won: boolean) => void;
  onExit: () => void;
}

interface KartMeshRefs {
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Mesh[];
  frontPivots: THREE.Group[];
  flame: THREE.Mesh;
}

interface HazardObj {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  owner: 'me' | 'rival';
  activeAt: number;
}

const TOTAL_LAPS = 3;
const TRACK_HALF_WIDTH = 8.4;
const OFFROAD_LIMIT = 12.2;
const SAMPLES = 240;

function createAsphaltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#333842';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle asphalt grain
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 40 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Painted red-white curbs along outer edges
  const curbW = 22;
  const stripeH = 32;
  for (let y = 0; y < 256; y += stripeH) {
    const isRed = (y / stripeH) % 2 === 0;
    ctx.fillStyle = isRed ? '#e03131' : '#f1f3f5';
    ctx.fillRect(0, y, curbW, stripeH);
    ctx.fillRect(256 - curbW, y, curbW, stripeH);
  }

  // Crisp inner white edge lines
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.fillRect(curbW + 3, 0, 4, 256);
  ctx.fillRect(256 - curbW - 7, 0, 4, 256);

  // Center dashed lane divider
  ctx.fillStyle = 'rgba(255,244,180,0.68)';
  for (let y = 8; y < 256; y += 64) {
    ctx.fillRect(125, y, 6, 30);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 26);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGrassTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4f9a4c';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const g = 132 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgb(${68 + Math.floor(Math.random() * 22)},${g},${64 + Math.floor(Math.random() * 20)})`;
    ctx.fillRect(x, y, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheckerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const sz = 16;
  for (let y = 0; y < 64; y += sz) {
    for (let x = 0; x < 256; x += sz) {
      ctx.fillStyle = ((x / sz) + (y / sz)) % 2 === 0 ? '#f8f9fa' : '#16191e';
      ctx.fillRect(x, y, sz, sz);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBoostTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0b1929';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ffcb2b';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const oy of [36, 78, 120]) {
    ctx.beginPath();
    ctx.moveTo(22, oy);
    ctx.lineTo(64, oy - 34);
    ctx.lineTo(106, oy);
    ctx.stroke();
  }
  ctx.strokeStyle = '#40e0ff';
  ctx.lineWidth = 5;
  for (const oy of [36, 78, 120]) {
    ctx.beginPath();
    ctx.moveTo(28, oy);
    ctx.lineTo(64, oy - 29);
    ctx.lineTo(100, oy);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createKartMesh(primaryHex: number, accentHex: number): KartMeshRefs {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const paintMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    roughness: 0.24,
    metalness: 0.45,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.3,
    metalness: 0.25,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1e2229,
    roughness: 0.45,
    metalness: 0.72,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdce3ea,
    roughness: 0.16,
    metalness: 0.92,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x181a1d,
    roughness: 0.88,
    metalness: 0.05,
  });

  // Base floor pan
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.2, 2.55), darkMetal);
  floor.position.set(0, 0.36, 0);
  floor.castShadow = true;
  body.add(floor);

  // Main chassis cowl
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.36, 1.9), paintMat);
  chassis.position.set(0, 0.56, 0.1);
  chassis.castShadow = true;
  body.add(chassis);

  // Tapered front nose cone
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.24, 0.92), paintMat);
  nose.position.set(0, 0.48, -1.08);
  nose.rotation.x = 0.16;
  nose.castShadow = true;
  body.add(nose);

  // Front wing bumper
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 0.28), accentMat);
  bumper.position.set(0, 0.36, -1.42);
  body.add(bumper);

  // Sidepods (left & right)
  for (const sx of [-0.72, 0.72]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 1.32), paintMat);
    pod.position.set(sx, 0.49, 0.05);
    pod.castShadow = true;
    body.add(pod);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 1.1), accentMat);
    stripe.position.set(sx, 0.58, 0.05);
    body.add(stripe);
  }

  // Rear spoiler uprights + wing blade
  for (const sx of [-0.46, 0.46]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.18), darkMetal);
    strut.position.set(sx, 0.85, 1.04);
    body.add(strut);
  }
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.09, 0.44), accentMat);
  spoiler.position.set(0, 1.12, 1.08);
  spoiler.rotation.x = 0.12;
  spoiler.castShadow = true;
  body.add(spoiler);

  // Twin chrome exhaust pipes
  for (const sx of [-0.28, 0.28]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.58, 10), chromeMat);
    pipe.rotation.x = Math.PI * 0.42;
    pipe.position.set(sx, 0.64, 1.24);
    body.add(pipe);
  }

  // Turbo exhaust flame cone (shown during boost)
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 1.25, 10),
    new THREE.MeshBasicMaterial({ color: 0x38d9ff })
  );
  flame.rotation.x = Math.PI / 2;
  flame.position.set(0, 0.62, 2.02);
  flame.visible = false;
  body.add(flame);

  // Headlights & Taillights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8d6 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  for (const sx of [-0.3, 0.3]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.08), headMat);
    hl.position.set(sx, 0.52, -1.48);
    body.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.08), tailMat);
    tl.position.set(sx, 0.6, 1.29);
    body.add(tl);
  }

  // Driver torso + racing helmet + visor
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.48, 0.46), accentMat);
  torso.position.set(0, 0.9, 0.16);
  torso.castShadow = true;
  body.add(torso);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), paintMat);
  helmet.position.set(0, 1.32, 0.14);
  helmet.castShadow = true;
  body.add(helmet);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 12, 10, 0, Math.PI * 2, 0.35, 0.65),
    new THREE.MeshStandardMaterial({ color: 0x101418, roughness: 0.08, metalness: 0.9 })
  );
  visor.rotation.x = Math.PI * 0.48;
  visor.position.set(0, 1.33, -0.02);
  body.add(visor);

  // Wheels (4 wheels; front two mounted inside steering pivots)
  const wheels: THREE.Mesh[] = [];
  const frontPivots: THREE.Group[] = [];
  const wheelCoords: [number, number, number, boolean, number][] = [
    [-0.92, 0.34, -0.92, true, 0.33],
    [0.92, 0.34, -0.92, true, 0.33],
    [-0.98, 0.38, 0.86, false, 0.39],
    [0.98, 0.38, 0.86, false, 0.39],
  ];

  wheelCoords.forEach(([x, y, z, isFront, radius]) => {
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 0.36, 14),
      rubberMat
    );
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, 0.38, 10),
      chromeMat
    );
    rim.rotation.z = Math.PI / 2;
    tire.add(rim);
    wheels.push(tire);

    if (isFront) {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      pivot.add(tire);
      root.add(pivot);
      frontPivots.push(pivot);
    } else {
      tire.position.set(x, y, z);
      root.add(tire);
    }
  });

  return { root, body, wheels, frontPivots, flame };
}

function buildTrackCurve(): THREE.CatmullRomCurve3 {
  // Fun Mario-Kart-style closed circuit with wide hairpins, chicanes, and fast straights
  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -48),
    new THREE.Vector3(24, 0, -90),
    new THREE.Vector3(78, 0, -92),
    new THREE.Vector3(114, 0, -52),
    new THREE.Vector3(106, 0, -4),
    new THREE.Vector3(74, 0, 14),
    new THREE.Vector3(82, 0, 56),
    new THREE.Vector3(52, 0, 92),
    new THREE.Vector3(4, 0, 82),
    new THREE.Vector3(-12, 0, 46),
  ];
  return new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
}

function buildRibbonGeometry(curve: THREE.CatmullRomCurve3, halfW: number, segments: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPointAt(t % 1);
    const tan = curve.getTangentAt(t % 1).normalize();
    const right = new THREE.Vector3().crossVectors(tan, up).normalize();
    const leftPt = pt.clone().addScaledVector(right, -halfW);
    const rightPt = pt.clone().addScaledVector(right, halfW);
    positions.push(leftPt.x, 0.04, leftPt.z, rightPt.x, 0.04, rightPt.z);
    uvs.push(0, t, 1, t);
  }
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function formatRaceTime(ms: number): string {
  const sec = Math.max(0, ms) / 1000;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const d = Math.floor((sec - Math.floor(sec)) * 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(d).padStart(2, '0')}`;
}

export const KartRace3D: React.FC<KartRace3DProps> = ({
  myName,
  rivalName,
  isHost,
  isSolo,
  remotePosRef,
  remoteEventsRef,
  onSendPos,
  onSendEvent,
  onRaceFinish,
  onExit,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const { isPortrait, forceCssLandscape, toggleCssRotation, landscapeClass } = useLandscapeLock(true);

  const [countdownText, setCountdownText] = useState<string>('3');
  const [speedKmh, setSpeedKmh] = useState(0);
  const [lapDisplay, setLapDisplay] = useState(1);
  const [rankDisplay, setRankDisplay] = useState<'1º' | '2º'>('1º');
  const [heldItem, setHeldItem] = useState<KartItemKind>('none');
  const [raceMs, setRaceMs] = useState(0);
  const [finished, setFinished] = useState<{ won: boolean; timeMs: number } | null>(null);
  const [statusBanner, setStatusBanner] = useState('');
  const [muted, setMuted] = useState(false);

  // Input flags kept in refs so zero React re-renders during driving
  const inputRef = useRef({
    gas: false,
    brake: false,
    left: false,
    right: false,
    drift: false,
    useItem: false,
  });
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const restartRef = useRef<(() => void) | null>(null);

  const onSendPosRef = useRef(onSendPos);
  const onSendEventRef = useRef(onSendEvent);
  const onRaceFinishRef = useRef(onRaceFinish);
  onSendPosRef.current = onSendPos;
  onSendEventRef.current = onSendEvent;
  onRaceFinishRef.current = onRaceFinish;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // Renderer & software-WebGL probe
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software|mesa/i.test(rendererStr);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xbce0fb);
    scene.fog = new THREE.Fog(0xbce0fb, 95, 290);

    // PMREM RoomEnvironment for crisp automotive PBR reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.72;

    // Daylight sky lighting
    const hemi = new THREE.HemisphereLight(0xd9f0ff, 0x4c8a47, 1.05);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sun.position.set(85, 130, 50);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 20;
      sun.shadow.camera.far = 360;
      const d = 145;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
    }
    scene.add(sun);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Ground meadow
    const grassTex = createGrassTexture();
    grassTex.anisotropy = maxAniso;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(760, 760),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.96, metalness: 0.0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Track spline & pre-sampled points
    const curve = buildTrackCurve();
    const trackSamples: THREE.Vector3[] = [];
    const trackTangents: THREE.Vector3[] = [];
    for (let i = 0; i < SAMPLES; i++) {
      trackSamples.push(curve.getPointAt(i / SAMPLES));
      trackTangents.push(curve.getTangentAt(i / SAMPLES).normalize());
    }

    const asphaltTex = createAsphaltTexture();
    asphaltTex.anisotropy = maxAniso;
    const roadGeo = buildRibbonGeometry(curve, TRACK_HALF_WIDTH, SAMPLES);
    const roadMesh = new THREE.Mesh(
      roadGeo,
      new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.85, metalness: 0.06 })
    );
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    // Start / Finish checkered strip & arch gantry
    const checkerTex = createCheckerTexture();
    checkerTex.anisotropy = maxAniso;
    const startPt = trackSamples[0];
    const startTan = trackTangents[0];
    const startYaw = Math.atan2(-startTan.x, -startTan.z);

    const finishLine = new THREE.Mesh(
      new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 2, 3.6),
      new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.7 })
    );
    finishLine.rotation.x = -Math.PI / 2;
    finishLine.rotation.z = startYaw;
    finishLine.position.set(startPt.x, 0.07, startPt.z);
    scene.add(finishLine);

    const gantry = new THREE.Group();
    gantry.position.set(startPt.x, 0, startPt.z);
    gantry.rotation.y = startYaw;
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.35, metalness: 0.4 });
    for (const sx of [-TRACK_HALF_WIDTH - 0.8, TRACK_HALF_WIDTH + 0.8]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.95, 7.6, 0.95), pillarMat);
      p.position.set(sx, 3.8, 0);
      p.castShadow = true;
      gantry.add(p);
    }
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 2.6, 1.5, 0.7),
      new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.4 })
    );
    banner.position.set(0, 7.4, 0);
    gantry.add(banner);
    scene.add(gantry);

    // Decorative instanced trees along trackside (kept clear of road)
    const treeCount = 72;
    const trunkGeo = new THREE.CylinderGeometry(0.38, 0.52, 2.8, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.92 });
    const crownGeo = new THREE.ConeGeometry(2.3, 5.2, 8);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x2d6a3e, roughness: 0.86 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    const dummy = new THREE.Object3D();
    let placed = 0;
    const up = new THREE.Vector3(0, 1, 0);
    const _right = new THREE.Vector3();
    for (let i = 0; i < SAMPLES && placed < treeCount; i += 3) {
      const p = trackSamples[i];
      const tan = trackTangents[i];
      _right.crossVectors(tan, up).normalize();
      const side = (i % 6 === 0 ? 1 : -1) * (TRACK_HALF_WIDTH + 7.2 + (placed % 4) * 3.1);
      const tx = p.x + _right.x * side;
      const tz = p.z + _right.z * side;
      // Verify not accidentally overlapping another road segment
      let nearRoad = false;
      for (let j = 0; j < SAMPLES; j += 4) {
        const dx = tx - trackSamples[j].x;
        const dz = tz - trackSamples[j].z;
        if (dx * dx + dz * dz < (TRACK_HALF_WIDTH + 4.4) ** 2) {
          nearRoad = true;
          break;
        }
      }
      if (nearRoad) continue;
      const sc = 0.85 + (placed % 5) * 0.14;
      dummy.position.set(tx, 1.4 * sc, tz);
      dummy.scale.set(sc, sc, sc);
      dummy.rotation.y = placed * 1.1;
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      dummy.position.set(tx, 4.7 * sc, tz);
      dummy.updateMatrix();
      crowns.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    trunks.count = placed;
    crowns.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    scene.add(trunks, crowns);

    // Boost Pads
    const boostTex = createBoostTexture();
    boostTex.anisotropy = maxAniso;
    const boostMat = new THREE.MeshBasicMaterial({ map: boostTex });
    const boostGeo = new THREE.PlaneGeometry(4.2, 6.2);
    const boostTs = [0.11, 0.28, 0.52, 0.74, 0.91];
    const boostPads: { x: number; z: number }[] = [];
    boostTs.forEach((t) => {
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const pad = new THREE.Mesh(boostGeo, boostMat);
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.z = Math.atan2(-tan.x, -tan.z);
      pad.position.set(pt.x, 0.08, pt.z);
      scene.add(pad);
      boostPads.push({ x: pt.x, z: pt.z });
    });

    // Item boxes floating on track
    const itemGeo = new THREE.BoxGeometry(1.5, 1.5, 1.5);
    const itemMat = new THREE.MeshStandardMaterial({
      color: 0xffd43b,
      emissive: 0xff922b,
      emissiveIntensity: 0.45,
      roughness: 0.16,
      metalness: 0.65,
    });
    const itemBoxes: { mesh: THREE.Mesh; x: number; z: number; respawnAt: number }[] = [];
    const itemTs = [0.18, 0.4, 0.62, 0.84];
    itemTs.forEach((t) => {
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      _right.crossVectors(tan, up).normalize();
      [-3.2, 3.2].forEach((offset) => {
        const bx = pt.x + _right.x * offset;
        const bz = pt.z + _right.z * offset;
        const mesh = new THREE.Mesh(itemGeo, itemMat);
        mesh.position.set(bx, 1.65, bz);
        scene.add(mesh);
        itemBoxes.push({ mesh, x: bx, z: bz, respawnAt: 0 });
      });
    });

    // Distant horizon hills (low-poly silhouettes)
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x568d5f, roughness: 0.96 });
    const hillCoords: [number, number, number, number][] = [
      [-115, -110, 48, 22],
      [180, -90, 56, 28],
      [165, 120, 62, 24],
      [-95, 145, 58, 26],
      [40, -165, 70, 30],
    ];
    hillCoords.forEach(([x, z, r, h]) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), hillMat);
      cone.position.set(x, h * 0.42, z);
      scene.add(cone);
    });

    // Karts
    const myColor = isHost ? 0xe63946 : 0x1d70f8;
    const myAccent = isHost ? 0xf8f9fa : 0xffd43b;
    const rivalColor = isHost ? 0x1d70f8 : 0xe63946;
    const rivalAccent = isHost ? 0xffd43b : 0xf8f9fa;
    const myKart = createKartMesh(myColor, myAccent);
    const rivalKart = createKartMesh(rivalColor, rivalAccent);
    scene.add(myKart.root, rivalKart.root);

    // Banana hazards list
    const bananaGeo = new THREE.ConeGeometry(0.65, 1.15, 7);
    const bananaMat = new THREE.MeshStandardMaterial({ color: 0xffe066, roughness: 0.45 });
    const hazards: HazardObj[] = [];

    const spawnBanana = (x: number, z: number, owner: 'me' | 'rival') => {
      const m = new THREE.Mesh(bananaGeo, bananaMat);
      m.position.set(x, 0.56, z);
      scene.add(m);
      hazards.push({ mesh: m, x, z, owner, activeAt: performance.now() + 900 });
      if (hazards.length > 16) {
        const old = hazards.shift();
        if (old) scene.remove(old.mesh);
      }
    };

    // Chase Camera
    const camera = new THREE.PerspectiveCamera(62, width / height, 0.4, 420);
    const _camGoal = new THREE.Vector3();
    const _camLook = new THREE.Vector3();
    const _tmpVec = new THREE.Vector3();

    // Helper: nearest sample index on spline
    const findNearestSample = (x: number, z: number): { idx: number; dist: number } => {
      let best = 0;
      let bestSq = Infinity;
      for (let i = 0; i < SAMPLES; i++) {
        const dx = x - trackSamples[i].x;
        const dz = z - trackSamples[i].z;
        const sq = dx * dx + dz * dz;
        if (sq < bestSq) {
          bestSq = sq;
          best = i;
        }
      }
      return { idx: best, dist: Math.sqrt(bestSq) };
    };

    // Mutable racing state
    let raceState: 'countdown' | 'racing' | 'done' = 'countdown';
    let raceStartPerf = 0;
    let countdownStep = 3;
    let lastCountdownPerf = performance.now();

    const myState = {
      x: 0,
      z: 0,
      yaw: 0,
      speed: 0,
      steerVis: 0,
      lap: 1,
      checkpointPassed: false,
      progress: 0,
      boostTimer: 0,
      spinTimer: 0,
      item: 'none' as KartItemKind,
      finished: false,
      finishMs: 0,
    };

    const rivalState = {
      x: 0,
      z: 0,
      yaw: 0,
      speed: 0,
      lap: 1,
      progress: 0,
      aiT: 0.002,
      aiLaneOffset: 2.2,
      spinTimer: 0,
      finished: false,
      finishMs: 0,
    };

    const resetPositions = () => {
      const rightStart = new THREE.Vector3().crossVectors(startTan, up).normalize();
      const myLane = isHost ? -2.6 : 2.6;
      const rvLane = isHost ? 2.6 : -2.6;

      myState.x = startPt.x + rightStart.x * myLane - startTan.x * 2.4;
      myState.z = startPt.z + rightStart.z * myLane - startTan.z * 2.4;
      myState.yaw = startYaw;
      myState.speed = 0;
      myState.lap = 1;
      myState.checkpointPassed = false;
      myState.progress = 0;
      myState.boostTimer = 0;
      myState.spinTimer = 0;
      myState.item = 'none';
      myState.finished = false;
      myState.finishMs = 0;

      rivalState.x = startPt.x + rightStart.x * rvLane - startTan.x * 2.4;
      rivalState.z = startPt.z + rightStart.z * rvLane - startTan.z * 2.4;
      rivalState.yaw = startYaw;
      rivalState.speed = 0;
      rivalState.lap = 1;
      rivalState.progress = 0;
      rivalState.aiT = 0.003;
      rivalState.spinTimer = 0;
      rivalState.finished = false;
      rivalState.finishMs = 0;

      myKart.root.position.set(myState.x, 0, myState.z);
      myKart.root.rotation.y = myState.yaw;
      rivalKart.root.position.set(rivalState.x, 0, rivalState.z);
      rivalKart.root.rotation.y = rivalState.yaw;

      hazards.forEach((h) => scene.remove(h.mesh));
      hazards.length = 0;
      itemBoxes.forEach((b) => {
        b.respawnAt = 0;
        b.mesh.visible = true;
      });

      raceState = 'countdown';
      countdownStep = 3;
      lastCountdownPerf = performance.now();
      setCountdownText('3');
      setHeldItem('none');
      setLapDisplay(1);
      setRaceMs(0);
      setFinished(null);
      setStatusBanner('');

      // Position camera cleanly behind kart on reset
      camera.position.set(
        myState.x + Math.sin(myState.yaw) * 11,
        5.8,
        myState.z + Math.cos(myState.yaw) * 11
      );
      camera.lookAt(myState.x, 1.2, myState.z);
    };

    resetPositions();
    restartRef.current = resetPositions;

    // Keyboard controls
    const handleKey = (down: boolean) => (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') inputRef.current.gas = down;
      if (k === 's' || k === 'arrowdown') inputRef.current.brake = down;
      if (k === 'a' || k === 'arrowleft') inputRef.current.left = down;
      if (k === 'd' || k === 'arrowright') inputRef.current.right = down;
      if (k === 'shift') inputRef.current.drift = down;
      if ((k === ' ' || k === 'e') && down) {
        inputRef.current.useItem = true;
        e.preventDefault();
      }
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
      }
    };
    const onKeyDown = handleKey(true);
    const onKeyUp = handleKey(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Resize observer
    const onResize = () => {
      if (disposed || !container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(container);

    // Minimap precomputed outline
    const drawMinimap = () => {
      const cv = minimapRef.current;
      if (!cv) return;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      const w = cv.width;
      const h = cv.height;
      ctx.clearRect(0, 0, w, h);
      const mapX = (wx: number) => (wx + 40) * 0.5 + 14;
      const mapZ = (wz: number) => (wz + 108) * 0.44 + 8;

      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      trackSamples.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(mapX(pt.x), mapZ(pt.z));
        else ctx.lineTo(mapX(pt.x), mapZ(pt.z));
      });
      ctx.closePath();
      ctx.stroke();

      // Rival dot
      ctx.fillStyle = isHost ? '#339af0' : '#ff6b6b';
      ctx.beginPath();
      ctx.arc(mapX(rivalState.x), mapZ(rivalState.z), 4.2, 0, Math.PI * 2);
      ctx.fill();

      // My dot
      ctx.fillStyle = isHost ? '#ff4d4f' : '#339af0';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(mapX(myState.x), mapZ(myState.z), 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };

    const flashBanner = (msg: string) => {
      setStatusBanner(msg);
      window.setTimeout(() => {
        if (!disposed) setStatusBanner((prev) => (prev === msg ? '' : prev));
      }, 1400);
    };

    const applyMyItem = () => {
      if (myState.item === 'none') return;
      const used = myState.item;
      myState.item = 'none';
      setHeldItem('none');
      if (used === 'turbo') {
        myState.boostTimer = 2.0;
        myState.speed = Math.max(myState.speed, 44);
        if (!mutedRef.current) playBoostSound();
        flashBanner('TURBO ACTIVO');
      } else if (used === 'banana') {
        const bx = myState.x + Math.sin(myState.yaw) * 2.8;
        const bz = myState.z + Math.cos(myState.yaw) * 2.8;
        spawnBanana(bx, bz, 'me');
        onSendEventRef.current?.({ type: 'banana', x: bx, z: bz });
        flashBanner('PLÁTANO SOLTADO');
      } else if (used === 'emp') {
        if (isSolo) {
          rivalState.spinTimer = 1.6;
          rivalState.speed *= 0.25;
        }
        onSendEventRef.current?.({ type: 'emp' });
        if (!mutedRef.current) playBoostSound();
        flashBanner('ONDA EMP LANZADA');
      }
    };

    // Main loop
    let lastPerf = performance.now();
    let lastNetSend = 0;
    let lastHudSync = 0;
    let rafId = 0;
    let timerId: number | null = null;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.008, (now - lastPerf) / 1000));
      lastPerf = now;

      // Consume remote events
      if (remoteEventsRef && remoteEventsRef.current.length > 0) {
        const evs = remoteEventsRef.current.splice(0, remoteEventsRef.current.length);
        evs.forEach((ev) => {
          if (ev.type === 'banana' && typeof ev.x === 'number' && typeof ev.z === 'number') {
            spawnBanana(ev.x, ev.z, 'rival');
          } else if (ev.type === 'emp') {
            myState.spinTimer = 1.4;
            myState.speed *= 0.35;
            if (!mutedRef.current) playSpinOutSound();
            flashBanner('¡IMPACTADO POR EMP!');
          } else if (ev.type === 'finish' && typeof ev.finishMs === 'number') {
            rivalState.finished = true;
            rivalState.finishMs = ev.finishMs;
          }
        });
      }

      // Countdown sequencing
      if (raceState === 'countdown') {
        if (now - lastCountdownPerf >= 900) {
          lastCountdownPerf = now;
          countdownStep--;
          if (countdownStep > 0) {
            setCountdownText(String(countdownStep));
            if (!mutedRef.current) playCountdownBeep(false);
          } else {
            raceState = 'racing';
            raceStartPerf = now;
            setCountdownText('¡YA!');
            if (!mutedRef.current) playCountdownBeep(true);
            window.setTimeout(() => {
              if (!disposed) setCountdownText('');
            }, 650);
          }
        }
      }

      // Animate floating item boxes
      for (let i = 0; i < itemBoxes.length; i++) {
        const b = itemBoxes[i];
        if (!b.mesh.visible && now >= b.respawnAt) {
          b.mesh.visible = true;
        }
        if (b.mesh.visible) {
          b.mesh.rotation.y += dt * 1.9;
          b.mesh.rotation.x += dt * 0.8;
          b.mesh.position.y = 1.65 + Math.sin(now * 0.004 + i) * 0.25;
        }
      }

      // Player physics
      if (raceState === 'racing' && !myState.finished) {
        if (inputRef.current.useItem) {
          inputRef.current.useItem = false;
          applyMyItem();
        }

        const inp = inputRef.current;
        const nearest = findNearestSample(myState.x, myState.z);
        const onOffroad = nearest.dist > TRACK_HALF_WIDTH + 1.0;

        if (myState.spinTimer > 0) {
          myState.spinTimer = Math.max(0, myState.spinTimer - dt);
          myState.speed *= 0.94;
          myKart.body.rotation.y += dt * 12;
        } else {
          myKart.body.rotation.y = 0;
          const boostActive = myState.boostTimer > 0;
          if (boostActive) myState.boostTimer = Math.max(0, myState.boostTimer - dt);
          myKart.flame.visible = boostActive;

          const topSpeed = boostActive ? 54 : onOffroad ? 21 : 36;
          const accel = boostActive ? 52 : onOffroad ? 15 : 24;

          if (inp.gas) {
            myState.speed += accel * dt;
          } else if (inp.brake) {
            myState.speed -= 34 * dt;
          } else {
            myState.speed *= Math.pow(0.28, dt);
          }
          myState.speed = Math.max(-14, Math.min(topSpeed, myState.speed));

          const steerDir = (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
          myState.steerVis = THREE.MathUtils.damp(myState.steerVis, steerDir * 0.42, 10, dt);
          if (Math.abs(myState.speed) > 0.8) {
            const turnRate = (inp.drift ? 2.85 : 2.15) * (myState.speed >= 0 ? 1 : -1);
            const speedFactor = Math.min(1, Math.abs(myState.speed) / 14);
            myState.yaw += steerDir * turnRate * speedFactor * dt;
          }
          // Subtle lean on body during steering
          myKart.body.rotation.z = THREE.MathUtils.damp(
            myKart.body.rotation.z,
            -steerDir * 0.09,
            8,
            dt
          );
        }

        const nx = myState.x - Math.sin(myState.yaw) * myState.speed * dt;
        const nz = myState.z - Math.cos(myState.yaw) * myState.speed * dt;

        // Soft outer guardrail clamp so player can't drive off into infinity
        const postNearest = findNearestSample(nx, nz);
        if (postNearest.dist > OFFROAD_LIMIT) {
          const sp = trackSamples[postNearest.idx];
          const dx = nx - sp.x;
          const dz = nz - sp.z;
          const scale = OFFROAD_LIMIT / (postNearest.dist || 1);
          myState.x = sp.x + dx * scale;
          myState.z = sp.z + dz * scale;
          myState.speed *= 0.72;
        } else {
          myState.x = nx;
          myState.z = nz;
        }

        // Boost pads collision
        for (let i = 0; i < boostPads.length; i++) {
          const bp = boostPads[i];
          const dx = myState.x - bp.x;
          const dz = myState.z - bp.z;
          if (dx * dx + dz * dz < 11.5) {
            if (myState.boostTimer < 0.7 && !mutedRef.current) playBoostSound();
            myState.boostTimer = 1.15;
            myState.speed = Math.max(myState.speed, 46);
          }
        }

        // Item boxes collision
        for (let i = 0; i < itemBoxes.length; i++) {
          const b = itemBoxes[i];
          if (!b.mesh.visible) continue;
          const dx = myState.x - b.x;
          const dz = myState.z - b.z;
          if (dx * dx + dz * dz < 4.5) {
            b.mesh.visible = false;
            b.respawnAt = now + 7000;
            if (myState.item === 'none') {
              const pool: KartItemKind[] = ['turbo', 'turbo', 'banana', 'emp'];
              const picked = pool[Math.floor(Math.random() * pool.length)];
              myState.item = picked;
              setHeldItem(picked);
              if (!mutedRef.current) playItemPickupSound();
              flashBanner(
                picked === 'turbo'
                  ? 'ITEM: TURBO'
                  : picked === 'banana'
                    ? 'ITEM: PLÁTANO'
                    : 'ITEM: ONDA EMP'
              );
            }
          }
        }

        // Hazard collisions
        for (let i = hazards.length - 1; i >= 0; i--) {
          const h = hazards[i];
          if (now < h.activeAt) continue;
          const dx = myState.x - h.x;
          const dz = myState.z - h.z;
          if (dx * dx + dz * dz < 3.4) {
            scene.remove(h.mesh);
            hazards.splice(i, 1);
            myState.spinTimer = 1.25;
            myState.speed *= 0.28;
            if (!mutedRef.current) playSpinOutSound();
            flashBanner('¡RESBALASTE!');
          }
        }

        // Lap & progress tracking
        const tNorm = postNearest.idx / SAMPLES;
        if (tNorm > 0.42 && tNorm < 0.65) myState.checkpointPassed = true;
        if (myState.checkpointPassed && tNorm < 0.06) {
          myState.checkpointPassed = false;
          if (myState.lap >= TOTAL_LAPS) {
            myState.finished = true;
            myState.finishMs = now - raceStartPerf;
            raceState = 'done';
            const won = !rivalState.finished || myState.finishMs <= rivalState.finishMs;
            setFinished({ won, timeMs: myState.finishMs });
            onSendEventRef.current?.({ type: 'finish', finishMs: myState.finishMs });
            onRaceFinishRef.current?.(myState.finishMs, won);
            if (!mutedRef.current) {
              if (won) playGameWinSound();
              else playGameLoseSound();
            }
          } else {
            myState.lap++;
            setLapDisplay(myState.lap);
            if (!mutedRef.current) playLapChime();
            flashBanner(`VUELTA ${myState.lap}/${TOTAL_LAPS}`);
          }
        }
        myState.progress = (myState.lap - 1) + (myState.checkpointPassed ? Math.max(0.42, tNorm) : tNorm > 0.85 ? 0 : tNorm);
      }

      // Rival update (AI Bot in solo mode, or smooth remote interpolation in 2P)
      if (isSolo) {
        if (raceState === 'racing' && !rivalState.finished) {
          if (rivalState.spinTimer > 0) {
            rivalState.spinTimer = Math.max(0, rivalState.spinTimer - dt);
          } else {
            const aiSpeedNorm = 0.145 + Math.sin(now * 0.0008) * 0.015;
            rivalState.aiT += aiSpeedNorm * dt;
            if (rivalState.aiT >= TOTAL_LAPS) {
              rivalState.finished = true;
              rivalState.finishMs = now - raceStartPerf;
            }
            const tLoop = rivalState.aiT % 1;
            const pt = curve.getPointAt(tLoop);
            const tan = curve.getTangentAt(tLoop).normalize();
            _right.crossVectors(tan, up).normalize();
            const weave = Math.sin(rivalState.aiT * Math.PI * 6) * 2.2;
            rivalState.x = pt.x + _right.x * weave;
            rivalState.z = pt.z + _right.z * weave;
            rivalState.yaw = Math.atan2(-tan.x, -tan.z);
            rivalState.progress = rivalState.aiT;
          }
        }
      } else if (remotePosRef?.current) {
        const rp = remotePosRef.current;
        rivalState.x = THREE.MathUtils.damp(rivalState.x, rp.x, 12, dt);
        rivalState.z = THREE.MathUtils.damp(rivalState.z, rp.z, 12, dt);
        rivalState.yaw = THREE.MathUtils.damp(rivalState.yaw, rp.yaw, 12, dt);
        rivalState.speed = rp.speed;
        rivalState.lap = rp.lap;
        rivalState.progress = rp.progress;
        rivalKart.flame.visible = Boolean(rp.boosting);
        if (rp.spinning) rivalKart.body.rotation.y += dt * 12;
        else rivalKart.body.rotation.y = 0;
      }

      // Sync visual kart transforms
      myKart.root.position.set(myState.x, 0, myState.z);
      myKart.root.rotation.y = myState.yaw;
      myKart.wheels.forEach((w) => {
        w.rotation.x -= myState.speed * dt * 2.2;
      });
      myKart.frontPivots.forEach((p) => {
        p.rotation.y = myState.steerVis;
      });

      rivalKart.root.position.set(rivalState.x, 0, rivalState.z);
      rivalKart.root.rotation.y = rivalState.yaw;
      rivalKart.wheels.forEach((w) => {
        w.rotation.x -= (isSolo ? 28 : rivalState.speed) * dt * 2.2;
      });

      // Smooth damped chase camera
      const camDist = myState.boostTimer > 0 ? 11.8 : 10.6;
      _camGoal.set(
        myState.x + Math.sin(myState.yaw) * camDist,
        5.5,
        myState.z + Math.cos(myState.yaw) * camDist
      );
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoal.x, 7.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoal.y, 7.5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoal.z, 7.5, dt);
      _tmpVec.set(
        myState.x - Math.sin(myState.yaw) * 7.5,
        1.4,
        myState.z - Math.cos(myState.yaw) * 7.5
      );
      _camLook.lerp(_tmpVec, Math.min(1, dt * 10));
      camera.lookAt(_camLook);

      renderer.render(scene, camera);

      // Network position throttle (~12Hz)
      if (!isSolo && onSendPosRef.current && now - lastNetSend > 80) {
        lastNetSend = now;
        onSendPosRef.current({
          x: Math.round(myState.x * 100) / 100,
          z: Math.round(myState.z * 100) / 100,
          yaw: Math.round(myState.yaw * 1000) / 1000,
          speed: Math.round(myState.speed * 10) / 10,
          lap: myState.lap,
          progress: Math.round(myState.progress * 1000) / 1000,
          boosting: myState.boostTimer > 0,
          spinning: myState.spinTimer > 0,
        });
      }

      // Throttled HUD updates (~10Hz)
      if (now - lastHudSync > 100) {
        lastHudSync = now;
        setSpeedKmh(Math.round(Math.abs(myState.speed) * 3.4));
        setRankDisplay(myState.progress >= rivalState.progress ? '1º' : '2º');
        if (raceState === 'racing') setRaceMs(now - raceStartPerf);
        drawMinimap();
      }

      if (isSoftwareGl) {
        gl.finish();
        timerId = window.setTimeout(tick, 32);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      timerId = window.setTimeout(tick, 16);
    } else {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
      envTarget.dispose();
      pmrem.dispose();
      grassTex.dispose();
      asphaltTex.dispose();
      checkerTex.dispose();
      boostTex.dispose();
      renderer.dispose();
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => m.dispose());
        }
      });
    };
  }, [isHost, isSolo, remotePosRef, remoteEventsRef]);

  const setKeyFlag = (flag: keyof typeof inputRef.current, val: boolean) => (
    e: React.PointerEvent
  ) => {
    e.preventDefault();
    inputRef.current[flag] = val;
  };

  const itemLabel =
    heldItem === 'turbo' ? 'TURBO' : heldItem === 'banana' ? 'PLÁTANO' : heldItem === 'emp' ? 'EMP' : 'VACÍO';

  return (
    <div className={`kart3d-overlay${landscapeClass}`} role="dialog" aria-modal="true" aria-label="Turbo Kart 3D">
      <div ref={mountRef} className="kart3d-canvas-mount" />

      {/* Top HUD Bar (solid translucent surfaces, ZERO backdrop-filter over WebGL) */}
      <div className="kart3d-hud-top">
        <div className="kart3d-hud-group">
          <div className="kart3d-chip kart3d-rank">{rankDisplay}</div>
          <div className="kart3d-chip">
            <span className="kart3d-chip-label">VUELTA</span>
            <strong>{lapDisplay}/{TOTAL_LAPS}</strong>
          </div>
          <div className="kart3d-chip">
            <span className="kart3d-chip-label">TIEMPO</span>
            <strong>{formatRaceTime(raceMs)}</strong>
          </div>
        </div>

        <div className="kart3d-hud-right">
          <canvas ref={minimapRef} width={112} height={96} className="kart3d-minimap" />
          <div className="kart3d-top-btns">
            {isPortrait && (
              <button
                type="button"
                className="kart3d-mini-btn"
                onClick={toggleCssRotation}
                aria-label={forceCssLandscape ? 'Cambiar a vertical' : 'Girar horizontal'}
                title={forceCssLandscape ? 'Horizontal activo' : 'Girar horizontal'}
              >
                ↻
              </button>
            )}
            <button
              type="button"
              className="kart3d-mini-btn"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Activar sonido' : 'Silenciar'}
            >
              {muted ? '🔇' : '🔊'}
            </button>
            <button type="button" className="kart3d-mini-btn exit" onClick={onExit}>
              Salir
            </button>
          </div>
        </div>
      </div>

      {/* Countdown / Status Banner */}
      {countdownText && <div className="kart3d-countdown">{countdownText}</div>}
      {!countdownText && statusBanner && <div className="kart3d-banner">{statusBanner}</div>}

      {/* Finish Overlay */}
      {finished && (
        <div className="kart3d-finish-card">
          <div className="kart3d-finish-badge">{finished.won ? '🏆 VICTORIA' : '🏁 META'}</div>
          <h3>{finished.won ? `¡${myName} ganó la carrera!` : `${rivalName} cruzó primero`}</h3>
          <p>Tiempo final: {formatRaceTime(finished.timeMs)}</p>
          <div className="kart3d-finish-actions">
            {isSolo && (
              <button
                type="button"
                className="kart3d-finish-btn primary"
                onClick={() => restartRef.current?.()}
              >
                Correr de nuevo
              </button>
            )}
            <button type="button" className="kart3d-finish-btn" onClick={onExit}>
              Volver al chat
            </button>
          </div>
        </div>
      )}

      {/* Bottom Controls Dock (solid dark surface, zero backdrop-filter) */}
      <div className="kart3d-dock">
        <div className="kart3d-steer-pad">
          <button
            type="button"
            className="kart3d-touch-btn"
            onPointerDown={setKeyFlag('left', true)}
            onPointerUp={setKeyFlag('left', false)}
            onPointerCancel={setKeyFlag('left', false)}
            onPointerLeave={setKeyFlag('left', false)}
            aria-label="Izquierda"
          >
            ◀
          </button>
          <button
            type="button"
            className="kart3d-touch-btn"
            onPointerDown={setKeyFlag('right', true)}
            onPointerUp={setKeyFlag('right', false)}
            onPointerCancel={setKeyFlag('right', false)}
            onPointerLeave={setKeyFlag('right', false)}
            aria-label="Derecha"
          >
            ▶
          </button>
        </div>

        <div className="kart3d-center-hud">
          <div className="kart3d-speed">
            <strong>{speedKmh}</strong>
            <span>KM/H</span>
          </div>
          <button
            type="button"
            className={`kart3d-item-btn${heldItem !== 'none' ? ' active' : ''}`}
            onClick={() => {
              inputRef.current.useItem = true;
            }}
            disabled={heldItem === 'none'}
          >
            {heldItem === 'turbo' ? '⚡' : heldItem === 'banana' ? '🍌' : heldItem === 'emp' ? '🌀' : '🎁'}
            <span>{itemLabel}</span>
          </button>
        </div>

        <div className="kart3d-pedal-pad">
          <button
            type="button"
            className="kart3d-touch-btn brake"
            onPointerDown={setKeyFlag('brake', true)}
            onPointerUp={setKeyFlag('brake', false)}
            onPointerCancel={setKeyFlag('brake', false)}
            onPointerLeave={setKeyFlag('brake', false)}
            aria-label="Freno"
          >
            ■
          </button>
          <button
            type="button"
            className="kart3d-touch-btn gas"
            onPointerDown={setKeyFlag('gas', true)}
            onPointerUp={setKeyFlag('gas', false)}
            onPointerCancel={setKeyFlag('gas', false)}
            onPointerLeave={setKeyFlag('gas', false)}
            aria-label="Acelerar"
          >
            ▲
          </button>
        </div>
      </div>

      <div className="kart3d-kb-hint">Teclado: WASD / Flechas · Espacio: Item · Shift: Derrape</div>
    </div>
  );
};
