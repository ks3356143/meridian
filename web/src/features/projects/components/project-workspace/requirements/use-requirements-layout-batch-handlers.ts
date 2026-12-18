import { useCallback, type Dispatch, type SetStateAction } from "react";
import type { RequirementRecord } from "@/features/requirements/types";
import type { useRequirementsWorkbench } from "./use-requirements-workbench";

type WorkbenchApi = ReturnType<typeof useRequirementsWorkbench>;

/** 需求工作台的批量选择与批量修改 / 删除 / 粘贴回调。 */
export function useRequirementsLayoutBatchHandlers(options: {
  workbenchApi: WorkbenchApi;
  officialRequirements: RequirementRecord[];
  selectedRequirements: RequirementRecord[];
  requestTreeExitRef: { current: (id: string) => Promise<void> };
  setSelectedId: (id: string) => void;
  setBulkUpdateOpen: (open: boolean) => void;
  setBulkDeleteOpen: (open: boolean) => void;
  setBulkPasteOpen: (open: boolean) => void;
  setBatchMode: Dispatch<SetStateAction<boolean>>;
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
}) {
  const {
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
  } = options;
  const { deleteMutation, bulkUpdateMutation, bulkCreateMutation, invalidate } = workbenchApi;

  const toggleBatchMode = useCallback(() => {
    setBatchMode((previous) => !previous);
    setSelectedIds([]);
  }, [setBatchMode, setSelectedIds]);
  const toggleRequirementSelected = useCallback(
    (id: string, checked: boolean) => {
      setSelectedIds((previous) =>
        checked ? [...new Set([...previous, id])] : previous.filter((item) => item !== id),
      );
    },
    [setSelectedIds],
  );
  const toggleSourceSelected = useCallback(
    (sourceId: string, checked: boolean, requirementIds?: string[]) => {
      setSelectedIds((previous) => {
        const sourceRequirementIds = officialRequirements
          .filter(
            (requirement) =>
              requirement.sourceVersionId === sourceId &&
              (!requirementIds || requirementIds.includes(requirement.id)),
          )
          .map((requirement) => requirement.id);
        const sourceIDSet = new Set(sourceRequirementIds);
        const kept = previous.filter((id) => !sourceIDSet.has(id));
        return checked ? [...new Set([...kept, ...sourceRequirementIds])] : kept;
      });
    },
    [officialRequirements, setSelectedIds],
  );
  const clearSelection = useCallback(() => setSelectedIds([]), [setSelectedIds]);
  const submitBulkUpdate = useCallback(
    async (payload: Parameters<typeof bulkUpdateMutation.mutateAsync>[0]) => {
      await bulkUpdateMutation.mutateAsync(payload);
      setBulkUpdateOpen(false);
      setBatchMode(false);
      setSelectedIds([]);
    },
    [bulkUpdateMutation, setBatchMode, setBulkUpdateOpen, setSelectedIds],
  );
  const submitBulkDelete = useCallback(
    async (reason: string) => {
      const deletingIDs = new Set(selectedRequirements.map((requirement) => requirement.id));
      const remaining = officialRequirements.filter(
        (requirement) => !deletingIDs.has(requirement.id),
      );

      try {
        await deleteMutation.mutateAsync({
          ids: [...deletingIDs],
          reason,
        });
        await Promise.all(
          [...deletingIDs].map((requirementId) => requestTreeExitRef.current(requirementId)),
        );
        await invalidate();
        setSelectedId(remaining[0]?.id ?? "");
        setBulkDeleteOpen(false);
        setBatchMode(false);
        setSelectedIds([]);
      } catch {
        // 保持确认框打开，由 mutation.error 展示失败原因。
      }
    },
    [
      deleteMutation,
      invalidate,
      officialRequirements,
      requestTreeExitRef,
      selectedRequirements,
      setBatchMode,
      setBulkDeleteOpen,
      setSelectedId,
      setSelectedIds,
    ],
  );
  const submitBulkPaste = useCallback(
    async (payload: Parameters<typeof bulkCreateMutation.mutateAsync>[0]) => {
      await bulkCreateMutation.mutateAsync(payload);
      setBulkPasteOpen(false);
    },
    [bulkCreateMutation, setBulkPasteOpen],
  );

  return {
    toggleBatchMode,
    toggleRequirementSelected,
    toggleSourceSelected,
    clearSelection,
    submitBulkUpdate,
    submitBulkDelete,
    submitBulkPaste,
  };
}
