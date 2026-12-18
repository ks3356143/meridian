import { lazy, Suspense, type RefObject } from "react";
import { Loader2 } from "lucide-react";
import { QueryLoading } from "@/components/shared/query-state";
import { Button } from "@/components/ui/button";
import { SectionTitle } from "@/components/ui/section-title";
import type { RequirementBlockNode } from "@/features/requirements/types";
import styles from "./requirement-detail.module.css";

const LazyRequirementBody = lazy(() =>
  import("./body/requirement-body").then((module) => ({ default: module.RequirementBody })),
);

type RequirementDetailBodyCardProps = {
  descriptionSentinelRef: RefObject<HTMLDivElement | null>;
  descriptionStuck: boolean;
  bodyRefreshVisible: boolean;
  bodyBusy: boolean;
  hasBody: boolean;
  bodyBaselineDoc: RequirementBlockNode;
  projectCode: string;
  onStartEditing: () => void;
};

export function RequirementDetailBodyCard({
  descriptionSentinelRef,
  descriptionStuck,
  bodyRefreshVisible,
  bodyBusy,
  hasBody,
  bodyBaselineDoc,
  projectCode,
  onStartEditing,
}: RequirementDetailBodyCardProps) {
  return (
    <section
      className={styles.descriptionCard}
      aria-busy={bodyRefreshVisible ? true : undefined}
      aria-label="测试项的需求描述"
    >
      <div ref={descriptionSentinelRef} className={styles.descriptionSentinel} aria-hidden />
      <header
        className={styles.descriptionHeader}
        data-stuck={descriptionStuck ? "true" : undefined}
      >
        <SectionTitle as="h4" className={styles.descriptionTitle}>
          测试项的需求描述
        </SectionTitle>
        <div className={styles.descriptionActions}>
          {bodyRefreshVisible ? (
            <span className={styles.descriptionRefresh} role="status" aria-live="polite">
              <Loader2 aria-hidden />
              正在刷新
            </span>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant={descriptionStuck ? "outline" : "default"}
            sheen
            disabled={bodyRefreshVisible || bodyBusy}
            onClick={onStartEditing}
          >
            编辑正文
          </Button>
        </div>
      </header>
      <div className={styles.descriptionBody} aria-busy={bodyRefreshVisible ? true : undefined}>
        {bodyRefreshVisible ? (
          <div className={styles.descriptionRefreshOverlay} role="status" aria-live="polite">
            <Loader2 aria-hidden />
            <span>正在刷新正文…</span>
          </div>
        ) : null}
        {hasBody ? (
          <Suspense
            fallback={
              <div className={styles.bodyLoading}>
                <QueryLoading label="正在加载正文" rows={4} />
              </div>
            }
          >
            <LazyRequirementBody doc={bodyBaselineDoc} projectCode={projectCode} virtualize />
          </Suspense>
        ) : (
          <div className={styles.emptyBody}>
            <p>暂无正文内容，点击“编辑正文”录入。</p>
          </div>
        )}
      </div>
    </section>
  );
}
