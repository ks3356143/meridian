package testitems

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
)

func TestReviewChecklistTemplatesSeedAndCRUD(t *testing.T) {
	service, _ := newTestService(t)
	ctx := context.Background()

	templates, err := service.ListReviewChecklistTemplates(ctx)
	if err != nil {
		t.Fatalf("读取审查单模板失败: %v", err)
	}
	if len(templates) != 3 {
		t.Fatalf("应内置 3 张可用模板，实际 %d", len(templates))
	}
	counts := map[string]int{}
	for _, template := range templates {
		counts[template.Code] = len(template.Items)
	}
	if counts["rc-2"] != 12 || counts["rc-3"] != 10 || counts["rc-4"] != 6 {
		t.Fatalf("模板检查项数量不正确: %+v", counts)
	}

	updated, err := service.UpdateReviewChecklistTemplate(ctx, templates[0].ID, ReviewChecklistTemplateInput{
		Name: "软件需求规格说明审查单（改）", Appendix: "附录A.2", DocumentType: "需求规格说明", DocumentVersion: "V1.0",
		Items: []ReviewChecklistItem{
			{Category: "规范性", Title: "文档标识正确", Basis: "GJB 438C §4.1", GoodPractice: "<p>示例</p>"},
			{Category: "完整性", Title: "签署完整", Basis: "GJB 438C §4.3"},
		},
	})
	if err != nil {
		t.Fatalf("保存模板失败: %v", err)
	}
	if updated.Name != "软件需求规格说明审查单（改）" || len(updated.Items) != 2 || updated.Items[1].Seq != 2 {
		t.Fatalf("模板保存结果不正确: %+v", updated)
	}

	created, err := service.CreateReviewChecklistTemplate(ctx, ReviewChecklistTemplateInput{
		Name: "自定义任务书审查单", DocumentType: "任务书",
		Items: []ReviewChecklistItem{{Category: "准确性", Title: "自定义检查项"}},
	})
	if err != nil {
		t.Fatalf("新建模板失败: %v", err)
	}
	if len(created.Items) != 1 || created.Code == "" {
		t.Fatalf("新建模板结果不正确: %+v", created)
	}

	if err := service.DeleteReviewChecklistTemplate(ctx, created.ID); err != nil {
		t.Fatalf("删除模板失败: %v", err)
	}
}

func TestDCWorkbenchDefaultsToPassAndPlatformDocuments(t *testing.T) {
	service, projectID := newTestService(t)
	ctx := context.Background()
	item, err := service.CreateTestItem(ctx, CreateTestItemInput{ProjectID: projectID, TypeCode: "DC", Name: "文档审查"})
	if err != nil {
		t.Fatalf("创建 DC 失败: %v", err)
	}
	workbench, err := service.GetStaticWorkbench(ctx, item.ID)
	if err != nil {
		t.Fatalf("读取 DC 工作台失败: %v", err)
	}
	for _, sheet := range workbench.State.ReviewSheets {
		for _, check := range sheet.Checks {
			if check.Result != "passed" {
				t.Fatalf("检查项默认应为通过: %s = %s", check.Title, check.Result)
			}
		}
	}
	for _, doc := range workbench.State.Documents {
		if doc.Name == "软件用户手册" || doc.Name == "固件保障手册" {
			t.Fatalf("CPU 平台不应默认带 %s", doc.Name)
		}
	}
	if len(workbench.State.Documents) != 12 {
		t.Fatalf("CPU 平台推荐文档应为 12 项，实际 %d", len(workbench.State.Documents))
	}
	if workbench.Catalog.ReviewSheets[0].Checks[0].GoodPractice == "" {
		t.Fatalf("模板应带推荐做法")
	}
}

func TestDCThirdPartyDefaultsToRequirementSpecDocument(t *testing.T) {
	service, projectID := newTestService(t)
	ctx := context.Background()
	if err := service.db.Exec(`UPDATE projects SET nature = '第三方测评' WHERE id = ?`, projectID).Error; err != nil {
		t.Fatalf("切换项目性质失败: %v", err)
	}
	item, err := service.CreateTestItem(ctx, CreateTestItemInput{ProjectID: projectID, TypeCode: "DC", Name: "文档审查"})
	if err != nil {
		t.Fatalf("创建 DC 失败: %v", err)
	}
	workbench, err := service.GetStaticWorkbench(ctx, item.ID)
	if err != nil {
		t.Fatalf("读取 DC 工作台失败: %v", err)
	}
	if len(workbench.State.Documents) != 1 || workbench.State.Documents[0].Name != "软件需求规格说明" {
		t.Fatalf("第三方测评默认应只带软件需求规格说明，实际 %+v", workbench.State.Documents)
	}
	if len(workbench.Catalog.RecommendedDocuments) != 1 {
		t.Fatalf("第三方测评推荐清单应只有 1 项，实际 %v", workbench.Catalog.RecommendedDocuments)
	}
	if len(workbench.Catalog.DocumentOptions) != 12 {
		t.Fatalf("添加文档字典仍应为 CPU 平台全量 12 项，实际 %d", len(workbench.Catalog.DocumentOptions))
	}
}

func TestDCRoundCopyInitializesThirdPartyDefaultDocuments(t *testing.T) {
	service, projectID := newTestService(t)
	ctx := context.Background()
	if err := service.db.Exec(`UPDATE projects SET nature = '第三方测评' WHERE id = ?`, projectID).Error; err != nil {
		t.Fatalf("切换项目性质失败: %v", err)
	}
	firstRound, err := service.EnsureRound(ctx, projectID)
	if err != nil {
		t.Fatalf("准备第 1 轮失败: %v", err)
	}
	if _, err := service.CreateTestItem(ctx, CreateTestItemInput{
		ProjectID: projectID, RoundID: firstRound.ID, TypeCode: "DC", Name: "文档审查",
	}); err != nil {
		t.Fatalf("创建 DC 失败: %v", err)
	}
	// 不打开第 1 轮工作台，让轮次复制走「来源工作台不存在」的默认初始化分支。
	result, err := service.CreateRoundCopy(ctx, CreateRoundCopyInput{
		ProjectID: projectID, SourceRoundID: firstRound.ID, Name: "第 2 轮",
	})
	if err != nil {
		t.Fatalf("复制轮次失败: %v", err)
	}
	var copiedItem TestItem
	if err := service.db.WithContext(ctx).
		Where("project_id = ? AND round_id = ? AND type_code = 'DC'", projectID, result.Round.ID).
		First(&copiedItem).Error; err != nil {
		t.Fatalf("查询复制后的 DC 测试项失败: %v", err)
	}
	workbench, err := service.GetStaticWorkbench(ctx, copiedItem.ID)
	if err != nil {
		t.Fatalf("读取复制后的工作台失败: %v", err)
	}
	if len(workbench.State.Documents) != 1 || workbench.State.Documents[0].Name != "软件需求规格说明" {
		t.Fatalf("轮次复制初始化应同样只带软件需求规格说明，实际 %+v", workbench.State.Documents)
	}
}

func TestDCCaseSummaryUsesDocumentListDescription(t *testing.T) {
	service, projectID := newTestService(t)
	ctx := context.Background()
	item, err := service.CreateTestItem(ctx, CreateTestItemInput{ProjectID: projectID, TypeCode: "DC", Name: "文档审查"})
	if err != nil {
		t.Fatalf("创建 DC 失败: %v", err)
	}
	var subItem SubItem
	if err := service.db.WithContext(ctx).Where("test_item_id = ?", item.ID).Order("seq asc").First(&subItem).Error; err != nil {
		t.Fatalf("查询 DC 默认子项失败: %v", err)
	}
	legacy := "历史手填子项描述"
	if _, err := service.UpdateSubItem(ctx, subItem.ID, UpdateSubItemInput{Description: &legacy}); err != nil {
		t.Fatalf("写入历史子项描述失败: %v", err)
	}
	desc := "本软件测试文档审查包括的内容如下：1）软件需求规格说明"
	if _, err := service.UpdateTestItem(ctx, item.ID, UpdateTestItemInput{Description: &desc}); err != nil {
		t.Fatalf("更新测试项描述失败: %v", err)
	}
	created, err := service.CreateCase(ctx, item.ID, "文档审查执行")
	if err != nil {
		t.Fatalf("创建 DC 用例失败: %v", err)
	}
	if created.Summary != desc {
		t.Fatalf("DC 用例综述应取受审文档清单生成的测试项描述，实际 %q", created.Summary)
	}
}

func TestDCImportPreviousFailedChecksAcrossRounds(t *testing.T) {
	service, projectID := newTestService(t)
	ctx := context.Background()
	firstRound, err := service.EnsureRound(ctx, projectID)
	if err != nil {
		t.Fatalf("准备第 1 轮失败: %v", err)
	}
	item, err := service.CreateTestItem(ctx, CreateTestItemInput{
		ProjectID: projectID, RoundID: firstRound.ID, TypeCode: "DC", Name: "文档审查",
	})
	if err != nil {
		t.Fatalf("创建 DC 失败: %v", err)
	}
	workbench, err := service.GetStaticWorkbench(ctx, item.ID)
	if err != nil {
		t.Fatalf("读取 DC 工作台失败: %v", err)
	}
	state := workbench.State
	state.ReviewSheets[0].Checks[0].Result = "failed"
	state.ReviewSheets[0].Checks[0].Notes = "缺少批准人签名"
	if _, err := service.SaveStaticWorkbench(ctx, item.ID, workbench.Version, state); err != nil {
		t.Fatalf("保存第 1 轮不通过项失败: %v", err)
	}

	copied, err := service.CreateRoundCopy(ctx, CreateRoundCopyInput{
		ProjectID: projectID, SourceRoundID: firstRound.ID, TestItemIDs: []string{}, ImportDcHistory: true,
	})
	if err != nil {
		t.Fatalf("创建第 2 轮失败: %v", err)
	}
	if copied.StaticItemCount != 1 {
		t.Fatalf("第 2 轮应自动带入 1 个静态项，实际 %+v", copied)
	}
	roundItems := listRoundItemsForTest(t, service, projectID, copied.Round.ID)
	var secondItem TestItem
	for _, candidate := range roundItems {
		if candidate.TypeCode == "DC" {
			secondItem = candidate
		}
	}
	if secondItem.ID == "" {
		t.Fatalf("第 2 轮缺少 DC 测试项")
	}
	secondWorkbench, err := service.GetStaticWorkbench(ctx, secondItem.ID)
	if err != nil {
		t.Fatalf("读取第 2 轮工作台失败: %v", err)
	}
	carried := secondWorkbench.State.ReviewSheets[0].Checks[0]
	if !carried.CarriedFromPrevious || carried.Result != "passed" || carried.PreviousNote != "缺少批准人签名" {
		t.Fatalf("上轮不通过项应作为历史记录带入且默认通过: %+v", carried)
	}
	if secondWorkbench.State.ReviewSheets[0].Checks[1].Result != "passed" {
		t.Fatalf("未失败项应默认通过: %+v", secondWorkbench.State.ReviewSheets[0].Checks[1])
	}

	imported, err := service.ImportPreviousRoundFailedChecks(ctx, secondItem.ID)
	if err != nil {
		t.Fatalf("导入上轮不通过项失败: %v", err)
	}
	if imported.Version != secondWorkbench.Version {
		t.Fatalf("重复导入不应改动数据: version %d -> %d", secondWorkbench.Version, imported.Version)
	}
	cases, err := service.ListCases(ctx, secondItem.ID)
	if err != nil || len(cases) != 1 {
		t.Fatalf("第 2 轮 DC 应保留壳用例: %v / %v", cases, err)
	}
	if cases[0].Name != "文档审查执行（复审）" {
		t.Fatalf("复审用例名称不正确: %s", cases[0].Name)
	}
	if cases[0].Summary != "前一轮文档问题全部解决" {
		t.Fatalf("复审用例记录不正确: %s", cases[0].Summary)
	}
}

func TestDCCopyWithoutImportKeepsDefaults(t *testing.T) {
	service, projectID := newTestService(t)
	ctx := context.Background()
	firstRound, err := service.EnsureRound(ctx, projectID)
	if err != nil {
		t.Fatalf("准备第 1 轮失败: %v", err)
	}
	item, err := service.CreateTestItem(ctx, CreateTestItemInput{
		ProjectID: projectID, RoundID: firstRound.ID, TypeCode: "DC", Name: "文档审查",
	})
	if err != nil {
		t.Fatalf("创建 DC 失败: %v", err)
	}
	workbench, err := service.GetStaticWorkbench(ctx, item.ID)
	if err != nil {
		t.Fatalf("读取 DC 工作台失败: %v", err)
	}
	state := workbench.State
	state.ReviewSheets[0].Checks[0].Result = "failed"
	state.ReviewSheets[0].Checks[0].Notes = "缺少批准人签名"
	if _, err := service.SaveStaticWorkbench(ctx, item.ID, workbench.Version, state); err != nil {
		t.Fatalf("保存第 1 轮不通过项失败: %v", err)
	}

	copied, err := service.CreateRoundCopy(ctx, CreateRoundCopyInput{
		ProjectID: projectID, SourceRoundID: firstRound.ID, TestItemIDs: []string{},
	})
	if err != nil {
		t.Fatalf("创建第 2 轮失败: %v", err)
	}
	var secondItem TestItem
	for _, candidate := range listRoundItemsForTest(t, service, projectID, copied.Round.ID) {
		if candidate.TypeCode == "DC" {
			secondItem = candidate
		}
	}
	secondWorkbench, err := service.GetStaticWorkbench(ctx, secondItem.ID)
	if err != nil {
		t.Fatalf("读取第 2 轮工作台失败: %v", err)
	}
	for _, sheet := range secondWorkbench.State.ReviewSheets {
		for _, check := range sheet.Checks {
			if check.Result != "passed" || check.CarriedFromPrevious || check.PreviousNote != "" {
				t.Fatalf("未勾选导入时不应带入历史: %+v", check)
			}
		}
	}
	cases, _ := service.ListCases(ctx, secondItem.ID)
	if len(cases) != 1 || cases[0].Summary != "" {
		t.Fatalf("未勾选导入时不应写复审记录: %+v", cases)
	}
}

func TestIssueCreateCloseAndReopen(t *testing.T) {
	service, projectID := newTestService(t)
	ctx := context.Background()
	item, err := service.CreateTestItem(ctx, CreateTestItemInput{ProjectID: projectID, TypeCode: "DC", Name: "文档审查"})
	if err != nil {
		t.Fatalf("创建 DC 失败: %v", err)
	}
	issue, err := service.CreateIssue(ctx, CreateIssueInput{
		ProjectID: projectID, TestItemID: item.ID, SheetID: "sheet-1", SheetName: "文档齐套性",
		CheckID: "check-1", CheckTitle: "文档标识正确", Title: "文档标识缺失",
		Description: "缺少密级标识", Images: []string{"asset-1", " asset-2 ", ""}, CreatedBy: "user-1",
	})
	if err != nil {
		t.Fatalf("立单失败: %v", err)
	}
	if issue.Status != "open" || issue.DefectType != "文档问题" || issue.Level != "一般" || issue.RoundNumber != 1 {
		t.Fatalf("立单默认值不正确: %+v", issue)
	}
	if len(issue.Images) != 2 || issue.Images[0] != "asset-1" || issue.Images[1] != "asset-2" {
		t.Fatalf("立单截图应去掉空 id 并去空格: %+v", issue.Images)
	}
	tooMany := make([]string, maxIssueImages+1)
	for index := range tooMany {
		tooMany[index] = strings.Repeat("x", index+1)
	}
	if _, err := service.CreateIssue(ctx, CreateIssueInput{
		ProjectID: projectID, TestItemID: item.ID, CheckID: "check-2", Title: "截图超限",
		Images: tooMany, CreatedBy: "user-1",
	}); !errors.Is(err, ErrIssueInvalid) {
		t.Fatalf("截图超过 %d 张应被拒绝，实际 %v", maxIssueImages, err)
	}
	if _, err := service.CreateIssue(ctx, CreateIssueInput{
		ProjectID: projectID, TestItemID: item.ID, CheckID: "check-1", Title: "重复立单", CreatedBy: "user-1",
	}); !errors.Is(err, ErrIssueAlreadyOpen) {
		t.Fatalf("同一检查项重复立单应被拒绝，实际 %v", err)
	}

	closedNote := "已修订文档"
	closed, err := service.UpdateIssue(ctx, issue.ID, UpdateIssueInput{
		Status: ptrString("closed"), ClosureNote: &closedNote, UpdatedBy: "user-1",
	})
	if err != nil {
		t.Fatalf("关闭问题单失败: %v", err)
	}
	if closed.Status != "closed" || closed.ClosedAt == nil || closed.ClosureNote != closedNote {
		t.Fatalf("关闭结果不正确: %+v", closed)
	}

	reopened, err := service.UpdateIssue(ctx, issue.ID, UpdateIssueInput{Status: ptrString("open")})
	if err != nil {
		t.Fatalf("重新打开失败: %v", err)
	}
	if reopened.Status != "open" || reopened.ClosedAt != nil || reopened.ClosureNote != "" {
		t.Fatalf("重新打开结果不正确: %+v", reopened)
	}

	issues, err := service.ListIssues(ctx, projectID, "")
	if err != nil || len(issues) != 1 {
		t.Fatalf("问题单列表不正确: %+v / %v", issues, err)
	}
	if len(issues[0].Images) != 2 || issues[0].Images[1] != "asset-2" {
		t.Fatalf("问题单截图应随列表从库里读回: %+v", issues[0].Images)
	}
}

func TestDCDefaultSheetOnlyMatchesDefaultDocuments(t *testing.T) {
	designOnly := []StaticSheetTemplate{
		{Code: "rc-3", Name: "软件设计文档审查单", DocumentType: "详细设计", Checks: []StaticCheckTemplate{{Title: "设计检查项"}}},
	}
	thirdParty, err := defaultStaticState("DC", "CPU/非嵌", "第三方测评", designOnly)
	if err != nil {
		t.Fatalf("构造第三方默认状态失败: %v", err)
	}
	if len(thirdParty.ReviewSheets) != 0 {
		t.Fatalf("第三方测评只有需求规格说明时不应生成详细设计审查单: %+v", thirdParty.ReviewSheets)
	}
	full, err := defaultStaticState("DC", "CPU/非嵌", "鉴定测评", designOnly)
	if err != nil {
		t.Fatalf("构造平台全量默认状态失败: %v", err)
	}
	if len(full.ReviewSheets) != 1 || full.ReviewSheets[0].DocumentType != "详细设计" {
		t.Fatalf("平台全量清单下应回退到能匹配的详细设计审查单: %+v", full.ReviewSheets)
	}
	withSpec := append([]StaticSheetTemplate{{Code: "rc-2", Name: "软件需求规格说明审查单", DocumentType: "需求规格说明"}}, designOnly...)
	spec, err := defaultStaticState("DC", "CPU/非嵌", "第三方测评", withSpec)
	if err != nil {
		t.Fatalf("构造带需求规格模板的默认状态失败: %v", err)
	}
	if len(spec.ReviewSheets) != 1 || spec.ReviewSheets[0].DocumentType != "需求规格说明" {
		t.Fatalf("有需求规格模板时应优先用它: %+v", spec.ReviewSheets)
	}
}

func TestDocumentsForThirdPartyKeepsRequirementSpecAcrossPlatforms(t *testing.T) {
	for _, platform := range []string{"CPU/非嵌", "FPGA", "桌面"} {
		docs := documentsFor(platform, "第三方测评")
		if len(docs) != 1 || docs[0] != documentRequirementSpec {
			t.Fatalf("%s 平台第三方测评应只带软件需求规格说明，实际 %v", platform, docs)
		}
		if got, want := len(documentsFor(platform, "鉴定测评")), len(documentsForPlatform(platform)); got != want {
			t.Fatalf("%s 平台鉴定测评应保持平台全量 %d 项，实际 %d", platform, want, got)
		}
	}
}

func TestNonDCWorkbenchReturnsEmptyRecommendedDocuments(t *testing.T) {
	service, projectID := newTestService(t)
	ctx := context.Background()
	item, err := service.CreateTestItem(ctx, CreateTestItemInput{ProjectID: projectID, TypeCode: "SA", Name: "静态分析"})
	if err != nil {
		t.Fatalf("创建 SA 失败: %v", err)
	}
	workbench, err := service.GetStaticWorkbench(ctx, item.ID)
	if err != nil {
		t.Fatalf("读取 SA 工作台失败: %v", err)
	}
	if workbench.Catalog.RecommendedDocuments == nil || len(workbench.Catalog.RecommendedDocuments) != 0 {
		t.Fatalf("非 DC 推荐清单应为空数组，实际 %#v", workbench.Catalog.RecommendedDocuments)
	}
	raw, err := json.Marshal(workbench.Catalog)
	if err != nil {
		t.Fatalf("序列化目录失败: %v", err)
	}
	if !strings.Contains(string(raw), `"recommendedDocuments":[]`) {
		t.Fatalf("非 DC 推荐清单应序列化为空数组: %s", raw)
	}
}

func ptrString(value string) *string { return &value }
