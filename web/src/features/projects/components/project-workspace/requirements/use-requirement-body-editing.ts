import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
  type SyntheticEvent,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { requirementsApi } from "@/features/requirements/api";
import type { RequirementBlockNode, RequirementRecord } from "@/features/requirements/types";
import { materializeAssetImages } from "./body/requirement-body-assets";
import type { RequirementBodyEditorHandle } from "./body/requirement-body-editor";
import type { RequirementDraft } from "./requirement-form";
import {
  cloneBodyDoc,
  type RequirementDetailSaveState,
  requirementContentKey,
  requirementDetailBodyKey,
  toDraft,
  type RequirementDetailPayload,
} from "./requirement-detail-model";

/** 需求正文（富文本）的编辑态、保存、放弃与滚动吸顶判定。 */
export function useRequirementBodyEditing(options: {
  requirement: RequirementRecord;
  projectCode: string;
  detail: RequirementDetailPayload;
  detailPending: boolean;
  detailError: string;
  contentDescription: string;
  bodyBaselineDoc: RequirementBlockNode;
  onBodyDirtyChange?: (dirty: boolean) => void;
  setDraft: Dispatch<SetStateAction<RequirementDraft>>;
  setBaseline: Dispatch<SetStateAction<RequirementDraft>>;
  setSaveState: Dispatch<SetStateAction<RequirementDetailSaveState>>;
}) {
  const {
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
  } = options;
  const queryClient = useQueryClient();
  const [bodyEditBaselineDoc, setBodyEditBaselineDoc] = useState(() =>
    cloneBodyDoc(bodyBaselineDoc),
  );
  const [bodyDirty, setBodyDirty] = useState(false);
  const [bodyEditing, setBodyEditing] = useState(false);
  const [bodySaving, setBodySaving] = useState(false);
  const [bodyRefreshing, setBodyRefreshing] = useState(false);
  const [bodyError, setBodyError] = useState("");
  const [bodyDiscardOpen, setBodyDiscardOpen] = useState(false);
  const [bodyEditorMounted, setBodyEditorMounted] = useState(false);
  const [bodyEditorSession, setBodyEditorSession] = useState(0);
  const [descriptionStuck, setDescriptionStuck] = useState(false);
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const descriptionSentinelRef = useRef<HTMLDivElement>(null);
  const bodyDialogRef = useRef<HTMLDialogElement>(null);
  const bodyEditorHandleRef = useRef<RequirementBodyEditorHandle | null>(null);
  const bodyEditBaselineDocRef = useRef(bodyEditBaselineDoc);
  const bodyDirtyRef = useRef(false);
  const bodyEditingRef = useRef(false);
  const bodyBusyRef = useRef(false);
  const bodyCanSave =
    bodyEditing &&
    (bodyDirty || (detail.mode === "text" && (bodyEditBaselineDoc.content?.length ?? 0) > 0));
  const bodyBusy = bodySaving || bodyRefreshing;

  useEffect(() => {
    bodyEditBaselineDocRef.current = bodyEditBaselineDoc;
  }, [bodyEditBaselineDoc]);
  useEffect(() => {
    bodyEditingRef.current = bodyEditing;
  }, [bodyEditing]);
  useEffect(() => {
    bodyBusyRef.current = bodyBusy;
  }, [bodyBusy]);
  useEffect(() => {
    if (!bodyDirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [bodyDirty]);
  useEffect(() => {
    const dialog = bodyDialogRef.current;
    if (!dialog) return;
    if (bodyEditing && !dialog.open) {
      dialog.showModal();
    } else if (!bodyEditing && dialog.open) {
      dialog.close();
    }
  }, [bodyEditing]);
  useEffect(() => {
    const root = bodyScrollRef.current;
    const sentinel = descriptionSentinelRef.current;
    if (!root || !sentinel) return;
    const observer = new IntersectionObserver(
      ([entry]) => setDescriptionStuck(!entry.isIntersecting),
      { root },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  const initializedDetailRef = useRef("");
  useEffect(() => {
    if (detailPending || detailError) return;
    if (initializedDetailRef.current === requirement.id) return;
    initializedDetailRef.current = requirement.id;
    const nextDraft = toDraft(requirement, contentDescription);
    const nextBodyBaseline = cloneBodyDoc(bodyBaselineDoc);
    setDraft(nextDraft);
    setBaseline(nextDraft);
    bodyEditBaselineDocRef.current = nextBodyBaseline;
    setBodyEditBaselineDoc(nextBodyBaseline);
    setBodyDirty(false);
    bodyDirtyRef.current = false;
    bodyEditingRef.current = false;
    bodyBusyRef.current = false;
    setSaveState("saved");
    setBodyEditing(false);
    setBodySaving(false);
    setBodyRefreshing(false);
    setBodyError("");
    setBodyDiscardOpen(false);
    onBodyDirtyChange?.(false);
  }, [
    bodyBaselineDoc,
    contentDescription,
    detailError,
    detailPending,
    onBodyDirtyChange,
    requirement,
    setBaseline,
    setDraft,
    setSaveState,
  ]);

  const handleBodyChange = useCallback(() => {
    if (!bodyEditingRef.current || bodyBusyRef.current || bodyDirtyRef.current) return;
    bodyDirtyRef.current = true;
    setBodyDirty(true);
    onBodyDirtyChange?.(true);
  }, [onBodyDirtyChange]);

  const startBodyEditing = () => {
    const nextBaseline = cloneBodyDoc(bodyBaselineDoc);
    bodyEditBaselineDocRef.current = nextBaseline;
    setBodyEditBaselineDoc(nextBaseline);
    bodyDirtyRef.current = false;
    setBodyDirty(false);
    setBodyError("");
    setBodyEditorMounted(true);
    setBodyEditorSession((value) => value + 1);
    bodyEditingRef.current = true;
    setBodyEditing(true);
    onBodyDirtyChange?.(false);
  };

  const closeBodyEditor = () => {
    bodyDirtyRef.current = false;
    setBodyDirty(false);
    setBodyError("");
    bodyEditingRef.current = false;
    setBodyEditing(false);
    onBodyDirtyChange?.(false);
  };

  const discardBodyEditing = () => {
    setBodyDiscardOpen(false);
    closeBodyEditor();
  };

  const requestBodyDialogClose = (open: boolean) => {
    if (open) {
      setBodyEditing(true);
      return;
    }
    if (bodyBusy) return;
    if (bodyDirty) {
      setBodyDiscardOpen(true);
      return;
    }
    closeBodyEditor();
  };

  const handleBodyDialogCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    if (bodyBusy) {
      event.preventDefault();
      return;
    }
    if (!bodyDirty) return;
    event.preventDefault();
    setBodyDiscardOpen(true);
  };

  const handleBodyDialogClose = () => {
    if (!bodyEditingRef.current) return;
    closeBodyEditor();
  };

  const saveBody = async () => {
    if (!bodyCanSave || bodyBusy) return;
    bodyBusyRef.current = true;
    setBodySaving(true);
    setBodyError("");
    try {
      const currentDoc = bodyEditorHandleRef.current?.getDoc() ?? bodyEditBaselineDocRef.current;
      const [prepared] = await Promise.all([
        materializeAssetImages(currentDoc, projectCode),
        new Promise((resolve) => window.setTimeout(resolve, 450)),
      ]);
      const saved = await requirementsApi.saveBlocks(
        requirement.id,
        prepared,
        detail.body.origin,
        detail.body.authoringMode === "auto" ? "mixed" : detail.body.authoringMode,
      );
      const savedDoc = cloneBodyDoc(saved.doc);
      const nextContent = {
        id: requirement.id,
        description: saved.plainText,
        hasDescription: saved.plainText.trim() !== "",
        updatedAt: saved.updatedAt,
      };
      bodyEditBaselineDocRef.current = savedDoc;
      setBodyEditBaselineDoc(savedDoc);
      bodyDirtyRef.current = false;
      setBodyDirty(false);
      onBodyDirtyChange?.(false);
      setDraft((previous) => ({ ...previous, description: saved.plainText }));
      setBaseline((previous) => ({ ...previous, description: saved.plainText }));
      queryClient.setQueryData(requirementDetailBodyKey(requirement.id), {
        mode: "blocks",
        body: saved,
      });
      queryClient.setQueryData(requirementContentKey(requirement.id), nextContent);
      bodyEditingRef.current = false;
      setBodySaving(false);
      setBodyEditing(false);
      setBodyDiscardOpen(false);
      setBodyRefreshing(true);
      try {
        await queryClient.invalidateQueries({
          queryKey: requirementDetailBodyKey(requirement.id),
          refetchType: "active",
        });
      } catch {
        // 保存响应已经写入缓存；刷新失败不回滚，避免把成功保存误报为失败。
      }
    } catch (error) {
      setBodyError(error instanceof Error ? error.message : "正文保存失败");
    } finally {
      bodyBusyRef.current = false;
      setBodySaving(false);
      setBodyRefreshing(false);
    }
  };

  return {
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
    closeBodyEditor,
    discardBodyEditing,
    requestBodyDialogClose,
    handleBodyDialogCancel,
    handleBodyDialogClose,
    saveBody,
  };
}
