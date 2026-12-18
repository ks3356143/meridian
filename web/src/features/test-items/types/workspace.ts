import type {
  TestCaseRecord,
  TestItemFolder,
  TestItemRecord,
  TestItemType,
  TestSubItemRecord,
} from "./items";
import type { TestRoundRecord } from "./rounds";

export interface TestItemRequirementRef {
  id: string;
  chapterNumber: string;
  name: string;
  externalIdentifier: string;
  status: string;
  sourceName: string;
  sourceVersion: string;
}

export interface TestItemCounts {
  subItemCount: number;
  requirementCount: number;
  /** 操作步骤或通过准则为空的子项数：>0 视为"测试方法未完善"。 */
  incompleteSubItemCount: number;
  /** 静态工作台进度（DC/CR 已审 / 总数；CW 文件数）。 */
  staticReviewed?: number;
  staticTotal?: number;
  staticFailed?: number;
  staticFileCount?: number;
  /** 子项名称（树搜索按子项名匹配；无子项时为 null）。 */
  subItemNames?: string[] | null;
}

export interface TestItemsWorkspace {
  round: TestRoundRecord;
  allRounds: boolean;
  rounds: TestRoundRecord[];
  types: TestItemType[];
  folders: TestItemFolder[];
  items: TestItemRecord[];
  cases: TestCaseRecord[];
  counts: Record<string, TestItemCounts>;
}

export interface TestItemDetail {
  item: TestItemRecord;
  subItems: TestSubItemRecord[];
  requirements: TestItemRequirementRef[];
  cases: TestCaseRecord[];
}

/** 测试项内查找命中：case = 用例字段，step = 步骤字段。 */
export interface TestCaseSearchHit {
  kind: "case" | "step";
  caseId: string;
  caseIdentifier: string;
  caseName: string;
  field: string;
  snippet: string;
  stepId?: string;
  stepSeq?: number;
}
