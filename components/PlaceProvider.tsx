"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { DEFAULT_PLACE_ID, placeById, type Place } from "@/lib/locations";

const KEY = "jh.place";

interface Ctx {
  place: Place;
  setPlaceId: (id: string) => void;
  ready: boolean;
}

const PlaceCtx = createContext<Ctx | null>(null);

export function PlaceProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState(DEFAULT_PLACE_ID);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 저장된 동네를 한 번 불러온다
    if (saved && placeById(saved)) setId(saved);
    setReady(true);
  }, []);

  const setPlaceId = useCallback((next: string) => {
    if (!placeById(next)) return;
    setId(next);
    localStorage.setItem(KEY, next); // 동 이름만 저장(좌표는 저장하지 않음)
  }, []);

  return <PlaceCtx.Provider value={{ place: placeById(id)!, setPlaceId, ready }}>{children}</PlaceCtx.Provider>;
}

export function usePlace() {
  const c = useContext(PlaceCtx);
  if (!c) throw new Error("PlaceProvider 밖에서 usePlace 사용");
  return c;
}
