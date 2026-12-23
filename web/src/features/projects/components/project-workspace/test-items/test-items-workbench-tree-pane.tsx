import { useMemo, type RefObject } from "react";
import type { TreeApi } from "react-arborist";
import {
  ChevronsDownUp,
  ChevronsUpDown,
  FolderPlus,
  ListChecks,
  ListPlus,
  Plus,
  Rows3,
  Search,
  SearchX,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { TestItemsWorkspace } from "@/features/test-items/types";
import { type TestItemsFilterResult, type TestItemsQuickFilter } from "./test-items-tree-filter";
import { type TestItemsTreeNode } from "./test-items-tree-model";
import { TestItemsTree, type TestItemsTreeAction, type TestItemsTreeMove } from "./test-items-tree";
import { attachIssueNodes } from "./test-items-tree-issues";
import { useTestItemsIssues } from "./use-test-items-issues";
import styles from "./test-items-workbench.module.css";

type TestItemsWorkbenchTreePaneProps = {
  projectId: string;
  workspace: TestItemsWorkspace;
  scopedItemCount: number;
  staticItemCount: number;
  usedStaticCodes: string[];
  treeNodesCount: number;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  searchActive: boolean;
  filteredTree: TestItemsFilterResult;
  quickFilter: TestItemsQuickFilter;
  onQuickFilterChange: (filter: TestItemsQuickFilter) => void;
  quickCounts: { incomplete: number; failed: number };
  treeRef: RefObject<TreeApi<TestItemsTreeNode> | null>;
  selectedId: string;
  selectedCaseId: string;
  onSelectNode: (node: TestItemsTreeNode) => void;
  onTreeAction: (node: TestItemsTreeNode, action: TestItemsTreeAction) => void;
  onRenameNode: (node: TestItemsTreeNode, name: string) => void;
  onTreeMove: (move: TestItemsTreeMove) => void;
  staticEnsurePending: boolean;
  onEnsureStaticItems: () => void;
  onCreateOpen: () => void;
  onRequirementsOpen: () => void;
  onFolderOpen: () => void;
  onStaticDeleteOpen: () => void;
};

export function TestItemsWorkbenchTreePane({
  projectId,
  workspace,
  scopedItemCount,
  staticItemCount,
  usedStaticCodes,
  treeNodesCount,
  searchInput,
  onSearchInputChange,
  searchActive,
  filteredTree,
  quickFilter,
  onQuickFilterChange,
  quickCounts,
  treeRef,
  selectedId,
  selectedCaseId,
  onSelectNode,
  onTreeAction,
  onRenameNode,
  onTreeMove,
  staticEnsurePending,
  onEnsureStaticItems,
  onCreateOpen,
  onRequirementsOpen,
  onFolderOpen,
  onStaticDeleteOpen,
}: TestItemsWorkbenchTreePaneProps) {
  const { issues, activeIssue, selectIssue } = useTestItemsIssues(projectId, workspace);
  const nodesWithIssues = useMemo(
    () => attachIssueNodes(filteredTree.nodes, issues),
    [filteredTree.nodes, issues],
  );
  return (
    <aside className={styles.treePane}>
      <div className={styles.toolbar}>
        {!workspace.allRounds ? (
          <div className={styles.toolbarPrimary}>
            <Button size="sm" className={styles.createButton} onClick={onCreateOpen}>
              <Plus aria-hidden />
              新增测试项
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="outline"
                  className={styles.requirementButton}
                  aria-label="从已确认需求创建测试项"
                  onClick={onRequirementsOpen}
                >
                  <ListPlus aria-hidden />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">从已确认需求创建测试项</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  className={styles.folderButton}
                  aria-label="新建文件夹"
                  onClick={onFolderOpen}
                >
                  <FolderPlus aria-hidden />
                  <span className={styles.folderLabel}>新建文件夹</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">新建文件夹</TooltipContent>
            </Tooltip>
          </div>
        ) : (
          <span className={styles.readOnlyChip}>跨轮聚合 · 只读</span>
        )}
        {!workspace.allRounds ? (
          <div className={styles.toolbarSecondary}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="outline"
                  className={styles.utilityButton}
                  aria-label="补齐推荐静态测试项"
                  disabled={staticEnsurePending}
                  onClick={onEnsureStaticItems}
                >
                  <Sparkles aria-hidden />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">按安全等级补齐静态测试项</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="outline"
                  className={`${styles.utilityButton} ${styles.utilityDanger}`}
                  aria-label="删除全部静态测试项"
                  disabled={staticItemCount === 0}
                  onClick={onStaticDeleteOpen}
                >
                  <Trash2 aria-hidden />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">删除全部静态测试项</TooltipContent>
            </Tooltip>
          </div>
        ) : null}
        <span className={styles.roundChip}>
          {workspace.allRounds ? `${workspace.rounds.length} 轮` : workspace.round.name}
        </span>
      </div>
      <div className={styles.searchRow}>
        <div className={styles.searchField}>
          <Search className={styles.searchGlyph} aria-hidden />
          <Input
            className={styles.searchInput}
            value={searchInput}
            placeholder="搜索名称 / 标识 / 子项 / YL_ID"
            aria-label="搜索测试项"
            onChange={(event) => onSearchInputChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && searchInput !== "") {
                event.preventDefault();
                onSearchInputChange("");
              }
            }}
          />
          {searchInput !== "" ? (
            <button
              type="button"
              className={styles.searchClear}
              aria-label="清空搜索"
              onClick={() => onSearchInputChange("")}
            >
              <X aria-hidden />
            </button>
          ) : null}
        </div>
      </div>
      <div className={styles.filterRow}>
        <ToggleGroup
          type="single"
          value={quickFilter}
          onValueChange={(value) => {
            if (value) onQuickFilterChange(value as TestItemsQuickFilter);
          }}
          aria-label="测试项快捷筛选"
        >
          <ToggleGroupItem value="all">全部</ToggleGroupItem>
          <ToggleGroupItem value="incomplete">
            未完善<span className={styles.quickChipCount}>{quickCounts.incomplete}</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="failed">
            有失败<span className={styles.quickChipCount}>{quickCounts.failed}</span>
          </ToggleGroupItem>
        </ToggleGroup>
        <div className={styles.treeActions}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className={styles.treeActionButton}
                aria-label="展开全部"
                onClick={() => treeRef.current?.openAll()}
              >
                <ChevronsUpDown aria-hidden />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">展开全部</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className={styles.treeActionButton}
                aria-label="收起全部"
                onClick={() => treeRef.current?.closeAll()}
              >
                <ChevronsDownUp aria-hidden />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">收起全部</TooltipContent>
          </Tooltip>
        </div>
      </div>
      <div className={styles.toolbarMeta}>
        <span className={styles.metaChip} data-tone="blue">
          <ListChecks aria-hidden />
          测试项 {scopedItemCount}
        </span>
        <span className={styles.metaChip} data-tone="green">
          <Rows3 aria-hidden />
          用例 {workspace.cases.length}
        </span>
        {usedStaticCodes.length > 0 ? (
          <span className={styles.metaChip} data-tone="amber">
            静态 {usedStaticCodes.join("/")} 已建
          </span>
        ) : null}
      </div>
      <div className={styles.treeBody}>
        {treeNodesCount === 0 ? (
          <div className={styles.emptyGuide}>
            <p className={styles.emptyTitle}>
              {workspace.allRounds ? "还没有任何轮次测试项" : "还没有测试项"}
            </p>
            <p className={styles.emptyText}>
              {workspace.allRounds
                ? "切换到一个具体轮次后可新增测试项。"
                : "从类型开始建第一条测试项，充分性要求与通过准则会按类型自动预填。"}
            </p>
            {!workspace.allRounds ? (
              <Button size="sm" onClick={onCreateOpen}>
                <Plus aria-hidden />
                新增测试项
              </Button>
            ) : null}
          </div>
        ) : searchActive && filteredTree.nodes.length === 0 ? (
          <div className={styles.emptyResult}>
            <span className={styles.emptyResultIcon} aria-hidden>
              <SearchX />
            </span>
            <div className={styles.emptyResultCopy}>
              <p>没有匹配的测试项或用例</p>
              <span>调整关键词或清除筛选后再试。</span>
            </div>
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                onSearchInputChange("");
                onQuickFilterChange("all");
              }}
            >
              清除搜索与筛选
            </Button>
          </div>
        ) : (
          <TestItemsTree
            nodes={nodesWithIssues}
            storageKey={`cm:test-items-tree:${projectId}`}
            selectedId={selectedId}
            selectedCaseId={selectedCaseId}
            selectedIssueId={activeIssue?.id ?? ""}
            treeRef={treeRef}
            forceExpanded={searchActive}
            onSelect={(node) => {
              // 问题单节点只切换右侧面板，不走测试项/用例的选中逻辑。
              if (node.kind === "issue") {
                selectIssue(node.refId ?? "");
                return;
              }
              selectIssue("");
              onSelectNode(node);
            }}
            onAction={workspace.allRounds ? undefined : onTreeAction}
            onRenameNode={workspace.allRounds ? undefined : onRenameNode}
            onMoveNode={workspace.allRounds ? undefined : onTreeMove}
            readOnly={workspace.allRounds}
          />
        )}
      </div>
      {searchActive ? (
        <div className={styles.treeFooter}>
          显示 {filteredTree.itemMatches} 项 · {filteredTree.caseMatches} 用例
        </div>
      ) : null}
    </aside>
  );
}
