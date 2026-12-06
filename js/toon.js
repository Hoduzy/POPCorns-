// 툰 셰이딩 재료와 인버티드 헐 외곽선 유틸리티
import * as THREE from 'three';

export const OUTLINE_COLOR = 0x3a2e28;

// 4단계 그라데이션 맵 (MeshToonMaterial 용)
function makeGradientMap(steps) {
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  });
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export const gradientMap = makeGradientMap([95, 160, 215, 255]);

export function toon(color, opts = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap, ...opts });
}

// 법선 방향으로 정점을 밀어낸 뒷면(BackSide)만 그리는 외곽선 재질.
// InstancedMesh 에서도 동작하도록 instanceMatrix 를 직접 적용한다.
const outlineCache = new Map();
export function outlineMaterial(thickness = 0.02) {
  const key = thickness.toFixed(4);
  if (outlineCache.has(key)) return outlineCache.get(key);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      thick: { value: thickness },
      color: { value: new THREE.Color(OUTLINE_COLOR) },
    },
    vertexShader: /* glsl */ `
      uniform float thick;
      void main() {
        vec4 p = vec4(position + normalize(normal) * thick, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      void main() { gl_FragColor = vec4(color, 1.0); }`,
    side: THREE.BackSide,
  });
  outlineCache.set(key, mat);
  return mat;
}

// 메시에 외곽선 자식을 붙인다.
export function addOutline(mesh, thickness = 0.02) {
  const o = new THREE.Mesh(mesh.geometry, outlineMaterial(thickness));
  o.castShadow = false;
  o.receiveShadow = false;
  o.raycast = () => {};
  mesh.add(o);
  return o;
}

// 툰 메시 + 외곽선 + 그림자를 한 번에
export function toonMesh(geometry, color, { outline = 0.02, cast = true, receive = true, matOpts } = {}) {
  const m = new THREE.Mesh(geometry, toon(color, matOpts));
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (outline) addOutline(m, outline);
  return m;
}

// 외곽선이 붙은 InstancedMesh. 외곽선은 같은 instanceMatrix 버퍼를 공유한다.
export function instancedToon(geometry, material, count, outline = 0.1) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const o = new THREE.InstancedMesh(geometry, outlineMaterial(outline), count);
  o.instanceMatrix = mesh.instanceMatrix;
  o.frustumCulled = false;
  mesh.userData.outline = o;
  return { mesh, outline: o };
}
