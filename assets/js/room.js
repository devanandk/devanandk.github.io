// The study: renderer, shell, lighting, furniture, camera. Set pieces live in pieces.js.
import * as T from '../lib/three.min.js';
import { buildPieces } from './pieces.js';

const asset = (p) => new URL('../' + p, import.meta.url).href;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* ---------- shared kit handed to pieces.js ---------- */
export function makeKit(tex) {
  const rep = (t, rx, ry) => { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; };
  const mats = {
    brass: new T.MeshStandardMaterial({ color: 0xb8923a, metalness: 1, roughness: 0.3 }),
    brassDark: new T.MeshStandardMaterial({ color: 0x7d6226, metalness: 1, roughness: 0.45 }),
    steel: new T.MeshStandardMaterial({ color: 0xc9cdd0, metalness: 1, roughness: 0.22 }),
    paper: new T.MeshStandardMaterial({ color: 0xf1ece0, roughness: 0.92 }),
    manila: new T.MeshStandardMaterial({ color: 0xd9b872, roughness: 0.9 }),
    ink: new T.MeshStandardMaterial({ color: 0x14201d, roughness: 0.6 }),
    plastic: new T.MeshStandardMaterial({ color: 0x17191a, roughness: 0.42 }),
    emerald: new T.MeshPhysicalMaterial({ color: 0x0f8a55, roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08 }),
    sage: new T.MeshStandardMaterial({ color: 0xa9bfae, roughness: 0.85 }),
    model: new T.MeshStandardMaterial({ color: 0xece7da, roughness: 0.8 }),
    ceramic: new T.MeshPhysicalMaterial({ color: 0xe9e4d6, roughness: 0.25, clearcoat: 0.6 }),
  };
  const G = 1.9; // grain scale: the scanned veneer is tiled finer than its capture size so it reads as furniture, not plywood
  const oak = (rx = 1, ry = 1, color = 0xe6c9a4) => new T.MeshStandardMaterial({
    map: rep(tex.oakD, rx * G, ry * G), roughnessMap: rep(tex.oakR, rx * G, ry * G), normalMap: rep(tex.oakN, rx * G, ry * G),
    normalScale: new T.Vector2(0.4, 0.4), roughness: 0.9, color,
  });
  const shadow = (m, cast = true, receive = true) => { m.castShadow = cast; m.receiveShadow = receive; return m; };
  const box = (w, h, d, mat, r = 0.006, seg = 2) =>
    shadow(new T.Mesh(new T.RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), mat));
  const cyl = (rt, rb, h, mat, seg = 32) => shadow(new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), mat));
  const sphere = (r, mat, seg = 32) => shadow(new T.Mesh(new T.SphereGeometry(r, seg, seg / 2), mat));
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); draw(g, w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  const font = (g, px, weight = 600, stretch = 'normal') => {
    g.font = `${weight} ${px}px Archivo, Arial, sans-serif`;
    if ('fontStretch' in g) g.fontStretch = stretch;
  };
  // A small flat label: text on paper, brass or ink.
  const label = (text, { w = 0.1, h = 0.03, bg = '#f1ece0', fg = '#14201d', weight = 700 } = {}) => {
    const W = 512, H = Math.max(32, Math.round(512 * h / w));
    const t = canvasTex(W, H, (g) => {
      g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = fg;
      let px = H * 0.6; font(g, px, weight, 'condensed');
      const tw = g.measureText(text).width; if (tw > W * 0.86) { px *= (W * 0.86) / tw; font(g, px, weight, 'condensed'); }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H / 2 + px * 0.04);
    });
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, roughness: 0.85 }));
    m.receiveShadow = true; return m;
  };
  return { T, mats, oak, box, cyl, sphere, at, shadow, canvasTex, font, label, tex, rep };
}

/* ---------- the room ---------- */
export async function createRoom({ canvas, data, theme = 'light', tier = 'high', motion = true, onProgress = () => {} }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier === 'high' ? 2 : 1.5));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;

  const scene = new T.Scene();
  scene.background = new T.Color(0x0c1412);
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  /* ----- load ----- */
  const manager = new T.LoadingManager();
  manager.onProgress = (_u, done, total) => onProgress(done / total);
  const tl = new T.TextureLoader(manager);
  const loadTex = async (name, srgb = false) => {
    const t = await tl.loadAsync(asset(`tex/${name}.webp`));
    t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const gltf = new T.GLTFLoader(manager).setMeshoptDecoder(T.MeshoptDecoder);
  const [parD, parN, parR, oakD, oakN, oakR, plaN, plaR, woolD, woolN, leaD, leaN, chairG, plantG] = await Promise.all([
    loadTex('parquet_diff', true), loadTex('parquet_nor'), loadTex('parquet_rough'),
    loadTex('oak_diff', true), loadTex('oak_nor'), loadTex('oak_rough'),
    loadTex('plaster_nor'), loadTex('plaster_rough'),
    loadTex('wool_diff', true), loadTex('wool_nor'), loadTex('leather_diff', true), loadTex('leather_nor'),
    gltf.loadAsync(asset('models/modern_arm_chair_01.glb')), gltf.loadAsync(asset('models/potted_plant_04.glb')),
    document.fonts ? document.fonts.load('700 40px Archivo') : null,
  ]);
  const kit = makeKit({ oakD, oakN, oakR });
  const { mats, oak, box, cyl, sphere, at, shadow, canvasTex, rep } = kit;

  /* ----- shell ----- */
  const wallMat = (rx, ry) => new T.MeshStandardMaterial({
    color: 0x21483a, roughness: 0.94, roughnessMap: rep(plaR, rx, ry), normalMap: rep(plaN, rx, ry), normalScale: new T.Vector2(0.55, 0.55),
  });
  const floor = new T.Mesh(new T.PlaneGeometry(10, 8), new T.MeshStandardMaterial({
    map: rep(parD, 6.2, 5), normalMap: rep(parN, 6.2, 5), roughnessMap: rep(parR, 6.2, 5), roughness: 0.75, color: 0xd9c0a0,
  }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(-0.9, 0, 3.2); floor.receiveShadow = true; scene.add(floor);

  const wall = (w, h, d, x, y, z, rx, ry) => { const m = at(box(w, h, d, wallMat(rx, ry), 0.001, 1), x, y, z); scene.add(m); return m; };
  wall(10, 3.2, 0.2, -0.9, 1.6, -0.1, 5, 1.7);                 // back
  wall(0.2, 3.2, 8, -5.0, 1.6, 3.2, 4, 1.7);                   // left
  const WX = 3.1, WZ0 = 0.9, WZ1 = 2.6, WY0 = 0.95, WY1 = 2.4; // window opening on the right wall
  wall(0.2, WY0, 8.4, WX + 0.1, WY0 / 2, 3.0, 4, 0.5);
  wall(0.2, 3.2 - WY1, 8.4, WX + 0.1, (3.2 + WY1) / 2, 3.0, 4, 0.4);
  wall(0.2, WY1 - WY0, WZ0 + 1.2, WX + 0.1, (WY0 + WY1) / 2, (WZ0 - 1.2) / 2, 0.6, 0.8);
  wall(0.2, WY1 - WY0, 7.2 - WZ1, WX + 0.1, (WY0 + WY1) / 2, (7.2 + WZ1) / 2, 2.3, 0.8);
  const ceiling = at(box(10.4, 0.2, 8.6, new T.MeshStandardMaterial({ color: 0xd8d6cc, roughness: 1 }), 0.001, 1), -0.9, 3.3, 3.0);
  scene.add(ceiling);

  const trim = new T.MeshStandardMaterial({ color: 0x1b3830, roughness: 0.5 });
  scene.add(at(box(10, 0.11, 0.025, trim, 0.004), -0.9, 0.055, 0.012), at(box(0.025, 0.11, 8, trim, 0.004), WX - 0.012, 0.055, 3.2));

  // window frame, mullions, sill, glass, and the outside
  const frameMat = new T.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 0.45 });
  const win = new T.Group(); const wz = (WZ0 + WZ1) / 2, wy = (WY0 + WY1) / 2, wd = WZ1 - WZ0, wh = WY1 - WY0;
  [[0.14, 0.06, wd + 0.1, wy + wh / 2], [0.14, 0.06, wd + 0.1, wy - wh / 2]].forEach(([a, b, c, y]) => win.add(at(box(a, b, c, frameMat), WX + 0.03, y, wz)));
  [WZ0, WZ1].forEach((z) => win.add(at(box(0.14, wh, 0.06, frameMat), WX + 0.03, wy, z)));
  win.add(at(box(0.05, wh, 0.035, frameMat), WX + 0.05, wy, wz), at(box(0.05, 0.035, wd, frameMat), WX + 0.05, wy + 0.18, wz));
  win.add(at(box(0.22, 0.035, wd + 0.2, frameMat, 0.01), WX - 0.06, WY0 - 0.005, wz));
  const glass = new T.Mesh(new T.PlaneGeometry(wd, wh), new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.08, envMapIntensity: 1.5 }));
  glass.rotation.y = -Math.PI / 2; glass.position.set(WX + 0.06, wy, wz); win.add(glass);
  scene.add(win);
  const skyTex = canvasTex(256, 512, (g, W, H) => {
    const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, '#bcd6ea'); s.addColorStop(0.62, '#f3ead6'); s.addColorStop(0.63, '#c9cdbf'); s.addColorStop(1, '#a9b3a3');
    g.fillStyle = s; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(120,140,135,.55)';
    for (let i = 0; i < 9; i++) { const w = 18 + ((i * 37) % 30), h = 60 + ((i * 53) % 110); g.fillRect(i * 30 - 6, H * 0.63 - h, w, h); }
  });
  const sky = new T.Mesh(new T.PlaneGeometry(9, 6), new T.MeshBasicMaterial({ map: skyTex, toneMapped: false }));
  sky.rotation.y = -Math.PI / 2; sky.position.set(6.2, 1.9, 2.0); scene.add(sky);
  const cityTex = canvasTex(256, 512, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    for (let i = 0; i < 150; i++) {
      const x = (i * 73) % W, y = H * 0.3 + ((i * 131) % (H * 0.4));
      g.fillStyle = i % 5 ? 'rgba(255,205,140,.9)' : 'rgba(170,215,255,.9)'; g.fillRect(x, y, 3, 4);
    }
  });
  const city = new T.Mesh(new T.PlaneGeometry(9, 6), new T.MeshBasicMaterial({ map: cityTex, transparent: true, opacity: 0, toneMapped: false }));
  city.rotation.y = -Math.PI / 2; city.position.set(6.15, 1.9, 2.0); scene.add(city);

  /* ----- lights ----- */
  const sun = new T.DirectionalLight(0xffe0b8, 5);
  const sunTarget = new T.Vector3(0.3, 0.9, 0.4);
  sun.position.copy(sunTarget).add(new T.Vector3(8, 2.35, 4.5)); sun.target.position.copy(sunTarget);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(tier === 'high' ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: 0.5, far: 24 });
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
  const hemi = new T.HemisphereLight(0xe3ecf2, 0x4a3b2a, 0.6);
  const fill = new T.PointLight(0xe4eeff, 9, 10, 2); fill.position.set(2.7, 1.9, 1.75);
  const bounce = new T.PointLight(0xffe6c4, 2.2, 6, 2); bounce.position.set(0.4, 0.5, 1.6);
  scene.add(sun, sun.target, hemi, fill, bounce);

  /* ----- desk ----- */
  const DX = 0.45, DW = 2.1, DD = 0.85, DH = 0.75;
  const desk = new T.Group();
  desk.add(at(box(DW, 0.04, DD, oak(1.6, 0.6), 0.008, 3), DX, DH - 0.02, DD / 2 + 0.04));
  const legM = oak(0.1, 0.8);
  [[-0.98, 0.1], [-0.98, 0.78]].forEach(([x, z]) => desk.add(at(box(0.055, DH - 0.04, 0.055, legM, 0.006), DX + x, (DH - 0.04) / 2, z)));
  const ped = at(box(0.46, DH - 0.1, DD - 0.12, oak(0.4, 0.6), 0.008), DX + 0.78, (DH - 0.1) / 2 + 0.06, DD / 2 + 0.04);
  desk.add(ped, at(box(0.44, 0.05, DD - 0.16, trim, 0.004), DX + 0.78, 0.03, DD / 2 + 0.04));
  for (let i = 0; i < 3; i++) {
    const y = 0.17 + i * 0.2;
    desk.add(at(box(0.42, 0.185, 0.02, oak(0.35, 0.16), 0.006), DX + 0.78, y, DD - 0.01), at(cyl(0.011, 0.011, 0.07, mats.brass, 16), DX + 0.78, y + 0.02, DD + 0.012));
    desk.children[desk.children.length - 1].rotation.z = Math.PI / 2;
  }
  desk.add(at(box(DW - 0.7, 0.07, 0.02, oak(1.2, 0.06), 0.004), DX - 0.24, DH - 0.075, 0.1)); // modesty rail
  const pad = at(box(0.86, 0.004, 0.4, new T.MeshStandardMaterial({ map: rep(leaD, 2, 1), normalMap: rep(leaN, 2, 1), roughness: 0.55, color: 0x6a4a35 }), 0.002), DX, DH + 0.002, 0.6);
  desk.add(pad);
  scene.add(desk);

  // keyboard, mouse, mug, nameplate
  const kb = new T.Group();
  kb.add(at(box(0.44, 0.016, 0.135, new T.MeshStandardMaterial({ color: 0x2b2f30, metalness: 0.7, roughness: 0.4 }), 0.006), 0, 0.008, 0));
  const keyG = new T.RoundedBoxGeometry(0.024, 0.007, 0.022, 1, 0.003);
  const keys = new T.InstancedMesh(keyG, new T.MeshStandardMaterial({ color: 0x101213, roughness: 0.5 }), 75);
  const mtx = new T.Matrix4(); let ki = 0;
  for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) keys.setMatrixAt(ki++, mtx.makeTranslation(-0.196 + c * 0.028, 0.019, -0.052 + r * 0.026));
  keys.castShadow = true; kb.add(keys); kb.position.set(DX, DH + 0.004, 0.62); scene.add(kb);
  const mouse = sphere(0.03, mats.plastic); mouse.scale.set(0.95, 0.5, 1.6); scene.add(at(mouse, DX + 0.34, DH + 0.018, 0.63));
  const mugProfile = [[0.001, 0], [0.036, 0], [0.04, 0.004], [0.042, 0.09], [0.039, 0.092], [0.036, 0.012], [0.001, 0.01]].map(([x, y]) => new T.Vector2(x, y));
  const mug = new T.Group(); mug.add(shadow(new T.Mesh(new T.LatheGeometry(mugProfile, 40), mats.ceramic)));
  const handle = shadow(new T.Mesh(new T.TorusGeometry(0.026, 0.006, 10, 24, Math.PI), mats.ceramic)); handle.rotation.z = -Math.PI / 2; handle.position.set(0.042, 0.048, 0); mug.add(handle);
  mug.add(at(new T.Mesh(new T.CircleGeometry(0.037, 32).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.15 })), 0, 0.078, 0));
  mug.position.set(DX - 0.98, DH, 0.56); mug.rotation.y = 0.9; scene.add(mug);
  const plate = new T.Group();
  plate.add(at(box(0.26, 0.05, 0.04, mats.brass, 0.004), 0, 0.03, 0));
  const plateTex = canvasTex(1024, 180, (g, W, H) => { g.clearRect(0, 0, W, H); g.fillStyle = '#17120a'; kit.font(g, 86, 700, 'condensed'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '10px'; g.fillText('DEVANAND K', W / 2, H / 2 + 4); });
  plate.add(at(new T.Mesh(new T.PlaneGeometry(0.24, 0.042), new T.MeshStandardMaterial({ map: plateTex, transparent: true, roughness: 0.5 })), 0, 0.03, 0.0205));
  plate.position.set(DX - 0.72, DH, 0.8); plate.rotation.set(-0.22, 0.12, 0); scene.add(plate);

  /* ----- banker's lamp (the theme switch) ----- */
  const lamp = new T.Group();
  const baseP = [[0.001, 0], [0.085, 0], [0.088, 0.006], [0.07, 0.014], [0.03, 0.022], [0.012, 0.04], [0.001, 0.04]].map(([x, y]) => new T.Vector2(x, y));
  const lb = shadow(new T.Mesh(new T.LatheGeometry(baseP, 48), mats.brass)); lb.scale.set(1.25, 1, 0.8); lamp.add(lb);
  lamp.add(at(cyl(0.008, 0.01, 0.27, mats.brass, 16), 0, 0.17, 0));
  const yoke = cyl(0.006, 0.006, 0.27, mats.brass, 12); yoke.rotation.z = Math.PI / 2; lamp.add(at(yoke, 0, 0.3, 0.02));
  const shadeGlass = new T.MeshPhysicalMaterial({ color: 0x0b7a4a, roughness: 0.1, clearcoat: 1, side: T.DoubleSide, emissive: 0x0d8a52, emissiveIntensity: 0 });
  const shade = shadow(new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.25, 32, 1, true, 0, Math.PI), shadeGlass));
  shade.rotation.z = Math.PI / 2; shade.rotation.x = -Math.PI / 2; shade.position.set(0, 0.315, 0.05); lamp.add(shade);
  [-0.125, 0.125].forEach((x) => { const cap = shadow(new T.Mesh(new T.CircleGeometry(0.07, 24, 0, Math.PI), shadeGlass)); cap.rotation.y = Math.PI / 2; cap.position.set(x, 0.315, 0.05); lamp.add(cap); });
  const bulbMat = new T.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffd9a0, emissiveIntensity: 0 });
  const bulb = new T.Mesh(new T.CapsuleGeometry(0.018, 0.12, 6, 12), bulbMat); bulb.rotation.z = Math.PI / 2; bulb.position.set(0, 0.325, 0.05); lamp.add(bulb);
  lamp.add(at(cyl(0.0012, 0.0012, 0.09, mats.brass, 6), 0.09, 0.26, 0.09), at(sphere(0.006, mats.brass, 12), 0.09, 0.21, 0.09));
  lamp.position.set(DX + 0.82, DH, 0.3); lamp.rotation.y = -0.25; scene.add(lamp);
  const lampSpot = new T.SpotLight(0xffc88a, 0, 4.5, 1.15, 0.7, 1.6);
  lampSpot.position.set(DX + 0.8, DH + 0.31, 0.36); lampSpot.target.position.set(DX + 0.55, DH, 0.62);
  lampSpot.castShadow = tier === 'high'; lampSpot.shadow.mapSize.setScalar(1024); lampSpot.shadow.bias = -0.0005; lampSpot.shadow.camera.near = 0.03;
  const lampGlow = new T.PointLight(0x35c98a, 0, 1.6, 2); lampGlow.position.set(DX + 0.8, DH + 0.42, 0.36);
  scene.add(lampSpot, lampSpot.target, lampGlow);

  /* ----- credenza, rug, chair, plant ----- */
  const CX = -2.0, CW = 2.0, CH = 0.74, CD = 0.5, WALNUT = 0x8f6a4a;
  const cred = new T.Group();
  cred.add(at(box(CW, 0.035, CD, oak(1.6, 0.4, WALNUT), 0.008, 3), CX, CH - 0.017, CD / 2 + 0.03));
  cred.add(at(box(CW - 0.04, CH - 0.16, CD - 0.04, oak(1.5, 0.5, WALNUT), 0.006), CX, (CH - 0.16) / 2 + 0.12, CD / 2 + 0.03));
  for (let i = 0; i < 4; i++) cred.add(at(box(0.46, CH - 0.2, 0.018, oak(0.4, 0.5, WALNUT), 0.006), CX - 0.72 + i * 0.48, (CH - 0.2) / 2 + 0.13, CD + 0.02),
    at(cyl(0.009, 0.009, 0.05, mats.brass, 12), CX - 0.72 + i * 0.48 + (i % 2 ? -0.18 : 0.18), 0.5, CD + 0.04));
  [[-0.92, 0.1], [0.92, 0.1], [-0.92, 0.46], [0.92, 0.46]].forEach(([x, z]) => cred.add(at(cyl(0.018, 0.012, 0.12, mats.brassDark, 12), CX + x, 0.06, z)));
  scene.add(cred);
  const rug = at(box(3.0, 0.012, 2.0, new T.MeshStandardMaterial({ map: rep(woolD, 9, 6), normalMap: rep(woolN, 9, 6), roughness: 1, color: 0x8a9a8c }), 0.005), 0.4, 0.006, 1.75);
  rug.castShadow = false; scene.add(rug);
  const chair = chairG.scene; chair.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  chair.position.set(DX + 0.78, 0.012, 1.95); chair.rotation.y = Math.PI + 0.95; scene.add(chair);
  const plant = plantG.scene; plant.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  plant.position.set(DX - 0.89, DH + 0.2, 0.2); plant.scale.setScalar(0.95); scene.add(plant);

  /* ----- contact shadows: a soft dark pool under each object that stands on a surface ----- */
  const poolTex = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(0.55, 'rgba(0,0,0,.22)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const poolMat = new T.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, toneMapped: false });
  const pool = (x, y, z, w, d) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), poolMat); m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.0012, z); m.renderOrder = 1; scene.add(m); };
  pool(DX, DH, 0.26, 0.42, 0.3); pool(DX - 0.5, DH, 0.19, 0.5, 0.32); pool(DX + 0.82, DH, 0.3, 0.3, 0.24); pool(DX - 0.89, DH, 0.2, 0.44, 0.3); pool(DX - 0.98, DH, 0.56, 0.14, 0.14);
  pool(-1.3, CH, 0.3, 0.34, 0.34); pool(-2.3, CH, 0.29, 1.02, 0.62); pool(DX - 0.72, DH, 0.8, 0.34, 0.1);
  pool(DX - 0.05, 0.012, 0.44, DW + 0.5, DD + 0.5); pool(CX, 0, CD / 2 + 0.03, CW + 0.4, CD + 0.5); pool(2.36, 0, 0.2, 1.5, 0.75);

  /* ----- set pieces ----- */
  const pieces = buildPieces(kit, scene, data, { DX, DH, CX, CH });
  const lampHit = new T.Mesh(new T.BoxGeometry(0.36, 0.42, 0.24), new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
  lampHit.position.set(DX + 0.82, DH + 0.2, 0.32); lampHit.userData.chapter = 'lamp'; scene.add(lampHit);
  pieces.targets.push(lampHit); pieces.anchors.lamp = new T.Vector3(DX + 0.82, DH + 0.42, 0.34);

  /* ----- camera and direction ----- */
  const camera = new T.PerspectiveCamera(30, 1, 0.05, 40);
  const V = (x, y, z) => new T.Vector3(x, y, z);
  // side: which half of the screen the object sits in on wide screens (text takes the other half)
  const shots = {
    desk:     { pos: V(-0.75, 1.7, 5.7), look: V(0.0, 1.42, 0.3), side: 0.14 },
    systems:  { pos: V(-1.7, 1.46, 1.66), look: V(-2.28, 0.84, 0.3), side: -0.2, narrow: { pos: V(-2.2, 1.5, 1.55), look: V(-2.3, 0.86, 0.3) } },
    path:     { pos: V(0.0, 1.26, 1.4), look: V(-0.05, 0.9, 0.25), side: 0.2, narrow: { pos: V(-0.05, 1.3, 1.3), look: V(-0.05, 0.92, 0.25) } },
    method:   { pos: V(0.0, 1.66, 2.75), look: V(DX, 1.76, 0.05), side: 0.2, narrow: { pos: V(DX, 1.72, 2.3), look: V(DX, 1.76, 0.05) } },
    agents:   { pos: V(-1.02, 1.12, 1.18), look: V(-1.3, 0.93, 0.3), side: -0.2 },
    records:  { pos: V(1.5, 1.56, 2.95), look: V(2.36, 1.5, 0.17), side: 0.2, narrow: { pos: V(2.22, 1.5, 1.95), look: V(2.36, 1.42, 0.17) } },
    evidence: { pos: V(0.15, 1.37, 1.6), look: V(DX, 0.95, 0.26), side: 0.2 },
    contact:  { pos: V(0.98, 1.2, 1.5), look: V(1.0, 0.82, 0.6), side: -0.2 },
  };
  const order = Object.keys(shots);
  // narrow screens: step back a quarter so the piece still fits, unless a shot brings its own framing
  for (const [id, s] of Object.entries(shots)) s.narrow ??= id === 'desk' ? s : { pos: s.look.clone().add(s.pos.clone().sub(s.look).multiplyScalar(1.25)), look: s.look };
  const cur = { pos: shots.desk.pos.clone(), look: shots.desk.look.clone(), side: shots.desk.side };
  const goal = { pos: shots.desk.pos.clone(), look: shots.desk.look.clone(), side: shots.desk.side };
  const pointer = new T.Vector2(0, 0), drag = { yaw: 0, pitch: 0 };
  let size = { w: 1, h: 1 }, portrait = false;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    size = { w, h }; portrait = w / h < 1.25;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep a constant horizontal field on narrow screens so the piece still fits
    const hf = T.MathUtils.degToRad(portrait ? 40 : 52);
    camera.fov = clamp(T.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / camera.aspect)), 26, 68);
    camera.updateProjectionMatrix(); dirty = true;
  }

  /* ----- state: chapter position from scroll, theme, focus ----- */
  let chapter = 0;        // index into order: the object the camera is on, or flying to
  let night = theme === 'dark' ? 1 : 0, nightGoal = night;
  let dirty = true, running = true, last = performance.now(), elapsed = 0;
  const listeners = new Set();

  function setChapter(n) { n = clamp(Math.round(n), 0, order.length - 1); if (n !== chapter) { chapter = n; dirty = true; } }
  // a stop inside a chapter: the item of its list that is being read, or -1 for the whole piece
  let focusId = null, focusIdx = -1;
  function setFocus(id, idx) { if (id === focusId && idx === focusIdx) return; focusId = id; focusIdx = idx; pieces.setFocus(id, idx); dirty = true; }
  function setTheme(t) { nightGoal = t === 'dark' ? 1 : 0; dirty = true; }

  function applyLight(n) {
    const d = 1 - n;
    sun.intensity = lerp(0.8, 5, d); sun.color.setHex(0x8fb0e6).lerp(new T.Color(0xffe0b8), d);
    hemi.intensity = lerp(0.2, 0.6, d); fill.intensity = lerp(1.4, 9, d); bounce.intensity = lerp(0.15, 2.2, d);
    scene.environmentIntensity = lerp(0.22, 0.55, d);
    renderer.toneMappingExposure = lerp(1.25, 1.0, d);
    lampSpot.intensity = lerp(4, 15, n); lampGlow.intensity = lerp(0.1, 1.5, n);
    shadeGlass.emissiveIntensity = lerp(0.05, 1.5, n); bulbMat.emissiveIntensity = lerp(0.3, 4, n);
    sky.material.color.setScalar(1).lerp(new T.Color(0x0a1626), n); city.material.opacity = n * 0.9;
    pieces.setNight(n);
  }

  const tmpA = V(0, 0, 0), tmpB = V(0, 0, 0);
  let lastActive = 'desk';
  // The camera always flies straight to one goal: the chapter's shot, or the shot of the item being read in it.
  function aim() {
    const id = order[chapter], a = shots[id], stop = id === focusId && focusIdx >= 0 && pieces.focusShots[id]?.[focusIdx];
    const S = stop || a, P = portrait ? S.narrow : S;
    goal.pos.copy(P.pos); goal.look.copy(P.look); goal.side = a.side;
  }
  // Critically damped spring: a soft start, a soft stop, and no hitch when the goal changes in mid flight.
  const vel = { pos: V(0, 0, 0), look: V(0, 0, 0), side: 0, back: 0 };
  let back = 0, deskK = 1;
  const SMOOTH = 0.36;
  const springK = (dt, T) => { const w = 2 / T, x = w * dt; return { w, e: 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x) }; };
  function damp(x, v, to, dt, T = SMOOTH) {
    const { w, e } = springK(dt, T);
    tmpA.subVectors(x, to); tmpB.copy(v).addScaledVector(tmpA, w).multiplyScalar(dt);
    v.addScaledVector(tmpB, -w).multiplyScalar(e); x.copy(to).add(tmpA.add(tmpB).multiplyScalar(e));
  }
  function damp1(x, v, to, dt, T = SMOOTH) {
    const { w, e } = springK(dt, T), c = x - to, t = (v + w * c) * dt;
    return [to + (c + t) * e, (v - w * t) * e];
  }
  // snap to a chapter with no travel: deep links, reduced motion, renders
  function jump(n) {
    setChapter(n); aim();
    cur.pos.copy(goal.pos); cur.look.copy(goal.look); cur.side = goal.side;
    vel.pos.set(0, 0, 0); vel.look.set(0, 0, 0); vel.side = vel.back = 0; back = 0; deskK = chapter === 0 ? 1 : 0;
    lastActive = order[chapter]; pieces.settle(lastActive);
    night = nightGoal; applyLight(night); dirty = true;
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now; elapsed += dt;

    aim();
    const far = cur.pos.distanceTo(goal.pos);
    const before = far * far + cur.look.distanceToSquared(goal.look) + vel.pos.lengthSq() + vel.look.lengthSq() + back * back;
    if (motion && dt > 0) {
      damp(cur.pos, vel.pos, goal.pos, dt); damp(cur.look, vel.look, goal.look, dt);
      [cur.side, vel.side] = damp1(cur.side, vel.side, goal.side, dt);
      // on a long flight the camera draws back from the furniture and comes in again as it arrives
      [back, vel.back] = damp1(back, vel.back, clamp((far - 0.7) * 0.22, 0, 0.4), dt, 0.3);
      deskK = lerp(deskK, chapter === 0 ? 1 : 0, 1 - Math.exp(-dt * 3));
    } else { cur.pos.copy(goal.pos); cur.look.copy(goal.look); cur.side = goal.side; back = 0; deskK = chapter === 0 ? 1 : 0; }

    const atDesk = deskK;
    tmpA.copy(cur.pos); tmpA.z += back; tmpA.y += back * 0.3;
    tmpA.x += (pointer.x * 0.22 + drag.yaw * 1.6) * atDesk + pointer.x * 0.03;
    tmpA.y += (pointer.y * 0.1 + drag.pitch * 0.8) * atDesk + pointer.y * 0.015;
    camera.position.copy(tmpA); camera.lookAt(cur.look);
    const shift = portrait ? 0 : cur.side;
    camera.setViewOffset(size.w, size.h, -shift * size.w, 0, size.w, size.h);

    if (Math.abs(night - nightGoal) > 0.001) { night = motion ? lerp(night, nightGoal, 1 - Math.exp(-dt * 4)) : nightGoal; applyLight(night); dirty = true; }
    const active = order[chapter];
    if (active !== lastActive) { if (motion) pieces.replay(active); else pieces.settle(active); lastActive = active; dirty = true; }
    const animating = motion ? pieces.update(dt, elapsed, active) : (dirty && pieces.update(0, elapsed, active), false);
    if (dirty || animating || before > 1e-7) {
      renderer.render(scene, camera); dirty = false;
      listeners.forEach((fn) => fn());
    }
  }

  /* ----- pointer: parallax, drag at the desk, hover and click on pieces ----- */
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  let hovered = null, down = null;
  const pick = (ev) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pieces.targets, false)[0];
    return hit ? hit.object.userData.chapter : null;
  };
  const handlers = { hover: () => {}, select: () => {} };
  canvas.addEventListener('pointermove', (ev) => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1)); dirty = true;
    if (down) { drag.yaw = clamp(down.yaw - (ev.clientX - down.x) / r.width, -0.5, 0.5); drag.pitch = clamp(down.pitch + (ev.clientY - down.y) / r.height, -0.25, 0.3); down.moved ||= Math.abs(ev.clientX - down.x) + Math.abs(ev.clientY - down.y) > 6; return; }
    const h0 = pick(ev), h = chapter === 0 || h0 === 'lamp' ? h0 : null;
    if (h !== hovered) { hovered = h; canvas.style.cursor = h ? 'pointer' : ''; handlers.hover(h, ev); pieces.setHover(h); }
  });
  canvas.addEventListener('pointerdown', (ev) => { down = { x: ev.clientX, y: ev.clientY, yaw: drag.yaw, pitch: drag.pitch, moved: false }; });
  window.addEventListener('pointerup', (ev) => {
    if (down && !down.moved && ev.target === canvas) { const h = pick(ev); if (h && (chapter === 0 || h === 'lamp')) handlers.select(h); }
    down = null;
  });
  canvas.addEventListener('pointerleave', () => { if (hovered) { hovered = null; canvas.style.cursor = ''; handlers.hover(null); pieces.setHover(null); } });

  // screen position of a chapter's anchor, for the HTML markers
  const proj = V(0, 0, 0);
  function project(id) {
    const a = pieces.anchors[id]; if (!a) return null;
    proj.copy(a).project(camera);
    return { x: (proj.x * 0.5 + 0.5) * size.w, y: (-proj.y * 0.5 + 0.5) * size.h, visible: proj.z < 1 && Math.abs(proj.x) < 1.05 && Math.abs(proj.y) < 1.05 };
  }

  new ResizeObserver(resize).observe(canvas);
  resize(); applyLight(night);
  renderer.compile(scene, camera);
  requestAnimationFrame((t) => { last = t; frame(t); });

  return {
    order, setChapter, setFocus, setTheme, jump, project, resize,
    onFrame: (fn) => listeners.add(fn),
    onHover: (fn) => { handlers.hover = fn; }, onSelect: (fn) => { handlers.select = fn; },
    pause() { running = false; }, resume() { if (!running) { running = true; last = performance.now(); dirty = true; requestAnimationFrame(frame); } },
    snapshot: () => { renderer.render(scene, camera); return canvas.toDataURL('image/png'); },
    lampAnchor: V(DX + 0.82, DH + 0.34, 0.34),
  };
}
