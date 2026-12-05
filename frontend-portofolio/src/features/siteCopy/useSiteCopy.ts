import { useMemo } from "react";
import useSWR from "swr";
import { api } from "@/lib/axios";
import {
  COPY_DEFAULTS,
  skillGroupDefault,
  skillGroupKey,
  type CopyKey,
} from "./fields";

/** SWR key, also the path the backend broadcasts when the texts change */
export const SITE_COPY_KEY = "/api/site-copy";

export type SiteCopyData = { texts?: Record<string, string> };

export const fetchSiteCopy = () =>
  api
    .get<SiteCopyData>(SITE_COPY_KEY, { params: { _t: Date.now() } })
    .then((r) => r.data?.texts ?? {});

/**
 * The site's wording: the text edited in the admin, or its default. Shared by
 * every section through one SWR key (deduped, live-updated over websocket).
 */
export function useSiteCopy() {
  const { data, isLoading } = useSWR(SITE_COPY_KEY, fetchSiteCopy, {
    revalidateOnFocus: false,
    keepPreviousData: true,
  });
  return useMemo(() => {
    const texts = data ?? {};
    const t = (k: CopyKey): string => texts[k] || COPY_DEFAULTS[k];
    const skillGroup = (name: string) => {
      const d = skillGroupDefault(name);
      return {
        title: texts[skillGroupKey(name, "title")] || d.title,
        desc: texts[skillGroupKey(name, "desc")] || d.desc,
      };
    };
    return { t, skillGroup, isLoading };
  }, [data, isLoading]);
}
