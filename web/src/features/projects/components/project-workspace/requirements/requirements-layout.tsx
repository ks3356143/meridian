import { FileSearch } from "lucide-react";
import { useSearchParams } from "react-router";
import { Suspense, useEffect, useRef, useState, useTransition } from "react";
import styles from "./requirements-layout.module.css";
import { QueryError, QueryLoading } from "@/components/shared/query-state";
import { LazyChunkBoundary } from "@/components/shared/retryable-lazy";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useSubtleReveal } from "@/hooks/use-subtle-reveal";
import type { RequirementRecord } from "@/features/requirements/types";
import type { Project } from "../../../types";
import type { TestItemCreateScope } from "./requirement-create-test-items-dialog";
import { RequirementDetail } from "./requirement-detail";
import { RequirementsHero } from "./requirements-hero";
import { RequirementsTree, type RequirementCreatedSignal } from "./requirements-tree";
import {
  RequirementsLayoutDialogs,
  type RequirementCreateSeed,
} from "./requirements-layout-dialogs";
import {
  RequirementsCandidateSurface,
  RequirementsConfirmedSurface,
} from "./requirements-layout-surfaces";
import { RequirementsWorkspaceTabs } from "./requirements-workspace-tabs";
import { useRequirementsLayoutMutations } from "./use-requirements-layout-mutations";
import { useRequirementsLayoutState, type WorkbenchTab } from "./use-requirements-layout-state";
import { useRequirementsWorkbench } from "./use-requirements-workbench";

export function RequirementsLayout({ project }: { project: Project }) {
  const wideLayout = useMediaQuery("(min-width: 1101px)");
  const [searchParams] = useSearchParams();
  const workbenchApi = useRequirementsWorkbench(project);
  const { workbenchQuery } = workbenchApi;
  const surfaceRef = useRef<HTMLElement>(null);
  useSubtleReveal(surfaceRef, "[data-requirements-reveal]", !workbenchQuery.isPending);
  const [createOpen, setCreateOpen] = useState(false);
  const [createSeed, setCreateSeed] = useState<RequirementCreateSeed | null>(null);
  // 关闭淡出期间保持打开时的 seed 与 key，避免表单被重置闪变；打开期间跟随当前值。
  const [createDialogSeed, setCreateDialogSeed] = useState<RequirementCreateSeed | null>(null);
  if (createOpen && createDialogSeed !== createSeed) setCreateDialogSeed(createSeed);
  const [deletedOpen, setDeletedOpen] = useState(false);
  const [auditRequirement, setAuditRequirement] = useState<RequirementRecord | null>(null);
  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [createdSignal, setCreatedSignal] = useState<RequirementCreatedSignal | null>(null);
  const [bulkUpdateOpen, setBulkUpdateOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkPasteOpen, setBulkPasteOpen] = useState(false);
  const [testItemCreateScope, setTestItemCreateScope] = useState<TestItemCreateScope | null>(null);
  const [selectedId, setSelectedId] = useState(() => searchParams.get("requirementId") ?? "");
  const [workbenchTab, setWorkbenchTab] = useState<WorkbenchTab>("confirmed");
  const [candidateActivated, setCandidateActivated] = useState(false);
  const [candidateTreeMounted, setCandidateTreeMounted] = useState(false);
  const [candidateWorkbenchMounted, setCandidateWorkbenchMounted] = useState(false);
  const [isCandidatePending, startCandidateTransition] = useTransition();
  const candidateActivatedRef = useRef(false);
  const [candidateSelectedId, setCandidateSelectedId] = useState("");
  const [pendingSelect, setPendingSelect] = useState<RequirementRecord | null>(null);
  const bodyDirtyRef = useRef(false);

  const [pendingDelete, setPendingDelete] = useState<{
    requirement: RequirementRecord;
    hasUnsavedChanges: boolean;
  } | null>(null);
  const [pendingPurge, setPendingPurge] = useState<RequirementRecord | null>(null);
  const [pendingPurgeMany, setPendingPurgeMany] = useState<{
    requirements: RequirementRecord[];
    all: boolean;
  } | null>(null);
  const requestTreeExitRef = useRef((_id: string) => Promise.resolve());
  const workbench = workbenchQuery.data;
  const {
    requirements,
    sources,
    candidateCount,
    officialRequirements,
    recycleBinRequirements,
    excludedCandidateCount,
    selectedRequirement,
    detailRequirement,
    selectedSource,
    detailSource,
    selectedRequirements,
    activeChapterRequirements,
    sections,
    handleSelectConfirmed,
    handleBodyDirtyChange,
    confirmPendingSelect,
    handleSelectCandidate,
    openCreateDialog,
    openBulkUpdateDialog,
    openBulkDeleteDialog,
    openBulkPasteDialog,
    openCreateAllTestItemsDialog,
    openBulkCreateTestItemsDialog,
    handleCreated,
    handleUpdate,
    registerTreeExitAnimation,
    handleDeleteRequest,
    openRecycleBin,
    openCandidateTab,
  } = useRequirementsLayoutState({
    workbench,
    selectedId,
    selectedIds,
    bodyDirtyRef,
    pendingSelect,
    setSelectedId,
    setPendingSelect,
    setCandidateSelectedId,
    setCreateOpen,
    setBulkUpdateOpen,
    setBulkDeleteOpen,
    setBulkPasteOpen,
    setTestItemCreateScope,
    updateMutation: workbenchApi.updateMutation,
    setCreatedSignal,
    setPendingDelete,
    setDeletedOpen,
    candidateActivatedRef,
    setCandidateActivated,
    startCandidateTransition,
    setWorkbenchTab,
    requestTreeExitRef,
  });

  // 首次进入待确认需求时，树和表格分开提交。两个面板在同一帧挂载会把
  // React 调度、样式计算和绘制堆成一个数百毫秒的长任务；骨架先出现，内容随后补齐。
  useEffect(() => {
    if (!candidateActivated || isCandidatePending || candidateTreeMounted) return;
    const frame = window.requestAnimationFrame(() => setCandidateTreeMounted(true));
    return () => window.cancelAnimationFrame(frame);
  }, [candidateActivated, candidateTreeMounted, isCandidatePending]);

  useEffect(() => {
    if (!candidateTreeMounted || candidateWorkbenchMounted) return;
    const timer = window.setTimeout(() => setCandidateWorkbenchMounted(true), 300);
    return () => window.clearTimeout(timer);
  }, [candidateTreeMounted, candidateWorkbenchMounted]);

  const {
    handleRestoreMany,
    handleRestore,
    handleCopyDeleted,
    handleCopyRequirement,
    submitDelete,
    submitPurge,
    handlePurgeMany,
    submitPurgeMany,
    toggleBatchMode,
    toggleRequirementSelected,
    toggleSourceSelected,
    clearSelection,
    submitBulkUpdate,
    submitBulkDelete,
    submitBulkPaste,
    handleParseSRS,
    submitTestItemCreate,
    handleCandidateConfirm,
    handleCandidateExclude,
    handleCandidateCleanNames,
    handleCandidateUpdate,
  } = useRequirementsLayoutMutations({
    workbenchApi,
    officialRequirements,
    activeChapterRequirements,
    selectedRequirements,
    pendingPurgeMany,
    testItemCreateScope,
    requestTreeExitRef,
    openCandidateTab,
    setPendingDelete,
    setSelectedId,
    setCandidateSelectedId,
    setDeletedOpen,
    setCreateSeed,
    setCreateOpen,
    setPendingPurge,
    setPendingPurgeMany,
    setBulkUpdateOpen,
    setBulkDeleteOpen,
    setBulkPasteOpen,
    setBatchMode,
    setSelectedIds,
    setTestItemCreateScope,
  });

  if (workbenchQuery.isPending) return <QueryLoading label="正在加载确认需求" rows={8} />;
  if (workbenchQuery.isError) {
    return <QueryError title="确认需求加载失败" onRetry={() => workbenchQuery.refetch()} />;
  }
  const workspaceTabs = <RequirementsWorkspaceTabs candidateCount={candidateCount} />;

  const tree = (
    <RequirementsTree
      projectId={project.id}
      sources={sources}
      requirements={requirements}
      toolbarTabs={workspaceTabs}
      selectedId={selectedRequirement?.id ?? ""}
      createdSignal={createdSignal}
      batchMode={batchMode}
      selectedIds={selectedIds}
      onSelect={handleSelectConfirmed}
      onCreate={openCreateDialog}
      onCopy={handleCopyRequirement}
      onDelete={handleDeleteRequest}
      onToggleBatchMode={toggleBatchMode}
      onToggleRequirement={toggleRequirementSelected}
      onToggleSource={toggleSourceSelected}
      onOpenBulkUpdate={openBulkUpdateDialog}
      onOpenBulkDelete={openBulkDeleteDialog}
      onOpenBulkCreateTestItems={openBulkCreateTestItemsDialog}
      onClearSelection={clearSelection}
      onRegisterExitAnimation={registerTreeExitAnimation}
      naturalHeight={!wideLayout}
    />
  );
  const hero = (
    <RequirementsHero
      requirements={requirements}
      loading={workbenchQuery.isFetching}
      onOpenDeleted={openRecycleBin}
      onOpenBulkPaste={openBulkPasteDialog}
      onCreateAllTestItems={openCreateAllTestItemsDialog}
      onCreate={openCreateDialog}
      candidateCount={candidateCount}
      onOpenCandidate={openCandidateTab}
    />
  );
  const detail = detailRequirement ? (
    <RequirementDetail
      projectCode={project.id}
      requirement={detailRequirement}
      source={detailSource}
      onUpdate={handleUpdate}
      onDelete={handleDeleteRequest}
      onCopy={handleCopyRequirement}
      onBodyDirtyChange={handleBodyDirtyChange}
    />
  ) : (
    <section className={styles.detailShell} aria-label="需求详情容器">
      <div className={styles.detailEmpty}>
        <FileSearch aria-hidden />
        <h3>选择或新增确认需求</h3>
      </div>
    </section>
  );

  const surface = (
    <RequirementsConfirmedSurface
      wideLayout={wideLayout}
      surfaceRef={surfaceRef}
      tree={tree}
      hero={hero}
      detail={detail}
    />
  );

  const candidateSurface = (
    <RequirementsCandidateSurface
      wideLayout={wideLayout}
      projectId={project.id}
      sources={sources}
      sections={sections}
      requirements={requirements}
      toolbarTabs={workspaceTabs}
      candidateSelectedId={candidateSelectedId}
      onSelect={handleSelectCandidate}
      excludedCount={excludedCandidateCount}
      onOpenRecycleBin={openRecycleBin}
      candidateTreeMounted={candidateTreeMounted}
      candidateWorkbenchMounted={candidateWorkbenchMounted}
      parsePending={workbenchApi.parseMutation.isPending}
      statusPending={workbenchApi.candidateStatusMutation.isPending}
      updatePending={workbenchApi.updateMutation.isPending}
      onParse={handleParseSRS}
      onConfirm={handleCandidateConfirm}
      onExclude={handleCandidateExclude}
      cleanNamesPending={workbenchApi.bulkCleanNamesMutation.isPending}
      onCleanNames={handleCandidateCleanNames}
      onUpdate={handleCandidateUpdate}
    />
  );

  return (
    <>
      <Tabs
        className={styles.tabs}
        value={workbenchTab}
        onValueChange={(value) => {
          if (value === "candidate") openCandidateTab();
          else setWorkbenchTab(value as WorkbenchTab);
        }}
      >
        <TabsContent
          value="confirmed"
          className={styles.tabContent}
          forceMount
          inert={workbenchTab !== "confirmed" ? true : undefined}
        >
          {surface}
        </TabsContent>
        <TabsContent
          value="candidate"
          className={styles.tabContent}
          forceMount
          inert={workbenchTab !== "candidate" ? true : undefined}
        >
          <LazyChunkBoundary errorTitle="待确认需求加载失败">
            <Suspense fallback={<QueryLoading label="正在加载待确认需求" rows={6} />}>
              {candidateActivated && !isCandidatePending ? (
                candidateSurface
              ) : (
                <QueryLoading label="正在加载待确认需求" rows={6} />
              )}
            </Suspense>
          </LazyChunkBoundary>
        </TabsContent>
      </Tabs>
      <RequirementsLayoutDialogs
        projectId={project.id}
        workbenchApi={workbenchApi}
        sources={sources}
        requirements={requirements}
        officialRequirements={officialRequirements}
        activeChapterRequirements={activeChapterRequirements}
        selectedRequirement={selectedRequirement}
        selectedRequirements={selectedRequirements}
        selectedIds={selectedIds}
        selectedSource={selectedSource}
        createOpen={createOpen}
        createDialogSeed={createDialogSeed}
        setCreateOpen={setCreateOpen}
        setCreateSeed={setCreateSeed}
        setSelectedId={setSelectedId}
        handleCreated={handleCreated}
        pendingDelete={pendingDelete}
        setPendingDelete={setPendingDelete}
        submitDelete={submitDelete}
        deletedOpen={deletedOpen}
        setDeletedOpen={setDeletedOpen}
        recycleBinRequirements={recycleBinRequirements}
        handleRestore={handleRestore}
        handleRestoreMany={handleRestoreMany}
        handleCopyDeleted={handleCopyDeleted}
        setAuditRequirement={setAuditRequirement}
        setPendingPurge={setPendingPurge}
        handlePurgeMany={handlePurgeMany}
        pendingPurge={pendingPurge}
        submitPurge={submitPurge}
        pendingPurgeMany={pendingPurgeMany}
        setPendingPurgeMany={setPendingPurgeMany}
        submitPurgeMany={submitPurgeMany}
        auditRequirement={auditRequirement}
        bulkUpdateOpen={bulkUpdateOpen}
        setBulkUpdateOpen={setBulkUpdateOpen}
        submitBulkUpdate={submitBulkUpdate}
        bulkDeleteOpen={bulkDeleteOpen}
        setBulkDeleteOpen={setBulkDeleteOpen}
        submitBulkDelete={submitBulkDelete}
        bulkPasteOpen={bulkPasteOpen}
        setBulkPasteOpen={setBulkPasteOpen}
        submitBulkPaste={submitBulkPaste}
        testItemCreateScope={testItemCreateScope}
        setTestItemCreateScope={setTestItemCreateScope}
        submitTestItemCreate={submitTestItemCreate}
        pendingSelect={pendingSelect}
        setPendingSelect={setPendingSelect}
        confirmPendingSelect={confirmPendingSelect}
      />
    </>
  );
}

if (import.meta.hot) {
  import.meta.hot.accept(() => {
    // 动态导入模块变更时不要保留旧 lazy 引用，直接整页失效重载。
    import.meta.hot?.invalidate();
  });
}
