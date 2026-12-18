import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Tree, type NodeRendererProps, type TreeApi } from "react-arborist";
import type { RequirementRecord } from "@/features/requirements/types";
import { TREE_BASE_OVERSCAN, useRequirementTreeMotion } from "./use-requirement-tree-motion";
import { type RequirementSearchHit } from "./use-requirement-search";
import styles from "./requirements-tree.module.css";
import {
  confirmedTreeRowContext,
  getNaturalTreeHeight,
  type ConfirmedRequirementNode,
} from "./requirements-tree-types";
import { ConfirmedTreeRow, ConfirmedTreeRowRenderer } from "./requirements-tree-row";

export function ConfirmedTree({
  nodes,
  selectedId,
  highlightedCreatedId,
  structureSignature,
  batchMode,
  selectedIds,
  onSelect,
  onCopy,
  onDelete,
  onToggleRequirement,
  onToggleSource,
  onRegisterExitAnimation,
  naturalHeight,
  treeRef,
  searchHitsById,
  activeSearchId,
  searchActive,
}: {
  nodes: ConfirmedRequirementNode[];
  selectedId: string;
  highlightedCreatedId: string;
  structureSignature: string;
  batchMode: boolean;
  selectedIds: string[];
  onSelect: (requirement: RequirementRecord) => void;
  onCopy: (requirement: RequirementRecord) => void;
  onDelete: (requirement: RequirementRecord) => void;
  onToggleRequirement: (id: string, checked: boolean) => void;
  onToggleSource: (sourceId: string, checked: boolean, requirementIds?: string[]) => void;
  onRegisterExitAnimation: (requestExit: (id: string) => Promise<void>) => void;
  naturalHeight: boolean;
  treeRef: RefObject<TreeApi<ConfirmedRequirementNode> | null>;
  searchHitsById: Map<string, RequirementSearchHit>;
  activeSearchId: string;
  searchActive: boolean;
}) {
  const shellRef = useRef<HTMLDivElement>(null);
  const rowHandlersRef = useRef({ onCopy, onDelete, onSelect });
  const [height, setHeight] = useState(360);
  const selectedTreeId = selectedId ? `requirement:${selectedId}` : "";
  const { overscanBoost, requestTreeToggle, requestTreeExit } = useRequirementTreeMotion({
    shellRef,
    structureSignature,
    treeRef,
    selectedTreeId,
  });

  useEffect(() => {
    onRegisterExitAnimation(requestTreeExit);
  }, [onRegisterExitAnimation, requestTreeExit]);

  useEffect(() => {
    rowHandlersRef.current = { onCopy, onDelete, onSelect };
  }, [onCopy, onDelete, onSelect]);

  // 与候选树同一原因：空状态不挂载树容器，nodes 变非空后需要重新测量高度。
  useLayoutEffect(() => {
    if (naturalHeight) return;

    const element = shellRef.current;
    if (!element) return;
    const updateHeight = () => {
      const nextHeight = element.clientHeight;
      if (nextHeight > 0) setHeight(nextHeight);
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(element);
    return () => observer.disconnect();
  }, [naturalHeight, nodes.length]);

  useEffect(() => {
    const tree = treeRef.current;
    if (!tree) return;

    if (!selectedTreeId) {
      if (tree.selectedIds.size > 0) tree.deselectAll();
      return;
    }

    if (tree.isSelected(selectedTreeId)) return;
    tree.setSelection({
      ids: [selectedTreeId],
      anchor: selectedTreeId,
      mostRecent: selectedTreeId,
    });
    tree.openParents(selectedTreeId);
    window.requestAnimationFrame(() => {
      void tree.scrollTo(selectedTreeId, "center");
    });
  }, [selectedTreeId, treeRef]);

  const renderNode = useCallback(
    (props: NodeRendererProps<ConfirmedRequirementNode>) => (
      <ConfirmedTreeRow
        {...props}
        handlersRef={rowHandlersRef}
        highlightedCreatedId={highlightedCreatedId}
      />
    ),
    [highlightedCreatedId],
  );

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const rowState = useMemo(
    () => ({
      activeSearchId,
      batchMode,
      searchActive,
      searchHitsById,
      selectedIdSet,
      onToggleRequirement,
      onToggleSource,
    }),
    [
      activeSearchId,
      batchMode,
      searchActive,
      searchHitsById,
      selectedIdSet,
      onToggleRequirement,
      onToggleSource,
    ],
  );

  if (!nodes.length) return <div className={styles.empty} />;

  return (
    <div
      ref={shellRef}
      className={styles.treeShell}
      onClickCapture={(event) => {
        const chevron = (event.target as HTMLElement).closest(`.${styles.chevron}`);
        if (!chevron) return;

        const row = chevron.closest("[role='treeitem']");
        const nodeId = row?.querySelector<HTMLElement>(`.${styles.row}`)?.dataset.nodeId;
        if (!nodeId) return;

        event.preventDefault();
        event.stopPropagation();
        requestTreeToggle(nodeId);
      }}
      onKeyDownCapture={(event) => {
        if ((event.target as HTMLElement).closest('[data-slot="checkbox"]')) return;

        const target = event.target as HTMLElement;
        const targetRow =
          target.closest<HTMLElement>('[data-tree-row="true"]') ??
          target.querySelector<HTMLElement>('[data-tree-row="true"]');
        if (targetRow?.dataset.nodeType === "requirement" && event.key === "ArrowRight") {
          event.preventDefault();
          event.stopPropagation();
          return;
        }

        const node = treeRef.current?.focusedNode;
        if (!node) return;
        if (node.isLeaf) return;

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
      <confirmedTreeRowContext.Provider value={rowState}>
        <Tree<ConfirmedRequirementNode>
          key={nodes[0]?.key ?? "confirmed"}
          ref={treeRef}
          data={nodes}
          className={styles.tree}
          aria-label="已确认需求树"
          height={naturalHeight ? getNaturalTreeHeight(nodes) : height}
          width="100%"
          rowHeight={30}
          indent={14}
          overscanCount={TREE_BASE_OVERSCAN + overscanBoost}
          openByDefault
          initialOpenState={{ [nodes[0].key]: true }}
          idAccessor={(node) => node.key}
          renderRow={ConfirmedTreeRowRenderer}
          selectionFollowsFocus={false}
          disableMultiSelection
          disableDrag
          disableDrop
          disableEdit
          onActivate={(node) => {
            if (node.data.type === "requirement" && node.data.requirement) {
              onSelect(node.data.requirement);
            }
          }}
          onFocus={(node) => {
            if (node.data.type === "requirement" && node.data.requirement) {
              onSelect(node.data.requirement);
            }
          }}
        >
          {renderNode}
        </Tree>
      </confirmedTreeRowContext.Provider>
    </div>
  );
}
