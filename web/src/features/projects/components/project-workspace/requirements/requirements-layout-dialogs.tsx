import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { RequirementRecord, RequirementSource } from "@/features/requirements/types";
import { DeletedRequirementsDialog } from "./deleted-requirements-dialog";
import { DeletedRequirementsPurgeDialog } from "./deleted-requirements-purge-dialog";
import {
  RequirementCreateDialog,
  type RequirementCreateInitialValues,
} from "./requirement-create-dialog";
import type { TestItemCreateScope } from "./requirement-create-test-items-dialog";
import { RequirementAuditDialog } from "./requirement-audit-dialog";
import { RequirementBulkDeleteDialog } from "./requirement-bulk-delete-dialog";
import { RequirementBulkPasteDialog } from "./requirement-bulk-paste-dialog";
import { RequirementBulkUpdateDialog } from "./requirement-bulk-update-dialog";
import { RequirementCreateTestItemsDialog } from "./requirement-create-test-items-dialog";
import { RequirementDeleteDialog } from "./requirement-delete-dialog";
import { RequirementPurgeDialog } from "./requirement-purge-dialog";
import type { useRequirementsWorkbench } from "./use-requirements-workbench";

type WorkbenchApi = ReturnType<typeof useRequirementsWorkbench>;

export type RequirementCreateSeed = {
  key: string;
  values: RequirementCreateInitialValues;
};

type PendingDeleteState = {
  requirement: RequirementRecord;
  hasUnsavedChanges: boolean;
};

type PendingPurgeManyState = {
  requirements: RequirementRecord[];
  all: boolean;
};

type RequirementsLayoutDialogsProps = {
  projectId: string;
  workbenchApi: WorkbenchApi;
  sources: RequirementSource[];
  requirements: RequirementRecord[];
  officialRequirements: RequirementRecord[];
  activeChapterRequirements: RequirementRecord[];
  selectedRequirement: RequirementRecord | undefined;
  selectedRequirements: RequirementRecord[];
  selectedIds: string[];
  selectedSource: RequirementSource | undefined;
  createOpen: boolean;
  createDialogSeed: RequirementCreateSeed | null;
  setCreateOpen: (open: boolean) => void;
  setCreateSeed: (seed: RequirementCreateSeed | null) => void;
  setSelectedId: (id: string) => void;
  handleCreated: (requirement: RequirementRecord, options: { focusTree: boolean }) => void;
  pendingDelete: PendingDeleteState | null;
  setPendingDelete: (value: PendingDeleteState | null) => void;
  submitDelete: (requirement: RequirementRecord, reason: string) => Promise<void>;
  deletedOpen: boolean;
  setDeletedOpen: (open: boolean) => void;
  recycleBinRequirements: RequirementRecord[];
  handleRestore: (requirement: RequirementRecord) => Promise<void>;
  handleRestoreMany: (requirements: RequirementRecord[]) => Promise<void>;
  handleCopyDeleted: (requirement: RequirementRecord) => Promise<void>;
  setAuditRequirement: (requirement: RequirementRecord | null) => void;
  setPendingPurge: (requirement: RequirementRecord | null) => void;
  handlePurgeMany: (requirements: RequirementRecord[], all: boolean) => void;
  pendingPurge: RequirementRecord | null;
  submitPurge: (requirement: RequirementRecord, reason: string) => Promise<void>;
  pendingPurgeMany: PendingPurgeManyState | null;
  setPendingPurgeMany: (value: PendingPurgeManyState | null) => void;
  submitPurgeMany: (reason: string) => Promise<void>;
  auditRequirement: RequirementRecord | null;
  bulkUpdateOpen: boolean;
  setBulkUpdateOpen: (open: boolean) => void;
  submitBulkUpdate: (
    payload: Parameters<WorkbenchApi["bulkUpdateMutation"]["mutateAsync"]>[0],
  ) => Promise<void>;
  bulkDeleteOpen: boolean;
  setBulkDeleteOpen: (open: boolean) => void;
  submitBulkDelete: (reason: string) => Promise<void>;
  bulkPasteOpen: boolean;
  setBulkPasteOpen: (open: boolean) => void;
  submitBulkPaste: (
    payload: Parameters<WorkbenchApi["bulkCreateMutation"]["mutateAsync"]>[0],
  ) => Promise<void>;
  testItemCreateScope: TestItemCreateScope | null;
  setTestItemCreateScope: (scope: TestItemCreateScope | null) => void;
  submitTestItemCreate: () => Promise<void>;
  pendingSelect: RequirementRecord | null;
  setPendingSelect: (requirement: RequirementRecord | null) => void;
  confirmPendingSelect: () => void;
};

/** 需求工作台的十个弹窗（新建 / 删除 / 回收站 / 彻底删除 / 审计 / 批量修改 / 批量删除 / 批量粘贴 / 创建测试项）。 */
export function RequirementsLayoutDialogs({
  projectId,
  workbenchApi,
  sources,
  requirements,
  officialRequirements,
  activeChapterRequirements,
  selectedRequirement,
  selectedRequirements,
  selectedIds,
  selectedSource,
  createOpen,
  createDialogSeed,
  setCreateOpen,
  setCreateSeed,
  setSelectedId,
  handleCreated,
  pendingDelete,
  setPendingDelete,
  submitDelete,
  deletedOpen,
  setDeletedOpen,
  recycleBinRequirements,
  handleRestore,
  handleRestoreMany,
  handleCopyDeleted,
  setAuditRequirement,
  setPendingPurge,
  handlePurgeMany,
  pendingPurge,
  submitPurge,
  pendingPurgeMany,
  setPendingPurgeMany,
  submitPurgeMany,
  auditRequirement,
  bulkUpdateOpen,
  setBulkUpdateOpen,
  submitBulkUpdate,
  bulkDeleteOpen,
  setBulkDeleteOpen,
  submitBulkDelete,
  bulkPasteOpen,
  setBulkPasteOpen,
  submitBulkPaste,
  testItemCreateScope,
  setTestItemCreateScope,
  submitTestItemCreate,
  pendingSelect,
  setPendingSelect,
  confirmPendingSelect,
}: RequirementsLayoutDialogsProps) {
  const {
    createMutation,
    deleteMutation,
    restoreMutation,
    bulkRestoreMutation,
    purgeMutation,
    bulkPurgeMutation,
    bulkUpdateMutation,
    bulkCreateMutation,
    bulkCreateTestItemsMutation,
  } = workbenchApi;

  const deleteRequirement = pendingDelete?.requirement;
  const deleteSource = sources.find((item) => item.id === deleteRequirement?.sourceVersionId);
  const purgeSource = sources.find((item) => item.id === pendingPurge?.sourceVersionId);

  return (
    <>
      <RequirementCreateDialog
        key={createDialogSeed?.key ?? "blank"}
        open={createOpen}
        projectId={projectId}
        sources={sources}
        requirements={activeChapterRequirements}
        initialValues={createDialogSeed?.values ?? null}
        chapterSeedRequirement={createDialogSeed ? null : selectedRequirement}
        submitting={createMutation.isPending}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setCreateSeed(null);
        }}
        onSubmit={async (payload) => {
          const created = await createMutation.mutateAsync(payload);
          setSelectedId(created.id);
          return created;
        }}
        onCreated={handleCreated}
      />
      <RequirementDeleteDialog
        key={`delete-${deleteRequirement?.id ?? "none"}`}
        requirement={deleteRequirement ?? null}
        source={deleteSource}
        submitting={deleteMutation.isPending}
        error={deleteMutation.error}
        hasUnsavedChanges={pendingDelete?.hasUnsavedChanges ?? false}
        onOpenChange={(open) => {
          if (!open) {
            deleteMutation.reset();
            setPendingDelete(null);
          }
        }}
        onConfirm={submitDelete}
      />
      <DeletedRequirementsDialog
        open={deletedOpen}
        requirements={recycleBinRequirements}
        sources={sources}
        restoringId={restoreMutation.isPending ? (restoreMutation.variables?.id ?? "") : ""}
        bulkRestoring={bulkRestoreMutation.isPending}
        bulkRestoreError={bulkRestoreMutation.error}
        error={restoreMutation.error}
        purgingId={purgeMutation.isPending ? (purgeMutation.variables?.id ?? "") : ""}
        purgeError={purgeMutation.error}
        bulkPurging={bulkPurgeMutation.isPending}
        bulkPurgeError={bulkPurgeMutation.error}
        onOpenChange={(open) => {
          setDeletedOpen(open);
          if (!open) {
            restoreMutation.reset();
            bulkRestoreMutation.reset();
            purgeMutation.reset();
            bulkPurgeMutation.reset();
            setPendingPurge(null);
            setPendingPurgeMany(null);
          }
        }}
        onRestore={handleRestore}
        onRestoreMany={handleRestoreMany}
        onCopy={handleCopyDeleted}
        onShowAudit={setAuditRequirement}
        onPurge={setPendingPurge}
        onPurgeMany={handlePurgeMany}
      />
      <RequirementPurgeDialog
        key={`purge-${pendingPurge?.id ?? "none"}`}
        requirement={pendingPurge}
        source={purgeSource}
        submitting={purgeMutation.isPending}
        error={purgeMutation.error}
        onOpenChange={(open) => {
          if (!open) {
            purgeMutation.reset();
            setPendingPurge(null);
          }
        }}
        onConfirm={submitPurge}
      />
      <DeletedRequirementsPurgeDialog
        key={`bulk-purge-${pendingPurgeMany?.all ? "all" : (pendingPurgeMany?.requirements.map((item) => item.id).join(",") ?? "none")}`}
        open={pendingPurgeMany !== null}
        requirements={pendingPurgeMany?.requirements ?? []}
        all={pendingPurgeMany?.all ?? false}
        submitting={bulkPurgeMutation.isPending}
        error={bulkPurgeMutation.error}
        onOpenChange={(open) => {
          if (!open) {
            bulkPurgeMutation.reset();
            setPendingPurgeMany(null);
          }
        }}
        onConfirm={submitPurgeMany}
      />
      <RequirementAuditDialog
        projectId={projectId}
        requirement={auditRequirement}
        onOpenChange={(open) => {
          if (!open) setAuditRequirement(null);
        }}
      />
      <RequirementBulkUpdateDialog
        open={bulkUpdateOpen}
        requirements={selectedRequirements}
        allRequirements={requirements}
        submitting={bulkUpdateMutation.isPending}
        error={bulkUpdateMutation.error}
        onOpenChange={(open) => {
          setBulkUpdateOpen(open);
          if (!open) bulkUpdateMutation.reset();
        }}
        onSubmit={submitBulkUpdate}
      />
      <RequirementBulkDeleteDialog
        key={`bulk-delete-${bulkDeleteOpen ? selectedIds.join(",") : "none"}`}
        open={bulkDeleteOpen}
        requirements={selectedRequirements}
        submitting={deleteMutation.isPending}
        error={deleteMutation.error}
        onOpenChange={(open) => {
          setBulkDeleteOpen(open);
          if (!open) deleteMutation.reset();
        }}
        onConfirm={submitBulkDelete}
      />
      <RequirementBulkPasteDialog
        open={bulkPasteOpen}
        sources={sources}
        requirements={activeChapterRequirements}
        defaultSourceId={selectedSource?.id ?? ""}
        submitting={bulkCreateMutation.isPending}
        error={bulkCreateMutation.error}
        onOpenChange={(open) => {
          setBulkPasteOpen(open);
          if (!open) bulkCreateMutation.reset();
        }}
        onSubmit={submitBulkPaste}
      />
      {testItemCreateScope ? (
        <RequirementCreateTestItemsDialog
          open
          requirements={testItemCreateScope === "all" ? officialRequirements : selectedRequirements}
          scope={testItemCreateScope}
          submitting={bulkCreateTestItemsMutation.isPending}
          error={bulkCreateTestItemsMutation.error}
          onOpenChange={(open) => {
            if (open) return;
            setTestItemCreateScope(null);
            bulkCreateTestItemsMutation.reset();
          }}
          onConfirm={submitTestItemCreate}
        />
      ) : null}
      <AlertDialog
        open={Boolean(pendingSelect)}
        onOpenChange={(open) => {
          if (!open) setPendingSelect(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>正文尚未保存</AlertDialogTitle>
            <AlertDialogDescription>
              当前“测试项的需求描述”有未保存修改，切换需求后会丢失这些修改。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>继续编辑</AlertDialogCancel>
            <AlertDialogAction onClick={confirmPendingSelect}>放弃修改并切换</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
