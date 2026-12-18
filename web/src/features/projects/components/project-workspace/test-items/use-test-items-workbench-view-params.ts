import { useCallback, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useResetScrollOnTabChange } from "@/hooks/use-reset-scroll-on-tab-change";
import { isTestItemsView, type TestItemsView } from "./test-items-view";

/** 测试项页的视图参数（URL ?view= / ?type=）与 150ms 搜索防抖。 */
export function useTestItemsWorkbenchViewParams(options: {
  projectId: string;
  searchInput: string;
  setSearchQuery: (query: string) => void;
}) {
  const { projectId, searchInput, setSearchQuery } = options;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedView = searchParams.get("view");
  const view: TestItemsView = isTestItemsView(requestedView) ? requestedView : "tree";
  useResetScrollOnTabChange(view, "workspace-route");
  const lastViewNavigationRef = useRef<TestItemsView>(view);
  const typeFilter = searchParams.get("type") ?? "";

  useEffect(() => {
    lastViewNavigationRef.current = view;
  }, [view]);

  useEffect(() => {
    if (requestedView === view) return;
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("view", view);
        return next;
      },
      { replace: true },
    );
  }, [requestedView, setSearchParams, view]);

  const changeView = useCallback(
    (nextView: string) => {
      if (
        !isTestItemsView(nextView) ||
        nextView === view ||
        nextView === lastViewNavigationRef.current
      ) {
        return;
      }
      lastViewNavigationRef.current = nextView;
      const next = new URLSearchParams(searchParams);
      next.set("view", nextView);
      if (nextView !== "tree") next.delete("type");
      navigate(`/projects/${projectId}/workspace/test-items?${next.toString()}`, {
        replace: false,
      });
    },
    [navigate, projectId, searchParams, view],
  );

  const openTypeInTree = useCallback(
    (typeCode: string) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set("view", "tree");
          next.set("type", typeCode);
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const clearTypeFilter = useCallback(() => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("type");
        return next;
      },
      { replace: false },
    );
  }, [setSearchParams]);

  // 150ms 防抖：逐键过滤会逐键重算整棵过滤树，防抖后再提交（老项目同口径）。
  useEffect(() => {
    const timer = window.setTimeout(() => setSearchQuery(searchInput), 150);
    return () => window.clearTimeout(timer);
  }, [searchInput, setSearchQuery]);

  return {
    navigate,
    setSearchParams,
    view,
    typeFilter,
    changeView,
    openTypeInTree,
    clearTypeFilter,
  };
}
