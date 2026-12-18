import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  CopyPlus,
  History,
  Link2,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Fade } from "@animate-ui/react/primitives/effects/fade";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { RequirementRecord, RequirementSource } from "@/features/requirements/types";
import type { TestItemRecord } from "@/features/test-items/types";
import { requirementSourceLabel, type RequirementDraft } from "./requirement-form";
import styles from "./requirement-detail.module.css";

type RequirementDetailHeaderProps = {
  requirement: RequirementRecord;
  source?: RequirementSource;
  draft: RequirementDraft;
  status: "saved" | "editing" | "saving" | "error";
  incomplete: boolean;
  identifierPending: boolean;
  kindLabel?: string;
  secondaryKindLabels: string[];
  lastModifiedAt: Date | null;
  lastModifiedLabel: string;
  linkedTestItems: TestItemRecord[];
  dirty: boolean;
  onCopy: (requirement: RequirementRecord, draft: RequirementDraft) => void;
  onDelete: (requirement: RequirementRecord, hasUnsavedChanges: boolean) => void;
  onScrollToRelated: () => void;
};

export function RequirementDetailHeader({
  requirement,
  source,
  draft,
  status,
  incomplete,
  identifierPending,
  kindLabel,
  secondaryKindLabels,
  lastModifiedAt,
  lastModifiedLabel,
  linkedTestItems,
  dirty,
  onCopy,
  onDelete,
  onScrollToRelated,
}: RequirementDetailHeaderProps) {
  return (
    <header className={styles.header}>
      <div className="min-w-0">
        <p className={styles.eyebrow}>
          {source ? `${requirementSourceLabel(source)}${source.version}` : "来源文档"}
        </p>
        <h3>
          §{draft.chapterNumber || requirement.chapterNumber} {draft.name || requirement.name}
        </h3>
        {lastModifiedAt && !Number.isNaN(lastModifiedAt.getTime()) ? (
          <p
            className={styles.auditHint}
            data-audit-action={requirement.lastModifiedAction === "create" ? "create" : "update"}
          >
            <History aria-hidden />
            <span>
              {lastModifiedLabel}：{requirement.lastModifiedByName || "系统"} ·{" "}
              {lastModifiedAt.toLocaleString("zh-CN")}
            </span>
          </p>
        ) : null}
      </div>
      <div className={styles.status}>
        <Badge variant="primary">已确认</Badge>
        {incomplete ? (
          <Badge variant="warning" className={styles.incompleteBadge}>
            <AlertTriangle aria-hidden />
            待补描述
          </Badge>
        ) : null}
        {identifierPending ? (
          <Badge variant="warning" className={styles.identifierBadge}>
            <Sparkles aria-hidden />
            待确认标识
          </Badge>
        ) : null}
        <Badge variant="outline">{kindLabel ?? "其他"}</Badge>
        {secondaryKindLabels.length ? (
          <Badge variant="outline">副类型：{secondaryKindLabels.join(" / ")}</Badge>
        ) : null}
        {linkedTestItems.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className={styles.relatedJump}
            onClick={onScrollToRelated}
          >
            <Link2 data-icon="inline-start" aria-hidden />
            关联测试项 {linkedTestItems.length}
          </Button>
        ) : null}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={styles.copyTrigger}
              aria-label="复制新增已确认需求"
              onClick={() => onCopy(requirement, draft)}
            >
              <CopyPlus data-icon="inline-start" aria-hidden />
              复制新增
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">复制新增已确认需求</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={styles.deleteTrigger}
              aria-label="删除已确认需求"
              onClick={() => onDelete(requirement, dirty)}
            >
              <Trash2 data-icon="inline-start" aria-hidden />
              删除
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">删除已确认需求</TooltipContent>
        </Tooltip>
        <span className={styles.statusChip} data-save-state={status} aria-live="polite">
          {status === "saving" ? (
            <>
              <Loader2 aria-hidden />
              保存中
            </>
          ) : status === "error" ? (
            "保存失败"
          ) : status === "editing" ? (
            <>
              <CloudUpload aria-hidden />
              待自动保存
            </>
          ) : (
            <>
              <Fade asChild transition={{ type: "spring", stiffness: 320, damping: 18 }}>
                <CheckCircle2 aria-hidden />
              </Fade>
              已自动保存
            </>
          )}
        </span>
      </div>
    </header>
  );
}
