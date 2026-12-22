export type TestItemPriority = "高" | "中" | "低";
export type TestCaseStatus = "pending" | "passed" | "failed";

/** 静态测试：DC/SA/CR/CW 专属工作台。 */
export interface StaticDocument {
  id: string;
  name: string;
  /** 客户提供的文档编号，可选。 */
  code: string;
  version: string;
  category: string;
  seq: number;
}

export interface StaticCheckTemplate {
  category: string;
  title: string;
  requirement: string;
  basis: string;
  practice?: string;
  goodPractice?: string;
  badPractice?: string;
}

export interface StaticSheetTemplate {
  code: string;
  kind: string;
  name: string;
  appendix?: string;
  condition?: string;
  documentType?: string;
  documentVersion?: string;
  sortOrder?: number;
  language?: string;
  checks: StaticCheckTemplate[];
}

/** DC 使用 passed / failed / na；CR 仍沿用 unreviewed 三态。 */
export type StaticReviewResult = "unreviewed" | "passed" | "failed" | "na";

export interface StaticReviewCheck {
  id: string;
  seq: number;
  category: string;
  title: string;
  requirement: string;
  basis: string;
  practice?: string;
  goodPractice?: string;
  badPractice?: string;
  result: StaticReviewResult;
  notes: string;
  images?: string[];
  issueId?: string;
  carriedFromPrevious?: boolean;
  previousNote?: string;
  previousImages?: string[];
}

export interface StaticReviewSheet {
  id: string;
  templateCode: string;
  name: string;
  documentType?: string;
  targetDocumentName: string;
  targetDocumentVersion: string;
  checks: StaticReviewCheck[];
}

export interface StaticMetrics {
  softwareName: string;
  softwareVersion: string;
  softwareScale: number | null;
  codeLines: number | null;
  commentLines: number | null;
  blankLines: number | null;
  moduleCount: number | null;
  averageSize: number | null;
  averageFanout: number | null;
  averageComplexity: number | null;
  maxComplexity: number | null;
  highComplexityRatio: number | null;
  commentRatio: number | null;
}

export interface StaticRuleViolation {
  ruleCode: string;
  reason: string;
  location: string;
}

export interface StaticAnalysisCheck {
  id: string;
  form: "C3" | "C4";
  seq: number;
  requirement: string;
  hasIssue: boolean;
  problem: string;
  location: string;
  issueId: string;
}

export interface StaticReviewTarget {
  id: string;
  language: string;
  sheetCode: string;
  name: string;
  checks: StaticReviewCheck[];
}

export interface StaticCodeFile {
  id: string;
  name: string;
  lines: number | null;
}

export interface StaticState {
  documents: StaticDocument[];
  reviewSheets: StaticReviewSheet[];
  documentVersions?: Record<string, string>;
  metrics: StaticMetrics;
  metricConclusion: string;
  ruleViolations: StaticRuleViolation[];
  analysisChecks: StaticAnalysisCheck[];
  c3Conclusion: string;
  c4Conclusion: string;
  reviewTargets: StaticReviewTarget[];
  codeFiles: StaticCodeFile[];
}

export interface StaticRule {
  code: string;
  description: string;
}

export interface StaticRuleGroup {
  code: string;
  name: string;
  rules: StaticRule[];
}

export interface StaticAnalysisRequirement {
  seq: number;
  requirement: string;
}

export interface StaticCatalog {
  /** 按项目性质给出的推荐受审文档；缺项提示与「补齐推荐文档」用它。 */
  recommendedDocuments: string[];
  reviewSheets: StaticSheetTemplate[];
  ruleGroups: StaticRuleGroup[];
  analysisChecks: Record<"C3" | "C4", StaticAnalysisRequirement[]>;
}

export interface StaticWorkbench {
  testItemId: string;
  kind: "DC" | "SA" | "CR" | "CW";
  version: number;
  state: StaticState;
  catalog: StaticCatalog;
  updatedAt: string;
}

export interface ReviewChecklistItem {
  seq: number;
  category: string;
  title: string;
  requirement: string;
  basis: string;
  goodPractice: string;
  badPractice: string;
}

export interface ReviewChecklistTemplate {
  id: string;
  code: string;
  name: string;
  appendix: string;
  condition: string;
  documentType: string;
  documentVersion: string;
  sortOrder: number;
  items: ReviewChecklistItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ReviewChecklistTemplateInput {
  name: string;
  appendix: string;
  condition: string;
  documentType: string;
  documentVersion: string;
  items: ReviewChecklistItem[];
}
