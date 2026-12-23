import type { ReactNode } from "react";
import { motion, prefersReducedMotion } from "@/lib/motion";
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
import { IssueDocument } from "./issue-document";
import { useTestItemsIssues } from "./use-test-items-issues";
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

/**
 * 右侧面板按实体（测试项 / 用例）切换时的入场：强淡入 + 轻微缩放。
 * 只动 opacity / transform，小于 1 的缩放不产生滚动溢出，也不移动内部滚动容器；
 * 纯 0.55→1 的淡入在内容密集的详情页上几乎不可感知（2026-12-21 用户反馈），所以提高对比并加缩放。
 */
function PaneSwitch({
  className,
  stale,
  busy,
  children,
}: {
  className?: string;
  stale?: boolean;
  busy?: boolean;
  children: ReactNode;
}) {
  const reduced = prefersReducedMotion();
  return (
    <motion.div
      className={className}
      data-stale={stale ? "true" : undefined}
      aria-busy={busy || undefined}
      initial={reduced ? false : { opacity: 0.18, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={reduced ? { duration: 0 } : { duration: 0.26, ease: [0.23, 1, 0.32, 1] }}
    >
      {children}
    </motion.div>
  );
}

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
  const { activeIssue } = useTestItemsIssues(projectId, workspace);
  return (
    <div className={styles.detailPane}>
      {activeIssue ? (
        // 问题单节点：右侧按 Word《软件问题报告单》版式只读展示。
        <PaneSwitch key={activeIssue.id} className={styles.detailAnimated}>
          <IssueDocument issue={activeIssue} projectId={projectId} />
        </PaneSwitch>
      ) : activeCase && activeCaseItem ? (
        // 切实体整面板重挂：撤销栈与内部编辑态必须跟着用例清空，入场按页面级 Fade 口径淡入。
        <PaneSwitch key={activeCase.id} className={styles.detailAnimated}>
          <TestCasePanel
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
        </PaneSwitch>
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
        // 切项整面板重挂并播放入场；占位数据（placeholderData）期间面板不可交互：
        // 避免把上一项的字段写到刚选中的测试项上。
        <PaneSwitch
          key={detail.item.id}
          className={styles.detailAnimated}
          stale={detailStale}
          busy={detailStale}
        >
          <TestItemDetailPanel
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
        </PaneSwitch>
      )}
    </div>
  );
}
