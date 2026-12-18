import {
  useCallback,
  useDeferredValue,
  memo,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { TreeApi } from "react-arborist";
import { gsap, useGSAP } from "@/lib/gsap";
import styles from "./requirements-tree.module.css";
import type { RequirementRecord, RequirementSource } from "@/features/requirements/types";
import { RequirementShortcutsDialog } from "./requirement-shortcuts-dialog";
import { useRequirementCreatedSignal } from "./use-requirement-created-signal";
import { useRequirementHistory } from "./use-requirement-history";
import { useRequirementSearch } from "./use-requirement-search";
import { useRequirementTreeShortcuts } from "./use-requirement-tree-shortcuts";
import { RequirementTreeBatchBar } from "./requirements-tree-batch";
import { ConfirmedTree } from "./requirements-tree-confirmed";
import { RequirementTreeSearchPanel } from "./requirements-tree-search";
import { RequirementTreeToolbarActions } from "./requirements-tree-toolbar-actions";
import {
  buildConfirmedTree,
  isRequirementIdentifierPending,
  type ConfirmedRequirementNode,
  type RequirementCompletenessFilter,
  type RequirementCreatedSignal,
} from "./requirements-tree-types";

export type { RequirementCreatedSignal } from "./requirements-tree-types";

function RequirementsTreeImpl({
  projectId,
  sources,
  requirements,
  selectedId,
  createdSignal,
  batchMode,
  selectedIds,
  onSelect,
  onCreate,
  onCopy,
  onDelete,
  onToggleBatchMode,
  onToggleRequirement,
  onToggleSource,
  onOpenBulkUpdate,
  onOpenBulkDelete,
  onOpenBulkCreateTestItems,
  onClearSelection,
  onRegisterExitAnimation,
  naturalHeight,
  toolbarTabs,
}: {
  projectId: string;
  sources: RequirementSource[];
  requirements: RequirementRecord[];
  selectedId: string;
  createdSignal?: RequirementCreatedSignal | null;
  batchMode: boolean;
  selectedIds: string[];
  onSelect: (requirement: RequirementRecord) => void;
  onCreate: () => void;
  onCopy: (requirement: RequirementRecord) => void;
  onDelete: (requirement: RequirementRecord) => void;
  onToggleBatchMode: () => void;
  onToggleRequirement: (id: string, checked: boolean) => void;
  onToggleSource: (sourceId: string, checked: boolean, requirementIds?: string[]) => void;
  onOpenBulkUpdate: () => void;
  onOpenBulkDelete: () => void;
  onOpenBulkCreateTestItems: () => void;
  onClearSelection: () => void;
  onRegisterExitAnimation: (requestExit: (id: string) => Promise<void>) => void;
  naturalHeight: boolean;
  toolbarTabs: ReactNode;
}) {
  const treeRef = useRef<TreeApi<ConfirmedRequirementNode>>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [completenessFilter, setCompletenessFilter] =
    useState<RequirementCompletenessFilter>("all");
  const [searchState, setSearchState] = useState({
    committed: false,
    index: 0,
    query: "",
  });
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const shellRef = useRef<HTMLElement>(null);
  const selectedCount = selectedIds.length;

  const officialRequirements = useMemo(() => {
    const grouped = new Map<string, RequirementRecord[]>();
    for (const requirement of requirements) {
      if (requirement.status !== "official") continue;
      const sourceRequirements = grouped.get(requirement.sourceVersionId);
      if (sourceRequirements) sourceRequirements.push(requirement);
      else grouped.set(requirement.sourceVersionId, [requirement]);
    }
    return sources.flatMap((source) => grouped.get(source.id) ?? []);
  }, [requirements, sources]);
  const officialRequirementsById = useMemo(
    () => new Map(officialRequirements.map((requirement) => [requirement.id, requirement])),
    [officialRequirements],
  );

  const visibleRequirements = useMemo(() => {
    if (completenessFilter === "missing-description") {
      return officialRequirements.filter((requirement) => !requirement.hasDescription);
    }
    if (completenessFilter === "pending-identifier") {
      return officialRequirements.filter(isRequirementIdentifierPending);
    }
    return officialRequirements;
  }, [completenessFilter, officialRequirements]);
  const visibleRequirementsById = useMemo(
    () => new Map(visibleRequirements.map((requirement) => [requirement.id, requirement])),
    [visibleRequirements],
  );
  const completenessCounts = useMemo(() => {
    let missingDescription = 0;
    let pendingIdentifier = 0;
    for (const requirement of officialRequirements) {
      if (!requirement.hasDescription) missingDescription++;
      if (isRequirementIdentifierPending(requirement)) pendingIdentifier++;
    }
    return {
      all: officialRequirements.length,
      "missing-description": missingDescription,
      "pending-identifier": pendingIdentifier,
    };
  }, [officialRequirements]);
  const nodes = useMemo(() => {
    const visibleSourceIDs = new Set(
      visibleRequirements.map((requirement) => requirement.sourceVersionId),
    );
    return buildConfirmedTree(
      sources,
      visibleRequirements,
      completenessFilter !== "all",
      visibleSourceIDs,
    );
  }, [completenessFilter, sources, visibleRequirements]);
  const structureSignature = nodes
    .flatMap((source) => source.children.map((requirement) => requirement.key))
    .join("|");
  const deferredSearchQuery = useDeferredValue(searchState.query);
  const rawSearch = useRequirementSearch(projectId, deferredSearchQuery);
  const search = useMemo(() => {
    const hits = rawSearch.hits.filter((hit) => visibleRequirementsById.has(hit.id));
    return {
      ...rawSearch,
      hits,
      hitsById: new Map(hits.map((hit) => [hit.id, hit])),
    };
  }, [rawSearch, visibleRequirementsById]);
  const boundedSearchIndex = Math.min(Math.max(searchState.index, 0), search.hits.length - 1);
  const activeSearchHit = search.hits[boundedSearchIndex];
  const activeSearchId = activeSearchHit?.id ?? "";
  const history = useRequirementHistory(selectedId, visibleRequirementsById);
  const highlightedCreatedId = useRequirementCreatedSignal({
    createdSignal,
    officialRequirementsById,
    visibleRequirementsById,
    setCompletenessFilter,
    treeRef,
  });
  const updateSearchQuery = (query: string) => {
    setSearchState({ committed: false, index: 0, query });
  };
  const updateCompletenessFilter = (filter: RequirementCompletenessFilter) => {
    if (selectedIds.length) onClearSelection();
    setCompletenessFilter(filter);
    setSearchState((previous) => ({ ...previous, index: 0 }));
  };

  const scrollToRequirement = useCallback((requirementId: string) => {
    const nodeId = `requirement:${requirementId}`;
    const tree = treeRef.current;
    if (!tree) return;

    tree.openParents(nodeId);
    window.requestAnimationFrame(() => {
      void tree.scrollTo(nodeId, "center");
    });
  }, []);

  const goToSearchResult = useCallback(
    (direction: -1 | 1) => {
      if (!search.hits.length) return;

      let nextIndex = boundedSearchIndex;
      let nextCommitted = searchState.committed;
      if (!searchState.committed) {
        nextIndex = direction === 1 ? 0 : search.hits.length - 1;
        nextCommitted = true;
      } else {
        nextIndex = (boundedSearchIndex + direction + search.hits.length) % search.hits.length;
      }

      const hit = search.hits[nextIndex];
      const requirement = visibleRequirementsById.get(hit.id);
      if (!requirement) return;
      setSearchState({
        committed: nextCommitted,
        index: nextIndex,
        query: searchState.query,
      });
      onSelect(requirement);
      scrollToRequirement(hit.id);
    },
    [
      boundedSearchIndex,
      onSelect,
      scrollToRequirement,
      search.hits,
      searchState,
      setSearchState,
      visibleRequirementsById,
    ],
  );

  const goToHistory = useCallback(
    (direction: -1 | 1) => {
      const requirement = history.moveTo(direction);
      if (!requirement) return;

      onSelect(requirement);
      scrollToRequirement(requirement.id);

      if (!searchState.query) return;
      const hitIndex = search.hits.findIndex((hit) => hit.id === requirement.id);
      if (hitIndex >= 0) {
        setSearchState({
          committed: true,
          index: hitIndex,
          query: searchState.query,
        });
      }
    },
    [history, onSelect, scrollToRequirement, search.hits, searchState, setSearchState],
  );

  useRequirementTreeShortcuts({ searchInputRef, goToSearchResult, goToHistory });

  useGSAP(
    () => {
      if (!batchMode || !shellRef.current) return;

      const bar = shellRef.current.querySelector<HTMLElement>(`.${styles.batchBar}`);
      const actions = shellRef.current.querySelector<HTMLElement>(`.${styles.batchActions}`);
      const checks = shellRef.current.querySelectorAll<HTMLElement>(`.${styles.rowCheck}`);
      if (!bar) return;

      gsap.fromTo(
        bar,
        { autoAlpha: 0, y: 12 },
        { autoAlpha: 1, y: 0, duration: 0.26, ease: "power2.out", clearProps: "all" },
      );
      if (actions) {
        gsap.fromTo(
          actions,
          { autoAlpha: 0, y: 6 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.22,
            delay: 0.04,
            ease: "power2.out",
            clearProps: "all",
          },
        );
      }
      if (checks.length) {
        gsap.fromTo(
          checks,
          { autoAlpha: 0, scale: 0.86 },
          {
            autoAlpha: 1,
            scale: 1,
            duration: 0.18,
            stagger: 0.004,
            ease: "power2.out",
            clearProps: "all",
          },
        );
      }
    },
    { dependencies: [batchMode], scope: shellRef },
  );

  return (
    <aside
      ref={shellRef}
      className={styles.shell}
      data-batch={batchMode ? "true" : undefined}
      data-requirements-reveal
      aria-label="需求目录容器"
    >
      <div className={styles.tabs}>
        <div className={styles.toolbar}>
          {toolbarTabs}
          <RequirementTreeToolbarActions
            batchMode={batchMode}
            onToggleBatchMode={onToggleBatchMode}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            onCreate={onCreate}
          />
        </div>
        <RequirementTreeSearchPanel
          searchInputRef={searchInputRef}
          searchState={searchState}
          updateSearchQuery={updateSearchQuery}
          goToSearchResult={goToSearchResult}
          search={search}
          boundedSearchIndex={boundedSearchIndex}
          completenessFilter={completenessFilter}
          completenessCounts={completenessCounts}
          updateCompletenessFilter={updateCompletenessFilter}
          activeSearchHit={activeSearchHit}
          history={history}
          goToHistory={goToHistory}
        />
        <div className={styles.content}>
          <ConfirmedTree
            nodes={nodes}
            selectedId={selectedId}
            highlightedCreatedId={highlightedCreatedId}
            structureSignature={structureSignature}
            batchMode={batchMode}
            selectedIds={selectedIds}
            onSelect={onSelect}
            onCopy={onCopy}
            onDelete={onDelete}
            onToggleRequirement={onToggleRequirement}
            onToggleSource={onToggleSource}
            onRegisterExitAnimation={onRegisterExitAnimation}
            naturalHeight={naturalHeight}
            treeRef={treeRef}
            searchHitsById={search.hitsById}
            activeSearchId={activeSearchId}
            searchActive={Boolean(searchState.query.trim())}
          />
        </div>
      </div>
      {batchMode ? (
        <RequirementTreeBatchBar
          selectedCount={selectedCount}
          onOpenBulkCreateTestItems={onOpenBulkCreateTestItems}
          onOpenBulkUpdate={onOpenBulkUpdate}
          onOpenBulkDelete={onOpenBulkDelete}
          onClearSelection={onClearSelection}
        />
      ) : null}
      <RequirementShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </aside>
  );
}

export const RequirementsTree = memo(RequirementsTreeImpl);
