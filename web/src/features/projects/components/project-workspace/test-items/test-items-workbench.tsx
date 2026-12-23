import { useMemo, useRef, useState } from "react";
import type { TreeApi } from "react-arborist";
import { QueryError, QueryLoading } from "@/components/shared/query-state";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useLastPresent } from "@/hooks/use-last-present";
import { useSubtleReveal } from "@/hooks/use-subtle-reveal";
import { EntranceFade } from "@/components/shared/entrance-fade";
import type { Project } from "../../../types";
import type { TestItemsTreeNode } from "./test-items-tree-model";
import type { TestItemsQuickFilter } from "./test-items-tree-filter";
import { TestItemsViewBar } from "./test-items-view-bar";
import { useTestItemsWorkbench } from "./use-test-items-workbench";
import { useTestItemsWorkbenchActions } from "./use-test-items-workbench-actions";
import { TestItemsWorkbenchBody } from "./test-items-workbench-body";
import { TestItemsWorkbenchDialogs, type PendingDelete } from "./test-items-workbench-dialogs";
import { TestItemsWorkbenchDetailPane } from "./test-items-workbench-detail-pane";
import { resolveTestItemsWorkbenchDetailSelection } from "./test-items-workbench-detail-selection";
import { TestItemsWorkbenchSecondaryView } from "./test-items-workbench-secondary-views";
import { TestItemsWorkbenchTreePane } from "./test-items-workbench-tree-pane";
import { useTestItemsWorkbenchHandlers } from "./use-test-items-workbench-handlers";
import { useTestItemsWorkbenchSelectionSync } from "./use-test-items-workbench-selection-sync";
import { useTestItemsWorkbenchTreeData } from "./use-test-items-workbench-tree-data";
import { useTestItemsWorkbenchTreeHandlers } from "./use-test-items-workbench-tree-handlers";
import { useTestItemsWorkbenchTreeShortcuts } from "./use-test-items-workbench-tree-shortcuts";
import { useTestItemsWorkbenchViewParams } from "./use-test-items-workbench-view-params";
import styles from "./test-items-workbench.module.css";

export function TestItemsWorkbench({
  project,
  roundId,
  targetItemId,
  targetCaseId,
  targetStepId,
  onTargetItemHandled,
  onTargetCaseHandled,
  onOpenItemRound,
  onOpenCaseRound,
  onOpenStepRound,
}: {
  project: Project;
  roundId: string;
  targetItemId?: string;
  targetCaseId?: string;
  targetStepId?: string;
  onTargetItemHandled?: () => void;
  onTargetCaseHandled?: () => void;
  onOpenItemRound?: (roundId: string, itemId: string) => void;
  onOpenCaseRound?: (roundId: string, itemId: string, caseId: string) => void;
  onOpenStepRound?: (roundId: string, itemId: string, caseId: string, stepId: string) => void;
}) {
  const workbench = useTestItemsWorkbench(project, roundId);
  const {
    workbenchQuery,
    detailQuery,
    selectedId,
    setSelectedId,
    createItemMutation,
    updateItemMutation,
    deleteItemMutation,
    createFolderMutation,
    deleteFolderMutation,
    deleteCaseMutation,
    invalidateCaseData,
    ensureStaticItemsMutation,
    deleteStaticItemsMutation,
  } = workbench;
  const wideLayout = useMediaQuery("(min-width: 1321px)");
  const treeRef = useRef<TreeApi<TestItemsTreeNode>>(null);
  const pageRef = useRef<HTMLElement>(null);
  useSubtleReveal(pageRef, ":scope > *");
  const [createOpen, setCreateOpen] = useState(false);
  const [folderOpen, setFolderOpen] = useState(false);
  const [requirementsOpen, setRequirementsOpen] = useState(false);
  const [staticDeleteOpen, setStaticDeleteOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const renderedDelete = useLastPresent(pendingDelete);
  const [changeTypeOpen, setChangeTypeOpen] = useState(false);
  const [selectedCaseId, setSelectedCaseId] = useState("");
  const [stepFocus, setStepFocus] = useState<{ stepId: string; nonce: number } | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [quickFilter, setQuickFilter] = useState<TestItemsQuickFilter>("all");

  const {
    navigate,
    setSearchParams,
    view,
    typeFilter,
    changeView,
    openTypeInTree,
    clearTypeFilter,
  } = useTestItemsWorkbenchViewParams({
    projectId: project.id,
    searchInput,
    setSearchQuery,
  });

  const workspace = workbenchQuery.data;
  const {
    scopedWorkspace,
    activeTypes,
    treeNodes,
    searchActive,
    staticItemCount,
    filteredTree,
    quickCounts,
    usedStaticCodes,
  } = useTestItemsWorkbenchTreeData({
    workspace,
    typeFilter,
    platform: project.platform,
    searchQuery,
    quickFilter,
  });

  useTestItemsWorkbenchSelectionSync({
    activeTypes,
    onTargetCaseHandled,
    onTargetItemHandled,
    roundId,
    selectedId,
    setSelectedId,
    setSelectedCaseId,
    setStepFocus,
    targetCaseId,
    targetItemId,
    targetStepId,
    treeRef,
    scopedWorkspace,
  });

  const detail = detailQuery.data;
  // 详情面板是重子树（表格 + 子项卡片），树的选择、弹窗开关、面板拖拽都会让工作区重渲染；
  // 回调保持稳定引用 + 面板 memo，才能让这些无关重渲染不落到详情树上。
  const selectedItemId = detail?.item.id ?? "";

  const handlers = useTestItemsWorkbenchHandlers({
    workbench,
    workspace,
    detailQueryData: detailQuery.data,
    detail,
    selectedItemId,
    selectedCaseId,
    treeRef,
    setSelectedId,
    setSelectedCaseId,
    setStepFocus,
    setPendingDelete,
    setChangeTypeOpen,
    onOpenItemRound,
  });

  const treeHandlers = useTestItemsWorkbenchTreeHandlers({
    workbench,
    workspace,
    setPendingDelete,
    generateCaseForItem: handlers.generateCaseForItem,
  });

  const changeTypeCaseCount = useMemo(
    () =>
      detail
        ? (workspace?.cases ?? []).filter((record) => record.testItemId === detail.item.id).length
        : 0,
    [detail, workspace?.cases],
  );

  useTestItemsWorkbenchTreeShortcuts({
    workspace,
    treeRef,
    handleRenameNode: treeHandlers.handleRenameNode,
    handleTreeAction: treeHandlers.handleTreeAction,
  });

  const { handleChangeType, handleCreate, openRequirement, openAnnotationStep, openTraceTarget } =
    useTestItemsWorkbenchActions({
      projectId: project.id,
      roundId,
      workspace,
      detail,
      updateItemMutation,
      createItemMutation,
      navigate,
      setSearchParams,
      treeRef,
      setSelectedId,
      setSelectedCaseId,
      setStepFocus,
      setChangeTypeOpen,
      onOpenItemRound,
      onOpenCaseRound,
      onOpenStepRound,
    });

  const workspaceReady =
    !workspace || (roundId === "all" ? workspace.allRounds : workspace.round.id === roundId);

  if (workbenchQuery.isPending || !workspaceReady) {
    return <QueryLoading label="正在加载测试项" rows={8} />;
  }
  if (workbenchQuery.isError || !workspace) {
    return (
      <QueryError
        title="测试项加载失败"
        description="无法读取测试项工作台数据。"
        onRetry={() => void workbenchQuery.refetch()}
      />
    );
  }

  const { activeCase, activeCaseItem, caseRequirements, siblingCases, folderName } =
    resolveTestItemsWorkbenchDetailSelection({
      workspace,
      detail,
      selectedCaseId,
      activeTypes,
    });

  const viewBar = (
    <TestItemsViewBar
      view={view}
      typeFilter={typeFilter}
      allRounds={workspace.allRounds}
      roundName={workspace.round.name}
      itemCount={scopedWorkspace?.items.length ?? 0}
      caseCount={scopedWorkspace?.cases.length ?? 0}
      onViewChange={changeView}
      onClearTypeFilter={clearTypeFilter}
    />
  );

  if (view !== "tree") {
    return (
      <section ref={pageRef} className={styles.workbench}>
        {viewBar}
        <TestItemsWorkbenchSecondaryView
          view={view}
          projectId={project.id}
          roundId={roundId}
          onOpenType={openTypeInTree}
          onOpenTarget={openTraceTarget}
          onOpenRequirement={openRequirement}
          onOpenStep={openAnnotationStep}
        />
      </section>
    );
  }

  const treePane = (
    <TestItemsWorkbenchTreePane
      projectId={project.id}
      workspace={workspace}
      scopedItemCount={scopedWorkspace?.items.length ?? 0}
      staticItemCount={staticItemCount}
      usedStaticCodes={usedStaticCodes}
      treeNodesCount={treeNodes.length}
      searchInput={searchInput}
      onSearchInputChange={setSearchInput}
      searchActive={searchActive}
      filteredTree={filteredTree}
      quickFilter={quickFilter}
      onQuickFilterChange={setQuickFilter}
      quickCounts={quickCounts}
      treeRef={treeRef}
      selectedId={selectedId}
      selectedCaseId={selectedCaseId}
      onSelectNode={handlers.handleSelectNode}
      onTreeAction={treeHandlers.handleTreeAction}
      onRenameNode={treeHandlers.handleRenameNode}
      onTreeMove={treeHandlers.handleTreeMove}
      staticEnsurePending={ensureStaticItemsMutation.isPending}
      onEnsureStaticItems={() => ensureStaticItemsMutation.mutate()}
      onCreateOpen={() => setCreateOpen(true)}
      onRequirementsOpen={() => setRequirementsOpen(true)}
      onFolderOpen={() => setFolderOpen(true)}
      onStaticDeleteOpen={() => setStaticDeleteOpen(true)}
    />
  );

  const detailPane = (
    <TestItemsWorkbenchDetailPane
      projectId={project.id}
      platform={project.platform}
      members={project.members}
      workspace={workspace}
      scopedItemCount={scopedWorkspace?.items.length ?? 0}
      detail={detail}
      detailPending={detailQuery.isPending}
      detailError={detailQuery.isError}
      detailStale={detailQuery.isPlaceholderData}
      onDetailRetry={() => void detailQuery.refetch()}
      activeTypes={activeTypes}
      activeCase={activeCase}
      activeCaseItem={activeCaseItem}
      caseRequirements={caseRequirements}
      siblingCases={siblingCases}
      selectedId={selectedId}
      selectedCaseId={selectedCaseId}
      stepFocus={stepFocus}
      folderName={folderName}
      onSelectCase={handlers.handleSelectCase}
      onBackToItem={handlers.handleBackToItem}
      onPatchCase={handlers.handlePatchCase}
      onCaseChanged={invalidateCaseData}
      onPatch={handlers.handlePatch}
      onLink={handlers.handleLink}
      onUnlink={handlers.handleUnlink}
      onChangeType={handlers.handleOpenChangeType}
      onCreateSubItem={handlers.handleCreateSubItem}
      onUpdateSubItem={handlers.handleUpdateSubItem}
      onDeleteSubItem={handlers.handleDeleteSubItem}
      onDuplicateSubItem={handlers.handleDuplicateSubItem}
      onMoveSubItem={handlers.handleMoveSubItem}
      onCreateCase={handlers.handleCreateCase}
      onRequestDelete={handlers.handleOpenDelete}
      onDuplicateCase={handlers.handleDuplicateCase}
      onBatchAssign={handlers.handleBatchAssign}
      onOpenSearchHit={handlers.handleOpenSearchHit}
    />
  );

  return (
    <section ref={pageRef} className={styles.workbench}>
      {viewBar}
      <EntranceFade
        asChild
        key={view}
        initialOpacity={0.82}
        transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
      >
        <div className={styles.viewBody}>
          <TestItemsWorkbenchBody
            wideLayout={wideLayout}
            treePane={treePane}
            detailPane={detailPane}
          />
        </div>
      </EntranceFade>

      <TestItemsWorkbenchDialogs
        projectId={project.id}
        roundId={workspace.round.id}
        workspace={workspace}
        activeTypes={activeTypes}
        usedStaticCodes={usedStaticCodes}
        detail={detail}
        folderName={folderName}
        changeTypeCaseCount={changeTypeCaseCount}
        changeTypeOpen={changeTypeOpen}
        onChangeTypeOpenChange={setChangeTypeOpen}
        changeTypeSubmitting={updateItemMutation.isPending}
        onChangeTypeSubmit={handleChangeType}
        createOpen={createOpen}
        onCreateOpenChange={setCreateOpen}
        createSubmitting={createItemMutation.isPending}
        onCreateSubmit={handleCreate}
        requirementsOpen={requirementsOpen}
        onRequirementsOpenChange={setRequirementsOpen}
        onRequirementsCreated={(created) => {
          setSearchInput("");
          setQuickFilter("all");
          invalidateCaseData();
          const firstCreated = created.items.find(
            (item) => item.outcome === "created" && item.testItemId,
          );
          if (firstCreated?.testItemId) {
            setSelectedId(firstCreated.testItemId);
          }
        }}
        folderOpen={folderOpen}
        onFolderOpenChange={setFolderOpen}
        folderSubmitting={createFolderMutation.isPending}
        onCreateFolderSubmit={(payload) => createFolderMutation.mutateAsync(payload)}
        staticDeleteOpen={staticDeleteOpen}
        onStaticDeleteOpenChange={setStaticDeleteOpen}
        staticItemCount={staticItemCount}
        onDeleteStaticItems={() => void deleteStaticItemsMutation.mutateAsync()}
        renderedDelete={renderedDelete}
        pendingDeleteOpen={pendingDelete !== null}
        onPendingDeleteClose={() => setPendingDelete(null)}
        onConfirmPendingDelete={() => {
          if (!renderedDelete) return;
          if (renderedDelete.kind === "item") {
            void deleteItemMutation.mutateAsync(renderedDelete.id);
          } else if (renderedDelete.kind === "folder") {
            void deleteFolderMutation.mutateAsync(renderedDelete.id);
          } else {
            void deleteCaseMutation.mutateAsync({
              testItemId: renderedDelete.testItemId,
              id: renderedDelete.id,
            });
          }
        }}
      />
    </section>
  );
}
