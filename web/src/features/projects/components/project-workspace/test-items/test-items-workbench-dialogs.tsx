import type { TestItemDetail, TestItemsWorkspace } from "@/features/test-items/types";
import type { CreateTestItemFolderPayload, CreateTestItemPayload } from "@/features/test-items/api";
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
import { ChangeItemTypeDialog } from "./test-item-change-type-dialog";
import { CreateFolderDialog, CreateTestItemDialog } from "./test-item-create-dialog";
import { TestItemsFromRequirementsDialog } from "./test-items-from-requirements-dialog";
import type {
  BatchCreateTestItemsResult,
  TestItemFolder,
  TestItemRecord,
} from "@/features/test-items/types";
import styles from "./test-items-workbench.module.css";

/** 树里的删除都是破坏性动作：统一走二次确认，确认文案按节点类型区分。 */
export type PendingDelete =
  | { kind: "item"; id: string; label: string }
  | { kind: "folder"; id: string; label: string; count: number }
  | { kind: "case"; id: string; testItemId: string; label: string };

type TestItemsWorkbenchDialogsProps = {
  projectId: string;
  roundId: string;
  workspace: TestItemsWorkspace;
  activeTypes: TestItemsWorkspace["types"];
  usedStaticCodes: string[];
  detail: TestItemDetail | undefined;
  folderName: string;
  changeTypeCaseCount: number;
  changeTypeOpen: boolean;
  onChangeTypeOpenChange: (open: boolean) => void;
  changeTypeSubmitting: boolean;
  onChangeTypeSubmit: (typeCode: string) => Promise<unknown>;
  createOpen: boolean;
  onCreateOpenChange: (open: boolean) => void;
  createSubmitting: boolean;
  onCreateSubmit: (payload: CreateTestItemPayload) => Promise<TestItemRecord>;
  requirementsOpen: boolean;
  onRequirementsOpenChange: (open: boolean) => void;
  onRequirementsCreated: (result: BatchCreateTestItemsResult) => void;
  folderOpen: boolean;
  onFolderOpenChange: (open: boolean) => void;
  folderSubmitting: boolean;
  onCreateFolderSubmit: (payload: CreateTestItemFolderPayload) => Promise<TestItemFolder>;
  staticDeleteOpen: boolean;
  onStaticDeleteOpenChange: (open: boolean) => void;
  staticItemCount: number;
  onDeleteStaticItems: () => void;
  renderedDelete: PendingDelete | null;
  pendingDeleteOpen: boolean;
  onPendingDeleteClose: () => void;
  onConfirmPendingDelete: () => void;
};

export function TestItemsWorkbenchDialogs({
  projectId,
  roundId,
  workspace,
  activeTypes,
  usedStaticCodes,
  detail,
  folderName,
  changeTypeCaseCount,
  changeTypeOpen,
  onChangeTypeOpenChange,
  changeTypeSubmitting,
  onChangeTypeSubmit,
  createOpen,
  onCreateOpenChange,
  createSubmitting,
  onCreateSubmit,
  requirementsOpen,
  onRequirementsOpenChange,
  onRequirementsCreated,
  folderOpen,
  onFolderOpenChange,
  folderSubmitting,
  onCreateFolderSubmit,
  staticDeleteOpen,
  onStaticDeleteOpenChange,
  staticItemCount,
  onDeleteStaticItems,
  renderedDelete,
  pendingDeleteOpen,
  onPendingDeleteClose,
  onConfirmPendingDelete,
}: TestItemsWorkbenchDialogsProps) {
  return (
    <>
      {detail ? (
        <ChangeItemTypeDialog
          open={changeTypeOpen}
          item={detail.item}
          types={activeTypes}
          usedStaticCodes={usedStaticCodes}
          caseCount={changeTypeCaseCount}
          folderName={folderName}
          submitting={changeTypeSubmitting}
          onOpenChange={onChangeTypeOpenChange}
          onSubmit={onChangeTypeSubmit}
        />
      ) : null}
      <CreateTestItemDialog
        open={createOpen}
        types={activeTypes}
        folders={workspace.folders}
        usedStaticCodes={usedStaticCodes}
        submitting={createSubmitting}
        onOpenChange={onCreateOpenChange}
        onSubmit={onCreateSubmit}
      />
      <TestItemsFromRequirementsDialog
        open={requirementsOpen}
        projectCode={projectId}
        roundId={roundId}
        onOpenChange={onRequirementsOpenChange}
        onCreated={onRequirementsCreated}
      />
      <CreateFolderDialog
        open={folderOpen}
        types={activeTypes}
        folders={workspace.folders}
        submitting={folderSubmitting}
        onOpenChange={onFolderOpenChange}
        onSubmit={onCreateFolderSubmit}
      />
      <AlertDialog open={staticDeleteOpen} onOpenChange={onStaticDeleteOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除全部静态测试项？</AlertDialogTitle>
            <AlertDialogDescription>
              将删除当前项目 {staticItemCount}{" "}
              个静态测试项及其审查单、代码规则结果和文件清单；此操作不可撤销，之后可用「补齐推荐静态测试项」重新生成。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction className={styles.dangerAction} onClick={onDeleteStaticItems}>
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {renderedDelete ? (
        <AlertDialog
          open={pendingDeleteOpen}
          onOpenChange={(open) => (open ? undefined : onPendingDeleteClose())}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {renderedDelete.kind === "item"
                  ? `删除测试项「${renderedDelete.label}」？`
                  : renderedDelete.kind === "folder"
                    ? `删除文件夹「${renderedDelete.label}」？`
                    : `删除用例「${renderedDelete.label}」？`}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {renderedDelete.kind === "item"
                  ? "将级联删除该测试项的子项、用例与步骤，需求关联同时解除；此操作不可撤销。"
                  : renderedDelete.kind === "folder"
                    ? `文件夹内 ${renderedDelete.count} 个测试项会移到同类型根目录（不删除测试项）；此操作不可撤销。`
                    : "删除后同测试项剩余用例的序号与标识会重新生成；此操作不可撤销。"}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>取消</AlertDialogCancel>
              <AlertDialogAction className={styles.dangerAction} onClick={onConfirmPendingDelete}>
                删除
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </>
  );
}
