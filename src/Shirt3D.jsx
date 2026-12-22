import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { pathFor, shade } from './shapes';

const WIDTH = 2048;
const HEIGHT = 2253;
const LOGICAL_WIDTH = 400;
const LOGICAL_HEIGHT = 440;
const theme = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const blend = (name, percent) => `color-mix(in srgb, ${theme(name)} ${percent}%, transparent)`;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function garmentGeometry(pid, sleeve) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 440"><path d="${pathFor(pid, sleeve)}"/></svg>`;
  const parsed = new SVGLoader().parse(svg);
  const shape = SVGLoader.createShapes(parsed.paths[0])[0];
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 14,
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize: 4,
    bevelThickness: 3,
    curveSegments: 12,
  });
  const positions = geometry.attributes.position;
  const uv = new Float32Array(positions.count * 2);
  for (let i = 0; i < positions.count; i++) {
    const x = (positions.getX(i) - 200) / 100;
    const y = (220 - positions.getY(i)) / 100;
    const z =
      (positions.getZ(i) - 7) / 100 +
      0.16 * (1 - Math.min(1, (x * x) / 4)) +
      0.018 * Math.sin(x * 5 + y * 3) * Math.sin(y * 4);
    positions.setXYZ(i, x, y, z);
    uv[i * 2] = (x + 2) / 4;
    uv[i * 2 + 1] = (y + 2.2) / 4.4;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function makeWeaveMaps() {
  const normalCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  normalCanvas.width = normalCanvas.height = roughCanvas.width = roughCanvas.height = 256;
  const normal = normalCanvas.getContext('2d');
  const rough = roughCanvas.getContext('2d');
  normal.fillStyle = 'rgb(128,128,255)';
  normal.fillRect(0, 0, 256, 256);
  rough.fillStyle = 'rgb(220,220,220)';
  rough.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 4) {
    normal.fillStyle = 'rgb(117,139,250)';
    normal.fillRect(i, 0, 1, 256);
    normal.fillStyle = 'rgb(139,117,250)';
    normal.fillRect(0, i, 256, 1);
    rough.fillStyle = 'rgb(190,190,190)';
    rough.fillRect(i, 0, 1, 256);
    rough.fillRect(0, i, 256, 1);
  }
  const normalMap = new THREE.CanvasTexture(normalCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  normalMap.wrapS =
    normalMap.wrapT =
    roughnessMap.wrapS =
    roughnessMap.wrapT =
      THREE.RepeatWrapping;
  normalMap.repeat.set(8, 8);
  roughnessMap.repeat.set(8, 8);
  return { normalMap, roughnessMap };
}

function makeSurface(fabric) {
  const canvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  canvas.width = bumpCanvas.width = WIDTH;
  canvas.height = bumpCanvas.height = HEIGHT;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  return {
    canvas,
    bumpCanvas,
    map,
    bumpMap,
    material: new THREE.MeshPhysicalMaterial({
      map,
      bumpMap,
      bumpScale: 0.14,
      normalMap: fabric.normalMap,
      roughnessMap: fabric.roughnessMap,
      roughness: 0.86,
      metalness: 0,
      sheen: 0.55,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color(theme('--surface')),
    }),
  };
}

function paintSurface(surface, side, pid, sleeve, color, design, image) {
  const { canvas, bumpCanvas } = surface;
  const ctx = canvas.getContext('2d');
  const bump = bumpCanvas.getContext('2d');
  const path = new Path2D(pathFor(pid, sleeve));
  const scaleX = WIDTH / LOGICAL_WIDTH;
  const scaleY = HEIGHT / LOGICAL_HEIGHT;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  ctx.save();
  ctx.scale(scaleX, scaleY);
  ctx.clip(path);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  const folds = ctx.createLinearGradient(0, 0, LOGICAL_WIDTH, 0);
  folds.addColorStop(0, theme('--ink'));
  folds.addColorStop(0.18, theme('--surface'));
  folds.addColorStop(0.47, theme('--ink'));
  folds.addColorStop(0.69, theme('--surface'));
  folds.addColorStop(1, theme('--ink'));
  ctx.globalAlpha = 0.19;
  ctx.fillStyle = folds;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 6; i++) {
    const x = 115 + i * 31;
    ctx.beginPath();
    ctx.moveTo(x, 90);
    ctx.bezierCurveTo(x + 24, 165, x - 16, 260, x + 7, 385);
    ctx.lineWidth = i % 2 ? 3 : 6;
    ctx.strokeStyle = i % 2 ? theme('--surface') : theme('--ink');
    ctx.stroke();
  }
  ctx.globalAlpha = 0.46;
  ctx.strokeStyle = theme('--ink');
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(130, side === 'front' ? 64 : 67);
  ctx.quadraticCurveTo(200, side === 'front' ? 101 : 82, 270, side === 'front' ? 64 : 67);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(111, 394);
  ctx.quadraticCurveTo(200, 401, 289, 394);
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (design && image) {
    const aspect = image.naturalWidth / image.naturalHeight;
    const width = design.size * LOGICAL_WIDTH;
    const height = width / aspect;
    ctx.save();
    ctx.translate(design.x * LOGICAL_WIDTH, design.y * LOGICAL_HEIGHT);
    if (side === 'back') ctx.scale(-1, 1);
    ctx.rotate(((design.rotation || 0) * Math.PI) / 180);
    if (design.mode === 'embroidery') {
      ctx.shadowColor = blend('--ink', 58);
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 3;
      ctx.drawImage(image, -width / 2, -height / 2, width, height);
      ctx.shadowColor = 'transparent';
      ctx.globalCompositeOperation = 'source-atop';
      ctx.lineWidth = Math.max(0.8, width / 60);
      for (let x = -width; x < width; x += Math.max(3, width / 14)) {
        ctx.strokeStyle = blend('--accent', 62);
        ctx.beginPath();
        ctx.moveTo(x, -height / 2);
        ctx.lineTo(x + height, height / 2);
        ctx.stroke();
        ctx.strokeStyle = blend('--surface', 54);
        ctx.beginPath();
        ctx.moveTo(x + 2, -height / 2);
        ctx.lineTo(x + height + 2, height / 2);
        ctx.stroke();
      }
    } else {
      ctx.globalAlpha = 0.94;
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(image, -width / 2, -height / 2, width, height);
    }
    ctx.restore();
  }
  ctx.restore();

  bump.fillStyle = 'rgb(155,155,155)';
  bump.fillRect(0, 0, WIDTH, HEIGHT);
  bump.save();
  bump.scale(scaleX, scaleY);
  bump.clip(path);
  bump.fillStyle = 'rgb(205,205,205)';
  bump.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  bump.globalAlpha = 0.45;
  bump.strokeStyle = 'rgb(108,108,108)';
  bump.lineWidth = 1.4;
  for (let i = 0; i < 42; i++) {
    const x = 4 + i * 9.5;
    bump.beginPath();
    bump.moveTo(x, 75);
    bump.lineTo(x + 4, 400);
    bump.stroke();
  }
  if (design && design.mode === 'embroidery' && image) {
    const width = design.size * LOGICAL_WIDTH;
    const height = (width * image.naturalHeight) / image.naturalWidth;
    bump.save();
    bump.translate(design.x * LOGICAL_WIDTH, design.y * LOGICAL_HEIGHT);
    bump.rotate(((design.rotation || 0) * Math.PI) / 180);
    bump.fillStyle = 'rgb(248,248,248)';
    bump.fillRect(-width / 2, -height / 2, width, height);
    bump.strokeStyle = 'rgb(45,45,45)';
    bump.lineWidth = Math.max(1, width / 85);
    for (let x = -width; x < width; x += Math.max(3, width / 16)) {
      bump.beginPath();
      bump.moveTo(x, -height / 2);
      bump.lineTo(x + height, height / 2);
      bump.stroke();
    }
    bump.restore();
  }
  bump.restore();
  surface.map.needsUpdate = true;
  surface.bumpMap.needsUpdate = true;
}

function fabricSleeveGeometry(side, longSleeve) {
  const sign = side === 'left' ? -1 : 1;
  const length = longSleeve ? 1.47 : 0.88;
  const start = new THREE.Vector3(sign * 1.05, 1.34, 0);
  const end = new THREE.Vector3(sign * (longSleeve ? 2 : 1.72), 1.34 - length, 0);
  const direction = end.clone().sub(start).normalize();
  const perpendicular = new THREE.Vector3(-direction.y, direction.x, 0);
  const rings = 10;
  const around = 28;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const center = start.clone().lerp(end, t);
    const radius = 0.47 - t * 0.13;
    for (let j = 0; j <= around; j++) {
      const angle = (j / around) * Math.PI * 2;
      positions.push(
        center.x + perpendicular.x * Math.cos(angle) * radius,
        center.y + perpendicular.y * Math.cos(angle) * radius,
        Math.sin(angle) * radius * 0.76
      );
      uvs.push(j / around, t);
      if (i < rings && j < around) {
        const a = i * (around + 1) + j;
        const b = a + around + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, end, direction, perpendicular, radius: 0.34 };
}

function addStitchLine(group, points, material) {
  const curve = new THREE.CatmullRomCurve3(points);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.008, 5, false), material);
  group.add(mesh);
  return mesh;
}

function makeGarmentDetails(pid, color) {
  const group = new THREE.Group();
  const collarMaterial = new THREE.MeshPhysicalMaterial({
    color: shade(color, -12),
    roughness: 0.9,
    sheen: 0.5,
  });
  const stitchMaterial = new THREE.MeshBasicMaterial({ color: theme('--thread') });
  const hardwareMaterial = new THREE.MeshStandardMaterial({
    color: theme('--surface'),
    roughness: 0.48,
    metalness: 0.08,
  });
  const resources = [collarMaterial, stitchMaterial, hardwareMaterial];

  if (pid === 'polo') {
    for (const sign of [-1, 1]) {
      const flap = new THREE.Shape();
      flap.moveTo(sign * 0.08, 1.62);
      flap.lineTo(sign * 0.54, 1.72);
      flap.lineTo(sign * 0.3, 1.28);
      flap.lineTo(sign * 0.04, 1.45);
      flap.closePath();
      const flapMesh = new THREE.Mesh(new THREE.ShapeGeometry(flap), collarMaterial);
      flapMesh.position.z = 0.12;
      group.add(flapMesh);
    }
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 0.045), collarMaterial);
    placket.position.set(0, 1.22, 0.135);
    group.add(placket);
    for (const y of [1.38, 1.24, 1.1]) {
      const button = new THREE.Mesh(new THREE.SphereGeometry(0.027, 12, 8), hardwareMaterial);
      button.position.set(0, y, 0.17);
      group.add(button);
    }
    const collarSeam = addStitchLine(
      group,
      [
        new THREE.Vector3(-0.49, 1.66, 0.13),
        new THREE.Vector3(0, 1.48, 0.15),
        new THREE.Vector3(0.49, 1.66, 0.13),
      ],
      stitchMaterial
    );
    resources.push(collarSeam.geometry);
    const backCollar = addStitchLine(
      group,
      [
        new THREE.Vector3(-0.49, 1.63, -0.13),
        new THREE.Vector3(0, 1.73, -0.15),
        new THREE.Vector3(0.49, 1.63, -0.13),
      ],
      stitchMaterial
    );
    resources.push(backCollar.geometry);
  } else if (pid === 'hoodie') {
    const hood = new THREE.Shape();
    hood.moveTo(-0.53, 1.35);
    hood.bezierCurveTo(-0.72, 1.78, -0.47, 2.17, 0, 2.17);
    hood.bezierCurveTo(0.47, 2.17, 0.72, 1.78, 0.53, 1.35);
    hood.bezierCurveTo(0.29, 1.48, -0.29, 1.48, -0.53, 1.35);
    const hoodMesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(hood, {
        depth: 0.34,
        bevelEnabled: true,
        bevelSegments: 3,
        bevelSize: 0.045,
        bevelThickness: 0.04,
      }),
      collarMaterial
    );
    hoodMesh.position.z = -0.25;
    group.add(hoodMesh);
    const hoodOpening = addStitchLine(
      group,
      [
        new THREE.Vector3(-0.48, 1.42, 0.14),
        new THREE.Vector3(0, 1.53, 0.18),
        new THREE.Vector3(0.48, 1.42, 0.14),
      ],
      stitchMaterial
    );
    resources.push(hoodMesh.geometry, hoodOpening.geometry);
    for (const sign of [-1, 1]) {
      const cord = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.2, 1.54, 0.19),
        new THREE.Vector3(sign * 0.22, 1.16, 0.2),
        new THREE.Vector3(sign * 0.18, 0.88, 0.2),
      ]);
      const string = new THREE.Mesh(new THREE.TubeGeometry(cord, 20, 0.012, 6), hardwareMaterial);
      group.add(string);
      resources.push(string.geometry);
    }
  } else {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.06, 12, 64), collarMaterial);
    collar.scale.set(1.2, 0.42, 1);
    collar.position.set(0, 1.44, 0.2);
    group.add(collar);
    const backCollar = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.06, 12, 64), collarMaterial);
    backCollar.scale.set(1.2, 0.42, 1);
    backCollar.position.set(0, 1.44, -0.2);
    group.add(backCollar);
    for (const z of [0.2, -0.2]) {
      for (const radius of [0.36, 0.49]) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.009, 6, 64), stitchMaterial);
        rib.scale.set(1.2, 0.42, 1);
        rib.position.set(0, 1.44, z);
        group.add(rib);
        resources.push(rib.geometry);
      }
    }
    resources.push(collar.geometry, backCollar.geometry);
  }

  return { group, collarMaterial, resources };
}

export default function Shirt3D({
  pid,
  color,
  sleeve = 'short',
  view = 'front',
  designs,
  onDrag,
  onTransform,
  onSideChange,
  animate = false,
}) {
  const host = useRef(null);
  const sceneState = useRef({});
  const latest = useRef({});
  const [images, setImages] = useState({});
  latest.current = { designs, view, onDrag, onTransform, onSideChange, animate };

  const frontSrc = designs.front && designs.front.src;
  const backSrc = designs.back && designs.back.src;
  useEffect(() => {
    const loaded = {};
    for (const [side, src] of [
      ['front', frontSrc],
      ['back', backSrc],
    ]) {
      if (!src) {
        loaded[side] = null;
        continue;
      }
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => setImages((current) => ({ ...current, [side]: image }));
      image.onerror = () => setImages((current) => ({ ...current, [side]: null }));
      image.src = src;
    }
    setImages((current) => ({ ...current, ...loaded }));
  }, [frontSrc, backSrc]);

  const sleeveKey = pid === 'hoodie' ? 'full' : sleeve;
  useEffect(() => {
    const element = host.current;
    let frameId;
    const width = element.clientWidth || 520;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, width * 1.1, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    const canvas = renderer.domElement;
    canvas.style.cssText = 'width:100%;height:auto;display:block;touch-action:none;cursor:grab';
    element.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(29, 1 / 1.1, 0.1, 40);
    camera.position.set(0, 0, 10.6);
    camera.lookAt(0, 0, 0);
    scene.add(new THREE.HemisphereLight(theme('--surface'), theme('--stone'), 0.7));
    const environment = new THREE.PMREMGenerator(renderer);
    const envMap = environment.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envMap;
    environment.dispose();
    const key = new THREE.DirectionalLight(theme('--surface'), 1.75);
    key.position.set(-3.5, 5, 6);
    scene.add(key);
    const fill = new THREE.DirectionalLight(theme('--stone'), 0.42);
    fill.position.set(4, 1, 5);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(theme('--accent'), 0.9);
    rim.position.set(2, 3, -5);
    scene.add(rim);

    const fabric = makeWeaveMaps();
    const geometry = garmentGeometry(pid, sleeveKey);
    const frontSurface = makeSurface(fabric);
    const backSurface = makeSurface(fabric);
    const front = new THREE.Mesh(geometry, frontSurface.material);
    front.position.z = 0.045;
    const backGeometry = geometry.clone();
    const back = new THREE.Mesh(backGeometry, backSurface.material);
    back.rotation.y = Math.PI;
    back.position.z = -0.045;
    const garment = new THREE.Group();
    garment.add(front, back);
    scene.add(garment);

    const sleeveMaterial = new THREE.MeshPhysicalMaterial({
      color,
      normalMap: fabric.normalMap,
      roughnessMap: fabric.roughnessMap,
      roughness: 0.87,
      sheen: 0.6,
      sheenColor: new THREE.Color(theme('--surface')),
    });
    const longSleeve = sleeveKey === 'full';
    const sleeveParts = [];
    for (const side of ['left', 'right']) {
      const part = fabricSleeveGeometry(side, longSleeve);
      const mesh = new THREE.Mesh(part.geometry, sleeveMaterial);
      garment.add(mesh);
      sleeveParts.push({ ...part, mesh });
    }

    const details = makeGarmentDetails(pid, color);
    garment.add(details.group);
    const stitchMaterial = new THREE.MeshBasicMaterial({ color: theme('--thread') });
    const seams = [];
    const hem = addStitchLine(
      garment,
      [
        new THREE.Vector3(-0.91, -1.86, 0.12),
        new THREE.Vector3(0, -1.88, 0.12),
        new THREE.Vector3(0.91, -1.86, 0.12),
      ],
      stitchMaterial
    );
    for (const sign of [-1, 1]) {
      const line = addStitchLine(
        garment,
        [
          new THREE.Vector3(sign * 0.95, 1.1, 0.11),
          new THREE.Vector3(sign * 0.96, 0, 0.11),
          new THREE.Vector3(sign * 0.94, -1.83, 0.11),
        ],
        stitchMaterial
      );
      seams.push(line);
    }
    const cuffGeometry = [];
    for (const part of sleeveParts) {
      const points = [];
      const axis = part.direction;
      const normal = part.perpendicular;
      for (let i = 0; i <= 48; i++) {
        const angle = (i / 48) * Math.PI * 2;
        points.push(
          new THREE.Vector3(
            part.end.x + normal.x * Math.cos(angle) * part.radius,
            part.end.y + normal.y * Math.cos(angle) * part.radius,
            Math.sin(angle) * part.radius * 0.76
          )
        );
      }
      const cuff = addStitchLine(garment, points, stitchMaterial);
      cuffGeometry.push(cuff.geometry);
    }

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = shadowCanvas.height = 256;
    const shadowContext = shadowCanvas.getContext('2d');
    const gradient = shadowContext.createRadialGradient(128, 128, 10, 128, 128, 124);
    gradient.addColorStop(0, blend('--ink', 42));
    gradient.addColorStop(1, blend('--ink', 0));
    shadowContext.fillStyle = gradient;
    shadowContext.fillRect(0, 0, 256, 256);
    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.5, 1.15),
      new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -2.35;
    scene.add(shadow);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    for (const texture of [
      frontSurface.map,
      backSurface.map,
      frontSurface.bumpMap,
      backSurface.bumpMap,
      fabric.normalMap,
      fabric.roughnessMap,
    ]) {
      texture.anisotropy = maxAnisotropy;
      texture.generateMipmaps = true;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.needsUpdate = true;
    }

    const state = {
      rotation: latest.current.view === 'back' ? Math.PI : 0,
      target: latest.current.view === 'back' ? Math.PI : 0,
      velocity: 0,
      reportedSide: latest.current.view,
      userRotating: false,
      mode: null,
      lastX: 0,
      offset: { x: 0, y: 0 },
      pointers: new Map(),
      pinch: null,
    };
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const hit = (event) => {
      const rect = canvas.getBoundingClientRect();
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(pointer, camera);
      const intersections = raycaster.intersectObjects([front, back]);
      if (!intersections.length) return null;
      const point = intersections[0];
      return {
        side: point.object === front ? 'front' : 'back',
        x: point.uv.x,
        y: 1 - point.uv.y,
      };
    };
    const pointerDistance = () => {
      const points = [...state.pointers.values()];
      return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    };
    canvas.onpointerdown = (event) => {
      canvas.setPointerCapture(event.pointerId);
      state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (state.pointers.size > 1) {
        const current = latest.current.designs[latest.current.view];
        if (current) {
          state.pinch = { distance: Math.max(1, pointerDistance()), size: current.size };
          state.mode = 'pinch';
        }
        return;
      }
      const point = hit(event);
      const current = point && latest.current.designs[point.side];
      state.lastX = event.clientX;
      state.velocity = 0;
      state.userRotating = false;
      state.mode = 'rotate';
      if (point && current && point.side === latest.current.view) {
        const bounds = current.size * 0.6;
        if (Math.abs(point.x - current.x) < bounds && Math.abs(point.y - current.y) < bounds) {
          state.mode = 'move';
          state.offset = { x: current.x - point.x, y: current.y - point.y };
        }
      }
      state.userRotating = state.mode === 'rotate';
      canvas.style.cursor = state.mode === 'move' ? 'move' : 'grabbing';
    };
    canvas.onpointermove = (event) => {
      if (state.pointers.has(event.pointerId)) {
        state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      }
      const currentProps = latest.current;
      if (state.mode === 'pinch' && state.pinch && state.pointers.size > 1) {
        const distance = pointerDistance();
        currentProps.onTransform?.(currentProps.view, {
          size: clamp(state.pinch.size * (distance / state.pinch.distance), 0.05, 0.56),
        });
      } else if (state.mode === 'move') {
        const point = hit(event);
        if (point && point.side === currentProps.view) {
          currentProps.onDrag?.(
            point.side,
            clamp(point.x + state.offset.x, 0.02, 0.98),
            clamp(point.y + state.offset.y, 0.02, 0.98)
          );
        }
      } else if (state.mode === 'rotate') {
        const delta = event.clientX - state.lastX;
        state.velocity = delta * 0.012;
        state.target += state.velocity;
        state.lastX = event.clientX;
      }
    };
    const endPointer = (event) => {
      state.pointers.delete(event.pointerId);
      state.mode = null;
      state.pinch = null;
      canvas.style.cursor = 'grab';
    };
    canvas.onpointerup = endPointer;
    canvas.onpointercancel = endPointer;
    const resizeObserver = new ResizeObserver(() => {
      const nextWidth = element.clientWidth;
      if (nextWidth) renderer.setSize(nextWidth, nextWidth * 1.1, false);
    });
    resizeObserver.observe(element);

    const repaint = (props, loadedImages) => {
      paintSurface(
        frontSurface,
        'front',
        pid,
        sleeveKey,
        props.color,
        props.designs.front,
        loadedImages.front
      );
      paintSurface(
        backSurface,
        'back',
        pid,
        sleeveKey,
        props.color,
        props.designs.back,
        loadedImages.back
      );
      sleeveMaterial.color.set(props.color);
      details.collarMaterial.color.set(shade(props.color, -12));
    };
    sceneState.current = {
      repaint,
      state,
      frontSurface,
      backSurface,
      fabric,
      images,
    };
    repaint({ ...latest.current, color }, images);
    let lastFrame = performance.now();
    const tick = (now) => {
      const delta = Math.min(0.05, (now - lastFrame) / 1000);
      lastFrame = now;
      if (!state.mode) {
        state.velocity *= 0.93;
        state.target += state.velocity;
        if (latest.current.animate) state.target += delta * 0.13;
      }
      state.rotation += (state.target - state.rotation) * 0.11;
      if (!latest.current.animate && state.userRotating && !state.mode) {
        const side = Math.cos(state.rotation) < 0 ? 'back' : 'front';
        if (side !== state.reportedSide) {
          state.reportedSide = side;
          state.userRotating = false;
          latest.current.onSideChange?.(side);
        }
      }
      garment.rotation.y = state.rotation;
      garment.rotation.x = Math.sin(now / 3100) * 0.018;
      garment.position.y = Math.sin(now / 1900) * 0.025;
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      renderer.dispose();
      envMap.dispose();
      geometry.dispose();
      backGeometry.dispose();
      [frontSurface, backSurface].forEach((surface) => {
        surface.map.dispose();
        surface.bumpMap.dispose();
        surface.material.dispose();
      });
      [sleeveMaterial, stitchMaterial, shadow.material].forEach((material) => material.dispose());
      sleeveParts.forEach((part) => part.geometry.dispose());
      cuffGeometry.forEach((item) => item.dispose());
      seams.forEach((item) => item.geometry.dispose());
      hem.geometry.dispose();
      details.resources.forEach((resource) => resource.dispose?.());
      details.collarMaterial.dispose();
      fabric.normalMap.dispose();
      fabric.roughnessMap.dispose();
      shadow.geometry.dispose();
      shadowTexture.dispose();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      sceneState.current = {};
    };
  }, [pid, sleeveKey]);

  useEffect(() => {
    const state = sceneState.current.state;
    if (!state || latest.current.animate) return;
    const target = view === 'back' ? Math.PI : 0;
    state.reportedSide = view;
    state.userRotating = false;
    state.velocity = 0;
    state.target = target + Math.PI * 2 * Math.round((state.target - target) / (Math.PI * 2));
  }, [view, pid, sleeveKey]);

  useEffect(() => {
    const current = sceneState.current;
    if (!current.repaint) return;
    current.images = images;
    current.repaint({ ...latest.current, color }, images);
  }, [
    color,
    images,
    designs.front?.src,
    designs.front?.x,
    designs.front?.y,
    designs.front?.size,
    designs.front?.rotation,
    designs.front?.mode,
    designs.back?.src,
    designs.back?.x,
    designs.back?.y,
    designs.back?.size,
    designs.back?.rotation,
    designs.back?.mode,
  ]);

  return <div ref={host} className="s3d" />;
}
