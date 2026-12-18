import type { TestRoundRecord } from "./rounds";

export type TypeCoverageStatus = "covered" | "explained" | "missing" | "not_applicable";

export interface TypeCoverageNote {
  id: string;
  projectId: string;
  roundId: string;
  typeCode: string;
  reasonText: string;
  updatedBy: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface TypeCoverageRoundSlice {
  roundId: string;
  roundNumber: number;
  roundName: string;
  applicable: boolean;
  status: TypeCoverageStatus;
  itemCount: number;
  caseCount: number;
  passedCount: number;
  failedCount: number;
  pendingCount: number;
  passRate: number | null;
  note: TypeCoverageNote | null;
}

export interface TypeCoverageCard {
  code: string;
  name: string;
  category: string;
  isStatic: boolean;
  outputOrder: number;
  applicable: boolean;
  status: TypeCoverageStatus;
  itemCount: number;
  caseCount: number;
  passedCount: number;
  failedCount: number;
  pendingCount: number;
  passRate: number | null;
  note: TypeCoverageNote | null;
  rounds: TypeCoverageRoundSlice[];
}

export interface TypeCoverageSummary {
  applicable: number;
  covered: number;
  explained: number;
  missing: number;
  notApplicable: number;
  testItemCount: number;
  caseCount: number;
}

export interface TypeCoverageResult {
  allRounds: boolean;
  round: TestRoundRecord | null;
  rounds: TestRoundRecord[];
  summary: TypeCoverageSummary;
  types: TypeCoverageCard[];
}

export interface TraceabilityCase {
  caseId: string;
  identifier: string;
  name: string;
  status: "pending" | "passed" | "failed";
  execDate: string | null;
  testerName: string;
}

export interface TraceabilityRow {
  roundId: string;
  roundNumber: number;
  roundName: string;
  requirementId: string;
  sourceName: string;
  sourceVersion: string;
  chapterNumber: string;
  externalIdentifier: string;
  requirementName: string;
  testItemId: string;
  testItemIdentifier: string;
  testItemName: string;
  testItemTypeCode: string;
  testItemTypeName: string;
  testItemPassRate: number | null;
  case: TraceabilityCase | null;
}

export interface TraceabilitySummary {
  requirements: number;
  linkedRequirements: number;
  unlinkedRequirements: number;
  testItems: number;
  implicitItems: number;
  unlinkedItems: number;
  cases: number;
  passed: number;
  failed: number;
  pending: number;
  passRate: number | null;
}

export interface TraceabilityResult {
  allRounds: boolean;
  round: TestRoundRecord | null;
  rounds: TestRoundRecord[];
  summary: TraceabilitySummary;
  rows: TraceabilityRow[];
}
export type AnnotationKind = "requirement_body" | "step_op" | "step_act";

interface AnnotationRowBase {
  id: string;
  blockId: string;
  text: string;
  contextBefore: string;
  contextAfter: string;
  updatedAt: string;
  roundId: string;
  roundNumber: number;
  roundName: string;
  testItemId: string;
  testItemIdentifier: string;
  testItemName: string;
  testItemTypeCode: string;
  caseId: string;
  caseIdentifier: string;
  caseName: string;
  stepId: string;
  stepSeq: number;
}

export interface RequirementBodyAnnotationRow extends AnnotationRowBase {
  kind: "requirement_body";
  requirementId: string;
  sourceName: string;
  sourceVersion: string;
  chapterNumber: string;
  externalIdentifier: string;
  requirementName: string;
}

export interface StepAnnotationRow extends AnnotationRowBase {
  kind: "step_op" | "step_act";
}

export type AnnotationRow = RequirementBodyAnnotationRow | StepAnnotationRow;

export interface AnnotationSummary {
  total: number;
  requirementBody: number;
  stepOp: number;
  stepAct: number;
  requirements: number;
  cases: number;
}

export interface AnnotationResult {
  allRounds: boolean;
  round: TestRoundRecord | null;
  rounds: TestRoundRecord[];
  summary: AnnotationSummary;
  rows: AnnotationRow[];
}
