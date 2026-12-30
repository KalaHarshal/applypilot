import { useEffect, useRef, useState } from "react";

const slugs = [
  "overview",
  "profile",
  "history",
  "status",
  "applications",
  "discover",
  "resume",
  "planner",
  "settings",
];
export function pageFor(hash: string) {
  const slug = hash.slice(1).split("/")[0];
  return slug === "practice" ? 7 : Math.max(0, slugs.indexOf(slug));
}

export function useWorkspaceNavigation() {
  const [route, setRoute] = useState(location.hash);
  const cursor = useRef<number>(history.state?.pilotIndex ?? 0);
  const current = useRef(route);
  function apply(hash: string) {
    current.current = hash;
    setRoute(hash);
  }
  useEffect(() => {
    history.replaceState({ ...history.state, pilotIndex: cursor.current }, "");
    function pop(event: PopStateEvent) {
      const index = event.state?.pilotIndex;
      if (index === cursor.current && location.hash === current.current) return;
      const guard = new Event("pilot-navigation", { cancelable: true });
      if (!window.dispatchEvent(guard)) {
        if (typeof index === "number" && index !== cursor.current)
          history.go(cursor.current - index);
        else
          history.replaceState(
            { pilotIndex: cursor.current },
            "",
            current.current || location.pathname,
          );
        return;
      }
      cursor.current = index ?? cursor.current + 1;
      if (index == null)
        history.replaceState({ pilotIndex: cursor.current }, "");
      apply(location.hash);
    }
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  function navigate(index: number, connect = false) {
    const hash =
      "#" + slugs[index] + (index === 4 && connect ? "/connect" : "");
    if (hash === location.hash) return;
    history.pushState({ pilotIndex: ++cursor.current }, "", hash);
    apply(hash);
  }
  return { page: pageFor(route), route, navigate };
}
