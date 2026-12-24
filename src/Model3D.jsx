import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { designBox, embroider, embroideryRelief } from './garment';
import { measure, pathMetrics } from './PhotoStage';
import { layersOf } from './Shirt3D';

/*
  A real 3D garment model (a .glb file in public/models) instead of the generated shirt. The fabric takes the
  chosen colour over the model's own shading, and each picture is projected onto the cloth as a decal, so it
  follows the folds.

  Placement uses the same garment units as everywhere else (400 × 440, see shapes.js). The model's outline is
  measured from the front and from the back exactly like a product photo (shoulder line, hem, body width), so a
  picture at the left chest lands at the left chest on the model, the photo and the production sheet alike.
*/

const cache = new Map(); // url → Promise<gltf scene>, so going back and forth doesn't reload the file
function loadModel(url) {
  if (!cache.has(url))
    cache.set(
      url,
      new Promise((ok, no) => new GLTFLoader().load(url, (g) => ok(g.scene), undefined, no))
    );
  return cache.get(url);
}

const MASK_W = 220; // pixels across when measuring the model's outline

/** The model's front or back outline, rendered flat, measured like a photo. Returns a units → world mapping. */
function measureSide(ren, root, box, side, pm) {
  const size = box.getSize(new THREE.Vector3()),
    px = (size.x * 1.1) / MASK_W,
    W = MASK_W,
    H = Math.ceil((size.y * 1.1) / px),
    cx = (box.min.x + box.max.x) / 2,
    cy = (box.min.y + box.max.y) / 2;
  const cam = new THREE.OrthographicCamera(-(W * px) / 2, (W * px) / 2, (H * px) / 2, -(H * px) / 2, 0.01, 100);
  const z = side === 'front' ? box.max.z + 5 : box.min.z - 5;
  cam.position.set(cx, cy, z);
  cam.lookAt(cx, cy, side === 'front' ? z - 1 : z + 1);
  const scene = new THREE.Scene(),
    white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
    copy = root.clone(true);
  copy.traverse((o) => o.isMesh && (o.material = white));
  scene.add(copy);
  const rt = new THREE.WebGLRenderTarget(W, H),
    buf = new Uint8Array(W * H * 4),
    was = ren.getClearColor(new THREE.Color()),
    wasA = ren.getClearAlpha();
  ren.setRenderTarget(rt);
  ren.setClearColor(0x000000, 1);
  ren.clear();
  ren.render(scene, cam);
  ren.readRenderTargetPixels(rt, 0, 0, W, H, buf);
  ren.setRenderTarget(null);
  ren.setClearColor(was, wasA);
  rt.dispose();
  white.dispose();
  // pixels come bottom row first: flip to top-first, like an image
  const m = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) m[y * W + x] = buf[((H - 1 - y) * W + x) * 4] > 127 ? 1 : 0;
  const r = measure(m, W, H);
  if (!r) return null;
  const s = ((r.hem - r.top) * px) / (pm.hem - pm.top),
    sx = (r.body * px) / pm.body,
    left = cx - (W * px) / 2, // world x of the image's left edge seen from the front
    right = cx + (W * px) / 2; // seen from behind, the image's left edge is world +x
  return {
    side,
    s,
    sx,
    // from behind, garment x grows toward world −x
    cx: side === 'front' ? left + r.cx * px : right - r.cx * px,
    dir: side === 'front' ? 1 : -1,
    top: cy + (H * px) / 2 - r.top * px,
    pm,
  };
}
const toWorld = (f, x, y) => ({ X: f.cx + f.dir * (x - 200) * f.sx, Y: f.top - (y - f.pm.top) * f.s });
const toUnits = (f, X, Y) => ({ x: 200 + (f.dir * (X - f.cx)) / f.sx, y: f.pm.top + (f.top - Y) / f.s });

/** Keeps only the decal triangles facing the way the picture was projected (none from the far side). */
function frontOnly(g, dir) {
  const n = g.attributes.normal,
    keep = [];
  for (let t = 0; t < n.count; t += 3) {
    const z = (n.getZ(t) + n.getZ(t + 1) + n.getZ(t + 2)) / 3;
    if (z * dir > 0.05) keep.push(t);
  }
  const out = new THREE.BufferGeometry();
  for (const k of Object.keys(g.attributes)) {
    const a = g.attributes[k],
      arr = new Float32Array(keep.length * 3 * a.itemSize);
    keep.forEach((t, i) => {
      for (let v = 0; v < 3; v++)
        for (let c = 0; c < a.itemSize; c++) arr[(i * 3 + v) * a.itemSize + c] = a.array[(t + v) * a.itemSize + c];
    });
    out.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize));
  }
  g.dispose();
  return out;
}

export default function Model3D({
  url,
  pid,
  sleeve = 'short',
  color,
  view = 'front',
  designs,
  onDrag,
  onResize,
  onPick,
  onFacing,
  onLost,
  onFail,
  animate = false,
  aspect = 1.1,
}) {
  const host = useRef(null),
    S = useRef({}),
    D = useRef({});
  const [imgs, setImgs] = useState({});
  D.current = { designs, view, onDrag, onResize, onPick, onFacing, onLost, animate, color, imgs };
  const sl = pid === 'hoodie' ? 'full' : sleeve;

  // pictures by address, loaded once each
  const srcs = [...new Set([...layersOf(designs.front), ...layersOf(designs.back)].map((l) => l.src).filter(Boolean))],
    srcKey = srcs.map((x) => x.length + x.slice(-24)).join(',');
  useEffect(() => {
    let live = true;
    srcs.forEach((x) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => live && setImgs((m) => (m[x] ? m : { ...m, [x]: im }));
      im.src = x;
    });
    return () => (live = false);
  }, [srcKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = host.current;
    let raf,
      alive = true;
    const ren = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    ren.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    const w0 = el.clientWidth || 520;
    ren.setSize(w0, w0 * aspect, false);
    ren.outputColorSpace = THREE.SRGBColorSpace;
    ren.toneMapping = THREE.ACESFilmicToneMapping;
    ren.toneMappingExposure = 1.0;
    ren.shadowMap.enabled = true;
    ren.shadowMap.type = THREE.PCFSoftShadowMap;
    const cv = ren.domElement;
    cv.style.cssText = 'width:100%;height:auto;display:block;touch-action:none;cursor:grab';
    el.appendChild(cv);
    const lost = (e) => {
      e.preventDefault();
      D.current.onLost?.();
    };
    cv.addEventListener('webglcontextlost', lost);

    const scene = new THREE.Scene(),
      pmrem = new THREE.PMREMGenerator(ren),
      env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(1.2, 5, 4); // high and in front: a soft shadow under the garment, as in a studio shot
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 6;
    scene.add(key, new THREE.HemisphereLight(0xffffff, 0x8890a8, 0.5));
    const cam = new THREE.PerspectiveCamera(26, 1 / aspect, 0.01, 100),
      group = new THREE.Group();
    scene.add(group);
    const st = {
      rot: D.current.view === 'back' ? Math.PI : 0,
      target: D.current.view === 'back' ? Math.PI : 0,
      vel: 0,
      mode: null,
      lx: 0,
      facing: D.current.view,
      user: false,
      needsDraw: true,
      drag: null,
    };
    S.current = { st, ready: false };

    loadModel(url)
      .then((src) => {
        if (!alive) return;
        const root = src.clone(true),
          meshes = [];
        root.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = true;
          o.receiveShadow = true;
          // the model's own textures carry its folds and stitching: keep them, tint the cloth
          const mats = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => {
            const c = m.clone();
            if (c.map) c.map.colorSpace = THREE.SRGBColorSpace;
            c.userData.cloth = true;
            if ('roughness' in c) c.roughness = Math.max(0.75, c.roughness ?? 1);
            if ('metalness' in c) c.metalness = 0;
            return c;
          });
          o.material = Array.isArray(o.material) ? mats : mats[0];
          meshes.push(o);
        });
        // centre the model and stand it on the floor
        const box0 = new THREE.Box3().setFromObject(root),
          c0 = box0.getCenter(new THREE.Vector3());
        root.position.sub(c0);
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root),
          size = box.getSize(new THREE.Vector3());
        group.add(root);
        const floor = new THREE.Mesh(
          new THREE.PlaneGeometry(size.x * 4, size.x * 4),
          new THREE.ShadowMaterial({ opacity: 0.22 })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = box.min.y - size.y * 0.02;
        floor.receiveShadow = true;
        scene.add(floor);
        key.shadow.camera.left = key.shadow.camera.bottom = -size.y;
        key.shadow.camera.right = key.shadow.camera.top = size.y;
        key.shadow.camera.updateProjectionMatrix();
        // the camera sees the whole garment with a little room
        const dist = (size.y * 0.62) / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
        cam.position.set(0, size.y * 0.02, dist + size.z / 2);
        cam.lookAt(0, 0, 0);
        const pm = pathMetrics(pid, sl),
          fits = { front: measureSide(ren, root, box, 'front', pm), back: measureSide(ren, root, box, 'back', pm) };
        if (!fits.front || !fits.back) throw new Error('The model’s outline could not be measured');
        Object.assign(S.current, { ready: true, root, meshes, box, size, fits, decals: { front: [], back: [] } });
        S.current.update?.(true);
      })
      .catch((e) => {
        console.warn('3D model could not be used:', url, e);
        alive && D.current && onFail?.();
      });

    /* ---------- pictures as decals ---------- */
    const ray = new THREE.Raycaster(),
      v2 = new THREE.Vector2();
    /** The point on the cloth at garment units (x, y) on a side, with its mesh. */
    const surfaceAt = (side, x, y) => {
      const s = S.current,
        f = s.fits[side],
        p = toWorld(f, x, y),
        z = side === 'front' ? s.box.max.z + 1 : s.box.min.z - 1;
      ray.set(new THREE.Vector3(p.X, p.Y, z), new THREE.Vector3(0, 0, side === 'front' ? -1 : 1));
      const h = ray.intersectObjects(s.meshes, false)[0];
      return h ? { point: h.point, mesh: h.object, p } : null;
    };
    const texFor = (l, img) => {
      const s = S.current,
        k = l.src.length + l.src.slice(-24) + '|' + l.mode + '|' + Math.round(l.size);
      s.tex = s.tex || new Map();
      if (!s.tex.has(k)) {
        let map, bump;
        if (l.mode === 'embroidery') {
          const { w, h } = designBox(img, l.size),
            e = embroider(img, w * 6, h * 6);
          map = new THREE.CanvasTexture(e);
          bump = new THREE.CanvasTexture(embroideryRelief(e));
        } else map = new THREE.Texture(img);
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = 4;
        map.needsUpdate = true;
        if (s.tex.size > 30) s.tex.clear();
        s.tex.set(k, { map, bump });
      }
      return s.tex.get(k);
    };
    const build = (side) => {
      const s = S.current,
        q = D.current,
        f = s.fits[side],
        turned = group.rotation.y;
      // project with the garment facing front (the pose it was measured in), then let the decals turn with it
      group.rotation.y = 0;
      group.updateMatrixWorld(true);
      s.decals[side].forEach((m) => {
        m.parent && m.parent.remove(m);
        m.geometry.dispose();
        m.material.dispose();
      });
      s.decals[side] = [];
      layersOf(q.designs[side]).forEach((l, i) => {
        const img = q.imgs[l.src];
        if (!img) return;
        const hit = surfaceAt(side, l.x, l.y);
        if (!hit) return;
        const { w, h } = designBox(img, l.size),
          k = Math.sqrt(f.s * f.sx),
          lift = st.drag && st.drag.id === l.id ? 1.03 : 1,
          sizeV = new THREE.Vector3(w * k * lift, h * k * lift, s.size.z * 0.9),
          // project straight on from the front or back, like a print press, so the picture isn't skewed
          orient = new THREE.Euler(0, side === 'front' ? 0 : Math.PI, 0);
        let g = new DecalGeometry(hit.mesh, hit.point, orient, sizeV);
        g = frontOnly(g, f.dir);
        const t = texFor(l, img),
          mat = new THREE.MeshStandardMaterial({
            map: t.map,
            bumpMap: t.bump || null,
            bumpScale: t.bump ? 3 : 0,
            transparent: true,
            alphaTest: 0.02,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -4 - i,
            roughness: l.mode === 'embroidery' ? 0.55 : 0.85,
            metalness: 0,
          });
        const m = new THREE.Mesh(g, mat);
        m.renderOrder = 10 + i;
        group.add(m); // made in the resting pose, which is the group's own space
        s.decals[side].push(m);
      });
      group.rotation.y = turned;
      group.updateMatrixWorld(true);
      st.needsDraw = true;
    };
    S.current.update = (all, side) => {
      if (!S.current.ready) return;
      if (all || side === 'front' || !side) build('front');
      if (all || side === 'back' || !side) build('back');
    };

    /* ---------- pointer: drag a picture where it's hit, turn the garment anywhere else ---------- */
    const hitAt = (e) => {
      const s = S.current;
      if (!s.ready) return null;
      const r = cv.getBoundingClientRect();
      v2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(v2, cam);
      const h = ray.intersectObjects(s.meshes, false)[0];
      if (!h) return null;
      // back into the model's resting position (undo the turn), then into garment units for the facing side
      const p = group.worldToLocal(h.point.clone()),
        side = st.facing,
        u = toUnits(s.fits[side], p.x, p.y);
      return { side, ...u };
    };
    const layerUnder = (hh) => {
      const q = D.current,
        ls = layersOf(q.designs[hh.side]);
      for (let i = ls.length - 1; i >= 0; i--) {
        const l = ls[i],
          img = q.imgs[l.src];
        if (!img) continue;
        const { w, h } = designBox(img, l.size);
        if (Math.abs(hh.x - l.x) < w / 2 + 4 && Math.abs(hh.y - l.y) < h / 2 + 4) return l;
      }
      return null;
    };
    cv.onpointerdown = (e) => {
      const q = D.current,
        hh = hitAt(e),
        l = hh && q.onDrag && layerUnder(hh);
      st.user = true;
      st.lx = e.clientX;
      st.vel = 0;
      if (l) {
        st.mode = 'move';
        st.drag = { id: l.id, side: hh.side, ox: l.x - hh.x, oy: l.y - hh.y };
        q.onPick?.(hh.side, l.id);
      } else st.mode = 'rot';
      try {
        cv.setPointerCapture(e.pointerId);
      } catch (_) {}
      cv.style.cursor = st.mode === 'move' ? 'grabbing' : 'grab';
    };
    cv.onpointermove = (e) => {
      const q = D.current;
      if (st.mode === 'move') {
        const hh = hitAt(e);
        if (hh && hh.side === st.drag.side)
          q.onDrag(
            st.drag.side,
            Math.max(8, Math.min(392, hh.x + st.drag.ox)),
            Math.max(8, Math.min(432, hh.y + st.drag.oy)),
            st.drag.id
          );
      } else if (st.mode === 'rot') {
        st.vel = (e.clientX - st.lx) * 0.011;
        st.target += st.vel;
        st.lx = e.clientX;
      } else if (q.onDrag) {
        const hh = hitAt(e);
        cv.style.cursor = hh && layerUnder(hh) ? 'grab' : 'ew-resize';
      }
    };
    cv.onpointerup = cv.onpointercancel = () => {
      const was = st.drag;
      st.mode = null;
      st.drag = null;
      cv.style.cursor = 'grab';
      if (was) S.current.update(false, was.side);
    };
    cv.onwheel = (e) => {
      const q = D.current,
        hh = q.onResize && hitAt(e),
        l = hh && layerUnder(hh);
      if (!l) return;
      e.preventDefault();
      q.onResize(hh.side, Math.max(30, Math.min(200, l.size - Math.sign(e.deltaY) * 6)), l.id);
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
        if (q.animate) st.target += 0.004;
        else if (Math.abs(st.vel) < 0.004) st.target += (Math.round(st.target / Math.PI) * Math.PI - st.target) * 0.08;
      }
      const moving = Math.abs(st.target - st.rot) > 0.0005;
      st.rot = moving ? st.rot + (st.target - st.rot) * 0.12 : st.target;
      group.rotation.y = st.rot;
      const facing = Math.cos(st.rot) >= 0 ? 'front' : 'back';
      if (facing !== st.facing) {
        st.facing = facing;
        if (q.onFacing && st.user) q.onFacing(facing);
      }
      if (moving || st.needsDraw || st.mode || q.animate) {
        ren.render(scene, cam);
        st.needsDraw = false;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cv.removeEventListener('webglcontextlost', lost);
      ro.disconnect();
      const s = S.current;
      ['front', 'back'].forEach((k) =>
        (s.decals?.[k] || []).forEach((m) => {
          m.geometry.dispose();
          m.material.dispose();
        })
      );
      s.tex?.forEach((t) => {
        t.map.dispose();
        t.bump?.dispose();
      });
      env.dispose();
      pmrem.dispose();
      ren.dispose();
      if (cv.parentNode) cv.parentNode.removeChild(cv);
      S.current = {};
    };
  }, [url, pid, sl, aspect]); // eslint-disable-line react-hooks/exhaustive-deps

  // turn to the side chosen with the Front / Back buttons
  useEffect(() => {
    const st = S.current.st;
    if (!st || st.facing === view) return;
    const b = view === 'back' ? Math.PI : 0,
      T = Math.PI * 2;
    st.vel = 0;
    st.user = false;
    st.target = b + T * Math.round((st.target - b) / T);
    st.facing = view;
  }, [view]);

  // fabric colour
  useEffect(() => {
    const s = S.current;
    const apply = () =>
      s.meshes?.forEach((o) =>
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(
          (m) => m.userData.cloth && m.color && m.color.set(color)
        )
      );
    apply();
    if (s.st) s.st.needsDraw = true;
    const t = setInterval(() => s.ready && (apply(), (s.st.needsDraw = true), clearInterval(t)), 100);
    return () => clearInterval(t);
  }, [color, url]);

  // pictures: rebuild a side's decals when its pictures change
  const keyOf = (side) =>
    layersOf(designs[side])
      .map((l) => [l.id, l.x, l.y, l.size, l.mode, l.src && l.src.length, imgs[l.src] ? 1 : 0].join('|'))
      .join(';');
  const fk = keyOf('front'),
    bk = keyOf('back');
  useEffect(() => {
    const s = S.current;
    if (s.ready) s.update(false, 'front');
    else {
      const t = setInterval(() => S.current.ready && (S.current.update(true), clearInterval(t)), 100);
      return () => clearInterval(t);
    }
  }, [fk]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (S.current.ready) S.current.update(false, 'back');
  }, [bk]);

  return <div ref={host} className="s3d" />;
}
