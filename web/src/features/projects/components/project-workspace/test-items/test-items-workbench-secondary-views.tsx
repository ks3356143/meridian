import { EntranceFade } from "@/components/shared/entrance-fade";
import type { StepAnnotationRow } from "@/features/test-items/types";
import { AnnotationsView } from "./annotations-view";
import { TraceabilityView } from "./traceability-view";
import { TypeCoverageView } from "./type-coverage-view";
import type { TestItemsView } from "./test-items-view";
import styles from "./test-items-workbench.module.css";

type TestItemsWorkbenchSecondaryViewProps = {
  view: Exclude<TestItemsView, "tree">;
  projectId: string;
  roundId: string;
  onOpenType: (typeCode: string) => void;
  onOpenTarget: (targetRoundId: string, itemId: string, caseId?: string) => void;
  onOpenRequirement: (requirementId: string) => void;
  onOpenStep: (row: StepAnnotationRow) => void;
};

/** 测试项页的非树视图内容（类型覆盖 / 追溯矩阵 / 标注总览）；外壳与顶栏留在 TestItemsWorkbench，切视图时 Tabs 不重建、指示器动效保留。 */
export function TestItemsWorkbenchSecondaryView({
  view,
  projectId,
  roundId,
  onOpenType,
  onOpenTarget,
  onOpenRequirement,
  onOpenStep,
}: TestItemsWorkbenchSecondaryViewProps) {
  return (
    <EntranceFade
      asChild
      key={view}
      initialOpacity={0.82}
      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
    >
      <div className={styles.viewBody}>
        {view === "coverage" ? (
          <TypeCoverageView projectCode={projectId} roundId={roundId} onOpenType={onOpenType} />
        ) : view === "trace" ? (
          <TraceabilityView projectCode={projectId} roundId={roundId} onOpenTarget={onOpenTarget} />
        ) : (
          <AnnotationsView
            projectCode={projectId}
            roundId={roundId}
            onOpenRequirement={onOpenRequirement}
            onOpenStep={onOpenStep}
          />
        )}
      </div>
    </EntranceFade>
  );
}
