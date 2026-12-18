import { Keyboard, ListChecks, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import styles from "./requirements-tree.module.css";

type RequirementTreeToolbarActionsProps = {
  batchMode: boolean;
  onToggleBatchMode: () => void;
  onOpenShortcuts: () => void;
  onCreate: () => void;
};

export function RequirementTreeToolbarActions({
  batchMode,
  onToggleBatchMode,
  onOpenShortcuts,
  onCreate,
}: RequirementTreeToolbarActionsProps) {
  return (
    <div className={styles.actions}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className={styles.shortcutTrigger}
            data-active={batchMode ? "true" : undefined}
            aria-label={batchMode ? "退出批量编辑" : "进入批量编辑"}
            aria-pressed={batchMode}
            onClick={onToggleBatchMode}
          >
            <ListChecks aria-hidden />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top">批量编辑需求</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className={styles.shortcutTrigger}
            aria-label="快捷键与功能说明"
            onClick={onOpenShortcuts}
          >
            <Keyboard aria-hidden />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" className={styles.shortcutTooltip}>
          快捷键与功能说明
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            size="sm"
            aria-label="新增确认需求"
            className={styles.addButton}
            onClick={onCreate}
          >
            <Plus data-icon="inline-start" aria-hidden />
            <span className={styles.addLabel}>新增确认需求</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top">新增确认需求</TooltipContent>
      </Tooltip>
    </div>
  );
}
