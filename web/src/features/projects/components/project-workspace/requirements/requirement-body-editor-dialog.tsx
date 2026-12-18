import { lazy, Suspense, type RefObject, type SyntheticEvent } from "react";
import { Loader2, X } from "lucide-react";
import { QueryLoading } from "@/components/shared/query-state";
import { Button } from "@/components/ui/button";
import type { RequirementBlockNode } from "@/features/requirements/types";
import type { RequirementBodyEditorHandle } from "./body/requirement-body-editor";
import styles from "./requirement-detail.module.css";

const LazyRequirementBodyEditor = lazy(() =>
  import("./body/requirement-body-editor").then((module) => ({
    default: module.RequirementBodyEditor,
  })),
);

type RequirementBodyEditorDialogProps = {
  bodyDialogRef: RefObject<HTMLDialogElement | null>;
  bodyBusy: boolean;
  onCancel: (event: SyntheticEvent<HTMLDialogElement>) => void;
  onClose: () => void;
  onRequestClose: (open: boolean) => void;
  bodyError: string;
  bodyEditorMounted: boolean;
  bodyEditBaselineDoc: RequirementBlockNode;
  projectCode: string;
  bodyEditorSession: number;
  bodyEditing: boolean;
  bodyEditorHandleRef: RefObject<RequirementBodyEditorHandle | null>;
  onBodyChange: () => void;
  bodyCanSave: boolean;
  bodySaving: boolean;
  bodyRefreshing: boolean;
  onSave: () => void;
  bodyDiscardOpen: boolean;
  setBodyDiscardOpen: (open: boolean) => void;
  onDiscard: () => void;
};

export function RequirementBodyEditorDialog({
  bodyDialogRef,
  bodyBusy,
  onCancel,
  onClose,
  onRequestClose,
  bodyError,
  bodyEditorMounted,
  bodyEditBaselineDoc,
  projectCode,
  bodyEditorSession,
  bodyEditing,
  bodyEditorHandleRef,
  onBodyChange,
  bodyCanSave,
  bodySaving,
  bodyRefreshing,
  onSave,
  bodyDiscardOpen,
  setBodyDiscardOpen,
  onDiscard,
}: RequirementBodyEditorDialogProps) {
  return (
    <dialog
      ref={bodyDialogRef}
      className={styles.bodyDialog}
      aria-labelledby="body-dialog-title"
      aria-busy={bodyBusy ? true : undefined}
      onCancel={onCancel}
      onClose={onClose}
    >
      <header className={styles.bodyDialogHeader}>
        <div className={styles.bodyDialogHeading}>
          <h2 id="body-dialog-title" className={styles.bodyDialogTitle}>
            编辑“测试项的需求描述”
          </h2>
          <p className={styles.bodyDialogDescription}>
            支持段落首行缩进与对齐、表格、多级有序列表和图片；其他 Word 格式会自动忽略。
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className={styles.bodyDialogClose}
          aria-label="关闭正文编辑"
          title="关闭"
          disabled={bodyBusy}
          onClick={() => onRequestClose(false)}
        >
          <X aria-hidden />
        </Button>
      </header>
      {bodyError ? (
        <p className={styles.bodyDialogError} role="alert">
          {bodyError}
        </p>
      ) : null}
      <div className={styles.bodyDialogEditor}>
        {bodyEditorMounted ? (
          <Suspense
            fallback={
              <div className={styles.bodyLoading}>
                <QueryLoading label="正在加载正文编辑器" rows={4} />
              </div>
            }
          >
            <LazyRequirementBodyEditor
              doc={bodyEditBaselineDoc}
              projectCode={projectCode}
              session={bodyEditorSession}
              focusOnOpen={bodyEditing}
              busy={bodyBusy}
              handleRef={bodyEditorHandleRef}
              onChange={onBodyChange}
            />
          </Suspense>
        ) : null}
      </div>
      <footer className={styles.bodyDialogFooter}>
        <Button
          type="button"
          variant="outline"
          disabled={bodyBusy}
          onClick={() => onRequestClose(false)}
        >
          取消
        </Button>
        <Button type="button" disabled={!bodyCanSave || bodyBusy} onClick={onSave}>
          {bodyBusy ? (
            <Loader2 data-icon="inline-start" className={styles.buttonSpinner} aria-hidden />
          ) : null}
          {bodySaving ? "保存中…" : bodyRefreshing ? "正在刷新…" : "保存正文"}
        </Button>
      </footer>
      {bodyDiscardOpen ? (
        <div
          className={styles.discardOverlay}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="body-discard-title"
        >
          <div className={styles.discardPanel}>
            <h3 id="body-discard-title">正文尚未保存</h3>
            <p>关闭后当前修改会丢失，确定要放弃吗？</p>
            <div className={styles.discardActions}>
              <Button type="button" variant="outline" onClick={() => setBodyDiscardOpen(false)}>
                继续编辑
              </Button>
              <Button type="button" variant="destructive" onClick={onDiscard}>
                放弃修改
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
