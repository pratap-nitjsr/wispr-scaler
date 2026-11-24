import { useEffect, useState } from "react";
import { api } from "./api";

export function useResource<T>(path: string, online: boolean) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{
    path: string;
    value?: T;
    error?: string;
  }>({ path: "" });
  useEffect(() => {
    if (!online) return;
    let active = true;
    api<T>(path)
      .then((value) => {
        if (active) setResult({ path, value });
      })
      .catch((failure: unknown) => {
        if (active)
          setResult({
            path,
            error:
              failure instanceof Error ? failure.message : "Request failed.",
          });
      });
    return () => {
      active = false;
    };
  }, [path, online, version]);
  return {
    value: result.path === path ? result.value : undefined,
    error: result.path === path ? result.error : undefined,
    refresh: () => setVersion((v) => v + 1),
  };
}
