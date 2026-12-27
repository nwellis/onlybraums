export type Random = () => number;

// The same seed gives the same strands on each visit, so the still picture matches the live scene.
export function createRandom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}
