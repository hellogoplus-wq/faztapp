// Globe titik-titik (warna brand Fazt) dengan three.js. Kamera ortografis: 1 unit dunia = 1 piksel,
// jadi posisi di layar bisa dihitung langsung tanpa proyeksi perspektif.
import * as THREE from "three";

const VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vN;
  void main() {
    vUv = uv;
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uLand;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vN;
  const vec2 GRID = vec2(240.0, 120.0);
  void main() {
    vec2 g = vUv * GRID;
    vec2 cell = floor(g);
    vec2 f = fract(g) - 0.5;
    float land = texture2D(uLand, (cell + 0.5) / GRID).r;
    float d = length(f);
    float aa = max(fwidth(d), 0.02);
    float r = mix(0.16, 0.33, land);
    float dotA = 1.0 - smoothstep(r - aa, r + aa, d);
    vec3 n = normalize(vN);
    float light = 0.5 + 0.5 * max(dot(n, normalize(vec3(-0.35, 0.55, 0.8))), 0.0);
    vec3 base = vec3(0.02, 0.02, 0.42) * (0.75 + 0.35 * light);
    vec3 dotCol = mix(vec3(0.55, 0.62, 1.0), vec3(1.0), land);
    float strength = dotA * mix(0.22, 0.95, land) * light;
    float rim = pow(1.0 - max(n.z, 0.0), 2.4);
    vec3 col = base + dotCol * strength + vec3(0.45, 0.56, 1.0) * rim * 0.55;
    gl_FragColor = vec4(col, uOpacity);
  }
`;

/** Titik lat/lng di bola satuan, cocok dengan UV SphereGeometry + tekstur equirectangular. */
export function latLngToVec(lat: number, lng: number): THREE.Vector3 {
  const phi = ((lng + 180) / 360) * Math.PI * 2;
  const theta = ((90 - lat) / 180) * Math.PI;
  return new THREE.Vector3(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
}

/** Rotasi (x, y) yang membuat titik lat/lng menghadap kamera, sedikit di atas tengah globe. */
export function facingRotation(lat: number, lng: number, lift = 0.32) {
  const v = latLngToVec(lat, lng);
  const ry = Math.atan2(-v.x, v.z);
  const rx = Math.atan2(v.y, Math.hypot(v.x, v.z)) - lift;
  return { rx, ry };
}

export type Globe = {
  resize(w: number, h: number, cx: number, cy: number, radius: number): void;
  setRotation(rx: number, ry: number): void;
  render(): void;
  /** Posisi layar (piksel, relatif panggung) dari lat/lng pada rotasi tertentu; visible = di sisi depan. */
  screenOf(lat: number, lng: number, rx?: number, ry?: number): { x: number; y: number; visible: boolean };
  dispose(): void;
  canvas: HTMLCanvasElement;
};

export function createGlobe(landUrl: string, onReady: () => void): Globe | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: true });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
  camera.position.z = 1000;

  const tex = new THREE.TextureLoader().load(landUrl, () => onReady());
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uLand: { value: tex }, uOpacity: { value: 1 } },
    transparent: true,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), material);
  scene.add(mesh);

  let W = 1, H = 1, CX = 0, CY = 0, R = 1;
  const tmp = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, "XYZ");

  return {
    canvas: renderer.domElement,
    resize(w, h, cx, cy, radius) {
      W = w; H = h; CX = cx; CY = cy; R = radius;
      renderer.setSize(w, h, false);
      camera.left = -w / 2; camera.right = w / 2; camera.top = h / 2; camera.bottom = -h / 2;
      camera.updateProjectionMatrix();
      mesh.position.set(cx - w / 2, h / 2 - cy, 0);
      mesh.scale.setScalar(radius);
    },
    setRotation(rx, ry) {
      mesh.rotation.set(rx, ry, 0, "XYZ");
    },
    render() {
      renderer.render(scene, camera);
    },
    screenOf(lat, lng, rx = mesh.rotation.x, ry = mesh.rotation.y) {
      tmp.copy(latLngToVec(lat, lng)).applyEuler(euler.set(rx, ry, 0, "XYZ"));
      return { x: CX + tmp.x * R, y: CY - tmp.y * R, visible: tmp.z > 0.12 };
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      tex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      void W; void H;
    },
  };
}
