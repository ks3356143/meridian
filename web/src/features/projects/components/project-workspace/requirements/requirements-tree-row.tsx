import { useContext, type RefObject } from "react";
import type { NodeRendererProps, RowRendererProps } from "react-arborist";
import {
  AlertTriangle,
  BookOpen,
  ChevronRight,
  CopyPlus,
  FileText,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { TruncatedText } from "@/components/shared/truncated-text";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { RequirementRecord } from "@/features/requirements/types";
import { requirementSearchFieldLabels } from "./use-requirement-search";
import styles from "./requirements-tree.module.css";
import {
  confirmedTreeRowContext,
  isRequirementIdentifierPending,
  type ConfirmedRequirementNode,
} from "./requirements-tree-types";

type ConfirmedTreeRowProps = NodeRendererProps<ConfirmedRequirementNode> & {
  highlightedCreatedId: string;
  handlersRef: RefObject<{
    onCopy: (requirement: RequirementRecord) => void;
    onDelete: (requirement: RequirementRecord) => void;
    onSelect: (requirement: RequirementRecord) => void;
  }>;
};

export function ConfirmedTreeRowRenderer({
  node,
  attrs,
  innerRef,
  children,
}: RowRendererProps<ConfirmedRequirementNode>) {
  const selectNode = () => {
    node.tree.setSelection({
      ids: [node.id],
      anchor: node.id,
      mostRecent: node.id,
    });
    node.tree.focus(node, { scroll: false });
  };

  return (
    <div
      {...attrs}
      role="treeitem"
      tabIndex={-1}
      ref={innerRef}
      onFocus={(event) => event.stopPropagation()}
      onClick={selectNode}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        selectNode();
      }}
    >
      {children}
    </div>
  );
}

export function ConfirmedTreeRow({
  node,
  style,
  dragHandle,
  handlersRef,
  highlightedCreatedId,
}: ConfirmedTreeRowProps) {
  const data = node.data;
  const rowState = useContext(confirmedTreeRowContext);
  if (!rowState) return null;
  const Icon = data.type === "source" ? BookOpen : FileText;
  const guideCount = node.level;
  const requirement = data.requirement;
  const requirementId = requirement?.id ?? "";
  const searchHit =
    rowState.searchActive && requirementId ? rowState.searchHitsById.get(requirementId) : undefined;
  const isSearchCurrent =
    rowState.searchActive && requirementId && rowState.activeSearchId === requirementId;
  const searchGroupHit =
    rowState.searchActive && !requirement
      ? data.children.find(
          (child) => child.requirement && rowState.searchHitsById.has(child.requirement.id),
        )
      : undefined;
  const checked = requirementId !== "" && rowState.selectedIdSet.has(requirementId);
  const childCheckedCount = data.children.filter((child) =>
    rowState.selectedIdSet.has(child.requirement?.id ?? ""),
  ).length;
  const sourceCheckState =
    data.children.length === 0
      ? false
      : childCheckedCount === data.children.length
        ? true
        : childCheckedCount > 0
          ? "indeterminate"
          : false;

  const row = (
    <div
      ref={dragHandle}
      style={style}
      data-node-type={data.type}
      data-node-id={node.id}
      data-tree-row="true"
      data-incomplete={requirement && !requirement.hasDescription ? "true" : undefined}
      data-identifier-pending={
        requirement && isRequirementIdentifierPending(requirement) ? "true" : undefined
      }
      data-selected={node.isSelected ? "true" : undefined}
      data-created={
        requirementId !== "" && requirementId === highlightedCreatedId ? "true" : undefined
      }
      data-open={node.isOpen ? "true" : undefined}
      data-search={searchHit ? "true" : undefined}
      data-search-current={isSearchCurrent ? "true" : undefined}
      data-search-group={searchGroupHit ? "true" : undefined}
      className={styles.row}
      onContextMenu={
        data.type === "requirement" && requirement
          ? () => handlersRef.current.onSelect(requirement)
          : undefined
      }
    >
      <span className={styles.guides} aria-hidden="true">
        {Array.from({ length: guideCount }, (_, index) => (
          <span
            key={index}
            className={styles.guide}
            data-guide-level={index + 1}
            data-guide-current={index === guideCount - 1 ? "true" : undefined}
          />
        ))}
      </span>
      {rowState.batchMode ? (
        data.type === "source" && data.children.length === 0 ? (
          <span className={styles.rowCheckSpacer} aria-hidden />
        ) : (
          <Checkbox
            className={styles.rowCheck}
            checked={data.type === "source" ? sourceCheckState : checked}
            aria-label={
              data.type === "source" ? `选择${data.title}下全部需求` : `选择需求 ${data.title}`
            }
            onClick={(event) => event.stopPropagation()}
            onCheckedChange={(value) => {
              if (data.type === "source") {
                rowState.onToggleSource(
                  data.key.replace(/^source:/, ""),
                  value === true,
                  data.children.map((child) => child.requirement?.id ?? "").filter(Boolean),
                );
              } else if (requirementId) {
                rowState.onToggleRequirement(requirementId, value === true);
              }
            }}
          />
        )
      ) : null}
      {data.children.length > 0 ? (
        <span
          className={styles.chevron}
          aria-hidden
          onClick={(event) => {
            event.stopPropagation();
            node.toggle();
          }}
        >
          <ChevronRight />
        </span>
      ) : (
        <span className={styles.chevronSpacer} aria-hidden />
      )}
      <span className={styles.icon} aria-hidden>
        <Icon />
      </span>
      <TruncatedText value={data.title} className={styles.title} />
      {searchHit ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className={styles.searchMarker} aria-label={`搜索命中：${searchHit.excerpt}`}>
              <Search aria-hidden />
            </span>
          </TooltipTrigger>
          <TooltipContent side="top" className={styles.searchTooltip}>
            <span className={styles.searchTooltipFields}>
              {searchHit.fields.map((field) => requirementSearchFieldLabels[field]).join(" / ")}
            </span>
            <span className={styles.searchTooltipExcerpt}>{searchHit.excerpt}</span>
          </TooltipContent>
        </Tooltip>
      ) : null}
      {data.type === "source" ? (
        <Badge variant="primary" className={styles.countBadge}>
          {data.count}
        </Badge>
      ) : null}
      {data.type === "source" && data.incompleteCount > 0 ? (
        <Badge variant="warning" className={styles.incompleteCountBadge}>
          待补 {data.incompleteCount}
        </Badge>
      ) : null}
      {requirement && !requirement.hasDescription ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className={styles.incompleteMarker}
              aria-label="待补描述；补全后才能关联测试项"
            >
              <AlertTriangle aria-hidden />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" className={styles.incompleteTooltip}>
            待补描述；补全后才能关联测试项。
          </TooltipContent>
        </Tooltip>
      ) : null}
      {requirement && isRequirementIdentifierPending(requirement) ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className={styles.identifierMarker} aria-label="标识待确认">
              <Sparkles aria-hidden />
            </span>
          </TooltipTrigger>
          <TooltipContent side="top" className={styles.identifierTooltip}>
            标识待确认；可在详情复核或手工替换。
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );

  if (data.type !== "requirement" || !requirement) return row;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuLabel>需求操作</ContextMenuLabel>
        <ContextMenuItem onSelect={() => handlersRef.current.onCopy(requirement)}>
          <CopyPlus aria-hidden />
          复制新增...
        </ContextMenuItem>
        <ContextMenuItem
          variant="destructive"
          onSelect={() => handlersRef.current.onDelete(requirement)}
        >
          <Trash2 aria-hidden />
          删除需求...
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
