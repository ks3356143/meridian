import type { Issue } from "@/features/test-items/types";
import type { TestItemsTreeNode } from "./test-items-tree-model";

/**
 * 把问题单挂到用例下面：问题单从检查项立，检查项属于测试项，取该测试项的第一个用例作为父节点；
 * 测试项没有用例时直接挂在测试项下，避免入口丢失。
 */
export function attachIssueNodes(nodes: TestItemsTreeNode[], issues: Issue[]): TestItemsTreeNode[] {
  if (issues.length === 0) return nodes;
  const byItem = new Map<string, Issue[]>();
  for (const issue of issues) {
    const list = byItem.get(issue.testItemId);
    if (list) list.push(issue);
    else byItem.set(issue.testItemId, [issue]);
  }
  const toNode = (issue: Issue): TestItemsTreeNode => ({
    id: `issue:${issue.id}`,
    kind: "issue",
    label: issue.title,
    refId: issue.id,
    status: issue.status,
    level: issue.level,
    searchText: issue.title.toLowerCase(),
  });
  const walk = (list: TestItemsTreeNode[]): TestItemsTreeNode[] =>
    list.map((node) => {
      if (!node.children?.length) return node;
      const children = walk(node.children);
      if (node.kind !== "item") return { ...node, children };
      const itemIssues = byItem.get(node.refId ?? "");
      if (!itemIssues?.length) return { ...node, children };
      const issueNodes = [...itemIssues]
        .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
        .map(toNode);
      const caseIndex = children.findIndex((child) => child.kind === "case");
      if (caseIndex < 0) return { ...node, children: [...children, ...issueNodes] };
      const target = children[caseIndex];
      children[caseIndex] = { ...target, children: [...(target.children ?? []), ...issueNodes] };
      return { ...node, children };
    });
  return walk(nodes);
}
