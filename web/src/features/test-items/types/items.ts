import type { RequirementBlockNode } from "@/features/requirements/types";
import type { TestRoundRecord } from "./rounds";

export interface TestItemType {
  id: string;
  code: string;
  name: string;
  category: string;
  isStatic: boolean;
  platformScope: string;
  outputOrder: number;
  defaultAdequacy: string;
  defaultPassCriteria: string;
  isEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TestItemFolder {
  id: string;
  projectId: string;
  roundId: string;
  typeCode: string;
  parentId: string | null;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface TestItemRecord {
  id: string;
  projectId: string;
  roundId: string;
  typeCode: string;
  identifier: string;
  suffix: string;
  name: string;
  priority: string;
  folderId: string | null;
  sortOrder: number;
  description: string;
  adequacy: string;
  passCriteria: string;
  implicitRequirement: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RequirementTestItemCandidate {
  requirementId: string;
  chapterNumber: string;
  name: string;
  primaryKind: string;
  mappedTypeCode: string;
  hasDescription: boolean;
  linkedTestItemCount: number;
  canCreate: boolean;
  blockReason?: string;
}

export interface RequirementTestItemPreview {
  total: number;
  creatable: number;
  linked: number;
  incomplete: number;
  requirements: RequirementTestItemCandidate[];
}

export type BatchCreateTestItemOutcome =
  | "created"
  | "skipped_existing"
  | "skipped_incomplete"
  | "skipped_not_official"
  | "failed";

export interface BatchCreateTestItemResultItem {
  requirementId: string;
  chapterNumber: string;
  name: string;
  outcome: BatchCreateTestItemOutcome;
  testItemId?: string;
  testItemIdentifier?: string;
  message?: string;
}

export interface BatchCreateTestItemsResult {
  total: number;
  created: number;
  skipped: number;
  failed: number;
  items: BatchCreateTestItemResultItem[];
}

export interface TestSubItemRecord {
  id: string;
  testItemId: string;
  seq: number;
  name: string;
  description: string;
  /** 操作步骤（多行文本，行数与通过准则 1:1）。 */
  ops: string;
  /** 通过准则 / 预期结果（多行文本）。 */
  expected: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface TestCaseRecord {
  id: string;
  projectId: string;
  testItemId: string;
  identifier: string;
  seq: number;
  name: string;
  summary: string;
  initText: string;
  prerequisites: string;
  /** 终止条件（测试说明侧，切片 5b）。 */
  terminationText: string;
  /** 通过准则（测试说明侧，切片 5b）。 */
  passCriteria: string;
  designerId: string | null;
  testerId: string | null;
  monitorId: string | null;
  execDate: string | null;
  status: string;
  notes: string;
  notExecutedReason: string;
  sortOrder: number;
  /** 工作台摘要：存在按 lineage 对齐的上轮用例。 */
  previousRoundAvailable?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** 步骤富文本块视图（op = 输入及操作 / act = 实测结果，切片 5b）。 */
export interface StepBlockView {
  /** 结构化文档；无块记录时为 null。 */
  doc: RequirementBlockNode | null;
  plainText: string;
  hasContent: boolean;
}

export interface PreviousRoundStep {
  currentStepId: string | null;
  previousStep: CaseStepRecord & { lineageKey: string };
  change: "unchanged" | "added" | "removed";
}

export interface PreviousRoundResult {
  currentCaseId: string;
  lineageKey: string;
  currentRound: TestRoundRecord;
  previousRound: TestRoundRecord;
  previousCase: TestCaseRecord;
  testerId: string | null;
  testerName: string;
  steps: PreviousRoundStep[];
}

export interface CaseStepRecord {
  id: string;
  testCaseId: string;
  seq: number;
  /** 预期结果（纯文本）。 */
  expectText: string;
  /** 通过状态：none 未执行 / pass 通过 / fail 未通过。 */
  passed: string;
  /** 输入及操作：富文本（文字 + 图片 + 表格）。 */
  op: StepBlockView;
  /** 实测结果：富文本（文字 + 图片 + 表格）。 */
  act: StepBlockView;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
