// The page loads this file at once, so it must not import three.

export interface Visitor {
  reducedMotion: boolean;
  saveData: boolean;
  hasWebGL2: () => boolean;
}

export function readVisitor(): Visitor {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return {
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    saveData: Boolean(connection?.saveData) || matchMedia("(prefers-reduced-data: reduce)").matches,
    hasWebGL2,
  };
}

// A browser without a usable graphics card draws WebGL on the CPU. That is too slow for the fur, so
// it counts as no WebGL2.
function hasWebGL2() {
  const gl = document
    .createElement("canvas")
    .getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return gl !== null;
}

/** Loads the 3D scene, or returns null when the page must keep the still picture. */
export async function loadScene<Scene>(
  visitor: Visitor,
  load: () => Promise<Scene>,
): Promise<Scene | null> {
  if (visitor.reducedMotion || visitor.saveData || !visitor.hasWebGL2()) return null;
  try {
    return await load();
  } catch (error) {
    console.warn("The 3D scene did not start. The still picture stays.", error);
    return null;
  }
}
