import { useCallback, useDeferredValue, useMemo, useTransition, type RefObject } from "react";
import type {
  RequirementRecord,
  RequirementsWorkbenchSnapshot,
} from "@/features/requirements/types";
import type { TestItemCreateScope } from "./requirement-create-test-items-dialog";
import type { RequirementCreatedSignal } from "./requirements-tree";
import { saveRequirementsPanelLayout } from "./requirements-layout-panel-layout";
import type { useRequirementsWorkbench } from "./use-requirements-workbench";

export type WorkbenchTab = "confirmed" | "candidate";
type WorkbenchApi = ReturnType<typeof useRequirementsWorkbench>;

/** 需求工作台（确认需求页）的派生数据与选中/打开弹窗类回调。 */
export function useRequirementsLayoutState(options: {
  workbench: RequirementsWorkbenchSnapshot | undefined;
  selectedId: string;
  selectedIds: string[];
  bodyDirtyRef: RefObject<boolean>;
  pendingSelect: RequirementRecord | null;
  setSelectedId: (id: string) => void;
  setPendingSelect: (requirement: RequirementRecord | null) => void;
  setCandidateSelectedId: (id: string) => void;
  setCreateOpen: (open: boolean) => void;
  setBulkUpdateOpen: (open: boolean) => void;
  setBulkDeleteOpen: (open: boolean) => void;
  setBulkPasteOpen: (open: boolean) => void;
  setTestItemCreateScope: (scope: TestItemCreateScope | null) => void;
  updateMutation: WorkbenchApi["updateMutation"];
  setCreatedSignal: (signal: RequirementCreatedSignal | null) => void;
  setPendingDelete: (
    value: { requirement: RequirementRecord; hasUnsavedChanges: boolean } | null,
  ) => void;
  setDeletedOpen: (open: boolean) => void;
  candidateActivatedRef: RefObject<boolean>;
  setCandidateActivated: (value: boolean) => void;
  startCandidateTransition: ReturnType<typeof useTransition>[1];
  setWorkbenchTab: (tab: WorkbenchTab) => void;
  requestTreeExitRef: RefObject<(id: string) => Promise<void>>;
}) {
  const {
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
    updateMutation,
    setCreatedSignal,
    setPendingDelete,
    setDeletedOpen,
    candidateActivatedRef,
    setCandidateActivated,
    startCandidateTransition,
    setWorkbenchTab,
    requestTreeExitRef,
  } = options;

  const requirements = useMemo(() => workbench?.requirements ?? [], [workbench]);
  const sources = useMemo(() => workbench?.sources ?? [], [workbench]);
  const candidateCount = useMemo(
    () =>
      requirements.filter(
        (requirement) => requirement.origin === "parsed" && requirement.status === "candidate",
      ).length,
    [requirements],
  );
  const officialRequirements = useMemo(
    () => requirements.filter((requirement) => requirement.status === "official"),
    [requirements],
  );
  const recycleBinRequirements = useMemo(
    () => requirements.filter((requirement) => requirement.status === "excluded"),
    [requirements],
  );
  const excludedCandidateCount = useMemo(
    () =>
      recycleBinRequirements.filter((requirement) => requirement.deletedFromStatus === "candidate")
        .length,
    [recycleBinRequirements],
  );
  const selectedRequirement = useMemo(
    () =>
      officialRequirements.find((requirement) => requirement.id === selectedId) ??
      officialRequirements[0],
    [officialRequirements, selectedId],
  );
  // 树选中必须走紧急更新；详情内容允许稍后提交，避免富文本详情和 Tiptap
  // 编辑器跟着左侧高亮一起重渲染，造成点击切换时的主线程卡顿。
  const deferredSelectedId = useDeferredValue(selectedId);
  const detailRequirement = useMemo(() => {
    const targetId = deferredSelectedId || selectedRequirement?.id;
    return (
      officialRequirements.find((requirement) => requirement.id === targetId) ?? selectedRequirement
    );
  }, [deferredSelectedId, officialRequirements, selectedRequirement]);
  const selectedSource = useMemo(
    () => sources.find((source) => source.id === selectedRequirement?.sourceVersionId),
    [selectedRequirement?.sourceVersionId, sources],
  );
  const detailSource = useMemo(
    () => sources.find((source) => source.id === detailRequirement?.sourceVersionId),
    [detailRequirement?.sourceVersionId, sources],
  );
  const selectedRequirements = useMemo(() => {
    const selectedIDSet = new Set(selectedIds);
    return officialRequirements.filter((requirement) => selectedIDSet.has(requirement.id));
  }, [officialRequirements, selectedIds]);
  const activeChapterRequirements = useMemo(
    () =>
      requirements.filter(
        (requirement) => requirement.status === "candidate" || requirement.status === "official",
      ),
    [requirements],
  );
  const sections = useMemo(() => workbench?.sections ?? [], [workbench]);

  const handleSelectConfirmed = useCallback(
    (requirement: RequirementRecord) => {
      if (bodyDirtyRef.current && selectedId && selectedId !== requirement.id) {
        setPendingSelect(requirement);
        return;
      }
      setSelectedId(requirement.id);
    },
    [bodyDirtyRef, selectedId, setPendingSelect, setSelectedId],
  );
  const handleBodyDirtyChange = useCallback(
    (dirty: boolean) => {
      bodyDirtyRef.current = dirty;
    },
    [bodyDirtyRef],
  );
  const confirmPendingSelect = useCallback(() => {
    if (!pendingSelect) return;
    bodyDirtyRef.current = false;
    setSelectedId(pendingSelect.id);
    setPendingSelect(null);
  }, [bodyDirtyRef, pendingSelect, setPendingSelect, setSelectedId]);
  const handleSelectCandidate = useCallback(
    (requirement: RequirementRecord) => {
      setCandidateSelectedId(requirement.id);
    },
    [setCandidateSelectedId],
  );
  const openCreateDialog = useCallback(() => setCreateOpen(true), [setCreateOpen]);
  const openBulkUpdateDialog = useCallback(() => setBulkUpdateOpen(true), [setBulkUpdateOpen]);
  const openBulkDeleteDialog = useCallback(() => setBulkDeleteOpen(true), [setBulkDeleteOpen]);
  const openBulkPasteDialog = useCallback(() => setBulkPasteOpen(true), [setBulkPasteOpen]);
  const openCreateAllTestItemsDialog = useCallback(
    () => setTestItemCreateScope("all"),
    [setTestItemCreateScope],
  );
  const openBulkCreateTestItemsDialog = useCallback(
    () => setTestItemCreateScope("selected"),
    [setTestItemCreateScope],
  );

  const updateRequirement = updateMutation.mutateAsync;
  const handleCreated = useCallback(
    (requirement: RequirementRecord, options: { focusTree: boolean }) => {
      setCreatedSignal({
        id: requirement.id,
        nonce: Date.now(),
        focusTree: options.focusTree,
      });
    },
    [setCreatedSignal],
  );
  const savePanelLayout = useCallback((layout: Record<string, number>) => {
    saveRequirementsPanelLayout(layout);
  }, []);
  const handleUpdate = useCallback(
    async (id: string, payload: Parameters<typeof updateRequirement>[0]["payload"]) =>
      updateRequirement({ id, payload }),
    [updateRequirement],
  );
  const registerTreeExitAnimation = useCallback(
    (requestExit: (id: string) => Promise<void>) => {
      requestTreeExitRef.current = requestExit;
    },
    [requestTreeExitRef],
  );
  const handleDeleteRequest = useCallback(
    (requirement: RequirementRecord, hasUnsavedChanges = false) => {
      setPendingDelete({ requirement, hasUnsavedChanges });
    },
    [setPendingDelete],
  );
  const openRecycleBin = useCallback(() => setDeletedOpen(true), [setDeletedOpen]);
  const openCandidateTab = useCallback(() => {
    setWorkbenchTab("candidate");
    if (!candidateActivatedRef.current) {
      candidateActivatedRef.current = true;
      startCandidateTransition(() => setCandidateActivated(true));
    }
  }, [candidateActivatedRef, setCandidateActivated, setWorkbenchTab, startCandidateTransition]);

  return {
    requirements,
    sources,
    candidateCount,
    officialRequirements,
    recycleBinRequirements,
    excludedCandidateCount,
    selectedRequirement,
    deferredSelectedId,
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
    savePanelLayout,
    handleUpdate,
    registerTreeExitAnimation,
    handleDeleteRequest,
    openRecycleBin,
    openCandidateTab,
  };
}
