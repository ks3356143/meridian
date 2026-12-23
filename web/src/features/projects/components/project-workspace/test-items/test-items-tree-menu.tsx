import { CopyPlus, Pencil, Trash2, Wand2 } from "lucide-react";
import type { NodeApi } from "react-arborist";
import { ContextMenuItem, ContextMenuSeparator } from "@/components/ui/context-menu";
import { startInlineRename, type TestItemsTreeNode } from "./test-items-tree-model";

/** 右键菜单动作：删除类动作由工作台弹二次确认，不在这里直接执行。 */
export type TestItemsTreeAction = "duplicate" | "delete" | "generateCase";

/** 菜单项按节点类型渲染；动作由工作台接管（删除类先弹二次确认）。 */
export function TestItemsContextMenuContent({
  node,
  onAction,
  onRenameNode,
}: {
  node: NodeApi<TestItemsTreeNode>;
  onAction?: (node: TestItemsTreeNode, action: TestItemsTreeAction) => void;
  onRenameNode?: (node: TestItemsTreeNode, name: string) => void;
}) {
  const startRename = () => void startInlineRename(node, onRenameNode);
  const data = node.data;
  if (data.kind !== "folder" && data.kind !== "item" && data.kind !== "case") return null;
  if (data.kind === "folder") {
    return (
      <>
        <ContextMenuItem onSelect={startRename}>
          <Pencil aria-hidden />
          重命名
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onSelect={() => onAction?.(data, "delete")}>
          <Trash2 aria-hidden />
          删除文件夹
        </ContextMenuItem>
      </>
    );
  }
  if (data.kind === "item") {
    return (
      <>
        <ContextMenuItem disabled={data.isStatic} onSelect={() => onAction?.(data, "duplicate")}>
          <CopyPlus aria-hidden />
          复制新增
        </ContextMenuItem>
        <ContextMenuItem onSelect={startRename}>
          <Pencil aria-hidden />
          重命名
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => onAction?.(data, "generateCase")}>
          <Wand2 aria-hidden />
          生成用例
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onSelect={() => onAction?.(data, "delete")}>
          <Trash2 aria-hidden />
          删除测试项
        </ContextMenuItem>
      </>
    );
  }
  return (
    <>
      <ContextMenuItem onSelect={startRename}>
        <Pencil aria-hidden />
        重命名
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => onAction?.(data, "duplicate")}>
        <CopyPlus aria-hidden />
        复制新增
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem variant="destructive" onSelect={() => onAction?.(data, "delete")}>
        <Trash2 aria-hidden />
        删除用例
      </ContextMenuItem>
    </>
  );
}
