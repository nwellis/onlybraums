import { getCollection, getEntry } from "astro:content";

/** All blog posts with their writers, newest first. */
export const getPosts = async () => {
  const posts = await getCollection("blog");
  posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
  return Promise.all(
    posts.map(async (post) => ({ post, writer: (await getEntry(post.data.author)).data })),
  );
};
