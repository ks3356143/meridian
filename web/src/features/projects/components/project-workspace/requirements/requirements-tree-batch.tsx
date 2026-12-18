import { PencilLine, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import styles from "./requirements-tree.module.css";

type RequirementTreeBatchBarProps = {
  selectedCount: number;
  onOpenBulkCreateTestItems: () => void;
  onOpenBulkUpdate: () => void;
  onOpenBulkDelete: () => void;
  onClearSelection: () => void;
};

export function RequirementTreeBatchBar({
  selectedCount,
  onOpenBulkCreateTestItems,
  onOpenBulkUpdate,
  onOpenBulkDelete,
  onClearSelection,
}: RequirementTreeBatchBarProps) {
  return (
    <div className={styles.batchBar} role="status" aria-live="polite">
      <span className={styles.batchCount} aria-atomic="true">
        已选 {selectedCount} 项
      </span>
      <div className={styles.batchActions}>
        <Button
          type="button"
          size="xs"
          disabled={selectedCount === 0}
          onClick={onOpenBulkCreateTestItems}
          aria-label="为选中需求批量创建测试项"
        >
          <Sparkles data-icon="inline-start" aria-hidden />
          创建测试项
        </Button>
        <Button
          type="button"
          size="xs"
          disabled={selectedCount === 0}
          onClick={onOpenBulkUpdate}
          aria-label="批量修改选中需求"
        >
          <PencilLine data-icon="inline-start" aria-hidden />
          修改
        </Button>
        <Button
          type="button"
          size="xs"
          variant="destructive"
          disabled={selectedCount === 0}
          onClick={onOpenBulkDelete}
          aria-label="批量删除选中需求"
        >
          <Trash2 data-icon="inline-start" aria-hidden />
          删除
        </Button>
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={selectedCount === 0}
          onClick={onClearSelection}
          aria-label="清除批量选择"
        >
          <X data-icon="inline-start" aria-hidden />
          清除
        </Button>
      </div>
    </div>
  );
}
