import { Suspense } from "react";
import { MarketScreen } from "@/components/screens/MarketScreen";

export const metadata = { title: "장터" };

export default function Page() {
  return (
    <Suspense>
      <MarketScreen />
    </Suspense>
  );
}
