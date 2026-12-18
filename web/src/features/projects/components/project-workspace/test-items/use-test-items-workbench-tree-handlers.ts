import { useCallback } from "react";
import { toast } from "sonner";
import type { TestItemsWorkspace } from "@/features/test-items/types";
import type { TestItemsTreeNode } from "./test-items-tree-model";
import type { TestItemsTreeAction, TestItemsTreeMove } from "./test-items-tree";
import type { PendingDelete } from "./test-items-workbench-dialogs";
import type { useTestItemsWorkbench } from "./use-test-items-workbench";

type WorkbenchApi = ReturnType<typeof useTestItemsWorkbench>;

/** 树节点级回调：拖拽移动、F2 重命名与右键动作（复制 / 生成用例 / 删除确认）。 */
export function useTestItemsWorkbenchTreeHandlers(options: {
  workbench: WorkbenchApi;
  workspace: TestItemsWorkspace | undefined;
  setPendingDelete: (value: PendingDelete | null) => void;
  generateCaseForItem: (testItemId: string) => Promise<void>;
}) {
  const { workbench, workspace, setPendingDelete, generateCaseForItem } = options;
  const duplicateCase = workbench.duplicateCaseMutation.mutate;
  const copyCase = workbench.copyCaseMutation.mutate;
  const moveItem = workbench.moveItemMutation.mutate;
  const moveCase = workbench.moveCaseMutation.mutate;
  const renameFolder = workbench.updateFolderMutation.mutate;
  const renameCase = workbench.updateCaseMutation.mutate;
  const renameItem = workbench.updateItemMutation.mutate;
  const duplicateItem = workbench.duplicateItemMutation.mutate;

  const handleTreeMove = useCallback(
    (move: TestItemsTreeMove) => {
      const dragId = move.dragIds[0];
      if (!dragId || !move.parentId) return;
      if (dragId.startsWith("item:")) {
        const id = dragId.slice(5);
        if (!move.parentId.startsWith("folder:") && !move.parentId.startsWith("group:")) return;
        const folderId = move.parentId.startsWith("folder:") ? move.parentId.slice(7) : null;
        // 分组子节点是「文件夹在前、类型根测试项在后」：把落点序号折算成根测试项序号。
        let targetIndex = move.index;
        if (folderId === null) {
          const typeCode = move.parentId.slice(6);
          const folderCount = (workspace?.folders ?? []).filter(
            (folder) => folder.typeCode === typeCode,
          ).length;
          targetIndex = Math.max(0, move.index - folderCount);
        }
        moveItem({ id, folderId, targetIndex });
        return;
      }
      if (dragId.startsWith("case:") && move.parentId.startsWith("item:")) {
        const variables = {
          id: dragId.slice(5),
          targetItemId: move.parentId.slice(5),
          targetIndex: move.index,
        };
        if (move.copy) copyCase(variables);
        else moveCase(variables);
      }
    },
    [copyCase, moveCase, moveItem, workspace?.folders],
  );
  const handleRenameNode = useCallback(
    (node: TestItemsTreeNode, name: string) => {
      if (!node.refId) return;
      if (node.kind === "folder") renameFolder({ id: node.refId, name });
      else if (node.kind === "item") renameItem({ id: node.refId, payload: { name } });
      else if (node.kind === "case") {
        renameCase({ id: node.refId, payload: { name } });
      }
    },
    [renameCase, renameFolder, renameItem],
  );
  const handleTreeAction = useCallback(
    (node: TestItemsTreeNode, action: TestItemsTreeAction) => {
      if (!node.refId) return;
      if (action === "duplicate") {
        if (node.kind === "item") {
          if (node.isStatic) {
            toast.info("静态测试项不支持复制新增");
            return;
          }
          duplicateItem(node.refId);
        } else if (node.kind === "case" && node.itemId) {
          duplicateCase({ testItemId: node.itemId, id: node.refId });
        }
        return;
      }
      if (action === "generateCase") {
        void generateCaseForItem(node.refId);
        return;
      }
      if (node.kind === "item") {
        setPendingDelete({ kind: "item", id: node.refId, label: node.label });
      } else if (node.kind === "folder") {
        setPendingDelete({
          kind: "folder",
          id: node.refId,
          label: node.label,
          count: node.count ?? 0,
        });
      } else if (node.kind === "case" && node.itemId) {
        setPendingDelete({
          kind: "case",
          id: node.refId,
          testItemId: node.itemId,
          label: node.label,
        });
      }
    },
    [duplicateCase, duplicateItem, generateCaseForItem, setPendingDelete],
  );

  return { handleTreeMove, handleRenameNode, handleTreeAction };
}
