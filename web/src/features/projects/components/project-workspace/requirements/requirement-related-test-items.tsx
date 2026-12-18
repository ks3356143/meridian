import type { RefObject } from "react";
import { Link2, Loader2, Plus, RefreshCw } from "lucide-react";
import { InlineLoading } from "@/components/shared/inline-loading";
import { Button } from "@/components/ui/button";
import type { TestItemRecord } from "@/features/test-items/types";
import styles from "./requirement-detail.module.css";

type RequirementRelatedTestItemsProps = {
  relatedRef: RefObject<HTMLElement | null>;
  setFabTrigger: (element: HTMLButtonElement | null) => void;
  canCreateTestItem: boolean;
  incomplete: boolean;
  dirty: boolean;
  bodyDirty: boolean;
  bodyBusy: boolean;
  creating: boolean;
  linkedPending: boolean;
  linkedError: boolean;
  linkedTestItems: TestItemRecord[];
  onCreate: () => void;
  onRetry: () => void;
};

export function RequirementRelatedTestItems({
  relatedRef,
  setFabTrigger,
  canCreateTestItem,
  incomplete,
  dirty,
  bodyDirty,
  bodyBusy,
  creating,
  linkedPending,
  linkedError,
  linkedTestItems,
  onCreate,
  onRetry,
}: RequirementRelatedTestItemsProps) {
  return (
    <section ref={relatedRef} className={styles.related}>
      <header>
        <div>
          <h4>
            <Link2 aria-hidden />
            关联测试项
          </h4>
          <p>从当前需求创建测试项，或查看已经关联的测试项。</p>
        </div>
        <div className={styles.relatedActions}>
          <Button
            ref={setFabTrigger}
            type="button"
            size="xs"
            disabled={!canCreateTestItem}
            aria-busy={creating || undefined}
            onClick={onCreate}
          >
            {creating ? (
              <Loader2 data-icon="inline-start" className={styles.buttonSpinner} aria-hidden />
            ) : (
              <Plus aria-hidden />
            )}
            {creating ? "创建中…" : "创建并关联测试项"}
          </Button>
        </div>
      </header>
      {!canCreateTestItem && !creating && !linkedPending && !linkedError ? (
        <p className={styles.relatedHint}>
          {incomplete
            ? "补全描述后才能创建测试项。"
            : dirty || bodyDirty
              ? "先保存需求修改，再创建测试项。"
              : bodyBusy
                ? "正在保存需求，请稍候。"
                : ""}
        </p>
      ) : null}
      {linkedPending ? (
        <InlineLoading className={styles.relatedLoading} label="正在读取关联测试项" />
      ) : linkedError ? (
        <div className={styles.relatedErrorRow}>
          <span>关联测试项读取失败</span>
          <Button type="button" size="xs" variant="outline" onClick={onRetry}>
            <RefreshCw aria-hidden />
            重试
          </Button>
        </div>
      ) : linkedTestItems.length === 0 ? (
        <p className={styles.relatedEmpty}>尚未关联测试项。</p>
      ) : (
        <ul className={styles.relatedList} aria-label="已关联测试项">
          {linkedTestItems.map((item) => (
            <li key={item.id} className={styles.relatedItem}>
              <span className={styles.relatedItemMain}>
                <span className={styles.relatedIdent}>{item.identifier}</span>
                <span className={styles.relatedName}>{item.name}</span>
              </span>
              <span className={styles.relatedType}>{item.typeCode}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
