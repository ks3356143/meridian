import { useQuery } from "@tanstack/react-query";
import { cn } from "cn";
import { projectsApi } from "@/features/projects/api";
import { issuesApi } from "@/features/test-items/api";
import { parseIssueDescription } from "@/features/test-items/issue-description";
import type { Issue } from "@/features/test-items/types";
import { usersApi } from "@/features/users/api";
import { AssetThumb } from "./static-dc-table";
import dcStyles from "./static-dc.module.css";
import styles from "./issue-document.module.css";

const CATEGORIES = ["需求问题", "设计问题", "文档问题", "编码问题", "数据问题", "其他问题"];
const LEVELS = ["重大问题", "严重问题", "一般问题", "建议改进"];

function compactDate(value: string | null | undefined) {
  return value ? value.slice(0, 10).replaceAll("-", "") : "";
}

function CheckRow({
  options,
  checked,
}: {
  options: string[];
  checked: (option: string) => boolean;
}) {
  return (
    <div className={styles.options}>
      {options.map((option) => (
        <span
          key={option}
          className={styles.option}
          data-checked={checked(option) ? "true" : undefined}
        >
          {checked(option) ? "■" : "□"}
          {option}
        </span>
      ))}
    </div>
  );
}

/** 问题单的 Word 版式（对照《软件问题报告单》表格）：只读展示，暂无数据的栏位留空。 */
export function IssueDocument({ issue, projectId }: { issue: Issue; projectId: string }) {
  const projectQuery = useQuery({
    queryKey: ["projects", "detail", projectId],
    queryFn: () => projectsApi.detail(projectId),
  });
  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: async () => (await usersApi.list()).users,
  });
  // 问题标识按项目内创建顺序临时编号（问题单还没有存编号字段）。
  const allIssuesQuery = useQuery({
    queryKey: ["issues", projectId, "all"],
    queryFn: () => issuesApi.list(projectId, "all"),
  });
  const userName = (id: string | null | undefined) =>
    usersQuery.data?.find((user) => user.id === id)?.displayName ?? "";
  const sequence =
    (allIssuesQuery.data ?? [])
      .slice()
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
      .findIndex((item) => item.id === issue.id) + 1;
  const segments = parseIssueDescription(issue.description, issue.images ?? []);

  return (
    <div className={styles.scroll}>
      <article className={styles.page} aria-label="问题单">
        <h2 className={styles.title}>软件问题报告单{sequence > 0 ? sequence : ""}</h2>
        <table className={styles.table}>
          <colgroup>
            <col className={styles.colLabel} />
            <col className={styles.colSubLabel} />
            <col className={styles.colValueWide} />
            <col className={styles.colNarrow} />
            <col className={styles.colSubLabel} />
            <col className={styles.colValue} />
            <col className={styles.colValue} />
          </colgroup>
          <tbody>
            <tr>
              <th>软件名称</th>
              <td colSpan={2}>{projectQuery.data?.name ?? "—"}</td>
              <th colSpan={2}>软件标识/版本</th>
              <td colSpan={2}>—</td>
            </tr>
            <tr>
              <th>问题名称</th>
              <td colSpan={2}>{issue.title}</td>
              <th colSpan={2}>问题标识</th>
              <td colSpan={2}>{sequence > 0 ? `PT_${projectId}_${sequence}` : "—"}</td>
            </tr>
            <tr>
              <th>问题追踪</th>
              <td colSpan={6}>{issue.targetDocument || "—"}</td>
            </tr>
            <tr>
              <th rowSpan={2}>问题性质</th>
              <th>类别</th>
              <td colSpan={5}>
                <CheckRow
                  options={CATEGORIES}
                  checked={(option) =>
                    issue.defectType === option ||
                    (option === "编码问题" && issue.defectType === "程序问题")
                  }
                />
              </td>
            </tr>
            <tr>
              <th>级别</th>
              <td colSpan={5}>
                <CheckRow options={LEVELS} checked={(option) => option.startsWith(issue.level)} />
              </td>
            </tr>
            <tr>
              <th rowSpan={2}>问题描述及修改建议</th>
              <td colSpan={6}>
                {segments.length === 0
                  ? null
                  : segments.map((segment, index) =>
                      segment.type === "text" ? (
                        <p key={index} className={styles.paragraph}>
                          {segment.text}
                        </p>
                      ) : (
                        <AssetThumb
                          key={index}
                          className={cn(dcStyles.dcImageInline, styles.image)}
                          projectCode={projectId}
                          assetId={segment.assetId}
                        />
                      ),
                    )}
              </td>
            </tr>
            <tr>
              <th>测试人员</th>
              <td colSpan={2}>{userName(issue.createdBy)}</td>
              <th>日期</th>
              <td colSpan={2}>{compactDate(issue.createdAt)}</td>
            </tr>
            <tr>
              <th rowSpan={4}>研制方处理意见</th>
              <td colSpan={6}>原因分析：</td>
            </tr>
            <tr>
              <td colSpan={6}>影响域分析：</td>
            </tr>
            <tr>
              <td colSpan={6}>改正措施：</td>
            </tr>
            <tr>
              <th>开发人员</th>
              <td colSpan={2} aria-label="开发人员：待填" />
              <th>日期</th>
              <td colSpan={2} aria-label="日期：待填" />
            </tr>
            <tr>
              <th rowSpan={2}>回归验证结果</th>
              <td colSpan={6}>{issue.status === "closed" ? issue.closureNote : ""}</td>
            </tr>
            <tr>
              <th>测试人员</th>
              <td colSpan={2}>{userName(issue.closedBy)}</td>
              <th>日期</th>
              <td colSpan={2}>{compactDate(issue.closedAt)}</td>
            </tr>
            <tr>
              <th>会签</th>
              <td colSpan={6} className={styles.sign} aria-label="会签：待填" />
            </tr>
          </tbody>
        </table>
      </article>
    </div>
  );
}
