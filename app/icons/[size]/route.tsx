import { appIcon } from "@/lib/icon";

export const dynamic = "force-static";

export function generateStaticParams() {
  return [{ size: "192" }, { size: "512" }, { size: "maskable" }];
}

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  if (size === "maskable") return appIcon(512, true);
  const n = size === "192" ? 192 : 512;
  return appIcon(n);
}
