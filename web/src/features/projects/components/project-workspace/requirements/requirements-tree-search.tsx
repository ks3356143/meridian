import type { RefObject } from "react";
import { ChevronDown, ChevronUp, HelpCircle, Redo2, Search, Undo2, X } from "lucide-react";
import { TruncatedText } from "@/components/shared/truncated-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { RequirementRecord } from "@/features/requirements/types";
import { requirementSearchFieldLabels, type RequirementSearchHit } from "./use-requirement-search";
import styles from "./requirements-tree.module.css";
import type { RequirementCompletenessFilter } from "./requirements-tree-types";

type RequirementTreeSearchPanelProps = {
  searchInputRef: RefObject<HTMLInputElement | null>;
  searchState: { committed: boolean; index: number; query: string };
  updateSearchQuery: (query: string) => void;
  goToSearchResult: (direction: -1 | 1) => void;
  search: {
    hits: RequirementSearchHit[];
    isSearching: boolean;
    error: unknown;
  };
  boundedSearchIndex: number;
  completenessFilter: RequirementCompletenessFilter;
  completenessCounts: { all: number; "missing-description": number; "pending-identifier": number };
  updateCompletenessFilter: (filter: RequirementCompletenessFilter) => void;
  activeSearchHit?: RequirementSearchHit;
  history: {
    previous: { index: number; requirement: RequirementRecord } | null;
    next: { index: number; requirement: RequirementRecord } | null;
  };
  goToHistory: (direction: -1 | 1) => void;
};

export function RequirementTreeSearchPanel({
  searchInputRef,
  searchState,
  updateSearchQuery,
  goToSearchResult,
  search,
  boundedSearchIndex,
  completenessFilter,
  completenessCounts,
  updateCompletenessFilter,
  activeSearchHit,
  history,
  goToHistory,
}: RequirementTreeSearchPanelProps) {
  return (
    <div className={styles.searchPanel}>
      <div className={styles.searchField}>
        <Search className={styles.searchGlyph} aria-hidden />
        <Input
          ref={searchInputRef}
          className={styles.searchInput}
          type="text"
          value={searchState.query}
          onChange={(event) => updateSearchQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              goToSearchResult(event.shiftKey ? -1 : 1);
            }
            if (event.key === "Escape") {
              event.preventDefault();
              updateSearchQuery("");
            }
          }}
          placeholder="搜索章节 / 名称 / 描述 / 标识 / 标签"
          aria-label="搜索需求"
        />
        <div className={styles.searchActions}>
          {searchState.query ? (
            <button
              type="button"
              className={styles.clearSearch}
              onClick={() => updateSearchQuery("")}
              aria-label="清空搜索"
            >
              <X aria-hidden />
            </button>
          ) : null}
          <span className={styles.searchCount} role="status" aria-live="polite">
            {searchState.query
              ? search.error
                ? "搜索失败"
                : search.isSearching && !search.hits.length
                  ? "搜索中…"
                  : `${search.hits.length ? boundedSearchIndex + 1 : 0}/${search.hits.length}`
              : ""}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={styles.searchNav}
            disabled={!searchState.query || !search.hits.length}
            onClick={() => goToSearchResult(-1)}
            aria-label="上一个搜索结果"
          >
            <ChevronUp aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={styles.searchNav}
            disabled={!searchState.query || !search.hits.length}
            onClick={() => goToSearchResult(1)}
            aria-label="下一个搜索结果"
          >
            <ChevronDown aria-hidden />
          </Button>
        </div>
      </div>
      <div className={styles.completenessFilters} role="group" aria-label="完整度筛选">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className={styles.completenessFilter}
          data-active={completenessFilter === "all" ? "true" : undefined}
          aria-pressed={completenessFilter === "all"}
          onClick={() => updateCompletenessFilter("all")}
        >
          全部
          <span className={styles.completenessCount}>{completenessCounts.all}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className={styles.completenessFilter}
          data-active={completenessFilter === "missing-description" ? "true" : undefined}
          aria-pressed={completenessFilter === "missing-description"}
          onClick={() => updateCompletenessFilter("missing-description")}
        >
          待补描述
          <span className={styles.completenessCount}>
            {completenessCounts["missing-description"]}
          </span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className={styles.completenessFilter}
          data-active={completenessFilter === "pending-identifier" ? "true" : undefined}
          aria-pressed={completenessFilter === "pending-identifier"}
          onClick={() => updateCompletenessFilter("pending-identifier")}
        >
          待确认标识
          <span className={styles.completenessCount}>
            {completenessCounts["pending-identifier"]}
          </span>
        </Button>
      </div>
      {searchState.query ? (
        <div className={styles.searchPreview}>
          {activeSearchHit ? (
            <>
              <span className={styles.searchPreviewLabel}>
                {activeSearchHit.fields
                  .map((field) => requirementSearchFieldLabels[field])
                  .join(" / ")}
              </span>
              <TruncatedText value={activeSearchHit.excerpt} />
            </>
          ) : search.error ? (
            <TruncatedText value="搜索失败，请重试" placeholder="搜索失败，请重试" />
          ) : search.isSearching ? (
            <TruncatedText value="搜索中…" placeholder="搜索中…" />
          ) : (
            <TruncatedText value="无匹配需求" placeholder="无匹配需求" />
          )}
        </div>
      ) : null}
      <div className={styles.historyRow}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="xs"
              className={styles.historyButton}
              disabled={!history.previous}
              onClick={() => goToHistory(-1)}
            >
              <Undo2 data-icon="inline-start" aria-hidden />
              上一条
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">
            {history.previous
              ? `回到上一条：${history.previous.requirement.chapterNumber} ${history.previous.requirement.name}`
              : "暂无上一条"}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="xs"
              className={styles.historyForward}
              disabled={!history.next}
              onClick={() => goToHistory(1)}
              aria-label="回到下一条最近查看需求"
            >
              <Redo2 data-icon="inline-start" aria-hidden />
              下一条
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">
            {history.next
              ? `回到下一条：${history.next.requirement.chapterNumber} ${history.next.requirement.name}`
              : "暂无下一条"}
          </TooltipContent>
        </Tooltip>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className={styles.helpTrigger}
              aria-label="搜索与定位快捷键说明"
            >
              <HelpCircle aria-hidden />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            side="right"
            sideOffset={6}
            collisionPadding={8}
            className={styles.helpPopover}
          >
            <span className={styles.helpTitle}>搜索与定位快捷键</span>
            <div className={styles.helpList}>
              <span className={styles.helpSection}>搜索结果</span>
              <div className={styles.helpRow}>
                <span className={styles.helpKeys}>
                  <kbd className={styles.helpKey}>Ctrl / Meta</kbd>
                  <kbd className={styles.helpKey}>K</kbd>
                </span>
                <span className={styles.helpDescription}>聚焦搜索</span>
              </div>
              <div className={styles.helpRow}>
                <span className={styles.helpKeys}>
                  <kbd className={styles.helpKey}>Enter</kbd>
                </span>
                <span className={styles.helpDescription}>下一个结果</span>
              </div>
              <div className={styles.helpRow}>
                <span className={styles.helpKeys}>
                  <kbd className={styles.helpKey}>Shift</kbd>
                  <kbd className={styles.helpKey}>Enter</kbd>
                </span>
                <span className={styles.helpDescription}>上一个结果</span>
              </div>
              <div className={styles.helpRow}>
                <span className={styles.helpKeys}>
                  <kbd className={styles.helpKey}>Esc</kbd>
                </span>
                <span className={styles.helpDescription}>清空搜索</span>
              </div>
              <div className={styles.helpRow}>
                <span className={styles.helpKeys}>
                  <kbd className={styles.helpKey}>Ctrl</kbd>
                  <kbd className={styles.helpKey}>Alt</kbd>
                  <kbd className={styles.helpKey}>←</kbd>
                </span>
                <span className={styles.helpDescription}>上一个结果</span>
              </div>
              <div className={styles.helpRow}>
                <span className={styles.helpKeys}>
                  <kbd className={styles.helpKey}>Ctrl</kbd>
                  <kbd className={styles.helpKey}>Alt</kbd>
                  <kbd className={styles.helpKey}>→</kbd>
                </span>
                <span className={styles.helpDescription}>下一个结果</span>
              </div>
              <span className={styles.helpSection}>最近访问</span>
              <p className={styles.helpNote}>“上一条 / 下一条”按钮只控制最近访问历史。</p>
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}
