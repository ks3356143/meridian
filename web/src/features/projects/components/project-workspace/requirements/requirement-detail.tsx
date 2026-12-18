import { memo, useCallback, useMemo, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { EntranceFade } from "@/components/shared/entrance-fade";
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
import { QueryError, QueryLoading } from "@/components/shared/query-state";
import { requirementsApi } from "@/features/requirements/api";
import { testItemsApi } from "@/features/test-items/api";
import {
  getRequirementDraftErrors,
  isRequirementDraftValid,
  requirementKindOptions,
} from "./requirement-form";
import { RequirementFloatingCreateButton } from "./requirement-floating-create-button";
import { RequirementBodyEditorDialog } from "./requirement-body-editor-dialog";
import { RequirementDetailBodyCard } from "./requirement-detail-body-card";
import { RequirementDetailFields } from "./requirement-detail-fields";
import { RequirementDetailHeader } from "./requirement-detail-header";
import { RequirementRelatedTestItems } from "./requirement-related-test-items";
import {
  requirementContentKey,
  requirementDetailBodyKey,
  requirementTestItemsKey,
  textToBodyDoc,
  toDraft,
  type RequirementDetailPayload,
  type RequirementDetailProps,
} from "./requirement-detail-model";
import { useRequirementBodyEditing } from "./use-requirement-body-editing";
import styles from "./requirement-detail.module.css";

function RequirementDetailImpl(props: RequirementDetailProps) {
  const { requirement } = props;
  const detailQuery = useQuery({
    queryKey: requirementDetailBodyKey(requirement.id),
    queryFn: async (): Promise<RequirementDetailPayload> => {
      const body = await requirementsApi.blocks(requirement.id);
      if (body.hasContent) return { mode: "blocks", body };
      const content = await requirementsApi.content(requirement.id);
      return { mode: "text", body, content };
    },
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
  });
  if (detailQuery.isPending && !detailQuery.data) {
    return (
      <div className={styles.loadingSlot} aria-busy="true" aria-label="需求详情加载中">
        <QueryLoading label="正在加载需求正文" rows={5} />
      </div>
    );
  }
  if (detailQuery.isError && !detailQuery.data) {
    return <QueryError title="需求正文加载失败" onRetry={() => void detailQuery.refetch()} />;
  }
  const detail = detailQuery.data;
  if (!detail) return null;
  const detailPending = detail.body.requirementId !== requirement.id;
  return (
    <RequirementDetailForm
      key={requirement.id}
      {...props}
      detail={detail}
      detailPending={detailPending}
      detailRefreshing={detailQuery.isFetching}
      detailError={detailQuery.isError ? "需求正文加载失败" : ""}
      onRetryDetail={() => void detailQuery.refetch()}
    />
  );
}

function RequirementDetailForm({
  requirement,
  source,
  projectCode,
  detail,
  detailPending,
  detailRefreshing,
  detailError,
  onRetryDetail,
  onUpdate,
  onDelete,
  onCopy,
  onBodyDirtyChange,
}: RequirementDetailProps & {
  detail: RequirementDetailPayload;
  detailPending: boolean;
  detailRefreshing: boolean;
  detailError: string;
  onRetryDetail: () => void;
}) {
  const queryClient = useQueryClient();
  const linkedTestItemsQuery = useQuery({
    queryKey: requirementTestItemsKey(requirement.id),
    queryFn: () => testItemsApi.requirementItems(requirement.id),
    staleTime: 30_000,
  });
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false);
  const createTestItemMutation = useMutation({
    mutationFn: (createAnother: boolean) =>
      testItemsApi.createFromRequirement(projectCode, requirement.id, createAnother),
    onSuccess: (item) => {
      toast.success(`已创建测试项 ${item.identifier} 并关联当前需求`);
      void queryClient.invalidateQueries({ queryKey: requirementTestItemsKey(requirement.id) });
      void queryClient.invalidateQueries({
        queryKey: ["projects", projectCode, "requirements"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["projects", projectCode, "test-items"],
      });
      void queryClient.invalidateQueries({ queryKey: ["test-items", "detail"] });
    },
  });
  const contentDescription =
    detail.mode === "text" ? detail.content.description : detail.body.plainText;
  const bodyBaselineDoc = useMemo(
    () => (detail.mode === "blocks" ? detail.body.doc : textToBodyDoc(contentDescription)),
    [contentDescription, detail.body.doc, detail.mode],
  );
  const hasBody = (bodyBaselineDoc.content?.length ?? 0) > 0;
  const [draft, setDraft] = useState(() => toDraft(requirement, contentDescription));
  const [baseline, setBaseline] = useState(() => toDraft(requirement, contentDescription));
  const [saveState, setSaveState] = useState<"saved" | "editing" | "saving" | "error">("saved");
  const {
    bodyScrollRef,
    descriptionSentinelRef,
    bodyDialogRef,
    bodyEditorHandleRef,
    bodyEditBaselineDoc,
    bodyDirty,
    bodyEditing,
    bodySaving,
    bodyRefreshing,
    bodyError,
    bodyDiscardOpen,
    setBodyDiscardOpen,
    bodyEditorMounted,
    bodyEditorSession,
    descriptionStuck,
    bodyCanSave,
    bodyBusy,
    handleBodyChange,
    startBodyEditing,
    discardBodyEditing,
    requestBodyDialogClose,
    handleBodyDialogCancel,
    handleBodyDialogClose,
    saveBody,
  } = useRequirementBodyEditing({
    requirement,
    projectCode,
    detail,
    detailPending,
    detailError,
    contentDescription,
    bodyBaselineDoc,
    onBodyDirtyChange,
    setDraft,
    setBaseline,
    setSaveState,
  });
  const relatedRef = useRef<HTMLElement>(null);
  const [fabTrigger, setFabTrigger] = useState<HTMLButtonElement | null>(null);

  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);

  const kindLabel = requirementKindOptions.find(
    (option) => option.value === draft.primaryKind,
  )?.label;
  const secondaryKindLabels = draft.secondaryKinds.map(
    (kind) => requirementKindOptions.find((option) => option.value === kind)?.label ?? kind,
  );
  const incomplete = draft.description.trim() === "";
  const canCreateTestItem =
    !incomplete &&
    !dirty &&
    !bodyDirty &&
    !bodyBusy &&
    !linkedTestItemsQuery.isPending &&
    !linkedTestItemsQuery.isError &&
    !createTestItemMutation.isPending;
  const linkedTestItems = linkedTestItemsQuery.data ?? [];
  const scrollToRelated = () => {
    relatedRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };
  const handleCreateTestItem = () => {
    if (linkedTestItems.length > 0) {
      setConfirmCreateOpen(true);
      return;
    }
    createTestItemMutation.mutate(false);
  };

  const identifierPending =
    requirement.identifierAutoGenerated || requirement.externalIdentifier.trim() === "";
  const errors = getRequirementDraftErrors(draft);
  const status = dirty ? saveState : "saved";
  const lastModifiedAt = requirement.lastModifiedAt ? new Date(requirement.lastModifiedAt) : null;
  const lastModifiedLabel = requirement.lastModifiedAction === "create" ? "创建于" : "最近修改";
  const saveDraft = useCallback(async () => {
    if (!dirty || !isRequirementDraftValid(draft)) return;
    setSaveState("saving");
    try {
      const [updated] = await Promise.all([
        onUpdate(requirement.id, {
          sectionId: requirement.sectionId,
          chapterNumber: draft.chapterNumber.trim(),
          externalIdentifier: draft.externalIdentifier.trim(),
          name: draft.name.trim(),
          description: draft.description.trim(),
          primaryKind: draft.primaryKind,
          secondaryKinds: draft.secondaryKinds,
          tags: requirement.tags,
        }),
        new Promise((resolve) => window.setTimeout(resolve, 500)),
      ]);
      if (updated) {
        const next = toDraft(updated, updated.description ?? draft.description);
        setBaseline(next);
        setDraft(next);
        const nextContent = {
          id: requirement.id,
          description: next.description,
          hasDescription: next.description.trim() !== "",
          updatedAt: updated.updatedAt,
        };
        queryClient.setQueryData(requirementContentKey(requirement.id), nextContent);
        if (detail.mode === "blocks") {
          queryClient.setQueryData(requirementDetailBodyKey(requirement.id), {
            mode: "blocks",
            body: {
              ...detail.body,
              plainText: next.description,
              hasContent: next.description.trim() !== "",
            },
          });
        } else {
          queryClient.setQueryData(requirementDetailBodyKey(requirement.id), {
            mode: "text",
            body: detail.body,
            content: nextContent,
          });
        }
      }
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }, [detail, dirty, draft, onUpdate, queryClient, requirement]);
  const bodyRefreshVisible = bodyRefreshing || detailRefreshing;

  return (
    <EntranceFade
      asChild
      initialOpacity={0.82}
      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
    >
      <section
        className={styles.shell}
        data-incomplete={incomplete ? "true" : undefined}
        aria-busy={detailPending ? true : undefined}
        aria-label="需求详情容器"
      >
        {detailPending || detailError ? (
          <div className={styles.detailLoadOverlay} aria-live="polite">
            {detailError ? (
              <QueryError title={detailError} onRetry={onRetryDetail} />
            ) : (
              <QueryLoading label="正在加载需求正文" rows={5} />
            )}
          </div>
        ) : null}
        <RequirementDetailHeader
          requirement={requirement}
          source={source}
          draft={draft}
          status={status}
          incomplete={incomplete}
          identifierPending={identifierPending}
          kindLabel={kindLabel}
          secondaryKindLabels={secondaryKindLabels}
          lastModifiedAt={lastModifiedAt}
          lastModifiedLabel={lastModifiedLabel}
          linkedTestItems={linkedTestItems}
          dirty={dirty}
          onCopy={onCopy}
          onDelete={onDelete}
          onScrollToRelated={scrollToRelated}
        />

        <div ref={bodyScrollRef} className={styles.body} onBlur={saveDraft}>
          <RequirementDetailFields
            draft={draft}
            errors={errors}
            update={update}
            setDraft={setDraft}
            onEditing={() => setSaveState("editing")}
          />
          <RequirementRelatedTestItems
            relatedRef={relatedRef}
            setFabTrigger={setFabTrigger}
            canCreateTestItem={canCreateTestItem}
            incomplete={incomplete}
            dirty={dirty}
            bodyDirty={bodyDirty}
            bodyBusy={bodyBusy}
            creating={createTestItemMutation.isPending}
            linkedPending={linkedTestItemsQuery.isPending}
            linkedError={linkedTestItemsQuery.isError}
            linkedTestItems={linkedTestItems}
            onCreate={handleCreateTestItem}
            onRetry={() => void linkedTestItemsQuery.refetch()}
          />
          <RequirementDetailBodyCard
            descriptionSentinelRef={descriptionSentinelRef}
            descriptionStuck={descriptionStuck}
            bodyRefreshVisible={bodyRefreshVisible}
            bodyBusy={bodyBusy}
            hasBody={hasBody}
            bodyBaselineDoc={bodyBaselineDoc}
            projectCode={projectCode}
            onStartEditing={startBodyEditing}
          />

          <RequirementBodyEditorDialog
            bodyDialogRef={bodyDialogRef}
            bodyBusy={bodyBusy}
            onCancel={handleBodyDialogCancel}
            onClose={handleBodyDialogClose}
            onRequestClose={requestBodyDialogClose}
            bodyError={bodyError}
            bodyEditorMounted={bodyEditorMounted}
            bodyEditBaselineDoc={bodyEditBaselineDoc}
            projectCode={projectCode}
            bodyEditorSession={bodyEditorSession}
            bodyEditing={bodyEditing}
            bodyEditorHandleRef={bodyEditorHandleRef}
            onBodyChange={handleBodyChange}
            bodyCanSave={bodyCanSave}
            bodySaving={bodySaving}
            bodyRefreshing={bodyRefreshing}
            onSave={() => void saveBody()}
            bodyDiscardOpen={bodyDiscardOpen}
            setBodyDiscardOpen={setBodyDiscardOpen}
            onDiscard={discardBodyEditing}
          />

          <AlertDialog open={confirmCreateOpen} onOpenChange={setConfirmCreateOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>创建新的关联测试项？</AlertDialogTitle>
                <AlertDialogDescription>
                  已有关联需求，是否创建一个新的关联测试项？
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>取消</AlertDialogCancel>
                <AlertDialogAction
                  disabled={createTestItemMutation.isPending}
                  onClick={() => createTestItemMutation.mutate(true)}
                >
                  {createTestItemMutation.isPending ? "创建中…" : "创建"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
        <RequirementFloatingCreateButton
          trigger={fabTrigger}
          enabled={canCreateTestItem}
          onClick={handleCreateTestItem}
        />
      </section>
    </EntranceFade>
  );

  function update<K extends keyof ReturnType<typeof toDraft>>(
    key: K,
    value: ReturnType<typeof toDraft>[K],
  ) {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setSaveState("editing");
  }
}

export const RequirementDetail = memo(RequirementDetailImpl);
