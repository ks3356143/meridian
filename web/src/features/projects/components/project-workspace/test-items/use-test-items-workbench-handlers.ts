import { useCallback, type RefObject } from "react";
import type { TreeApi } from "react-arborist";
import { toast } from "sonner";
import type {
  BatchAssignCasesPayload,
  UpdateCasePayload,
  UpdateSubItemPayload,
  UpdateTestItemPayload,
} from "@/features/test-items/api";
import { testItemsApi } from "@/features/test-items/api";
import type {
  TestCaseSearchHit,
  TestItemDetail,
  TestItemsWorkspace,
} from "@/features/test-items/types";
import type { TestItemsTreeNode } from "./test-items-tree-model";
import type { PendingDelete } from "./test-items-workbench-dialogs";
import type { useTestItemsWorkbench } from "./use-test-items-workbench";

type WorkbenchApi = ReturnType<typeof useTestItemsWorkbench>;

/** 测试项页的交互回调整理：树节点操作、详情面板回调、用例/子项/关注操作与删除确认。 */
export function useTestItemsWorkbenchHandlers(options: {
  workbench: WorkbenchApi;
  workspace: TestItemsWorkspace | undefined;
  detailQueryData: TestItemDetail | undefined;
  detail: TestItemDetail | undefined;
  selectedItemId: string;
  selectedCaseId: string;
  treeRef: RefObject<TreeApi<TestItemsTreeNode> | null>;
  setSelectedId: (id: string) => void;
  setSelectedCaseId: (id: string) => void;
  setStepFocus: (focus: { stepId: string; nonce: number } | null) => void;
  setPendingDelete: (value: PendingDelete | null) => void;
  setChangeTypeOpen: (open: boolean) => void;
  onOpenItemRound?: (roundId: string, itemId: string) => void;
}) {
  const {
    workbench,
    workspace,
    detailQueryData,
    detail,
    selectedItemId,
    selectedCaseId,
    treeRef,
    setSelectedId,
    setSelectedCaseId,
    setStepFocus,
    setPendingDelete,
    setChangeTypeOpen,
    onOpenItemRound,
  } = options;

  // useMutation 的 mutate/mutateAsync 引用稳定，但外层对象每次渲染都会重建；memo 面板要求回调引用稳定，
  // 这里把要用的方法抽成别名，依赖数组里只放别名（见 srs/21）。
  const duplicateCase = workbench.duplicateCaseMutation.mutate;
  const batchAssignCases = workbench.batchAssignCasesMutation.mutateAsync;
  const patchItem = workbench.updateItemMutation.mutateAsync;
  const linkRequirement = workbench.linkMutation.mutateAsync;
  const unlinkRequirement = workbench.unlinkMutation.mutateAsync;
  const createSubItem = workbench.createSubItemMutation.mutateAsync;
  const updateSubItem = workbench.updateSubItemMutation.mutateAsync;
  const removeSubItem = workbench.deleteSubItemMutation.mutateAsync;
  const duplicateSubItem = workbench.duplicateSubItemMutation.mutateAsync;
  const moveSubItem = workbench.moveSubItemMutation.mutateAsync;
  const createCase = workbench.createCaseMutation.mutateAsync;
  const generateCase = workbench.createCaseMutation.mutate;
  const patchCase = workbench.updateCaseMutation.mutateAsync;

  const handleBackToItem = useCallback(() => {
    setSelectedCaseId("");
    setStepFocus(null);
  }, [setSelectedCaseId, setStepFocus]);
  const handlePatchCase = useCallback(
    (payload: UpdateCasePayload) => patchCase({ id: selectedCaseId, payload }),
    [patchCase, selectedCaseId],
  );
  const handleBatchAssign = useCallback(
    (caseIds: string[], payload: Omit<BatchAssignCasesPayload, "caseIds">) =>
      batchAssignCases({ testItemId: selectedItemId, caseIds, payload }),
    [batchAssignCases, selectedItemId],
  );

  const handleSelectNode = useCallback(
    (node: TestItemsTreeNode) => {
      if (workspace?.allRounds) {
        if (node.refId && node.roundId) onOpenItemRound?.(node.roundId, node.itemId ?? node.refId);
        return;
      }
      if (node.kind === "item" && node.refId) {
        setSelectedId(node.refId);
        setSelectedCaseId("");
        setStepFocus(null);
      }
      if (node.kind === "case" && node.refId) {
        setSelectedCaseId(node.refId);
        setStepFocus(null);
        // 选中用例同时把父测试项设为当前项：面板「返回测试项」才有落点。
        if (node.itemId) setSelectedId(node.itemId);
      }
    },
    [onOpenItemRound, setSelectedCaseId, setSelectedId, setStepFocus, workspace?.allRounds],
  );
  /** 详情用例行 → 树：展开所属测试项、滚动并在树里高亮该用例。 */
  const handleSelectCase = useCallback(
    (caseId: string) => {
      setSelectedCaseId(caseId);
      setStepFocus(null);
      const tree = treeRef.current;
      if (!tree) return;
      tree.openParents(`case:${caseId}`);
      void tree.scrollTo(`case:${caseId}`);
    },
    [setSelectedCaseId, setStepFocus, treeRef],
  );

  /** 测试项内查找命中：打开用例；步骤命中同时滚动并高亮目标行。 */
  const handleOpenSearchHit = useCallback(
    (hit: TestCaseSearchHit) => {
      setSelectedCaseId(hit.caseId);
      setStepFocus(hit.stepId ? { stepId: hit.stepId, nonce: Date.now() } : null);
      const tree = treeRef.current;
      if (!tree) return;
      tree.openParents(`case:${hit.caseId}`);
      void tree.scrollTo(`case:${hit.caseId}`);
    },
    [setSelectedCaseId, setStepFocus, treeRef],
  );
  const handleDuplicateCase = useCallback(
    (caseId: string) => {
      if (!selectedItemId) return;
      duplicateCase({ testItemId: selectedItemId, id: caseId });
    },
    [duplicateCase, selectedItemId],
  );
  const handlePatch = useCallback(
    (payload: UpdateTestItemPayload) => patchItem({ id: selectedItemId, payload }),
    [selectedItemId, patchItem],
  );
  const handleLink = useCallback(
    (requirementId: string) => linkRequirement({ testItemId: selectedItemId, requirementId }),
    [linkRequirement, selectedItemId],
  );
  const handleUnlink = useCallback(
    (requirementId: string) => unlinkRequirement({ testItemId: selectedItemId, requirementId }),
    [selectedItemId, unlinkRequirement],
  );
  const handleCreateSubItem = useCallback(
    (name: string) => createSubItem({ testItemId: selectedItemId, name }),
    [createSubItem, selectedItemId],
  );
  const handleUpdateSubItem = useCallback(
    (id: string, payload: UpdateSubItemPayload) => updateSubItem({ id, payload }),
    [updateSubItem],
  );
  const handleDeleteSubItem = useCallback(
    (id: string) => removeSubItem({ testItemId: selectedItemId, id }),
    [removeSubItem, selectedItemId],
  );
  const handleDuplicateSubItem = useCallback(
    (id: string) => duplicateSubItem({ testItemId: selectedItemId, id }),
    [duplicateSubItem, selectedItemId],
  );
  const handleMoveSubItem = useCallback(
    (id: string, targetIndex: number) =>
      moveSubItem({ testItemId: selectedItemId, id, targetIndex }),
    [moveSubItem, selectedItemId],
  );
  const handleCreateCase = useCallback(
    (name: string) => createCase({ testItemId: selectedItemId, name }),
    [createCase, selectedItemId],
  );
  /** 树右键「生成用例」：按 1:1 约定取该测试项第一个子项命名（未选中时先拉一次详情）。 */
  const generateCaseForItem = useCallback(
    async (testItemId: string) => {
      const source =
        testItemId === selectedItemId && detailQueryData
          ? detailQueryData
          : await testItemsApi.detail(testItemId);
      const name = source?.subItems[0]?.name ?? "";
      if (name === "") {
        toast.error("该测试项还没有子项：先在「测试方法」里建子项，再生成用例");
        return;
      }
      generateCase({ testItemId, name });
    },
    [generateCase, detailQueryData, selectedItemId],
  );
  const handleOpenChangeType = useCallback(() => setChangeTypeOpen(true), [setChangeTypeOpen]);
  const handleOpenDelete = useCallback(() => {
    if (!detail) return;
    setPendingDelete({ kind: "item", id: detail.item.id, label: detail.item.name });
  }, [detail, setPendingDelete]);
  return {
    handleBackToItem,
    handlePatchCase,
    handleBatchAssign,
    handleSelectNode,
    handleSelectCase,
    handleOpenSearchHit,
    handleDuplicateCase,
    handlePatch,
    handleLink,
    handleUnlink,
    handleCreateSubItem,
    handleUpdateSubItem,
    handleDeleteSubItem,
    handleDuplicateSubItem,
    handleMoveSubItem,
    handleCreateCase,
    generateCaseForItem,
    handleOpenChangeType,
    handleOpenDelete,
  };
}
