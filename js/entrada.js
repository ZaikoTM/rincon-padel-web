/**
 * RINCÓN PÁDEL — entrada.js
 * La animación al abrir la app: un peloteo en una cancha de neón, el remate viene a la pantalla y enciende el logo.
 * Lo carga cabecera.js solo cuando hace falta. Cada cuadro depende únicamente del tiempo: si el aparato es lento, saltea cuadros pero no se atrasa.
 */
(function () {
  const e = document.querySelector(".entrada");
  const lienzo = e?.querySelector("canvas"), g = lienzo?.getContext("2d");
  if (!g) return;
  const logo = e.querySelector(".en-logo"), texto = e.querySelector("p");
  const V = "91,227,58", CLARO = "214,255,196";
  let W, H, f, camY, hor, cx, cy;
  const medir = () => {
    W = innerWidth; H = innerHeight;
    const d = Math.min(devicePixelRatio || 1, 1.5);
    lienzo.width = W * d; lienzo.height = H * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    cx = W / 2; cy = H / 2;
    f = Math.min(W * .74, H * 1.05); camY = W < H ? 7.5 : 4.4;
    hor = cy * 1.1 - (f * camY) / 13;
  };
  medir();
  addEventListener("resize", medir);

  // Metros de cancha a pantalla: x a los costados, y altura, z hacia el fondo. La cámara mira desde atrás.
  let camX = 0, camZ = -7;
  const P = (x, y, z) => { const k = f / Math.max(.25, z - camZ); return [cx + (x - camX) * k, hor + (camY - y) * k, k]; };
  const azar = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  const entre = (a, b, u) => a + (b - a) * u, tope = (u) => Math.max(0, Math.min(1, u));
  const suave = (u) => 1 - (1 - tope(u)) ** 3;

  // El punto, golpe por golpe: [segundo, x, y, z, comba hasta el próximo, qué pasa ahí]
  const PUNTO = [
    [.30, -2.4, 1.1, 2.4, 1.5, "cerca"], [.56, 1.6, .1, 15.4, .7, "pique"], [.69, 2.7, 1.5, 20, .15, "vidrio"], [.83, 2.2, 1.2, 17.6, 1.4, "lejos"],
    [1.07, -1.4, .1, 6.2, .6, "pique"], [1.18, -2.5, 1.2, 2.6, .5, "cerca"], [1.38, -.9, 1.5, 13, .3, "lejos"], [1.55, 1.7, 1.4, 4, .3, "cerca"],
    [1.71, 1.2, 1.6, 12.6, .3, "lejos"], [1.86, -.6, 1.3, 4.2, 2.6, "cerca"], [2.16, .2, 3.3, 12.4, 0, "remate"],
  ];
  const REMATE = 2.16, CHOQUE = 2.52, VUELO = CHOQUE - REMATE;
  const golpes = (l) => PUNTO.filter((p) => p[5] === l || (l === "lejos" && p[5] === "remate"));
  function pelota(t) {
    if (t < PUNTO[0][0]) { const p = PUNTO[0], u = tope(t / p[0]); return [p[1], p[2] + Math.sin(u * Math.PI) * 1.1, p[3]]; }
    for (let i = 0; i < PUNTO.length - 1; i++) {
      const a = PUNTO[i], b = PUNTO[i + 1];
      if (t < b[0]) { const u = (t - a[0]) / (b[0] - a[0]); return [entre(a[1], b[1], u), entre(a[2], b[2], u) + a[4] * 4 * u * (1 - u), entre(a[3], b[3], u)]; }
    }
    // Directo a la cámara. La distancia baja en proporción, así se la ve crecer todo el camino y no de golpe al final.
    const u = tope((t - REMATE) / VUELO), r = PUNTO.at(-1), d0 = r[3] - camZ, d = d0 * (.42 / d0) ** u, [sx, sy] = P(r[1], r[2], r[3]), v = u * u;
    return [camX + ((entre(sx, cx, v) - cx) * d) / f, camY - ((entre(sy, cy, v) - hor) * d) / f, camZ + d];
  }

  /** Línea de neón: un halo ancho y suave, y encima el trazo. Sin sombras, que en una tablet frenan. */
  function neon(puntos, a = 1, ancho = 2, color = V) {
    if (a <= .01) return;
    g.beginPath();
    puntos.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    for (const [w, b] of [[ancho * 5, .1], [ancho * 2.4, .22], [ancho, 1]]) { g.lineWidth = w; g.strokeStyle = `rgba(${color},${a * b})`; g.stroke(); }
  }
  const halo = (x, y, r, a, color = V) => { const d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, `rgba(${color},${a})`); d.addColorStop(1, `rgba(${color},0)`); g.fillStyle = d; g.fillRect(x - r, y - r, r * 2, r * 2); };

  function cancha(t, a) {
    const ver = (n, dura = .3) => suave((t - n) / dura); // se va encendiendo de adelante hacia atrás
    const linea = (p, q, n, al = 1, w = 2) => { const u = ver(n); if (u) neon([P(...p), P(...p.map((v, i) => entre(v, q[i], u)))], a * al, w); };
    linea([-5, 0, 0], [5, 0, 0], 0); linea([-5, 0, 0], [-5, 0, 20], .04); linea([5, 0, 0], [5, 0, 20], .04); linea([-5, 0, 20], [5, 0, 20], .2);
    linea([-5, 0, 3], [5, 0, 3], .08, .7); linea([-5, 0, 17], [5, 0, 17], .2, .7); linea([0, 0, 3], [0, 0, 17], .12, .7);
    for (const x of [-5, 5]) for (const z of [12, 14, 16, 18, 20]) linea([x, 0, z], [x, 3, z], .16 + z / 160, .5, 1.4);
    for (const x of [-5, 5]) linea([x, 3, 12], [x, 3, 20], .26, .6, 1.4);
    for (const x of [-3, -1, 1, 3]) linea([x, 0, 20], [x, 3, 20], .28, .4, 1.2);
    linea([-5, 3, 20], [5, 3, 20], .28, .8, 1.6);
    const u = ver(.12); // la red
    for (let i = -10; i <= 10; i++) neon([P(i / 2, 0, 10), P(i / 2, .9 * u, 10)], a * .16, 1);
    for (const y of [.3, .6]) neon([P(-5, y * u, 10), P(5, y * u, 10)], a * .16, 1);
    neon([P(-5, .9 * u, 10), P(5, .9 * u, 10)], a * u, 2.6, CLARO);
  }

  function paleta(lado, t, a) {
    const g_ = golpes(lado), z0 = lado === "cerca" ? 2 : 17;
    let i = g_.findIndex((p) => p[0] + .07 > t);
    if (i < 0) i = g_.length - 1;
    const b = g_[i], pre = g_[i - 1] || [0, b[1] * .3, 1, z0], u = suave((t - pre[0] - .07) / Math.max(.12, b[0] - pre[0] - .12));
    const x = entre(pre[1], b[1], u), y = entre(pre[2], b[2], u), z = entre(pre[3], b[3], u) + (lado === "cerca" ? -.35 : .35);
    const s = (t - b[0]) / .1, giro = (s < -1.6 ? -.5 : s < 0 ? entre(-.5, -1.1, tope((s + 1.6) / 1.1)) : entre(-1.1, .9, suave(s))) * (b[1] < 0 ? 1 : -1);
    const [px, py, k] = P(x, y, z), r = k * (lado === "cerca" ? .46 : .8);
    g.save(); g.translate(px, py + r * 1.5); g.rotate(giro * .75); g.translate(0, -r * 1.5);
    const forma = () => { g.beginPath(); g.ellipse(0, 0, r, r * 1.18, 0, 0, 7); g.moveTo(-r * .3, r * 1.12); g.lineTo(0, r * 1.62); g.lineTo(r * .3, r * 1.12); g.moveTo(0, r * 1.62); g.lineTo(0, r * 2.5); };
    g.fillStyle = `rgba(10,24,8,${a * .75})`; g.beginPath(); g.ellipse(0, 0, r, r * 1.18, 0, 0, 7); g.fill();
    forma();
    const w = Math.max(1.6, k * .035);
    for (const [m, b2] of [[4.5, .13], [2.2, .25], [1, 1]]) { g.lineWidth = w * m; g.strokeStyle = `rgba(${V},${a * b2})`; g.stroke(); }
    g.fillStyle = `rgba(${CLARO},${a * .8})`;
    for (let ix = -1; ix < 2; ix++) for (let iy = -2; iy < 2; iy++) { g.beginPath(); g.arc(ix * r * .38, (iy + .4) * r * .4, r * .065, 0, 7); g.fill(); }
    g.restore();
  }

  function chispas(x, y, t, n, fuerza, semilla, dura) {
    if (t < 0 || t > dura) return;
    const u = t / dura;
    for (let i = 0; i < n; i++) {
      const an = azar(semilla + i) * 6.283, v = fuerza * (.35 + azar(semilla + i * 3.7) * .9), d = (q) => v * (1 - (1 - q) ** 2.4), c = Math.cos(an), s = Math.sin(an);
      const cae = (q) => fuerza * .45 * q * q, q0 = Math.max(0, u - .07);
      g.beginPath(); g.moveTo(x + c * d(q0), y + s * d(q0) + cae(q0)); g.lineTo(x + c * d(u), y + s * d(u) + cae(u));
      g.lineWidth = (1 - u) * (1.2 + azar(semilla + i * 9.1) * 3); g.strokeStyle = `rgba(${i % 3 ? V : CLARO},${1 - u})`; g.stroke();
    }
  }

  function impactos(t, a) {
    PUNTO.forEach(([n, x, y, z, , que], i) => {
      const d = t - n;
      if (d < 0 || d > .42 || (que === "remate" && d > .2)) return;
      const [px, py, k] = P(x, y, z), u = d / .42;
      if (que === "pique") { g.beginPath(); g.ellipse(px, py, k * .9 * suave(u), k * .3 * suave(u), 0, 0, 7); g.lineWidth = 3 * (1 - u); g.strokeStyle = `rgba(${CLARO},${a * (1 - u)})`; g.stroke(); return; }
      if (que === "vidrio") { // se ilumina el paño y le corre una onda
        const c = [P(1, 0, 20), P(5, 0, 20), P(5, 3, 20), P(1, 3, 20)];
        g.save(); g.beginPath(); c.forEach((p, j) => (j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = `rgba(${V},${a * .38 * (1 - u)})`; g.fill(); g.clip();
        for (const m of [1, .6]) { g.beginPath(); g.arc(px, py, k * 3 * suave(u) * m, 0, 7); g.lineWidth = 2.5; g.strokeStyle = `rgba(${CLARO},${a * (1 - u)})`; g.stroke(); }
        g.restore();
      }
      const fuerte = que === "remate" ? 1.8 : 1;
      if (d < .16) halo(px, py, Math.max(34, k * 1.5) * fuerte * (1 + d * 3), a * .75 * (1 - d / .16), CLARO);
      chispas(px, py, d, que === "remate" ? 26 : 12, Math.max(44, k * 1.5) * fuerte, i * 31 + 5, .4);
    });
  }

  function dibujarPelota(t, a) {
    const [x, y, z] = pelota(t), r3 = .17, [px, py, k] = P(x, y, z), r = Math.max(4.5, k * r3);
    if (t < CHOQUE - .1) { const [sx, sy, sk] = P(x, 0, z), al = tope(1 - y / 5); g.beginPath(); g.ellipse(sx, sy, sk * .28, sk * .09, 0, 0, 7); g.fillStyle = `rgba(${V},${a * .3 * al})`; g.fill(); }
    let ant = null; // estela: se afina y se apaga hacia atrás
    for (let i = 13; i >= 0; i--) {
      const q = P(...pelota(Math.max(0, t - i * .011))), m = 1 - i / 14;
      if (ant) { g.beginPath(); g.moveTo(ant[0], ant[1]); g.lineTo(q[0], q[1]); g.lineWidth = Math.max(4.5, q[2] * r3) * 1.7 * m; g.strokeStyle = `rgba(${V},${a * .5 * m * m})`; g.stroke(); }
      ant = q;
    }
    halo(px, py, r * 3.6, a * .55);
    const d = g.createRadialGradient(px - r * .35, py - r * .4, r * .1, px, py, r);
    d.addColorStop(0, "#f6fff0"); d.addColorStop(.5, "#a4ff83"); d.addColorStop(1, "#3fb823");
    g.globalAlpha = a; g.fillStyle = d; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill();
    if (r > 9) { g.save(); g.translate(px, py); g.rotate(t * 9); g.strokeStyle = "rgba(255,255,255,.95)"; g.lineWidth = r * .09; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * r * 1.15, 0, r * .85, s < 0 ? -.92 : 2.22, s < 0 ? .92 : 4.06); g.stroke(); } g.restore(); }
    g.globalAlpha = 1;
  }

  function encender(t) {
    const d = t - CHOQUE, R = logo.offsetWidth / 2 || 120, lado = Math.max(W, H);
    if (d < 0) { logo.style.opacity = 0; texto.style.opacity = 0; return; }
    if (d < .3) { g.fillStyle = `rgba(${V},${.3 * (1 - d / .3) ** 2})`; g.fillRect(0, 0, W, H); halo(cx, cy, lado * (.35 + d), .95 * (1 - d / .3), CLARO); }
    halo(cx, cy, R * 3, .34 * tope(d / .3));
    [[0, .7, 5], [.07, .8, 3], [.16, .9, 2]].forEach(([n, dura, w]) => { const u = (d - n) / dura; if (u > 0 && u < 1) { g.beginPath(); g.arc(cx, cy, R * .6 + lado * .62 * suave(u), 0, 7); g.lineWidth = w * (1 - u) * 2; g.strokeStyle = `rgba(${V},${(1 - u) * .9})`; g.stroke(); } });
    chispas(cx, cy, d, 90, Math.min(W, H) * .62, 400, 1.05);
    // Cartel de neón: el tubo se dibuja, parpadea y queda prendido
    const titila = d < .16 ? .25 : d < .21 ? 1 : d < .27 ? .2 : d < .33 ? .95 : d < .38 ? .4 : 1, u = suave(d / .34);
    for (const s of [0, Math.PI]) { g.beginPath(); g.arc(cx, cy, R * 1.09, -1.57 + s, -1.57 + s + Math.PI * u); for (const [w, b] of [[22, .1], [11, .22], [4, 1]]) { g.lineWidth = w; g.strokeStyle = `rgba(${b === 1 ? CLARO : V},${b * titila})`; g.stroke(); } }
    const s = 1 + .22 * Math.exp(-d * 7) * Math.cos(d * 17);
    logo.style.opacity = d < .1 ? 0 : titila; logo.style.transform = `scale(${s})`;
    const v = suave((d - .42) / .3); texto.style.opacity = v; texto.style.transform = `translateY(${(1 - v) * 12}px)`;
  }

  function cuadro(t) {
    g.setTransform(lienzo.width / W, 0, 0, lienzo.height / H, 0, 0);
    g.clearRect(0, 0, W, H);
    g.lineCap = g.lineJoin = "round";
    const mov = suave(t / CHOQUE); // la cámara entra de costado y se acerca
    camX = entre(-2.6, 0, mov) + (t < CHOQUE ? pelota(t)[0] * .12 * (1 - tope((t - REMATE) * 6)) : 0); camZ = entre(-9.5, -6.6, mov);
    let tiembla = 0;
    for (const p of PUNTO) { const d = t - p[0]; if (p[5] !== "pique" && d > 0 && d < .16) tiembla += (p[5] === "remate" ? 9 : 3.5) * (1 - d / .16); }
    if (t > CHOQUE && t < CHOQUE + .3) tiembla += 14 * (1 - (t - CHOQUE) / .3);
    g.translate(Math.sin(t * 95) * tiembla, Math.cos(t * 83) * tiembla);
    const a = t < CHOQUE ? 1 : 1 - tope((t - CHOQUE) / .12);
    if (a > 0) {
      const b = pelota(t), [hx, hy] = P(b[0], b[1], b[2]);
      halo(hx, hy, Math.min(W, H) * .5, a * .13);
      cancha(t, a * (t > REMATE ? 1 - .5 * tope((t - REMATE) / VUELO) : 1));
      const orden = () => paleta("lejos", t, a * tope((t - .1) / .2));
      orden(); if (b[2] > 3) dibujarPelota(t, a); impactos(t, a); paleta("cerca", t, a * tope((t - .05) / .2) * (1 - tope((t - 2.02) / .14)));
      if (b[2] <= 3) dibujarPelota(t, a);
      if (t > REMATE) for (let i = 0; i < 26; i++) { const an = azar(i + 70) * 6.283, u = (t - REMATE) / VUELO, r0 = Math.min(W, H) * (.25 + azar(i) * .3 + u * .5); g.beginPath(); g.moveTo(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0); g.lineTo(cx + Math.cos(an) * r0 * 1.35, cy + Math.sin(an) * r0 * 1.35); g.lineWidth = 2; g.strokeStyle = `rgba(${V},${u * .55 * a})`; g.stroke(); }
    }
    g.setTransform(lienzo.width / W, 0, 0, lienzo.height / H, 0, 0);
    encender(t);
  }

  let inicio = 0;
  e.cuadro = cuadro;
  const paso = (ahora) => { if (!e.isConnected || e.quieta) return removeEventListener("resize", medir); inicio ||= ahora; cuadro((ahora - inicio) / 1000); requestAnimationFrame(paso); };
  e.classList.add("entrada--viva");
  cuadro(0);
  requestAnimationFrame(paso);
  e.dispatchEvent(new Event("viva"));
})();
