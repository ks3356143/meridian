import { useCallback, type Dispatch, type RefObject, type SetStateAction } from "react";
import { requirementsApi } from "@/features/requirements/api";
import type { RequirementRecord } from "@/features/requirements/types";
import type { TestItemCreateScope } from "./requirement-create-test-items-dialog";
import { buildRequirementCopySeed, type RequirementDraft } from "./requirement-form";
import type { RequirementCreateSeed } from "./requirements-layout-dialogs";
import { useRequirementsLayoutBatchHandlers } from "./use-requirements-layout-batch-handlers";
import { useRequirementsLayoutCandidateHandlers } from "./use-requirements-layout-candidate-handlers";
import type { useRequirementsWorkbench } from "./use-requirements-workbench";

type WorkbenchApi = ReturnType<typeof useRequirementsWorkbench>;

/** 需求工作台的删除 / 回收站 / 批量操作 / 待确认候选等变更类回调。 */
export function useRequirementsLayoutMutations(options: {
  workbenchApi: WorkbenchApi;
  officialRequirements: RequirementRecord[];
  activeChapterRequirements: RequirementRecord[];
  selectedRequirements: RequirementRecord[];
  pendingPurgeMany: { requirements: RequirementRecord[]; all: boolean } | null;
  testItemCreateScope: TestItemCreateScope | null;
  requestTreeExitRef: RefObject<(id: string) => Promise<void>>;
  openCandidateTab: () => void;
  setPendingDelete: (
    value: { requirement: RequirementRecord; hasUnsavedChanges: boolean } | null,
  ) => void;
  setSelectedId: (id: string) => void;
  setCandidateSelectedId: (id: string) => void;
  setDeletedOpen: (open: boolean) => void;
  setCreateSeed: (seed: RequirementCreateSeed | null) => void;
  setCreateOpen: (open: boolean) => void;
  setPendingPurge: (requirement: RequirementRecord | null) => void;
  setPendingPurgeMany: (value: { requirements: RequirementRecord[]; all: boolean } | null) => void;
  setBulkUpdateOpen: (open: boolean) => void;
  setBulkDeleteOpen: (open: boolean) => void;
  setBulkPasteOpen: (open: boolean) => void;
  setBatchMode: Dispatch<SetStateAction<boolean>>;
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
  setTestItemCreateScope: (scope: TestItemCreateScope | null) => void;
}) {
  const {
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
  } = options;
  const {
    restoreMutation,
    bulkRestoreMutation,
    purgeMutation,
    bulkPurgeMutation,
    deleteMutation,
    invalidate,
  } = workbenchApi;

  const handleRestoreMany = useCallback(
    async (requirementsToRestore: RequirementRecord[]) => {
      try {
        await bulkRestoreMutation.mutateAsync(requirementsToRestore.map((item) => item.id));
        openCandidateTab();
        setDeletedOpen(false);
      } catch {
        // 保持管理弹窗打开，由表格顶部错误提示展示失败原因。
      }
    },
    [bulkRestoreMutation, openCandidateTab, setDeletedOpen],
  );
  const handleRestore = useCallback(
    async (requirement: RequirementRecord) => {
      try {
        await restoreMutation.mutateAsync(requirement);
        if (requirement.deletedFromStatus === "candidate") {
          openCandidateTab();
          setCandidateSelectedId(requirement.id);
        } else {
          setSelectedId(requirement.id);
        }
        setDeletedOpen(false);
      } catch {
        // 保持管理弹窗打开，由表格顶部错误提示展示失败原因。
      }
    },
    [restoreMutation, openCandidateTab, setCandidateSelectedId, setDeletedOpen, setSelectedId],
  );
  const handleCopyDeleted = useCallback(
    async (requirement: RequirementRecord) => {
      try {
        const content = await requirementsApi.content(requirement.id);
        setCreateSeed({
          key: `copy-${requirement.id}`,
          values: buildRequirementCopySeed(
            { ...requirement, description: content.description },
            activeChapterRequirements,
          ),
        });
        setDeletedOpen(false);
        setCreateOpen(true);
      } catch {
        // 正文加载失败由 API 客户端展示错误提示。
      }
    },
    [activeChapterRequirements, setCreateOpen, setCreateSeed, setDeletedOpen],
  );
  const handleCopyRequirement = useCallback(
    async (requirement: RequirementRecord, draft?: RequirementDraft) => {
      try {
        const description =
          draft?.description ?? (await requirementsApi.content(requirement.id)).description;
        const copySource = draft ? { ...draft, description } : { ...requirement, description };
        setCreateSeed({
          key: `copy-${requirement.id}`,
          values: buildRequirementCopySeed(
            { ...requirement, description },
            activeChapterRequirements,
            copySource,
          ),
        });
        setCreateOpen(true);
      } catch {
        // 正文加载失败由 API 客户端展示错误提示。
      }
    },
    [activeChapterRequirements, setCreateOpen, setCreateSeed],
  );
  const submitDelete = useCallback(
    async (requirement: RequirementRecord, reason: string) => {
      const currentIndex = officialRequirements.findIndex((item) => item.id === requirement.id);
      const neighbor =
        officialRequirements[currentIndex + 1] ?? officialRequirements[currentIndex - 1];

      try {
        await deleteMutation.mutateAsync({ ids: [requirement.id], reason });
        setSelectedId(neighbor?.id ?? "");
        await requestTreeExitRef.current(requirement.id);
        await invalidate();
        setPendingDelete(null);
      } catch {
        // 保持确认框打开，由 mutation.error 展示失败原因。
      }
    },
    [
      deleteMutation,
      invalidate,
      officialRequirements,
      requestTreeExitRef,
      setPendingDelete,
      setSelectedId,
    ],
  );
  const submitPurge = useCallback(
    async (requirement: RequirementRecord, reason: string) => {
      try {
        await purgeMutation.mutateAsync({ id: requirement.id, reason });
        setPendingPurge(null);
      } catch {
        // 保持确认框打开，由 purgeMutation.error 展示失败原因。
      }
    },
    [purgeMutation, setPendingPurge],
  );
  const handlePurgeMany = useCallback(
    (requirements: RequirementRecord[], all: boolean) => {
      setPendingPurgeMany({ requirements, all });
    },
    [setPendingPurgeMany],
  );
  const submitPurgeMany = useCallback(
    async (reason: string) => {
      if (!pendingPurgeMany) return;

      try {
        await bulkPurgeMutation.mutateAsync({
          ids: pendingPurgeMany.all
            ? undefined
            : pendingPurgeMany.requirements.map((item) => item.id),
          all: pendingPurgeMany.all,
          reason,
        });
        setPendingPurgeMany(null);
      } catch {
        // 保持确认框打开，由 bulkPurgeMutation.error 展示失败原因。
      }
    },
    [bulkPurgeMutation, pendingPurgeMany, setPendingPurgeMany],
  );
  const bulkHandlers = useRequirementsLayoutBatchHandlers({
    workbenchApi,
    officialRequirements,
    selectedRequirements,
    requestTreeExitRef,
    setSelectedId,
    setBulkUpdateOpen,
    setBulkDeleteOpen,
    setBulkPasteOpen,
    setBatchMode,
    setSelectedIds,
  });
  const candidateHandlers = useRequirementsLayoutCandidateHandlers({
    workbenchApi,
    selectedRequirements,
    testItemCreateScope,
    setTestItemCreateScope,
    setBatchMode,
    setSelectedIds,
  });

  return {
    handleRestoreMany,
    handleRestore,
    handleCopyDeleted,
    handleCopyRequirement,
    submitDelete,
    submitPurge,
    handlePurgeMany,
    submitPurgeMany,
    ...bulkHandlers,
    ...candidateHandlers,
  };
}
