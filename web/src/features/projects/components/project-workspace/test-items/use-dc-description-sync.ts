import { useCallback, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { testItemsApi } from "@/features/test-items/api";
import type { StaticDocument, TestItemDetail } from "@/features/test-items/types";
import { buildDcDescription } from "./static-dc-model";

/**
 * 受审文档清单变更后，把测试项描述改写成 1）2）3）…。
 * 首次挂载不写：只是查看不该改数据。离开工作台时立即补写，不等防抖。
 */
export function useDcDescriptionSync(testItemId: string, documents: StaticDocument[]) {
  const queryClient = useQueryClient();
  const syncedKeyRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const latestRef = useRef({ testItemId, documents });

  useEffect(() => {
    latestRef.current = { testItemId, documents };
  }, [testItemId, documents]);

  const flush = useCallback(() => {
    const { testItemId: id, documents: docs } = latestRef.current;
    const description = buildDcDescription(docs);
    if (!description) return;
    const detailKey = ["test-items", "detail", id];
    const cached = queryClient.getQueryData<TestItemDetail>(detailKey);
    if (cached?.item.description === description) return;
    void testItemsApi
      .updateItem(id, { description })
      .then(() => queryClient.invalidateQueries({ queryKey: detailKey }))
      .catch(() => toast.error("按受审文档更新测试项描述失败"));
  }, [queryClient]);

  useEffect(() => {
    const key = JSON.stringify(
      documents.map((doc) => [doc.id, doc.name, doc.code ?? "", doc.version]),
    );
    if (syncedKeyRef.current === null || syncedKeyRef.current === key) {
      syncedKeyRef.current = key;
      return;
    }
    syncedKeyRef.current = key;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      flush();
    }, 900);
  }, [documents, flush]);

  useEffect(
    () => () => {
      if (timerRef.current === null) return;
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
      flush();
    },
    [flush],
  );
}
