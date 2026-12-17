import { Suspense } from "react";
import { SearchScreen } from "@/components/screens/SearchScreen";

export const metadata = { title: "검색" };

export default function Page() {
  return (
    <Suspense>
      <SearchScreen />
    </Suspense>
  );
}
