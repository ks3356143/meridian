import { QueryError, QueryLoading } from "@/components/shared/query-state";
import type {
  BatchAssignCasesPayload,
  UpdateCasePayload,
  UpdateSubItemPayload,
  UpdateTestItemPayload,
} from "@/features/test-items/api";
import type {
  TestCaseRecord,
  TestCaseSearchHit,
  TestItemDetail,
  TestItemRecord,
  TestItemsWorkspace,
} from "@/features/test-items/types";
import type { Project } from "../../../types";
import { TestCasePanel } from "./test-case-panel";
import { TestItemDetailPanel } from "./test-item-detail";
import styles from "./test-items-workbench.module.css";

type TestItemsWorkbenchDetailPaneProps = {
  projectId: string;
  platform: Project["platform"];
  members: Project["members"];
  workspace: TestItemsWorkspace;
  scopedItemCount: number;
  detail: TestItemDetail | undefined;
  detailPending: boolean;
  detailError: boolean;
  detailStale: boolean;
  onDetailRetry: () => void;
  activeTypes: TestItemsWorkspace["types"];
  activeCase: TestCaseRecord | null;
  activeCaseItem: TestItemRecord | null;
  caseRequirements: TestItemDetail["requirements"] | null;
  siblingCases: TestCaseRecord[];
  selectedId: string;
  selectedCaseId: string;
  stepFocus: { stepId: string; nonce: number } | null;
  folderName: string;
  onSelectCase: (caseId: string) => void;
  onBackToItem: () => void;
  onPatchCase: (payload: UpdateCasePayload) => Promise<unknown>;
  onCaseChanged: () => void;
  onPatch: (payload: UpdateTestItemPayload) => Promise<unknown>;
  onLink: (requirementId: string) => Promise<unknown>;
  onUnlink: (requirementId: string) => Promise<unknown>;
  onChangeType: () => void;
  onCreateSubItem: (name: string) => Promise<unknown>;
  onUpdateSubItem: (id: string, payload: UpdateSubItemPayload) => Promise<unknown>;
  onDeleteSubItem: (id: string) => Promise<unknown>;
  onDuplicateSubItem: (id: string) => Promise<unknown>;
  onMoveSubItem: (id: string, targetIndex: number) => Promise<unknown>;
  onCreateCase: (name: string) => Promise<unknown>;
  onRequestDelete: () => void;
  onDuplicateCase: (caseId: string) => void;
  onBatchAssign: (
    caseIds: string[],
    payload: Omit<BatchAssignCasesPayload, "caseIds">,
  ) => Promise<unknown>;
  onOpenSearchHit: (hit: TestCaseSearchHit) => void;
};

export function TestItemsWorkbenchDetailPane({
  projectId,
  platform,
  members,
  workspace,
  scopedItemCount,
  detail,
  detailPending,
  detailError,
  detailStale,
  onDetailRetry,
  activeTypes,
  activeCase,
  activeCaseItem,
  caseRequirements,
  siblingCases,
  selectedId,
  selectedCaseId,
  stepFocus,
  folderName,
  onSelectCase,
  onBackToItem,
  onPatchCase,
  onCaseChanged,
  onPatch,
  onLink,
  onUnlink,
  onChangeType,
  onCreateSubItem,
  onUpdateSubItem,
  onDeleteSubItem,
  onDuplicateSubItem,
  onMoveSubItem,
  onCreateCase,
  onRequestDelete,
  onDuplicateCase,
  onBatchAssign,
  onOpenSearchHit,
}: TestItemsWorkbenchDetailPaneProps) {
  return (
    <div className={styles.detailPane}>
      {activeCase && activeCaseItem ? (
        <div className={styles.detailAnimated}>
          {/* 切换用例重建面板：撤销栈与内部编辑态必须跟着实体清空。 */}
          <TestCasePanel
            key={activeCase.id}
            item={activeCaseItem}
            caseRecord={activeCase}
            requirements={caseRequirements}
            members={members}
            projectCode={projectId}
            siblingCases={siblingCases}
            onSelectSibling={onSelectCase}
            onBack={onBackToItem}
            onPatchCase={onPatchCase}
            onCaseChanged={onCaseChanged}
            focusStep={stepFocus}
          />
        </div>
      ) : workspace.allRounds ? (
        <div className={styles.detailEmpty}>
          <p className={styles.emptyTitle}>全部轮次为只读聚合</p>
          <p className={styles.emptyText}>点选左侧测试项或用例，进入它所属的轮次继续查看和编辑。</p>
        </div>
      ) : scopedItemCount === 0 ? (
        <div className={styles.detailEmpty}>
          <p className={styles.emptyTitle}>还没有测试项</p>
          <p className={styles.emptyText}>先新增测试项，再在这里填写字段。</p>
        </div>
      ) : selectedId === "" ? (
        <div className={styles.detailEmpty}>
          <p className={styles.emptyTitle}>选择测试项</p>
          <p className={styles.emptyText}>在测试项树中选择后查看并就地编辑字段。</p>
        </div>
      ) : detailPending ? (
        <QueryLoading label="正在加载测试项详情" rows={6} />
      ) : detailError || !detail ? (
        <QueryError
          title="测试项详情加载失败"
          description="无法读取该测试项的字段与用例。"
          onRetry={onDetailRetry}
        />
      ) : (
        // 占位数据（placeholderData）期间面板不可交互：避免把上一项的字段写到刚选中的测试项上。
        <div
          className={styles.detailAnimated}
          data-stale={detailStale ? "true" : undefined}
          aria-busy={detailStale || undefined}
        >
          <TestItemDetailPanel
            // 切项直接重建面板，筛选与勾选无需再在 effect 里重置。
            key={detail.item.id}
            detail={detail}
            type={activeTypes.find((type) => type.code === detail.item.typeCode)}
            round={workspace.round}
            folderName={folderName}
            platform={platform}
            projectId={projectId}
            members={members}
            onPatch={onPatch}
            onLink={onLink}
            onUnlink={onUnlink}
            onChangeType={onChangeType}
            onCreateSubItem={onCreateSubItem}
            onUpdateSubItem={onUpdateSubItem}
            onDeleteSubItem={onDeleteSubItem}
            onDuplicateSubItem={onDuplicateSubItem}
            onMoveSubItem={onMoveSubItem}
            onCreateCase={onCreateCase}
            onRequestDelete={onRequestDelete}
            activeCaseId={selectedCaseId}
            onSelectCase={onSelectCase}
            onDuplicateCase={onDuplicateCase}
            onBatchAssign={onBatchAssign}
            onOpenSearchHit={onOpenSearchHit}
          />
        </div>
      )}
    </div>
  );
}
