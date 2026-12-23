import { useEffect, type RefObject } from "react";
import type { TreeApi } from "react-arborist";
import type { TestItemsWorkspace } from "@/features/test-items/types";
import { startInlineRename, type TestItemsTreeNode } from "./test-items-tree-model";
import type { TestItemsTreeAction } from "./test-items-tree";

/** 键盘流：F2 重命名 / Delete 删除（二次确认）/ Ctrl+D 复制新增，作用于树里获得焦点的节点。 */
export function useTestItemsWorkbenchTreeShortcuts(options: {
  workspace: TestItemsWorkspace | undefined;
  treeRef: RefObject<TreeApi<TestItemsTreeNode> | null>;
  handleRenameNode: (node: TestItemsTreeNode, name: string) => void;
  handleTreeAction: (node: TestItemsTreeNode, action: TestItemsTreeAction) => void;
}) {
  const { workspace, treeRef, handleRenameNode, handleTreeAction } = options;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (workspace?.allRounds) return;
      const target = event.target as HTMLElement | null;
      // 快捷键只在树获得焦点时生效，避免在详情按钮/空白处按 Delete 误删树节点。
      if (!target?.closest('[role="tree"]')) return;
      const node = treeRef.current?.focusedNode;
      if (!node || node.data.kind === "group" || node.data.kind === "issue") return;
      if (target.closest("input, textarea") || target.isContentEditable) return;
      if (event.key === "F2") {
        event.preventDefault();
        void startInlineRename(node, handleRenameNode);
      } else if (event.key === "Delete") {
        event.preventDefault();
        handleTreeAction(node.data, "delete");
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d") {
        event.preventDefault();
        handleTreeAction(node.data, "duplicate");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRenameNode, handleTreeAction, workspace?.allRounds, treeRef]);
}
