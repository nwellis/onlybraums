import { existsSync } from "node:fs";
import { defineCollection, z } from "astro:content";
import { PICTURE_WIDTHS, pictureUrl } from "../pictures";

const stat = z.object({ label: z.string().min(1), value: z.string().min(1) }).strict();

const braumCollection = defineCollection({
  type: "content",
  schema: z
    .object({
      name: z.string(),
      // The picture name without size, such as "ashe" for ashe-480.webp.
      image: z.string().superRefine((image, context) => {
        for (const width of PICTURE_WIDTHS) {
          const file = `public${pictureUrl(image, width)}`;
          if (!existsSync(file)) {
            context.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Missing picture file: ${file}`,
            });
          }
        }
      }),
      teaser: z.string(),
      tags: z.array(z.string()),
      stats: z.array(stat).length(3).optional(),
      effect: z.enum(["gloop", "frost"]).optional(),
      shine: z
        .string()
        .regex(/^#[0-9a-f]{6}$/i, "Use a hex color such as #B441A8")
        .optional(),
    })
    .strict(),
});

const jobCollections = defineCollection({
  type: "content",
  schema: z.object({
    title: z.string(),
    description: z.string(),
  }),
});

export const collections = {
  braum: braumCollection,
  job: jobCollections,
};
