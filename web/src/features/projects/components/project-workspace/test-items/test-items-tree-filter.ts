import type { TestItemsTreeNode } from "./test-items-tree-model";

export type TestItemsQuickFilter = "all" | "incomplete" | "failed";

export type TestItemsFilterResult = {
  nodes: TestItemsTreeNode[];
  /** 过滤后可见的测试项数 / 用例数（树底部「显示 X 项 · Y 用例」）。 */
  itemMatches: number;
  caseMatches: number;
};

/**
 * 搜索（名称/标识/子项名/用例名/YL_ID）与快捷筛选（全部 / 未完善 / 有失败）叠加过滤：
 * 命中测试项保留其全部用例；仅用例命中时保留命中的用例与父测试项；容器整枝无命中则隐藏。
 * 搜索 / 筛选态由 TestItemsTree 强制展开命中分支（forceExpanded）。
 */
export function filterTestItemsTree(
  nodes: TestItemsTreeNode[],
  query: string,
  filter: TestItemsQuickFilter,
): TestItemsFilterResult {
  const keyword = query.trim().toLowerCase();
  if (keyword === "" && filter === "all") {
    return { nodes, itemMatches: 0, caseMatches: 0 };
  }

  const counters = { items: 0, cases: 0 };
  const filterNode = (node: TestItemsTreeNode): TestItemsTreeNode | null => {
    if (node.kind === "round" || node.kind === "group" || node.kind === "folder") {
      const children = (node.children ?? [])
        .map(filterNode)
        .filter((child): child is TestItemsTreeNode => child !== null);
      return children.length > 0 ? { ...node, children } : null;
    }
    if (node.kind !== "item") return null;

    if (filter === "incomplete" && !node.incomplete) return null;
    let cases = node.children ?? [];
    if (filter === "failed") {
      cases = cases.filter((child) => child.status === "failed");
      if (cases.length === 0) return null;
    }
    const itemHit = keyword === "" || (node.searchText ?? "").includes(keyword);
    if (keyword !== "" && !itemHit) {
      const hitCases = cases.filter((child) => (child.searchText ?? "").includes(keyword));
      if (hitCases.length === 0) return null;
      cases = hitCases;
    }
    counters.items += 1;
    counters.cases += cases.length;
    return { ...node, children: cases };
  };

  const filtered = nodes.map(filterNode).filter((node): node is TestItemsTreeNode => node !== null);
  return { nodes: filtered, itemMatches: counters.items, caseMatches: counters.cases };
}
