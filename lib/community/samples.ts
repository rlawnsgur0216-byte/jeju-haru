// 커뮤니티 예시 글(data/sample-posts.json). 실제 사용자 글이 아니라 화면에 '예시'로 표시한다.
import { z } from "zod";
import raw from "@/data/sample-posts.json";

const PhotoSchema = z.object({
  src: z.string().startsWith("/samples/"),
  alt: z.string(),
  author: z.string(),
  license: z.string(),
  license_url: z.string().url(),
  source_url: z.string().url(),
});

const SampleSchema = z.object({
  id: z.string(),
  tag_type: z.enum(["event", "market", "place", "free"]),
  tag_ref: z.string().nullable(),
  tag_name: z.string().nullable(),
  body: z.string(),
  photos: z.array(PhotoSchema).max(4),
});

export const SampleFileSchema = z.object({
  note: z.string(),
  last_verified: z.string(),
  verified: z.boolean(),
  source_url: z.string().url(),
  posts: z.array(SampleSchema),
});

export type SamplePost = z.infer<typeof SampleSchema>;
export type SamplePhoto = z.infer<typeof PhotoSchema>;

export const samplePosts: SamplePost[] = SampleFileSchema.parse(raw).posts;
