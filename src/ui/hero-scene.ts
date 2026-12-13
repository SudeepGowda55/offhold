/* eslint-disable */
// The home page world: a porcelain street grid on rose lacquer. A shopper's call leaves their
// home as a voice wave, runs back along the delivery route and finds their parcel at its status
// gate; the answer returns in lime. A labelled simulation runs on its own; the scroll story
// takes over the same objects for its four chapters.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { story, type SimState } from "./story-store";

const ROSE = new THREE.Color("#c8124a");
const LIME = new THREE.Color("#d4ff3a");
const STATUSES = ["new", "preparing", "ready", "indelivery", "delivered"] as const;
const STATUS_LABEL: Record<string, string> = { new: "New", preparing: "Preparing", ready: "Ready", indelivery: "In delivery", delivered: "Delivered" };
const GATE_T = [0.1, 0.3, 0.5, 0.7, 0.9];
const SAMPLES = 256;

function curveTexture(curve: THREE.Curve<THREE.Vector3>) {
  const data = new Float32Array(SAMPLES * 4);
  for (let i = 0; i < SAMPLES; i++) {
    const p = curve.getPointAt(i / (SAMPLES - 1));
    data.set([p.x, p.y, p.z, 1], i * 4);
  }
  const tex = new THREE.DataTexture(data, SAMPLES, 1, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const floorShader = {
  uniforms: { uTime: { value: 0 }, uRose: { value: ROSE.clone() }, uPulse: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec2 vXZ; varying vec3 vView;
    void main() { vec4 w = modelMatrix * vec4(position, 1.0); vXZ = w.xz; vView = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    uniform float uTime; uniform vec3 uRose; uniform float uPulse;
    varying vec2 vXZ; varying vec3 vView;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float gridLine(vec2 p, float w) { vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p); return 1.0 - min(min(g.x, g.y) / w, 1.0); }
    void main() {
      vec2 p = vXZ / 2.0;
      float streets = gridLine(p, 1.4);
      float fine = gridLine(p * 4.0, 0.8) * 0.25;
      // pulses running along random streets: city traffic, nothing more
      float row = floor(p.y + 0.5);
      float lane = hash(vec2(row, 3.1)) > 0.6 ? 1.0 : 0.0;
      float run = fract(p.x * 0.08 - uTime * 0.12 + hash(vec2(row, 7.7)) * 7.0);
      float near = 1.0 - smoothstep(0.0, 0.05, abs(fract(p.y + 0.5) - 0.5));
      float pulse = lane * smoothstep(0.97, 1.0, run) * near;
      float dist = length(vXZ) / 34.0;
      vec3 base = mix(uRose * 1.05, uRose * 0.42, smoothstep(0.1, 1.0, dist));
      // lacquer: a soft sheen band that follows the view angle
      vec3 v = normalize(vView);
      float sheen = pow(1.0 - abs(v.y), 3.0) * 0.35;
      vec3 col = base + sheen * vec3(1.0, 0.75, 0.82);
      col = mix(col, vec3(1.0, 0.86, 0.9), streets * 0.32 * (1.0 - dist));
      col += fine * 0.06;
      col = mix(col, vec3(0.83, 1.0, 0.23), pulse * 0.55);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
};

const routeShader = {
  uniforms: { uTime: { value: 0 }, uLit: { value: 0 }, uFrom: { value: 1 }, uWave: { value: -1 }, uDim: { value: 0 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform float uTime; uniform float uLit; uniform float uFrom; uniform float uWave; uniform float uDim;
    varying vec2 vUv;
    void main() {
      float t = vUv.x;
      vec3 white = vec3(1.0, 0.95, 0.97);
      vec3 lime = vec3(0.83, 1.0, 0.23);
      float lit = step(t, uLit);
      vec3 col = mix(white * 0.92, lime * 1.6, lit);
      float dash = step(0.5, fract(t * 90.0 - uTime * 0.6));
      col = mix(col, col * 0.75, (1.0 - lit) * dash * 0.4);
      float w = exp(-pow((t - uWave) * 40.0, 2.0));
      col += lime * w * 3.0;
      col = mix(col, vec3(0.35, 0.05, 0.15), uDim);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

const voiceShader = {
  uniforms: {
    uTime: { value: 0 }, uCurve: { value: null as THREE.Texture | null }, uBranch: { value: null as THREE.Texture | null },
    uFrom: { value: 1 }, uTo: { value: 0.7 }, uAmp: { value: 0 }, uBlocked: { value: 0 }, uPane: { value: 0.72 }, uPx: { value: 1 },
  },
  vertexShader: /* glsl */ `
    uniform float uTime; uniform sampler2D uCurve; uniform sampler2D uBranch; uniform float uFrom; uniform float uTo; uniform float uAmp;
    uniform float uBlocked; uniform float uPane; uniform float uPx;
    attribute float aSeed; attribute float aLane;
    varying float vAlpha; varying vec3 vCol;
    vec3 at(sampler2D c, float t) { return texture2D(c, vec2(clamp(t, 0.0, 1.0) * ${(SAMPLES - 1).toFixed(1)} / ${SAMPLES.toFixed(1)} + 0.5 / ${SAMPLES.toFixed(1)}, 0.5)).xyz; }
    void main() {
      float s = aSeed;
      float prog = fract(s * 13.7 + uTime * (0.22 + fract(s * 91.3) * 0.12));
      vec3 pos; float alpha;
      if (aLane < 0.5) {
        float t = mix(uFrom, uTo, prog);
        vec3 p = at(uCurve, t);
        vec3 q = at(uCurve, t + 0.004);
        vec3 tang = normalize(q - p + vec3(1e-4));
        vec3 side = normalize(cross(tang, vec3(0.0, 1.0, 0.0)));
        float wave = sin(prog * 38.0 - uTime * 7.0 + s * 2.0) * (0.25 + 0.75 * sin(prog * 3.1416));
        pos = p + vec3(0.0, 0.42 + wave * 0.38 * uAmp, 0.0) + side * (fract(s * 57.1) - 0.5) * 0.28 * uAmp;
        alpha = uAmp * smoothstep(0.0, 0.08, prog) * smoothstep(1.0, 0.85, prog);
        vCol = mix(vec3(1.0), vec3(0.83, 1.0, 0.23), prog);
      } else {
        // the branch to someone else's parcel: the wave breaks on the glass pane and scatters
        float t = mix(1.0, uPane, min(prog * 1.6, 1.0));
        vec3 p = at(uBranch, t);
        pos = p + vec3(0.0, 0.42 + sin(prog * 30.0 - uTime * 7.0) * 0.25, 0.0);
        float over = max(prog * 1.6 - 1.0, 0.0);
        vec3 dir = normalize(vec3(fract(s * 17.3) - 0.5, fract(s * 29.1) * 0.9, fract(s * 41.7) - 0.2));
        pos += dir * over * 3.0 + vec3(0.0, -over * over * 2.4, 0.0);
        alpha = uBlocked * smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.62, 1.0, prog));
        vCol = mix(vec3(1.0), vec3(1.0, 0.45, 0.62), step(0.001, over));
      }
      vAlpha = alpha;
      vec4 mv = modelViewMatrix * vec4(pos, 1.0);
      gl_PointSize = (3.0 + fract(s * 7.0) * 4.0) * uPx * (12.0 / -mv.z);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    varying float vAlpha; varying vec3 vCol;
    void main() { vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard; gl_FragColor = vec4(vCol * 1.4, vAlpha * smoothstep(0.5, 0.1, d)); }`,
};

const paneShader = {
  uniforms: { uTime: { value: 0 }, uHit: { value: 0 }, uShow: { value: 0 } },
  vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    uniform float uTime; uniform float uHit; uniform float uShow; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() {
      float fres = pow(1.0 - abs(dot(vN, vV)), 2.0);
      float edge = max(smoothstep(0.46, 0.5, abs(vUv.x - 0.5)), smoothstep(0.46, 0.5, abs(vUv.y - 0.5)));
      float ripple = uHit * (0.5 + 0.5 * sin(length(vUv - vec2(0.5, 0.35)) * 40.0 - uTime * 10.0)) * smoothstep(0.6, 0.0, length(vUv - vec2(0.5, 0.35)));
      vec3 col = vec3(1.0, 0.9, 0.94) * (0.25 + fres * 0.8) + vec3(1.0, 0.45, 0.62) * ripple + edge * vec3(1.0);
      gl_FragColor = vec4(col, uShow * (0.18 + fres * 0.35 + edge * 0.6 + ripple * 0.5));
    }`,
};

export type SceneHooks = {
  onSim?: (s: SimState) => void;
  labels?: (HTMLElement | null)[];
  onReady?: () => void;
};

export class HeroScene {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  private clock = new THREE.Timer();
  private raf = 0;
  private disposed = false;
  private route!: THREE.CatmullRomCurve3;
  private branch!: THREE.CatmullRomCurve3;
  private routeMat!: THREE.ShaderMaterial;
  private branchMat!: THREE.ShaderMaterial;
  private floorMat!: THREE.ShaderMaterial;
  private voiceMat!: THREE.ShaderMaterial;
  private paneMat!: THREE.ShaderMaterial;
  private gates: THREE.Mesh[] = [];
  private parcel!: THREE.Group;
  private parcelCore!: THREE.MeshStandardMaterial;
  private parcel2!: THREE.Group;
  private parcel2Core!: THREE.MeshStandardMaterial;
  private homeHalo!: THREE.Mesh;
  private confirmRing!: THREE.Mesh;
  private ease = { parcelT: GATE_T[3], amp: 0, lit: 0, cam: new THREE.Vector3(4, 15, 14), look: new THREE.Vector3(0, 0, 0), blocked: 0, halo: 0, p2: 0, cancel: 0 };
  private sim = { statusIdx: 3, cycle: 0, phaseStart: 0, phase: "idle" as SimState["phase"] };
  private frameTimes: number[] = [];
  private dpr = Math.min(devicePixelRatio, 1.5);
  private tmp = new THREE.Vector3();

  constructor(private canvas: HTMLCanvasElement, private hooks: SceneHooks = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.85;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = ROSE.clone().multiplyScalar(0.42);
    this.scene.fog = new THREE.Fog(ROSE.clone().multiplyScalar(0.42), 26, 52);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();
    this.build();
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.5, 0.35, 1.05));
    this.composer.addPass(new OutputPass());
    this.resize();
    addEventListener("resize", this.resize);
    this.raf = requestAnimationFrame(this.frame);
  }

  private build() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xffffff, 0x5a0020, 0.35));
    const key = new THREE.DirectionalLight(0xffffff, 0.9);
    key.position.set(-6, 12, 8);
    s.add(key);
    const rim = new THREE.DirectionalLight(0xff8fb0, 0.7);
    rim.position.set(8, 4, -10);
    s.add(rim);

    this.floorMat = new THREE.ShaderMaterial({ ...floorShader, uniforms: THREE.UniformsUtils.clone(floorShader.uniforms) });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);

    // The delivery route along streets (2-unit grid), from the store to the shopper's home.
    const R = (pts: number[][]) => new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0.05, z)), false, "catmullrom", 0.08);
    this.route = R([[-10, -6], [-6, -6], [-6, -2], [-2, -2], [-2, 2], [2, 2], [2, 0], [6, 0], [6, 4], [9, 4]]);
    this.branch = R([[-2, 2], [-2, 6], [-6, 6], [-6, 9]]);
    this.routeMat = new THREE.ShaderMaterial({ ...routeShader, uniforms: THREE.UniformsUtils.clone(routeShader.uniforms) });
    s.add(new THREE.Mesh(new THREE.TubeGeometry(this.route, 400, 0.08, 10, false), this.routeMat));
    this.branchMat = new THREE.ShaderMaterial({ ...routeShader, uniforms: THREE.UniformsUtils.clone(routeShader.uniforms) });
    s.add(new THREE.Mesh(new THREE.TubeGeometry(this.branch, 120, 0.06, 8, false), this.branchMat));

    // Porcelain city blocks on the grid, kept off the streets the route uses.
    const porcelain = new THREE.MeshPhysicalMaterial({ color: 0xe9cfd7, roughness: 0.38, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.6 });
    const blockGeo = new RoundedBoxGeometry(1.18, 1, 1.18, 2, 0.1);
    const cells: [number, number, number][] = [];
    const towerCells = ["-11,-7", "9,5", "-7,9"];
    for (let x = -17; x <= 17; x += 2) for (let z = -15; z <= 15; z += 2) {
      if (towerCells.includes(`${x},${z}`)) continue;
      const r = Math.abs((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1);
      const h = 0.12 + r * r * 1.1;
      cells.push([x, z, h]);
    }
    const blocks = new THREE.InstancedMesh(blockGeo, porcelain, cells.length);
    const m = new THREE.Matrix4();
    cells.forEach(([x, z, h], i) => {
      m.compose(new THREE.Vector3(x, h / 2, z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1));
      blocks.setMatrixAt(i, m);
    });
    s.add(blocks);

    // Store and home markers: taller white towers with a lime crown.
    const tower = (x: number, z: number, h: number) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new RoundedBoxGeometry(1.2, h, 1.2, 3, 0.16), porcelain);
      body.position.y = h / 2;
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 12, 48), new THREE.MeshStandardMaterial({ color: LIME, emissive: LIME, emissiveIntensity: 1.4 }));
      crown.rotation.x = Math.PI / 2;
      crown.position.y = h + 0.05;
      g.add(body, crown);
      g.position.set(x, 0, z);
      s.add(g);
      return g;
    };
    tower(-11, -7, 1.9);
    tower(9, 5, 1.4);
    tower(-7, 9, 1.2);

    this.homeHalo = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.04, 12, 96), new THREE.MeshStandardMaterial({ color: LIME, emissive: LIME, emissiveIntensity: 2, transparent: true, opacity: 0 }));
    this.homeHalo.rotation.x = Math.PI / 2;
    this.homeHalo.position.set(9, 0.08, 5);
    s.add(this.homeHalo);

    // Status gates: machined chrome rings standing across the route.
    const chrome = () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 0.14, emissive: LIME, emissiveIntensity: 0, clearcoat: 1 });
    GATE_T.forEach((t) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 18, 72), chrome());
      const p = this.route.getPointAt(t);
      const tan = this.route.getTangentAt(t);
      ring.position.set(p.x, 0.5, p.z);
      ring.lookAt(p.x + tan.x, 0.5, p.z + tan.z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 24), new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 0.25 }));
      base.position.set(p.x, 0.04, p.z);
      s.add(ring, base);
      this.gates.push(ring);
    });

    const parcel = (color: THREE.Color) => {
      const g = new THREE.Group();
      const glass = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.36, 0.46, 4, 0.08), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.06, transmission: 1, thickness: 0.4, ior: 1.45, metalness: 0, clearcoat: 1 }));
      const coreMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6 });
      const core = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.16, 0.22, 2, 0.04), coreMat);
      g.add(glass, core);
      this.scene.add(g);
      return { g, coreMat };
    };
    const p1 = parcel(new THREE.Color("#ffb21e"));
    this.parcel = p1.g;
    this.parcelCore = p1.coreMat;
    const p2 = parcel(new THREE.Color("#ffffff"));
    this.parcel2 = p2.g;
    this.parcel2Core = p2.coreMat;
    this.parcel2.visible = false;

    this.confirmRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.62, 64, 1, 0, 0.001), new THREE.MeshBasicMaterial({ color: LIME, side: THREE.DoubleSide, transparent: true }));
    this.confirmRing.rotation.x = -Math.PI / 2;
    s.add(this.confirmRing);

    // A glass pane across the branch: the line someone else's order sits behind.
    this.paneMat = new THREE.ShaderMaterial({ ...paneShader, uniforms: THREE.UniformsUtils.clone(paneShader.uniforms), transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.5), this.paneMat);
    const pp = this.branch.getPointAt(0.72);
    pane.position.set(pp.x, 0.75, pp.z);
    pane.lookAt(pp.x - 1, 0.75, pp.z);
    s.add(pane);

    const N = innerWidth < 700 ? 3000 : 6000;
    const geo = new THREE.BufferGeometry();
    const seeds = new Float32Array(N);
    const lanes = new Float32Array(N);
    for (let i = 0; i < N; i++) { seeds[i] = Math.random(); lanes[i] = i % 4 === 0 ? 1 : 0; }
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute("aLane", new THREE.BufferAttribute(lanes, 1));
    this.voiceMat = new THREE.ShaderMaterial({ ...voiceShader, uniforms: THREE.UniformsUtils.clone(voiceShader.uniforms), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.voiceMat.uniforms.uCurve.value = curveTexture(this.route);
    this.voiceMat.uniforms.uBranch.value = curveTexture(this.branch);
    const pts = new THREE.Points(geo, this.voiceMat);
    pts.frustumCulled = false;
    s.add(pts);
  }

  private resize = () => {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    // portrait screens: wider lens and a pulled-back camera so the route fits
    this.camera.fov = w / h < 0.8 ? 58 : 38;
    // keep the subject clear of the copy card on the right
    if (w / h >= 0.8) this.camera.setViewOffset(w, h, w * 0.14, 0, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.voiceMat.uniforms.uPx.value = h / 900 * this.dpr;
  };

  private simulate(now: number) {
    const s = this.sim;
    const t = now - s.phaseStart;
    if (s.phase === "idle" && t > 2.2) { s.phase = "ringing"; s.phaseStart = now; }
    else if (s.phase === "ringing" && t > 2.6) { s.phase = "answering"; s.phaseStart = now; }
    else if (s.phase === "answering" && t > 2.4) {
      s.phase = "idle";
      s.phaseStart = now;
      if (++s.cycle % 2 === 0) s.statusIdx = (s.statusIdx + 1) % STATUSES.length;
    } else return;
    this.hooks.onSim?.({ caller: "Noura (fake)", order: 1046, status: STATUS_LABEL[STATUSES[s.statusIdx]], phase: s.phase });
  }

  private frame = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    this.clock.update();
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const now = this.clock.getElapsed();
    this.adapt(dt);
    const e = this.ease;
    const k = 1 - Math.pow(0.002, dt);
    const ch = story.chapter;
    const auto = ch < -0.5;
    if (auto) this.simulate(now);

    // targets for this frame, from the simulation or from the story chapter
    const portrait = this.camera.aspect < 0.8;
    let parcelT = GATE_T[this.sim.statusIdx];
    let amp = this.sim.phase === "ringing" ? 1 : this.sim.phase === "answering" ? 0.55 : 0.08;
    let cam = portrait ? new THREE.Vector3(1, 28, 20) : new THREE.Vector3(4, 15, 14);
    let look = new THREE.Vector3(-1, 0, 0.5);
    let blocked = 0, halo = 0, p2 = 0, cancel = 0, lit = this.sim.phase === "answering" ? 1 : 0;
    if (!auto) {
      const c = Math.round(Math.min(Math.max(ch, 0), 3));
      parcelT = GATE_T[3];
      amp = 0.15;
      if (c === 0) { halo = 1; amp = 0.25; cam = portrait ? new THREE.Vector3(14, 14, 22) : new THREE.Vector3(14, 7, 13); look = new THREE.Vector3(7, 0, 3); }
      if (c === 1) { amp = 1; lit = 1; cam = portrait ? new THREE.Vector3(6, 20, 22) : new THREE.Vector3(8, 9, 14); look = new THREE.Vector3(3, 0, 1); }
      if (c === 2) { p2 = 1; cancel = Math.min(Math.max((ch - 2) * 2.2, 0), 1); amp = 0.4; cam = portrait ? new THREE.Vector3(-6, 16, 14) : new THREE.Vector3(-4, 7, 6); look = new THREE.Vector3(-8, 0, -5); }
      if (c === 3) { blocked = 1; amp = 0.1; cam = portrait ? new THREE.Vector3(2, 18, 22) : new THREE.Vector3(3, 8, 15); look = new THREE.Vector3(-3, 0, 4); }
    }
    e.parcelT += (parcelT - e.parcelT) * k * 0.6;
    e.amp += (amp - e.amp) * k;
    e.lit += (lit - e.lit) * k;
    e.blocked += (blocked - e.blocked) * k;
    e.halo += (halo - e.halo) * k;
    e.p2 += (p2 - e.p2) * k;
    e.cancel += (cancel - e.cancel) * k;
    e.cam.lerp(cam, k * 0.5);
    e.look.lerp(look, k * 0.5);
    this.camera.position.copy(e.cam).add(this.tmp.set(Math.sin(now * 0.15) * 0.5, Math.sin(now * 0.21) * 0.25, 0));
    this.camera.lookAt(e.look);

    const ptPos = this.route.getPointAt(e.parcelT);
    this.parcel.position.set(ptPos.x, 0.5 + Math.sin(now * 2) * 0.04, ptPos.z);
    this.parcel.rotation.y = now * 0.4;
    const gateIdx = GATE_T.findIndex((g) => Math.abs(g - e.parcelT) < 0.03);
    const statusColor = ["#ffffff", "#ffb21e", "#7cd3ff", "#d4ff3a", "#22d39a"][Math.max(gateIdx, 0)];
    this.parcelCore.color.lerp(new THREE.Color(statusColor), k);
    this.parcelCore.emissive.copy(this.parcelCore.color);

    this.gates.forEach((g, i) => {
      const mat = g.material as THREE.MeshPhysicalMaterial;
      const on = GATE_T[i] <= e.parcelT + 0.02 ? 1 : 0;
      mat.emissiveIntensity += ((on ? 0.9 + e.lit * 1.4 * (i === gateIdx ? 1 : 0.3) : 0) - mat.emissiveIntensity) * k;
      g.rotation.z = now * 0.3 * (on ? 1 : 0.2);
      const lbl = this.hooks.labels?.[i];
      if (lbl) {
        this.tmp.copy(g.position).setY(1.15).project(this.camera);
        const visible = this.tmp.z < 1 && Math.abs(this.tmp.x) < 1.1 && Math.abs(this.tmp.y) < 1.1;
        lbl.style.transform = `translate(${(this.tmp.x * 0.5 + 0.5) * innerWidth}px, ${(-this.tmp.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
        lbl.style.opacity = visible ? "1" : "0";
        lbl.classList.toggle("lit", on === 1);
      }
    });

    // the second parcel: a new order at the first gate that gets cancelled after two "yes" beats
    const g0 = this.route.getPointAt(0.04);
    this.parcel2.visible = e.p2 > 0.02;
    this.parcel2.position.set(g0.x, 0.5, g0.z);
    this.parcel2.scale.setScalar(Math.max(1.6 * e.p2 * (1 - e.cancel * 0.45), 0.001));
    this.parcel2Core.color.set(e.cancel > 0.95 ? "#17040c" : "#ffffff");
    this.parcel2Core.emissiveIntensity = e.cancel > 0.95 ? 0 : 1.6;
    this.confirmRing.position.set(g0.x, 0.07, g0.z);
    this.confirmRing.geometry.dispose();
    this.confirmRing.geometry = new THREE.RingGeometry(0.6, 0.7, 64, 1, 0, Math.max(e.cancel, 0.001) * Math.PI * 2);
    (this.confirmRing.material as THREE.MeshBasicMaterial).opacity = e.p2;

    (this.homeHalo.material as THREE.MeshStandardMaterial).opacity = e.halo;
    this.homeHalo.scale.setScalar(1 + Math.sin(now * 3) * 0.06 * e.halo);

    const u = this.voiceMat.uniforms;
    u.uTime.value = now;
    u.uAmp.value = e.amp;
    u.uFrom.value = 1;
    u.uTo.value = e.parcelT + 0.02;
    u.uBlocked.value = e.blocked;
    this.routeMat.uniforms.uTime.value = now;
    this.routeMat.uniforms.uLit.value = e.parcelT;
    this.routeMat.uniforms.uWave.value = e.lit > 0.5 ? 1 - ((now * 0.5) % 1) * (1 - e.parcelT) : -1;
    this.branchMat.uniforms.uTime.value = now;
    this.branchMat.uniforms.uLit.value = 0;
    this.branchMat.uniforms.uDim.value = 0.25 - e.blocked * 0.25;
    this.paneMat.uniforms.uTime.value = now;
    this.paneMat.uniforms.uShow.value = 0.25 + e.blocked * 0.75;
    this.paneMat.uniforms.uHit.value = e.blocked;
    this.floorMat.uniforms.uTime.value = now;

    this.composer.render(dt);
    if (this.hooks.onReady) { this.hooks.onReady(); this.hooks.onReady = undefined; }
  };

  // Step the pixel ratio down when frames stay slow.
  private adapt(dt: number) {
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    if (avg > 0.022 && this.dpr > 0.75) {
      this.dpr = Math.max(0.75, this.dpr - 0.25);
      this.renderer.setPixelRatio(this.dpr);
      this.resize();
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    removeEventListener("resize", this.resize);
    this.renderer.dispose();
  }
}
