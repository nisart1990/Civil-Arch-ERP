'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface BimSceneElement {
  id: string;
  globalId: string;
  name: string;
  ifcType: string;
  discipline: 'STRUCTURAL' | 'ARCHITECTURAL' | 'MEP';
  phaseWeek: number;
  wbsCode: string;
  boqCode: string;
  qty: number;
  unit: string;
  rate: number;
  isReviewed: boolean;
  pos: [number, number, number];
  size: [number, number, number];
  color: number;
}

interface BimViewport3DProps {
  elements: BimSceneElement[];
  visibleDisciplines: Record<string, boolean>;
  selectedId: string | null;
  currentWeek: number;
  viewpointPreset: { pos: [number, number, number]; target: [number, number, number] };
  onSelectElement: (el: BimSceneElement | null) => void;
}

export function BimViewport3D({
  elements,
  visibleDisciplines,
  selectedId,
  currentWeek,
  viewpointPreset,
  onSelectElement,
}: BimViewport3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);

    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 200);
    camera.position.set(...viewpointPreset.pos);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(...viewpointPreset.target);
    controlsRef.current = controls;

    scene.add(new THREE.AmbientLight(0xffffff, 0.7));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(12, 20, 14);
    scene.add(dirLight);

    const grid = new THREE.GridHelper(24, 24, 0x334155, 0x1e293b);
    scene.add(grid);

    const meshes: THREE.Mesh[] = [];
    for (const el of elements) {
      if (!visibleDisciplines[el.discipline]) continue;
      if (el.phaseWeek > currentWeek) continue;

      const geo = new THREE.BoxGeometry(...el.size);
      const isSelected = el.id === selectedId;
      const mat = new THREE.MeshStandardMaterial({
        color: isSelected ? 0xf59e0b : el.color,
        transparent: true,
        opacity: el.discipline === 'ARCHITECTURAL' ? 0.65 : 0.95,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...el.pos);
      mesh.userData = { element: el };
      scene.add(mesh);
      meshes.push(mesh);
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const handleClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(meshes);
      if (hits.length > 0) {
        onSelectElement(hits[0].object.userData.element as BimSceneElement);
      } else {
        onSelectElement(null);
      }
    };

    renderer.domElement.addEventListener('click', handleClick);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('click', handleClick);
      controls.dispose();
      renderer.dispose();
    };
  }, [elements, visibleDisciplines, selectedId, currentWeek, viewpointPreset, onSelectElement]);

  return (
    <div
      ref={containerRef}
      className="h-[420px] w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950"
    />
  );
}
