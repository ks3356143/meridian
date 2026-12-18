import { lazy, type ComponentProps, type ReactNode, type RefObject } from "react";
import { QueryLoading } from "@/components/shared/query-state";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import type {
  RequirementRecord,
  RequirementsWorkbenchSnapshot,
} from "@/features/requirements/types";
import styles from "./requirements-layout.module.css";
import {
  candidatePanelLayout,
  requirementsPanelLayout,
  saveCandidatePanelLayout,
  saveRequirementsPanelLayout,
} from "./requirements-layout-panel-layout";

const LazyRequirementsCandidateTree = lazy(() =>
  import("./requirements-candidate-tree").then((module) => ({
    default: module.RequirementsCandidateTree,
  })),
);
const LazyRequirementsCandidateWorkbench = lazy(() =>
  import("./requirements-candidate-workbench").then((module) => ({
    default: module.RequirementsCandidateWorkbench,
  })),
);

type CandidateWorkbenchProps = ComponentProps<typeof LazyRequirementsCandidateWorkbench>;

export function RequirementsConfirmedSurface({
  wideLayout,
  surfaceRef,
  tree,
  hero,
  detail,
}: {
  wideLayout: boolean;
  surfaceRef: RefObject<HTMLElement | null>;
  tree: ReactNode;
  hero: ReactNode;
  detail: ReactNode;
}) {
  return wideLayout ? (
    <section ref={surfaceRef} className={styles.workbench}>
      <ResizablePanelGroup
        id="requirements-container-layout"
        defaultLayout={requirementsPanelLayout}
        onLayoutChanged={saveRequirementsPanelLayout}
        resizeTargetMinimumSize={{ coarse: 36, fine: 24 }}
      >
        <ResizablePanel
          id="requirements-tree-panel"
          className={styles.panelFrame}
          defaultSize={380}
          minSize="411px"
          maxSize="680px"
        >
          {tree}
        </ResizablePanel>
        <ResizableHandle id="requirements-tree-handle" aria-label="调整需求目录宽度" />
        <ResizablePanel id="requirements-right-panel" className={styles.panelFrame}>
          <div className={styles.rightPane}>
            <div data-requirements-reveal>{hero}</div>
            {detail}
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </section>
  ) : (
    <section ref={surfaceRef} className={styles.workbench}>
      {tree}
      <div className={styles.rightPane}>
        <div data-requirements-reveal>{hero}</div>
        {detail}
      </div>
    </section>
  );
}

export function RequirementsCandidateSurface({
  wideLayout,
  projectId,
  sources,
  sections,
  requirements,
  toolbarTabs,
  candidateSelectedId,
  onSelect,
  excludedCount,
  onOpenRecycleBin,
  candidateTreeMounted,
  candidateWorkbenchMounted,
  parsePending,
  statusPending,
  updatePending,
  onParse,
  onConfirm,
  onExclude,
  cleanNamesPending,
  onCleanNames,
  onUpdate,
}: {
  wideLayout: boolean;
  projectId: string;
  sources: RequirementsWorkbenchSnapshot["sources"];
  sections: RequirementsWorkbenchSnapshot["sections"];
  requirements: RequirementRecord[];
  toolbarTabs: ReactNode;
  candidateSelectedId: string;
  onSelect: (requirement: RequirementRecord) => void;
  excludedCount: number;
  onOpenRecycleBin: () => void;
  candidateTreeMounted: boolean;
  candidateWorkbenchMounted: boolean;
  parsePending: boolean;
  statusPending: boolean;
  updatePending: boolean;
  onParse: CandidateWorkbenchProps["onParse"];
  onConfirm: CandidateWorkbenchProps["onConfirm"];
  onExclude: CandidateWorkbenchProps["onExclude"];
  cleanNamesPending: boolean;
  onCleanNames: CandidateWorkbenchProps["onCleanNames"];
  onUpdate: CandidateWorkbenchProps["onUpdate"];
}) {
  return wideLayout ? (
    <section className={styles.workbench}>
      <ResizablePanelGroup
        id="requirements-candidate-container-layout"
        defaultLayout={candidatePanelLayout}
        onLayoutChanged={saveCandidatePanelLayout}
        resizeTargetMinimumSize={{ coarse: 36, fine: 24 }}
      >
        <ResizablePanel
          id="requirements-candidate-tree-panel"
          className={styles.panelFrame}
          defaultSize={380}
          minSize="411px"
          maxSize="680px"
        >
          {candidateTreeMounted ? (
            <LazyRequirementsCandidateTree
              sources={sources}
              sections={sections}
              requirements={requirements}
              toolbarTabs={toolbarTabs}
              selectedId={candidateSelectedId}
              onSelect={onSelect}
              excludedCount={excludedCount}
              onOpenRecycleBin={onOpenRecycleBin}
              naturalHeight={false}
              initialHeight={180}
              progressiveHeight
            />
          ) : (
            <QueryLoading label="正在加载需求目录" rows={5} />
          )}
        </ResizablePanel>
        <ResizableHandle
          id="requirements-candidate-tree-handle"
          aria-label="调整待确认需求目录宽度"
        />
        <ResizablePanel
          id="requirements-candidate-right-panel"
          className={`${styles.panelFrame} ${styles.rightPanePad}`}
        >
          {candidateWorkbenchMounted ? (
            <LazyRequirementsCandidateWorkbench
              projectId={projectId}
              sources={sources}
              requirements={requirements}
              selectedId={candidateSelectedId}
              onSelect={onSelect}
              parsePending={parsePending}
              statusPending={statusPending}
              updatePending={updatePending}
              onParse={onParse}
              onConfirm={onConfirm}
              onExclude={onExclude}
              cleanNamesPending={cleanNamesPending}
              onCleanNames={onCleanNames}
              onUpdate={onUpdate}
            />
          ) : (
            <QueryLoading label="正在加载待确认需求" rows={6} />
          )}
        </ResizablePanel>
      </ResizablePanelGroup>
    </section>
  ) : (
    <section className={styles.workbench}>
      <LazyRequirementsCandidateTree
        sources={sources}
        sections={sections}
        requirements={requirements}
        toolbarTabs={toolbarTabs}
        selectedId={candidateSelectedId}
        onSelect={onSelect}
        excludedCount={excludedCount}
        onOpenRecycleBin={onOpenRecycleBin}
        naturalHeight
      />
      <LazyRequirementsCandidateWorkbench
        projectId={projectId}
        sources={sources}
        requirements={requirements}
        selectedId={candidateSelectedId}
        onSelect={onSelect}
        parsePending={parsePending}
        statusPending={statusPending}
        updatePending={updatePending}
        onParse={onParse}
        onConfirm={onConfirm}
        onExclude={onExclude}
        cleanNamesPending={cleanNamesPending}
        onCleanNames={onCleanNames}
        onUpdate={onUpdate}
      />
    </section>
  );
}
