import { useEffect, useEffectEvent, useState } from "react";
import { errorMessage } from "@/lib/api";

export type Load<T> = { status: "loading" } | { status: "failed"; message: string } | { status: "ready"; data: T };

/**
 * Fetches once per `key` and tracks the result. Late results from an earlier
 * key (or after unmount) are ignored. `setLoad` lets callers update the data.
 */
export function useLoad<T>(key: unknown, fetcher: () => Promise<T>) {
  const [load, setLoad] = useState<Load<T>>({ status: "loading" });
  const fetchLatest = useEffectEvent(fetcher);

  useEffect(() => {
    let alive = true;
    fetchLatest().then(
      (data) => alive && setLoad({ status: "ready", data }),
      (err) => alive && setLoad({ status: "failed", message: errorMessage(err) }),
    );
    return () => {
      alive = false;
    };
  }, [key]);

  return [load, setLoad] as const;
}
