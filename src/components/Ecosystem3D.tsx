import { useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import * as THREE from 'three';
import type { EcosystemHandle, EcosystemProgress } from './EcosystemSVG';

export interface Ecosystem3DProps {
  progress?: EcosystemProgress;
  reducedMotion?: boolean;
  ecoScore?: number;
  className?: string;
}

export const Ecosystem3D = forwardRef<EcosystemHandle | null, Ecosystem3DProps>(
  ({ progress, reducedMotion = false, ecoScore = 75, className = '' }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({
      captureSnapshot: () => {
        const canvas = containerRef.current?.querySelector('canvas');
        return canvas ? canvas.toDataURL('image/png') : '';
      },
    }) as unknown as EcosystemHandle);

    const effectiveScore =
      typeof progress === 'number'
        ? progress
        : progress && typeof (progress as any).score === 'number'
        ? (progress as any).score
        : ecoScore;

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xeaf4f1);
      scene.fog = new THREE.FogExp2(0xeaf4f1, 0.025);

      const camera = new THREE.PerspectiveCamera(
        40,
        container.clientWidth / Math.max(container.clientHeight, 1),
        0.1,
        100
      );
      camera.position.set(0, 11, 19);
      camera.lookAt(0, 0.5, 0);

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // Lighting
      const hemiLight = new THREE.HemisphereLight(0xffffff, 0x667755, 1.1);
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight(0xfff5e6, 1.5);
      sunLight.position.set(12, 18, 10);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = 1024;
      sunLight.shadow.mapSize.height = 1024;
      sunLight.shadow.bias = -0.0008;
      scene.add(sunLight);

      const fillLight = new THREE.DirectionalLight(0xaad8e6, 0.4);
      fillLight.position.set(-10, 4, -8);
      scene.add(fillLight);

      // Main world group
      const world = new THREE.Group();
      scene.add(world);

      const health = Math.max(0.1, Math.min(1, effectiveScore / 100));

      // Materials Palette
      const materials = {
        grass: new THREE.MeshStandardMaterial({ color: new THREE.Color().lerpColors(new THREE.Color(0x7da45a), new THREE.Color(0x439c47), health), roughness: 0.9, flatShading: true }),
        rock: new THREE.MeshStandardMaterial({ color: 0x766a5e, roughness: 0.95, flatShading: true }),
        river: new THREE.MeshPhysicalMaterial({ color: 0x2e99b0, roughness: 0.15, transmission: 0.3, transparent: true, opacity: 0.88 }),
        road: new THREE.MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.85 }),
        roof: new THREE.MeshStandardMaterial({ color: 0x9e4334, roughness: 0.75, flatShading: true }),
        wall: new THREE.MeshStandardMaterial({ color: 0xf5f3ea, roughness: 0.8 }),
        solar: new THREE.MeshStandardMaterial({ color: 0x1a2e4c, roughness: 0.2, metalness: 0.7 }),
        metal: new THREE.MeshStandardMaterial({ color: 0x8a9296, roughness: 0.4, metalness: 0.6 }),
        wood: new THREE.MeshStandardMaterial({ color: 0x6e4726, roughness: 0.9 }),
        foliage: new THREE.MeshStandardMaterial({ color: 0x3d7a36, roughness: 0.85, flatShading: true }),
        waterFacility: new THREE.MeshStandardMaterial({ color: 0x4b788a, roughness: 0.5 }),
        wasteFacility: new THREE.MeshStandardMaterial({ color: 0x4d5c4e, roughness: 0.7 }),
        car: new THREE.MeshStandardMaterial({ color: 0x3377cc, roughness: 0.3 }),
      };

      // 1. Floating Island Base
      const islandGeo = new THREE.CylinderGeometry(6.8, 6.2, 1.2, 32, 2);
      const topPos = islandGeo.attributes.position;
      for (let i = 0; i < topPos.count; i++) {
        const y = topPos.getY(i);
        if (y > 0) {
          const x = topPos.getX(i);
          const z = topPos.getZ(i);
          topPos.setY(i, y + Math.sin(x * 0.4) * 0.15 + Math.cos(z * 0.4) * 0.15);
        }
      }
      islandGeo.computeVertexNormals();
      const topIsland = new THREE.Mesh(islandGeo, materials.grass);
      topIsland.receiveShadow = true;
      topIsland.castShadow = true;
      world.add(topIsland);

      const undersideGeo = new THREE.ConeGeometry(6.2, 4.2, 24, 3);
      const underPos = undersideGeo.attributes.position;
      for (let i = 0; i < underPos.count; i++) {
        const vx = underPos.getX(i);
        const vy = underPos.getY(i);
        const noise = Math.sin(vx * 1.5 + vy) * 0.18;
        underPos.setX(i, vx + noise);
      }
      undersideGeo.computeVertexNormals();
      const baseIsland = new THREE.Mesh(undersideGeo, materials.rock);
      baseIsland.rotation.x = Math.PI;
      baseIsland.position.y = -2.6;
      world.add(baseIsland);

      // 2. Water River System & Lake
      const riverGeo = new THREE.BoxGeometry(0.8, 0.12, 10);
      const river = new THREE.Mesh(riverGeo, materials.river);
      river.position.set(-1.8, 0.65, 0.5);
      river.rotation.y = 0.25;
      world.add(river);

      const lakeGeo = new THREE.CylinderGeometry(1.6, 1.4, 0.15, 16);
      const lake = new THREE.Mesh(lakeGeo, materials.river);
      lake.position.set(-2.8, 0.62, 3.5);
      world.add(lake);

      // 3. Roads & Bridge
      const roadGeo = new THREE.BoxGeometry(10.5, 0.05, 1.1);
      const mainRoad = new THREE.Mesh(roadGeo, materials.road);
      mainRoad.position.set(0.5, 0.66, 0.5);
      mainRoad.rotation.y = -0.3;
      mainRoad.receiveShadow = true;
      world.add(mainRoad);

      const bridgeGeo = new THREE.BoxGeometry(1.2, 0.2, 2.2);
      const bridge = new THREE.Mesh(bridgeGeo, materials.metal);
      bridge.position.set(-1.8, 0.75, 0.5);
      bridge.rotation.y = 0.25;
      world.add(bridge);

      // 4. Housing & Solar Roofs
      const createHouse = (x: number, z: number, rY = 0) => {
        const house = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.7), materials.wall);
        base.position.y = 0.35;
        base.castShadow = true;
        base.receiveShadow = true;
        house.add(base);

        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.5, 4), materials.roof);
        roof.position.y = 0.95;
        roof.rotation.y = Math.PI / 4;
        roof.castShadow = true;
        house.add(roof);

        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.03, 0.45), materials.solar);
        panel.position.set(0.18, 0.9, 0.1);
        panel.rotation.x = 0.3;
        house.add(panel);

        house.position.set(x, 0.65, z);
        house.rotation.y = rY;
        return house;
      };

      const houses = [
        createHouse(2.2, 0.8, -0.3),
        createHouse(3.3, -0.2, -0.3),
        createHouse(1.8, -1.2, 0.2),
        createHouse(3.2, 1.8, -0.4),
      ];
      houses.forEach(h => world.add(h));

      // 5. Electricity & Energy (Wind Turbines + Solar Farm)
      const createTurbine = (x: number, z: number) => {
        const turbine = new THREE.Group();
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 2.4), materials.metal);
        tower.position.y = 1.2;
        tower.castShadow = true;
        turbine.add(tower);

        const hub = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), materials.metal);
        hub.position.y = 2.4;
        turbine.add(hub);

        const rotor = new THREE.Group();
        rotor.position.set(0, 2.4, 0.08);
        for (let i = 0; i < 3; i++) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.0, 0.02), materials.metal);
          blade.position.y = 0.45;
          const bladeGroup = new THREE.Group();
          bladeGroup.rotation.z = (i * Math.PI * 2) / 3;
          bladeGroup.add(blade);
          rotor.add(bladeGroup);
        }
        turbine.add(rotor);
        turbine.position.set(x, 0.65, z);
        return { group: turbine, rotor };
      };

      const turbines = [
        createTurbine(-3.5, -3.2),
        createTurbine(-2.0, -3.8),
        createTurbine(-0.5, -4.2),
      ];
      turbines.forEach(t => world.add(t.group));

      // Solar Farm Cluster
      const solarFarm = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 2; j++) {
          const panel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.55), materials.solar);
          panel.rotation.x = 0.4;
          panel.position.set(i * 0.6 - 0.6, 0.2, j * 0.7 - 0.35);
          panel.castShadow = true;
          solarFarm.add(panel);
        }
      }
      solarFarm.position.set(2.4, 0.65, -3.2);
      solarFarm.rotation.y = -0.3;
      world.add(solarFarm);

      // 6. Water Infrastructure (Tanks & Treatment Plant)
      const waterPlant = new THREE.Group();
      const tankBase = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.8, 12), materials.waterFacility);
      tankBase.position.y = 0.4;
      tankBase.castShadow = true;
      waterPlant.add(tankBase);

      const pumpBuilding = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.6), materials.wall);
      pumpBuilding.position.set(-0.8, 0.25, 0.1);
      pumpBuilding.castShadow = true;
      waterPlant.add(pumpBuilding);

      waterPlant.position.set(-3.5, 0.65, 1.2);
      world.add(waterPlant);

      // 7. Waste & Recycling Depot
      const wasteDepot = new THREE.Group();
      const facility = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, 0.8), materials.wasteFacility);
      facility.position.y = 0.3;
      facility.castShadow = true;
      wasteDepot.add(facility);

      // Recycling bins
      const binColors = [0x228b22, 0x1e90ff, 0xffa500];
      binColors.forEach((color, i) => {
        const bin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.18), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
        bin.position.set(-0.5 + i * 0.25, 0.15, 0.5);
        bin.castShadow = true;
        wasteDepot.add(bin);
      });
      wasteDepot.position.set(-1.0, 0.65, -2.2);
      world.add(wasteDepot);

      // 8. Vehicles on Road
      const createCar = (color: number) => {
        const car = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.25), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
        body.position.y = 0.12;
        body.castShadow = true;
        car.add(body);
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.15, 0.22), materials.metal);
        cabin.position.set(-0.04, 0.25, 0);
        car.add(cabin);
        return car;
      };

      const ev1 = createCar(0x33aa55);
      ev1.position.set(-1.5, 0.68, 1.1);
      ev1.rotation.y = -0.3;
      world.add(ev1);

      const ev2 = createCar(0x1e88e5);
      ev2.position.set(1.5, 0.68, 0.2);
      ev2.rotation.y = -0.3;
      world.add(ev2);

      // 9. Trees & Vegetation
      const createTree = (scale = 1) => {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * scale, 0.08 * scale, 0.8 * scale, 6), materials.wood);
        trunk.position.y = 0.4 * scale;
        trunk.castShadow = true;
        tree.add(trunk);

        const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35 * scale, 1), materials.foliage);
        leaves.position.y = 0.85 * scale;
        leaves.castShadow = true;
        tree.add(leaves);
        return tree;
      };

      const treePositions = [
        { x: -3.8, z: -1.2 }, { x: -4.2, z: -0.2 }, { x: -2.8, z: -1.8 },
        { x: 3.8, z: -2.0 }, { x: 4.2, z: -1.2 }, { x: 3.5, z: 2.8 },
        { x: 1.2, z: -3.5 }, { x: 0.5, z: -3.8 }, { x: -1.5, z: 3.8 },
      ];
      treePositions.forEach(p => {
        const tree = createTree(0.8 + Math.random() * 0.4);
        tree.position.set(p.x, 0.65, p.z);
        world.add(tree);
      });

      // 10. Clouds
      const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, transparent: true, opacity: 0.9 });
      const createCloud = (x: number, y: number, z: number, s: number) => {
        const cloud = new THREE.Group();
        const puffs = [
          [0, 0, 0, 0.5],
          [0.35, -0.05, 0.05, 0.38],
          [-0.35, -0.05, -0.05, 0.35],
          [0.15, 0.2, -0.05, 0.32],
        ];
        puffs.forEach(([px, py, pz, r]) => {
          const p = new THREE.Mesh(new THREE.SphereGeometry(r * s, 10, 8), cloudMat);
          p.position.set(px * s, py * s, pz * s);
          cloud.add(p);
        });
        cloud.position.set(x, y, z);
        return cloud;
      };

      const clouds = [
        createCloud(-3.8, 3.8, -2.2, 1.1),
        createCloud(3.5, 4.2, -1.8, 1.0),
        createCloud(0.5, 4.8, -4.0, 1.2),
      ];
      clouds.forEach(c => scene.add(c));

      // Animation Loop
      let frameId = 0;
      const clock = new THREE.Clock();

      const animate = () => {
        frameId = requestAnimationFrame(animate);
        const t = clock.getElapsedTime();

        if (!reducedMotion) {
          world.rotation.y = t * 0.05;
          world.position.y = Math.sin(t * 0.6) * 0.08;

          turbines.forEach((tData) => {
            tData.rotor.rotation.z += 0.04;
          });

          clouds.forEach((c, idx) => {
            c.position.x += Math.sin(t * 0.2 + idx) * 0.0015;
          });

          ev1.position.x += Math.sin(t * 0.4) * 0.002;
          ev2.position.x -= Math.sin(t * 0.4) * 0.002;
        }

        renderer.render(scene, camera);
      };
      animate();

      const handleResize = () => {
        if (!container) return;
        const w = container.clientWidth;
        const h = Math.max(container.clientHeight, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', handleResize);

      return () => {
        cancelAnimationFrame(frameId);
        window.removeEventListener('resize', handleResize);
        renderer.dispose();
      };
    }, [effectiveScore, reducedMotion]);

    return (
      <div
        ref={containerRef}
        className={`w-full h-full min-h-[360px] rounded-2xl overflow-hidden ${className}`}
      />
    );
  }
);

Ecosystem3D.displayName = 'Ecosystem3D';

export default Ecosystem3D;
