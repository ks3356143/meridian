export interface TestRoundRecord {
  id: string;
  projectId: string;
  roundNumber: number;
  name: string;
  roundType: string;
  status: string;
  startedOn: string | null;
  endedOn: string | null;
  dutVersion: string;
  changeReason: string;
  reasonSummary: string;
  sourceRoundId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RoundCopyCandidate {
  testItemId: string;
  identifier: string;
  name: string;
  typeCode: string;
  typeName: string;
  defaultSelected: boolean;
  passedCount: number;
  failedCount: number;
}

export interface RoundCopyPreview {
  sourceRound: TestRoundRecord;
  testItems: RoundCopyCandidate[];
}

export interface CreateRoundCopyPayload {
  sourceRoundId: string;
  testItemIds: string[];
  name?: string;
  dutVersion?: string;
  startedOn?: string;
  endedOn?: string;
  changeReason?: string;
  reasonSummary?: string;
  importDcHistory?: boolean;
}

export interface RoundCopyResult {
  round: TestRoundRecord;
  folderCount: number;
  testItemCount: number;
  subItemCount: number;
  caseCount: number;
  stepCount: number;
  requirementLinkCount: number;
  opBlockCount: number;
}
