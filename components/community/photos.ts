"use client";
// 글 사진: 올리기 전에 기기에서 긴 변 1280px JPG로 줄인다. 캔버스로 다시 그리면 사진 속 위치정보(EXIF GPS)·촬영 기기 정보가 모두 빠진다.
// 저장소(post-photos)는 비공개라, 화면에 보일 때마다 1시간짜리 서명된 임시 주소를 받아 쓴다(주소는 메모리에만).
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PHOTO_BUCKET } from "@/lib/community/posts";
import { supabase } from "@/lib/community/client";

const MAX_SIDE = 1280;
const MAX_BYTES = 1024 * 1024; // 저장소 규칙과 같게 1MB

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((r) => canvas.toBlob(r, "image/jpeg", quality));
}

/** 사진 한 장을 줄이고 위치정보를 지운 JPG로. 사진이 아니거나 너무 크면 오류. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("NOT_IMAGE");
  if (file.size > 30 * 1024 * 1024) throw new Error("TOO_BIG");
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("CANVAS");
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  for (const q of [0.82, 0.7, 0.58, 0.45]) {
    const b = await toBlob(canvas, q);
    if (b && b.size <= MAX_BYTES) return b;
  }
  throw new Error("TOO_BIG");
}

export function photoError(e: unknown): string {
  const m = e instanceof Error ? e.message : "";
  if (m === "NOT_IMAGE") return "사진 파일만 올릴 수 있어요.";
  if (m === "TOO_BIG") return "사진이 너무 커서 줄이지 못했어요. 다른 사진을 골라 주세요.";
  return "사진을 읽지 못했어요. 다른 사진을 골라 주세요(아이폰 HEIC는 '가장 호환성 높은 형식'으로).";
}

/** 줄인 사진들을 내 폴더에 올리고 경로를 돌려준다. 하나라도 실패하면 올린 것을 지우고 오류. */
export async function uploadPhotos(sb: SupabaseClient, uid: string, blobs: Blob[], bucket: string = PHOTO_BUCKET): Promise<string[]> {
  const done: string[] = [];
  try {
    for (const b of blobs) {
      const path = `${uid}/${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from(bucket).upload(path, b, { contentType: "image/jpeg", upsert: false });
      if (error) throw error;
      done.push(path);
    }
    return done;
  } catch (e) {
    if (done.length) await sb.storage.from(bucket).remove(done);
    throw e;
  }
}

export async function removePhotos(sb: SupabaseClient, paths: string[], bucket: string = PHOTO_BUCKET) {
  if (paths.length) await sb.storage.from(bucket).remove(paths);
}

/** 내 폴더의 사진을 모두 지운다(탈퇴할 때). */
export async function removeAllMyPhotos(sb: SupabaseClient, uid: string, bucket: string = PHOTO_BUCKET) {
  for (;;) {
    const { data, error } = await sb.storage.from(bucket).list(uid, { limit: 100 });
    if (error || !data?.length) return;
    await sb.storage.from(bucket).remove(data.map((f) => `${uid}/${f.name}`));
    if (data.length < 100) return;
  }
}

// 서명된 주소 메모(55분). 새로고침하면 사라진다.
const signed = new Map<string, { url: string; until: number }>();
const TTL_S = 3600;

/** 저장소 경로들 → 볼 수 있는 임시 주소. 예시 글처럼 이미 주소(/로 시작)면 그대로. */
export function usePhotoUrls(paths: string[], bucket: string = PHOTO_BUCKET): (string | null)[] {
  const key = bucket + ":" + paths.join("|");
  const sk = (p: string) => (bucket === PHOTO_BUCKET ? p : `${bucket}:${p}`);
  const [, setTick] = useState(0);
  useEffect(() => {
    const need = paths.filter((p) => !p.startsWith("/") && !((signed.get(sk(p))?.until ?? 0) > Date.now()));
    const sb = supabase();
    if (!need.length || !sb) return;
    let alive = true;
    sb.storage
      .from(bucket)
      .createSignedUrls(need, TTL_S)
      .then(({ data }) => {
        for (const d of data ?? []) if (d.signedUrl && d.path) signed.set(sk(d.path), { url: d.signedUrl, until: Date.now() + (TTL_S - 300) * 1000 });
        if (alive) setTick((t) => t + 1);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 경로 목록(key)이 바뀔 때만
  }, [key]);
  return paths.map((p) => (p.startsWith("/") ? p : (signed.get(sk(p))?.url ?? null)));
}
