import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { issuesApi } from "@/features/test-items/api";
import type { TestItemsWorkspace } from "@/features/test-items/types";

/** 树里选中的问题单 id：树面板与右侧面板共用，不经过工作区主组件。 */
const useIssueSelection = create<{ issueId: string; selectIssue: (issueId: string) => void }>(
  (set) => ({
    issueId: "",
    selectIssue: (issueId) => set({ issueId }),
  }),
);

/** 当前轮次（或全部轮次）的问题单与树里选中的那一张。 */
export function useTestItemsIssues(projectId: string, workspace: TestItemsWorkspace) {
  const roundId = workspace.allRounds ? "all" : workspace.round.id;
  const issuesQuery = useQuery({
    queryKey: ["issues", projectId, roundId],
    queryFn: () => issuesApi.list(projectId, roundId),
  });
  const issueId = useIssueSelection((state) => state.issueId);
  const selectIssue = useIssueSelection((state) => state.selectIssue);
  const issues = issuesQuery.data ?? [];
  const activeIssue = issues.find((issue) => issue.id === issueId) ?? null;
  return { issues, activeIssue, selectIssue };
}
