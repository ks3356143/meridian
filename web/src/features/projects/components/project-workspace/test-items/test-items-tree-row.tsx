import { useEffect, useRef } from "react";
import {
  Bug,
  ChevronRight,
  ClipboardList,
  Folder,
  FolderOpen,
  History,
  ListChecks,
} from "lucide-react";
import type { NodeApi, RowRendererProps } from "react-arborist";
import { cn } from "cn";
import { Fade } from "@animate-ui/react/primitives/effects/fade";
import { TruncatedText } from "@/components/shared/truncated-text";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { caseStatusLabel, categoryTone } from "./test-items-design";
import type { TestItemsTreeNode } from "./test-items-tree-model";
import styles from "./test-items-tree.module.css";

/** 容器行点击 = 展开/收起；测试项与用例行点击 = 选中。 */
function handleNodeClick(
  node: NodeApi<TestItemsTreeNode>,
  onSelect: (node: TestItemsTreeNode) => void,
  onToggle: (id: string) => void,
) {
  const data = node.data;
  if (data.kind === "round" || data.kind === "group" || data.kind === "folder") {
    onToggle(node.id);
    return;
  }
  node.select();
  node.focus();
  onSelect(data);
}

export function TestItemsTreeRowHost({
  node,
  attrs,
  innerRef,
  children,
  onSelect,
  onToggle,
}: RowRendererProps<TestItemsTreeNode> & {
  onSelect: (node: TestItemsTreeNode) => void;
  onToggle: (id: string) => void;
}) {
  const row = (
    <div
      {...attrs}
      ref={innerRef}
      role="treeitem"
      tabIndex={-1}
      data-id={node.id}
      className={cn(styles.rowHost, node.isSelected && styles.rowSelected)}
      data-kind={node.data.kind}
      data-tone={categoryTone(node.data.category ?? "")}
      data-incomplete={node.data.incomplete ? "true" : undefined}
      onClick={() => handleNodeClick(node, onSelect, onToggle)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        handleNodeClick(node, onSelect, onToggle);
      }}
    >
      {children}
    </div>
  );
  return (
    <Fade asChild initialOpacity={0.82} transition={{ duration: 0.14, ease: "easeOut" }}>
      {row}
    </Fade>
  );
}

/** 行内重命名输入：复用行高，Enter 提交 / Esc 取消 / 失焦取消。 */
function TreeRenameInput({ node }: { node: NodeApi<TestItemsTreeNode> }) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  return (
    <input
      ref={inputRef}
      className={styles.renameInput}
      defaultValue={node.data.label}
      aria-label="重命名"
      onClick={(event) => event.stopPropagation()}
      onBlur={() => node.reset()}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          node.reset();
        }
        if (event.key === "Enter") {
          event.preventDefault();
          node.submit(event.currentTarget.value);
        }
      }}
    />
  );
}

export function TestItemsTreeRow({
  node,
  style,
  dragHandle,
  onToggle,
}: {
  node: NodeApi<TestItemsTreeNode>;
  style: React.CSSProperties;
  dragHandle?: (el: HTMLDivElement | null) => void;
  onToggle: (id: string) => void;
}) {
  const data = node.data;
  const tone = categoryTone(data.category ?? "");
  const isContainer = data.kind === "round" || data.kind === "group" || data.kind === "folder";
  // 每层都给类型图标：文件夹 Folder / 测试项 ListChecks / 用例 ClipboardList / 问题单 Bug，层级一眼分清。
  const Icon =
    data.kind === "round"
      ? History
      : isContainer
        ? node.isOpen
          ? FolderOpen
          : Folder
        : data.kind === "case"
          ? ClipboardList
          : data.kind === "issue"
            ? Bug
            : ListChecks;
  const hasMeta =
    data.count !== undefined ||
    (data.kind === "group" && Boolean(data.typeCode)) ||
    (data.kind === "item" &&
      Boolean(data.staticBadge || data.implicit || data.incomplete || data.roundNumber)) ||
    data.kind === "case" ||
    data.kind === "issue";

  return (
    <div
      style={style}
      className={styles.row}
      ref={dragHandle}
      // 展开/收起动效脚本按这两个属性定位行（与需求树同一套约定）。
      data-tree-row="true"
      data-node-id={node.id}
    >
      <span
        className={styles.twisty}
        data-open={node.isOpen ? "true" : "false"}
        // 折叠箭头自己消费点击：行点击是"选中"，箭头才是展开/收起。
        onClick={(event) => {
          event.stopPropagation();
          if (!node.isLeaf) onToggle(node.id);
        }}
        aria-hidden
      >
        {node.isLeaf ? (
          <span className={styles.leafDot} />
        ) : (
          <ChevronRight className={styles.twistyIcon} />
        )}
      </span>
      <Icon className={styles.icon} aria-hidden />
      {data.kind === "case" ? <span className={styles.caseDot} data-status={data.status} /> : null}
      {data.kind === "item" && !data.isStatic ? (
        <span className={styles.toneDot} data-tone={tone} aria-hidden />
      ) : null}
      {data.identifier ? <span className={styles.ident}>{data.identifier}</span> : null}
      {node.isEditing ? (
        <TreeRenameInput node={node} />
      ) : (
        // 只在真实溢出时挂 Tooltip；长标签省略后不再挤开右侧状态徽章。
        <TruncatedText value={data.label} tooltipValue={data.label} className={styles.label} />
      )}
      {hasMeta ? (
        <span className={styles.meta}>
          {data.count !== undefined ? (
            <span className={styles.count} data-tone={data.kind === "group" ? tone : undefined}>
              {data.count}
            </span>
          ) : null}
          {data.kind === "group" && data.typeCode ? (
            <span className={styles.typeChip} data-tone={tone}>
              {data.typeCode}
            </span>
          ) : null}
          {data.kind === "item" ? (
            <>
              {data.roundNumber ? (
                <span className={styles.roundBadge}>第 {data.roundNumber} 轮</span>
              ) : null}
              {data.staticBadge ? (
                <span className={styles.staticProgress}>{data.staticBadge}</span>
              ) : null}
              {data.implicit ? <span className={styles.implicitChip}>隐含</span> : null}
              {data.incomplete ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className={styles.incomplete}>未完善</span>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    {data.missing?.length ? `缺：${data.missing.join("、")}` : "未完善"}
                  </TooltipContent>
                </Tooltip>
              ) : null}
            </>
          ) : null}
          {data.kind === "case" ? (
            <span className={styles.caseStatus} data-status={data.status}>
              {caseStatusLabel(data.status ?? "pending")}
            </span>
          ) : null}
          {data.kind === "issue" ? (
            <>
              <span className={styles.issueLevel} data-level={data.level}>
                {data.level}
              </span>
              <span className={styles.issueStatus} data-status={data.status}>
                {data.status === "closed" ? "已关闭" : "开放"}
              </span>
            </>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}
