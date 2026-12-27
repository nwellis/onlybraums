import type { PoroPlace } from "./poro";

// The height of the page header sets the size of the picture, and its width only shows more or less
// of the sides. The still picture with object-fit: cover does the same, so both match at each width.
// SceneHeader.astro keeps the header wide enough for the mustache and the poros.
export interface Layout {
  cameraZ: number;
  /** Moves the view down. Below 0 the scene goes down, to make room for the title. */
  drop: number;
  /** The width of the background glow, for a height of 1. */
  glow: number;
  /** One poro for each place. */
  places: PoroPlace[];
}

export interface SceneSetup {
  /** Shows the large mustache above the poros. */
  mustache: boolean;
  /** Gives each poro a necktie. */
  neckties: boolean;
  wide: Layout;
  phone: Layout;
}

const WIDE = { cameraZ: 16.2, drop: -0.28, glow: 1.53 };
const PHONE = { cameraZ: 18, drop: -0.4, glow: 0.7 };

/** Each scene has still pictures with its name in public/assets/scene. */
export const SCENES = {
  home: {
    mustache: true,
    neckties: false,
    wide: {
      ...WIDE,
      places: [
        { x: -2.75, z: 0.2, scale: 0.84 },
        { x: -1.4, z: 1.7, scale: 0.6 },
        { x: 0, z: 0.9, scale: 0.8 },
        { x: 1.35, z: 1.8, scale: 0.55 },
        { x: 2.75, z: 0.1, scale: 0.9 },
      ],
    },
    phone: {
      ...PHONE,
      places: [
        { x: -1.95, z: 0.2, scale: 0.88 },
        { x: 0, z: 1.2, scale: 0.8 },
        { x: 1.95, z: 0.1, scale: 0.94 },
      ],
    },
  },
  careers: {
    mustache: false,
    neckties: true,
    wide: {
      ...WIDE,
      places: [
        { x: -3, z: 0, scale: 1.16 },
        { x: 0, z: 0.7, scale: 1.2 },
        { x: 3, z: 0, scale: 1.1 },
      ],
    },
    phone: {
      ...PHONE,
      places: [
        { x: -1.75, z: -0.6, scale: 1.05 },
        { x: 0, z: 1.2, scale: 1.1 },
        { x: 1.75, z: -0.6, scale: 1 },
      ],
    },
  },
  lost: {
    mustache: false,
    neckties: false,
    wide: { ...WIDE, places: [{ x: 0, z: 0.6, scale: 1.1, turn: -0.5 }] },
    phone: { ...PHONE, places: [{ x: 0, z: 0.6, scale: 1.2, turn: -0.5 }] },
  },
} satisfies Record<string, SceneSetup>;

export type SceneName = keyof typeof SCENES;
