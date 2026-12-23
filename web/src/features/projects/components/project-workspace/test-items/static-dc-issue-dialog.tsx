import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { issuesApi } from "@/features/test-items/api";
import { issueImageToken } from "@/features/test-items/issue-description";
import type { Issue, StaticReviewCheck, StaticReviewSheet } from "@/features/test-items/types";
import { checkFullText } from "./static-dc-model";
import { AssetThumb } from "./static-dc-table";
import dcStyles from "./static-dc.module.css";

export function IssueCreateDialog({
  open,
  projectCode,
  testItemId,
  sheet,
  check,
  onClose,
  onCreated,
}: {
  open: boolean;
  projectCode: string;
  testItemId: string;
  sheet: StaticReviewSheet;
  check: StaticReviewCheck;
  onClose: () => void;
  onCreated: (issue: Issue) => void;
}) {
  const [title, setTitle] = useState(checkFullText(check));
  const [description, setDescription] = useState(check.notes);
  const [level, setLevel] = useState("一般");
  const [submitting, setSubmitting] = useState(false);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const descriptionTouchedRef = useRef(false);
  const images = check.images ?? [];

  // 在光标处插入 [截图N] 占位符，并保证它独占一行；问题单里占位符会换成整行图片。
  const insertImageToken = (index: number) => {
    const el = descriptionRef.current;
    if (!el) return;
    const token = issueImageToken(index);
    const start = descriptionTouchedRef.current
      ? (el.selectionStart ?? description.length)
      : description.length;
    const end = descriptionTouchedRef.current ? (el.selectionEnd ?? start) : description.length;
    const before = description.slice(0, start);
    const after = description.slice(end);
    const prefix = before !== "" && !before.endsWith("\n") ? "\n" : "";
    const suffix = after.startsWith("\n") ? "" : "\n";
    setDescription(before + prefix + token + suffix + after);
    const caret = before.length + prefix.length + token.length + suffix.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(caret, caret);
    });
  };

  const submit = async () => {
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      const issue = await issuesApi.create(projectCode, {
        testItemId,
        sheetId: sheet.id,
        sheetName: sheet.name,
        checkId: check.id,
        checkTitle: check.title,
        targetDocument: sheet.targetDocumentName || sheet.name,
        title: title.trim(),
        description,
        images,
        defectType: "文档问题",
        level,
        closureMethod: "修改文档",
      });
      onCreated(issue);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "立单失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>立问题单</DialogTitle>
          <DialogDescription>
            来源：{sheet.name} · {checkFullText(check)}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <Field>
            <FieldLabel htmlFor="issue-title">问题标题</FieldLabel>
            <Input
              id="issue-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="issue-desc">问题描述</FieldLabel>
            <Textarea
              id="issue-desc"
              ref={descriptionRef}
              rows={4}
              value={description}
              onFocus={() => {
                descriptionTouchedRef.current = true;
              }}
              onChange={(event) => setDescription(event.target.value)}
            />
            {images.length > 0 ? (
              <>
                <div className={dcStyles.dcImageGrid}>
                  {images.map((assetId) => (
                    <AssetThumb key={assetId} projectCode={projectCode} assetId={assetId} />
                  ))}
                </div>
                <div className={dcStyles.dcInsertRow}>
                  <span>把光标放到要插图的位置，再点：</span>
                  {images.map((assetId, index) => (
                    <Button
                      key={assetId}
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => insertImageToken(index)}
                    >
                      插入截图{index + 1}
                    </Button>
                  ))}
                </div>
              </>
            ) : null}
          </Field>
          <Field>
            <FieldLabel>等级</FieldLabel>
            <Select value={level} onValueChange={setLevel}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["重大", "严重", "一般", "建议改进"].map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            取消
          </Button>
          <Button
            type="button"
            disabled={submitting || !title.trim()}
            onClick={() => void submit()}
          >
            {submitting ? "提交中…" : "创建立单"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
