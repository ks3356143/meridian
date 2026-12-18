import type { ReactNode } from "react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import styles from "./test-items-workbench.module.css";

let treePanelLayout: Record<string, number> | undefined;

/** 测试项树 + 详情面板的宽屏双栏（可拖拽）与窄屏上下堆叠布局。 */
export function TestItemsWorkbenchBody({
  wideLayout,
  treePane,
  detailPane,
}: {
  wideLayout: boolean;
  treePane: ReactNode;
  detailPane: ReactNode;
}) {
  return wideLayout ? (
    <ResizablePanelGroup
      id="test-items-container-layout"
      defaultLayout={treePanelLayout}
      onLayoutChanged={(layout) => {
        treePanelLayout = layout;
      }}
      resizeTargetMinimumSize={{ coarse: 36, fine: 24 }}
    >
      <ResizablePanel
        id="test-items-tree-panel"
        className={styles.panelFrame}
        defaultSize={380}
        minSize="380px"
        maxSize="680px"
      >
        {treePane}
      </ResizablePanel>
      <ResizableHandle id="test-items-tree-handle" aria-label="调整测试项目录宽度" />
      <ResizablePanel id="test-items-right-panel" className={styles.panelFrame}>
        {detailPane}
      </ResizablePanel>
    </ResizablePanelGroup>
  ) : (
    <>
      {treePane}
      {detailPane}
    </>
  );
}
