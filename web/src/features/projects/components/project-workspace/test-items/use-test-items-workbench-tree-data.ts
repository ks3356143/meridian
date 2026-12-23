import { useMemo } from "react";
import type { TestItemsWorkspace } from "@/features/test-items/types";
import type { Project } from "../../../types";
import { buildTestItemsTree, platformApplies } from "./test-items-tree-model";
import { filterTestItemsTree, type TestItemsQuickFilter } from "./test-items-tree-filter";

/** 测试项页的派生树数据：类型筛选、树节点、搜索/快捷筛选结果与静态项统计。 */
export function useTestItemsWorkbenchTreeData(options: {
  workspace: TestItemsWorkspace | undefined;
  typeFilter: string;
  platform: Project["platform"];
  searchQuery: string;
  quickFilter: TestItemsQuickFilter;
}) {
  const { workspace, typeFilter, platform, searchQuery, quickFilter } = options;
  const scopedWorkspace = useMemo(() => {
    if (!workspace || typeFilter === "") return workspace;
    const items = workspace.items.filter((item) => item.typeCode === typeFilter);
    const itemIds = new Set(items.map((item) => item.id));
    return {
      ...workspace,
      items,
      cases: workspace.cases.filter((itemCase) => itemIds.has(itemCase.testItemId)),
      folders: workspace.folders.filter((folder) => folder.typeCode === typeFilter),
      counts: Object.fromEntries(
        Object.entries(workspace.counts).filter(([itemId]) => itemIds.has(itemId)),
      ),
    };
  }, [typeFilter, workspace]);
  const activeTypes = useMemo(
    () =>
      (workspace?.types ?? [])
        .filter((type) => type.isEnabled && platformApplies(type.platformScope, platform))
        .sort((left, right) => left.outputOrder - right.outputOrder),
    [platform, workspace?.types],
  );
  const treeNodes = useMemo(
    () => (scopedWorkspace ? buildTestItemsTree(scopedWorkspace, platform) : []),
    [platform, scopedWorkspace],
  );
  const searchActive = searchQuery.trim() !== "" || quickFilter !== "all";
  // 静态项计数随筛选与数据变化重算；用 Set 把逐项线性查找降为 O(1)。
  const staticItemCount = useMemo(() => {
    if (!scopedWorkspace) return 0;
    const staticCodes = new Set(
      activeTypes.filter((type) => type.isStatic).map((type) => type.code),
    );
    return scopedWorkspace.items.filter((item) => staticCodes.has(item.typeCode)).length;
  }, [scopedWorkspace, activeTypes]);
  const filteredTree = useMemo(
    () => filterTestItemsTree(treeNodes, searchQuery, quickFilter),
    [treeNodes, searchQuery, quickFilter],
  );
  // 快捷筛选计数（未完善 / 有失败）：走一遍完整树，与树徽章同口径。
  const quickCounts = useMemo(() => {
    let incomplete = 0;
    let failed = 0;
    const walk = (list: typeof treeNodes) => {
      for (const node of list) {
        if (node.kind === "item") {
          if (node.incomplete) incomplete += 1;
          if ((node.children ?? []).some((child) => child.status === "failed")) failed += 1;
        }
        if (node.children && node.children.length > 0) walk(node.children);
      }
    };
    walk(treeNodes);
    return { incomplete, failed };
  }, [treeNodes]);
  // DC/SA/CR/CW 每轮各一个：已存在的静态类型不再出现在新增选项里。
  const usedStaticCodes = useMemo(() => {
    const staticCodes = new Set(
      activeTypes.filter((type) => type.isStatic).map((type) => type.code),
    );
    return [
      ...new Set(
        (scopedWorkspace?.items ?? [])
          .map((item) => item.typeCode)
          .filter((code) => staticCodes.has(code)),
      ),
    ];
  }, [activeTypes, scopedWorkspace?.items]);

  return {
    scopedWorkspace,
    activeTypes,
    treeNodes,
    searchActive,
    staticItemCount,
    filteredTree,
    quickCounts,
    usedStaticCodes,
  };
}
