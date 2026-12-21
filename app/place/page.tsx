import { Suspense } from "react";
import { PlaceScreen } from "@/components/screens/PlaceScreen";

export const metadata = { title: "장소 위치", robots: { index: false } };

export default function Page() {
  return (
    <Suspense>
      <PlaceScreen />
    </Suspense>
  );
}
