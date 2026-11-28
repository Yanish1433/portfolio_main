"use client";

// Bagh-Chal (step36): the carved stone board west of the west pati, brass tigers on its corners, and the game (lazy) when someone presses Play.
// Idle cost: 2 draw calls (board + the 4 tigers). While playing: + goats, glowing dots and dust = 5 at most. No new lights, no new program-changing
// flags: plain MeshStandardMaterials (the same flags every frame), the goats / dots / dust are hidden with `visible` + `count`, never by toggling a material,
// and a warm hook (via the pottery warm registry, which Warmup already calls) compiles them behind the loading screen.
import { lazy, Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useWorld } from "@/store/world";
import { play } from "@/lib/sound";
import { playerPos } from "../input";
import { danceClock } from "../dance/danceWarm";
import { getEnvironment } from "../nepal/materials";
import { registerPotteryWarm } from "../pottery/potteryWarm";
import { engine } from "./engine";
import { buildBoardGeometry, buildDotGeometry, buildDustGeometry, buildGoatGeometry, buildTigerGeometry } from "./geometry";
import { BAGH, FAR, NEAR, TOP, pointXZ } from "./spot";
import { MAX_DOTS, MAX_DUST, Pieces, type Cue, type Rig } from "./pieces";
import { GOATS_TOTAL, TIGERS } from "./rules";
import { bagh, hydrate, useBagh } from "./store";
import { buildBoardTextures } from "./textures";

const BaghChalGame = lazy(() => import("./BaghChalGame"));

const SOUND: Record<Cue, string> = { slide: "bc.slide", place: "bc.place", land: "bc.place", capture: "bc.drum" };

function makeRig(gl: THREE.WebGLRenderer, lite: boolean) {
  const aniso = Math.min(gl.capabilities.getMaxAnisotropy(), lite ? 4 : 8);
  const tex = buildBoardTextures(lite ? 512 : 1024, aniso);
  const boardMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  if (tex) {
    boardMat.map = tex.map;
    boardMat.normalMap = tex.normal;
    boardMat.normalScale.set(1.1, 1.1);
    boardMat.roughnessMap = tex.rough;
  }
  const env = getEnvironment(gl);
  const brass = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.88, roughness: 0.3, envMap: env, envMapIntensity: 0.85 });
  const wood = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.74 });
  const glow = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.88, depthWrite: false, toneMapped: false });
  const clay = new THREE.MeshStandardMaterial({ color: "#d8ccb6", roughness: 1, metalness: 0 });

  const geos = { board: buildBoardGeometry(), tiger: buildTigerGeometry(), goat: buildGoatGeometry(), dot: buildDotGeometry(), dust: buildDustGeometry() };
  const board = new THREE.Mesh(geos.board, boardMat);
  board.name = "baghchal-board";
  board.position.set(BAGH.x, 0, BAGH.z);
  board.receiveShadow = true;
  board.castShadow = true;
  // the pieces live in world coordinates (Pieces writes world positions), so the instanced meshes stay at the origin
  const tigers = new THREE.InstancedMesh(geos.tiger, brass, TIGERS);
  const goats = new THREE.InstancedMesh(geos.goat, wood, GOATS_TOTAL);
  const dots = new THREE.InstancedMesh(geos.dot, glow, MAX_DOTS);
  const dust = new THREE.InstancedMesh(geos.dust, clay, MAX_DUST);
  tigers.name = "baghchal-tigers";
  goats.name = "baghchal-goats";
  dots.name = "baghchal-dots";
  dust.name = "baghchal-dust";
  for (const m of [tigers, goats, dots, dust]) {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.raycast = () => {}; // taps are resolved by maths (layout.pickPoint), never by the scene raycaster
  }
  tigers.castShadow = goats.castShadow = true;
  tigers.receiveShadow = goats.receiveShadow = true;
  dots.renderOrder = 3;
  dots.castShadow = dust.castShadow = false;
  board.raycast = () => {};
  const rig: Rig = { tigers, goats, dots, dust };
  const pieces = new Pieces(rig);
  const dispose = () => {
    Object.values(geos).forEach((g) => g.dispose());
    [boardMat, brass, wood, glow, clay].forEach((m) => m.dispose());
    tex?.dispose();
  };
  return { board, rig, pieces, dispose };
}

export default function BaghChal({ reducedMotion, lite }: { reducedMotion: boolean; lite: boolean }) {
  const { gl, scene, camera } = useThree();
  const made = useMemo(() => makeRig(gl as unknown as THREE.WebGLRenderer, lite), [gl, lite]);
  const { board, rig, pieces } = made;
  const everOpened = useRef(false);
  const phase = useBagh((s) => s.phase);
  if (phase !== "off") everOpened.current = true;

  useEffect(() => () => made.dispose(), [made]);
  useEffect(() => {
    pieces.reduced = reducedMotion;
  }, [pieces, reducedMotion]);

  // pieces <-> store: the saved game (if any) is set up once, a reset puts every piece straight where the state says, a move animates
  useEffect(() => {
    engine.pieces = pieces;
    hydrate();
    pieces.reset(useBagh.getState().game);
    pieces.onCue = (cue) => play(SOUND[cue]);
    let resetSeq = useBagh.getState().resetSeq;
    let eventSeq = useBagh.getState().event?.seq ?? 0;
    const off = useBagh.subscribe((s) => {
      if (s.resetSeq !== resetSeq) {
        resetSeq = s.resetSeq;
        eventSeq = s.event?.seq ?? 0;
        pieces.reset(s.game);
        engine.busyUntil = 0;
      } else if (s.event && s.event.seq !== eventSeq) {
        eventSeq = s.event.seq;
        engine.busyUntil = performance.now() + pieces.apply(s.event.move) * 1000;
      }
    });
    return () => {
      off();
      if (engine.pieces === pieces) engine.pieces = null;
      pieces.onCue = null;
    };
  }, [pieces]);

  // behind the loading screen: show the hidden meshes, compile (and draw one frame, for the shadow programs), hide them again
  useEffect(
    () =>
      registerPotteryWarm(() => {
        const prev = [rig.goats, rig.dots, rig.dust].map((m) => ({ m, v: m.visible, c: m.count }));
        for (const { m } of prev) {
          m.visible = true;
          m.count = Math.max(1, m.count);
        }
        try {
          (gl as unknown as THREE.WebGLRenderer).render(scene, camera);
        } catch {
          /* the warm-up's own compile still runs */
        }
        return () => {
          for (const p of prev) {
            p.m.visible = p.v;
            p.m.count = p.c;
          }
        };
      }),
    [rig, gl, scene, camera],
  );

  // ?debug only: a hook for the automated browser checks (project a point to the screen, ask the AI for a move, draw-call count)
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("debug")) return;
    const w = window as unknown as { __bagh?: unknown };
    w.__bagh = {
      store: useBagh,
      bagh,
      screen: (p: number) => {
        const [x, z] = pointXZ(p);
        const v = new THREE.Vector3(x, TOP + 0.12, z).project(camera);
        const r = (gl as unknown as THREE.WebGLRenderer).domElement.getBoundingClientRect();
        return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
      },
      suggest: async () => {
        const ai = await import("./ai");
        const s = useBagh.getState();
        return ai.chooseMove(s.game, "hard", { budgetMs: 250, rng: () => 0.5 });
      },
      diag: () => {
        const w = useWorld.getState();
        return { d: Math.hypot(playerPos.x - BAGH.x, playerPos.z - BAGH.z), loaded: w.loaded, char: w.character, picker: w.pickerOpen, cam: w.cameraMode, cinema: w.cinema, dance: danceClock.active };
      },
      calls: () => (gl as unknown as THREE.WebGLRenderer).info.render.calls,
      visible: () => [board, rig.tigers, rig.goats, rig.dots, rig.dust].filter((m) => m.visible).length,
    };
    return () => {
      delete w.__bagh;
    };
  }, [camera, gl, board, rig]);

  // walk-up check at ~7 Hz, pieces animation every frame while something moves; the game is paused when the visitor leaves or a mode takes over
  const acc = useRef(0);
  useFrame((_, dt) => {
    if (pieces.animating || useBagh.getState().phase !== "off") pieces.update(Math.min(dt, 0.05));
    acc.current += dt;
    if (acc.current < 0.14) return;
    acc.current = 0;
    const w = useWorld.getState();
    const d = Math.hypot(playerPos.x - BAGH.x, playerPos.z - BAGH.z);
    const allowed = w.loaded && !!w.character && !w.pickerOpen && w.cameraMode === "follow" && !w.cinema && !danceClock.active;
    const g = useBagh.getState();
    if (g.phase !== "off" && (!allowed || d > FAR)) bagh.exit(); // walking away (or the dance, cinema, 360) pauses it; the game waits
    const near = allowed && d < NEAR && g.phase === "off";
    if (near !== g.near) g.set({ near });
  });

  return (
    <>
      <primitive object={board} />
      <primitive object={rig.tigers} />
      <primitive object={rig.goats} />
      <primitive object={rig.dots} />
      <primitive object={rig.dust} />
      {everOpened.current && (
        <Suspense fallback={null}>
          <BaghChalGame pieces={pieces} reducedMotion={reducedMotion} />
        </Suspense>
      )}
    </>
  );
}

