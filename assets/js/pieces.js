// The set pieces: each one is an artifact of the work it stands for, and each performs when its chapter is active.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
const stagger = (p, i, n, spread = 0.6) => easeOut((p - (i / n) * spread) / (1 - spread));

export function buildPieces(kit, scene, data, { DX, DH, CX, CH }) {
  const { T, mats, oak, box, cyl, sphere, at, shadow, canvasTex, font, label } = kit;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const targets = [], anchors = {}, prog = {}, updaters = [];
  const ev = data.evidence, fmt = (n) => n.toLocaleString('en-US');
  const target = (chapter, w, h, d, x, y, z) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
    m.position.set(x, y, z); m.userData.chapter = chapter; scene.add(m); targets.push(m);
  };
  const lit = (hex, intensity = 1) => new T.MeshStandardMaterial({ color: 0x0c0f0e, emissive: hex, emissiveIntensity: intensity, roughness: 0.4 });

  /* ---------- stops inside a chapter ----------
     The systems and the career chapters list five things each. While one of them is being read, the camera closes in on
     its object (focusShots), a small light picks it out (spotAt), a caption rises above it and the object performs. */
  const focusShots = {}, spotAt = {}, fks = { systems: Array(5).fill(0), path: Array(11).fill(0), records: Array(3).fill(0) };
  let focusId = null, focusIdx = -1;
  const spot = new T.PointLight(0xffe2b0, 0, 0.75, 2); scene.add(spot);
  const caption = (text, y, turn = 0.3) => {
    const s = new T.Group(), m = label(text, { w: 0.0064 * text.length + 0.022, h: 0.025, bg: '#10231c', fg: '#f4efe2' });
    m.position.y = 0.035; s.add(m, at(cyl(0.0014, 0.0014, 0.04, mats.brass, 6), 0, 0.012, -0.002));
    s.position.y = y - 0.035; s.rotation.y = turn; s.visible = false; return s;
  };

  /* ---------- evidence: the monitor draws the 24-month chart ---------- */
  {
    const g = new T.Group();
    const dark = new T.MeshStandardMaterial({ color: 0x1b1e1f, metalness: 0.6, roughness: 0.38 });
    g.add(at(box(0.24, 0.012, 0.17, dark, 0.005), 0, 0.006, 0), at(box(0.045, 0.24, 0.018, dark, 0.004), 0, 0.13, -0.03));
    g.add(at(box(0.63, 0.375, 0.02, mats.plastic, 0.008), 0, 0.37, 0));
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d');
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const months = ev.monthly, max = 1800, X0 = 70, X1 = 1214, Y0 = 196, Y1 = 592;
    const draw = (p) => {
      x.fillStyle = '#0b1412'; x.fillRect(0, 0, 1280, 720);
      x.textBaseline = 'alphabetic'; x.textAlign = 'left';
      x.fillStyle = '#e9f0ea'; font(x, 36, 600); x.fillText('Commits per month', X0, 78);
      x.fillStyle = '#8fa69b'; font(x, 22, 400); x.fillText('January 2025 to December 2026, 28 repositories', X0, 114);
      x.fillStyle = '#1fb877'; x.fillRect(820, 58, 18, 18); x.fillStyle = '#5c6d66'; x.fillRect(820, 92, 18, 18);
      x.fillStyle = '#c9d6cf'; font(x, 22, 400); x.fillText('co-authored by Claude', 850, 75); x.fillText('other commits', 850, 109);
      font(x, 18, 400);
      [500, 1000, 1500].forEach((v) => { const y = Y1 - (v / max) * (Y1 - Y0); x.fillStyle = '#18251f'; x.fillRect(X0, y, X1 - X0, 2); x.fillStyle = '#6f867b'; x.fillText(fmt(v), X1 + 10, y + 6); });
      const step = (X1 - X0) / months.length, bw = step * 0.66;
      months.forEach((m, i) => {
        const k = stagger(p, i, months.length, 0.7), bx = X0 + i * step + (step - bw) / 2;
        const ha = (m.agent / max) * (Y1 - Y0) * k, ho = ((m.commits - m.agent) / max) * (Y1 - Y0) * k;
        x.fillStyle = '#1fb877'; x.fillRect(bx, Y1 - ha, bw, ha); x.fillStyle = '#5c6d66'; x.fillRect(bx, Y1 - ha - ho, bw, ho);
        if (i % 3 === 0) { x.fillStyle = '#8fa69b'; const [yy, mm] = m.month.split('-'); x.fillText(`${'JFMAMJJASOND'[+mm - 1]} ${yy.slice(2)}`, bx - 2, Y1 + 28); }
      });
      x.fillStyle = '#2a3b34'; x.fillRect(X0, Y1, X1 - X0, 2);
      const row = [[fmt(Math.round(ev.commits * easeOut(p))), 'commits'], [`${Math.round(ev.agentSharePercent * easeOut(p))}%`, 'with agents'], [fmt(Math.round(ev.pullRequestsMerged * easeOut(p))), 'pull requests merged']];
      let cx = X0; row.forEach(([n, l]) => { x.fillStyle = '#e9f0ea'; font(x, 40, 700, 'condensed'); x.fillText(n, cx, 678); const w = x.measureText(n).width; x.fillStyle = '#8fa69b'; font(x, 22, 400); x.fillText(l, cx + w + 12, 678); cx += w + 12 + x.measureText(l).width + 56; });
      tex.needsUpdate = true;
    };
    draw(1);
    const screen = new T.Mesh(new T.PlaneGeometry(0.6, 0.3375), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
    screen.position.set(0, 0.372, 0.0105); g.add(screen);
    g.position.set(DX, DH, 0.26); scene.add(g);
    const glow = new T.PointLight(0xbfe8d2, 0.35, 2.4, 2); glow.position.set(DX, DH + 0.36, 0.6); scene.add(glow);
    let drawn = 1;
    updaters.push((dt, t, active, night) => {
      const p = prog.evidence ?? 1; glow.intensity = 0.25 + night * 0.9;
      if (Math.abs(p - drawn) > 0.004) { draw(p); drawn = p; }
    });
    anchors.evidence = V(DX, DH + 0.6, 0.28); target('evidence', 0.66, 0.6, 0.2, DX, DH + 0.3, 0.26);
  }

  /* ---------- method: a brass marble run with five gates ---------- */
  {
    const g = new T.Group(); g.position.set(DX, 1.8, 0.03); scene.add(g);
    g.add(at(box(1.4, 0.76, 0.03, oak(1.2, 0.6, 0x7d5c40), 0.008), 0, 0, 0));
    [[-0.67, 0.35], [0.67, 0.35], [-0.67, -0.35], [0.67, -0.35]].forEach(([a, b]) => { const s = cyl(0.008, 0.008, 0.006, mats.brass, 12); s.rotation.x = Math.PI / 2; g.add(at(s, a, b, 0.017)); });
    const P = [[-0.6, 0.27], [-0.2, 0.245], [0.3, 0.215], [0.55, 0.19], [0.615, 0.125], [0.55, 0.06], [0.2, 0.035], [-0.3, 0.0], [-0.55, -0.03], [-0.615, -0.095], [-0.55, -0.16], [-0.2, -0.185], [0.25, -0.215], [0.47, -0.232]];
    const curve = new T.CatmullRomCurve3(P.map(([a, b]) => V(a, b, 0.05)), false, 'catmullrom', 0.35);
    [-0.011, 0.011].forEach((dz) => {
      const rail = new T.CatmullRomCurve3(P.map(([a, b]) => V(a, b - 0.012, 0.05 + dz)), false, 'catmullrom', 0.35);
      g.add(shadow(new T.Mesh(new T.TubeGeometry(rail, 220, 0.0032, 6), mats.brass)));
    });
    for (let i = 0; i <= 26; i++) { const p = curve.getPointAt(i / 26); g.add(at(cyl(0.0022, 0.0022, 0.05, mats.brassDark, 6), p.x, p.y - 0.013, 0.025).rotateX(Math.PI / 2)); }
    const gates = [['SPEC', 0.08], ['PLAN', 0.22], ['BUILD', 0.47], ['REVIEW', 0.61], ['VERIFY', 0.86]].map(([name, u]) => {
      const p = curve.getPointAt(u);
      const arch = shadow(new T.Mesh(new T.TorusGeometry(0.03, 0.0035, 8, 20, Math.PI), mats.brass));
      arch.position.set(p.x, p.y - 0.012, 0.05); arch.rotation.y = Math.PI / 2; g.add(arch);
      const bezel = cyl(0.014, 0.015, 0.012, mats.brass, 24); bezel.rotation.x = Math.PI / 2; g.add(at(bezel, p.x, p.y + 0.046, 0.021));
      const lamp = new T.Mesh(new T.SphereGeometry(0.0105, 16, 12), new T.MeshStandardMaterial({ color: 0x0e2a20, emissive: 0x1fb877, emissiveIntensity: 0, roughness: 0.2 }));
      lamp.scale.z = 0.5; lamp.position.set(p.x, p.y + 0.046, 0.028); g.add(lamp);
      const tag = label(name, { w: 0.15, h: 0.042 }); tag.position.set(p.x, p.y - 0.06, 0.0165); g.add(tag);
      return { u, lamp, heat: 0, amber: 0 };
    });
    const end = curve.getPointAt(1);
    g.add(at(box(0.14, 0.012, 0.06, mats.brass, 0.003), end.x + 0.075, end.y - 0.03, 0.05), at(box(0.012, 0.04, 0.06, mats.brass, 0.003), end.x + 0.142, end.y - 0.014, 0.05));
    [0, 1, 2, 3].forEach((i) => g.add(at(sphere(0.012, mats.steel, 16), end.x + 0.03 + i * 0.025, end.y - 0.011, 0.05)));
    const merged = label(`MERGED ${fmt(ev.pullRequestsMerged)}`, { w: 0.25, h: 0.042 }); merged.position.set(end.x - 0.04, end.y - 0.085, 0.0165); g.add(merged);
    const N = 6, balls = Array.from({ length: N }, (_, i) => { const m = sphere(0.012, mats.steel, 16); g.add(m); return { m, u: i / N, back: 0, count: i }; });
    const REVIEW = gates[3], BUILD_U = 0.43;
    updaters.push((dt, t, active) => {
      const p = prog.method ?? 0, speed = 0.05 + 0.07 * p;
      balls.forEach((b) => {
        const prev = b.u;
        if (b.back > 0) { b.back -= dt * 1.4; b.u = BUILD_U + (REVIEW.u - BUILD_U) * clamp(b.back); if (b.back <= 0) b.u = BUILD_U; }
        else {
          b.u += dt * speed;
          gates.forEach((gt) => { if (prev < gt.u && b.u >= gt.u) { if (gt === REVIEW && ++b.count % 4 === 0) { gt.amber = 1; b.back = 1; } else gt.heat = 1; } });
          if (b.u >= 1) b.u -= 1;
        }
        const pt = curve.getPointAt(clamp(b.u, 0, 0.9999)); b.m.position.set(pt.x, pt.y + 0.001, 0.05 + (b.back > 0 ? Math.sin(clamp(b.back) * Math.PI) * 0.03 : 0));
        b.m.rotation.z -= dt * 6;
      });
      gates.forEach((gt) => { gt.heat = Math.max(0, gt.heat - dt * 1.3); gt.amber = Math.max(0, gt.amber - dt * 0.9); gt.lamp.material.emissive.setHex(gt.amber > gt.heat ? 0xf0a21c : 0x1fb877); gt.lamp.material.emissiveIntensity = Math.max(gt.heat, gt.amber) * 3.5; });
    });
    anchors.method = V(DX + 0.5, 2.1, 0.1); target('method', 1.4, 0.76, 0.14, DX, 1.8, 0.07);
  }

  /* ---------- records: 65 numbered volumes on the shelf ---------- */
  {
    const BX = 2.36, W = 1.2, H = 2.2, D = 0.34, g = new T.Group(); g.position.set(BX, 0, 0.02); scene.add(g);
    const side = oak(0.3, 1.6), board = oak(1.0, 0.28);
    g.add(at(box(0.03, H, D, side, 0.005), -W / 2 + 0.015, H / 2, D / 2), at(box(0.03, H, D, side, 0.005), W / 2 - 0.015, H / 2, D / 2));
    g.add(at(box(W - 0.04, H - 0.04, 0.012, oak(1, 1.8), 0.003), 0, H / 2, 0.008));
    const shelfY = [0.08, 0.5, 0.92, 1.34, 1.76, 2.185];
    shelfY.forEach((y) => g.add(at(box(W - 0.06, 0.028, D - 0.02, board, 0.005), 0, y, D / 2)));
    const cloth = [0x1f4a3d, 0x6b2a25, 0x243a5a, 0xb08a3c, 0x2c2c2e, 0x7a6a52].map((c) => new T.MeshStandardMaterial({ color: c, roughness: 0.82 }));
    const css = ['#1f4a3d', '#6b2a25', '#243a5a', '#b08a3c', '#2c2c2e', '#7a6a52'];
    const pages = new T.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.95 });
    const N = ev.decisionRecords, CELL = 40, pal = [0, 3, 0, 0, 1, 0, 3, 0, 4, 0, 3, 2, 0], col = (i) => pal[(i * 5 + (i >> 2)) % pal.length];
    const atlas = canvasTex(N * CELL, 256, (x, AW, AH) => {
      for (let i = 0; i < N; i++) {
        x.fillStyle = css[col(i)]; x.fillRect(i * CELL, 0, CELL, AH);
        x.fillStyle = '#d9b869'; x.fillRect(i * CELL + 5, 34, CELL - 10, 3); x.fillRect(i * CELL + 5, 92, CELL - 10, 3); x.fillRect(i * CELL + 5, AH - 30, CELL - 10, 3);
        font(x, 26, 700, 'condensed'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1).padStart(2, '0'), i * CELL + CELL / 2, 65);
      }
    });
    const spine = new T.MeshStandardMaterial({ map: atlas, roughness: 0.8 });
    const books = [];
    let n = 0;
    [1.76, 1.34, 0.92].forEach((sy, row) => {
      let x = -W / 2 + 0.06; const count = row === 2 ? N - 44 : 22;
      for (let i = 0; i < count; i++, n++) {
        const th = 0.03 + ((n * 13) % 7) * 0.0022, h = 0.225 + ((n * 5) % 6) * 0.008, d = 0.19 + ((n * 3) % 4) * 0.008;
        const geo = new T.BoxGeometry(th, h, d), uv = geo.attributes.uv;
        for (let v = 16; v < 20; v++) uv.setX(v, (n + uv.getX(v) * 0.94 + 0.03) / N); // +z face shows this volume's cell
        const c = cloth[col(n)], m = shadow(new T.Mesh(geo, [c, c, pages, c, spine, c]));
        const z0 = D - 0.03 - d / 2 - ((n * 7) % 3) * 0.004; m.position.set(x + th / 2, sy + 0.014 + h / 2, z0); g.add(m); books.push({ m, z0 });
        x += th + 0.0015;
      }
      if (row === 2) g.add(at(box(0.012, 0.16, 0.12, mats.brass, 0.003), x + 0.02, sy + 0.094, D - 0.1)); // bookend
    });
    // binders of specs and plans, and archive boxes below
    const binder = new T.MeshStandardMaterial({ color: 0xd8d2c2, roughness: 0.7 });
    for (let i = 0; i < 14; i++) {
      const b = at(box(0.058, 0.31, 0.25, binder, 0.004), -W / 2 + 0.085 + i * 0.062, 0.5 + 0.014 + 0.155, D - 0.03 - 0.125); g.add(b);
      const l = label(i < 7 ? 'SPECS' : 'PLANS', { w: 0.04, h: 0.085, px: 40, bg: '#f1ece0' }); l.position.set(b.position.x, 0.5 + 0.2, D - 0.03 + 0.001); g.add(l);
      g.add(at(cyl(0.008, 0.008, 0.002, mats.steel, 12).rotateX(Math.PI / 2), b.position.x, 0.5 + 0.075, D - 0.029));
    }
    // one archive box per repository on the bottom shelf: locked when private, tagged green where an agent has committed.
    // Which box is which is arbitrary; only the three totals are real.
    const boxMat = new T.MeshStandardMaterial({ color: 0x3a4a44, roughness: 0.9 }), lidMat = new T.MeshStandardMaterial({ color: 0x2c3a35, roughness: 0.9 });
    const R = ev.repositories, PRIV = ev.privateRepositories, AG = ev.repositoriesWithAgentCommits, PER = Math.ceil(R / 2), BW = (W - 0.1) / PER;
    const plain = new Set(Array.from({ length: R - AG }, (_, q) => Math.floor(((q + 0.5) * R) / (R - AG))));
    const repos = [];
    for (let i = 0; i < R; i++) {
      const b = new T.Group(), open = i >= PRIV, z0 = D - 0.03 - 0.132;
      b.add(at(box(BW - 0.008, 0.165, 0.26, boxMat, 0.004), 0, 0.0825, 0));
      b.add(at(box(BW * 0.62, 0.032, 0.003, mats.brass, 0.001), 0, 0.062, 0.131), at(box(BW * 0.52, 0.022, 0.003, mats.paper, 0.001), 0, 0.062, 0.1322));
      if (open) b.add(at(box(BW * 0.7, 0.05, 0.2, mats.paper, 0.002), 0, 0.15, 0)); // no lid: the papers show
      else {
        b.add(at(box(BW - 0.004, 0.03, 0.264, lidMat, 0.004), 0, 0.152, 0), at(box(0.018, 0.015, 0.007, mats.brass, 0.002), 0, 0.108, 0.134));
        const sh = new T.Mesh(new T.TorusGeometry(0.006, 0.0016, 6, 16, Math.PI), mats.steel); sh.position.set(0, 0.1155, 0.134); b.add(sh);
      }
      if (!plain.has(i)) b.add(at(box(0.016, 0.024, 0.003, mats.emerald, 0.001), BW * 0.27, 0.112, 0.1315));
      b.position.set(-W / 2 + 0.05 + BW * ((i % PER) + 0.5), 0.094 + Math.floor(i / PER) * 0.172, z0); g.add(b); repos.push({ b, z0, open });
    }
    // captions on the shelf edges, shown while their paragraph is being read
    const edge = (text, y) => { const m = label(text, { w: 0.0125 * text.length + 0.05, h: 0.05, bg: '#10231c', fg: '#f4efe2' }); m.position.set(0, y, D + 0.004); m.visible = false; g.add(m); return m; };
    const specsCap = edge(`${fmt(ev.specsAndPlans)} SPECS AND PLANS`, 0.92), reposCap = edge(`${R} REPOSITORIES · ${PRIV} PRIVATE · ${AG} WITH AGENTS`, 0.5);
    focusShots.records = [null,
      { pos: V(BX - 0.32, 1.02, 2.15), look: V(BX, 0.72, 0.2), narrow: { pos: V(BX - 0.1, 1.0, 2.1), look: V(BX, 0.72, 0.2) } },
      { pos: V(BX - 0.3, 0.72, 2.15), look: V(BX, 0.3, 0.2), narrow: { pos: V(BX - 0.1, 0.72, 2.1), look: V(BX, 0.3, 0.2) } }];
    [0, 1, 2].forEach((i) => g.add(at(box(0.2, 0.03, 0.14, cloth[(i * 2 + 1) % 6], 0.004), 0.3, H + 0.028 + i * 0.031, 0.17).rotateY(i * 0.2 - 0.2)));
    updaters.push((dt, t) => {
      const p = prog.records ?? 0;
      books.forEach((b, i) => { const w = clamp(1 - Math.abs(p * (N + 16) - 8 - i) / 8); b.m.position.z = b.z0 + easeOut(w) * 0.05 * (p < 1 ? 1 : 0); });
      const k1 = easeOut(fks.records[1]), k2 = easeOut(fks.records[2]);
      specsCap.visible = k1 > 0.01; specsCap.scale.setScalar(Math.max(0.001, k1)); reposCap.visible = k2 > 0.01; reposCap.scale.setScalar(Math.max(0.001, k2));
      repos.forEach(({ b, z0, open }, i) => { b.position.z = z0 + k2 * (open ? 0.085 : 0.012 * Math.max(0, Math.sin(t * 2 - i * 0.5))); });
    });
    anchors.records = V(BX - 0.2, 1.95, D + 0.02); target('records', W, H, D, BX, H / 2, D / 2);
  }

  /* ---------- agents: an orrery of model tiers around the orchestrator ---------- */
  {
    const g = new T.Group(); g.position.set(-1.3, CH, 0.3); scene.add(g);
    const pol = new T.MeshStandardMaterial({ color: 0xc9a24a, metalness: 1, roughness: 0.16 });
    g.add(at(cyl(0.1, 0.112, 0.016, mats.brass, 48), 0, 0.008, 0), at(cyl(0.05, 0.07, 0.02, mats.brassDark, 32), 0, 0.026, 0), at(cyl(0.006, 0.009, 0.2, mats.brass, 16), 0, 0.136, 0));
    const sunBall = at(sphere(0.03, pol, 32), 0, 0.25, 0); g.add(sunBall);
    const plaque = label('SCOUTS  WORKERS  REVIEWERS', { w: 0.17, h: 0.02, px: 44, bg: '#b8923a', fg: '#1a1408' }); plaque.position.set(0, 0.009, 0.1125); plaque.rotation.x = -0.12; g.add(plaque);
    const tiers = [
      { name: 'review', R: 0.078, y: 0.222, n: 2, r: 0.017, mat: mats.emerald, speed: 0.22 },
      { name: 'work', R: 0.13, y: 0.186, n: 4, r: 0.0125, mat: mats.ceramic, speed: -0.5 },
      { name: 'scout', R: 0.182, y: 0.15, n: 6, r: 0.0085, mat: mats.steel, speed: 0.95 },
    ].map((t) => {
      const tg = new T.Group(); tg.position.y = t.y; g.add(tg);
      tg.add(shadow(new T.Mesh(new T.TorusGeometry(t.R, 0.0016, 6, 96), mats.brass)).rotateX(Math.PI / 2), cyl(0.012, 0.012, 0.012, mats.brass, 16));
      t.bodies = Array.from({ length: t.n }, (_, i) => {
        const a = (i / t.n) * Math.PI * 2, arm = cyl(0.0018, 0.0018, t.R, mats.brass, 6); arm.rotation.z = Math.PI / 2; arm.rotation.y = -a;
        arm.position.set(Math.cos(a) * t.R / 2, 0, Math.sin(a) * t.R / 2); tg.add(arm);
        const b = at(sphere(t.r, t.mat, 24), Math.cos(a) * t.R, t.r * 0.4, Math.sin(a) * t.R); tg.add(b); return b;
      });
      t.g = tg; return t;
    });
    const beadMat = lit(0x35d39a, 3), beads = [0, 1, 2].map((i) => { const b = new T.Mesh(new T.SphereGeometry(0.0042, 10, 8), beadMat); scene.add(b); return { b, ph: i / 3, tier: i }; });
    const a = V(0, 0, 0), c = V(0, 0, 0);
    updaters.push((dt, t) => {
      const p = prog.agents ?? 0;
      tiers.forEach((tr) => { tr.g.rotation.y += dt * tr.speed * (0.3 + 0.9 * p); });
      beads.forEach((bd) => {
        const cyc = (t * 0.35 + bd.ph) % 1, tr = tiers[bd.tier], body = tr.bodies[Math.floor((t * 0.35 + bd.ph)) % tr.n];
        sunBall.getWorldPosition(a); body.getWorldPosition(c);
        const k = cyc < 0.5 ? cyc * 2 : 2 - cyc * 2; bd.b.position.lerpVectors(a, c, easeOut(k)); bd.b.position.y += Math.sin(k * Math.PI) * 0.03;
        bd.b.visible = p > 0.05;
      });
    });
    anchors.agents = V(-1.3, CH + 0.38, 0.3); target('agents', 0.42, 0.34, 0.42, -1.3, CH + 0.17, 0.3);
  }

  /* ---------- systems: an architect's scale model of the platform; each system performs while it is being read ---------- */
  {
    const GX = -2.3, GZ = 0.29;
    const g = new T.Group(); g.position.set(GX, CH, GZ); scene.add(g);
    g.add(at(box(0.86, 0.045, 0.48, oak(0.8, 0.4), 0.014, 3), 0, 0.0225, 0), at(box(0.82, 0.01, 0.44, mats.sage, 0.004), 0, 0.05, 0));
    const Y = 0.055, parts = [], acts = [];
    // each part is lowered onto the base. Back row: a sign on a post above the part. Front row: an engraved plate at the front edge.
    const part = (x, z, build, text, signY) => {
      const pg = new T.Group(); pg.position.set(x, Y, z); build(pg); g.add(pg);
      const w = 0.0082 * text.length + 0.02, plate = label(text, { w, h: 0.03, bg: '#b8923a', fg: '#1a1408' });
      if (signY) { plate.position.set(0, signY, 0); plate.rotation.y = 0.3; pg.add(plate, at(cyl(0.0014, 0.0014, 0.05, mats.brass, 6), 0, signY - 0.035, -0.002)); }
      else { plate.position.set(x, Y + 0.009, 0.198); plate.rotation.x = -1.0; g.add(plate); }
      parts.push({ pg, plate });
      return pg;
    };
    // a stop: one of the five systems in the text. While it is being read the camera closes in, a line rises above it and it runs.
    const stop = (pg, top, line, act) => {
      const s = caption(line, top); pg.add(s);
      const P = V(GX + pg.position.x, CH + Y, GZ + pg.position.z);
      (focusShots.systems ??= []).push({ pos: P.clone().add(V(0.36, 0.44, 0.92)), look: P.clone().add(V(0.03, 0.06, 0)), narrow: { pos: P.clone().add(V(0.06, 0.36, 0.7)), look: P.clone().add(V(0, 0.05, 0)) } });
      (spotAt.systems ??= []).push(P.clone().add(V(0.06, 0.2, 0.14)));
      acts.push({ s, act });
    };

    part(0, -0.1, (p) => { // the bank
      p.add(at(box(0.22, 0.012, 0.13, mats.model, 0.003), 0, 0.006, 0));
      for (let i = 0; i < 5; i++) p.add(at(cyl(0.008, 0.008, 0.07, mats.model, 12), -0.088 + i * 0.044, 0.047, 0.045));
      p.add(at(box(0.2, 0.07, 0.085, mats.model, 0.003), 0, 0.047, -0.015), at(box(0.22, 0.013, 0.13, mats.model, 0.003), 0, 0.0885, 0));
      const tri = new T.Shape([new T.Vector2(-0.11, 0), new T.Vector2(0.11, 0), new T.Vector2(0, 0.04)]);
      const ped = shadow(new T.Mesh(new T.ExtrudeGeometry(tri, { depth: 0.13, bevelEnabled: false }), mats.model)); ped.position.set(0, 0.095, -0.065); p.add(ped);
    }, 'CORE BANKING', 0.18);

    const pods = [];
    const cluster = part(-0.28, -0.09, (p) => { // the cluster
      p.add(at(box(0.17, 0.01, 0.17, mats.brassDark, 0.003), 0, 0.005, 0));
      for (let i = 0; i < 9; i++) pods.push(at(box(0.038, 0.038, 0.038, i % 2 ? mats.emerald : mats.model, 0.006), -0.05 + (i % 3) * 0.05, 0.03, -0.05 + Math.floor(i / 3) * 0.05));
      p.add(...pods);
    }, 'LLMS  RLMS', 0.1);

    part(0.28, -0.12, (p) => { // the database
      for (let i = 0; i < 3; i++) p.add(at(cyl(0.038, 0.038, 0.022, mats.model, 32), 0, 0.012 + i * 0.027, 0), at(cyl(0.039, 0.039, 0.004, mats.brass, 32), 0, 0.025 + i * 0.027, 0));
    }, 'DATA', 0.135);

    const leds = [];
    const racks = part(-0.21, 0.115, (p) => { // agents on servers
      for (let i = 0; i < 10; i++) { const m = lit(0x35d39a, 2.5); leds.push(m); p.add(at(box(0.02, 0.05, 0.032, mats.ink, 0.003), -0.135 + i * 0.03, 0.025, 0), at(new T.Mesh(new T.SphereGeometry(0.003, 8, 6), m), -0.135 + i * 0.03, 0.042, 0.0165)); }
    }, 'EOD AGENTS');

    const sheets = [], flying = box(0.05, 0.002, 0.036, mats.paper, 0.0005);
    const printer = part(0.16, 0.085, (p) => { // report engine
      p.add(at(box(0.075, 0.04, 0.06, mats.model, 0.004), 0, 0.02, 0), at(box(0.06, 0.004, 0.02, mats.ink, 0.001), 0, 0.03, 0.031));
      for (let i = 0; i < 9; i++) sheets.push(at(box(0.05, 0.002, 0.036, mats.paper, 0.0005), (i % 2 ? 0.001 : -0.001), 0.003 + i * 0.0024, 0.062));
      p.add(...sheets, flying);
    }, 'REPORTS');

    const globe = new T.Group(), pins = [], pinOn = lit(0xffd27a, 2.2);
    const redis = part(0.33, 0.06, (p) => { // foreign offices
      p.add(at(cyl(0.02, 0.026, 0.008, mats.brass, 24), 0, 0.004, 0), at(cyl(0.003, 0.003, 0.03, mats.brass, 8), 0, 0.02, 0));
      const ring = shadow(new T.Mesh(new T.TorusGeometry(0.047, 0.0018, 6, 48), mats.brass)); ring.position.y = 0.075; ring.rotation.set(0.3, 0.4, 0); p.add(ring);
      globe.position.y = 0.075; globe.add(sphere(0.042, mats.emerald, 32));
      for (let i = 0; i < 24; i++) { // 24 pins, spread evenly, none of them a real place
        const y = 0.86 - (i / 23) * 1.72, r = Math.sqrt(1 - y * y), a = i * 2.39996;
        pins.push(at(new T.Mesh(new T.SphereGeometry(0.0038, 8, 6), mats.brass), Math.cos(a) * r * 0.043, y * 0.043, Math.sin(a) * r * 0.043));
      }
      globe.add(...pins); p.add(globe);
    }, 'REDIS');

    const arm = new T.Group(), tokens = [0, 1, 2].map(() => cyl(0.007, 0.007, 0.003, mats.brass, 20));
    const gate = part(-0.01, 0.07, (p) => { // the change gate, on the road to the bank's door
      p.add(at(cyl(0.004, 0.004, 0.04, mats.brass, 8), -0.03, 0.02, 0), at(cyl(0.004, 0.004, 0.04, mats.brass, 8), 0.03, 0.02, 0), at(box(0.07, 0.006, 0.008, mats.brass, 0.002), 0, 0.042, 0));
      arm.position.set(-0.03, 0.016, 0.006); arm.add(at(box(0.058, 0.004, 0.004, mats.emerald, 0.001), 0.029, 0, 0)); p.add(arm, ...tokens);
    }, 'CHANGE PORTAL');

    // the five stops, in the order the text lists them
    stop(cluster, 0.15, 'CORPORATE AND RETAIL LENDING', (k, t) => { pods.forEach((m, i) => { m.position.y = 0.03 + k * 0.014 * Math.max(0, Math.sin(t * 2.6 - i * 0.7)); }); });
    stop(racks, 0.1, 'CORE · TREASURY · TRADE FINANCE', (k, t) => { const front = ((t * 0.45) % 1.5) * 10; leds.forEach((m, i) => m.emissive.setHex(k > 0.02 && i >= front ? 0xf2a93b : 0x35d39a)); });
    stop(printer, 0.09, '700+ REPORTS A DAY', (k, t) => {
      const n = 3 + Math.round(k * 6); sheets.forEach((m, i) => { m.visible = i < n; });
      const u = (t * 0.9) % 1; flying.visible = k > 0.5; flying.position.set(0, 0.006 + n * 0.0024, 0.034 + u * 0.028);
    });
    stop(redis, 0.2, '6M+ REPORTS · 24 COUNTRIES', (k, t, dt) => { globe.rotation.y += dt * 0.45 * k; const n = Math.round(k * 24); pins.forEach((m, i) => { m.material = i < n ? pinOn : mats.brass; }); });
    stop(gate, 0.1, '10+ APPLICATIONS', (k, t) => {
      let lift = 0;
      tokens.forEach((m, i) => { const u = (t * 0.3 + i / 3) % 1, z = 0.078 - u * 0.17; m.visible = k > 0.02; m.position.set(0, 0.0015, z); lift = Math.max(lift, 1 - Math.abs(z) / 0.035); });
      arm.rotation.z = clamp(lift) * 1.25 * k;
    });

    // every line runs from the bank outward: a plain hub and spokes, not a wiring diagram
    const route = (pts) => {
      for (let i = 0; i < pts.length - 1; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], len = Math.hypot(x1 - x0, z1 - z0); const s = box(len, 0.003, 0.005, mats.brass, 0.001); s.castShadow = false; s.position.set((x0 + x1) / 2, Y + 0.0015, (z0 + z1) / 2); s.rotation.y = -Math.atan2(z1 - z0, x1 - x0); g.add(s); }
      return pts;
    };
    const routes = [route([[-0.11, -0.1], [-0.19, -0.1]]), route([[0.11, -0.11], [0.24, -0.12]]), route([[-0.09, -0.04], [-0.165, -0.04], [-0.165, 0.095]]), route([[0.09, -0.04], [0.16, -0.04], [0.16, 0.05]]), route([[0.16, -0.04], [0.33, -0.04], [0.33, 0.03]]), route([[-0.01, -0.03], [-0.01, 0.15]])];
    const pk = lit(0x35d39a, 3), packets = routes.flatMap((r, i) => [0, 0.5].map((o) => { const m = new T.Mesh(new T.SphereGeometry(0.0045, 10, 8), pk); g.add(m); return { m, r, o: o + i * 0.13 }; }));
    updaters.push((dt, t) => {
      const p = prog.systems ?? 0;
      parts.forEach(({ pg, plate }, i) => { const k = stagger(p, i, parts.length, 0.75); pg.position.y = Y + (1 - k) * 0.14; pg.visible = plate.visible = k > 0.01; });
      packets.forEach(({ m, r, o }) => {
        const u = ((t * 0.3 + o) % 1) * (r.length - 1), i = Math.min(r.length - 2, Math.floor(u)), f = u - i;
        m.position.set(r[i][0] + (r[i + 1][0] - r[i][0]) * f, Y + 0.008, r[i][1] + (r[i + 1][1] - r[i][1]) * f); m.visible = p > 0.9;
      });
      acts.forEach(({ s, act }, i) => { const k = easeOut(fks.systems[i]); s.visible = k > 0.01; s.scale.setScalar(Math.max(0.001, k)); act(k, t, dt); });
    });
    prog.systems = 1;
    anchors.systems = V(GX, CH + 0.3, GZ); target('systems', 0.86, 0.26, 0.48, GX, CH + 0.13, GZ);
  }

  /* ---------- path: five folders in a rack, one per role, and one object per role set out in front ---------- */
  {
    const g = new T.Group(); g.position.set(DX - 0.5, DH, 0.19); g.rotation.y = 0.1; scene.add(g);
    const world = (x, y, z) => V(g.position.x + x * Math.cos(0.1) + z * Math.sin(0.1), DH + y, g.position.z - x * Math.sin(0.1) + z * Math.cos(0.1));
    g.add(at(box(0.37, 0.018, 0.21, oak(0.4, 0.2), 0.005), 0, 0.009, 0));
    for (let i = 0; i < 6; i++) { const z = -0.085 + i * 0.034; [-0.165, 0.165].forEach((x) => g.add(at(cyl(0.0022, 0.0022, 0.13, mats.brass, 6), x, 0.083, z))); const top = cyl(0.0022, 0.0022, 0.33, mats.brass, 6); top.rotation.z = Math.PI / 2; g.add(at(top, 0, 0.148, z)); }
    const roles = data.experience.slice().reverse(), n = roles.length; // oldest first: front folder, leftmost object
    const folders = roles.map((r, i) => {
      const f = new T.Group(), z = 0.068 - i * 0.034;
      f.add(at(box(0.31, 0.215, 0.005, mats.manila, 0.002), 0, 0.1075, 0));
      const tx = -0.12 + i * 0.06; f.add(at(box(0.056, 0.026, 0.005, mats.manila, 0.002), tx, 0.226, 0));
      const year = r.period.slice(4, 8), org = r.org.split(/[ ,]/)[0].toUpperCase();
      const l = label(`${year} ${org === 'STATE' ? 'SBI' : org}`, { w: 0.052, h: 0.02 }); l.position.set(tx, 0.226, 0.0031); f.add(l);
      f.position.set(0, 0.02, z); g.add(f); return f;
    });

    const flat = (hex, rough = 0.9, metal = 0) => new T.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });
    const printed = (w, h, draw, px = 512) => new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: canvasTex(px, Math.round(px * h / w), draw), roughness: 0.9 }));
    const things = [
      () => { // first role: the Java certificate
        const o = new T.Group(), card = new T.Group();
        card.add(at(box(0.078, 0.054, 0.003, mats.paper, 0.001), 0, 0, 0));
        const face = printed(0.074, 0.05, (x, W, H) => {
          x.fillStyle = '#f4efe2'; x.fillRect(0, 0, W, H); x.strokeStyle = '#b8923a'; x.lineWidth = 6; x.strokeRect(14, 14, W - 28, H - 28); x.lineWidth = 2; x.strokeRect(26, 26, W - 52, H - 52);
          x.fillStyle = '#14201d'; x.textAlign = 'center'; font(x, 34, 600, 'condensed'); x.fillText('ORACLE CERTIFIED', W / 2, 110); font(x, 62, 700, 'condensed'); x.fillText('JAVA', W / 2, 190); font(x, 34, 600, 'condensed'); x.fillText('PROGRAMMER', W / 2, 240);
          x.fillStyle = '#b8923a'; x.beginPath(); x.arc(W - 78, H - 74, 30, 0, 7); x.fill();
        });
        face.position.z = 0.0017; card.add(face); card.position.set(0, 0.029, 0); card.rotation.x = -0.3;
        o.add(card, at(box(0.03, 0.012, 0.02, mats.brassDark, 0.002), 0, 0.006, -0.012)); return o;
      },
      () => { // integrations: a shipping crate with an EDI label
        const o = new T.Group(); o.add(at(box(0.064, 0.046, 0.048, flat(0xb98d57, 0.95), 0.002), 0, 0.023, 0), at(box(0.0655, 0.0475, 0.012, flat(0xdccba0), 0.001), 0, 0.023, 0));
        const l = label('EDI', { w: 0.03, h: 0.016 }); l.position.set(-0.012, 0.03, 0.0245); o.add(l); o.rotation.y = 0.25; return o;
      },
      () => { // pricing: stacks of coins
        const o = new T.Group(); [[-0.017, 0.004, 6], [0.012, -0.006, 4], [0.006, 0.02, 2]].forEach(([x, z, k]) => { for (let i = 0; i < k; i++) o.add(at(cyl(0.013, 0.013, 0.0036, mats.brass, 28), x + (i % 2) * 0.0008, 0.0018 + i * 0.004, z)); }); return o;
      },
      () => { // core banking in 20+ countries: a small safe
        const o = new T.Group(), steel = flat(0x39454a, 0.5, 0.7);
        o.add(at(box(0.052, 0.058, 0.046, steel, 0.003), 0, 0.029, 0), at(box(0.042, 0.048, 0.003, flat(0x4a585e, 0.45, 0.7), 0.002), 0, 0.029, 0.0235));
        const dial = cyl(0.008, 0.008, 0.004, mats.brass, 24); dial.rotation.x = Math.PI / 2; o.add(at(dial, -0.006, 0.032, 0.027), at(box(0.004, 0.016, 0.004, mats.brass, 0.001), 0.012, 0.03, 0.027)); o.rotation.y = -0.2; return o;
      },
      () => { // architect: a blueprint, half unrolled
        const o = new T.Group(), blue = flat(0x4f7fa8, 0.85);
        const roll = cyl(0.0105, 0.0105, 0.088, blue, 24); roll.rotation.z = Math.PI / 2; o.add(at(roll, 0, 0.0105, -0.018));
        const band = cyl(0.0112, 0.0112, 0.007, mats.brass, 24); band.rotation.z = Math.PI / 2; o.add(at(band, 0.02, 0.0105, -0.018));
        const sheet = printed(0.086, 0.05, (x, W, H) => {
          x.fillStyle = '#4f7fa8'; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 4;
          [[60, 60, 130, 80], [330, 50, 130, 80], [200, 180, 120, 76]].forEach(([a, b, c, d]) => x.strokeRect(a, b, c, d));
          x.beginPath(); x.moveTo(190, 100); x.lineTo(330, 92); x.moveTo(125, 140); x.lineTo(230, 180); x.moveTo(395, 130); x.lineTo(290, 180); x.stroke();
        });
        sheet.rotation.x = -Math.PI / 2; sheet.position.set(0, 0.0012, 0.012); sheet.receiveShadow = true; o.add(sheet); o.rotation.y = 0.12; return o;
      },
    ];
    const OX = (i) => -0.23 + i * 0.115, OZ = 0.215, SCALE = 1.2; // the row of objects in front of the rack
    const lines = ['FIRST ROLE · JAVA CERTIFIED', 'EDI · AMAZON · ASML · ARIBA', 'PRICING PLATFORM · BARCLAYS UK', 'LEAD DEVELOPER · 20+ COUNTRIES', 'ARCHITECT · LLMS · RLMS · EOD'];
    const objects = things.map((make, i) => {
      const x = OX(i), o = make(); o.position.set(x, 0, OZ); g.add(o);
      const s = caption(lines[i], 0.115, -0.1); s.position.x = x * 0.6; s.position.z = OZ; g.add(s);
      return { o, s, turn: o.rotation.y };
    });
    // stops run in the order of the text, newest role first
    focusShots.path = []; spotAt.path = [];
    for (let j = 0; j < n; j++) {
      const i = n - 1 - j, A = world(OX(i), 0.04, OZ);
      focusShots.path.push({ pos: V(A.x * 0.7 + 0.02, 1.25, 1.3), look: V(A.x * 0.8 - 0.012, 0.92, 0.27), narrow: { pos: V(A.x * 0.85, 1.2, 0.98), look: V(A.x * 0.95, 0.9, 0.27) } });
      spotAt.path.push(A.clone().add(V(0.02, 0.16, 0.16)));
    }
    // the stack as a card catalogue beside the rack: one drawer per group of skills, the plant on top
    const UX = DX - 0.89, UZ = 0.2, UW = 0.3, UH = 0.2, UD = 0.17, unit = new T.Group(); unit.position.set(UX, DH, UZ); scene.add(unit);
    unit.add(at(box(UW, UH, UD, oak(0.35, 0.25, 0xc49a68), 0.004), 0, UH / 2, 0));
    const face = oak(0.12, 0.12, 0xdcb98a), tray = flat(0x5a4632, 0.9);
    const short = { 'Languages and frameworks': 'LANGUAGES', Architecture: 'ARCHITECTURE', 'Data and reporting': 'DATA', 'Cloud and DevOps': 'CLOUD', 'Security and quality': 'SECURITY', 'Banking domain': 'BANKING' };
    const drawers = data.skills.filter((s) => short[s.group]).slice(0, 6).map((grp, d) => {
      const dr = new T.Group(), cx = ((d % 3) - 1) * 0.096, cy = UH - 0.052 - Math.floor(d / 3) * 0.096, z0 = UD / 2 - 0.004;
      dr.add(at(box(0.09, 0.088, 0.012, face, 0.003), 0, 0, 0), at(box(0.082, 0.05, 0.14, tray, 0.002), 0, -0.018, -0.076));
      for (let q = 0; q < 5; q++) dr.add(at(box(0.07, 0.062, 0.0018, mats.paper, 0.0005), 0, 0.004 + (q % 2) * 0.004, -0.025 - q * 0.026));
      dr.add(at(box(0.066, 0.025, 0.003, mats.brass, 0.001), 0, 0.014, 0.0072));
      const l = label(short[grp.group], { w: 0.059, h: 0.019 }); l.position.set(0, 0.014, 0.0091); dr.add(l);
      const pull = cyl(0.0055, 0.0055, 0.009, mats.brass, 16); pull.rotation.x = Math.PI / 2; dr.add(at(pull, 0, -0.022, 0.0105));
      dr.position.set(cx, cy, z0); unit.add(dr);
      const names = []; for (const it of grp.items.map((v) => v.replace(/\s*\(.*\)/, '').toUpperCase())) { if ([...names, it].join(' · ').length > 46) break; names.push(it); }
      const s = caption(names.join(' · '), UH + 0.075, 0); s.position.z = UD / 2 + 0.012; unit.add(s);
      focusShots.path.push({ pos: V(UX + 0.16, 1.17, 1.12), look: V(UX + cx * 0.5 + 0.02, DH + 0.14, UZ), narrow: { pos: V(UX + 0.02, 1.22, 1.02), look: V(UX + cx * 0.5, DH + 0.14, UZ) } });
      spotAt.path.push(V(UX + cx, DH + 0.3, UZ + 0.32));
      return { dr, s, z0 };
    });
    updaters.push((dt, t) => {
      const p = prog.path ?? 0;
      drawers.forEach(({ dr, s, z0 }, d) => { const k = easeOut(fks.path[n + d]); dr.position.z = z0 + k * 0.085; s.visible = k > 0.01; s.scale.setScalar(Math.max(0.001, k)); });
      folders.forEach((f, i) => { f.position.y = 0.02 + stagger(p, i, n, 0.7) * (0.012 + i * 0.03) + easeOut(fks.path[n - 1 - i]) * 0.05; });
      objects.forEach(({ o, s, turn }, i) => {
        const k = easeOut(fks.path[n - 1 - i]);
        o.position.y = k * 0.01; o.scale.setScalar(SCALE * (1 + k * 0.14)); o.rotation.y = turn + k * Math.sin(t * 0.8) * 0.12;
        s.visible = k > 0.01; s.scale.setScalar(Math.max(0.001, k));
      });
    });
    anchors.path = V(DX - 0.5, DH + 0.31, 0.2); target('path', 0.52, 0.3, 0.38, DX - 0.5, DH + 0.15, 0.27);
  }

  /* ---------- contact: the résumé, an envelope and a pen ---------- */
  {
    const g = new T.Group(); g.position.set(DX + 0.5, DH + 0.003, 0.64); g.rotation.y = 0.22; scene.add(g);
    const person = data.person, page = canvasTex(724, 1024, (x, W, H) => {
      x.fillStyle = '#fbf8f0'; x.fillRect(0, 0, W, H); x.fillStyle = '#14201d'; font(x, 46, 700); x.fillText(person.name, 60, 96);
      font(x, 19, 500); x.fillStyle = '#1f6a4c'; x.fillText(person.headline, 60, 130);
      x.fillStyle = '#5a6964'; font(x, 15, 400); x.fillText(`${person.location}  |  ${person.website}`, 60, 158);
      let y = 210; ['Professional Summary', 'AI-Assisted Software Delivery', 'Core Skills', 'Professional Experience', 'Education'].forEach((h, i) => {
        x.fillStyle = '#1f3a34'; font(x, 19, 700); x.fillText(h, 60, y); x.fillRect(60, y + 8, W - 120, 1.5); y += 30;
        for (let l = 0; l < [4, 6, 4, 9, 2][i]; l++) { x.fillStyle = '#c3c9c3'; x.fillRect(60 + (i === 1 || i === 3 ? 16 : 0), y, (W - 120) * (0.72 + ((l * 37 + i * 11) % 26) / 100), 7); y += 17; }
        y += 18;
      });
    });
    const sheet = new T.Group();
    for (let i = 0; i < 3; i++) sheet.add(at(box(0.21, 0.0012, 0.297, mats.paper, 0.0004), i * 0.004, i * 0.0013, i * -0.003));
    const face = new T.Mesh(new T.PlaneGeometry(0.21, 0.297), new T.MeshStandardMaterial({ map: page, roughness: 0.9 })); face.rotation.x = -Math.PI / 2; face.position.set(0.008, 0.0036, -0.006); face.receiveShadow = true; sheet.add(face);
    g.add(sheet);
    const env = new T.Group(), envTex = canvasTex(512, 256, (x, W, H) => { x.fillStyle = '#efe9da'; x.fillRect(0, 0, W, H); x.strokeStyle = '#cfc6b0'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 0); x.lineTo(W / 2, H * 0.58); x.lineTo(W, 0); x.stroke(); x.fillStyle = '#0f8a55'; x.fillRect(W - 86, 26, 56, 68); });
    env.add(at(box(0.22, 0.003, 0.11, mats.paper, 0.001), 0, 0.0015, 0)); const ef = new T.Mesh(new T.PlaneGeometry(0.22, 0.11), new T.MeshStandardMaterial({ map: envTex, roughness: 0.9 })); ef.rotation.x = -Math.PI / 2; ef.position.y = 0.0032; env.add(ef);
    env.position.set(0.25, 0, -0.14); env.rotation.y = -0.5; g.add(env);
    const pen = new T.Group(); const pb = cyl(0.0055, 0.0045, 0.13, mats.ink, 16); pb.rotation.z = Math.PI / 2; pen.add(pb, at(cyl(0.0058, 0.0058, 0.012, mats.brass, 16).rotateZ(Math.PI / 2), 0.03, 0, 0));
    pen.position.set(0.16, 0.007, 0.1); pen.rotation.y = 0.6; g.add(pen);
    updaters.push(() => { const p = easeOut(prog.contact ?? 0); sheet.position.y = p * 0.16; sheet.rotation.x = p * 0.95; sheet.position.z = -p * 0.06; });
    anchors.contact = V(DX + 0.5, DH + 0.1, 0.64); target('contact', 0.5, 0.08, 0.36, DX + 0.58, DH + 0.04, 0.6);
  }

  /* ---------- shared behaviour ---------- */
  const hover = new T.PointLight(0xffd9a0, 0, 1.4, 2); scene.add(hover);
  let hoverId = null, night = 0;
  return {
    targets, anchors, focusShots,
    setFocus(id, idx) { focusId = id; focusIdx = idx; },
    setNight(n) { night = n; },
    setHover(id) { hoverId = id; if (id) hover.position.copy(anchors[id]).add(V(0, 0.12, 0.35)); },
    update(dt, t, active) {
      for (const id of Object.keys(anchors)) {
        const goal = id === active ? 1 : (id === 'evidence' || id === 'systems') ? 1 : 0; // the chart and the model rest complete
        const from = prog[id] ?? goal;
        prog[id] = from + Math.sign(goal - from) * Math.min(Math.abs(goal - from), dt / (id === active ? 1.9 : 0.6));
      }
      hover.intensity += ((hoverId ? 1.1 : 0) - hover.intensity) * Math.min(1, dt * 8);
      const on = focusId === active && focusIdx >= 0;
      for (const id of Object.keys(fks)) fks[id].forEach((v, i, a) => { const goal = on && id === focusId && i === focusIdx ? 1 : 0; a[i] = v + Math.sign(goal - v) * Math.min(Math.abs(goal - v), dt / 0.7); });
      const sp = on && spotAt[focusId]?.[focusIdx];
      if (sp) spot.position.copy(sp);
      spot.intensity += ((sp ? 0.9 : 0) - spot.intensity) * Math.min(1, dt * 6);
      updaters.forEach((fn) => fn(dt, t, active, night));
      return true;
    },
    replay(id) { if (id in anchors) prog[id] = 0; },
    settle(active) {
      for (const id of Object.keys(anchors)) prog[id] = id === active || id === 'evidence' || id === 'systems' ? 1 : 0;
      const on = focusId === active && focusIdx >= 0, sp = on && spotAt[focusId]?.[focusIdx];
      for (const id of Object.keys(fks)) fks[id].forEach((v, i, a) => { a[i] = on && id === focusId && i === focusIdx ? 1 : 0; });
      if (sp) spot.position.copy(sp);
      spot.intensity = sp ? 0.9 : 0;
    },
  };
}
