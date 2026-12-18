import type { ReactNode, RefObject } from "react";
import { EntranceFade } from "@/components/shared/entrance-fade";
import type { StepAnnotationRow } from "@/features/test-items/types";
import { AnnotationsView } from "./annotations-view";
import { TraceabilityView } from "./traceability-view";
import { TypeCoverageView } from "./type-coverage-view";
import type { TestItemsView } from "./test-items-view";
import styles from "./test-items-workbench.module.css";

type TestItemsWorkbenchSecondaryViewProps = {
  view: TestItemsView;
  pageRef: RefObject<HTMLElement | null>;
  projectId: string;
  roundId: string;
  viewBar: ReactNode;
  onOpenType: (typeCode: string) => void;
  onOpenTarget: (targetRoundId: string, itemId: string, caseId?: string) => void;
  onOpenRequirement: (requirementId: string) => void;
  onOpenStep: (row: StepAnnotationRow) => void;
};

/** 测试项页的非树视图（类型覆盖 / 追溯矩阵 / 标注总览），与树视图共用顶栏。 */
export function TestItemsWorkbenchSecondaryView({
  view,
  pageRef,
  projectId,
  roundId,
  viewBar,
  onOpenType,
  onOpenTarget,
  onOpenRequirement,
  onOpenStep,
}: TestItemsWorkbenchSecondaryViewProps) {
  if (view === "coverage") {
    return (
      <section ref={pageRef} className={styles.workbench}>
        {viewBar}
        <EntranceFade
          asChild
          key={view}
          initialOpacity={0.82}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
        >
          <div className={styles.viewBody}>
            <TypeCoverageView projectCode={projectId} roundId={roundId} onOpenType={onOpenType} />
          </div>
        </EntranceFade>
      </section>
    );
  }

  if (view === "trace") {
    return (
      <section ref={pageRef} className={styles.workbench}>
        {viewBar}
        <EntranceFade
          asChild
          key={view}
          initialOpacity={0.82}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
        >
          <div className={styles.viewBody}>
            <TraceabilityView
              projectCode={projectId}
              roundId={roundId}
              onOpenTarget={onOpenTarget}
            />
          </div>
        </EntranceFade>
      </section>
    );
  }

  return (
    <section ref={pageRef} className={styles.workbench}>
      {viewBar}
      <EntranceFade
        asChild
        key={view}
        initialOpacity={0.82}
        transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
      >
        <div className={styles.viewBody}>
          <AnnotationsView
            projectCode={projectId}
            roundId={roundId}
            onOpenRequirement={onOpenRequirement}
            onOpenStep={onOpenStep}
          />
        </div>
      </EntranceFade>
    </section>
  );
}
