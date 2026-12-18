import type {
  RequirementBlockNode,
  RequirementBodyResponse,
  RequirementContent,
  RequirementRecord,
  RequirementSource,
  SaveRequirementPayload,
} from "@/features/requirements/types";
import type { RequirementDraft } from "./requirement-form";

export type RequirementDetailProps = {
  requirement: RequirementRecord;
  projectCode: string;
  source?: RequirementSource;
  onUpdate: (
    id: string,
    payload: Omit<SaveRequirementPayload, "sourceVersionId">,
  ) => Promise<RequirementRecord | undefined>;
  onDelete: (requirement: RequirementRecord, hasUnsavedChanges: boolean) => void;
  onCopy: (requirement: RequirementRecord, draft: RequirementDraft) => void;
  onBodyDirtyChange?: (dirty: boolean) => void;
};

export type RequirementDetailPayload =
  | { mode: "blocks"; body: RequirementBodyResponse }
  | { mode: "text"; body: RequirementBodyResponse; content: RequirementContent };

export type RequirementDetailSaveState = "saved" | "editing" | "saving" | "error";

export function requirementDetailBodyKey(requirementId: string) {
  return ["software-requirements", requirementId, "detail-body"] as const;
}

export function requirementContentKey(requirementId: string) {
  return ["software-requirements", requirementId, "content"] as const;
}

export function requirementTestItemsKey(requirementId: string) {
  return ["software-requirements", requirementId, "test-items"] as const;
}

export function textToBodyDoc(text: string): RequirementBlockNode {
  const paragraphs = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return {
    type: "doc",
    content: paragraphs.map((line) => ({
      type: "paragraph",
      attrs: { firstLineIndent: 2 },
      content: [{ type: "text", text: line }],
    })),
  };
}

export function cloneBodyDoc(doc: RequirementBlockNode): RequirementBlockNode {
  return JSON.parse(JSON.stringify(doc)) as RequirementBlockNode;
}

export function toDraft(requirement: RequirementRecord, description: string): RequirementDraft {
  return {
    chapterNumber: requirement.chapterNumber,
    externalIdentifier: requirement.externalIdentifier,
    name: requirement.name,
    description,
    primaryKind: requirement.primaryKind,
    secondaryKinds: requirement.secondaryKinds,
  };
}
