import { useState } from "react";
import { AlertTriangle, FileCheck2, FileText, Plus, Trash2, X } from "lucide-react";
import { Fade } from "@animate-ui/react/primitives/effects/fade";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { TabsContent } from "@/components/ui/tabs";
import type { StaticState } from "@/features/test-items/types";
import { reviewDocumentTypeOfDocument, sheetDocumentType } from "./static-dc-model";
import { ConfirmAction } from "./static-shared";
import styles from "./static-workbench.module.css";
import dcStyles from "./static-dc.module.css";

export function DcDocsTab({
  state,
  missingDocs,
  addDocuments,
  update,
}: {
  state: StaticState;
  missingDocs: string[];
  addDocuments: (names: string[]) => void;
  update: (recipe: (draft: StaticState) => void) => void;
}) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const documents = state.documents;
  const selectedCount = documents.reduce(
    (count, doc) => count + (selectedIds.has(doc.id) ? 1 : 0),
    0,
  );
  const allSelected = documents.length > 0 && selectedCount === documents.length;
  const toggleAll = (checked: boolean | "indeterminate") =>
    setSelectedIds(checked === true ? new Set(documents.map((doc) => doc.id)) : new Set());
  const toggleOne = (id: string, checked: boolean | "indeterminate") =>
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked === true) next.add(id);
      else next.delete(id);
      return next;
    });
  const removeSelected = () => {
    const ids = [...selectedIds];
    if (guardDeletion(ids)) return;
    update((next) => {
      next.documents = next.documents.filter((doc) => !selectedIds.has(doc.id));
    });
    setSelectedIds(new Set());
  };
  // 清单强约束：删除后某类型不再有文档、且仍有审查单对应时才拦截；同类型还有别的文档时允许删（2026-12-22）。
  const guardDeletion = (docIds: string[]) => {
    const remainingTypes = new Set<string>(
      documents
        .filter((doc) => !docIds.includes(doc.id))
        .map((doc) => reviewDocumentTypeOfDocument(doc.name))
        .filter(Boolean),
    );
    const blocked = documents
      .filter((doc) => docIds.includes(doc.id))
      .flatMap((doc) => {
        const type = reviewDocumentTypeOfDocument(doc.name);
        if (!type || remainingTypes.has(type)) return [];
        const refs = state.reviewSheets.filter((sheet) => sheetDocumentType(sheet) === type);
        if (refs.length === 0) return [];
        return [
          `「${doc.name || "未命名文档"}」对应审查单「${refs.map((sheet) => sheet.name).join("、")}」`,
        ];
      });
    if (blocked.length === 0) return false;
    toast.error(`${blocked.join("；")}，请先删除对应审查单`);
    return true;
  };
  const batchDelete = (
    <ConfirmAction
      title="删除受审文档"
      description={`确认从清单中移除选中的 ${selectedCount} 项受审文档？`}
      confirmLabel="确认删除"
      onConfirm={removeSelected}
    >
      <Button
        type="button"
        size="xs"
        variant="outline"
        className={dcStyles.dcDocBatchDelete}
        disabled={selectedCount === 0}
      >
        <Trash2 aria-hidden />
        {selectedCount > 0 ? `删除所选 ${selectedCount} 项` : "删除所选"}
      </Button>
    </ConfirmAction>
  );

  return (
    <TabsContent value="docs" className={dcStyles.dcTabPanel}>
      {missingDocs.length > 0 ? (
        <Fade asChild initialOpacity={0.75}>
          <div className={dcStyles.dcBanner} data-tone="warn">
            <AlertTriangle aria-hidden />
            <span>当前平台推荐文档还差 {missingDocs.length} 项</span>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => addDocuments(missingDocs)}
            >
              补齐推荐文档
            </Button>
            {batchDelete}
          </div>
        </Fade>
      ) : (
        <Fade asChild initialOpacity={0.75}>
          <div className={dcStyles.dcBanner} data-tone="ok">
            <FileCheck2 aria-hidden />
            <span>受审文档清单已补齐。</span>
            {batchDelete}
          </div>
        </Fade>
      )}
      <div className={dcStyles.dcDocTableWrap}>
        <table className={dcStyles.dcDocTable}>
          <thead>
            <tr>
              <th>
                <Checkbox
                  checked={allSelected ? true : selectedCount > 0 ? "indeterminate" : false}
                  aria-label="全选受审文档"
                  disabled={documents.length === 0}
                  onCheckedChange={toggleAll}
                />
              </th>
              <th>#</th>
              <th>文档名称</th>
              <th>编号</th>
              <th>版本</th>
              <th>类别</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {documents.map((doc, index) => (
              <Fade
                key={doc.id}
                asChild
                delay={index * 24}
                initialOpacity={0}
                transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
              >
                <tr className={dcStyles.dcDocTableRow}>
                  <td>
                    <Checkbox
                      checked={selectedIds.has(doc.id)}
                      aria-label={`选择 ${doc.name || "未命名文档"}`}
                      onCheckedChange={(checked) => toggleOne(doc.id, checked)}
                    />
                  </td>
                  <td className={dcStyles.dcDocSeq}>{String(index + 1).padStart(2, "0")}</td>
                  <td>
                    <div className={dcStyles.dcDocName}>
                      <FileText aria-hidden />
                      <Input
                        value={doc.name}
                        aria-label="受审文档名称"
                        className={dcStyles.dcDocNameInput}
                        onChange={(event) =>
                          update((next) => {
                            const target = next.documents.find((item) => item.id === doc.id);
                            if (target) target.name = event.target.value;
                          })
                        }
                      />
                    </div>
                  </td>
                  <td>
                    <Input
                      value={doc.code ?? ""}
                      placeholder="编号"
                      aria-label="受审文档编号"
                      className={dcStyles.dcDocVersionInput}
                      onChange={(event) =>
                        update((next) => {
                          const target = next.documents.find((item) => item.id === doc.id);
                          if (target) target.code = event.target.value;
                        })
                      }
                    />
                  </td>
                  <td>
                    <Input
                      value={doc.version}
                      placeholder="版本"
                      aria-label="受审文档版本"
                      className={dcStyles.dcDocVersionInput}
                      onChange={(event) =>
                        update((next) => {
                          const target = next.documents.find((item) => item.id === doc.id);
                          if (target) target.version = event.target.value;
                        })
                      }
                    />
                  </td>
                  <td>
                    <span className={dcStyles.dcDocCategory}>{doc.category || "未分类"}</span>
                  </td>
                  <td>
                    <ConfirmAction
                      title="删除受审文档"
                      description={`确认从清单中移除“${doc.name || "未命名文档"}”？`}
                      onConfirm={() => {
                        if (guardDeletion([doc.id])) return;
                        update((next) => {
                          next.documents = next.documents.filter((item) => item.id !== doc.id);
                        });
                      }}
                    >
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label="删除受审文档"
                      >
                        <X aria-hidden />
                      </Button>
                    </ConfirmAction>
                  </td>
                </tr>
              </Fade>
            ))}
          </tbody>
        </table>
      </div>
      <div className={styles.inlineActions}>
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={() =>
            update((next) => {
              next.documents.push({
                id: crypto.randomUUID(),
                name: "自定义文档",
                code: "",
                version: "",
                category: "自定义",
                seq: next.documents.length + 1,
              });
            })
          }
        >
          <Plus aria-hidden />
          自定义文档
        </Button>
      </div>
    </TabsContent>
  );
}
