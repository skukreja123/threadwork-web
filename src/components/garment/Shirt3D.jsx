import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  anatomy,
  backPath,
  designBox,
  drawDetails,
  embroider,
  embroideryRelief,
  filledPath,
  folds,
  heightField,
  CELL,
  NX,
  NY,
  zAt,
} from '@/lib/garment/drawing';
import { shade } from '@/lib/garment/shapes';

const U = 0.01; // world units per garment unit
// texture pixels per garment unit: 3 in the studio (sharp at full screen), 2 for the small animated hero
const texFor = (animate) => (animate ? 2 : 3);
const wx = (x) => (x - 200) * U,
  wy = (y) => (220 - y) * U;

/* One small tile of single-jersey knit: columns of little V loops. Used as fabric relief everywhere. */
let knit;
function knitTile() {
  if (knit) return knit;
  const c = document.createElement('canvas');
  c.width = c.height = 8;
  const g = c.getContext('2d'),
    id = g.createImageData(8, 8);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const lx = x % 4,
        leg = lx < 2 ? lx : 3 - lx,
        v = ((y + (lx < 2 ? lx : -lx) + 8) % 4) / 4;
      const h =
        128 +
        46 * Math.cos(Math.PI * v * 2) * (0.55 + 0.45 * (leg / 1)) -
        (lx === 0 || lx === 3 ? 18 : 0);
      const i = (y * 8 + x) * 4;
      id.data[i] = id.data[i + 1] = id.data[i + 2] = Math.max(0, Math.min(255, h));
      id.data[i + 3] = 255;
    }
  g.putImageData(id, 0, 0);
  return (knit = c);
}
let ribTex;
function ribTexture() {
  if (ribTex) return ribTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 8;
  const g = c.getContext('2d');
  for (let x = 0; x < 64; x++) {
    const v = 128 + 80 * Math.sin((x / 64) * Math.PI * 2 * 8);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x, 0, 1, 8);
  }
  ribTex = new THREE.CanvasTexture(c);
  ribTex.wrapS = ribTex.wrapT = THREE.RepeatWrapping;
  return ribTex;
}
const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
const srgb = (hex, k) => {
  const c = new THREE.Color(hex).multiplyScalar(k);
  return c.convertLinearToSRGB();
};

/**
 * Grid geometry lifted by the height field. Grid points just outside the outline are pulled onto the
 * outline itself, so the side walls end exactly where the cloth ends: no jagged teeth at the edges,
 * and the front and back panels meet in a clean side seam.
 */
function buildGeometry(z, f, d) {
  const g = new THREE.PlaneGeometry(4, 4.4, NX, NY),
    p = g.attributes.position,
    uv = g.attributes.uv,
    W = NX + 1,
    H = NY + 1;
  for (let k = 0; k < p.count; k++) p.setZ(k, z[k]);
  const rim = [];
  const ctx = document.createElement('canvas').getContext('2d'),
    P = new Path2D(filledPath(d)),
    inside = (x, y) => ctx.isPointInPath(P, x, y);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (f.mask[k]) continue;
      let dx = 0,
        dy = 0,
        n = 0;
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const ii = i + a,
            jj = j + b;
          if ((a || b) && ii >= 0 && jj >= 0 && ii < W && jj < H && f.mask[jj * W + ii]) {
            dx += a;
            dy += b;
            n++;
          }
        }
      if (!n) continue;
      const ox = i * CELL,
        oy = j * CELL;
      // move the vertex onto the nearest point of the outline. Try the direction of its inside neighbours first,
      // then a ring of directions: a vertex left off the outline makes a sawtooth along the edge.
      const L0 = Math.hypot(dx, dy),
        dirs = L0 ? [[dx / L0, dy / L0]] : [];
      for (let t = 0; t < 16; t++)
        dirs.push([Math.cos((t * Math.PI) / 8), Math.sin((t * Math.PI) / 8)]);
      let best = null;
      for (const [ux, uy] of dirs) {
        let lo = 0,
          hi = CELL * 1.5;
        if (!inside(ox + ux * hi, oy + uy * hi)) continue;
        for (let it = 0; it < 14; it++) {
          const m = (lo + hi) / 2;
          if (inside(ox + ux * m, oy + uy * m)) hi = m;
          else lo = m;
        }
        if (!best || hi < best[0]) best = [hi, ux, uy];
      }
      if (!best) continue;
      const bx = ox + best[1] * best[0],
        by = oy + best[2] * best[0];
      p.setXYZ(k, wx(bx), wy(by), 0);
      uv.setXY(k, bx / 400, 1 - by / 440);
      rim.push([k, -best[1], best[2]]); // outward, in world axes (y points up)
    }
  g.computeVertexNormals();
  // on the rim the cloth turns over from front to back, so its normal lies flat and points straight out.
  // Left to the triangles, the steep last row gives every other vertex a different normal: a sawtooth.
  const nr = g.attributes.normal;
  for (const [k, x, y] of rim) nr.setXYZ(k, x, y, 0);
  // the row just inside leans halfway towards it
  for (const [k, x, y] of rim) {
    const i = k % W,
      j = (k / W) | 0;
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const q = (j + b) * W + i + a;
      if (i + a < 0 || i + a >= W || j + b < 0 || j + b >= H || !f.mask[q]) continue;
      const v = new THREE.Vector3(nr.getX(q), nr.getY(q), nr.getZ(q));
      v.normalize()
        .add(new THREE.Vector3(x, y, 0).multiplyScalar(0.35))
        .normalize();
      nr.setXYZ(q, v.x, v.y, v.z);
    }
  }
  return g;
}
/** Rolled rib, hood band or collar stand following the neckline over the shoulders. */
function neckLoop(f, n, backQy, r, frontOnly = false, backOnly = false) {
  const pts = [],
    q = (a, c, b, t) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * c + t * t * b;
  const N = 24;
  if (!backOnly)
    for (let i = 0; i <= N; i++) {
      const t = i / N,
        x = q(n.x0, 200, n.x1, t),
        y = q(n.y0, n.qy, n.y1, t);
      pts.push(new THREE.Vector3(wx(x), wy(y) + r * 0.35, zAt(f, x, y) + r * 0.55));
    }
  if (!frontOnly)
    for (let i = backOnly ? 0 : 1; i < (backOnly ? N + 1 : N); i++) {
      const t = i / N,
        x = q(n.x1, 200, n.x0, t),
        y = q(n.y1, backQy, n.y0, t);
      pts.push(new THREE.Vector3(wx(x), wy(y) + r * 0.35, -(zAt(f, x, y) + r * 0.55)));
    }
  const curve = new THREE.CatmullRomCurve3(pts, !frontOnly && !backOnly, 'centripetal');
  return new THREE.TubeGeometry(curve, 160, r, 14, !frontOnly && !backOnly);
}
/** Polo collar flap, built as a thin shell lying on the shirt, with uvs taken straight from the front artwork. */
function collarFlap(f, pts, lift) {
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, p.y)));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 3,
    bevelEnabled: true,
    bevelThickness: 0.8,
    bevelSize: 1.2,
    bevelSegments: 3,
    curveSegments: 8,
  });
  const p = g.attributes.position,
    uv = g.attributes.uv;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k),
      y = p.getY(k),
      zz = p.getZ(k);
    uv.setXY(k, x / 400, 1 - y / 440);
    p.setXYZ(k, wx(x), wy(y), zAt(f, x, y) + lift + zz * U * 0.9);
  }
  g.computeVertexNormals();
  return g;
}

/* building the body shape takes a moment, so each garment is built once and reused */
const shapes = new Map();
function shapeFor(d) {
  if (!shapes.has(d)) {
    const fld = heightField(d);
    shapes.set(d, {
      fld,
      geoF: buildGeometry(folds(fld, 0.7), fld, d),
      geoB: buildGeometry(folds(fld, 2.9), fld, d),
    });
  }
  return shapes.get(d);
}

/** A side's pictures, bottom to top. A side can hold one design object (the home page) or a list of layers. */
export const layersOf = (v) => (!v ? [] : Array.isArray(v) ? v : [{ id: 'one', ...v }]);
const layerKey = (l) =>
  [l.id, l.x, l.y, l.size, l.mode, l.src && l.src.length, l.src && l.src.slice(-24)].join('|');

export default function Shirt3D({
  pid,
  color,
  sleeve = 'short',
  view = 'front',
  designs,
  onDrag,
  onResize,
  onPick,
  onFacing,
  onLost,
  animate = false,
  aspect = 1.1,
}) {
  const host = useRef(null),
    S = useRef({}),
    D = useRef({});
  const [imgs, setImgs] = useState({});
  D.current = { designs, view, onDrag, onResize, onPick, onFacing, onLost, animate, color, imgs };
  // pictures by address, loaded once each; the list changes only when a picture is added, swapped or removed
  const srcs = [
      ...new Set(
        [...layersOf(designs.front), ...layersOf(designs.back)].map((l) => l.src).filter(Boolean)
      ),
    ],
    srcKey = srcs.map((x) => x.length + x.slice(-24)).join(',');
  useEffect(() => {
    let live = true;
    setImgs((m) => {
      const keep = {};
      srcs.forEach((x) => m[x] && (keep[x] = m[x]));
      return keep;
    });
    srcs.forEach((x) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => live && setImgs((m) => (m[x] ? m : { ...m, [x]: im }));
      im.src = x;
    });
    return () => (live = false);
  }, [srcKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const sleeveKey = pid === 'hoodie' ? 'full' : sleeve;

  useEffect(() => {
    const el = host.current;
    const TEX = texFor(animate),
      TW = 400 * TEX,
      TH = 440 * TEX;
    let raf;
    const ren = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    ren.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    const w0 = el.clientWidth || 520;
    ren.setSize(w0, w0 * aspect, false);
    ren.outputColorSpace = THREE.SRGBColorSpace;
    ren.toneMapping = THREE.ACESFilmicToneMapping;
    ren.toneMappingExposure = 1.05;
    ren.shadowMap.enabled = true;
    ren.shadowMap.type = THREE.PCFShadowMap;
    const cv = ren.domElement;
    cv.style.cssText = 'width:100%;height:auto;display:block;touch-action:none;cursor:grab';
    el.appendChild(cv);
    // the graphics driver can drop the 3D context (low memory, driver reset): hand over to the page's fallback
    const lost = (e) => {
      e.preventDefault();
      D.current.onLost?.();
    };
    cv.addEventListener('webglcontextlost', lost);
    const scene = new THREE.Scene(),
      cam = new THREE.PerspectiveCamera(28, 1 / aspect, 0.1, 50);
    cam.position.set(0, 0.05, 13);
    const pm = new THREE.PMREMGenerator(ren);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f9c, 0.35));
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(4, 6, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, {
      left: -3.2,
      right: 3.2,
      top: 3.2,
      bottom: -3.2,
      near: 1,
      far: 25,
    });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.06;
    key.shadow.radius = 4;
    const fill = new THREE.DirectionalLight(0xffffff, 0.55);
    fill.position.set(-6, 1.5, 4);
    const rim = new THREE.DirectionalLight(0xffffff, 1.1);
    rim.position.set(-3, 4, -7);
    const rim2 = new THREE.DirectionalLight(0xffffff, 0.5);
    rim2.position.set(4, 1, -6);
    scene.add(key, fill, rim, rim2);

    const A = anatomy(pid, sleeveKey),
      d = A.d,
      shape = shapeFor(d),
      fld = shape.fld,
      geoF = shape.geoF.clone(),
      geoB = shape.geoB.clone();
    const filled = new Path2D(filledPath(d)),
      backQy = Math.round(A.n.y0 + (A.n.qy - A.n.y0) * 0.32);
    const inner = { value: new THREE.Color() };

    /* One side of the garment: colour canvas, relief canvas, cut-out mask and the static detail layers. */
    const mkSide = (side) => {
      const c = canvas(TW, TH),
        b = canvas(TW, TH),
        al = canvas(TW, TH),
        shadeC = canvas(TW, TH),
        bumpC = canvas(TW, TH);
      const ag = al.getContext('2d');
      ag.fillStyle = '#000';
      ag.fillRect(0, 0, TW, TH);
      ag.setTransform(TEX, 0, 0, TEX, 0, 0);
      ag.fillStyle = '#fff';
      const ap = new Path2D(side === 'back' ? backPath(d) : d);
      ag.fill(ap);
      // a hair wider than the mesh: the edge vertices sit exactly on the outline, so a cut that is exactly on it
      // nicks holes into the rim wherever the texture's pixels fall short
      ag.strokeStyle = '#fff';
      ag.lineWidth = 3;
      ag.lineJoin = 'round';
      ag.stroke(ap);
      const sg = shadeC.getContext('2d');
      sg.fillStyle = '#fff';
      sg.fillRect(0, 0, TW, TH);
      sg.setTransform(TEX, 0, 0, TEX, 0, 0);
      drawDetails(sg, pid, sleeveKey, side, 'shade');
      // a faint knit in the colour (mipmaps keep it calm at any distance); the relief map stays smooth
      // except for seams and stitches, because fine bump detail shimmers when the shirt turns
      sg.save();
      sg.setTransform(1, 0, 0, 1, 0, 0);
      sg.globalAlpha = 0.07;
      sg.globalCompositeOperation = 'multiply';
      sg.fillStyle = sg.createPattern(knitTile(), 'repeat');
      sg.fillRect(0, 0, TW, TH);
      sg.restore();
      const bg = bumpC.getContext('2d');
      bg.fillStyle = 'rgb(128,128,128)';
      bg.fillRect(0, 0, TW, TH);
      bg.setTransform(TEX, 0, 0, TEX, 0, 0);
      drawDetails(bg, pid, sleeveKey, side, 'bump');
      const t = new THREE.CanvasTexture(c),
        bt = new THREE.CanvasTexture(b),
        at = new THREE.CanvasTexture(al);
      t.colorSpace = THREE.SRGBColorSpace;
      for (const x of [t, bt, at]) x.anisotropy = ren.capabilities.getMaxAnisotropy();
      const m = new THREE.MeshPhysicalMaterial({
        map: t,
        bumpMap: bt,
        bumpScale: 3,
        alphaMap: at,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.86,
        metalness: 0,
        sheen: 0.7,
        sheenRoughness: 0.55,
        envMapIntensity: 0.55,
      });
      // the inside of the garment, seen through the neck, is in shadow and carries no print
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uInner = inner;
        sh.fragmentShader =
          'uniform vec3 uInner;\n' +
          sh.fragmentShader.replace(
            '#include <dithering_fragment>',
            '#include <dithering_fragment>\nif(!gl_FrontFacing) gl_FragColor.rgb = uInner * (0.55 + 0.45 * vMapUv.y);'
          );
      };
      return { side, c, b, t, bt, at, m, shadeC, bumpC, emb: null };
    };
    const F = mkSide('front'),
      B = mkSide('back');

    const group = new THREE.Group();
    scene.add(group);
    const front = new THREE.Mesh(geoF, F.m);
    const back = new THREE.Mesh(geoB, B.m);
    back.rotation.y = Math.PI;
    group.add(front, back);
    const trimM = new THREE.MeshPhysicalMaterial({
      bumpMap: ribTexture(),
      bumpScale: 2,
      roughness: 0.9,
      sheen: 0.6,
      sheenRoughness: 0.6,
      envMapIntensity: 0.5,
    });
    const extra = [];
    const add = (geo, mat) => {
      const ms = new THREE.Mesh(geo, mat);
      group.add(ms);
      extra.push(ms);
      return ms;
    };
    let flapMat = null,
      btnMat = null;
    if (pid === 'polo') {
      add(neckLoop(fld, A.n, backQy, 0.055, false, true), trimM); // collar stand behind the neck
      flapMat = new THREE.MeshPhysicalMaterial({
        map: F.t,
        bumpMap: F.bt,
        bumpScale: 1.2,
        side: THREE.DoubleSide,
        roughness: 0.85,
        sheen: 0.7,
        sheenRoughness: 0.55,
        envMapIntensity: 0.55,
      });
      const n = A.n,
        L = [
          { x: n.x0 - 10, y: n.y0 },
          { x: n.x0 + 12, y: n.y0 - 4 },
          { x: 198, y: n.qy - 18 },
          { x: 199, y: n.qy - 6 },
          { x: 170, y: n.qy + 24 },
        ];
      add(collarFlap(fld, L, 0.045), flapMat);
      add(collarFlap(fld, L.map((p) => ({ x: 400 - p.x, y: p.y })).reverse(), 0.045), flapMat);
      btnMat = new THREE.MeshPhysicalMaterial({
        roughness: 0.25,
        clearcoat: 1,
        clearcoatRoughness: 0.2,
      });
      [n.qy + 24, n.qy + 50].forEach((y) => {
        const bt = add(new THREE.CylinderGeometry(0.045, 0.045, 0.025, 24), btnMat);
        bt.rotation.x = Math.PI / 2;
        bt.position.set(0, wy(y), zAt(fld, 200, y) + 0.018);
      });
    } else if (pid === 'hoodie') {
      add(neckLoop(fld, A.n, backQy, 0.1), trimM);
      const hood = add(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), trimM);
      hood.material = new THREE.MeshPhysicalMaterial({
        roughness: 0.9,
        sheen: 0.6,
        side: THREE.DoubleSide,
        envMapIntensity: 0.5,
      });
      hood.material.userData.tint = true;
      hood.scale.set(0.82, 0.62, 0.42);
      hood.rotation.x = -0.9;
      hood.position.set(0, wy(A.n.y0) - 0.2, -0.42);
      const cord = new THREE.MeshPhysicalMaterial({ color: 0xf1f1ef, roughness: 0.7, sheen: 0.4 });
      [-1, 1].forEach((sgn) => {
        const x0 = 200 + sgn * 22,
          y0 = A.n.qy - 4,
          pts = [0, 0.35, 0.7, 1].map(
            (t) =>
              new THREE.Vector3(
                wx(x0 + sgn * 6 * t),
                wy(y0 + 95 * t),
                zAt(fld, x0, y0 + 95 * t) + 0.06 + 0.02 * Math.sin(t * 3)
              )
          );
        add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.018, 8), cord);
        const tip = add(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 12), cord);
        tip.position.copy(pts[3]).add(new THREE.Vector3(0, -0.05, 0));
      });
    } else {
      add(neckLoop(fld, A.n, backQy, pid === 'wtop' || pid === 'crop' ? 0.032 : 0.042), trimM); // ribbed crew neck
    }
    group.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });

    const sc = canvas(128, 128),
      sg = sc.getContext('2d'),
      rg = sg.createRadialGradient(64, 64, 4, 64, 64, 62);
    rg.addColorStop(0, 'rgba(10,12,30,.42)');
    rg.addColorStop(1, 'rgba(10,12,30,0)');
    sg.fillStyle = rg;
    sg.fillRect(0, 0, 128, 128);
    const floorShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 1.2),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(sc),
        transparent: true,
        depthWrite: false,
      })
    );
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.y = -2.55;
    scene.add(floorShadow);

    const st = {
      rot: -0.7, // a short turn into place on load
      vel: 0,
      target: D.current.view === 'back' ? Math.PI : 0,
      mode: null,
      lx: 0,
      off: { x: 0, y: 0 },
      disp: {},
      lift: { front: 0, back: 0 },
      liftT: { front: 0, back: 0 },
      dragId: null, // the layer being dragged, which lifts off the fabric
      facing: D.current.view,
      dragSide: null,
      needsDraw: true,
    };

    /* paints one side: colour, picture, construction shading, then the relief */
    const paint = (o) => {
      const q = D.current,
        s = S.current,
        side = o.side;
      const layers = layersOf(q.designs[side]),
        x = o.c.getContext('2d');
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, TW, TH);
      x.setTransform(TEX, 0, 0, TEX, 0, 0);
      x.save();
      x.clip(filled);
      x.fillStyle = s.color || '#ffffff';
      x.fillRect(0, 0, 400, 440);
      const y = o.b.getContext('2d');
      y.setTransform(1, 0, 0, 1, 0, 0);
      y.drawImage(o.bumpC, 0, 0);
      const embs = o.emb || (o.emb = new Map());
      layers.forEach((l, li) => {
        let dz = l;
        if (li === 0 && st.disp[side]) dz = { ...dz, ...st.disp[side] };
        const img = s.imgs && s.imgs[l.src];
        if (!img) return;
        const lift = l.id === st.dragId ? st.lift[side] : 0,
          { w, h } = designBox(img, dz.size * (1 + 0.035 * lift)),
          x0 = dz.x - w / 2,
          y0 = dz.y - h / 2;
        if (dz.mode === 'embroidery') {
          const key = img.src.length + img.src.slice(-24) + '|' + Math.round(w * TEX);
          if (!embs.has(key)) {
            const e = embroider(img, w * TEX, h * TEX);
            if (embs.size > 16) embs.clear();
            embs.set(key, { e, r: embroideryRelief(e) });
          }
          const em = embs.get(key);
          x.save();
          x.shadowColor = `rgba(0,0,0,${0.45 + 0.15 * lift})`;
          x.shadowBlur = (2.5 + 8 * lift) * TEX;
          x.shadowOffsetY = (1 + 3 * lift) * TEX;
          x.drawImage(em.e, x0, y0, w, h);
          x.restore();
          y.drawImage(em.r, x0 * TEX, y0 * TEX, w * TEX, h * TEX);
        } else {
          x.save();
          if (lift > 0.01) {
            x.shadowColor = `rgba(0,0,0,${0.35 * lift})`;
            x.shadowBlur = 10 * lift * TEX;
            x.shadowOffsetY = 4 * lift * TEX;
          }
          x.globalAlpha = 0.97;
          x.drawImage(img, x0, y0, w, h);
          x.restore();
          // ink fills the knit a little, so a print is smoother than bare cotton
          y.save();
          y.globalAlpha = 0.4;
          y.filter = 'brightness(0) invert(0.5)';
          y.drawImage(img, x0 * TEX, y0 * TEX, w * TEX, h * TEX);
          y.restore();
        }
      });
      x.globalCompositeOperation = 'multiply';
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.drawImage(o.shadeC, 0, 0);
      x.restore();
      o.t.needsUpdate = o.bt.needsUpdate = true;
    };
    // painting is the expensive part: mark sides dirty and paint each at most once per frame
    const dirty = new Set();
    const repaint = (only) => {
      if (only) dirty.add(only);
      else {
        dirty.add('front');
        dirty.add('back');
      }
    };
    const flush = () => {
      if (!dirty.size || !S.current.imgs) return;
      [F, B].forEach((o) => dirty.has(o.side) && paint(o));
      dirty.clear();
    };
    const recolor = (hex) => {
      trimM.color.set(hex);
      extra.forEach((m) => m.material.userData.tint && m.material.color.set(shade(hex, -14)));
      extra.forEach((m) => m.material.userData.tint && m.material.sheenColor.set(hex));
      F.m.sheenColor.set(hex).lerp(new THREE.Color(0xffffff), 0.5);
      B.m.sheenColor.copy(F.m.sheenColor);
      trimM.sheenColor.copy(F.m.sheenColor);
      if (flapMat) flapMat.sheenColor.copy(F.m.sheenColor);
      if (btnMat) {
        const c = new THREE.Color(hex),
          l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
        btnMat.color.set(l < 0.25 ? 0xf4f2ec : shade(hex, -40));
      }
      inner.value.copy(srgb(hex, 0.28));
    };
    S.current = { ...S.current, repaint, recolor, st };

    /* pointer: drag the picture where it is hit, turn the garment anywhere else */
    const ray = new THREE.Raycaster(),
      mv = new THREE.Vector2();
    const hit = (e, only) => {
      const rc = cv.getBoundingClientRect();
      mv.set(
        ((e.clientX - rc.left) / rc.width) * 2 - 1,
        -((e.clientY - rc.top) / rc.height) * 2 + 1
      );
      ray.setFromCamera(mv, cam);
      const objs = only ? [only === 'front' ? front : back] : [front, back, ...extra];
      const hs = ray
        .intersectObjects(objs, false)
        .filter((h) => h.object === front || h.object === back || !only);
      if (!hs.length || (hs[0].object !== front && hs[0].object !== back)) return null;
      const h = hs[0];
      return {
        side: h.object === front ? 'front' : 'back',
        x: h.uv.x * 400,
        y: (1 - h.uv.y) * 440,
      };
    };
    /** The top layer under the pointer, if any. */
    const overDesign = (hh) => {
      const q = D.current;
      if (!hh || hh.side !== st.facing || !q.onDrag) return null;
      const ls = layersOf(q.designs[hh.side]);
      for (let i = ls.length - 1; i >= 0; i--) {
        const dz = ls[i],
          img = S.current.imgs && S.current.imgs[dz.src];
        if (!img) continue;
        const { w, h } = designBox(img, dz.size);
        if (Math.abs(hh.x - dz.x) < w / 2 + 4 && Math.abs(hh.y - dz.y) < h / 2 + 4) return dz;
      }
      return null;
    };
    cv.onpointerdown = (e) => {
      const hh = hit(e);
      st.mode = 'rot';
      st.user = true;
      st.lx = e.clientX;
      st.vel = 0;
      const dz = overDesign(hh);
      if (dz) {
        st.mode = 'move';
        st.dragSide = hh.side;
        st.dragId = dz.id;
        st.off = { x: dz.x - hh.x, y: dz.y - hh.y };
        st.liftT[hh.side] = 1;
        if (D.current.onPick) D.current.onPick(hh.side, dz.id);
      }
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {
        /* some browsers refuse to capture; dragging still works while the pointer stays on the shirt */
      }
      cv.style.cursor = st.mode === 'move' ? 'grabbing' : 'ew-resize';
    };
    cv.onpointermove = (e) => {
      const q = D.current;
      if (st.mode === 'move') {
        const hh = hit(e, st.dragSide);
        if (hh && q.onDrag)
          q.onDrag(
            st.dragSide,
            Math.max(8, Math.min(392, hh.x + st.off.x)),
            Math.max(8, Math.min(432, hh.y + st.off.y)),
            st.dragId
          );
      } else if (st.mode === 'rot') {
        st.vel = (e.clientX - st.lx) * 0.011;
        st.target += st.vel;
        st.lx = e.clientX;
      } else cv.style.cursor = overDesign(hit(e)) ? 'grab' : 'ew-resize';
    };
    cv.onpointerup = cv.onpointercancel = () => {
      if (st.dragSide) st.liftT[st.dragSide] = 0;
      st.mode = st.dragSide = null;
      // the lift settles back next frame; keep dragId until then so the shadow fades on the right layer
      cv.style.cursor = 'grab';
    };
    cv.onwheel = (e) => {
      const q = D.current,
        hh = hit(e);
      const dz = q.onResize && overDesign(hh);
      if (!dz) return;
      e.preventDefault();
      q.onResize(hh.side, Math.max(16, Math.min(200, dz.size - Math.sign(e.deltaY) * 6)), dz.id);
    };
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      if (w) ren.setSize(w, w * aspect, false);
      st.needsDraw = true;
    });
    ro.observe(el);

    const tick = () => {
      const q = D.current;
      if (!st.mode) {
        st.vel *= 0.9;
        st.target += st.vel;
        // once the spin slows, settle on the nearest side: front or back, like laying the shirt flat again
        if (Math.abs(st.vel) < 0.004 && !q.animate) {
          const half = Math.PI;
          st.target += (Math.round(st.target / half) * half - st.target) * 0.08;
        }
      }
      const moving = Math.abs(st.target - st.rot) > 0.0005 || Math.abs(st.vel) > 0.0005;
      st.rot += (st.target - st.rot) * 0.12;
      group.rotation.y = st.rot;
      const facing = Math.cos(st.rot) >= 0 ? 'front' : 'back';
      if (facing !== st.facing) {
        st.facing = facing;
        if (q.onFacing && st.user) q.onFacing(facing);
      }
      ['front', 'back'].forEach((side) => {
        if (st.lift[side] !== st.liftT[side]) {
          st.lift[side] = st.liftT[side];
          repaint(side);
        }
      });
      if (q.animate) {
        let moved = false;
        ['front', 'back'].forEach((side) => {
          const dz = layersOf(q.designs[side])[0];
          if (!dz) return;
          const c = st.disp[side] || (st.disp[side] = { x: dz.x, y: dz.y, size: dz.size });
          ['x', 'y', 'size'].forEach((kk) => {
            const df = dz[kk] - c[kk];
            if (Math.abs(df) > 0.15) {
              c[kk] += df * 0.1;
              moved = true;
            }
          });
        });
        if (moved) repaint('front');
      }
      // draw only when something changed: a still shirt costs nothing, so the rest of the page stays fast
      const painted = dirty.size > 0;
      flush();
      if (moving || painted || st.needsDraw || st.mode) {
        ren.render(scene, cam);
        st.needsDraw = false;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      cv.removeEventListener('webglcontextlost', lost);
      ro.disconnect();
      ren.dispose();
      [geoF, geoB].forEach((g) => g.dispose());
      extra.forEach((m) => m.geometry.dispose());
      [F, B].forEach((o) => {
        o.t.dispose();
        o.bt.dispose();
        o.at.dispose();
        o.m.dispose();
      });
      if (cv.parentNode) cv.parentNode.removeChild(cv);
      S.current = {};
    };
  }, [pid, sleeveKey, aspect]);

  // turn to the side picked from outside (the Front / Back buttons), unless the person just turned it there
  useEffect(() => {
    const st = S.current.st;
    if (!st || st.facing === view) return;
    const b = view === 'back' ? Math.PI : 0,
      T = Math.PI * 2;
    st.vel = 0;
    st.user = false;
    st.target = b + T * Math.round((st.target - b) / T);
    st.facing = view;
  }, [view, pid, sleeveKey]);

  useEffect(() => {
    const s = S.current;
    if (!s.repaint) return;
    const full = s.color !== color || s.imgs !== imgs || !s.keys;
    s.color = color;
    s.imgs = imgs;
    if (full) s.recolor(color);
    const keys = {};
    ['front', 'back'].forEach((k) => {
      const ls = layersOf(designs[k]);
      if (!ls.length || !animate) delete s.st.disp[k];
      keys[k] = ls.map(layerKey).join(';');
      if (full || keys[k] !== s.keys[k]) s.repaint(k);
    });
    s.keys = keys;
  }, [
    pid,
    sleeveKey,
    aspect,
    color,
    imgs,
    layersOf(designs.front).map(layerKey).join(';'),
    layersOf(designs.back).map(layerKey).join(';'),
  ]);
  return <div ref={host} className="s3d" />;
}
