import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface Ecosystem3DProps {
  ecoScore?: number; // 0–100: controls lushness, foliage density & water clarity
  className?: string;
}

export const Ecosystem3D: React.FC<Ecosystem3DProps> = ({
  ecoScore = 75,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // 1. Scene & Atmosphere
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeaf4f1);
    scene.fog = new THREE.FogExp2(0xeaf4f1, 0.032);

    // 2. Camera
    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      100
    );
    camera.position.set(0, 6.2, 13.5);
    camera.lookAt(0, 0.8, 0);

    // 3. Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 4. Natural Three-Point / Sky-Ground Lighting
    const hemiLight = new THREE.HemisphereLight(0xf6fbff, 0x5c7c66, 1.0);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff4e0, 1.6);
    sunLight.position.set(10, 16, 10);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 40;
    const d = 10;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xaad8e6, 0.45);
    rimLight.position.set(-10, 5, -8);
    scene.add(rimLight);

    // World group for smooth idle rotation
    const world = new THREE.Group();
    scene.add(world);

    // Health factor based on ecoScore (0.0 to 1.0)
    const health = Math.max(0.1, Math.min(1, ecoScore / 100));

    // 5. Organic Terrain (Floating Island)
    const topGeo = new THREE.CylinderGeometry(5.2, 4.6, 0.9, 36, 4);
    const topPos = topGeo.attributes.position;
    for (let i = 0; i < topPos.count; i++) {
      const x = topPos.getX(i);
      const y = topPos.getY(i);
      const z = topPos.getZ(i);
      const dist = Math.hypot(x, z);
      if (y > 0) {
        // Gentle rolling hills toward the center
        const hill = Math.sin(x * 0.65) * 0.22 + Math.cos(z * 0.6) * 0.22;
        const mound = Math.max(0, 1 - dist / 5.2) * 0.55;
        topPos.setY(i, y + hill + mound);
      }
    }
    topGeo.computeVertexNormals();

    const grassColor = new THREE.Color().lerpColors(
      new THREE.Color(0x8a9a6b),
      new THREE.Color(0x4ea854),
      health
    );
    const topMat = new THREE.MeshStandardMaterial({
      color: grassColor,
      roughness: 0.9,
      metalness: 0.02,
      flatShading: false,
    });
    const islandTop = new THREE.Mesh(topGeo, topMat);
    islandTop.receiveShadow = true;
    islandTop.castShadow = true;
    world.add(islandTop);

    // Rocky underside
    const rockGeo = new THREE.ConeGeometry(4.6, 3.2, 24, 3);
    const rPos = rockGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const vx = rPos.getX(i);
      const vy = rPos.getY(i);
      const vz = rPos.getZ(i);
      const noise = (Math.sin(vx * 2.1 + vy * 1.3) + Math.cos(vz * 1.9)) * 0.14;
      rPos.setX(i, vx + noise);
      rPos.setZ(i, vz + noise);
    }
    rockGeo.computeVertexNormals();
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x7c746a,
      roughness: 0.95,
      flatShading: true,
    });
    const islandBase = new THREE.Mesh(rockGeo, rockMat);
    islandBase.rotation.x = Math.PI;
    islandBase.position.y = -2.0;
    world.add(islandBase);

    // 6. Calm Animated Pond
    const pondGeo = new THREE.CircleGeometry(1.75, 32);
    const pondColor = new THREE.Color().lerpColors(
      new THREE.Color(0x6d8f8e),
      new THREE.Color(0x2ca9bc),
      health
    );
    const pondMat = new THREE.MeshPhysicalMaterial({
      color: pondColor,
      roughness: 0.15,
      metalness: 0.05,
      transmission: 0.35,
      transparent: true,
      opacity: 0.92,
      clearcoat: 0.8,
      clearcoatRoughness: 0.15,
    });
    const pond = new THREE.Mesh(pondGeo, pondMat);
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(1.3, 0.72, 1.1);
    pond.receiveShadow = true;
    world.add(pond);

    // 7. Natural Multi-Cluster Trees
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x6b4f3a,
      roughness: 0.9,
    });

    const createTree = (x: number, z: number, scale: number, seed: number) => {
      const tree = new THREE.Group();

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09 * scale, 0.15 * scale, 1.15 * scale, 8),
        trunkMat
      );
      trunk.position.y = 0.55 * scale;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);

      const leafPalette = [0x3d8b46, 0x4ca653, 0x2f7539, 0x5eb861];
      const clusters = [
        { x: 0, y: 1.35, z: 0, r: 0.58 },
        { x: 0.28, y: 1.15, z: 0.18, r: 0.42 },
        { x: -0.26, y: 1.18, z: -0.14, r: 0.44 },
        { x: 0.06, y: 1.65, z: -0.06, r: 0.38 },
      ];

      clusters.forEach((c, idx) => {
        const leafMat = new THREE.MeshStandardMaterial({
          color: leafPalette[(seed + idx) % leafPalette.length],
          roughness: 0.82,
        });
        const foliage = new THREE.Mesh(
          new THREE.IcosahedronGeometry(c.r * scale, 2),
          leafMat
        );
        foliage.position.set(c.x * scale, c.y * scale, c.z * scale);
        foliage.scale.set(1, 0.9 + (idx % 2) * 0.12, 1);
        foliage.castShadow = true;
        foliage.receiveShadow = true;
        tree.add(foliage);
      });

      const mound = Math.max(0, 1 - Math.hypot(x, z) / 5.2) * 0.55;
      const hill = Math.sin(x * 0.65) * 0.22 + Math.cos(z * 0.6) * 0.22;
      tree.position.set(x, 0.42 + hill + mound, z);
      return tree;
    };

    const treePositions = [
      { x: -2.2, z: -1.4, s: 1.15 },
      { x: -1.1, z: -2.5, s: 0.95 },
      { x: 0.6, z: -2.3, s: 1.05 },
      { x: -2.8, z: 0.6, s: 0.85 },
      { x: -1.5, z: 1.8, s: 0.9 },
      { x: 2.3, z: -1.3, s: 0.88 },
      { x: 0.1, z: -0.8, s: 1.25 },
      { x: -3.2, z: -0.6, s: 0.72 },
    ];

    const trees: THREE.Group[] = [];
    const activeTreeCount = Math.max(3, Math.round(treePositions.length * health));
    treePositions.slice(0, activeTreeCount).forEach((t, i) => {
      const tree = createTree(t.x, t.z, t.s, i);
      trees.push(tree);
      world.add(tree);
    });

    // 8. Soft Floating Clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      transparent: true,
      opacity: 0.92,
    });
    const clouds: THREE.Group[] = [];
    const createCloud = (x: number, y: number, z: number, scale: number) => {
      const cloud = new THREE.Group();
      const puffs = [
        [0, 0, 0, 0.65],
        [0.55, -0.08, 0.1, 0.48],
        [-0.55, -0.1, -0.05, 0.45],
        [0.2, 0.25, -0.12, 0.42],
      ];
      puffs.forEach(([px, py, pz, r]) => {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(r * scale, 16, 12),
          cloudMat
        );
        puff.position.set(px * scale, py * scale, pz * scale);
        cloud.add(puff);
      });
      cloud.position.set(x, y, z);
      return cloud;
    };

    const c1 = createCloud(-3.8, 3.8, -2.5, 1.0);
    const c2 = createCloud(3.6, 4.3, -1.8, 0.85);
    const c3 = createCloud(0.4, 4.9, -4.2, 1.1);
    clouds.push(c1, c2, c3);
    clouds.forEach((c) => scene.add(c));

    // 9. Animation Loop
    let frameId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Gentle floating island rotation & bobbing
      world.rotation.y = t * 0.08;
      world.position.y = Math.sin(t * 0.7) * 0.12;

      // Subtle breeze sway on trees
      trees.forEach((tree, i) => {
        tree.rotation.z = Math.sin(t * 1.1 + i * 0.9) * 0.025;
      });

      // Gentle drifting clouds
      clouds.forEach((cloud, i) => {
        cloud.position.x += Math.sin(t * 0.25 + i) * 0.0025;
        cloud.position.y += Math.cos(t * 0.6 + i) * 0.001;
      });

      // Subtle pond shimmer
      pond.position.y = 0.72 + Math.sin(t * 1.6) * 0.01;

      renderer.render(scene, camera);
    };
    animate();

    // 10. Responsive Resize
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Cleanup
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
    };
  }, [ecoScore]);

  return (
    <div
      ref={containerRef}
      className={`w-full h-full min-h-[320px] rounded-2xl overflow-hidden ${className}`}
    />
  );
};

export default Ecosystem3D;
