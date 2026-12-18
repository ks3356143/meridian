import { useCallback, type Dispatch, type SetStateAction } from "react";
import type { RequirementRecord, SaveRequirementPayload } from "@/features/requirements/types";
import type { TestItemCreateScope } from "./requirement-create-test-items-dialog";
import type { useRequirementsWorkbench } from "./use-requirements-workbench";

type WorkbenchApi = ReturnType<typeof useRequirementsWorkbench>;

/** 待确认需求的解析 / 状态变更 / 命名清理 / 编辑与批量创建测试项回调。 */
export function useRequirementsLayoutCandidateHandlers(options: {
  workbenchApi: WorkbenchApi;
  selectedRequirements: RequirementRecord[];
  testItemCreateScope: TestItemCreateScope | null;
  setTestItemCreateScope: (scope: TestItemCreateScope | null) => void;
  setBatchMode: Dispatch<SetStateAction<boolean>>;
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
}) {
  const {
    workbenchApi,
    selectedRequirements,
    testItemCreateScope,
    setTestItemCreateScope,
    setBatchMode,
    setSelectedIds,
  } = options;
  const {
    bulkCreateTestItemsMutation,
    parseMutation,
    candidateStatusMutation,
    bulkCleanNamesMutation,
    updateMutation,
  } = workbenchApi;

  const parseSRS = parseMutation.mutateAsync;
  const handleParseSRS = useCallback(
    async (sourceVersionId: string) => {
      try {
        return await parseSRS(sourceVersionId);
      } catch {
        return undefined;
      }
    },
    [parseSRS],
  );
  const submitTestItemCreate = useCallback(async () => {
    const scope = testItemCreateScope;
    if (!scope) return;
    try {
      await bulkCreateTestItemsMutation.mutateAsync(
        scope === "all"
          ? { all: true }
          : { requirementIds: selectedRequirements.map((item) => item.id) },
      );
      setTestItemCreateScope(null);
      if (scope === "selected") {
        setBatchMode(false);
        setSelectedIds([]);
      }
    } catch {
      // 保持弹窗打开，由 mutation.error 展示失败原因。
    }
  }, [
    bulkCreateTestItemsMutation,
    selectedRequirements,
    setBatchMode,
    setSelectedIds,
    setTestItemCreateScope,
    testItemCreateScope,
  ]);

  const changeCandidateStatus = candidateStatusMutation.mutateAsync;
  const cleanCandidateNames = bulkCleanNamesMutation.mutateAsync;
  const updateRequirement = updateMutation.mutateAsync;
  const handleCandidateConfirm = useCallback(
    async (ids: string[]) => {
      await changeCandidateStatus({ ids, action: "confirm" });
    },
    [changeCandidateStatus],
  );
  const handleCandidateExclude = useCallback(
    async (ids: string[], reason: string) => {
      await changeCandidateStatus({ ids, action: "exclude", reason });
    },
    [changeCandidateStatus],
  );
  const handleCandidateCleanNames = useCallback(
    async (ids: string[]) => {
      await cleanCandidateNames({ ids });
    },
    [cleanCandidateNames],
  );
  const handleCandidateUpdate = useCallback(
    async (id: string, payload: Omit<SaveRequirementPayload, "sourceVersionId">) =>
      updateRequirement({ id, payload }),
    [updateRequirement],
  );

  return {
    handleParseSRS,
    submitTestItemCreate,
    handleCandidateConfirm,
    handleCandidateExclude,
    handleCandidateCleanNames,
    handleCandidateUpdate,
  };
}
