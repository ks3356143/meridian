import { Fragment, useEffect, useRef, useState } from "react";
import { Info, X } from "lucide-react";
import { cn } from "cn";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { requestBlob } from "@/api/client";
import { ImagePreviewDialog } from "@/components/shared/image-preview-dialog";
import type { StaticReviewCheck, StaticReviewSheet } from "@/features/test-items/types";
import { checkFullText, practiceTone } from "./static-dc-model";
import { RESULT_LABEL, visibleChecks } from "./static-dc-model";
import styles from "./static-workbench.module.css";
import dcStyles from "./static-dc.module.css";

function useBlobUrl(blob: Blob | undefined) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) {
      setUrl("");
      return;
    }
    const objectURL = URL.createObjectURL(blob);
    setUrl(objectURL);
    return () => URL.revokeObjectURL(objectURL);
  }, [blob]);
  return url;
}

export function AssetThumb({
  projectCode,
  assetId,
  onRemove,
  className,
}: {
  projectCode: string;
  assetId: string;
  onRemove?: () => void;
  className?: string;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const assetQuery = useQuery({
    queryKey: ["dc-asset", projectCode, assetId],
    queryFn: ({ signal }) =>
      requestBlob(
        `/api/v1/projects/${encodeURIComponent(projectCode)}/assets/${encodeURIComponent(assetId)}?w=480`,
        signal,
      ),
    enabled: inView,
    staleTime: Infinity,
    gcTime: 10 * 60 * 1000,
    retry: false,
  });
  // 预览时才取原图（不带 w 后端返回原图），列表里只加载 480 宽的缩略图。
  const fullQuery = useQuery({
    queryKey: ["dc-asset-full", projectCode, assetId],
    queryFn: ({ signal }) =>
      requestBlob(
        `/api/v1/projects/${encodeURIComponent(projectCode)}/assets/${encodeURIComponent(assetId)}`,
        signal,
      ),
    enabled: open,
    staleTime: Infinity,
    gcTime: 10 * 60 * 1000,
    retry: false,
  });
  const url = useBlobUrl(assetQuery.data);
  const fullUrl = useBlobUrl(fullQuery.data);
  return (
    <div ref={frameRef} className={cn(dcStyles.dcImageItem, className)}>
      {url ? (
        <ImagePreviewDialog src={fullUrl || url} alt="审查截图" open={open} onOpenChange={setOpen}>
          <button type="button" className={dcStyles.dcImageTrigger} aria-label="预览截图">
            <img src={url} alt="审查截图" loading="lazy" decoding="async" />
          </button>
        </ImagePreviewDialog>
      ) : (
        <span>{assetQuery.isError ? "加载失败" : "加载中…"}</span>
      )}
      {onRemove ? (
        <button
          type="button"
          className={dcStyles.dcImageRemove}
          aria-label="删除截图"
          onClick={onRemove}
        >
          <X aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

function PracticeCell({ check }: { check: StaticReviewCheck }) {
  const tone = practiceTone(check);
  const glyph = tone === "both" ? <Info aria-hidden /> : tone === "good" ? "✓" : "✗";
  if (tone === "empty") {
    return (
      <button type="button" className={dcStyles.dcPracticeTrigger} data-tone={tone} disabled>
        —
      </button>
    );
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={dcStyles.dcPracticeTrigger}
          data-tone={tone}
          aria-label={`${check.title}：查看参考做法`}
        >
          {glyph}
        </button>
      </PopoverTrigger>
      <PopoverContent className={dcStyles.dcPracticePopover}>
        <div className={dcStyles.dcPracticeGrid}>
          {check.goodPractice?.trim() ? (
            <div className={dcStyles.dcPracticeCard} data-tone="good">
              <span>推荐做法</span>
              <div dangerouslySetInnerHTML={{ __html: check.goodPractice }} />
            </div>
          ) : null}
          {check.badPractice?.trim() ? (
            <div className={dcStyles.dcPracticeCard} data-tone="bad">
              <span>不推荐做法</span>
              <div dangerouslySetInnerHTML={{ __html: check.badPractice }} />
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function DcCheckTable({
  projectCode,
  sheet,
  onlyFails,
  onCycle,
  onNotesChange,
  onRemoveImage,
  onUpload,
  onCreateIssue,
}: {
  projectCode: string;
  sheet: StaticReviewSheet;
  onlyFails: boolean;
  onCycle: (check: StaticReviewCheck) => void;
  onNotesChange: (check: StaticReviewCheck, value: string) => void;
  onRemoveImage: (check: StaticReviewCheck, assetId: string) => void;
  onUpload: (check: StaticReviewCheck, files: FileList | File[] | null) => void;
  onCreateIssue: (check: StaticReviewCheck) => void;
}) {
  const visible = visibleChecks(sheet.checks);
  const checks = onlyFails ? visible.filter((check) => check.result === "failed") : visible;

  return (
    <div className={styles.tableWrap}>
      <table className={`${styles.reviewTable} ${dcStyles.dcTable}`}>
        <thead>
          <tr>
            <th>#</th>
            <th>类别</th>
            <th>检查项</th>
            <th>依据</th>
            <th>参考做法</th>
            <th>结果</th>
            <th>备注 / 立单</th>
          </tr>
        </thead>
        <tbody>
          {checks.map((check, index) => {
            const failed = check.result === "failed";
            const images = check.images ?? [];
            const fullText = checkFullText(check);
            return (
              <Fragment key={check.id}>
                <tr data-result={check.result} data-check-id={check.id}>
                  <td className={styles.seqCell}>
                    {index + 1}
                    {check.carriedFromPrevious ? (
                      <Popover>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className={dcStyles.dcCarryBadge}
                            title="上轮问题已解决，点击查看历史记录"
                          >
                            上轮已解决
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className={dcStyles.dcHistoryPopover} align="start">
                          <p className={dcStyles.dcPreviousNote}>
                            上轮记录：{check.previousNote || "（无文字记录）"}
                          </p>
                          {(check.previousImages ?? []).length ? (
                            <div className={dcStyles.dcImageGrid}>
                              {(check.previousImages ?? []).map((assetId) => (
                                <AssetThumb
                                  key={assetId}
                                  projectCode={projectCode}
                                  assetId={assetId}
                                />
                              ))}
                            </div>
                          ) : null}
                        </PopoverContent>
                      </Popover>
                    ) : null}
                  </td>
                  <td>
                    <span className={styles.categoryChip}>{check.category || "未分类"}</span>
                  </td>
                  <td>
                    <div className={styles.checkText}>
                      {fullText !== check.title ? (
                        <strong>{fullText}</strong>
                      ) : (
                        <>
                          <strong>{check.title}</strong>
                          {check.requirement && check.requirement !== check.title ? (
                            <span>{check.requirement}</span>
                          ) : null}
                        </>
                      )}
                    </div>
                  </td>
                  <td className={styles.basisCell}>{check.basis || "—"}</td>
                  <td>
                    <PracticeCell check={check} />
                  </td>
                  <td>
                    <button
                      type="button"
                      className={styles.resultButton}
                      data-result={check.result}
                      aria-label={`${fullText}：${RESULT_LABEL[check.result] || "通过"}，点击切换`}
                      onClick={() => onCycle(check)}
                    >
                      {RESULT_LABEL[check.result] || "通过"}
                    </button>
                  </td>
                  <td>
                    {failed ? (
                      <Button type="button" size="xs" onClick={() => onCreateIssue(check)}>
                        立问题单
                      </Button>
                    ) : (
                      <Input
                        value={check.notes}
                        className={styles.inlineInput}
                        placeholder="备注"
                        aria-label={`${fullText}备注`}
                        onChange={(event) => onNotesChange(check, event.target.value)}
                      />
                    )}
                  </td>
                </tr>
                {failed ? (
                  <tr className={dcStyles.dcFailRow}>
                    <td colSpan={7}>
                      <div className={dcStyles.dcFailPanel}>
                        {check.carriedFromPrevious && check.previousNote ? (
                          <p className={dcStyles.dcPreviousNote}>上轮问题：{check.previousNote}</p>
                        ) : null}
                        <Textarea
                          className={dcStyles.dcFailNotes}
                          value={check.notes}
                          minRows={3}
                          maxRows={10}
                          placeholder="错误描述（必填）：写清楚不符合点与位置；截图直接粘贴到这里"
                          aria-label={`${fullText}错误描述`}
                          onChange={(event) => onNotesChange(check, event.target.value)}
                          onPaste={(event) => {
                            const files = [...event.clipboardData.files].filter((file) =>
                              file.type.startsWith("image/"),
                            );
                            if (files.length === 0) return;
                            event.preventDefault();
                            onUpload(check, files);
                          }}
                        />
                        {images.length > 0 ? (
                          <div className={dcStyles.dcEvidenceRow}>
                            {images.map((assetId) => (
                              <div key={assetId} className={dcStyles.dcThumbSmall}>
                                <AssetThumb
                                  projectCode={projectCode}
                                  assetId={assetId}
                                  onRemove={() => onRemoveImage(check, assetId)}
                                />
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
