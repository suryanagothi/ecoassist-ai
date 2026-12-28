import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { EcosystemHandle, EcosystemProgress } from './EcosystemSVG';

interface Ecosystem3DProps {
  progress: EcosystemProgress;
  reducedMotion: boolean;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function createSolarGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2B5B91';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#DCEBF7';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);
  ctx.lineWidth = 2.5;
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

export const Ecosystem3D = forwardRef<EcosystemHandle, Ecosystem3DProps>(
  function Ecosystem3D({ progress, reducedMotion }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const progressRef = useRef<EcosystemProgress>(progress);
    const reducedRef = useRef<boolean>(reducedMotion);

    progressRef.current = progress;
    reducedRef.current = reducedMotion;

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

      const width = container.clientWidth || 900;
      const height = 460;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#CBE5E8');
      scene.fog = new THREE.Fog('#CBE5E8', 26, 52);

      const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
      camera.position.set(10.5, 9.8, 17.5);

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        preserveDrawingBuffer: true,
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      rendererRef.current = renderer;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.maxPolarAngle = Math.PI / 2.1;
      controls.minDistance = 10;
      controls.maxDistance = 28;
      controls.target.set(0.2, 0.6, 0.2);

      // Lighting matching soft pastel sunlit diorama
      const hemi = new THREE.HemisphereLight('#F2FAFF', '#8F8A6B', 1.1);
      scene.add(hemi);

      const sunLight = new THREE.DirectionalLight('#FFF3D1', 1.45);
      sunLight.position.set(7.5, 14, 9);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 38;
      sunLight.shadow.camera.left = -12;
      sunLight.shadow.camera.right = 12;
      sunLight.shadow.camera.top = 12;
      sunLight.shadow.camera.bottom = -12;
      sunLight.shadow.bias = -0.0008;
      scene.add(sunLight);

      const fillLight = new THREE.DirectionalLight('#CFE8F5', 0.45);
      fillLight.position.set(-10, 6, -6);
      scene.add(fillLight);

      // 1. FLOATING LOW-POLY ISLAND BASE (rocky earth + pebbles + grass lip)
      const earthMat = new THREE.MeshStandardMaterial({
        color: '#8D6748',
        roughness: 0.95,
        flatShading: true,
      });
      const earthDarkMat = new THREE.MeshStandardMaterial({
        color: '#6F4E35',
        roughness: 0.95,
        flatShading: true,
      });

      const islandUnder = new THREE.Mesh(
        new THREE.CylinderGeometry(8.9, 7.6, 1.35, 18, 2),
        earthMat
      );
      islandUnder.position.y = -0.88;
      islandUnder.receiveShadow = true;
      scene.add(islandUnder);

      // Sculpted lower rim taper
      const islandBottom = new THREE.Mesh(
        new THREE.CylinderGeometry(7.6, 6.2, 0.65, 16, 1),
        earthDarkMat
      );
      islandBottom.position.y = -1.78;
      scene.add(islandBottom);

      // Embedded pebbles along rocky cliff edge
      const pebbleMat = new THREE.MeshStandardMaterial({
        color: '#A9A091',
        roughness: 0.9,
        flatShading: true,
      });
      for (let i = 0; i < 20; i++) {
        const ang = (i / 20) * Math.PI * 2 + 0.15;
        const rad = 8.15 + (i % 3) * 0.2;
        const peb = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.18 + (i % 3) * 0.08, 0),
          pebbleMat
        );
        peb.position.set(
          Math.cos(ang) * rad,
          -0.65 - (i % 3) * 0.38,
          Math.sin(ang) * rad
        );
        peb.scale.set(1.2, 0.75, 0.9);
        scene.add(peb);
      }

      // Bright flat-shaded grass top disc
      const grassMat = new THREE.MeshStandardMaterial({
        color: '#93C466',
        roughness: 0.88,
        flatShading: true,
      });
      const grassTop = new THREE.Mesh(
        new THREE.CylinderGeometry(9.1, 8.9, 0.42, 22),
        grassMat
      );
      grassTop.position.y = -0.04;
      grassTop.receiveShadow = true;
      scene.add(grassTop);

      // 2. WINDING RIVER looping behind the eco-house
      const riverMat = new THREE.MeshStandardMaterial({
        color: '#5DB5D4',
        roughness: 0.22,
        metalness: 0.12,
        transparent: true,
        opacity: 0.92,
      });
      const bankMat = new THREE.MeshStandardMaterial({
        color: '#C9C3A3',
        roughness: 0.95,
        flatShading: true,
      });

      const riverCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-8.5, 0.19, 1.35),
        new THREE.Vector3(-5.8, 0.19, 0.15),
        new THREE.Vector3(-3.0, 0.19, -1.65),
        new THREE.Vector3(0.4, 0.19, -2.5),
        new THREE.Vector3(3.4, 0.19, -0.9),
        new THREE.Vector3(5.6, 0.19, 1.1),
      ]);

      const riverBankGeo = new THREE.TubeGeometry(riverCurve, 44, 0.92, 6, false);
      riverBankGeo.scale(1, 0.08, 1);
      const riverBank = new THREE.Mesh(riverBankGeo, bankMat);
      riverBank.position.y = 0.17;
      riverBank.receiveShadow = true;
      scene.add(riverBank);

      const riverGeo = new THREE.TubeGeometry(riverCurve, 44, 0.72, 6, false);
      riverGeo.scale(1, 0.1, 1);
      const riverMesh = new THREE.Mesh(riverGeo, riverMat);
      riverMesh.position.y = 0.19;
      riverMesh.receiveShadow = true;
      scene.add(riverMesh);

      // Shimmer dots along river
      const shimmerMeshes: THREE.Mesh[] = [];
      const shimmerMat = new THREE.MeshBasicMaterial({
        color: '#E8FAFF',
        transparent: true,
        opacity: 0.8,
      });
      for (let i = 0; i < 8; i++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.03, 0.09), shimmerMat);
        shimmerMeshes.push(s);
        scene.add(s);
      }

      // 3. STRAIGHT ASPHALT ROAD + CONCRETE SIDEWALKS + DASHED CENTERLINE
      const sidewalkMat = new THREE.MeshStandardMaterial({
        color: '#DFDDD5',
        roughness: 0.92,
      });
      const roadMat = new THREE.MeshStandardMaterial({
        color: '#6E7175',
        roughness: 0.95,
      });

      const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.12, 3.0), sidewalkMat);
      sidewalk.position.set(0.1, 0.21, 2.85);
      sidewalk.receiveShadow = true;
      scene.add(sidewalk);

      const road = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.13, 1.95), roadMat);
      road.position.set(0.1, 0.215, 2.85);
      road.receiveShadow = true;
      scene.add(road);

      // Dashed white lane markings
      const dashMat = new THREE.MeshBasicMaterial({ color: '#F7F7F2' });
      for (let i = -6; i <= 6; i++) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.02, 0.09), dashMat);
        dash.position.set(i * 1.18 + 0.1, 0.285, 2.85);
        scene.add(dash);
      }

      // 4. ECO HOUSE (center hero — terracotta roof, chimney, rooftop solar, porch, rain barrel, stepping stones)
      const solarTex = createSolarGridTexture();
      const solarMat = new THREE.MeshStandardMaterial({
        map: solarTex,
        metalness: 0.35,
        roughness: 0.22,
        emissive: '#F5B942',
        emissiveIntensity: 0.05,
      });

      const houseGroup = new THREE.Group();
      houseGroup.position.set(0.55, 0.18, -1.25);
      houseGroup.rotation.y = -0.18;

      const wallMat = new THREE.MeshStandardMaterial({
        color: '#F3ECE0',
        roughness: 0.88,
        flatShading: true,
      });
      const roofMat = new THREE.MeshStandardMaterial({
        color: '#CC784A',
        roughness: 0.85,
        flatShading: true,
      });
      const woodMat = new THREE.MeshStandardMaterial({
        color: '#8D5B34',
        roughness: 0.9,
        flatShading: true,
      });
      const winMat = new THREE.MeshStandardMaterial({
        color: '#87B5C9',
        emissive: '#FFD466',
        emissiveIntensity: 0.15,
        roughness: 0.25,
      });

      // Main walls
      const houseBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.9, 2.45), wallMat);
      houseBody.position.y = 0.95;
      houseBody.castShadow = true;
      houseBody.receiveShadow = true;
      houseGroup.add(houseBody);

      // Gable triangular prism roof
      const roofShape = new THREE.Shape();
      roofShape.moveTo(-1.85, 0);
      roofShape.lineTo(0, 1.38);
      roofShape.lineTo(1.85, 0);
      roofShape.closePath();
      const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
        depth: 2.85,
        bevelEnabled: false,
      });
      roofGeo.translate(0, 0, -1.425);
      const roofMesh = new THREE.Mesh(roofGeo, roofMat);
      roofMesh.position.y = 1.86;
      roofMesh.castShadow = true;
      roofMesh.receiveShadow = true;
      houseGroup.add(roofMesh);

      // Chimney
      const chimney = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.9, 0.45),
        new THREE.MeshStandardMaterial({ color: '#9E9489', roughness: 0.9, flatShading: true })
      );
      chimney.position.set(0.95, 2.85, -0.55);
      chimney.castShadow = true;
      houseGroup.add(chimney);

      // Rooftop solar panel
      const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.25), solarMat);
      roofPanel.position.set(-0.82, 2.66, 0.22);
      roofPanel.rotation.z = 0.635;
      roofPanel.castShadow = true;
      houseGroup.add(roofPanel);

      // Front door & cozy awning porch
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.0, 0.08), woodMat);
      door.position.set(0, 0.5, 1.24);
      houseGroup.add(door);

      const awning = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 0.68), roofMat);
      awning.position.set(0, 1.18, 1.52);
      awning.rotation.x = 0.22;
      awning.castShadow = true;
      houseGroup.add(awning);

      // Porch posts
      [-0.42, 0.42].forEach((px) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.12, 0.08), woodMat);
        post.position.set(px, 0.56, 1.72);
        houseGroup.add(post);
      });

      // Windows
      const frontWin = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.58, 0.08), winMat);
      frontWin.position.set(0.95, 0.95, 1.24);
      houseGroup.add(frontWin);

      const atticWin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.08), winMat);
      atticWin.position.set(0, 2.38, 1.44);
      houseGroup.add(atticWin);

      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.68), winMat);
      sideWin.position.set(1.61, 0.95, 0.25);
      houseGroup.add(sideWin);

      // Wooden Rain Barrel beside house
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.25, 0.68, 10),
        woodMat
      );
      barrel.position.set(-1.35, 0.34, 1.38);
      barrel.castShadow = true;
      houseGroup.add(barrel);

      // Small compost chest on left rear
      const compostBox = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.56, 0.72), woodMat);
      compostBox.position.set(-1.95, 0.28, 0.25);
      compostBox.castShadow = true;
      houseGroup.add(compostBox);

      // Stepping stones path from porch toward sidewalk
      const stoneMat = new THREE.MeshStandardMaterial({
        color: '#CFC8BA',
        roughness: 0.95,
        flatShading: true,
      });
      for (let i = 0; i < 4; i++) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.38), stoneMat);
        st.position.set((i % 2 === 0 ? -0.08 : 0.08), 0.04, 1.95 + i * 0.48);
        houseGroup.add(st);
      }

      scene.add(houseGroup);

      // 5. LITTLE VEGGIE GARDEN PATCH (left of house)
      const gardenPatch = new THREE.Group();
      gardenPatch.position.set(-2.95, 0.19, -0.35);
      const soilPatch = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.08, 1.5),
        new THREE.MeshStandardMaterial({ color: '#7D5B3E', roughness: 0.95 })
      );
      gardenPatch.add(soilPatch);
      const sproutMat = new THREE.MeshStandardMaterial({
        color: '#5C9E4A',
        flatShading: true,
      });
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const sprout = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), sproutMat);
          sprout.position.set(-0.68 + c * 0.46, 0.16, -0.45 + r * 0.45);
          gardenPatch.add(sprout);
        }
      }
      scene.add(gardenPatch);

      // 6. GROUND SOLAR PANEL ARRAY (right side — 3 angled blue-grid panels + inverter box)
      const solarGroup = new THREE.Group();
      solarGroup.position.set(4.55, 0.18, -1.05);
      const solarPanels: THREE.Mesh[] = [];
      const standMat = new THREE.MeshStandardMaterial({ color: '#64717A', metalness: 0.4 });
      const panelCoords = [
        [-0.75, -0.55],
        [0.82, -0.4],
        [0.12, 0.95],
      ];
      panelCoords.forEach(([px, pz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.85, 8), standMat);
        leg.position.set(px, 0.42, pz);
        leg.castShadow = true;
        solarGroup.add(leg);

        const panel = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.09, 1.12), solarMat);
        panel.position.set(px, 0.9, pz);
        panel.rotation.x = 0.5;
        panel.rotation.y = -0.22;
        panel.castShadow = true;
        solarGroup.add(panel);
        solarPanels.push(panel);
      });

      // Small battery / inverter unit
      const batteryBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.55, 0.48),
        new THREE.MeshStandardMaterial({ color: '#E4E2DA', roughness: 0.7 })
      );
      batteryBox.position.set(-1.15, 0.28, 1.5);
      batteryBox.castShadow = true;
      solarGroup.add(batteryBox);
      scene.add(solarGroup);

      // 7. THREE COLOR-CODED RECYCLING BINS (Green, Blue, Amber) along sidewalk
      const bins: THREE.Mesh[] = [];
      const binDefs = [
        { x: -1.85, color: '#42A858' },
        { x: -1.1, color: '#2F7FC1' },
        { x: -0.35, color: '#E59F2B' },
      ];
      binDefs.forEach(({ x, color }) => {
        const mat = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.55,
          flatShading: true,
        });
        const bin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.82, 0.52), mat);
        bin.position.set(x, 0.68, 1.48);
        bin.castShadow = true;
        scene.add(bin);

        const lid = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.14, 0.58), mat);
        lid.position.set(x, 1.14, 1.48);
        scene.add(lid);
        bins.push(bin);
      });

      // 8. SOLAR STREETLAMPS (left & right of sidewalk)
      const lampGlowMat = new THREE.MeshStandardMaterial({
        color: '#FFF3BA',
        emissive: '#FFE066',
        emissiveIntensity: 0.4,
      });
      [-2.95, 5.25].forEach((lx) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 8), standMat);
        pole.position.set(lx, 1.18, 1.58);
        pole.castShadow = true;
        scene.add(pole);

        const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.22), lampGlowMat);
        lampHead.position.set(lx, 2.1, 1.65);
        scene.add(lampHead);

        const miniSolar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.34), solarMat);
        miniSolar.position.set(lx, 2.26, 1.55);
        miniSolar.rotation.x = 0.4;
        scene.add(miniSolar);
      });

      // 9. CUTE MINI EV CAR + CHARGING STATION (right front bay)
      const evBay = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.04, 1.25),
        new THREE.MeshStandardMaterial({ color: '#9DA3A8', roughness: 0.9 })
      );
      evBay.position.set(3.55, 0.29, 4.3);
      scene.add(evBay);

      const evGroup = new THREE.Group();
      evGroup.position.set(3.25, 0.5, 4.3);
      const evBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.44, 0.62),
        new THREE.MeshStandardMaterial({ color: '#F2F3EE', roughness: 0.45 })
      );
      evBody.castShadow = true;
      evGroup.add(evBody);

      const evAccent = new THREE.Mesh(
        new THREE.BoxGeometry(0.96, 0.12, 0.63),
        new THREE.MeshStandardMaterial({ color: '#78B85B', roughness: 0.5 })
      );
      evAccent.position.y = -0.14;
      evGroup.add(evAccent);

      const evCabin = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.32, 0.56),
        new THREE.MeshStandardMaterial({ color: '#B5D7E4', roughness: 0.2 })
      );
      evCabin.position.set(-0.06, 0.32, 0);
      evGroup.add(evCabin);

      const wheelMat = new THREE.MeshStandardMaterial({ color: '#333638', roughness: 0.9 });
      [
        [-0.28, -0.2, 0.32],
        [0.28, -0.2, 0.32],
        [-0.28, -0.2, -0.32],
        [0.28, -0.2, -0.32],
      ].forEach(([wx, wy, wz]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 10), wheelMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, wy, wz);
        evGroup.add(w);
      });
      scene.add(evGroup);

      // EV Charger pedestal
      const charger = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.88, 0.22),
        new THREE.MeshStandardMaterial({ color: '#E8ECE7', roughness: 0.5 })
      );
      charger.position.set(4.18, 0.68, 4.3);
      charger.castShadow = true;
      scene.add(charger);

      // 10. LUSH LOW-POLY TREES (Mix of round broadleaf + tiered pines)
      const treeEntries: { group: THREE.Group; mats: THREE.MeshStandardMaterial[] }[] = [];

      const createRoundTree = (x: number, z: number, baseScale: number, colorHex: string) => {
        const g = new THREE.Group();
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.2, 1.3, 6),
          new THREE.MeshStandardMaterial({ color: '#7D573A', flatShading: true })
        );
        trunk.position.y = 0.65;
        trunk.castShadow = true;
        g.add(trunk);

        const cMat = new THREE.MeshStandardMaterial({
          color: colorHex,
          roughness: 0.82,
          flatShading: true,
        });
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.88, 0), cMat);
        crown.position.y = 1.65;
        crown.castShadow = true;
        g.add(crown);

        g.position.set(x, 0.16, z);
        g.scale.setScalar(baseScale);
        scene.add(g);
        treeEntries.push({ group: g, mats: [cMat] });
      };

      const createPineTree = (x: number, z: number, baseScale: number, colorHex: string) => {
        const g = new THREE.Group();
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.18, 1.1, 6),
          new THREE.MeshStandardMaterial({ color: '#754F33', flatShading: true })
        );
        trunk.position.y = 0.55;
        trunk.castShadow = true;
        g.add(trunk);

        const cMat = new THREE.MeshStandardMaterial({
          color: colorHex,
          roughness: 0.84,
          flatShading: true,
        });
        [
          { y: 1.35, r: 0.92, h: 1.25 },
          { y: 2.05, r: 0.72, h: 1.1 },
          { y: 2.65, r: 0.48, h: 0.92 },
        ].forEach((tier) => {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 7), cMat);
          cone.position.y = tier.y;
          cone.castShadow = true;
          g.add(cone);
        });

        g.position.set(x, 0.16, z);
        g.scale.setScalar(baseScale);
        scene.add(g);
        treeEntries.push({ group: g, mats: [cMat] });
      };

      // Left lush grove
      createRoundTree(-6.2, -0.5, 1.05, '#76A84C');
      createPineTree(-5.2, -2.5, 1.15, '#4A8951');
      createRoundTree(-4.8, 0.55, 0.92, '#86B752');
      createPineTree(-5.5, 1.35, 0.88, '#46824B');
      createRoundTree(-3.8, -3.5, 1.08, '#90BA58');
      createRoundTree(-2.1, -4.4, 0.85, '#6B9F4D');
      createRoundTree(3.2, -4.3, 0.92, '#8BB756');

      // Shrubs & tiny wildflowers
      const flowerMeshes: THREE.Mesh[] = [];
      const flowerColors = ['#F7DE6A', '#FFFFFF', '#F5A5B8', '#F2B86A'];
      for (let i = 0; i < 16; i++) {
        const f = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.11, 0),
          new THREE.MeshStandardMaterial({
            color: flowerColors[i % flowerColors.length],
            flatShading: true,
          })
        );
        const fx = -5.4 + i * 0.65;
        const fz = i % 2 === 0 ? 4.55 + Math.sin(i) * 0.4 : 4.2 + Math.cos(i) * 0.35;
        f.position.set(fx, 0.28, fz);
        scene.add(f);
        flowerMeshes.push(f);
      }

      // Litter pieces (hide one by one as street actions complete)
      const litterItems: THREE.Mesh[] = [];
      [
        [-4.2, 0.31, 2.55],
        [-2.4, 0.31, 3.15],
        [0.4, 0.31, 2.45],
        [1.8, 0.31, 3.25],
        [4.8, 0.31, 2.6],
        [-0.8, 0.31, 3.45],
      ].forEach(([x, y, z], idx) => {
        const piece = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.14, 0.18),
          new THREE.MeshStandardMaterial({
            color: idx % 2 === 0 ? '#E5E1D6' : '#C98979',
            flatShading: true,
          })
        );
        piece.position.set(x, y, z);
        piece.rotation.y = idx * 0.7;
        scene.add(piece);
        litterItems.push(piece);
      });

      // 11. FACETED LOW-POLY SUN & FLUFFY CLOUDS
      const sunOrb = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.12, 1),
        new THREE.MeshBasicMaterial({ color: '#FFE06E' })
      );
      sunOrb.position.set(3.8, 7.6, -5.8);
      scene.add(sunOrb);

      const clouds: THREE.Group[] = [];
      const cloudMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        roughness: 0.95,
        flatShading: true,
      });
      [
        { x: -6.2, y: 5.7, z: -3.2, s: 1.05 },
        { x: -1.4, y: 7.1, z: -4.2, s: 1.25 },
        { x: 0.2, y: 6.0, z: -2.0, s: 0.92 },
        { x: 6.3, y: 5.8, z: -2.8, s: 1.08 },
      ].forEach((cfg) => {
        const cg = new THREE.Group();
        const p1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.82, 0), cloudMat);
        const p2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), cloudMat);
        p2.position.set(0.76, -0.1, 0.08);
        const p3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 0), cloudMat);
        p3.position.set(-0.74, -0.12, -0.05);
        cg.add(p1, p2, p3);
        cg.position.set(cfg.x, cfg.y, cfg.z);
        cg.scale.setScalar(cfg.s);
        scene.add(cg);
        clouds.push(cg);
      });

      const skyColor = new THREE.Color();
      const targetSky = new THREE.Color();

      let animId = 0;
      const clock = new THREE.Clock();

      const animate = () => {
        animId = requestAnimationFrame(animate);
        const p = progressRef.current;
        const elapsed = clock.getElapsedTime();

        // Sky gently brightens as climate/sky actions grow
        skyColor.set('#C4D6D9');
        targetSky.set('#BDE5EE');
        skyColor.lerp(targetSky, p.sky);
        scene.background = skyColor.clone();
        if (scene.fog instanceof THREE.Fog) {
          scene.fog.color.copy(skyColor);
        }
        sunLight.intensity = lerp(1.15, 1.65, p.sky);
        sunOrb.position.y = lerp(6.8, 7.9, p.sky);

        // River clarity & shimmer
        riverMat.color.set('#6E979B').lerp(new THREE.Color('#3BA8CF'), p.river);
        shimmerMat.opacity = lerp(0.25, 0.9, p.river);

        // Solar glow & warm house lights
        solarMat.emissiveIntensity = lerp(0.02, 0.35, p.solar);
        winMat.emissiveIntensity = lerp(0.05, 0.72, p.solar);
        lampGlowMat.emissiveIntensity = lerp(0.2, 0.9, (p.solar + p.streets) / 2);

        // Streets, litter, flowers
        const visibleLitter = Math.round((1 - p.streets) * litterItems.length);
        litterItems.forEach((mesh, idx) => {
          mesh.visible = idx < visibleLitter;
        });
        flowerMeshes.forEach((f) => {
          f.scale.setScalar(lerp(0.35, 1.1, p.streets));
        });

        // Trees sway softly & grow subtly with recycling/tree actions
        treeEntries.forEach(({ group }, idx) => {
          if (!reducedRef.current) {
            group.rotation.z = Math.sin(elapsed * 1.1 + idx * 0.9) * 0.02;
          } else {
            group.rotation.z = 0;
          }
        });

        // River shimmer flows along the curve
        shimmerMeshes.forEach((mesh, idx) => {
          const t = ((idx / shimmerMeshes.length) + (reducedRef.current ? 0 : elapsed * 0.08)) % 1;
          const pt = riverCurve.getPointAt(t);
          const tan = riverCurve.getTangentAt(t);
          mesh.position.set(pt.x, 0.28, pt.z);
          mesh.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI / 2;
        });

        if (!reducedRef.current) {
          clouds.forEach((cg, idx) => {
            cg.position.x += Math.sin(elapsed * 0.22 + idx * 1.8) * 0.0028;
          });
          sunOrb.rotation.y = elapsed * 0.1;
        }

        controls.update();
        renderer.render(scene, camera);
      };

      animate();

      const handleResize = () => {
        if (!container) return;
        const newWidth = container.clientWidth || 900;
        camera.aspect = newWidth / height;
        camera.updateProjectionMatrix();
        renderer.setSize(newWidth, height);
      };
      window.addEventListener('resize', handleResize);

      return () => {
        cancelAnimationFrame(animId);
        window.removeEventListener('resize', handleResize);
        controls.dispose();
        solarTex.dispose();
        renderer.dispose();
        rendererRef.current = null;
      };
    }, []);

    return (
      <div className="relative w-full overflow-hidden rounded-2xl border border-[#CBE0D6] bg-[#CBE5E8]">
        <div
          ref={containerRef}
          role="img"
          aria-label="Interactive low-poly 3D EcoAssist island diorama with solar house, river, pine and broadleaf trees, recycling bins, EV charger, and clean road. Drag to rotate and scroll to zoom."
          className="h-[460px] w-full cursor-grab active:cursor-grabbing"
        />
        <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 rounded-full border border-white/75 bg-white/85 px-3 py-1 text-xs font-medium text-[#1B3227] shadow-sm backdrop-blur-sm">
          <span>3D Low-Poly Island · Drag to orbit · Scroll to zoom</span>
        </div>
      </div>
    );
  }
);
