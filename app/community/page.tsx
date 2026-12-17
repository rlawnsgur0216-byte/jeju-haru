import { Suspense } from "react";
import { CommunityScreen } from "@/components/screens/CommunityScreen";

export const metadata = { title: "커뮤니티" };

export default function Page() {
  return (
    <Suspense>
      <CommunityScreen />
    </Suspense>
  );
}
