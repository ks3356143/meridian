import { useEffect, type RefObject } from "react";

/** 需求树的全局快捷键：Ctrl/Meta+K 聚焦搜索，Ctrl+Alt+←/→ 切换搜索结果。 */
export function useRequirementTreeShortcuts(options: {
  searchInputRef: RefObject<HTMLInputElement | null>;
  goToSearchResult: (direction: -1 | 1) => void;
  goToHistory: (direction: -1 | 1) => void;
}) {
  const { searchInputRef, goToSearchResult, goToHistory } = options;
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("[role='dialog']")) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (event.ctrlKey && event.altKey && event.key === "ArrowLeft") {
        event.preventDefault();
        event.stopPropagation();
        goToSearchResult(-1);
        return;
      }

      if (event.ctrlKey && event.altKey && event.key === "ArrowRight") {
        event.preventDefault();
        event.stopPropagation();
        goToSearchResult(1);
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [goToSearchResult, goToHistory, searchInputRef]);
}
