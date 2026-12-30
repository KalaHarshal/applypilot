import { useEffect, useRef } from "react";

// Only intercept exits. A successful save may still close programmatically.
export function useUnsavedGuard(
  dirty: boolean,
  scope: "profile" | "dialog" | "studio" | "practice" = "dialog",
) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!dirty) return;
    const dialog = ref.current?.closest("dialog");
    function unload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    function exit(event: Event) {
      if (event.type === "click") {
        if (!(event.target instanceof Element)) return;
        const selector =
          scope === "dialog"
            ? ".panelHead button"
            : ".shell > aside nav button:not([aria-current]):not(.morePages), .shell > main > header button:not([aria-label*=theme]), .pluginLink, [data-leave-profile], .tour7 button:not([aria-label])" +
              (scope === "practice"
                ? ",.planTabs button:not([aria-pressed=true])"
                : "");
        if (!event.target.closest(selector)) return;
      }
      if (!window.confirm("Discard your unsaved changes?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    const root = dialog ?? document;
    root.addEventListener("click", exit, true);
    dialog?.addEventListener("cancel", exit, true);
    window.addEventListener("pilot-navigation", exit);
    window.addEventListener("beforeunload", unload);
    return () => {
      root.removeEventListener("click", exit, true);
      dialog?.removeEventListener("cancel", exit, true);
      window.removeEventListener("pilot-navigation", exit);
      window.removeEventListener("beforeunload", unload);
    };
  }, [dirty, scope]);
  return ref;
}
