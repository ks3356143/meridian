import { useEffect, useRef, useState, type RefObject } from "react";
import type { TreeApi } from "react-arborist";
import type { RequirementRecord } from "@/features/requirements/types";
import type {
  ConfirmedRequirementNode,
  RequirementCompletenessFilter,
  RequirementCreatedSignal,
} from "./requirements-tree-types";

/**
 * 新建需求信号：不在当前完整度筛选内时回到“全部”口径（渲染期调整状态，避免在 effect 里同步 setState）；
 * 命中后高亮 1.8 秒，focusTree 为真时定位并聚焦树节点。
 */
export function useRequirementCreatedSignal(options: {
  createdSignal?: RequirementCreatedSignal | null;
  officialRequirementsById: Map<string, RequirementRecord>;
  visibleRequirementsById: Map<string, RequirementRecord>;
  setCompletenessFilter: (filter: RequirementCompletenessFilter) => void;
  treeRef: RefObject<TreeApi<ConfirmedRequirementNode> | null>;
}): string {
  const {
    createdSignal,
    officialRequirementsById,
    visibleRequirementsById,
    setCompletenessFilter,
    treeRef,
  } = options;
  const [expiredHighlightSignalKey, setExpiredHighlightSignalKey] = useState("");
  const [revealedCreatedSignalKey, setRevealedCreatedSignalKey] = useState("");
  const processedCreatedSignalRef = useRef("");

  const createdSignalKey = createdSignal ? `${createdSignal.nonce}:${createdSignal.id}` : "";
  if (createdSignal && createdSignalKey !== revealedCreatedSignalKey) {
    const createdRequirement = officialRequirementsById.get(createdSignal.id);
    if (createdRequirement && !visibleRequirementsById.has(createdRequirement.id)) {
      setRevealedCreatedSignalKey(createdSignalKey);
      setCompletenessFilter("all");
    }
  }
  const highlightedCreatedId =
    createdSignal &&
    createdSignalKey !== expiredHighlightSignalKey &&
    visibleRequirementsById.has(createdSignal.id)
      ? createdSignal.id
      : "";

  useEffect(() => {
    if (!createdSignal) return;

    const signalKey = `${createdSignal.nonce}:${createdSignal.id}`;
    if (processedCreatedSignalRef.current === signalKey) return;

    const requirement = officialRequirementsById.get(createdSignal.id);
    if (!requirement) return;
    // 不在当前筛选内时上面已把筛选切回“全部”，本轮先不高亮，等需求可见后再定位。
    if (!visibleRequirementsById.has(requirement.id)) return;

    processedCreatedSignalRef.current = signalKey;
    const highlightTimer = window.setTimeout(() => {
      setExpiredHighlightSignalKey(signalKey);
    }, 1800);

    if (!createdSignal.focusTree) return () => window.clearTimeout(highlightTimer);

    const nodeId = `requirement:${requirement.id}`;
    const tree = treeRef.current;
    if (!tree) return () => window.clearTimeout(highlightTimer);

    const focusTimer = window.setTimeout(() => {
      tree.openParents(nodeId);
      window.requestAnimationFrame(() => {
        void Promise.resolve(tree.scrollTo(nodeId, "center")).then(() => {
          tree.focus(nodeId, { scroll: false });
        });
      });
    }, 80);

    return () => {
      window.clearTimeout(highlightTimer);
      window.clearTimeout(focusTimer);
    };
  }, [createdSignal, officialRequirementsById, visibleRequirementsById, treeRef]);

  return highlightedCreatedId;
}
