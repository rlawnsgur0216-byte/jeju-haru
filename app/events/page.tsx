import { Suspense } from "react";
import { EventsScreen } from "@/components/screens/EventsScreen";

export const metadata = { title: "제주 행사" };

export default function Page() {
  return (
    <Suspense>
      <EventsScreen />
    </Suspense>
  );
}
