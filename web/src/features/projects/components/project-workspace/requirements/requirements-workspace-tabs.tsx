import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import styles from "./requirements-layout.module.css";

/** 需求工作台的两个视图页签（已确认需求 / 待确认需求），两棵树共用。 */
export function RequirementsWorkspaceTabs({ candidateCount }: { candidateCount: number }) {
  return (
    <TabsList variant="default" className={styles.workspaceTabsList} aria-label="需求工作台视图">
      <TabsTrigger value="confirmed" className={styles.workspaceTab}>
        已确认需求
      </TabsTrigger>
      <TabsTrigger
        value="candidate"
        className={styles.workspaceTab}
        aria-label={`待确认需求，自动解析有 ${candidateCount} 个需求未确认`}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <span className={styles.workspaceTabLabel}>
              待确认需求
              <span className={styles.candidateOrb} aria-hidden>
                {candidateCount}
              </span>
            </span>
          </TooltipTrigger>
          <TooltipContent side="bottom" hideWhenDetached>
            {candidateCount > 0
              ? `自动解析有 ${candidateCount} 个需求未确认`
              : "自动解析暂无待确认需求"}
          </TooltipContent>
        </Tooltip>
      </TabsTrigger>
    </TabsList>
  );
}
