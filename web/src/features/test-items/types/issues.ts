export type IssueStatus = "open" | "closed";

export interface Issue {
  id: string;
  projectId: string;
  roundId: string;
  roundNumber: number;
  testItemId: string;
  testItemIdentifier: string;
  sourceSheetId: string;
  sourceSheetName?: string;
  sourceCheckId: string;
  sourceCheckTitle: string;
  targetDocument: string;
  title: string;
  description: string;
  images: string[];
  defectType: string;
  level: string;
  closureMethod: string;
  status: IssueStatus;
  closureNote: string;
  createdBy: string;
  closedBy: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateIssuePayload {
  roundId?: string;
  testItemId: string;
  sheetId?: string;
  sheetName?: string;
  checkId?: string;
  checkTitle?: string;
  targetDocument?: string;
  title: string;
  description?: string;
  images?: string[];
  defectType?: string;
  level?: string;
  closureMethod?: string;
}

export interface UpdateIssuePayload {
  title?: string;
  description?: string;
  level?: string;
  closureMethod?: string;
  status?: IssueStatus;
  closureNote?: string;
}
