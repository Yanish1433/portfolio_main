"use client";

// A different temple on each floating rock (skyTemples.ts). Two draw calls for all of them: the body (a standard
// material with vertex colours, gilt with a little metal) and the glow (doorways, windows, butter lamps).
// Both follow their rock with the SAME bob + orbit as the rock and its leaves (floatMotion.ts, fed with the rock's own
// matrix in `uRockM[]`), and read the town's clock (`skyUniforms.uT`): sunlit by day, warm doorways, flickering lamps
// and gilt that catches the light at night. Uniforms only: nothing here toggles after load (no shader-compile lag).
import { useMemo } from "react";
import * as THREE from "three";
import { timeUniform } from "./materials";
import { skyUniforms } from "./Sky";
import { FLOAT_MOTION_GLSL } from "./floatMotion";
import { FLOAT_ROCKS, floatRockMatrices } from "./islandGeo";
import { LITE_TEMPLES, buildSkyTemples } from "./skyTemples";

const ROCKS = FLOAT_ROCKS.length;

function bodyMaterial(matrices: THREE.Matrix4[]) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = timeUniform;
    sh.uniforms.uT = skyUniforms.uT;
    sh.uniforms.uRockM = { value: matrices };
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float aRock;
        attribute float aGilt;
        uniform float uTime;
        uniform mat4 uRockM[${ROCKS}];
        varying float vGilt;
        varying float vPh;
        ${FLOAT_MOTION_GLSL}`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
        mat4 rockM = uRockM[int(aRock + 0.5)];
        objectNormal = normalize(mat3(rockM) * objectNormal);`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vGilt = aGilt;
        vPh = aRock;`,
      )
      .replace(
        "#include <project_vertex>",
        `vec4 mvPosition = modelViewMatrix * vec4(floatMotion(transformed, rockM, uTime), 1.0);
        gl_Position = projectionMatrix * mvPosition;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime;
        uniform float uT;
        varying float vGilt;
        varying float vPh;`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.36, vGilt);`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.6, vGilt);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * uT * vec3(0.15, 0.16, 0.24); // moonlit: the rocks sit far from the town's lights
        totalEmissiveRadiance += vGilt * smoothstep(0.1, 0.7, uT) * vec3(0.26, 0.16, 0.06) * (0.62 + 0.22 * sin(uTime * 2.6 + vPh * 4.0) + 0.1 * sin(uTime * 6.1 + vPh * 2.0));`,
      );
  };
  m.customProgramCacheKey = () => "sky-temples";
  return m;
}

const glowVertex = /* glsl */ `
attribute vec3 aCol;
attribute float aLit;
attribute float aSeed;
attribute float aRock;
uniform float uTime;
uniform mat4 uRockM[${ROCKS}];
varying vec3 vCol;
varying float vLit;
varying float vSeed;
#include <fog_pars_vertex>
${FLOAT_MOTION_GLSL}
void main() {
  vCol = aCol;
  vLit = aLit;
  vSeed = aSeed;
  vec4 mvPosition = modelViewMatrix * vec4(floatMotion(position, uRockM[int(aRock + 0.5)], uTime), 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const glowFragment = /* glsl */ `
uniform float uT;
uniform float uTime;
varying vec3 vCol;
varying float vLit;
varying float vSeed;
#include <fog_pars_fragment>
void main() {
  float k = smoothstep(0.1, 0.6, uT) * step(0.001, vLit);
  float fl = 0.88 + 0.12 * sin(uTime * (5.0 + vSeed * 4.0) + vSeed * 40.0) + 0.07 * sin(uTime * 13.7 + vSeed * 17.0);
  vec3 night = vec3(1.0, 0.46, 0.15) * vLit * fl;
  gl_FragColor = vec4(mix(vCol, night, k), 1.0);
  #include <fog_fragment>
  #include <colorspace_fragment>
}`;

function glowMaterial(matrices: THREE.Matrix4[]) {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uT: { value: 0 }, uRockM: { value: matrices } }]);
  uniforms.uTime = timeUniform;
  uniforms.uT = skyUniforms.uT;
  return new THREE.ShaderMaterial({ uniforms, vertexShader: glowVertex, fragmentShader: glowFragment, fog: true, toneMapped: false, side: THREE.DoubleSide });
}

export default function SkyTemples({ lite }: { lite: boolean }) {
  const { body, glow, bodyMat, glowMat } = useMemo(() => {
    const t = buildSkyTemples();
    // phones show only the first five rocks: just draw their share of the one merged geometry
    if (lite) {
      t.body.setDrawRange(0, t.bodyEnd[LITE_TEMPLES - 1]);
      t.glow.setDrawRange(0, t.glowEnd[LITE_TEMPLES - 1]);
    }
    const matrices = floatRockMatrices(ROCKS);
    return { body: t.body, glow: t.glow, bodyMat: bodyMaterial(matrices), glowMat: glowMaterial(matrices) };
  }, [lite]);
  return (
    <group>
      <mesh geometry={body} material={bodyMat} frustumCulled={false} />
      <mesh geometry={glow} material={glowMat} frustumCulled={false} />
    </group>
  );
}
