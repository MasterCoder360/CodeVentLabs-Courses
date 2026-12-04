/* ============================================================
   CodeVent City — a small futuristic city in three.js

   Everything is generated in code: no models, no textures on disk.
   The layout is a ring of tower blocks around a central plaza, and
   in the middle stands the CodeVent Labs headquarters — a stepped
   tower with a huge LED sign band near its crown.

   The only dependency is three.js itself, loaded from a pinned
   jsDelivr build through the import map in city.html; every texture
   and model here is generated in code at start-up.

   Interaction
   -----------
   * drag to orbit, wheel / pinch to zoom
   * click the HQ sign to open the HQ card
   * buttons: fly back to the hero view, stop the slow spin, and
     switch the city between night and dusk

   Performance
   -----------
   Buildings are drawn as three InstancedMeshes (one draw call per
   height band) and the cars as one more, so the whole skyline costs
   a handful of draw calls. Nothing casts shadows; the neon look is
   carried by emissive materials and additive glows.
   ============================================================ */

import * as THREE from 'three';

const BRAND = 0x58cc02;
const CYAN = 0x1cb0f6;
const AMBER = 0xffc800;
const PURPLE = 0xce82ff;

const MOODS = {
    night: {
        bg: 0x04090d,
        fog: 0x061118,
        fogDensity: 0.0006,
        skyTop: 0x071a2b,
        skyHorizon: 0x0d2b33,
        skyBottom: 0x02060a,
        hemiSky: 0x2a4d6e,
        hemiGround: 0x08141c,
        hemiIntensity: 0.95,
        sunColor: 0xa8dcff,
        sunIntensity: 1.15,
        exposure: 1.0,
        stars: 0.9,
        glow: 1.0
    },
    dusk: {
        bg: 0x1a1020,
        fog: 0x2b1a26,
        fogDensity: 0.00075,
        skyTop: 0x201744,
        skyHorizon: 0xc9644c,
        skyBottom: 0x140c16,
        hemiSky: 0xffb98c,
        hemiGround: 0x2a1622,
        hemiIntensity: 1.15,
        sunColor: 0xffc094,
        sunIntensity: 2.1,
        exposure: 1.0,
        stars: 0.1,
        glow: 0.72
    }
};

const stage = document.getElementById('stage');
const loader = document.getElementById('loader');
const fallback = document.getElementById('fallback');
const card = document.getElementById('hqCard');

/* Seeded pseudo-random, so the skyline is the same every visit
   (a city that reshuffles on reload looks like a bug). */
let seed = 20231207;
function rnd() {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
}
function between(a, b) {
    return a + (b - a) * rnd();
}

/* ---------- canvas textures ---------- */

function canvas2d(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return { canvas, ctx: canvas.getContext('2d') };
}

function finishTexture(canvas, repeat) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    if (repeat) {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeat[0], repeat[1]);
    }
    return tex;
}

/* Two textures from one layout: a dark facade with dim glass, and a
   pure-black map where only the lit windows are bright. The second
   one drives emissiveMap, so windows glow without lighting the wall. */
function buildingTextures(cols, rows) {
    const W = 256, H = 512;
    const facade = canvas2d(W, H);
    const lit = canvas2d(W, H);
    const f = facade.ctx;
    const l = lit.ctx;

    const wall = f.createLinearGradient(0, 0, W, H);
    wall.addColorStop(0, '#101c26');
    wall.addColorStop(0.5, '#0a141c');
    wall.addColorStop(1, '#0c1822');
    f.fillStyle = wall;
    f.fillRect(0, 0, W, H);

    l.fillStyle = '#000000';
    l.fillRect(0, 0, W, H);

    const cw = W / cols;
    const ch = H / rows;

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const x = i * cw + cw * 0.18;
            const y = j * ch + ch * 0.2;
            const w = cw * 0.64;
            const h = ch * 0.5;
            const roll = rnd();
            const on = roll > 0.34;

            f.fillStyle = on ? 'rgba(150, 220, 235, 0.62)' : 'rgba(24, 44, 56, 0.9)';
            f.fillRect(x, y, w, h);

            if (on) {
                const colour = roll > 0.86 ? '#ffd9a0'
                    : roll > 0.7 ? '#9ff0ff'
                    : roll > 0.52 ? '#c9ffb0'
                    : '#e8fbff';
                l.globalAlpha = 0.35 + rnd() * 0.65;
                l.fillStyle = colour;
                l.fillRect(x, y, w, h);
                l.globalAlpha = 1;
            }
        }
    }

    /* A soft floor line every few rows reads as balconies. */
    f.strokeStyle = 'rgba(120, 200, 225, 0.10)';
    f.lineWidth = 1;
    for (let j = 0; j < rows; j++) {
        f.beginPath();
        f.moveTo(0, j * ch);
        f.lineTo(W, j * ch);
        f.stroke();
    }

    return {
        map: finishTexture(facade.canvas),
        emissiveMap: finishTexture(lit.canvas)
    };
}

/* The headquarters sign: dark LED panel, brand-green frame and the
   lettering drawn straight into the canvas. */
function signTexture() {
    const W = 1536, H = 440;
    const { canvas, ctx: g } = canvas2d(W, H);

    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#07160f');
    bg.addColorStop(0.55, '#03100a');
    bg.addColorStop(1, '#061a11');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    /* scanlines + a faint glow behind the text */
    g.globalAlpha = 0.07;
    g.fillStyle = '#7dffb0';
    for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
    g.globalAlpha = 1;

    const halo = g.createRadialGradient(W / 2, H * 0.46, 20, W / 2, H * 0.5, W * 0.62);
    halo.addColorStop(0, 'rgba(88, 204, 2, 0.34)');
    halo.addColorStop(1, 'rgba(88, 204, 2, 0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, W, H);

    g.textAlign = 'center';
    g.textBaseline = 'middle';

    g.shadowColor = '#58cc02';
    g.shadowBlur = 34;
    g.fillStyle = '#eaffd8';
    g.font = '800 132px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
    if ('letterSpacing' in g) g.letterSpacing = '10px';
    g.fillText('CODEVENT LABS', W / 2, H * 0.4);

    g.shadowColor = '#1cb0f6';
    g.shadowBlur = 26;
    g.fillStyle = '#a9ecff';
    g.font = '700 82px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
    if ('letterSpacing' in g) g.letterSpacing = '18px';
    g.fillText('HEADQUARTERS', W / 2, H * 0.68);

    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(88, 204, 2, 0.55)';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(W * 0.16, H * 0.535);
    g.lineTo(W * 0.84, H * 0.535);
    g.stroke();

    /* corner ticks, the sort of detail a big LED board has */
    g.strokeStyle = 'rgba(88, 204, 2, 0.8)';
    g.lineWidth = 10;
    const t = 44;
    [[26, 26, 1, 1], [W - 26, 26, -1, 1], [26, H - 26, 1, -1], [W - 26, H - 26, -1, -1]]
        .forEach(([x, y, sx, sy]) => {
            g.beginPath();
            g.moveTo(x + sx * t, y);
            g.lineTo(x, y);
            g.lineTo(x, y + sy * t);
            g.stroke();
        });

    return finishTexture(canvas);
}

/* Asphalt with lit lane markings, tiled under the city. */
function groundTexture() {
    const S = 512;
    const { canvas, ctx: g } = canvas2d(S, S);

    g.fillStyle = '#070f14';
    g.fillRect(0, 0, S, S);

    /* city blocks: slightly lighter pads in the four corners */
    const pad = 148;
    const padGrad = g.createLinearGradient(0, 0, 0, S);
    padGrad.addColorStop(0, '#0d1c26');
    padGrad.addColorStop(1, '#0a1520');
    g.fillStyle = padGrad;
    g.fillRect(0, 0, pad, pad);
    g.fillRect(S - pad, 0, pad, pad);
    g.fillRect(0, S - pad, pad, pad);
    g.fillRect(S - pad, S - pad, pad, pad);

    /* the crossing roads through the middle of the tile */
    g.fillStyle = '#060c11';
    g.fillRect(0, S / 2 - 46, S, 92);
    g.fillRect(S / 2 - 46, 0, 92, S);

    g.strokeStyle = 'rgba(80, 210, 255, 0.55)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, S / 2 - 46); g.lineTo(S, S / 2 - 46);
    g.moveTo(0, S / 2 + 46); g.lineTo(S, S / 2 + 46);
    g.moveTo(S / 2 - 46, 0); g.lineTo(S / 2 - 46, S);
    g.moveTo(S / 2 + 46, 0); g.lineTo(S / 2 + 46, S);
    g.stroke();

    g.setLineDash([26, 26]);
    g.strokeStyle = 'rgba(255, 205, 90, 0.5)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, S / 2); g.lineTo(S, S / 2);
    g.moveTo(S / 2, 0); g.lineTo(S / 2, S);
    g.stroke();
    g.setLineDash([]);

    return finishTexture(canvas, [11, 11]);
}

function glowTexture() {
    const S = 128;
    const { canvas, ctx: g } = canvas2d(S, S);
    const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.12)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/* ---------- scene ---------- */

let renderer;
try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (err) {
    fallback.hidden = false;
    loader.classList.add('done');
    throw err;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = MOODS.night.exposure;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(MOODS.night.bg);
scene.fog = new THREE.FogExp2(MOODS.night.fog, MOODS.night.fogDensity);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 1, 3000);

const clock = new THREE.Clock();
const GLOW = glowTexture();

/* sky dome — a vertical gradient, drawn without lighting or fog */
const skyUniforms = {
    topColor: { value: new THREE.Color(MOODS.night.skyTop) },
    horizonColor: { value: new THREE.Color(MOODS.night.skyHorizon) },
    bottomColor: { value: new THREE.Color(MOODS.night.skyBottom) }
};
const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1400, 32, 20),
    new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        vertexShader: `
            varying float vY;
            void main() {
                vY = normalize(position).y;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform vec3 topColor;
            uniform vec3 horizonColor;
            uniform vec3 bottomColor;
            varying float vY;
            void main() {
                /* a narrow glow sitting on the horizon, fading up into
                   the sky colour and down into the ground haze */
                vec3 c = mix(horizonColor, topColor, smoothstep(0.0, 0.26, vY));
                c = mix(bottomColor, c, smoothstep(-0.16, 0.0, vY));
                gl_FragColor = vec4(c, 1.0);
            }
        `
    })
);
scene.add(sky);

/* stars, only above the horizon */
const starCount = 1400;
const starPos = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
    const theta = rnd() * Math.PI * 2;
    const phi = Math.acos(between(0.02, 1));
    const r = 1200;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const starMat = new THREE.PointsMaterial({
    color: 0xdbeeff,
    size: 2.2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    fog: false,
    toneMapped: false
});
const stars = new THREE.Points(starGeo, starMat);
scene.add(stars);

/* ---------- lights ---------- */

const hemi = new THREE.HemisphereLight(MOODS.night.hemiSky, MOODS.night.hemiGround, MOODS.night.hemiIntensity);
scene.add(hemi);

const sun = new THREE.DirectionalLight(MOODS.night.sunColor, MOODS.night.sunIntensity);
sun.position.set(-180, 260, 140);
scene.add(sun);

const ambient = new THREE.AmbientLight(0x223344, 0.35);
scene.add(ambient);

const crownLight = new THREE.PointLight(BRAND, 4200, 420, 2);
crownLight.position.set(0, 150, 0);
scene.add(crownLight);

/* ---------- ground ---------- */

const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1250, 1250),
    new THREE.MeshStandardMaterial({
        map: groundTexture(),
        color: 0xbfd6e2,
        roughness: 0.82,
        metalness: 0.25,
        emissive: 0x0a1a22,
        emissiveIntensity: 0.9
    })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

/* the plaza the tower stands on */
const plaza = new THREE.Mesh(
    new THREE.CircleGeometry(150, 128),
    new THREE.MeshStandardMaterial({ color: 0x13272f, roughness: 0.55, metalness: 0.45 })
);
plaza.rotation.x = -Math.PI / 2;
plaza.position.y = 0.02;
scene.add(plaza);

function glowRing(radius, thickness, colour, opacity, y) {
    const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius, radius + thickness, 128),
        new THREE.MeshBasicMaterial({
            color: colour,
            transparent: true,
            opacity,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false,
            fog: false
        })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = y;
    return ring;
}

scene.add(glowRing(154, 1.8, CYAN, 0.7, 0.12));
scene.add(glowRing(215, 1.2, BRAND, 0.45, 0.1));
scene.add(glowRing(290, 1, CYAN, 0.3, 0.1));
scene.add(glowRing(370, 0.9, PURPLE, 0.22, 0.1));

/* radial avenues from the plaza out into the blocks */
for (let i = 0; i < 4; i++) {
    const avenue = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 980),
        new THREE.MeshBasicMaterial({
            color: 0x9fe9ff, transparent: true, opacity: 0.1,
            blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
        })
    );
    avenue.rotation.x = -Math.PI / 2;
    avenue.rotation.z = (i * Math.PI) / 4;
    avenue.position.y = 0.1;
    scene.add(avenue);
}

/* ---------- the skyline ---------- */

const BUCKETS = {
    low: { items: [], cols: 5, rows: 4 },
    mid: { items: [], cols: 5, rows: 9 },
    tall: { items: [], cols: 6, rows: 16 }
};

const SPACING = 44;

/* Every footprint is also kept flat, for walking into things. The
   boxes are only rotated by a few degrees, so their axis-aligned
   bounds are close enough for collision. */
const COLLIDERS = [];

function addBuilding(x, z, w, d, h, rot) {
    const key = h < 22 ? 'low' : h < 52 ? 'mid' : 'tall';
    BUCKETS[key].items.push({ x, z, w, d, h, rot });

    const c = Math.abs(Math.cos(rot));
    const s = Math.abs(Math.sin(rot));
    COLLIDERS.push({ x, z, hw: (w * c + d * s) / 2, hd: (w * s + d * c) / 2 });
}

for (let gx = -6; gx <= 6; gx++) {
    for (let gz = -6; gz <= 6; gz++) {
        /* leave the middle of the map free: the plaza and the tower's
           enormous footprint take up a three-block square */
        if (Math.abs(gx) <= 3 && Math.abs(gz) <= 3) continue;

        /* a grand avenue runs from the plaza out of the city, so the
           tower is visible from the street the player starts on */
        if (gx === 0 && Math.abs(gz) >= 4) continue;

        const bx = gx * SPACING;
        const bz = gz * SPACING;
        const dist = Math.hypot(bx, bz);
        const closeness = Math.exp(-dist / 105);

        const count = rnd() > 0.45 ? 2 : 1;
        for (let n = 0; n < count; n++) {
            const w = between(10, 24);
            const d = between(10, 24);
            const h = between(11, 26) + closeness * between(20, 92) + between(0, 16);
            const ox = count === 1 ? between(-8, 8) : (n === 0 ? -11 : 11) + between(-4, 4);
            const oz = count === 1 ? between(-8, 8) : between(-9, 9);
            addBuilding(bx + ox, bz + oz, w, d, h, between(-0.16, 0.16));
        }
    }
}

/* a dark outer ring of silhouettes, half-lost in the fog */
for (let i = 0; i < 46; i++) {
    const angle = (i / 46) * Math.PI * 2 + between(-0.04, 0.04);
    const radius = between(300, 500);
    const ox = Math.sin(angle) * radius;
    const oz = Math.cos(angle) * radius;
    /* keep the avenue open all the way to the edge of the map */
    if (Math.abs(ox) < 42 && oz > 180) continue;

    addBuilding(
        ox,
        oz,
        between(14, 26),
        between(14, 26),
        between(22, 88),
        between(0, Math.PI)
    );
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
BOX.translate(0, 0.5, 0);

const dummy = new THREE.Object3D();

Object.values(BUCKETS).forEach((bucket) => {
    if (!bucket.items.length) return;
    const tex = buildingTextures(bucket.cols, bucket.rows);
    const material = new THREE.MeshStandardMaterial({
        map: tex.map,
        emissiveMap: tex.emissiveMap,
        emissive: 0xffffff,
        emissiveIntensity: 1.12,
        roughness: 0.55,
        metalness: 0.55,
        color: 0xa9c4d2
    });
    const mesh = new THREE.InstancedMesh(BOX, material, bucket.items.length);
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);

    bucket.items.forEach((b, i) => {
        dummy.position.set(b.x, 0, b.z);
        dummy.rotation.set(0, b.rot, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
});

/* ---------- the headquarters ---------- */

const hq = new THREE.Group();
scene.add(hq);

const shell = new THREE.MeshStandardMaterial({
    color: 0x1b3542,
    roughness: 0.45,
    metalness: 0.55,
    emissive: 0x0a2029,
    emissiveIntensity: 0.4
});

/* the shaft wears a lit facade, so a tower this tall reads as a
   building and not as a black slab against the night sky */
const towerTex = buildingTextures(6, 16);
[towerTex.map, towerTex.emissiveMap].forEach((texture) => {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(5, 2);
});

const shaft = new THREE.MeshStandardMaterial({
    color: 0x2a4a58,
    map: towerTex.map,
    emissiveMap: towerTex.emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 1.05,
    roughness: 0.5,
    metalness: 0.55
});
const trim = new THREE.MeshBasicMaterial({ color: BRAND, toneMapped: false, fog: false });
const trimCyan = new THREE.MeshBasicMaterial({ color: CYAN, toneMapped: false, fog: false });

/* stepped core, bottom to top */
const STEPS = [
    { y: 0, h: 9, rBottom: 30, rTop: 27 },
    { y: 9, h: 33, rBottom: 27, rTop: 22.5 },
    { y: 42, h: 36, rBottom: 22.5, rTop: 18 },
    { y: 78, h: 46, rBottom: 18, rTop: 15.5 },
    { y: 124, h: 26, rBottom: 15.5, rTop: 14 }
];

STEPS.forEach((step, i) => {
    const geo = new THREE.CylinderGeometry(step.rTop, step.rBottom, step.h, 44, 1, true);
    const mesh = new THREE.Mesh(geo, shaft);
    mesh.position.y = step.y + step.h / 2;
    hq.add(mesh);

    /* each section wears a lit collar at its base and its top */
    const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(step.rBottom + 0.35, step.rBottom + 0.35, 1.1, 40, 1, true),
        i % 2 ? trimCyan : trim
    );
    collar.position.y = step.y + 0.55;
    hq.add(collar);

    const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(step.rTop + 0.2, step.rTop + 0.2, 0.9, 40, 1, true),
        i % 2 ? trim : trimCyan
    );
    cap.position.y = step.y + step.h - 0.45;
    hq.add(cap);

    /* a band of windows wrapped around every section */
    const bands = Math.max(2, Math.round(step.h / 6));
    for (let b = 0; b < bands; b++) {
        const y = step.y + 3.4 + (b * (step.h - 6)) / Math.max(1, bands - 1);
        const t = (y - step.y) / step.h;
        const r = step.rBottom + (step.rTop - step.rBottom) * t + 0.12;
        const band = new THREE.Mesh(
            new THREE.CylinderGeometry(r, r, 0.55, 40, 1, true),
            new THREE.MeshBasicMaterial({
                color: b % 3 === 0 ? 0xd8fff2 : 0x8fe6ff,
                transparent: true,
                opacity: b % 3 === 0 ? 0.6 : 0.34,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                toneMapped: false,
                fog: false,
                side: THREE.DoubleSide
            })
        );
        band.position.y = y;
        hq.add(band);
    }
});

/* vertical light ribs around the podium, so the wall the player
   stands next to is not a blank slab */
for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 8.6, 0.45),
        i % 4 === 0 ? trim : trimCyan
    );
    rib.position.set(Math.sin(angle) * 29.6, 4.6, Math.cos(angle) * 29.6);
    hq.add(rib);
}

/* crown: a flared cap, the ring above it, then the spire */
const crown = new THREE.Mesh(new THREE.CylinderGeometry(9, 14, 22, 40), shell);
crown.position.y = 161;
hq.add(crown);

const crownRing = new THREE.Mesh(new THREE.TorusGeometry(13.5, 0.55, 10, 64), trim);
crownRing.rotation.x = Math.PI / 2;
crownRing.position.y = 172;
hq.add(crownRing);

const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 2.4, 34, 16), shell);
spire.position.y = 189;
hq.add(spire);

const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xff5d5d, toneMapped: false, fog: false })
);
beacon.position.y = 207;
hq.add(beacon);

const beaconGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW, color: 0xff5d5d, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false
}));
beaconGlow.scale.set(14, 14, 1);
beaconGlow.position.y = 207;
hq.add(beaconGlow);

/* a lit ring right at the tower's feet */
const baseRing = glowRing(30.5, 2.2, BRAND, 0.85, 0.7);
scene.add(baseRing);

/* four entrance pylons around the base */
for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const pylon = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 12, 1.2),
        new THREE.MeshBasicMaterial({ color: 0xc9ffd6, toneMapped: false, fog: false })
    );
    pylon.position.set(Math.sin(angle) * 33, 6, Math.cos(angle) * 33);
    hq.add(pylon);
}

/* rotating halo rings around the shaft */
const halos = [];
[70, 104, 138].forEach((y, i) => {
    const halo = new THREE.Mesh(
        new THREE.TorusGeometry(21 - i * 1.5, 0.28, 8, 96),
        new THREE.MeshBasicMaterial({
            color: i % 2 ? PURPLE : CYAN, transparent: true, opacity: 0.55,
            blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false
        })
    );
    halo.rotation.x = Math.PI / 2;
    halo.rotation.z = i * 0.4;
    halo.position.y = y;
    hq.add(halo);
    halos.push(halo);
});

/* ---------- the sign ---------- */

/* The sign: one huge LED board on each of the tower's four faces.
   The mount radius equals the board's half-width, so neighbouring
   boards meet exactly at their corners — no board can ever cover
   another board's lettering — and each one only draws its outward
   face, so the words are never seen mirrored. */
const SIGN_Y = 99;
const SIGN_W = 52;
const SIGN_H = 15;
const SIGN_R = 26;

const signTex = signTexture();
const signMaterial = new THREE.MeshBasicMaterial({
    map: signTex,
    transparent: true,
    toneMapped: false,
    fog: false,
    side: THREE.FrontSide
});
const signPlanes = [];

for (let i = 0; i < 4; i++) {
    const face = new THREE.Group();
    face.rotation.y = (i * Math.PI) / 2;
    hq.add(face);

    const panel = new THREE.Mesh(new THREE.PlaneGeometry(SIGN_W, SIGN_H), signMaterial);
    panel.position.set(0, SIGN_Y, SIGN_R);
    face.add(panel);
    signPlanes.push(panel);

    /* frame */
    const frameMat = new THREE.MeshBasicMaterial({
        color: i % 2 ? CYAN : BRAND,
        toneMapped: false,
        fog: false
    });
    const horizontal = new THREE.BoxGeometry(SIGN_W + 2, 0.7, 1);
    const vertical = new THREE.BoxGeometry(0.7, SIGN_H + 2, 1);

    [SIGN_H / 2 + 0.5, -SIGN_H / 2 - 0.5].forEach((dy) => {
        const bar = new THREE.Mesh(horizontal, frameMat);
        bar.position.set(0, SIGN_Y + dy, SIGN_R);
        face.add(bar);
    });
    [SIGN_W / 2 + 0.5, -SIGN_W / 2 - 0.5].forEach((dx) => {
        const bar = new THREE.Mesh(vertical, frameMat);
        bar.position.set(dx, SIGN_Y, SIGN_R);
        face.add(bar);
    });

    /* gantry struts from the shaft out to the board */
    [-SIGN_W * 0.34, SIGN_W * 0.34].forEach((dx) => {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(1, 1, SIGN_R - 14), shell);
        strut.position.set(dx, SIGN_Y - SIGN_H / 2 - 3, (SIGN_R + 14) / 2);
        face.add(strut);
    });

    /* a corner post where this board meets the next */
    const post = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, SIGN_H + 3, 1.4),
        new THREE.MeshBasicMaterial({ color: 0xd6ffd8, toneMapped: false, fog: false })
    );
    post.position.set(SIGN_W / 2, SIGN_Y, SIGN_R);
    face.add(post);

    /* a soft wash of green light on the tower behind the board */
    const wash = new THREE.Sprite(new THREE.SpriteMaterial({
        map: GLOW, color: 0x6dff8f, transparent: true, opacity: 0.22,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false
    }));
    wash.scale.set(SIGN_W * 1.4, SIGN_H * 2, 1);
    wash.position.set(0, SIGN_Y, SIGN_R - 3);
    face.add(wash);
}

/* ---------- traffic ---------- */

const CAR_COUNT = 54;
const carGeo = new THREE.BoxGeometry(5.2, 1, 1.7);
const carMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false
});
const cars = new THREE.InstancedMesh(carGeo, carMat, CAR_COUNT);
cars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(cars);

const carState = [];
const CAR_COLOURS = [
    new THREE.Color(0xbdf7ff),
    new THREE.Color(0xfff0bd),
    new THREE.Color(0xc4ffb0),
    new THREE.Color(0xffc2f0)
];

for (let i = 0; i < CAR_COUNT; i++) {
    const lane = i % 3;
    carState.push({
        radius: 150 + lane * 65 + between(-8, 8),
        y: between(26, 82) + lane * 12,
        speed: between(0.08, 0.2) * (i % 2 ? 1 : -1),
        angle: rnd() * Math.PI * 2,
        tilt: between(-0.05, 0.05)
    });
    cars.setColorAt(i, CAR_COLOURS[i % CAR_COLOURS.length]);
}
cars.instanceColor.needsUpdate = true;

/* ---------- the tower, at its real size ---------- */

/* The headquarters is deliberately out of scale with the rest of the
   city: the blocks around it are 6–50 floors, the tower is closer to
   400 metres. Walking its plaza, looking up is the whole point. */
const HQ_SCALE = 1.75;
hq.scale.setScalar(HQ_SCALE);
baseRing.scale.setScalar(HQ_SCALE);

const TOWER_RADIUS = 30 * HQ_SCALE;

crownLight.position.y = 150 * HQ_SCALE;
crownLight.distance = 900;
crownLight.intensity = 11000;

/* the player carries a small cold light, so the suit reads at night */
const playerLight = new THREE.PointLight(0x9fe8ff, 26, 26, 2);
scene.add(playerLight);

/* ---------- the player ---------- */

const PLAYER_RADIUS = 0.9;
const WALK_SPEED = 10;
const RUN_SPEED = 24;
const JUMP_SPEED = 11;
const GRAVITY = 34;
const WORLD_BOUND = 555;
/* down the avenue, far enough back that the whole street and the
   tower behind it fit in one frame */
const SPAWN = new THREE.Vector3(0, 0, 300);

const player = new THREE.Group();
player.position.copy(SPAWN);
scene.add(player);

const rig = new THREE.Group();
/* the legs are modelled with their boots a little above the origin,
   so the whole rig is dropped to stand on the ground */
rig.position.y = -0.16;
player.add(rig);

const suitMat = new THREE.MeshStandardMaterial({ color: 0xe6f4ee, roughness: 0.5, metalness: 0.2 });
const suitDarkMat = new THREE.MeshStandardMaterial({ color: 0x10222c, roughness: 0.4, metalness: 0.7 });
const lampMat = new THREE.MeshBasicMaterial({ color: 0xb9ffd9, toneMapped: false, fog: false });

const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.46, 6, 16), suitMat);
torso.position.y = 1.08;
rig.add(torso);

const chest = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.26), suitDarkMat);
chest.position.y = 1.16;
rig.add(chest);

const hips = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.3), suitDarkMat);
hips.position.y = 0.74;
rig.add(hips);

const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 16), suitMat);
head.position.y = 1.56;
rig.add(head);

const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.11, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x9ff6ff, toneMapped: false, fog: false })
);
visor.position.set(0, 1.58, 0.19);
rig.add(visor);

const lamp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW, color: 0x8ff6c8, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false
}));
lamp.scale.set(1.4, 1.4, 1);
lamp.position.set(0, 1.58, 0.3);
rig.add(lamp);

const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.16), suitDarkMat);
pack.position.set(0, 1.12, -0.26);
rig.add(pack);

const packLight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.02), lampMat);
packLight.position.set(0, 1.2, -0.35);
rig.add(packLight);

function limbGeometry(radius, length) {
    return new THREE.CapsuleGeometry(radius, length, 4, 10);
}

const arms = [];
const legs = [];

[-1, 1].forEach((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.37, 1.3, 0);
    const arm = new THREE.Mesh(limbGeometry(0.095, 0.32), suitMat);
    arm.position.y = -0.24;
    shoulder.add(arm);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), suitDarkMat);
    glove.position.y = -0.46;
    shoulder.add(glove);
    rig.add(shoulder);
    arms.push(shoulder);

    const hip = new THREE.Group();
    hip.position.set(side * 0.15, 0.72, 0);
    const leg = new THREE.Mesh(limbGeometry(0.105, 0.34), suitMat);
    leg.position.y = -0.26;
    hip.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.12, 0.3), suitDarkMat);
    boot.position.set(0, -0.5, 0.04);
    hip.add(boot);
    rig.add(hip);
    legs.push(hip);
});

/* a soft blob shadow that stays on the ground when the player jumps */
const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.9),
    new THREE.MeshBasicMaterial({
        map: GLOW, color: 0x000000, transparent: true, opacity: 0.45,
        depthWrite: false, toneMapped: false, fog: false
    })
);
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = 0.06;
scene.add(shadow);

/* ---------- walking into things ---------- */

function blockedAt(x, z, padding) {
    if (Math.hypot(x, z) < TOWER_RADIUS + padding) return true;
    for (let i = 0; i < COLLIDERS.length; i++) {
        const b = COLLIDERS[i];
        if (Math.abs(x - b.x) < b.hw + padding && Math.abs(z - b.z) < b.hd + padding) return true;
    }
    return false;
}

/* push the player out of a tower or a building along the shallow axis */
function resolveCollisions(position) {
    const distance = Math.hypot(position.x, position.z);
    const keepOut = TOWER_RADIUS + PLAYER_RADIUS;
    if (distance < keepOut) {
        const scale = keepOut / (distance || 0.0001);
        position.x *= scale;
        position.z *= scale;
    }

    for (let i = 0; i < COLLIDERS.length; i++) {
        const b = COLLIDERS[i];
        const dx = position.x - b.x;
        const dz = position.z - b.z;
        const overlapX = b.hw + PLAYER_RADIUS - Math.abs(dx);
        const overlapZ = b.hd + PLAYER_RADIUS - Math.abs(dz);
        if (overlapX <= 0 || overlapZ <= 0) continue;
        if (overlapX < overlapZ) {
            position.x = b.x + Math.sign(dx || 1) * (b.hw + PLAYER_RADIUS);
        } else {
            position.z = b.z + Math.sign(dz || 1) * (b.hd + PLAYER_RADIUS);
        }
    }

    position.x = THREE.MathUtils.clamp(position.x, -WORLD_BOUND, WORLD_BOUND);
    position.z = THREE.MathUtils.clamp(position.z, -WORLD_BOUND, WORLD_BOUND);
}

/* keep the camera out of the tower and the buildings */
function clipCamera(origin, dx, dz, wanted) {
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
        const distance = (wanted * i) / steps;
        if (blockedAt(origin.x + dx * distance, origin.z + dz * distance, 0.6)) {
            return Math.max(1.8, distance - wanted / steps);
        }
    }
    return wanted;
}

/* ---------- camera rig ---------- */

/* yaw spins the camera around the player, pitch is the camera's own
   tilt: at 0 the player is centred, above 0 the view climbs the
   tower, below 0 it drops to the pavement */
const cam = {
    yaw: Math.atan2(SPAWN.x, SPAWN.z),
    pitch: 0.22,
    dist: 11.5,
    goalYaw: Math.atan2(SPAWN.x, SPAWN.z),
    goalPitch: 0.22,
    goalDist: 11.5
};

const moveDir = new THREE.Vector3();
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();

let heading = Math.atan2(-SPAWN.x, -SPAWN.z);
let verticalSpeed = 0;
let grounded = true;
let walkPhase = 0;
let walkAmp = 0;

/* ---------- input ---------- */

const keys = new Set();
const stickInput = { x: 0, z: 0 };

window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'shift'].includes(key)) {
        event.preventDefault();
    }
    if (key === ' ' && grounded) {
        verticalSpeed = JUMP_SPEED;
        grounded = false;
    }
    keys.add(key);
});

window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

/* drag anywhere on the city to look around */
let dragging = false;
let dragId = null;
let lastX = 0;
let lastY = 0;
let moved = 0;

stage.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragging = true;
    dragId = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    moved = 0;
    stage.classList.add('dragging');
    stage.setPointerCapture(event.pointerId);
});

stage.addEventListener('pointermove', (event) => {
    if (!dragging || event.pointerId !== dragId) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    moved += Math.abs(dx) + Math.abs(dy);

    cam.goalYaw -= dx * 0.0045;
    cam.goalPitch = THREE.MathUtils.clamp(cam.goalPitch - dy * 0.0038, -0.55, 1.32);
});

function endDrag(event) {
    if (!dragging) return;
    dragging = false;
    dragId = null;
    stage.classList.remove('dragging');
    if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
    if (moved < 6) pick(event);
}

stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);

stage.addEventListener('wheel', (event) => {
    event.preventDefault();
    cam.goalDist = THREE.MathUtils.clamp(cam.goalDist * Math.exp(event.deltaY * 0.0012), 3.2, 18);
}, { passive: false });

/* two-finger pinch zooms the camera */
let pinchStart = 0;

stage.addEventListener('touchstart', (event) => {
    if (event.touches.length === 2) {
        pinchStart = Math.hypot(
            event.touches[0].clientX - event.touches[1].clientX,
            event.touches[0].clientY - event.touches[1].clientY
        );
    }
}, { passive: true });

stage.addEventListener('touchmove', (event) => {
    if (event.touches.length === 2 && pinchStart > 0) {
        const spread = Math.hypot(
            event.touches[0].clientX - event.touches[1].clientX,
            event.touches[0].clientY - event.touches[1].clientY
        );
        cam.goalDist = THREE.MathUtils.clamp(cam.dist * (pinchStart / spread), 3.2, 18);
        pinchStart = spread;
    }
}, { passive: true });

stage.addEventListener('touchend', () => { pinchStart = 0; }, { passive: true });

/* on-screen stick for touch screens */
const stick = document.getElementById('stick');
const stickKnob = document.getElementById('stickKnob');

if (stick && stickKnob) {
    let stickId = null;

    const setKnob = (x, y) => { stickKnob.style.transform = `translate(${x}px, ${y}px)`; };

    const moveStick = (event) => {
        const box = stick.getBoundingClientRect();
        const max = box.width * 0.34;
        let dx = event.clientX - (box.left + box.width / 2);
        let dy = event.clientY - (box.top + box.height / 2);
        const length = Math.hypot(dx, dy);
        if (length > max) {
            dx = (dx / length) * max;
            dy = (dy / length) * max;
        }
        setKnob(dx, dy);
        stickInput.x = dx / max;
        stickInput.z = -dy / max;
    };

    stick.addEventListener('pointerdown', (event) => {
        stickId = event.pointerId;
        stick.setPointerCapture(event.pointerId);
        moveStick(event);
    });

    stick.addEventListener('pointermove', (event) => {
        if (event.pointerId === stickId) moveStick(event);
    });

    const releaseStick = (event) => {
        if (event.pointerId !== stickId) return;
        stickId = null;
        stickInput.x = 0;
        stickInput.z = 0;
        setKnob(0, 0);
    };

    stick.addEventListener('pointerup', releaseStick);
    stick.addEventListener('pointercancel', releaseStick);
}

/* ---------- picking the sign ---------- */

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

/* the HQ card slides in from the corner of the screen */
function openCard() {
    if (!card) return;
    card.hidden = false;
    card.setAttribute('aria-hidden', 'false');
}

function closeCard() {
    if (!card) return;
    card.hidden = true;
    card.setAttribute('aria-hidden', 'true');
}

if (card) {
    const cardClose = card.querySelector('[data-close]');
    if (cardClose) cardClose.addEventListener('click', closeCard);
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closeCard();
    });
}

function pick(event) {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    if (raycaster.intersectObjects(signPlanes, false).length) openCard();
}

/* ---------- HUD actions ---------- */

function lookUpAtTower() {
    /* stand the camera behind the player, looking straight at the
       tower, then tilt the view up its shaft */
    const targetYaw = Math.atan2(player.position.x, player.position.z);
    let delta = targetYaw - cam.yaw;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    cam.goalYaw = cam.yaw + delta;

    /* frame the sign, wherever the player is standing */
    const horizontal = Math.max(20, Math.hypot(player.position.x, player.position.z) - TOWER_RADIUS);
    const signHeight = SIGN_Y * HQ_SCALE - 8;
    cam.goalPitch = THREE.MathUtils.clamp(Math.atan2(signHeight, horizontal), 0.15, 1.25);
    cam.goalDist = 10;
}

function backToPlaza() {
    player.position.copy(SPAWN);
    player.position.y = 0;
    verticalSpeed = 0;
    grounded = true;
    heading = Math.atan2(-SPAWN.x, -SPAWN.z);
    player.rotation.y = heading;
    cam.yaw = Math.atan2(SPAWN.x, SPAWN.z);
    cam.goalYaw = cam.yaw;
    cam.pitch = 0.22;
    cam.goalPitch = 0.22;
    cam.dist = 8;
    cam.goalDist = 8;
    closeCard();
}

const moodBtn = document.getElementById('moodBtn');

document.querySelectorAll('[data-action]').forEach((button) => {
    button.addEventListener('click', () => {
        const action = button.dataset.action;
        if (action === 'lookup') lookUpAtTower();
        if (action === 'reset') backToPlaza();
        if (action === 'mood') {
            const next = button.dataset.mood === 'dusk' ? 'night' : 'dusk';
            applyMood(next);
        }
    });
});

/* ---------- mood ---------- */

function applyMood(name) {
    const mood = MOODS[name];
    if (!mood) return;

    scene.background.set(mood.bg);
    scene.fog.color.set(mood.fog);
    scene.fog.density = mood.fogDensity;

    skyUniforms.topColor.value.set(mood.skyTop);
    skyUniforms.horizonColor.value.set(mood.skyHorizon);
    skyUniforms.bottomColor.value.set(mood.skyBottom);

    hemi.color.set(mood.hemiSky);
    hemi.groundColor.set(mood.hemiGround);
    hemi.intensity = mood.hemiIntensity;

    sun.color.set(mood.sunColor);
    sun.intensity = mood.sunIntensity;

    renderer.toneMappingExposure = mood.exposure;
    starMat.opacity = mood.stars;
    starMat.visible = mood.stars > 0.02;

    if (moodBtn) {
        moodBtn.dataset.mood = name;
        const label = moodBtn.querySelector('.label-normal');
        if (label) label.textContent = name === 'night' ? 'Dusk' : 'Night';
    }
    document.body.dataset.mood = name;
}

/* ---------- resize ---------- */

function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
}

window.addEventListener('resize', resize);

/* ---------- animate ---------- */

let elapsed = 0;

function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;

    /* ---- what the player is asking for ---- */
    let sideInput = stickInput.x;
    let forwardInput = stickInput.z;
    if (keys.has('w') || keys.has('arrowup')) forwardInput += 1;
    if (keys.has('s') || keys.has('arrowdown')) forwardInput -= 1;
    if (keys.has('a') || keys.has('arrowleft')) sideInput -= 1;
    if (keys.has('d') || keys.has('arrowright')) sideInput += 1;

    sideInput = THREE.MathUtils.clamp(sideInput, -1, 1);
    forwardInput = THREE.MathUtils.clamp(forwardInput, -1, 1);

    const running = keys.has('shift');
    const speed = running ? RUN_SPEED : WALK_SPEED;

    cam.yaw += (cam.goalYaw - cam.yaw) * Math.min(1, dt * 14);
    cam.pitch += (cam.goalPitch - cam.pitch) * Math.min(1, dt * 12);
    cam.dist += (cam.goalDist - cam.dist) * Math.min(1, dt * 8);

    forwardVec.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
    rightVec.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));

    moveDir.set(0, 0, 0)
        .addScaledVector(forwardVec, forwardInput)
        .addScaledVector(rightVec, sideInput);

    const wantsToMove = moveDir.lengthSq() > 0.0004;
    if (wantsToMove) {
        if (moveDir.lengthSq() > 1) moveDir.normalize();
        player.position.x += moveDir.x * speed * dt;
        player.position.z += moveDir.z * speed * dt;

        let targetHeading = Math.atan2(moveDir.x, moveDir.z);
        let delta = targetHeading - heading;
        delta = Math.atan2(Math.sin(delta), Math.cos(delta));
        heading += delta * Math.min(1, dt * 11);
        player.rotation.y = heading;
    }

    /* run every frame too, so nothing can end up inside a wall after
       a teleport (the reset button) or a spawned-in overlap */
    resolveCollisions(player.position);

    /* ---- gravity ---- */
    verticalSpeed -= GRAVITY * dt;
    player.position.y += verticalSpeed * dt;
    if (player.position.y <= 0) {
        player.position.y = 0;
        verticalSpeed = 0;
        grounded = true;
    }

    /* ---- walk cycle ---- */
    walkAmp += ((wantsToMove ? Math.min(1.2, speed / WALK_SPEED) : 0) - walkAmp) * Math.min(1, dt * 9);
    if (wantsToMove) walkPhase += dt * (4 + speed * 0.42);

    const swing = Math.sin(walkPhase);
    legs[0].rotation.x = swing * 0.62 * walkAmp;
    legs[1].rotation.x = -swing * 0.62 * walkAmp;
    arms[0].rotation.x = -swing * 0.5 * walkAmp;
    arms[1].rotation.x = swing * 0.5 * walkAmp;
    rig.position.y = -0.16 + Math.abs(swing) * 0.05 * walkAmp;
    rig.rotation.z = Math.sin(walkPhase * 0.5) * 0.02 * walkAmp;

    playerLight.position.set(player.position.x, player.position.y + 1.6, player.position.z);

    /* the shadow stays on the plaza and shrinks as the player rises */
    const height = player.position.y;
    shadow.position.set(player.position.x, 0.06, player.position.z);
    const shrink = THREE.MathUtils.clamp(1 - height * 0.25, 0.45, 1);
    shadow.scale.setScalar(shrink);
    shadow.material.opacity = 0.45 * shrink;

    /* ---- follow camera ---- */
    const behindX = Math.sin(cam.yaw);
    const behindZ = Math.cos(cam.yaw);
    const distance = clipCamera(player.position, behindX, behindZ, cam.dist);
    camera.position.set(
        player.position.x + behindX * distance,
        player.position.y + 2.4,
        player.position.z + behindZ * distance
    );
    camera.rotation.set(cam.pitch, cam.yaw, 0, 'YXZ');

    /* ---- tower life ---- */
    halos[0].rotation.z += dt * 0.22;
    halos[1].rotation.z -= dt * 0.16;
    halos[2].rotation.z += dt * 0.12;

    const blink = 0.35 + Math.abs(Math.sin(elapsed * 1.9)) * 0.65;
    beaconGlow.material.opacity = blink;
    beaconGlow.scale.setScalar(10 + blink * 7);

    /* ---- traffic ---- */
    for (let i = 0; i < CAR_COUNT; i++) {
        const car = carState[i];
        car.angle += car.speed * dt;
        const x = Math.cos(car.angle) * car.radius;
        const z = Math.sin(car.angle) * car.radius;
        dummy.position.set(x, car.y + Math.sin(elapsed * 1.4 + i) * 0.7, z);
        dummy.rotation.set(car.tilt, -car.angle + Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cars.setMatrixAt(i, dummy.matrix);
    }
    cars.instanceMatrix.needsUpdate = true;

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
}

player.rotation.y = heading;
applyMood('night');
resize();
frame();

requestAnimationFrame(() => {
    requestAnimationFrame(() => {
        loader.classList.add('done');
        stage.classList.add('ready');
    });
});
