import type { StaticReviewCheck } from "@/features/test-items/types";
import { hasRichContent } from "@/lib/rich-content";

export const RESULT_LABEL: Record<string, string> = {
  passed: "通过",
  failed: "不通过",
  na: "不适用",
  unreviewed: "未审",
};

export function nextResult(result: string): StaticReviewCheck["result"] {
  if (result === "failed") return "na";
  if (result === "na") return "passed";
  return "failed";
}

/**
 * 旧模板把类别标题也存成了检查项：有的标题与类别同名，有的类别写成上一组、
 * 标题是下一组的类别名。标题是任一类别的行都按伪检查项处理，界面不显示也不计入统计。
 */
export function visibleChecks(checks: StaticReviewCheck[]) {
  const categories = new Set(
    checks.map((check) => check.category.trim()).filter((category) => category !== ""),
  );
  return checks.filter((check) => {
    const title = check.title.trim();
    if (title === "") return true;
    return !(title === check.category.trim() || categories.has(title));
  });
}

/** 标题只是要求的缩写（与要求相同或以省略号截断）时取要求全文。 */
export function checkFullText(check: { title: string; requirement?: string }) {
  const requirement = check.requirement ?? "";
  return requirement.startsWith(check.title.replace(/…+$/, "")) ? requirement : check.title;
}

/** 测试项描述里文档清单的固定抬头。 */
export const DC_DESCRIPTION_HEADING = "本软件测试文档审查包括的内容如下：";

/** 迁移 0024 给 DC 写入的默认测试项描述。 */
const DC_DEFAULT_DESCRIPTION =
  "依据测评大纲附录A中规定的文档审查要求，对被测软件交付的文档进行审查，验证文档的齐套性、规范性、准确性和一致性。";

/** 受审文档清单 → 测试项描述：清单里留下哪些文档就列哪些，编号可选。 */
export function buildDcDescription(
  documents: Array<{ name: string; code?: string; version: string }>,
) {
  if (documents.length === 0) return "";
  const lines = documents.map((doc, index) => {
    const name = doc.name.trim() || "未命名文档";
    const code = (doc.code ?? "").trim();
    const version = doc.version.trim();
    return `${index + 1}）${name}${code ? ` ${code}` : ""}${version ? `，${version}` : ""}`;
  });
  return [DC_DESCRIPTION_HEADING, ...lines].join("\n");
}

/** 测试项描述是否由清单接管：空、默认话术，或已按清单生成过。 */
export function isDcDescriptionManaged(description: string) {
  const text = description.trim();
  return text === "" || text === DC_DEFAULT_DESCRIPTION || text.startsWith(DC_DESCRIPTION_HEADING);
}

export function practiceTone(check: StaticReviewCheck) {
  const good = hasRichContent(check.goodPractice);
  const bad = hasRichContent(check.badPractice);
  if (good && bad) return "both";
  if (good) return "good";
  if (bad) return "bad";
  return "empty";
}

export function isCompletenessSheet(templateCode: string) {
  // 旧数据用 DC-KIT，新模板用 rc-1。
  return templateCode === "rc-1" || templateCode === "DC-KIT";
}

export function checkStats(checks: StaticReviewCheck[]) {
  const pass = checks.filter((check) => check.result === "passed").length;
  const fail = checks.filter((check) => check.result === "failed").length;
  const na = checks.filter((check) => check.result === "na").length;
  const total = checks.length;
  return {
    pass,
    fail,
    na,
    total,
    reviewed: pass + fail + na,
    rate: total ? Math.round((pass / total) * 100) : 0,
  };
}
