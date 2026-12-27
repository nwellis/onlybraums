// The sizes that scripts/make-braum-pictures.ts makes.
export const PICTURE_WIDTHS = [480, 960] as const;

export const pictureUrl = (image: string, width: number) =>
  `/assets/braums/${image}-${width}.webp`;
