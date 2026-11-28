// The weather meshes mount `visible={false}`, and renderer.compile / the shadow pass skip invisible objects, so each
// would link its program on the first rain / mist. They register here so the warm-up can show them for one pass.
import { useEffect, type RefObject } from "react";
import type * as THREE from "three";

export const weatherWarmTargets: THREE.Object3D[] = [];

export function useWarmTarget(ref: RefObject<THREE.Object3D | null>) {
  useEffect(() => {
    const o = ref.current;
    if (!o) return;
    weatherWarmTargets.push(o);
    return () => {
      const i = weatherWarmTargets.indexOf(o);
      if (i >= 0) weatherWarmTargets.splice(i, 1);
    };
  }, [ref]);
}
