import { useEffect, type RefObject } from "react";
import type { TreeApi } from "react-arborist";
import type { TestItemsWorkspace } from "@/features/test-items/types";
import type { TestItemsTreeNode } from "./test-items-tree-model";

/**
 * 选中项与 URL / 轮次目标的同步：跨轮只读聚合时清空选中；
 * 带 targetItemId / targetCaseId 时选中目标（并展开定位）；都没有时回落到第一个测试项。
 */
export function useTestItemsWorkbenchSelectionSync(options: {
  activeTypes: TestItemsWorkspace["types"];
  onTargetCaseHandled?: () => void;
  onTargetItemHandled?: () => void;
  roundId: string;
  selectedId: string;
  setSelectedId: (id: string) => void;
  setSelectedCaseId: (id: string) => void;
  setStepFocus: (focus: { stepId: string; nonce: number } | null) => void;
  targetCaseId?: string;
  targetItemId?: string;
  targetStepId?: string;
  treeRef: RefObject<TreeApi<TestItemsTreeNode> | null>;
  scopedWorkspace: TestItemsWorkspace | undefined;
}) {
  const {
    activeTypes,
    onTargetCaseHandled,
    onTargetItemHandled,
    roundId,
    selectedId,
    setSelectedId,
    setSelectedCaseId,
    setStepFocus,
    targetCaseId,
    targetItemId,
    targetStepId,
    treeRef,
    scopedWorkspace,
  } = options;

  useEffect(() => {
    if (!scopedWorkspace) return;
    if (scopedWorkspace.allRounds) {
      if (selectedId !== "") {
        // oxlint-disable-next-line react/set-state-in-effect
        setSelectedId("");
        // oxlint-disable-next-line react/set-state-in-effect
        setSelectedCaseId("");
      }
      return;
    }
    if (scopedWorkspace.round.id !== roundId) return;
    const targetCase = targetCaseId
      ? scopedWorkspace.cases.find((itemCase) => itemCase.id === targetCaseId)
      : undefined;
    if (targetItemId && scopedWorkspace.items.some((item) => item.id === targetItemId)) {
      // oxlint-disable-next-line react/set-state-in-effect
      setSelectedId(targetItemId);
      // oxlint-disable-next-line react/set-state-in-effect
      setSelectedCaseId(targetCase?.id ?? "");
      setStepFocus(targetStepId ? { stepId: targetStepId, nonce: Date.now() } : null);
      onTargetItemHandled?.();
      onTargetCaseHandled?.();
      if (targetCase) {
        window.requestAnimationFrame(() => {
          treeRef.current?.openParents(`case:${targetCase.id}`);
          void treeRef.current?.scrollTo(`case:${targetCase.id}`);
        });
      }
      return;
    }
    if (targetCase && scopedWorkspace.cases.some((itemCase) => itemCase.id === targetCase.id)) {
      // oxlint-disable-next-line react/set-state-in-effect
      setSelectedId(targetCase.testItemId);
      // oxlint-disable-next-line react/set-state-in-effect
      setSelectedCaseId(targetCase.id);
      setStepFocus(targetStepId ? { stepId: targetStepId, nonce: Date.now() } : null);
      onTargetItemHandled?.();
      onTargetCaseHandled?.();
      window.requestAnimationFrame(() => {
        treeRef.current?.openParents(`case:${targetCase.id}`);
        void treeRef.current?.scrollTo(`case:${targetCase.id}`);
      });
      return;
    }
    if (selectedId && scopedWorkspace.items.some((item) => item.id === selectedId)) return;
    const firstItem = activeTypes
      .map((type) => {
        const matches = scopedWorkspace.items
          .filter((item) => item.typeCode === type.code)
          .sort((left, right) => left.sortOrder - right.sortOrder);
        return matches[0];
      })
      .find(Boolean);
    // oxlint-disable-next-line react/set-state-in-effect
    setSelectedId(firstItem?.id ?? "");
  }, [
    activeTypes,
    onTargetCaseHandled,
    onTargetItemHandled,
    roundId,
    selectedId,
    setSelectedId,
    setSelectedCaseId,
    setStepFocus,
    targetCaseId,
    targetItemId,
    targetStepId,
    treeRef,
    scopedWorkspace,
  ]);
}
