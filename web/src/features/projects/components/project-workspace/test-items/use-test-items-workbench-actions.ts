import type { RefObject } from "react";
import type { TreeApi } from "react-arborist";
import type { useSearchParams } from "react-router";
import { toast } from "sonner";
import type { CreateTestItemPayload } from "@/features/test-items/api";
import type {
  StepAnnotationRow,
  TestItemDetail,
  TestItemsWorkspace,
} from "@/features/test-items/types";
import type { TestItemsTreeNode } from "./test-items-tree-model";
import type { useTestItemsWorkbench } from "./use-test-items-workbench";

type WorkbenchApi = ReturnType<typeof useTestItemsWorkbench>;

/** 测试项页的跨视图跳转与创建/改类型动作（树 → 需求/标注/追踪、轮次切换）。 */
export function useTestItemsWorkbenchActions(options: {
  projectId: string;
  roundId: string;
  workspace: TestItemsWorkspace | undefined;
  detail: TestItemDetail | undefined;
  updateItemMutation: WorkbenchApi["updateItemMutation"];
  createItemMutation: WorkbenchApi["createItemMutation"];
  navigate: (to: string) => void;
  setSearchParams: ReturnType<typeof useSearchParams>[1];
  treeRef: RefObject<TreeApi<TestItemsTreeNode> | null>;
  setSelectedId: (id: string) => void;
  setSelectedCaseId: (id: string) => void;
  setStepFocus: (focus: { stepId: string; nonce: number } | null) => void;
  setChangeTypeOpen: (open: boolean) => void;
  onOpenItemRound?: (roundId: string, itemId: string) => void;
  onOpenCaseRound?: (roundId: string, itemId: string, caseId: string) => void;
  onOpenStepRound?: (roundId: string, itemId: string, caseId: string, stepId: string) => void;
}) {
  const {
    projectId,
    roundId,
    workspace,
    detail,
    updateItemMutation,
    createItemMutation,
    navigate,
    setSearchParams,
    treeRef,
    setSelectedId,
    setSelectedCaseId,
    setStepFocus,
    setChangeTypeOpen,
    onOpenItemRound,
    onOpenCaseRound,
    onOpenStepRound,
  } = options;

  const handleChangeType = async (typeCode: string) => {
    if (!detail) return;
    try {
      const updated = await updateItemMutation.mutateAsync({
        id: detail.item.id,
        payload: { typeCode },
      });
      setChangeTypeOpen(false);
      treeRef.current?.open(`group:${updated.typeCode}`);
      toast.success(`类型已改为 ${updated.typeCode}，标识 ${updated.identifier}`);
    } catch {
      // 失败原因由 api client 统一 toast，这里保持弹窗打开让用户改选或取消。
    }
  };

  const handleCreate = async (payload: CreateTestItemPayload) => {
    const created = await createItemMutation.mutateAsync(payload);
    treeRef.current?.open(`group:${created.typeCode}`);
    setSelectedId(created.id);
    return created;
  };

  const openRequirement = (requirementId: string) => {
    navigate(
      `/projects/${projectId}/workspace/requirements?requirementId=${encodeURIComponent(requirementId)}`,
    );
  };

  const openAnnotationStep = (row: StepAnnotationRow) => {
    if (row.roundId !== roundId || workspace?.allRounds) {
      onOpenStepRound?.(row.roundId, row.testItemId, row.caseId, row.stepId);
      return;
    }
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("view", "tree");
        next.delete("type");
        return next;
      },
      { replace: false },
    );
    setSelectedId(row.testItemId);
    setSelectedCaseId(row.caseId);
    setStepFocus({ stepId: row.stepId, nonce: Date.now() });
    window.setTimeout(() => {
      treeRef.current?.openParents(`case:${row.caseId}`);
      void treeRef.current?.scrollTo(`case:${row.caseId}`);
    }, 0);
  };

  const openTraceTarget = (targetRoundId: string, itemId: string, caseId?: string) => {
    if (targetRoundId !== roundId || workspace?.allRounds) {
      if (caseId) onOpenCaseRound?.(targetRoundId, itemId, caseId);
      else onOpenItemRound?.(targetRoundId, itemId);
      return;
    }
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("view", "tree");
        next.delete("type");
        return next;
      },
      { replace: false },
    );
    setSelectedId(itemId);
    setSelectedCaseId(caseId ?? "");
    setStepFocus(null);
    if (caseId) {
      window.setTimeout(() => {
        treeRef.current?.openParents(`case:${caseId}`);
        void treeRef.current?.scrollTo(`case:${caseId}`);
      }, 0);
    }
  };

  return { handleChangeType, handleCreate, openRequirement, openAnnotationStep, openTraceTarget };
}
