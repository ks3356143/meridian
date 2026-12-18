import type {
  TestCaseRecord,
  TestItemDetail,
  TestItemsWorkspace,
} from "@/features/test-items/types";

// 稳定引用：detail 未就绪时 siblingCases 用同一空数组，避免切用例监听重挂（props 默认值 hoist）。
const EMPTY_CASES: TestCaseRecord[] = [];

/** 详情面板的选中派生：当前用例、所属测试项、关联需求与兄弟用例。 */
export function resolveTestItemsWorkbenchDetailSelection(options: {
  workspace: TestItemsWorkspace;
  detail: TestItemDetail | undefined;
  selectedCaseId: string;
  activeTypes: TestItemsWorkspace["types"];
}) {
  const { workspace, detail, selectedCaseId, activeTypes } = options;
  const selectedItem = detail?.item;
  // 用例详情（切片 5a）：用例数据取自工作台缓存，父测试项从用例反查。
  const activeCase = selectedCaseId
    ? (workspace.cases.find((record) => record.id === selectedCaseId) ?? null)
    : null;
  const activeCaseItem = activeCase
    ? (workspace.items.find((item) => item.id === activeCase.testItemId) ?? null)
    : null;
  // 追踪关系继承所属测试项：详情可能还是上一项的占位（keepPreviousData），只认 ID 对得上的那次；静态项按测试项口径不显示该行。
  const detailMatchesCaseItem = Boolean(
    detail && activeCaseItem && detail.item.id === activeCaseItem.id,
  );
  const caseRequirements =
    detailMatchesCaseItem &&
    activeCaseItem &&
    !activeTypes.find((type) => type.code === activeCaseItem.typeCode)?.isStatic
      ? (detail?.requirements ?? null)
      : null;
  // 详情占位数据期间不把上一项的用例列表交给切用例快捷键。
  const siblingCases = detailMatchesCaseItem ? (detail?.cases ?? EMPTY_CASES) : EMPTY_CASES;
  const folderName = selectedItem?.folderId
    ? (workspace.folders.find((folder) => folder.id === selectedItem.folderId)?.name ?? "")
    : "";

  return { selectedItem, activeCase, activeCaseItem, caseRequirements, siblingCases, folderName };
}
