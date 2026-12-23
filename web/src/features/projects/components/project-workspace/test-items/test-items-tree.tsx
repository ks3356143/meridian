import { useCallback, useEffect, useMemo, useRef, useState, memo } from "react";
import {
  Tree,
  type MoveHandler,
  type NodeApi,
  type NodeRendererProps,
  type RowRendererProps,
  type TreeApi,
} from "react-arborist";
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@/components/ui/context-menu";
import { useRequirementTreeMotion } from "../requirements/use-requirement-tree-motion";
import { TestItemsContextMenuContent } from "./test-items-tree-menu";
import type { TestItemsTreeAction } from "./test-items-tree-menu";
import { TestItemsTreeRow, TestItemsTreeRowHost } from "./test-items-tree-row";
import type { TestItemsTreeNode } from "./test-items-tree-model";
import styles from "./test-items-tree.module.css";

export type { TestItemsTreeAction };

/** 拖拽信息：dragIds / parentId 都是树节点 id（item: / case: / folder: / group: 前缀）。 */
export type TestItemsTreeMove = {
  dragIds: string[];
  parentId: string | null;
  index: number;
  /** 按住 Ctrl/Command 拖拽：复制而非移动。 */
  copy: boolean;
};

/** 搜索/筛选态整树不参与拖拽：过滤后的落点序号与真实数据会错位。 */
function blockDragDuringSearch() {
  return true;
}

/** 分组与文件夹只做容器，问题单是只读入口，都不允许被拖动。 */
function isNodeDragDisabled(data: TestItemsTreeNode) {
  return (
    data.kind === "round" ||
    data.kind === "group" ||
    data.kind === "folder" ||
    data.kind === "issue"
  );
}

/**
 * 拖拽落点规则（返回 true = 禁止落下）：用例只能在测试项之间落位；
 * 测试项只能落在同类型的分组或文件夹下，避免跨类型串枝。
 */
function isDropBlocked({
  parentNode,
  dragNodes,
}: {
  parentNode: NodeApi<TestItemsTreeNode>;
  dragNodes: NodeApi<TestItemsTreeNode>[];
}) {
  const target = parentNode.data;
  const drag = dragNodes[0]?.data;
  if (!drag) return true;
  if (drag.kind === "case") return target.kind !== "item";
  if (drag.kind === "item") {
    if (target.kind !== "group" && target.kind !== "folder") return true;
    return target.typeCode !== drag.typeCode;
  }
  return true;
}

function useElementHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      setHeight(Math.round(entries[0].contentRect.height));
    });
    observer.observe(element);
    setHeight(element.clientHeight);
    return () => observer.disconnect();
  }, []);

  return { ref, height };
}

type OpenState = Record<string, boolean>;

function readOpenState(storageKey: string): OpenState {
  try {
    const raw = window.localStorage.getItem(storageKey);
    return raw ? (JSON.parse(raw) as OpenState) : {};
  } catch {
    return {};
  }
}

// 展开状态按项目记忆：只记录可见节点的开合，隐藏祖先的开合状态保持不变。
function writeOpenState(storageKey: string, tree: TreeApi<TestItemsTreeNode>) {
  const state: OpenState = {};
  for (const node of tree.visibleNodes) {
    if (!node.isLeaf) state[node.id] = node.isOpen;
  }
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // 本地存储不可用时忽略，展开状态仅本次会话有效。
  }
}

/** 数据结构指纹：结构变化时动效脚本据此刷新行位置快照。 */
function getStructureSignature(nodes: TestItemsTreeNode[]): string {
  return nodes.map((node) => `${node.id}:${getStructureSignature(node.children ?? [])}`).join("|");
}

function TestItemsTreeInner({
  nodes,
  storageKey,
  selectedId,
  selectedCaseId,
  selectedIssueId,
  onSelect,
  treeRef,
  forceExpanded = false,
  onAction,
  onRenameNode,
  onMoveNode,
  readOnly = false,
}: {
  nodes: TestItemsTreeNode[];
  storageKey: string;
  selectedId: string;
  /** 详情用例行点过来的用例 id：树里高亮该用例节点。 */
  selectedCaseId?: string;
  /** 树里选中的问题单 id：高亮该问题单节点。 */
  selectedIssueId?: string;
  onSelect: (node: TestItemsTreeNode) => void;
  treeRef: React.RefObject<TreeApi<TestItemsTreeNode> | null>;
  /** 搜索/筛选态：强制展开全部命中分支，退出时恢复手动展开记忆。 */
  forceExpanded?: boolean;
  onAction?: (node: TestItemsTreeNode, action: TestItemsTreeAction) => void;
  onRenameNode?: (node: TestItemsTreeNode, name: string) => void;
  onMoveNode?: (move: TestItemsTreeMove) => void;
  readOnly?: boolean;
}) {
  const { ref: shellRef, height } = useElementHeight<HTMLDivElement>();
  const [initialOpenState] = useState(() => readOpenState(storageKey));
  const forceExpandedRef = useRef(forceExpanded);
  // 展开/收起动效与需求树共用同一套脚本（裁剪式收拢 + 后续行同步位移）。
  const structureSignature = useMemo(() => getStructureSignature(nodes), [nodes]);
  const { overscanBoost, requestTreeToggle } = useRequirementTreeMotion<TestItemsTreeNode>({
    treeRef,
    shellRef,
    structureSignature,
  });
  // 右键菜单只挂一个（树级），按右键落点找目标行：每行一个 Radix 菜单会把整行重渲染成本抬高一倍。
  const [menuNode, setMenuNode] = useState<NodeApi<TestItemsTreeNode> | null>(null);
  // react-arborist 的 onMove 不暴露原生事件，按键状态在树级监听；拖拽过程中按下/松开 Ctrl 都即时生效。
  const copyModifierRef = useRef(false);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Control" || event.key === "Meta") copyModifierRef.current = true;
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Control" || event.key === "Meta") copyModifierRef.current = false;
    };
    const onBlur = () => {
      copyModifierRef.current = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);
  // 树的 props 保持稳定引用：react-arborist 的拖拽/行渲染都以 props 变更为失效信号，
  // 每次渲染换新回调会让所有行重挂拖拽源，行数一多就掉帧。
  //
  // onToggle 在 openAll/closeAll 时是"每个节点回调一次"（200 个节点就是 200 次）：
  // 每次写一遍 localStorage 会把一次展开钉成几百毫秒的长任务，必须先合并再落盘。
  const saveTimerRef = useRef<number | null>(null);
  const handleToggle = useCallback(() => {
    // 搜索/筛选态不覆写展开记忆：退出筛选后要还原用户手动开合。
    if (forceExpandedRef.current) return;
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      const tree = treeRef.current;
      if (tree) writeOpenState(storageKey, tree);
    }, 200);
  }, [storageKey, treeRef]);
  useEffect(
    () => () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    },
    [],
  );

  const renderRow = useCallback(
    (rowProps: RowRendererProps<TestItemsTreeNode>) => (
      <TestItemsTreeRowHost {...rowProps} onSelect={onSelect} onToggle={requestTreeToggle} />
    ),
    [onSelect, requestTreeToggle],
  );
  const renderNode = useCallback(
    ({ node, style, dragHandle }: NodeRendererProps<TestItemsTreeNode>) => (
      <TestItemsTreeRow
        node={node}
        style={style}
        dragHandle={dragHandle}
        onToggle={requestTreeToggle}
      />
    ),
    [requestTreeToggle],
  );
  const handleMove = useCallback<MoveHandler<TestItemsTreeNode>>(
    (move) => onMoveNode?.({ ...move, copy: copyModifierRef.current }),
    [onMoveNode],
  );
  const selectedKey = selectedIssueId
    ? `issue:${selectedIssueId}`
    : selectedCaseId
      ? `case:${selectedCaseId}`
      : selectedId
        ? `item:${selectedId}`
        : "";

  // 搜索/筛选激活：展开全部命中分支；退出：恢复用户手动记忆的展开态。
  useEffect(() => {
    const tree = treeRef.current;
    if (!tree) return;
    if (forceExpanded) {
      tree.openAll();
    } else if (forceExpandedRef.current) {
      tree.closeAll();
      const state = readOpenState(storageKey);
      for (const [id, open] of Object.entries(state)) {
        if (open) tree.open(id);
      }
    }
    forceExpandedRef.current = forceExpanded;
  }, [forceExpanded, nodes, storageKey, treeRef]);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          className={styles.shell}
          ref={shellRef}
          onContextMenu={(event) => {
            if (readOnly) {
              event.preventDefault();
              return;
            }
            const target = event.target as HTMLElement | null;
            const row = target?.closest?.('[role="treeitem"]');
            const id = row?.getAttribute("data-id") ?? "";
            const kind = row?.getAttribute("data-kind") ?? "";
            // 分组行与问题单行没有菜单：阻止 Radix 打开空菜单盒。
            if (id === "" || kind === "group" || kind === "issue") {
              setMenuNode(null);
              event.preventDefault();
              return;
            }
            setMenuNode(treeRef.current?.get(id) ?? null);
          }}
          onKeyDownCapture={(event) => {
            // 行内重命名输入框里的方向键留给光标。
            if ((event.target as HTMLElement).closest("input, textarea")) return;
            const node = treeRef.current?.focusedNode;
            if (!node || node.isLeaf) return;
            const shouldToggle =
              event.key === " " ||
              (event.key === "ArrowRight" && node.isClosed) ||
              (event.key === "ArrowLeft" && node.isOpen);
            if (!shouldToggle) return;
            event.preventDefault();
            event.stopPropagation();
            requestTreeToggle(node.id);
          }}
        >
          {height > 0 ? (
            <Tree<TestItemsTreeNode>
              ref={treeRef}
              data={nodes}
              className={styles.tree}
              aria-label="测试项树"
              height={height}
              width="100%"
              rowHeight={30}
              indent={14}
              overscanCount={12 + overscanBoost}
              openByDefault={false}
              initialOpenState={initialOpenState}
              selection={selectedKey || undefined}
              disableMultiSelection
              disableDrag={forceExpanded || readOnly ? blockDragDuringSearch : isNodeDragDisabled}
              disableDrop={isDropBlocked}
              onMove={handleMove}
              onToggle={handleToggle}
              renderRow={renderRow}
            >
              {renderNode}
            </Tree>
          ) : null}
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        {menuNode ? (
          <TestItemsContextMenuContent
            node={menuNode}
            onAction={onAction}
            onRenameNode={onRenameNode}
          />
        ) : null}
      </ContextMenuContent>
    </ContextMenu>
  );
}

/** 树的 props 全部稳定（nodes/selectedId/onSelect/treeRef），memo 掉无关重渲染。 */
export const TestItemsTree = memo(TestItemsTreeInner);
