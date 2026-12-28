import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Sun, Moon, Clock, RotateCcw } from 'lucide-react';
import type { EcosystemHandle, EcosystemProgress } from './EcosystemSVG';

interface Ecosystem3DProps {
  progress: EcosystemProgress;
  reducedMotion: boolean;
}

type DayMode = 'day' | 'night' | 'auto';

const ISLAND_R = 13.4;

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

/** Shared footprint radius so grass slab, rock cliff, pebbles & vines align seamlessly */
function islandFootprintScale(angle: number): number {
  return 1 + 0.055 * Math.cos(angle * 4 - Math.PI / 4);
}

/** Procedural blue-white grid texture for solar panels */
function createSolarGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#24508A';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#336AB0';
  ctx.fillRect(6, 6, 116, 54);
  ctx.strokeStyle = '#DCEBFA';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);
  ctx.lineWidth = 2.2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo((128 / 4) * i, 0);
    ctx.lineTo((128 / 4) * i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, (128 / 4) * i);
    ctx.lineTo(128, (128 / 4) * i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural scrolling water texture so the river flows visibly downstream */
function createFlowingWaterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#44A4C9');
  grad.addColorStop(0.5, '#68CCE8');
  grad.addColorStop(1, '#44A4C9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = 'rgba(240, 253, 255, 0.58)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 20; i++) {
    const x = (i * 39) % 256;
    const y = 14 + ((i * 27) % 100);
    const len = 26 + (i % 3) * 14;
    ctx.lineWidth = 2.2 + (i % 2) * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.5, y + (i % 2 === 0 ? 5 : -5), x + len, y);
    ctx.stroke();
    if (x + len > 256) {
      ctx.beginPath();
      ctx.moveTo(x - 256, y);
      ctx.quadraticCurveTo(x - 256 + len * 0.5, y + (i % 2 === 0 ? 5 : -5), x - 256 + len, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Flat ribbon BufferGeometry along a 3D curve — never clips or warps like scaled TubeGeometry */
function buildFlatRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  halfWidth: number,
  segments: number,
  yHeight: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const pt = curve.getPointAt(u);
    const tan = curve.getTangentAt(u).setY(0).normalize();
    const side = new THREE.Vector3().crossVectors(tan, up).normalize();

    const left = new THREE.Vector3().copy(pt).addScaledVector(side, -halfWidth);
    const right = new THREE.Vector3().copy(pt).addScaledVector(side, halfWidth);

    positions.push(left.x, yHeight, left.z);
    positions.push(right.x, yHeight, right.z);
    uvs.push(u * 5.5, 0);
    uvs.push(u * 5.5, 1);

    if (i < segments) {
      const base = i * 2;
      indices.push(base, base + 2, base + 1);
      indices.push(base + 1, base + 2, base + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Vertical sky dome shader for smooth Day <-> Sunset <-> Night transitions */
function createSkyDomeShader() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#9ED0D8') },
      midColor: { value: new THREE.Color('#D8EFEA') },
      bottomColor: { value: new THREE.Color('#F5F2E4') },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition).y;
        vec3 col = h > 0.0
          ? mix(midColor, topColor, pow(clamp(h, 0.0, 1.0), 0.7))
          : mix(midColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.65));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/** Sculpted floating low-poly rocky island with perfectly seated grass cap, pebbles, vines & roots */
function buildSculptedIslandBase(): { group: THREE.Group; grassMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();

  const rockGeo = new THREE.CylinderGeometry(ISLAND_R, 0.8, 7.6, 22, 5, false);
  const pos = rockGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i); // +3.8 top -> -3.8 bottom
    const z = pos.getZ(i);
    const normY = (y + 3.8) / 7.6; // 1 top, 0 bottom
    const ang = Math.atan2(z, x);
    const shape = islandFootprintScale(ang);

    const crag =
      normY > 0.94
        ? 1
        : 1 +
          Math.sin(ang * 5 + y * 0.65) * 0.065 +
          Math.cos(ang * 9 - y * 0.95) * 0.04;
    const taper = normY > 0.94 ? 1 : lerp(0.88, 1.0, normY);
    pos.setXYZ(i, x * shape * crag * taper, y, z * shape * crag * taper);
  }

  const nonIndexed = rockGeo.toNonIndexed();
  rockGeo.dispose();
  nonIndexed.computeVertexNormals();

  const p = nonIndexed.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const cTop = new THREE.Color('#9A724E');
  const cMid = new THREE.Color('#78573B');
  const cDeep = new THREE.Color('#523C2A');
  const cSlate = new THREE.Color('#665A50');
  const tmp = new THREE.Color();

  for (let i = 0; i < p.count; i += 3) {
    const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const h = Math.abs(Math.sin(cx * 1.6 + cy * 2.8 + cz * 1.4));
    const norm = clamp01((cy + 3.8) / 7.6);
    if (norm > 0.78) tmp.copy(cTop);
    else if (norm > 0.45) tmp.copy(h > 0.72 ? cSlate : cMid);
    else tmp.copy(h > 0.6 ? cSlate : cDeep);
    tmp.offsetHSL(0, 0, (h - 0.5) * 0.07);
    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = tmp.r;
      colors[(i + k) * 3 + 1] = tmp.g;
      colors[(i + k) * 3 + 2] = tmp.b;
    }
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const rockMesh = new THREE.Mesh(
    nonIndexed,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      flatShading: true,
    })
  );
  rockMesh.position.y = -4.35; // top face sits cleanly at y = -0.55
  rockMesh.receiveShadow = true;
  group.add(rockMesh);

  // Embedded stone pebbles tightly pressed INTO the cliff face (never floating!)
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: '#A29584',
    roughness: 0.9,
    flatShading: true,
  });
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + 0.1;
    const normY = 0.78 - (i % 3) * 0.12;
    const rAtY = lerp(0.8, ISLAND_R, normY) * islandFootprintScale(ang) * 0.94;
    const peb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (i % 2) * 0.14, 0), pebbleMat);
    peb.position.set(
      Math.cos(ang) * rAtY,
      -4.35 + (normY - 0.5) * 7.6,
      Math.sin(ang) * rAtY
    );
    peb.scale.set(1.15, 0.85, 0.95);
    group.add(peb);
  }

  // Hanging moss vines hugging the grass rim
  const vineMat = new THREE.MeshStandardMaterial({
    color: '#5B8F45',
    roughness: 0.9,
    flatShading: true,
  });
  [0.5, 1.05, 1.9, 2.35, 2.95, 3.8].forEach((ang, i) => {
    const len = 0.95 + (i % 3) * 0.4;
    const r = ISLAND_R * islandFootprintScale(ang) * 0.97;
    const vine = new THREE.Mesh(new THREE.ConeGeometry(0.28, len, 5), vineMat);
    vine.position.set(Math.cos(ang) * r, -0.58 - len * 0.4, Math.sin(ang) * r);
    vine.rotation.z = Math.PI;
    group.add(vine);
  });

  // Root tendrils rooted directly inside the rocky lower cliff
  const rootMat = new THREE.MeshStandardMaterial({
    color: '#5B3E26',
    roughness: 0.95,
    flatShading: true,
  });
  [0.85, 1.65, 2.25, 2.75, 4.1, 5.2].forEach((ang, i) => {
    const rStart = ISLAND_R * 0.48 * islandFootprintScale(ang);
    const sx = Math.cos(ang) * rStart;
    const sz = Math.sin(ang) * rStart;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, -3.6, sz),
      new THREE.Vector3(sx * 1.06, -5.2 - (i % 2) * 0.5, sz * 1.06),
      new THREE.Vector3(sx * 0.96, -6.7 - (i % 3) * 0.4, sz * 0.96),
    ]);
    const rGeo = new THREE.TubeGeometry(curve, 8, 0.08, 5, false);
    group.add(new THREE.Mesh(rGeo, rootMat));
  });

  // Flat-shaded grass cap whose TOP face sits at EXACTLY Y = 0.0!
  const grassGeo = new THREE.CylinderGeometry(ISLAND_R + 0.16, ISLAND_R - 0.08, 0.56, 22);
  const gPos = grassGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i);
    const y = gPos.getY(i);
    const z = gPos.getZ(i);
    const ang = Math.atan2(z, x);
    const s = islandFootprintScale(ang);
    gPos.setXYZ(i, x * s, y, z * s);
  }
  grassGeo.computeVertexNormals();
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#93C462',
    roughness: 0.9,
    flatShading: true,
  });
  const grassSlab = new THREE.Mesh(grassGeo, grassMat);
  grassSlab.position.y = -0.28; // top = 0.00, bottom = -0.56
  grassSlab.receiveShadow = true;
  group.add(grassSlab);

  return { group, grassMat };
}

/** Cozy low-poly eco-home with rooftop solar panel, rain barrel & night-lit windows */
function createEcoHouse(
  x: number,
  z: number,
  rotY: number,
  wallHex: string,
  roofHex: string,
  solarMat: THREE.Material,
  winMat: THREE.Material,
  scale = 1
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0.0, z);
  g.rotation.y = rotY;
  g.scale.setScalar(scale);

  const wallMat = new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.88, flatShading: true });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.85, flatShading: true });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#7D5132', roughness: 0.9, flatShading: true });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 1.25), wallMat);
  body.position.y = 0.525;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const shape = new THREE.Shape();
  shape.moveTo(-0.9, 0);
  shape.lineTo(0, 0.74);
  shape.lineTo(0.9, 0);
  shape.closePath();
  const rGeo = new THREE.ExtrudeGeometry(shape, { depth: 1.44, bevelEnabled: false });
  rGeo.translate(0, 0, -0.72);
  const roof = new THREE.Mesh(rGeo, roofMat);
  roof.position.y = 1.04;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Solar panel centered neatly on front-right slope
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.045, 0.96), solarMat);
  panel.position.set(0.41, 1.45, 0);
  panel.rotation.z = -0.688;
  panel.castShadow = true;
  g.add(panel);

  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.45, 0.22),
    new THREE.MeshStandardMaterial({ color: '#8F8980', flatShading: true })
  );
  chimney.position.set(-0.42, 1.56, -0.28);
  chimney.castShadow = true;
  g.add(chimney);

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.5, 0.05), woodMat);
  door.position.set(-0.22, 0.25, 0.635);
  g.add(door);

  const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.05), winMat);
  w1.position.set(0.34, 0.54, 0.635);
  g.add(w1);

  const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.32), winMat);
  w2.position.set(0.76, 0.54, 0);
  g.add(w2);

  const attic = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.05), winMat);
  attic.position.set(0, 1.32, 0.725);
  g.add(attic);

  // Rain barrel tucked right beside the house
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.125, 0.38, 8),
    new THREE.MeshStandardMaterial({ color: '#2F82B8', roughness: 0.6 })
  );
  barrel.position.set(-0.88, 0.19, 0.42);
  barrel.castShadow = true;
  g.add(barrel);

  return g;
}

/** Spinning low-poly wind turbine */
function createWindTurbine(x: number, y: number, z: number, height: number, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  const whiteMat = new THREE.MeshStandardMaterial({ color: '#F4F6F5', roughness: 0.5, flatShading: true });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.16, height, 8), whiteMat);
  mast.position.y = height / 2;
  mast.castShadow = true;
  g.add(mast);

  const nacelle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.48), whiteMat);
  nacelle.position.set(0, height + 0.04, 0.05);
  nacelle.castShadow = true;
  g.add(nacelle);

  const rotor = new THREE.Group();
  rotor.position.set(0, height + 0.04, 0.32);
  rotor.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), whiteMat));

  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI * 2) / 3;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.68, 0.04), whiteMat);
    blade.position.y = 0.88;
    blade.rotation.y = 0.18;
    blade.castShadow = true;
    arm.add(blade);
    rotor.add(arm);
  }
  g.add(rotor);
  return { group: g, rotor };
}

export const Ecosystem3D = forwardRef<EcosystemHandle, Ecosystem3DProps>(
  function Ecosystem3D({ progress, reducedMotion }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

    const progressRef = useRef<EcosystemProgress>(progress);
    const reducedRef = useRef<boolean>(reducedMotion);

    const [dayMode, setDayMode] = useState<DayMode>('day');
    const [timeOfDay, setTimeOfDay] = useState<number>(0.24);
    const dayModeRef = useRef<DayMode>(dayMode);
    const timeRef = useRef<number>(timeOfDay);
    const manualScrubRef = useRef<boolean>(false);

    progressRef.current = progress;
    reducedRef.current = reducedMotion;
    dayModeRef.current = dayMode;

    const handleTimeScrub = (val: number) => {
      manualScrubRef.current = true;
      setDayMode(val > 0.56 || val < 0.02 ? 'night' : 'day');
      setTimeOfDay(val);
      timeRef.current = val;
    };

    const handleResetCamera = () => {
      if (cameraRef.current && controlsRef.current) {
        cameraRef.current.position.set(21, 14.5, 28.5);
        controlsRef.current.target.set(0, 0.4, 0.2);
        controlsRef.current.update();
      }
    };

    useImperativeHandle(ref, () => ({
      async captureSnapshot(): Promise<string | null> {
        const renderer = rendererRef.current;
        if (!renderer) return null;
        return renderer.domElement.toDataURL('image/png');
      },
    }));

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const width = container.clientWidth || 960;
      const height = 540;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#CBE5E6');
      scene.fog = new THREE.Fog('#CBE5E6', 44, 110);

      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 200);
      camera.position.set(21, 14.5, 28.5);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        preserveDrawingBuffer: true,
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      rendererRef.current = renderer;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.maxPolarAngle = Math.PI / 2.02;
      controls.minDistance = 14;
      controls.maxDistance = 48;
      controls.target.set(0, 0.4, 0.2);
      controlsRef.current = controls;

      // Sky gradient dome + subtle drafting grid + night starfield
      const skyDomeMat = createSkyDomeShader();
      scene.add(new THREE.Mesh(new THREE.SphereGeometry(95, 24, 16), skyDomeMat));

      const gridHelper = new THREE.GridHelper(32, 16, '#84A393', '#ACC2B6');
      gridHelper.position.y = -8.4;
      if (Array.isArray(gridHelper.material)) {
        gridHelper.material.forEach((m) => {
          m.transparent = true;
          m.opacity = 0.2;
        });
      } else {
        gridHelper.material.transparent = true;
        gridHelper.material.opacity = 0.2;
      }
      scene.add(gridHelper);

      const starGeo = new THREE.BufferGeometry();
      const starPositions = new Float32Array(260 * 3);
      for (let i = 0; i < 260; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(Math.random() * 0.85);
        const r = 78;
        starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        starPositions[i * 3 + 1] = r * Math.cos(phi) + 4;
        starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
      const starMat = new THREE.PointsMaterial({ color: '#FFF9DF', size: 0.78, transparent: true, opacity: 0 });
      scene.add(new THREE.Points(starGeo, starMat));

      // Lighting
      const hemi = new THREE.HemisphereLight('#EAF7FF', '#7B7458', 1.05);
      scene.add(hemi);

      const sunLight = new THREE.DirectionalLight('#FFF3D1', 1.5);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 65;
      sunLight.shadow.camera.left = -18;
      sunLight.shadow.camera.right = 18;
      sunLight.shadow.camera.top = 18;
      sunLight.shadow.camera.bottom = -18;
      sunLight.shadow.bias = -0.0006;
      scene.add(sunLight);

      const moonLight = new THREE.DirectionalLight('#A6C8FF', 0);
      scene.add(moonLight);

      const fillLight = new THREE.DirectionalLight('#CCE8F2', 0.36);
      fillLight.position.set(-14, 7, -10);
      scene.add(fillLight);

      // Shared materials & animated textures
      const solarTex = createSolarGridTexture();
      const waterTex = createFlowingWaterTexture();
      const solarMat = new THREE.MeshStandardMaterial({
        map: solarTex,
        metalness: 0.3,
        roughness: 0.2,
        emissive: '#4FA3FF',
        emissiveIntensity: 0.04,
      });
      const winMat = new THREE.MeshStandardMaterial({
        color: '#8CBAD0',
        emissive: '#FFD06B',
        emissiveIntensity: 0.08,
        roughness: 0.2,
      });
      const lampBulbMat = new THREE.MeshStandardMaterial({
        color: '#FFF6CE',
        emissive: '#FFE07A',
        emissiveIntensity: 0.14,
      });
      const ledGreenMat = new THREE.MeshStandardMaterial({
        color: '#62D47F',
        emissive: '#42E86E',
        emissiveIntensity: 0.35,
      });
      const woodMat = new THREE.MeshStandardMaterial({ color: '#8A5C38', roughness: 0.92, flatShading: true });
      const poleMat = new THREE.MeshStandardMaterial({ color: '#647078', metalness: 0.35 });
      const railMat = new THREE.MeshStandardMaterial({ color: '#9DA5AB', roughness: 0.7 });
      const concreteMat = new THREE.MeshStandardMaterial({ color: '#D7DDD9', roughness: 0.85, flatShading: true });

      // ================================================================
      // 1. SCULPTED FLOATING ISLAND (Exact top plane at Y = 0.0)
      // ================================================================
      const { group: island, grassMat } = buildSculptedIslandBase();
      scene.add(island);

      // Two clean back hills (strictly behind river & rear road!)
      const hillMat = new THREE.MeshStandardMaterial({ color: '#8BBF5B', roughness: 0.9, flatShading: true });
      const rightHill = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.6, 1.45, 10), hillMat);
      rightHill.position.set(2.4, 0.725, -9.2);
      rightHill.scale.set(1.18, 1, 0.56);
      rightHill.receiveShadow = true;
      scene.add(rightHill);

      const leftHill = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 3.6, 1.12, 9), hillMat);
      leftHill.position.set(-5.8, 0.56, -8.6);
      leftHill.scale.set(1.1, 1, 0.62);
      leftHill.receiveShadow = true;
      scene.add(leftHill);

      // ================================================================
      // 2. DEDICATED FLAT-RIBBON FLOWING RIVER (NEVER clips roads/houses!)
      //    Runs cleanly EAST of the village loop (x = +3.6) straight under
      //    the ONE elevated front bridge (z = +4.0) into the front cove.
      // ================================================================
      const riverCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-2.6, 0, -8.4),
        new THREE.Vector3(-0.6, 0, -6.5),
        new THREE.Vector3(1.8, 0, -5.2),
        new THREE.Vector3(3.4, 0, -3.4),
        new THREE.Vector3(3.7, 0, -0.8),
        new THREE.Vector3(3.7, 0, 1.9),
        new THREE.Vector3(3.7, 0, 4.0), // straight under front bridge!
        new THREE.Vector3(3.9, 0, 6.4),
        new THREE.Vector3(4.3, 0, 8.6),
      ]);

      const bankMat = new THREE.MeshStandardMaterial({
        color: '#CEC4A0',
        roughness: 0.95,
        flatShading: true,
        side: THREE.DoubleSide,
      });
      const riverMat = new THREE.MeshStandardMaterial({
        map: waterTex,
        color: '#67CAE8',
        roughness: 0.16,
        metalness: 0.1,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
      });

      const bankGeo = buildFlatRibbonGeometry(riverCurve, 1.08, 64, 0.015);
      const riverGeo = buildFlatRibbonGeometry(riverCurve, 0.82, 64, 0.035);
      scene.add(new THREE.Mesh(bankGeo, bankMat));
      scene.add(new THREE.Mesh(riverGeo, riverMat));

      // Front calm cove where the river opens up (strictly south-east of bridge, west of treatment plant)
      const coveBank = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.55, 0.03, 18), bankMat);
      coveBank.position.set(4.3, 0.01, 8.7);
      scene.add(coveBank);
      const coveWater = new THREE.Mesh(new THREE.CylinderGeometry(2.22, 2.22, 0.04, 18), riverMat);
      coveWater.position.set(4.3, 0.025, 8.7);
      scene.add(coveWater);

      // Animated white foam streaks riding strictly on top of the flat river ribbon (y = 0.055)
      const rippleMat = new THREE.MeshBasicMaterial({ color: '#F0FDFF', transparent: true, opacity: 0.88 });
      const riverRipples: THREE.Mesh[] = [];
      for (let i = 0; i < 14; i++) {
        const rip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.015, 0.1), rippleMat);
        scene.add(rip);
        riverRipples.push(rip);
      }

      // Wooden pier extending cleanly from east bank (x=6.1) into cove (x=4.8)
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.72), woodMat);
      pier.position.set(5.45, 0.22, 8.55);
      pier.castShadow = true;
      scene.add(pier);
      [
        [4.85, 8.28],
        [4.85, 8.82],
        [5.95, 8.28],
        [5.95, 8.82],
      ].forEach(([px, pz]) => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.34, 6), woodMat);
        p.position.set(px, 0.09, pz);
        scene.add(p);
      });

      // Front-center wetland pond (separate from cove, clear of front avenue)
      const pondBank = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.03, 14), bankMat);
      pondBank.position.set(-0.6, 0.01, 8.4);
      pondBank.scale.set(1.2, 1, 0.78);
      scene.add(pondBank);
      const pondWater = new THREE.Mesh(
        new THREE.CylinderGeometry(1.85, 1.85, 0.04, 14),
        new THREE.MeshStandardMaterial({ color: '#72BEC2', roughness: 0.2, transparent: true, opacity: 0.92 })
      );
      pondWater.position.set(-0.6, 0.025, 8.4);
      pondWater.scale.set(1.2, 1, 0.78);
      scene.add(pondWater);

      const lilyMat = new THREE.MeshStandardMaterial({ color: '#6AA84F', flatShading: true });
      [
        [-1.3, 8.1],
        [-0.5, 8.65],
        [0.15, 8.25],
      ].forEach(([lx, lz]) => {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 7), lilyMat);
        pad.position.set(lx, 0.06, lz);
        scene.add(pad);
      });
      const reedMat = new THREE.MeshStandardMaterial({ color: '#4B7D3C', flatShading: true });
      for (let i = 0; i < 8; i++) {
        const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.034, 0.65, 5), reedMat);
        reed.position.set(-2.0 + (i % 4) * 0.22, 0.34, 7.75 + Math.floor(i / 4) * 1.1);
        reed.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.1;
        scene.add(reed);
      }

      // ================================================================
      // 3. CLEAN ROAD LOOP (West of river!) + ONE FRONT BRIDGE OVER RIVER
      //    Loop corners: (-5.0, -3.2) <-> (1.8, -3.2) <-> (1.8, 4.0) <-> (-5.0, 4.0)
      // ================================================================
      const sidewalkMat = new THREE.MeshStandardMaterial({ color: '#DFDCD2', roughness: 0.94 });
      const roadMat = new THREE.MeshStandardMaterial({ color: '#65696E', roughness: 0.95 });
      const dashMat = new THREE.MeshBasicMaterial({ color: '#F5F4EE' });

      const addRoad = (x: number, z: number, w: number, d: number, alongX: boolean, dashes: number, y = 0.05) => {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(w + 0.44, 0.06, d + 0.44), sidewalkMat);
        sw.position.set(x, y - 0.02, z);
        sw.receiveShadow = true;
        scene.add(sw);

        const rd = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), roadMat);
        rd.position.set(x, y, z);
        rd.receiveShadow = true;
        scene.add(rd);

        for (let i = 0; i < dashes; i++) {
          const off = (i - (dashes - 1) / 2) * ((alongX ? w : d) / dashes);
          const dash = new THREE.Mesh(
            new THREE.BoxGeometry(alongX ? 0.5 : 0.075, 0.015, alongX ? 0.075 : 0.5),
            dashMat
          );
          dash.position.set(x + (alongX ? off : 0), y + 0.048, z + (alongX ? 0 : off));
          scene.add(dash);
        }
      };

      // West & Center village loop roads (completely clear of river!)
      addRoad(-1.6, -3.2, 7.6, 1.24, true, 6); // Rear loop road (-5.4..2.2)
      addRoad(-5.0, 0.4, 1.24, 8.2, false, 6); // West loop road (-3.7..4.5)
      addRoad(1.8, 0.4, 1.24, 8.2, false, 6); // East loop road (-3.7..4.5)
      // Front avenue split cleanly left of bridge, elevated bridge across river, right of bridge!
      addRoad(-3.6, 4.0, 11.4, 1.28, true, 8); // West side (-9.3..2.1)
      addRoad(7.9, 4.0, 5.4, 1.28, true, 4); // East side (5.2..10.6)

      // Dedicated Elevated Bridge crossing cleanly OVER the river (x: 2.25..5.15, z: 4.0)
      const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.16, 1.66), sidewalkMat);
      bridgeDeck.position.set(3.7, 0.24, 4.0);
      bridgeDeck.castShadow = true;
      bridgeDeck.receiveShadow = true;
      scene.add(bridgeDeck);
      const bridgeAsphalt = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.08, 1.26), roadMat);
      bridgeAsphalt.position.set(3.7, 0.31, 4.0);
      scene.add(bridgeAsphalt);
      [-0.78, 0.78].forEach((rz) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.28, 0.1), railMat);
        rail.position.set(3.7, 0.46, 4.0 + rz);
        rail.castShadow = true;
        scene.add(rail);
      });
      // Smooth bridge ramps connecting road height (0.05) -> bridge height (0.31)
      const rampGeoL = new THREE.BoxGeometry(0.86, 0.1, 1.28);
      const rampL = new THREE.Mesh(rampGeoL, roadMat);
      rampL.position.set(1.98, 0.18, 4.0);
      rampL.rotation.z = 0.29;
      scene.add(rampL);
      const rampR = new THREE.Mesh(rampGeoL, roadMat);
      rampR.position.set(5.42, 0.18, 4.0);
      rampR.rotation.z = -0.29;
      scene.add(rampR);

      // Clean white crosswalks away from bridge
      for (let i = -2; i <= 2; i++) {
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.015, 0.96), dashMat);
        c1.position.set(-4.0 + i * 0.23, 0.1, 4.0);
        scene.add(c1);
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.015, 0.96), dashMat);
        c2.position.set(6.4 + i * 0.23, 0.1, 4.0);
        scene.add(c2);
      }

      // ================================================================
      // 4. PROPERLY SPACED ECO-VILLAGE (5 homes, ZERO overlap!)
      // ================================================================
      // 3 homes cleanly spaced inside the loop interior (x: -4.1..+0.9, z: -2.2..+3.0)
      scene.add(createEcoHouse(-3.0, -0.8, 0, '#F5F2EB', '#5D6E7E', solarMat, winMat, 0.92));
      scene.add(createEcoHouse(-0.35, -0.8, 0, '#F2EEE6', '#5F7080', solarMat, winMat, 0.92));
      scene.add(createEcoHouse(-1.7, 1.85, 0, '#F5DEC0', '#C87849', solarMat, winMat, 0.94));
      // 2 homes cleanly outside the loop (clear of roads & river!)
      scene.add(createEcoHouse(-3.3, -5.2, 0.12, '#F4F1EA', '#5E707F', solarMat, winMat, 0.92));
      scene.add(createEcoHouse(-7.1, -1.8, Math.PI / 2, '#F2EEE6', '#5C6D7D', solarMat, winMat, 0.92));

      // ================================================================
      // 5. RENEWABLE ENERGY RIDGE (4 spinning wind turbines + solar farm + batteries + power lines)
      // ================================================================
      const turbines = [
        createWindTurbine(0.2, 1.44, -9.1, 3.6, 0.96),
        createWindTurbine(2.4, 1.46, -9.3, 4.1, 1.02),
        createWindTurbine(4.6, 1.42, -8.9, 3.5, 0.94),
        createWindTurbine(-5.8, 1.12, -8.5, 3.25, 0.9),
      ];
      turbines.forEach((t) => scene.add(t.group));

      // Solar farm array (2×4 panels, cleanly south-east of back hill)
      const solarFarm = new THREE.Group();
      solarFarm.position.set(6.4, 0.0, -4.6);
      solarFarm.rotation.y = -0.35;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          const px = (c - 1.5) * 1.1;
          const pz = (r - 0.5) * 1.12;
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.56, 6), poleMat);
          p.position.set(px, 0.28, pz);
          solarFarm.add(p);
          const panel = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.82), solarMat);
          panel.position.set(px, 0.58, pz);
          panel.rotation.x = 0.5;
          panel.castShadow = true;
          solarFarm.add(panel);
        }
      }
      scene.add(solarFarm);

      // Battery storage units cleanly east of river
      [5.4, 6.5].forEach((bx) => {
        const bat = new THREE.Mesh(
          new THREE.BoxGeometry(0.84, 0.72, 0.62),
          new THREE.MeshStandardMaterial({ color: '#E2EBE3', roughness: 0.6, flatShading: true })
        );
        bat.position.set(bx, 0.36, -1.65);
        bat.castShadow = true;
        scene.add(bat);
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.04), ledGreenMat);
        led.position.set(bx, 0.58, -1.33);
        scene.add(led);
      });

      // Power poles & sagging lines running neatly from solar farm -> EV hub
      const wireMat = new THREE.LineBasicMaterial({ color: '#465157', transparent: true, opacity: 0.72 });
      const powerPoles = [
        [7.7, -2.5],
        [8.7, -1.0],
        [9.2, 0.7],
      ];
      powerPoles.forEach(([px, pz], idx) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.25, 6), woodMat);
        pole.position.set(px, 1.12, pz);
        pole.castShadow = true;
        scene.add(pole);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.06), woodMat);
        arm.position.set(px, 2.08, pz);
        arm.rotation.y = 0.65;
        scene.add(arm);
        if (idx < powerPoles.length - 1) {
          const [nx, nz] = powerPoles[idx + 1];
          const wCurve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(px, 2.08, pz),
            new THREE.Vector3((px + nx) / 2, 1.72, (pz + nz) / 2),
            new THREE.Vector3(nx, 2.08, nz)
          );
          scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(wCurve.getPoints(12)), wireMat));
        }
      });

      // ================================================================
      // 6. FRONT-RIGHT EV CHARGING HUB (East of river, north of Front Ave!)
      // ================================================================
      const evPad = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.04, 3.0), sidewalkMat);
      evPad.position.set(7.7, 0.02, 1.45);
      evPad.receiveShadow = true;
      scene.add(evPad);

      const evBuilding = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 1.05, 1.2),
        new THREE.MeshStandardMaterial({ color: '#EDF0EC', roughness: 0.75, flatShading: true })
      );
      evBuilding.position.set(7.7, 0.56, 0.65);
      evBuilding.castShadow = true;
      scene.add(evBuilding);
      const evSign = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.05), ledGreenMat);
      evSign.position.set(7.7, 0.88, 1.26);
      scene.add(evSign);

      [6.95, 8.45].forEach((cx, i) => {
        const charger = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.64, 0.16),
          new THREE.MeshStandardMaterial({ color: '#E6EAE5', roughness: 0.5 })
        );
        charger.position.set(cx, 0.36, 1.55);
        charger.castShadow = true;
        scene.add(charger);
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.04), ledGreenMat);
        led.position.set(cx, 0.56, 1.64);
        scene.add(led);

        const ev = new THREE.Group();
        ev.position.set(cx, 0.2, 2.22);
        const eb = new THREE.Mesh(
          new THREE.BoxGeometry(0.62, 0.26, 0.84),
          new THREE.MeshStandardMaterial({ color: i === 0 ? '#6EB856' : '#F4F5F2', roughness: 0.45 })
        );
        eb.castShadow = true;
        ev.add(eb);
        const ec = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.22, 0.46),
          new THREE.MeshStandardMaterial({ color: '#B4D7E4', roughness: 0.2 })
        );
        ec.position.set(0, 0.2, -0.04);
        ev.add(ec);
        scene.add(ev);
      });

      // ================================================================
      // 7. RIGHT-SIDE WATER TREATMENT PLANT (South-East, clear of road & cove!)
      // ================================================================
      const wtPad = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.04, 3.3), sidewalkMat);
      wtPad.position.set(8.8, 0.02, 6.85);
      wtPad.receiveShadow = true;
      scene.add(wtPad);

      const treatWaterMat = new THREE.MeshStandardMaterial({ color: '#5ABBD9', roughness: 0.18 });
      const clarifierArms: THREE.Object3D[] = [];
      [
        [9.85, 6.1],
        [9.85, 7.65],
      ].forEach(([tx, tz]) => {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.44, 14), concreteMat);
        tank.position.set(tx, 0.25, tz);
        tank.castShadow = true;
        scene.add(tank);
        const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.4, 14), treatWaterMat);
        tw.position.set(tx, 0.29, tz);
        scene.add(tw);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.05, 0.08), railMat);
        arm.position.set(tx, 0.52, tz);
        scene.add(arm);
        clarifierArms.push(arm);
      });

      [
        [7.4, 6.2],
        [7.4, 7.45],
      ].forEach(([bx, bz]) => {
        const basin = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.38, 0.92), concreteMat);
        basin.position.set(bx, 0.22, bz);
        basin.castShadow = true;
        scene.add(basin);
        const bw = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.34, 0.72), treatWaterMat);
        bw.position.set(bx, 0.26, bz);
        scene.add(bw);
      });

      // Elevated water tower standing cleanly north-east of treatment basins
      const wtGroup = new THREE.Group();
      wtGroup.position.set(8.6, 0.04, 5.75);
      [
        [-0.24, -0.24],
        [0.24, -0.24],
        [-0.24, 0.24],
        [0.24, 0.24],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 1.25, 6), railMat);
        leg.position.set(lx, 0.62, lz);
        wtGroup.add(leg);
      });
      const wtTank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.48, 0.48, 0.7, 12),
        new THREE.MeshStandardMaterial({ color: '#E8EEEA', roughness: 0.5 })
      );
      wtTank.position.y = 1.5;
      wtTank.castShadow = true;
      wtGroup.add(wtTank);
      const wtCap = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.28, 12), railMat);
      wtCap.position.y = 1.98;
      wtGroup.add(wtCap);
      scene.add(wtGroup);

      // ================================================================
      // 8. LEFT-SIDE RECYCLING DEPOT & COMMUNITY GARDEN (ZERO overlap!)
      // ================================================================
      const depotPad = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.04, 2.5), sidewalkMat);
      depotPad.position.set(-8.2, 0.02, 1.0);
      scene.add(depotPad);

      const depot = new THREE.Group();
      depot.position.set(-8.4, 0.04, 1.0);
      const shed = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 1.12, 1.55),
        new THREE.MeshStandardMaterial({ color: '#E8E9E4', roughness: 0.8, flatShading: true })
      );
      shed.position.y = 0.56;
      shed.castShadow = true;
      depot.add(shed);
      const shedRoof = new THREE.Mesh(
        new THREE.BoxGeometry(2.15, 0.12, 1.78),
        new THREE.MeshStandardMaterial({ color: '#6E7C84', roughness: 0.6 })
      );
      shedRoof.position.y = 1.18;
      depot.add(shedRoof);

      // 3 crisp sorted bins (green, blue, amber) facing the road
      ['#42A858', '#2F7FC1', '#E5A822'].forEach((c, idx) => {
        const b = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.54, 0.36),
          new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, flatShading: true })
        );
        b.position.set(1.26, 0.27, -0.48 + idx * 0.48);
        b.castShadow = true;
        depot.add(b);
      });
      scene.add(depot);

      // Community raised-bed vegetable garden (south-west, clear of front road)
      const soilBedMat = new THREE.MeshStandardMaterial({ color: '#704E35', roughness: 0.96 });
      const vegMat = new THREE.MeshStandardMaterial({ color: '#5BA345', flatShading: true });
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          const bx = -7.6 + c * 1.24;
          const bz = 5.95 + r * 1.1;
          const frame = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.2, 0.8), woodMat);
          frame.position.set(bx, 0.1, bz);
          frame.castShadow = true;
          scene.add(frame);
          const soil = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.68), soilBedMat);
          soil.position.set(bx, 0.11, bz);
          scene.add(soil);
          for (let v = 0; v < 3; v++) {
            const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), vegMat);
            tuft.position.set(bx - 0.26 + v * 0.26, 0.28, bz);
            scene.add(tuft);
          }
        }
      }

      // Rear-left plowed farm field + grazing sheep
      const farmField = new THREE.Group();
      farmField.position.set(-7.6, 0.06, -4.6);
      farmField.rotation.y = 0.22;
      for (let i = 0; i < 6; i++) {
        const furrow = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 0.1, 0.26),
          i % 2 === 0 ? soilBedMat : vegMat
        );
        furrow.position.set(0, 0, (i - 2.5) * 0.4);
        farmField.add(furrow);
      }
      scene.add(farmField);

      const sheepMat = new THREE.MeshStandardMaterial({ color: '#F6F4EC', flatShading: true });
      [
        [-9.8, -2.5],
        [-9.2, -1.6],
        [-10.2, -1.2],
      ].forEach(([sx, sz]) => {
        const sh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), sheepMat);
        sh.position.set(sx, 0.2, sz);
        sh.scale.set(1.25, 0.9, 0.9);
        scene.add(sh);
      });

      // ================================================================
      // 9. SOLAR STREETLAMPS (glow warmly at night!)
      // ================================================================
      const lampLights: THREE.PointLight[] = [];
      [
        [-4.2, 3.1],
        [-1.2, 3.1],
        [1.1, 3.1],
        [5.9, 3.1],
        [8.4, 3.1],
        [-3.4, -2.3],
        [0.4, -2.3],
      ].forEach(([lx, lz], i) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 1.25, 6), poleMat);
        pole.position.set(lx, 0.62, lz);
        scene.add(pole);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), lampBulbMat);
        bulb.position.set(lx, 1.28, lz);
        scene.add(bulb);
        if (i < 4) {
          const pl = new THREE.PointLight('#FFD77A', 0, 6);
          pl.position.set(lx, 1.4, lz);
          scene.add(pl);
          lampLights.push(pl);
        }
      });

      // ================================================================
      // 10. LUSH TREES (Placed strictly in open grass margins!)
      // ================================================================
      const treeList: { group: THREE.Group; baseScale: number }[] = [];
      const addRoundTree = (x: number, z: number, s: number, col: string, yOff = 0) => {
        const g = new THREE.Group();
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.95, 6), woodMat);
        tr.position.y = 0.475;
        tr.castShadow = true;
        g.add(tr);
        const cr = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.62, 0),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, flatShading: true })
        );
        cr.position.y = 1.18;
        cr.castShadow = true;
        g.add(cr);
        g.position.set(x, yOff, z);
        g.scale.setScalar(s);
        scene.add(g);
        treeList.push({ group: g, baseScale: s });
      };

      const addPine = (x: number, z: number, s: number, col: string, yOff = 0) => {
        const g = new THREE.Group();
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.85, 6), woodMat);
        tr.position.y = 0.425;
        tr.castShadow = true;
        g.add(tr);
        const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.86, flatShading: true });
        [
          { y: 1.0, r: 0.65, h: 0.92 },
          { y: 1.52, r: 0.5, h: 0.8 },
          { y: 1.98, r: 0.34, h: 0.68 },
        ].forEach((t) => {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 7), mat);
          cone.position.y = t.y;
          cone.castShadow = true;
          g.add(cone);
        });
        g.position.set(x, yOff, z);
        g.scale.setScalar(s);
        scene.add(g);
        treeList.push({ group: g, baseScale: s });
      };

      // West & NW forest edge
      addPine(-10.4, -4.4, 1.05, '#468248');
      addPine(-9.6, -5.8, 0.94, '#4D8E4F');
      addPine(-8.4, -7.2, 0.98, '#447A46');
      addPine(-10.8, 2.2, 0.96, '#468248');
      addPine(-10.2, 3.8, 0.88, '#4E8C4D');
      addRoundTree(-10.1, 5.4, 0.86, '#84B752');

      // Back ridge pines & broadleaf accents
      addPine(-3.8, -7.6, 0.92, '#468248', 0.25);
      addRoundTree(-1.8, -8.2, 0.85, '#7DB050', 0.15);
      addRoundTree(7.8, -7.2, 0.9, '#85B652');
      addRoundTree(9.6, -3.8, 0.86, '#72A84C');

      // Front lawn accents
      addRoundTree(-3.4, 8.6, 0.8, '#84B752');
      addRoundTree(2.0, 9.6, 0.78, '#76AC4E');
      addPine(11.0, 2.2, 0.88, '#468248');
      addPine(11.4, 3.8, 0.82, '#4E8C4D');

      // Litter items sitting strictly on the asphalt loop (hide as street actions complete)
      const litterItems: THREE.Mesh[] = [];
      [
        [-4.2, 0.12, 3.8],
        [-2.2, 0.12, 4.2],
        [0.1, 0.12, 3.9],
        [-5.0, 0.12, 1.2],
        [1.8, 0.12, -0.5],
        [-1.8, 0.12, -3.2],
      ].forEach(([lx, ly, lz], i) => {
        const piece = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.1, 0.16),
          new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#E2DFD6' : '#C98A7A', flatShading: true })
        );
        piece.position.set(lx, ly, lz);
        piece.rotation.y = i * 0.7;
        scene.add(piece);
        litterItems.push(piece);
      });

      // ================================================================
      // 11. CARS DRIVING STRICTLY ON THE CLEAN VILLAGE LOOP (NEVER IN RIVER!)
      // ================================================================
      const carLoop = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(-5.0, 0.22, 4.0),
          new THREE.Vector3(1.8, 0.22, 4.0),
          new THREE.Vector3(1.8, 0.22, -3.2),
          new THREE.Vector3(-5.0, 0.22, -3.2),
        ],
        true,
        'catmullrom',
        0.08 // tight corners so cars stay right on the asphalt!
      );
      const movingCars: { mesh: THREE.Group; offset: number; speed: number }[] = [];
      ['#56A7CC', '#F4F5F1', '#6EBE58'].forEach((color, idx) => {
        const cg = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(0.54, 0.22, 0.88),
          new THREE.MeshStandardMaterial({ color, roughness: 0.4 })
        );
        body.castShadow = true;
        cg.add(body);
        const top = new THREE.Mesh(
          new THREE.BoxGeometry(0.44, 0.18, 0.46),
          new THREE.MeshStandardMaterial({ color: '#CBE4EE', roughness: 0.2 })
        );
        top.position.set(0, 0.18, -0.04);
        cg.add(top);
        scene.add(cg);
        movingCars.push({ mesh: cg, offset: idx / 3, speed: 0.046 });
      });

      // ================================================================
      // 12. VISIBLE ORBITING SUN, MOON, DRIFTING CLOUDS & BIRDS
      // ================================================================
      const sunOrb = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.5, 1),
        new THREE.MeshBasicMaterial({ color: '#FFF0A8' })
      );
      sunOrb.add(
        new THREE.Mesh(
          new THREE.SphereGeometry(2.55, 16, 16),
          new THREE.MeshBasicMaterial({ color: '#FFE394', transparent: true, opacity: 0.28, depthWrite: false })
        )
      );
      scene.add(sunOrb);

      const moonOrb = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.15, 1),
        new THREE.MeshBasicMaterial({ color: '#E8F0FF' })
      );
      scene.add(moonOrb);

      const cloudMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.94, flatShading: true });
      const clouds: { group: THREE.Group; speed: number; baseY: number; z: number }[] = [];
      [
        { x: -12, y: 7.4, z: -8.5, s: 1.25, speed: 0.62 },
        { x: -2.0, y: 9.0, z: -11.5, s: 1.1, speed: 0.48 },
        { x: 7.5, y: 7.8, z: -9.5, s: 1.32, speed: 0.56 },
        { x: 16, y: 6.9, z: -4.5, s: 0.95, speed: 0.7 },
        { x: -18, y: 8.2, z: -3.5, s: 1.0, speed: 0.44 },
      ].forEach((cfg) => {
        const cg = new THREE.Group();
        const p1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), cloudMat);
        const p2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 0), cloudMat);
        p2.position.set(1.0, -0.14, 0.12);
        const p3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 0), cloudMat);
        p3.position.set(-0.96, -0.16, -0.08);
        cg.add(p1, p2, p3);
        cg.position.set(cfg.x, cfg.y, cfg.z);
        cg.scale.setScalar(cfg.s);
        scene.add(cg);
        clouds.push({ group: cg, speed: cfg.speed, baseY: cfg.y, z: cfg.z });
      });

      const birdMat = new THREE.MeshBasicMaterial({ color: '#394D54', side: THREE.DoubleSide });
      const birds: { group: THREE.Group; offset: number; rad: number; height: number }[] = [];
      for (let i = 0; i < 4; i++) {
        const bg = new THREE.Group();
        const wl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.1), birdMat);
        wl.position.x = -0.17;
        const wr = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.1), birdMat);
        wr.position.x = 0.17;
        bg.add(wl, wr);
        scene.add(bg);
        birds.push({ group: bg, offset: i * 1.4, rad: 7.5 + i * 1.3, height: 5.8 + (i % 2) * 1.0 });
      }

      // Reusable colors for smooth Day <-> Sunset <-> Night sky blend
      const cDayTop = new THREE.Color('#9ED0D8');
      const cDayMid = new THREE.Color('#D5EBE8');
      const cDayBot = new THREE.Color('#F5F2E4');
      const cDuskTop = new THREE.Color('#47578A');
      const cDuskMid = new THREE.Color('#E39A6D');
      const cDuskBot = new THREE.Color('#F2C58D');
      const cNightTop = new THREE.Color('#0E1B33');
      const cNightMid = new THREE.Color('#1B2F4F');
      const cNightBot = new THREE.Color('#273E59');
      const workTop = new THREE.Color();
      const workMid = new THREE.Color();
      const workBot = new THREE.Color();
      const grassBase = new THREE.Color();

      let animId = 0;
      let lastUIUpdate = 0;
      const clock = new THREE.Clock();

      const animate = () => {
        animId = requestAnimationFrame(animate);
        const dt = Math.min(0.05, clock.getDelta());
        const elapsed = clock.elapsedTime;
        const p = progressRef.current;

        if (dayModeRef.current === 'auto' && !reducedRef.current) {
          timeRef.current = (timeRef.current + dt * 0.032) % 1;
        } else if (!manualScrubRef.current && dayModeRef.current === 'day' && !reducedRef.current) {
          const targetDay = 0.24 + Math.sin(elapsed * 0.14) * 0.12;
          timeRef.current = lerp(timeRef.current, targetDay, 0.04);
        } else if (!manualScrubRef.current && dayModeRef.current === 'night' && !reducedRef.current) {
          const targetNight = 0.75 + Math.sin(elapsed * 0.12) * 0.08;
          timeRef.current = lerp(timeRef.current, targetNight, 0.04);
        }

        if (dayModeRef.current === 'auto' && elapsed - lastUIUpdate > 0.16) {
          lastUIUpdate = elapsed;
          setTimeOfDay(timeRef.current);
        }

        const t = timeRef.current;
        const angle = t * Math.PI * 2;
        const sunElev = Math.sin(angle);
        // Sun & moon framed visibly inside upper sky behind the island
        sunOrb.position.set(Math.cos(angle) * 16, Math.max(-12, sunElev * 7.8 + 2.4), -15);
        moonOrb.position.set(-Math.cos(angle) * 16, Math.max(-12, -sunElev * 7.8 + 2.4), -15);

        sunLight.position.copy(sunOrb.position).add(new THREE.Vector3(6, 10, 12));
        moonLight.position.copy(moonOrb.position).add(new THREE.Vector3(-4, 8, 8));

        const dayWeight = clamp01((sunElev + 0.15) / 0.65);
        const duskWeight = Math.exp(-Math.pow(sunElev / 0.22, 2));

        workTop.copy(cNightTop).lerp(cDayTop, dayWeight).lerp(cDuskTop, duskWeight * 0.6);
        workMid.copy(cNightMid).lerp(cDayMid, dayWeight).lerp(cDuskMid, duskWeight * 0.65);
        workBot.copy(cNightBot).lerp(cDayBot, dayWeight).lerp(cDuskBot, duskWeight * 0.5);

        skyDomeMat.uniforms.topColor.value.copy(workTop);
        skyDomeMat.uniforms.midColor.value.copy(workMid);
        skyDomeMat.uniforms.bottomColor.value.copy(workBot);
        scene.background = workMid.clone();
        if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(workMid);

        sunLight.intensity = lerp(0, 1.55 + p.sky * 0.25, dayWeight);
        moonLight.intensity = lerp(0.55, 0, dayWeight);
        hemi.intensity = lerp(0.3, 1.08, dayWeight);
        fillLight.intensity = lerp(0.16, 0.4, dayWeight);

        const nightGlow = 1 - dayWeight;
        winMat.emissiveIntensity = lerp(0.08 + p.solar * 0.25, 1.3, nightGlow);
        lampBulbMat.emissiveIntensity = lerp(0.14, 1.65, nightGlow);
        lampLights.forEach((pl) => (pl.intensity = lerp(0, 2.4, nightGlow)));
        ledGreenMat.emissiveIntensity = lerp(0.28, 1.25, nightGlow);
        solarMat.emissiveIntensity = lerp(0.02 + p.solar * 0.22, 0.15, nightGlow);

        cloudMat.color
          .set('#FFFFFF')
          .lerp(new THREE.Color('#FFD2B2'), duskWeight * 0.55)
          .lerp(new THREE.Color('#667BA1'), nightGlow * 0.72);
        starMat.opacity = clamp01((nightGlow - 0.25) / 0.6);

        grassBase.set('#9BAE8C').lerp(new THREE.Color('#93C462'), (p.trees + p.streets) / 2);
        grassMat.color.copy(grassBase);
        riverMat.color.set('#5A8C96').lerp(new THREE.Color('#62C7E8'), p.river);

        const visibleLitter = Math.round((1 - p.streets) * litterItems.length);
        litterItems.forEach((m, i) => (m.visible = i < visibleLitter));

        treeList.forEach(({ group, baseScale }, idx) => {
          group.scale.setScalar(baseScale * lerp(0.86, 1.05, p.trees));
          if (!reducedRef.current) {
            group.rotation.z = Math.sin(elapsed * 1.15 + idx * 0.8) * 0.016;
          }
        });

        if (!reducedRef.current) {
          waterTex.offset.x -= dt * (0.28 + p.river * 0.24);
          riverRipples.forEach((rip, i) => {
            const rt = ((i / riverRipples.length) + elapsed * (0.075 + p.river * 0.04)) % 1;
            const pt = riverCurve.getPointAt(rt);
            const tan = riverCurve.getTangentAt(rt);
            rip.position.set(pt.x, 0.055, pt.z);
            rip.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI / 2;
          });
          const turbSpeed = 1.65 + p.solar * 1.15;
          turbines.forEach(({ rotor }, idx) => (rotor.rotation.z -= dt * (turbSpeed + idx * 0.08)));
          clarifierArms.forEach((arm, idx) => (arm.rotation.y += dt * (idx === 0 ? 0.45 : -0.38)));
          clouds.forEach((c) => {
            c.group.position.x += dt * c.speed;
            c.group.position.y = c.baseY + Math.sin(elapsed * 0.45 + c.z) * 0.14;
            if (c.group.position.x > 22) c.group.position.x = -22;
          });
          movingCars.forEach((car) => {
            const ct = (car.offset + elapsed * car.speed) % 1;
            car.mesh.position.copy(carLoop.getPointAt(ct));
            car.mesh.lookAt(carLoop.getPointAt((ct + 0.01) % 1));
          });
          birds.forEach((b) => {
            const ba = elapsed * 0.5 + b.offset;
            b.group.position.set(
              Math.cos(ba) * b.rad,
              b.height + Math.sin(elapsed * 2 + b.offset) * 0.18,
              Math.sin(ba) * b.rad - 2
            );
            b.group.rotation.y = -ba;
            b.group.visible = dayWeight > 0.2;
          });
        } else {
          riverRipples.forEach((rip, i) => {
            const rt = i / riverRipples.length;
            const pt = riverCurve.getPointAt(rt);
            const tan = riverCurve.getTangentAt(rt);
            rip.position.set(pt.x, 0.055, pt.z);
            rip.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI / 2;
          });
          movingCars.forEach((car) => {
            car.mesh.position.copy(carLoop.getPointAt(car.offset));
            car.mesh.lookAt(carLoop.getPointAt((car.offset + 0.01) % 1));
          });
        }

        controls.update();
        renderer.render(scene, camera);
      };

      animate();

      const handleResize = () => {
        if (!container) return;
        const nw = container.clientWidth || 960;
        camera.aspect = nw / height;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, height);
      };
      window.addEventListener('resize', handleResize);

      return () => {
        cancelAnimationFrame(animId);
        window.removeEventListener('resize', handleResize);
        controls.dispose();
        solarTex.dispose();
        waterTex.dispose();
        skyDomeMat.dispose();
        starGeo.dispose();
        starMat.dispose();
        renderer.dispose();
        rendererRef.current = null;
        controlsRef.current = null;
        cameraRef.current = null;
      };
    }, []);

    const isNight = timeOfDay > 0.56 || timeOfDay < 0.02;

    return (
      <div className="relative w-full overflow-hidden rounded-2xl border border-[#C6DDD4] bg-[#CBE5E8] shadow-inner">
        <div
          ref={containerRef}
          role="img"
          aria-label="Interactive low-poly 3D EcoAssist island with aligned roads, single bridge over flowing river, spaced solar homes, spinning wind turbines, solar farm, recycling depot, raised-bed garden, water treatment plant, EV hub, moving clouds, orbiting sun and moon, and day-night cycle."
          className="h-[540px] w-full cursor-grab active:cursor-grabbing"
        />

        <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 rounded-full border border-white/70 bg-white/85 px-3 py-1 text-[11px] font-medium text-[#1B3227] shadow-sm backdrop-blur-sm">
          <span>3D Integrated Ecosystem · Drag to orbit · Scroll to zoom</span>
        </div>

        <div className="absolute top-3 right-3 flex flex-wrap items-center gap-1.5">
          <div
            role="group"
            aria-label="Day and night cycle"
            className="inline-flex items-center rounded-full border border-white/75 bg-white/90 p-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-sm"
          >
            <button
              type="button"
              onClick={() => {
                manualScrubRef.current = false;
                setDayMode('day');
                setTimeOfDay(0.24);
                timeRef.current = 0.24;
              }}
              aria-pressed={dayMode === 'day'}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                dayMode === 'day' ? 'bg-[#E5A812] text-white' : 'text-[#4B6155] hover:text-[#1B3227]'
              }`}
            >
              <Sun className="h-3 w-3" /> Day
            </button>
            <button
              type="button"
              onClick={() => {
                manualScrubRef.current = false;
                setDayMode('night');
                setTimeOfDay(0.75);
                timeRef.current = 0.75;
              }}
              aria-pressed={dayMode === 'night'}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                dayMode === 'night'
                  ? 'bg-[#223A66] text-white'
                  : 'text-[#4B6155] hover:text-[#1B3227]'
              }`}
            >
              <Moon className="h-3 w-3" /> Night
            </button>
            <button
              type="button"
              onClick={() => {
                manualScrubRef.current = false;
                setDayMode('auto');
              }}
              aria-pressed={dayMode === 'auto'}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                dayMode === 'auto'
                  ? 'bg-[#2D6A4F] text-white'
                  : 'text-[#4B6155] hover:text-[#1B3227]'
              }`}
            >
              <Clock className="h-3 w-3" /> Cycle
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetCamera}
            title="Reset 3D camera angle"
            aria-label="Reset 3D camera angle"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/75 bg-white/90 text-[#1B3227] shadow-sm backdrop-blur-sm hover:bg-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/70 bg-white/85 px-3 py-1 text-[10px] font-semibold text-[#1B3227] shadow-sm backdrop-blur-sm">
          <span>{isNight ? 'Night' : 'Day'}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={timeOfDay}
            onChange={(e) => handleTimeScrub(Number(e.target.value))}
            aria-label="Time of day"
            className="h-1.5 w-28 cursor-pointer accent-[#2D6A4F]"
          />
        </div>
      </div>
    );
  }
);
