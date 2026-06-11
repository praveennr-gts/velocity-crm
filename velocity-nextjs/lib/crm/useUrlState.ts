"use client";
// useUrlState — query-param-backed state for list screens.
// Adapted for Next.js App Router (useSearchParams + useRouter).
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useCallback } from "react";

type ParamValue = string | string[] | number | null | undefined;

export function useUrlState() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const update = useCallback((patch: Record<string, ParamValue>, opts: { replace?: boolean } = {}) => {
    const next = new URLSearchParams(sp?.toString() ?? "");
    for (const [k, v] of Object.entries(patch)) {
      const isEmpty = v == null || v === "" || (Array.isArray(v) && v.length === 0);
      if (isEmpty) next.delete(k);
      else next.set(k, Array.isArray(v) ? v.join(",") : String(v));
    }
    const url = `${pathname}?${next.toString()}`;
    if (opts.replace === false) {
      router.push(url);
    } else {
      router.replace(url);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp, router, pathname]);

  return { sp, update };
}
