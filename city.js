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
   * buttons: jump back to the plaza, cycle the city through day,
     dusk and night, and look up at HQ
   * walking through the lit doors at the tower's base leaves the
     city and opens the courses page
   * red bugs crawl the avenue; the laser that shuts them down is
     charged by answering three Python questions from the course
   * click or press F to fire once the blaster is charged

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

/* Three times of day. Each mood carries the sky, the key light and
   the handful of surface tints that have to travel with it — bright
   sunlit concrete by day, warm low light at dusk, neon after dark —
   so switching is one lookup, not a pile of special cases. */
const MOODS = {
    day: {
        bg: 0xa8d3ea,
        fog: 0xd7eaf4,
        fogDensity: 0.00042,
        skyTop: 0x7ec0ec,
        skyHorizon: 0xf0f9fd,
        skyBottom: 0xf9fdfe,
        hemiSky: 0xdaf0ff,
        hemiGround: 0x6d7f62,
        hemiIntensity: 1.55,
        sunColor: 0xfff3da,
        sunIntensity: 3.1,
        ambientColor: 0xbdd9ea,
        ambientIntensity: 0.8,
        exposure: 0.95,
        stars: 0,
        glow: 0.3,
        windows: 0.16,
        buildingColor: 0xffffff,
        groundColor: 0xffffff,
        groundEmissive: 0x24384a,
        groundEmissiveIntensity: 0.08,
        plazaColor: 0xc8d2cf,
        playerLight: 5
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
        ambientColor: 0x5a3a3a,
        ambientIntensity: 0.45,
        exposure: 1.0,
        stars: 0.1,
        glow: 0.72,
        windows: 0.8,
        buildingColor: 0xd6b8ae,
        groundColor: 0xd8b8ae,
        groundEmissive: 0x201420,
        groundEmissiveIntensity: 0.4,
        plazaColor: 0x8a7270,
        playerLight: 18
    },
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
        ambientColor: 0x223344,
        ambientIntensity: 0.35,
        exposure: 1.0,
        stars: 0.9,
        glow: 1.0,
        windows: 1.12,
        buildingColor: 0x3f5464,
        groundColor: 0x485860,
        groundEmissive: 0x0a1a22,
        groundEmissiveIntensity: 0.55,
        plazaColor: 0x27383f,
        playerLight: 26
    }
};

const DEFAULT_MOOD = 'day';
const MOOD_ORDER = ['day', 'dusk', 'night'];
const MOOD_LABELS = { day: 'Day', dusk: 'Dusk', night: 'Night' };

/* how strongly the neon shows right now; the mood switch sets it and
   the frame loop uses it for the lights it animates by hand */
let moodGlow = MOODS[DEFAULT_MOOD].glow;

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

/* Two textures from one layout: a light concrete facade with glass,
   and a pure-black map where only the lit windows are bright. The
   second one drives emissiveMap, so windows glow without lighting
   the wall. The facade is painted light on purpose: each time of day
   tints it (see applyMood), which is what turns the same buildings
   from sunlit concrete by day into dark glass after dark. */
function buildingTextures(cols, rows) {
    const W = 256, H = 512;
    const facade = canvas2d(W, H);
    const lit = canvas2d(W, H);
    const f = facade.ctx;
    const l = lit.ctx;

    const wall = f.createLinearGradient(0, 0, W, H);
    wall.addColorStop(0, '#cfdde4');
    wall.addColorStop(0.5, '#b7c9d3');
    wall.addColorStop(1, '#c4d4dd');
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

            f.fillStyle = on ? 'rgba(40, 66, 82, 0.82)' : 'rgba(66, 94, 110, 0.68)';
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
    f.strokeStyle = 'rgba(88, 120, 136, 0.24)';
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

    g.fillStyle = '#98a6ad';
    g.fillRect(0, 0, S, S);

    /* city blocks: slightly lighter pads in the four corners */
    const pad = 148;
    const padGrad = g.createLinearGradient(0, 0, 0, S);
    padGrad.addColorStop(0, '#b8c5cb');
    padGrad.addColorStop(1, '#a7b5bc');
    g.fillStyle = padGrad;
    g.fillRect(0, 0, pad, pad);
    g.fillRect(S - pad, 0, pad, pad);
    g.fillRect(0, S - pad, pad, pad);
    g.fillRect(S - pad, S - pad, pad, pad);

    /* the crossing roads through the middle of the tile */
    g.fillStyle = '#78858c';
    g.fillRect(0, S / 2 - 46, S, 92);
    g.fillRect(S / 2 - 46, 0, 92, S);

    g.strokeStyle = 'rgba(240, 250, 255, 0.8)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, S / 2 - 46); g.lineTo(S, S / 2 - 46);
    g.moveTo(0, S / 2 + 46); g.lineTo(S, S / 2 + 46);
    g.moveTo(S / 2 - 46, 0); g.lineTo(S / 2 - 46, S);
    g.moveTo(S / 2 + 46, 0); g.lineTo(S / 2 + 46, S);
    g.stroke();

    g.setLineDash([26, 26]);
    g.strokeStyle = 'rgba(255, 208, 96, 0.85)';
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

/* the HQ doors: glass panels lit from behind, so they read as the
   one opening in the tower from the far end of the avenue */
function doorTexture() {
    const W = 256, H = 256;
    const { canvas, ctx: g } = canvas2d(W, H);

    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#f2fff6');
    grad.addColorStop(0.35, '#9cf03f');
    grad.addColorStop(0.72, '#2f9b06');
    grad.addColorStop(1, '#0a2a12');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    /* the two leaves and their handles */
    g.strokeStyle = 'rgba(4, 22, 10, 0.55)';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(W / 2, 0);
    g.lineTo(W / 2, H);
    g.stroke();

    g.fillStyle = 'rgba(240, 255, 244, 0.92)';
    g.fillRect(W / 2 - 30, H * 0.46, 7, 40);
    g.fillRect(W / 2 + 23, H * 0.46, 7, 40);

    /* a strip of light across the top of the opening */
    g.fillStyle = 'rgba(235, 255, 245, 0.8)';
    g.fillRect(0, 0, W, 14);

    return finishTexture(canvas);
}

function entranceSignTexture() {
    const W = 1024, H = 192;
    const { canvas, ctx: g } = canvas2d(W, H);

    g.fillStyle = '#04120b';
    g.fillRect(0, 0, W, H);

    g.strokeStyle = '#58cc02';
    g.lineWidth = 8;
    g.strokeRect(6, 6, W - 12, H - 12);

    g.textAlign = 'center';
    g.textBaseline = 'middle';

    g.fillStyle = '#eafff2';
    g.font = '800 86px -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif';
    g.fillText('CODEVENT LABS', W / 2, H / 2 - 28);

    g.fillStyle = '#8dffb0';
    g.font = '700 44px -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif';
    g.fillText('ENTER THE HQ  \u203a', W / 2, H / 2 + 56);

    return finishTexture(canvas);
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
renderer.toneMappingExposure = MOODS[DEFAULT_MOOD].exposure;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(MOODS[DEFAULT_MOOD].bg);
scene.fog = new THREE.FogExp2(MOODS[DEFAULT_MOOD].fog, MOODS[DEFAULT_MOOD].fogDensity);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 1, 3000);

const clock = new THREE.Clock();
const GLOW = glowTexture();

/* sky dome — a vertical gradient, drawn without lighting or fog */
const skyUniforms = {
    topColor: { value: new THREE.Color(MOODS[DEFAULT_MOOD].skyTop) },
    horizonColor: { value: new THREE.Color(MOODS[DEFAULT_MOOD].skyHorizon) },
    bottomColor: { value: new THREE.Color(MOODS[DEFAULT_MOOD].skyBottom) }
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

const hemi = new THREE.HemisphereLight(
    MOODS[DEFAULT_MOOD].hemiSky,
    MOODS[DEFAULT_MOOD].hemiGround,
    MOODS[DEFAULT_MOOD].hemiIntensity
);
scene.add(hemi);

const sun = new THREE.DirectionalLight(MOODS[DEFAULT_MOOD].sunColor, MOODS[DEFAULT_MOOD].sunIntensity);
sun.position.set(-180, 300, 160);
scene.add(sun);

const ambient = new THREE.AmbientLight(
    MOODS[DEFAULT_MOOD].ambientColor,
    MOODS[DEFAULT_MOOD].ambientIntensity
);
scene.add(ambient);

const crownLight = new THREE.PointLight(BRAND, 4200, 420, 2);
crownLight.position.set(0, 150, 0);
scene.add(crownLight);

/* ---------- ground ---------- */

const groundMat = new THREE.MeshStandardMaterial({
    map: groundTexture(),
    color: MOODS[DEFAULT_MOOD].groundColor,
    roughness: 0.82,
    metalness: 0.25,
    emissive: MOODS[DEFAULT_MOOD].groundEmissive,
    emissiveIntensity: MOODS[DEFAULT_MOOD].groundEmissiveIntensity
});
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1250, 1250), groundMat);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

/* the plaza the tower stands on */
const plazaMat = new THREE.MeshStandardMaterial({
    color: MOODS[DEFAULT_MOOD].plazaColor,
    roughness: 0.55,
    metalness: 0.45
});
const plaza = new THREE.Mesh(new THREE.CircleGeometry(150, 128), plazaMat);
plaza.rotation.x = -Math.PI / 2;
plaza.position.y = 0.02;
scene.add(plaza);

/* every additive light in the city registers here, so the mood
   switch can dim all of them at once under a bright sky */
const glowMaterials = [];

function registerGlow(mesh, opacity) {
    mesh.material.transparent = true;
    mesh.material.opacity = opacity;
    mesh.material.userData.baseOpacity = opacity;
    glowMaterials.push(mesh.material);
    return mesh;
}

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
    registerGlow(ring, opacity);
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

/* facade materials, kept so daylight can tint concrete and turn the
   window glow down without rebuilding the meshes */
const buildingMats = [];

Object.values(BUCKETS).forEach((bucket) => {
    if (!bucket.items.length) return;
    const tex = buildingTextures(bucket.cols, bucket.rows);
    const material = new THREE.MeshStandardMaterial({
        map: tex.map,
        emissiveMap: tex.emissiveMap,
        emissive: 0xffffff,
        emissiveIntensity: MOODS[DEFAULT_MOOD].windows,
        roughness: 0.55,
        metalness: 0.55,
        color: MOODS[DEFAULT_MOOD].buildingColor
    });
    buildingMats.push(material);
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

/* the player carries a small cold light, so the suit reads after
   dark (turned right down under a midday sky) */
const playerLight = new THREE.PointLight(0x9fe8ff, MOODS[DEFAULT_MOOD].playerLight, 26, 2);
scene.add(playerLight);

/* ---------- the HQ entrance ---------- */

/* The doors face straight down the avenue the player walks in on, so
   getting into the tower means walking forward, not hunting for a
   marker. Stepping through them opens the courses page. */
const ENTRANCE_HALF_WIDTH = 10;
const ENTRANCE_DEPTH = 17;
const ENTRANCE_BACK_Z = TOWER_RADIUS + 3.5;
const ENTRANCE_FRONT_Z = ENTRANCE_BACK_Z + ENTRANCE_DEPTH;
const ENTRANCE_CENTER_Z = ENTRANCE_BACK_Z + ENTRANCE_DEPTH / 2;
const ENTRANCE_TRIGGER_Z = ENTRANCE_BACK_Z + 6;

const entrance = new THREE.Group();
scene.add(entrance);

const entranceMat = new THREE.MeshStandardMaterial({
    color: 0x24424e,
    roughness: 0.42,
    metalness: 0.62,
    emissive: 0x0a2029,
    emissiveIntensity: 0.5
});
buildingMats.push(entranceMat);

/* an open-fronted hall: only its inside faces are drawn, so the mouth
   stays open and the lit doors show through from the street */
const lobby = new THREE.Mesh(
    new THREE.BoxGeometry(ENTRANCE_HALF_WIDTH * 2, 13, ENTRANCE_DEPTH),
    new THREE.MeshStandardMaterial({
        color: 0x0a1a20, roughness: 0.85, metalness: 0.3, side: THREE.BackSide
    })
);
lobby.position.set(0, 6.5, ENTRANCE_CENTER_Z);
entrance.add(lobby);

/* side walls, which are solid to walk into as well as to look at */
[-1, 1].forEach((side) => {
    const wall = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 13, ENTRANCE_DEPTH),
        entranceMat
    );
    wall.position.set(side * (ENTRANCE_HALF_WIDTH + 0.7), 6.5, ENTRANCE_CENTER_Z);
    entrance.add(wall);

    COLLIDERS.push({
        x: side * (ENTRANCE_HALF_WIDTH + 0.7),
        z: ENTRANCE_CENTER_Z,
        hw: 0.9,
        hd: ENTRANCE_DEPTH / 2
    });
});

/* roof slab and the lit lip along its front edge */
const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(ENTRANCE_HALF_WIDTH * 2 + 4, 1.4, ENTRANCE_DEPTH + 2),
    entranceMat
);
canopy.position.set(0, 13.3, ENTRANCE_CENTER_Z + 1);
entrance.add(canopy);

const canopyLip = new THREE.Mesh(
    new THREE.BoxGeometry(ENTRANCE_HALF_WIDTH * 2 + 4.4, 0.45, 0.5),
    trim
);
canopyLip.position.set(0, 12.7, ENTRANCE_FRONT_Z + 2);
entrance.add(canopyLip);

/* the doors themselves, set into the back of the hall */
const doors = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 9.6),
    new THREE.MeshBasicMaterial({ map: doorTexture(), toneMapped: false, fog: false })
);
doors.position.set(0, 4.9, ENTRANCE_BACK_Z + 0.16);
entrance.add(doors);

/* jambs and lintel around the opening */
[-1, 1].forEach((side) => {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 10.4, 0.6), trim);
    jamb.position.set(side * 7.05, 5.2, doors.position.z + 0.2);
    entrance.add(jamb);
});

const lintel = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.5, 0.6), trimCyan);
lintel.position.set(0, 10.2, doors.position.z + 0.2);
entrance.add(lintel);

/* floor strips leading the player in */
[-6.2, 6.2].forEach((x) => {
    const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, ENTRANCE_DEPTH - 2),
        new THREE.MeshBasicMaterial({
            color: 0x8dffb0,
            transparent: true,
            opacity: 0.55,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
            fog: false
        })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.09, ENTRANCE_CENTER_Z);
    entrance.add(strip);
    registerGlow(strip, 0.55);
});

/* the sign hanging over the doors */
const entranceSign = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 3.75),
    new THREE.MeshBasicMaterial({ map: entranceSignTexture(), toneMapped: false, fog: false })
);
entranceSign.position.set(0, 16.4, ENTRANCE_FRONT_Z + 2.2);
entrance.add(entranceSign);

const entranceLight = new THREE.PointLight(BRAND, 700, 80, 2);
entranceLight.position.set(0, 6, ENTRANCE_CENTER_Z - 2);
entrance.add(entranceLight);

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
    if (raycaster.intersectObjects(signPlanes, false).length) {
        openCard();
        return;
    }

    /* a click anywhere else on the city is a shot */
    fireLaser();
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
        if (action === 'fire') fireLaser();
        if (action === 'charge') openQuiz();
        if (action === 'mood') {
            const index = MOOD_ORDER.indexOf(button.dataset.mood);
            applyMood(MOOD_ORDER[(index + 1) % MOOD_ORDER.length]);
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

    ambient.color.set(mood.ambientColor);
    ambient.intensity = mood.ambientIntensity;

    /* surfaces: sunlit concrete by day, glass and neon after dark */
    groundMat.color.set(mood.groundColor);
    groundMat.emissive.set(mood.groundEmissive);
    groundMat.emissiveIntensity = mood.groundEmissiveIntensity;
    plazaMat.color.set(mood.plazaColor);

    buildingMats.forEach((material) => {
        material.color.set(mood.buildingColor);
        material.emissiveIntensity = mood.windows;
    });
    shaft.color.set(mood.buildingColor);
    shaft.emissiveIntensity = 1.05 * mood.windows;

    moodGlow = mood.glow;
    glowMaterials.forEach((material) => {
        material.opacity = material.userData.baseOpacity * mood.glow;
    });
    carMat.opacity = 0.95 * mood.glow;

    playerLight.intensity = mood.playerLight;

    renderer.toneMappingExposure = mood.exposure;
    starMat.opacity = mood.stars;
    starMat.visible = mood.stars > 0.02;

    if (moodBtn) {
        const nextName = MOOD_ORDER[(MOOD_ORDER.indexOf(name) + 1) % MOOD_ORDER.length];
        moodBtn.dataset.mood = name;
        moodBtn.setAttribute('aria-label', `Switch the city to ${MOOD_LABELS[nextName].toLowerCase()}`);
        const label = moodBtn.querySelector('.label-normal');
        if (label) label.textContent = MOOD_LABELS[nextName];
    }
    document.body.dataset.mood = name;
}

/* ---------- entering the HQ ---------- */

/* Walking into the doors is the entrance: no button to find, no
   click target. The flash and the short pause give the page change a
   visible moment instead of a hard cut. */
let enteringHQ = false;

function checkEntrance() {
    if (enteringHQ) return;
    if (player.position.z > ENTRANCE_TRIGGER_Z) return;
    if (player.position.z < ENTRANCE_BACK_Z - 1) return;
    if (Math.abs(player.position.x) > ENTRANCE_HALF_WIDTH - 1) return;
    if (player.position.y > 3) return;

    enteringHQ = true;
    keys.clear();
    stickInput.x = 0;
    stickInput.z = 0;
    closeCard();
    document.body.classList.add('entering-hq');
    document.title = 'Entering CodeVent Labs\u2026';

    window.setTimeout(() => {
        window.location.href = 'index.html';
    }, 620);
}

/* ============================================================
   The bug invasion, the laser blaster and the charge quiz

   Red bugs crawl the avenue and bite the suit on contact. The
   blaster is dead until its core has been charged by answering
   three Python questions from the course correctly; once charged
   it stays charged, and one clean hit shuts a bug down. The quiz
   pauses the swarm, so charging is never a race.
   ============================================================ */

const HEALTH_MAX = 100;
const HEALTH_REGEN = 4;
const HEAL_DELAY = 6;
const BUG_COUNT = 8;
const BUG_BITE = 11;
const QUIZ_NEEDED = 3;

let health = HEALTH_MAX;
let score = 0;
let sinceHurt = HEAL_DELAY;
let damageTimer = 0;
let toastTimer = 0;
let lastLive = -1;

const hudFill = document.getElementById('healthFill');
const hudValue = document.getElementById('healthValue');
const hudLive = document.getElementById('bugCount');
const hudScore = document.getElementById('bugScore');
const hudBlaster = document.getElementById('blasterChip');
const hudBlasterText = document.getElementById('blasterText');
const damageFlash = document.getElementById('damage');
const toastEl = document.getElementById('toast');
const fireBtn = document.getElementById('fireBtn');

const quizCard = document.getElementById('quizCard');
const quizPrompt = document.getElementById('quizPrompt');
const quizCode = document.getElementById('quizCode');
const quizOptions = document.getElementById('quizOptions');
const quizFeedback = document.getElementById('quizFeedback');
const quizPips = document.getElementById('quizPips');

/* ---------- HUD ---------- */

function updateHud() {
    const percent = Math.max(0, Math.round((health / HEALTH_MAX) * 100));

    if (hudFill) {
        hudFill.style.width = `${percent}%`;
        hudFill.dataset.level = percent < 30 ? 'low' : percent < 60 ? 'mid' : 'high';
    }
    if (hudValue) hudValue.textContent = `${percent}%`;
    if (hudLive) hudLive.textContent = String(bugs.filter((bug) => bug.alive).length);
    if (hudScore) hudScore.textContent = String(score);

    if (hudBlaster) hudBlaster.dataset.state = blasterReady ? 'ready' : 'offline';
    if (hudBlasterText) {
        hudBlasterText.textContent = blasterReady
            ? 'Laser charged — click to fire'
            : 'Laser offline — answer 3 questions';
    }
    if (fireBtn) fireBtn.dataset.charged = blasterReady ? 'true' : 'false';
}

function toast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2600);
}

/* ---------- the blaster in the player's hand ---------- */

let blasterReady = false;
let fireCooldown = 0;
let aimTimer = 0;
let aimBlend = 0;

const blasterBodyMat = new THREE.MeshStandardMaterial({
    color: 0x21343d, roughness: 0.34, metalness: 0.82
});
/* the barrel and the core are the parts that light up on charge */
const blasterBarrelMat = new THREE.MeshBasicMaterial({ color: 0x2b3a44, toneMapped: false, fog: false });
const blasterEnergyMat = new THREE.MeshBasicMaterial({ color: 0x3d4a52, toneMapped: false, fog: false });

const blaster = new THREE.Group();
/* the right shoulder group is the hand: the gun rides with its swing */
blaster.position.set(0, -0.54, 0.1);
blaster.rotation.x = 0.12;
arms[1].add(blaster);

const blasterBody = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.17, 0.4), blasterBodyMat);
blasterBody.position.z = 0.16;
blaster.add(blasterBody);

const blasterGrip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.12), blasterBodyMat);
blasterGrip.position.set(0, -0.16, 0.02);
blasterGrip.rotation.x = -0.12;
blaster.add(blasterGrip);

const blasterBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 10), blasterBarrelMat);
blasterBarrel.rotation.x = Math.PI / 2;
blasterBarrel.position.set(0, 0.02, 0.5);
blaster.add(blasterBarrel);

const blasterCell = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.13), blasterEnergyMat);
blasterCell.position.set(0, 0.11, 0.12);
blaster.add(blasterCell);

const blasterGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW, color: 0x8ff6ff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false
}));
blasterGlow.scale.set(0.9, 0.9, 1);
blasterGlow.position.set(0, 0.02, 0.34);
blaster.add(blasterGlow);

const muzzleFlash = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW, color: 0xbdfaff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false
}));
muzzleFlash.scale.set(1.8, 1.8, 1);
muzzleFlash.position.set(0, 0.02, 0.8);
blaster.add(muzzleFlash);

/* the shot itself: a thin tapered beam that lives for a few frames */
const UP = new THREE.Vector3(0, 1, 0);
let beamLife = 0;
let muzzleLife = 0;

const beamMat = new THREE.MeshBasicMaterial({
    color: 0xa8fbff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
    side: THREE.DoubleSide
});
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.05, 1, 6, 1, true), beamMat);
beam.visible = false;
scene.add(beam);

/* a short spark where a bug stops working */
const hitFlash = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOW, color: 0xff8f6a, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false
}));
hitFlash.scale.set(6, 6, 1);
hitFlash.visible = false;
scene.add(hitFlash);
let hitFlashLife = 0;

function updateBeam(dt) {
    if (beamLife > 0) {
        beamLife -= dt;
        beamMat.opacity = Math.max(0, beamLife / 0.16) * 0.92;
        if (beamLife <= 0) beam.visible = false;
    }
    if (muzzleLife > 0) {
        muzzleLife -= dt;
        muzzleFlash.material.opacity = Math.max(0, muzzleLife / 0.09) * 0.95;
    } else {
        muzzleFlash.material.opacity = 0;
    }
    if (hitFlashLife > 0) {
        hitFlashLife -= dt;
        hitFlash.material.opacity = Math.max(0, hitFlashLife / 0.32) * 0.9;
        hitFlash.scale.setScalar(6 + (0.32 - hitFlashLife) * 16);
        if (hitFlashLife <= 0) hitFlash.visible = false;
    }
}

function fireLaser() {
    /* not charged yet: the panel explains what powers it up */
    if (!blasterReady) {
        if (!quizOpen) {
            toast('Laser offline — answer 3 Python questions to charge it.');
            openQuiz();
        }
        return;
    }
    if (fireCooldown > 0 || enteringHQ) return;

    fireCooldown = 0.22;
    aimTimer = 0.6;
    beamLife = 0.16;
    muzzleLife = 0.09;

    /* shoot where the camera is looking, and turn the suit that way */
    heading = Math.atan2(-Math.sin(cam.yaw), -Math.cos(cam.yaw));
    player.rotation.y = heading;

    const dir = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const origin = new THREE.Vector3(
        player.position.x + dir.x * 0.9,
        player.position.y + 1.02,
        player.position.z + dir.z * 0.9
    );

    /* nearest bug standing in the beam within arm's reach of it */
    let target = null;
    let targetDistance = Infinity;
    bugs.forEach((bug) => {
        if (!bug.alive || bug.dying > 0) return;
        const dx = bug.group.position.x - origin.x;
        const dz = bug.group.position.z - origin.z;
        const along = dx * dir.x + dz * dir.z;
        if (along <= 0.6 || along > 120) return;
        const across = Math.hypot(dx - dir.x * along, dz - dir.z * along);
        if (across > 1.8) return;
        if (along < targetDistance) {
            targetDistance = along;
            target = bug;
        }
    });

    const length = target ? targetDistance : 80;
    beam.visible = true;
    beam.position.copy(origin).addScaledVector(dir, length / 2);
    beam.quaternion.setFromUnitVectors(UP, dir);
    beam.scale.set(1, length, 1);

    if (target) shutDown(target);
}

/* ---------- bugs ---------- */

const bugBodyGeo = new THREE.IcosahedronGeometry(0.72, 0);
const bugShellGeo = new THREE.SphereGeometry(0.68, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
const bugLegGeo = new THREE.BoxGeometry(0.09, 0.09, 0.8);
const bugEyeGeo = new THREE.SphereGeometry(0.085, 8, 6);

const bugBodyMat = new THREE.MeshStandardMaterial({
    color: 0x7a1220, emissive: 0x3a0008, emissiveIntensity: 1.2, roughness: 0.42, metalness: 0.55
});
const bugShellMat = new THREE.MeshStandardMaterial({
    color: 0xd61f35, emissive: 0x6b0010, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.4
});
const bugLegMat = new THREE.MeshStandardMaterial({
    color: 0x3a0a12, emissive: 0x2a0006, emissiveIntensity: 0.8, roughness: 0.5, metalness: 0.6
});
const bugEyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b, toneMapped: false, fog: false });

function createBug() {
    const group = new THREE.Group();
    group.visible = false;
    scene.add(group);

    const body = new THREE.Mesh(bugBodyGeo, bugBodyMat);
    body.position.y = 0.66;
    group.add(body);

    const shellMesh = new THREE.Mesh(bugShellGeo, bugShellMat);
    shellMesh.position.y = 0.66;
    shellMesh.scale.set(1.06, 0.92, 1.06);
    group.add(shellMesh);

    [-1, 1].forEach((side) => {
        const eye = new THREE.Mesh(bugEyeGeo, bugEyeMat);
        eye.position.set(side * 0.23, 0.74, 0.6);
        group.add(eye);
    });

    /* six legs radiating from the shell, three to a side */
    const legPivots = [];
    [-1, 1].forEach((side) => {
        [0.6, 1.45, 2.3].forEach((spread) => {
            const pivot = new THREE.Group();
            pivot.position.y = 0.6;
            pivot.rotation.y = side * spread;
            const leg = new THREE.Mesh(bugLegGeo, bugLegMat);
            leg.position.set(0, -0.14, 0.52);
            leg.rotation.x = -0.42;
            pivot.add(leg);
            group.add(pivot);
            legPivots.push(pivot);
        });
    });

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: GLOW, color: 0xff3040, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false
    }));
    glow.scale.set(3.2, 3.2, 1);
    glow.position.y = 0.66;
    group.add(glow);

    return {
        group,
        legs: legPivots,
        glow,
        alive: false,
        dying: 0,
        phase: rnd() * 6.28,
        speed: between(5.2, 7.2),
        cooldown: 0,
        respawnAt: 0
    };
}

const bugs = [];
for (let i = 0; i < BUG_COUNT; i++) bugs.push(createBug());

/* they always arrive from down the street, never on top of the player */
function spawnBug(bug) {
    let x = player.position.x;
    let z = player.position.z + 26;

    for (let attempt = 0; attempt < 24; attempt++) {
        const angle = rnd() * Math.PI * 2;
        const distance = between(30, 58);
        const px = player.position.x + Math.sin(angle) * distance;
        const pz = player.position.z + Math.cos(angle) * distance;
        if (Math.abs(px) > WORLD_BOUND - 6 || Math.abs(pz) > WORLD_BOUND - 6) continue;
        if (Math.hypot(px, pz) < TOWER_RADIUS + 12) continue;
        if (blockedAt(px, pz, 2.2)) continue;
        x = px;
        z = pz;
        break;
    }

    bug.group.position.set(x, 0, z);
    bug.group.rotation.set(0, rnd() * Math.PI * 2, 0);
    bug.group.scale.setScalar(1);
    bug.group.visible = true;
    bug.alive = true;
    bug.dying = 0;
    bug.phase = rnd() * 6.28;
    bug.cooldown = between(0.2, 1.1);
}

function shutDown(bug) {
    bug.alive = false;
    bug.dying = 0.45;
    bug.cooldown = 0;
    bug.respawnAt = elapsed + between(7, 12);
    score += 1;

    hitFlash.position.set(bug.group.position.x, 0.85, bug.group.position.z);
    hitFlash.scale.setScalar(6);
    hitFlash.material.opacity = 0.9;
    hitFlash.visible = true;
    hitFlashLife = 0.32;

    updateHud();
}

function hurtPlayer(amount) {
    health = Math.max(0, health - amount);
    sinceHurt = 0;

    if (damageFlash) {
        damageFlash.classList.add('show');
        window.clearTimeout(damageTimer);
        damageTimer = window.setTimeout(() => damageFlash.classList.remove('show'), 150);
    }

    updateHud();
    if (health <= 0) rebootSuit();
}

/* losing the suit is a soft reset: back to the plaza, swarm scattered */
function rebootSuit() {
    health = HEALTH_MAX;
    sinceHurt = HEAL_DELAY;
    backToPlaza();

    bugs.forEach((bug) => {
        if (!bug.alive) return;
        bug.alive = false;
        bug.dying = 0;
        bug.group.visible = false;
        bug.respawnAt = elapsed + between(3, 7);
    });

    toast('Suit rebooted at the plaza. Watch the avenue.');
    updateHud();
}

function updateBugs(dt) {
    let live = 0;

    for (let i = 0; i < bugs.length; i++) {
        const bug = bugs[i];

        if (bug.dying > 0) {
            bug.dying -= dt;
            const shrink = Math.max(0.04, bug.dying / 0.45);
            bug.group.scale.setScalar(shrink);
            bug.group.rotation.y += dt * 9;
            if (bug.dying <= 0) bug.group.visible = false;
            continue;
        }

        if (!bug.alive) {
            if (elapsed > bug.respawnAt) spawnBug(bug);
            continue;
        }

        live += 1;
        bug.phase += dt * (quizOpen ? 1.4 : 5.5);

        const dx = player.position.x - bug.group.position.x;
        const dz = player.position.z - bug.group.position.z;
        const distance = Math.hypot(dx, dz) || 0.0001;

        /* the quiz is a safe pause: the swarm scuttles in place */
        if (!quizOpen && distance > 2.1) {
            const step = bug.speed * dt;
            bug.group.position.x += (dx / distance) * step;
            bug.group.position.z += (dz / distance) * step;
            resolveCollisions(bug.group.position);
            bug.group.rotation.y = Math.atan2(dx, dz);
        }

        if (!quizOpen && distance < 2.5) {
            bug.cooldown -= dt;
            if (bug.cooldown <= 0) {
                bug.cooldown = 0.85;
                hurtPlayer(BUG_BITE);
                bug.group.position.x -= (dx / distance) * 1.8;
                bug.group.position.z -= (dz / distance) * 1.8;
            }
        }

        /* scuttle: legs tap, the shell rides a little as it runs */
        bug.group.position.y = Math.abs(Math.sin(bug.phase)) * 0.12;
        bug.group.rotation.z = Math.sin(bug.phase * 0.5) * 0.05;
        for (let l = 0; l < bug.legs.length; l++) {
            bug.legs[l].rotation.x = Math.sin(bug.phase + l * 1.1) * 0.32;
        }
        bug.glow.material.opacity = 0.32 + Math.abs(Math.sin(elapsed * 3 + i)) * 0.28;
    }

    if (live !== lastLive) {
        lastLive = live;
        updateHud();
    }

    /* the suit patches itself once the bites stop landing */
    sinceHurt += dt;
    if (sinceHurt > HEAL_DELAY && health < HEALTH_MAX) {
        health = Math.min(HEALTH_MAX, health + HEALTH_REGEN * dt);
        updateHud();
    }
}

/* ---------- the charge quiz ---------- */

/* All from units 1 and 2: print, text, variables, maths, if/else,
   range loops and naming. Three are drawn at random each attempt. */
const QUESTION_BANK = [
    {
        prompt: 'What does this code show on the screen?',
        code: 'print("Hi")',
        options: ['Hi', '"Hi"', 'print', 'Nothing'],
        answer: 0,
        explain: 'print() shows what is inside the brackets. The quotes mark text; they are never shown.'
    },
    {
        prompt: 'Which line puts the number 7 inside a variable called score?',
        options: ['score = 7', '7 = score', 'score(7)', 'var score is 7'],
        answer: 0,
        explain: 'The name goes on the left of the equals sign, the value on the right.'
    },
    {
        prompt: 'What does this code show?',
        code: 'print(4 * 2)',
        options: ['4 * 2', '42', '8', '6'],
        answer: 2,
        explain: 'There are no quotes, so Python does the maths first and shows 8.'
    },
    {
        prompt: 'What does this code show?',
        code: 'name = "Ada"\nprint("Hello, " + name)',
        options: ['Hello, Ada', 'Hello, name', 'name', 'An error'],
        answer: 0,
        explain: 'Python swaps in what is inside the variable, so the text joins into Hello, Ada.'
    },
    {
        prompt: 'What does this code show?',
        code: 'age = 12\nif age > 10:\n    print("Big kid")\nelse:\n    print("Little kid")',
        options: ['Big kid', 'Little kid', 'Both lines', 'An error'],
        answer: 0,
        explain: '12 is greater than 10, so only the if branch runs.'
    },
    {
        prompt: 'What does this loop show?',
        code: 'for i in range(3):\n    print(i)',
        options: ['1 2 3', '0 1 2', '0 1 2 3', '3'],
        answer: 1,
        explain: 'range(3) counts 0, 1, 2: it starts at zero and stops before 3.'
    },
    {
        prompt: 'Which of these is a valid variable name in Python?',
        options: ['my score', '2cool', 'my_score', 'my-score'],
        answer: 2,
        explain: 'A name cannot start with a number or hold a space or a dash. Underscores are fine.'
    },
    {
        prompt: 'What does this code show?',
        code: 'print("2" + "3")',
        options: ['5', '23', '2 + 3', 'An error'],
        answer: 1,
        explain: 'The quotes make both values text, so + joins them together instead of adding.'
    }
];

let quizOpen = false;
let quizQuestions = [];
let quizProgress = 0;

function shuffled(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const swap = copy[i];
        copy[i] = copy[j];
        copy[j] = swap;
    }
    return copy;
}

function updatePips() {
    if (!quizPips) return;
    Array.from(quizPips.children).forEach((pip, index) => {
        pip.classList.toggle('on', index < quizProgress);
    });
}

function openQuiz() {
    if (!quizCard) return;
    if (blasterReady) {
        toast('Laser already charged — click the city to fire.');
        return;
    }

    quizQuestions = shuffled(QUESTION_BANK).slice(0, QUIZ_NEEDED);
    quizProgress = 0;
    quizOpen = true;
    closeCard();
    quizCard.hidden = false;
    quizCard.setAttribute('aria-hidden', 'false');
    updatePips();
    renderQuestion();
}

function closeQuiz() {
    if (!quizCard) return;
    quizOpen = false;
    quizCard.hidden = true;
    quizCard.setAttribute('aria-hidden', 'true');
}

function renderQuestion() {
    const question = quizQuestions[quizProgress];
    if (!question) return;

    if (quizPrompt) quizPrompt.textContent = question.prompt;
    if (quizCode) {
        if (question.code) {
            quizCode.textContent = question.code;
            quizCode.hidden = false;
        } else {
            quizCode.textContent = '';
            quizCode.hidden = true;
        }
    }
    if (quizFeedback) {
        quizFeedback.className = 'quiz-feedback';
        quizFeedback.textContent = '';
    }
    if (!quizOptions) return;
    quizOptions.innerHTML = '';

    let settled = false;

    question.options.forEach((option, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'quiz-option';
        button.textContent = option;

        button.addEventListener('click', () => {
            if (settled) return;

            if (index === question.answer) {
                settled = true;
                button.classList.add('correct');
                quizProgress += 1;
                updatePips();

                if (quizFeedback) {
                    quizFeedback.className = 'quiz-feedback good';
                    quizFeedback.textContent = quizProgress >= QUIZ_NEEDED
                        ? 'Laser core charged!'
                        : `Correct — cell ${quizProgress} of ${QUIZ_NEEDED} charged.`;
                }

                if (quizProgress >= QUIZ_NEEDED) {
                    window.setTimeout(powerUpBlaster, 700);
                } else {
                    window.setTimeout(renderQuestion, 800);
                }
                return;
            }

            /* a wrong answer never reveals the right one: try again */
            button.classList.add('wrong');
            if (quizFeedback) {
                quizFeedback.className = 'quiz-feedback bad';
                quizFeedback.textContent = 'Not quite. Read the code again and try once more.';
            }
            window.setTimeout(() => button.classList.remove('wrong'), 620);
        });

        quizOptions.appendChild(button);
    });
}

function powerUpBlaster() {
    blasterReady = true;
    closeQuiz();

    blasterBarrelMat.color.set(0x58f0ff);
    blasterEnergyMat.color.set(0x9dff4a);
    blasterGlow.material.opacity = 0.55;

    toast('Laser charged. Click the city or press F to fire.');
    updateHud();
}

if (quizCard) {
    const quizClose = quizCard.querySelector('[data-quiz-close]');
    if (quizClose) quizClose.addEventListener('click', closeQuiz);
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closeQuiz();
    });
}

/* F fires without reaching for the mouse */
window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key.toLowerCase() === 'f') fireLaser();
});

/* the swarm arrives a moment after the city is ready */
function startInvasion() {
    bugs.forEach((bug, index) => {
        spawnBug(bug);
        bug.cooldown = 0.4 + index * 0.2;
    });
    updateHud();
}

/* ---------- resize ---------- */

function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
}

window.addEventListener('resize', resize);

/* ---------- the neon district ----------

   A futuristic skyline reads by its lights more than by its shapes,
   so this block lights the city the way a night-time engine demo
   does: glowing pads on the roofs, antenna beacons, holographic
   boards floating over the plaza, and searchlights sweeping the
   towers. Everything is additive and batched — one draw call for
   the roof pads, one for the antennae, one for the beacons, one
   plane per board and a few cones — so the look costs almost
   nothing on top of the buildings. */

const NEON = [CYAN, BRAND, PURPLE];

/* lit pads on every roof tall enough to be seen from the street */
const padGeo = new THREE.PlaneGeometry(1, 1);
padGeo.rotateX(-Math.PI / 2);
const padMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false
});
padMat.userData.baseOpacity = 0.4;
glowMaterials.push(padMat);

const padItems = [];
Object.values(BUCKETS).forEach((bucket) => {
    bucket.items.forEach((b) => {
        if (b.h > 24) padItems.push(b);
    });
});

const roofPads = new THREE.InstancedMesh(padGeo, padMat, padItems.length);
roofPads.instanceMatrix.setUsage(THREE.StaticDrawUsage);
padItems.forEach((b, i) => {
    dummy.position.set(b.x, b.h + 0.35, b.z);
    dummy.rotation.set(0, b.rot, 0);
    dummy.scale.set(b.w * 0.82, 1, b.d * 0.82);
    dummy.updateMatrix();
    roofPads.setMatrixAt(i, dummy.matrix);
    roofPads.setColorAt(i, new THREE.Color(NEON[i % NEON.length]));
});
roofPads.instanceMatrix.needsUpdate = true;
if (roofPads.instanceColor) roofPads.instanceColor.needsUpdate = true;
scene.add(roofPads);

/* antennae and their red warning beacons, on the tallest blocks */
const spireGeo = new THREE.CylinderGeometry(0.18, 0.5, 1, 6);
spireGeo.translate(0, 0.5, 0);
const spireMat = new THREE.MeshStandardMaterial({
    color: 0x2c3f52,
    roughness: 0.5,
    metalness: 0.8
});
const tallOnes = padItems.slice().sort((a, b) => b.h - a.h).slice(0, 34);
const antennae = new THREE.InstancedMesh(spireGeo, spireMat, tallOnes.length);
const tips = [];
tallOnes.forEach((b, i) => {
    const h = between(7, 20);
    dummy.position.set(b.x, b.h, b.z);
    dummy.rotation.set(0, b.rot, 0);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    antennae.setMatrixAt(i, dummy.matrix);
    tips.push(b.x, b.h + h, b.z);
});
antennae.instanceMatrix.needsUpdate = true;
scene.add(antennae);

const tipGeo = new THREE.BufferGeometry();
tipGeo.setAttribute('position', new THREE.Float32BufferAttribute(tips, 3));
const tipMat = new THREE.PointsMaterial({
    color: 0xff5d5d,
    size: 3.4,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false
});
tipMat.userData.baseOpacity = 0.9;
glowMaterials.push(tipMat);
scene.add(new THREE.Points(tipGeo, tipMat));

/* holographic boards: neon lettering on clear glass, so the skyline
   keeps showing through the panels */
function boardTexture(title, line, accent) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, 512, 256);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.strokeRect(9, 9, 494, 238);
    ctx.globalAlpha = 0.55;
    ctx.strokeRect(22, 22, 468, 212);
    ctx.globalAlpha = 1;

    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 76px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(title, 256, 105, 430);
    ctx.font = '600 30px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(line, 256, 178, 430);

    /* corner ticks, the usual HUD detail */
    ctx.fillRect(9, 9, 54, 7);
    ctx.fillRect(9, 9, 7, 54);
    ctx.fillRect(449, 240, 54, 7);
    ctx.fillRect(496, 193, 7, 54);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

const BOARD_DATA = [
    { title: 'CODEVENT', line: 'BUILD · SHIP · LEARN', colour: '#8dff9a' },
    { title: 'PYTHON 3', line: 'UNIT 04 OPEN', colour: '#7fe4ff' },
    { title: 'LIVE QUIZ', line: 'JOIN THE CLASS', colour: '#d59bff' },
    { title: 'CLASS CODE', line: 'ASK YOUR TEACHER', colour: '#8dff9a' },
    { title: 'FUNCTIONS', line: 'LOOPS · LISTS', colour: '#7fe4ff' },
    { title: 'HQ', line: 'FLOOR 61', colour: '#ffe08a' }
];

const billboards = [];
BOARD_DATA.forEach((data) => {
    const texture = boardTexture(data.title, data.line, data.colour);
    if (!texture) return;

    const material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.FrontSide,
        toneMapped: false,
        fog: false
    });
    material.userData.baseOpacity = 0.85;
    glowMaterials.push(material);

    const angle = (billboards.length / BOARD_DATA.length) * Math.PI * 2 + 0.4;
    const radius = between(185, 275);
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;
    const y = between(62, 122);

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(74, 37), material);
    mesh.position.set(x, y, z);
    /* face the plaza, so every board is read from the street */
    mesh.lookAt(0, y, 0);
    scene.add(mesh);

    billboards.push({ mesh, baseY: y, phase: rnd() * Math.PI * 2 });
});

/* searchlights: wide cones that sweep the sky from the crown and
   from two of the outer towers */
const beams = [];

function addBeam(x, z, y, colour, tilt, speed, phase) {
    const material = new THREE.MeshBasicMaterial({
        color: colour,
        transparent: true,
        opacity: 0.07,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        fog: false
    });
    material.userData.baseOpacity = 0.07;
    glowMaterials.push(material);

    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.z = tilt;
    group.rotation.y = phase;

    const cone = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 13, 230, 18, 1, true),
        material
    );
    cone.position.y = 115;
    group.add(cone);
    scene.add(group);
    beams.push({ group, tilt, speed, phase });
}

addBeam(0, 0, 300, 0x8dff9a, 0.36, 0.16, 0);
addBeam(0, 0, 300, 0x7fe4ff, 0.42, -0.12, 2.1);
addBeam(0, 0, 300, 0xd59bff, 0.3, 0.09, 4.2);
addBeam(240, -210, 96, 0x7fe4ff, 0.34, 0.2, 1.3);
addBeam(-260, 190, 110, 0x8dff9a, 0.38, -0.17, 3.4);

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
    checkEntrance();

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

    /* the right arm lifts the blaster to aim just after a shot */
    aimBlend += ((aimTimer > 0 ? 1 : 0) - aimBlend) * Math.min(1, dt * 12);
    arms[1].rotation.x = arms[1].rotation.x * (1 - aimBlend) + (-1.48) * aimBlend;

    playerLight.position.set(player.position.x, player.position.y + 1.6, player.position.z);

    /* the shadow stays on the plaza and shrinks as the player rises */
    const height = player.position.y;
    shadow.position.set(player.position.x, 0.06, player.position.z);
    const shrink = THREE.MathUtils.clamp(1 - height * 0.25, 0.45, 1);
    shadow.scale.setScalar(shrink);
    shadow.material.opacity = 0.45 * shrink;

    /* ---- bugs, blaster and the shot in the air ---- */
    if (fireCooldown > 0) fireCooldown -= dt;
    if (aimTimer > 0) aimTimer -= dt;
    updateBeam(dt);
    updateBugs(dt);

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

    /* ---- neon district ---- */
    billboards.forEach((board, i) => {
        board.mesh.position.y = board.baseY + Math.sin(elapsed * 0.7 + board.phase) * 1.8;
        const flicker = 0.72 + Math.abs(Math.sin(elapsed * (1.1 + i * 0.17) + board.phase)) * 0.28;
        board.mesh.material.opacity = 0.85 * flicker * moodGlow;
    });

    beams.forEach((beam, i) => {
        beam.group.rotation.y = beam.phase + elapsed * beam.speed;
        beam.group.rotation.z = beam.tilt + Math.sin(elapsed * 0.5 + i) * 0.08;
    });

    roofPads.material.opacity = padMat.userData.baseOpacity
        * (0.78 + Math.sin(elapsed * 1.3) * 0.12) * moodGlow;
    tipMat.opacity = tipMat.userData.baseOpacity
        * (0.4 + Math.abs(Math.sin(elapsed * 2.1)) * 0.6) * moodGlow;

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
}

player.rotation.y = heading;
applyMood(DEFAULT_MOOD);
startInvasion();
resize();
frame();

requestAnimationFrame(() => {
    requestAnimationFrame(() => {
        loader.classList.add('done');
        loader.classList.add('ready');
        stage.classList.add('ready');
    });
});
