import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { api } from "../profile";
import type { Feed, Job } from "./models";

// Feed order is newest ID first. Prefer a live copy over a closed mirror.
export function uniqueRoles(rows: Job[]) {
  const groups = new Map<string, Job>();
  for (const job of rows) {
    const key = job.fingerprint || job.url || String(job.id);
    const old = groups.get(key);
    if (!old) groups.set(key, job);
    else
      groups.set(key, {
        ...(old.closed && !job.closed ? job : old),
        copies: (old.copies ?? 1) + 1,
      });
  }
  return Array.from(groups.values()).sort((a, b) => b.id - a.id);
}
export function useFeed() {
  const query = useInfiniteQuery({
    queryKey: ["discover"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      api<Feed>(
        "discover?limit=100" + (pageParam ? "&before=" + pageParam : ""),
      ),
    getNextPageParam: (page) => page.next ?? undefined,
    staleTime: Infinity,
  });
  const { hasNextPage, isFetching, isError, fetchNextPage } = query;
  useEffect(() => {
    if (hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [hasNextPage, isFetching, isError, fetchNextPage, query.data]);
  const stamp = query.data?.pages[0]?.stamp;
  const change = useQuery({
    queryKey: ["discover-stamp", stamp],
    enabled: Boolean(stamp) && !hasNextPage,
    queryFn: () => api<{ stamp: string }>("discover/stamp"),
    refetchInterval: 60000,
    retry: 1,
  });
  const { refetch } = query;
  useEffect(() => {
    if (
      stamp &&
      change.data &&
      change.data.stamp !== stamp &&
      !isFetching &&
      !isError
    ) {
      void refetch();
    }
  }, [stamp, change.data, isFetching, isError, refetch]);
  const data = useMemo(() => {
    const pages = query.data?.pages;
    if (!pages) return;
    const all = pages.flatMap((p) => p.jobs);
    return { ...pages[0], all, jobs: uniqueRoles(all) };
  }, [query.data]);
  return { ...query, data, checkFailed: change.isError };
}
