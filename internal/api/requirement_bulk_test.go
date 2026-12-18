package api

import (
	"archive/zip"
	"bytes"
	"net/http"
	"strings"
	"testing"
)

func TestRequirementBulkPurgeDeleted(t *testing.T) {
	handler := newTestHandler(t)
	token := loginForProjectTest(t, handler)
	projectCode := createWorkObjectTestProject(t, handler, token)

	docx := buildRequirementTestDOCX(t)
	source := uploadWorkObjectTestFile(t, handler, token, projectCode,
		"BCD星指令生成与发控软件需求规格说明V1.01.docx", docx)
	postJSON(t, handler, token, http.MethodPost,
		"/api/v1/work-object-versions/"+source.ID+"/confirm", nil, http.StatusOK)

	first := postRequirement(t, handler, token, projectCode, requirementTestPayload{
		SourceVersionID: source.ID,
		Chapter:         "9.1.1",
		Name:            "批量删除一",
		Description:     "系统应支持批量彻底删除验证。",
		Kind:            "functional",
	}, http.StatusOK)
	second := postRequirement(t, handler, token, projectCode, requirementTestPayload{
		SourceVersionID: source.ID,
		Chapter:         "9.1.2",
		Name:            "批量删除二",
		Description:     "系统应支持删除全部验证。",
		Kind:            "functional",
	}, http.StatusOK)
	third := postRequirement(t, handler, token, projectCode, requirementTestPayload{
		SourceVersionID: source.ID,
		Chapter:         "9.1.3",
		Name:            "批量删除三",
		Description:     "系统应保留未选择的需求。",
		Kind:            "functional",
	}, http.StatusOK)
	deletedIDs := []string{first.ID, second.ID, third.ID}
	postJSON(t, handler, token, http.MethodPost,
		"/api/v1/projects/"+projectCode+"/requirements/status",
		map[string]any{
			"ids":    deletedIDs,
			"action": "exclude",
			"reason": "批量删除功能验证",
		}, http.StatusOK)

	parseResult := postJSONMap(t, handler, token, http.MethodPost,
		"/api/v1/projects/"+projectCode+"/requirements/parse",
		map[string]any{"sourceVersionId": source.ID}, http.StatusOK)
	if parseResult["candidateCount"].(float64) != 2 {
		t.Fatalf("应解析出候选需求用于验证删除范围: %+v", parseResult)
	}
	workbench := listRequirementsWorkbench(t, handler, token, projectCode)
	candidateIDs := make([]string, 0, 2)
	for _, requirement := range workbench.Requirements {
		if requirement.Status == "candidate" {
			candidateIDs = append(candidateIDs, requirement.ID)
		}
	}
	if len(candidateIDs) != 2 {
		t.Fatalf("候选需求数量错误: %+v", workbench.Requirements)
	}
	postJSON(t, handler, token, http.MethodPost,
		"/api/v1/projects/"+projectCode+"/requirements/status",
		map[string]any{
			"ids":    candidateIDs[:1],
			"action": "exclude",
			"reason": "候选排除记录不应被删除全部影响",
		}, http.StatusOK)

	bulkPurge := func(body map[string]any, expectedStatus int) map[string]any {
		t.Helper()
		return postJSONMap(t, handler, token, http.MethodPost,
			"/api/v1/projects/"+projectCode+"/requirements/purge", body, expectedStatus)
	}
	bulkPurge(map[string]any{
		"all":    true,
		"ids":    []string{first.ID},
		"reason": "参数不能同时指定",
	}, http.StatusBadRequest)
	bulkPurge(map[string]any{
		"ids":    []string{first.ID},
		"reason": "",
	}, http.StatusBadRequest)
	bulkPurge(map[string]any{
		"ids":    []string{first.ID, candidateIDs[0]},
		"reason": "候选排除记录不可彻底删除",
	}, http.StatusConflict)

	result := bulkPurge(map[string]any{
		"ids":    []string{first.ID, third.ID},
		"reason": "批量清理验证需求",
	}, http.StatusOK)
	if result["deletedCount"].(float64) != 2 {
		t.Fatalf("批量删除应删除 2 条已删除需求: %+v", result)
	}

	workbench = listRequirementsWorkbench(t, handler, token, projectCode)
	remainingIDs := make(map[string]requirementTestResponse)
	for _, requirement := range workbench.Requirements {
		remainingIDs[requirement.ID] = requirementTestResponse{
			ID:     requirement.ID,
			Status: requirement.Status,
		}
	}
	if _, exists := remainingIDs[first.ID]; exists {
		t.Fatalf("批量删除后第一条不应保留: %+v", workbench.Requirements)
	}
	if _, exists := remainingIDs[third.ID]; exists {
		t.Fatalf("批量删除后第三条不应保留: %+v", workbench.Requirements)
	}
	if remainingIDs[second.ID].Status != "excluded" {
		t.Fatalf("未选择需求应保留: %+v", workbench.Requirements)
	}
	if remainingIDs[candidateIDs[0]].Status != "excluded" {
		t.Fatalf("候选排除记录应保留: %+v", workbench.Requirements)
	}

	result = bulkPurge(map[string]any{
		"all":    true,
		"reason": "清理全部已删除确认需求",
	}, http.StatusOK)
	if result["deletedCount"].(float64) != 1 {
		t.Fatalf("删除全部应只处理 1 条可彻底删除需求: %+v", result)
	}
	workbench = listRequirementsWorkbench(t, handler, token, projectCode)
	for _, requirement := range workbench.Requirements {
		if requirement.ID == second.ID {
			t.Fatalf("删除全部后确认需求不应保留: %+v", requirement)
		}
		if requirement.ID == candidateIDs[0] && requirement.Status != "excluded" {
			t.Fatalf("删除全部不应影响候选排除记录: %+v", requirement)
		}
	}
	eventRecorder := postJSONRecorder(t, handler, token, http.MethodGet,
		"/api/v1/software-requirements/"+second.ID+"/events", nil)
	if eventRecorder.Code != http.StatusNotFound {
		t.Fatalf("删除全部后审计应不可访问，实际 %d，响应: %s",
			eventRecorder.Code, eventRecorder.Body.String())
	}
}

func TestRequirementBulkCleanNames(t *testing.T) {
	handler := newTestHandler(t)
	token := loginForProjectTest(t, handler)
	projectCode := createWorkObjectTestProject(t, handler, token)

	document := `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>3 功能需求</w:t></w:r></w:p>
    <w:p><w:r><w:t>3.1 [RQGN001-CMD-001] 指令参数管理</w:t></w:r></w:p>
    <w:p><w:r><w:t>系统应完成指令参数的配置与管理。</w:t></w:r></w:p>
    <w:p><w:r><w:t>3.2 [RQGN001-CMD-002] 指令发送管理</w:t></w:r></w:p>
    <w:p><w:r><w:t>系统须完成指令的组包与发送。</w:t></w:r></w:p>
    <w:p><w:r><w:t>3.3 性能需求</w:t></w:r></w:p>
    <w:p><w:r><w:t>处理延迟应不高于 200ms。</w:t></w:r></w:p>
  </w:body>
</w:document>`
	var buffer bytes.Buffer
	writer := zip.NewWriter(&buffer)
	file, err := writer.Create("word/document.xml")
	if err != nil {
		t.Fatalf("构造 DOCX 失败: %v", err)
	}
	if _, err := file.Write([]byte(document)); err != nil {
		t.Fatalf("写入 DOCX 内容失败: %v", err)
	}
	if err := writer.Close(); err != nil {
		t.Fatalf("关闭 DOCX 失败: %v", err)
	}

	source := uploadWorkObjectTestFile(t, handler, token, projectCode,
		"BCD星指令生成与发控软件需求规格说明V1.01.docx", buffer.String())
	postJSON(t, handler, token, http.MethodPost,
		"/api/v1/work-object-versions/"+source.ID+"/confirm", nil, http.StatusOK)
	postJSONMap(t, handler, token, http.MethodPost,
		"/api/v1/projects/"+projectCode+"/requirements/parse",
		map[string]any{"sourceVersionId": source.ID}, http.StatusOK)

	workbench := listRequirementsWorkbench(t, handler, token, projectCode)
	var cleanIDs []string
	cleanedBefore := make(map[string]struct {
		ExternalID string
		Chapter    string
	})
	for _, requirement := range workbench.Requirements {
		if requirement.Status != "candidate" || !strings.HasPrefix(requirement.Name, "[RQGN") {
			continue
		}
		cleanIDs = append(cleanIDs, requirement.ID)
		cleanedBefore[requirement.ID] = struct {
			ExternalID string
			Chapter    string
		}{ExternalID: requirement.ExternalIdentifier, Chapter: requirement.ChapterNumber}
	}
	if len(cleanIDs) != 2 {
		t.Fatalf("应找到 2 条带标识前缀的候选需求，实际 %d", len(cleanIDs))
	}

	result := postJSONMap(t, handler, token, http.MethodPost,
		"/api/v1/projects/"+projectCode+"/requirements/bulk-clean-names",
		map[string]any{"ids": cleanIDs}, http.StatusOK)
	if result["updatedCount"].(float64) != 2 {
		t.Fatalf("批量清理结果统计错误: %+v", result)
	}

	workbench = listRequirementsWorkbench(t, handler, token, projectCode)
	for _, requirement := range workbench.Requirements {
		before, ok := cleanedBefore[requirement.ID]
		if !ok {
			continue
		}
		if requirement.Status != "candidate" {
			t.Fatalf("清理后需求应保持候选状态: %+v", requirement)
		}
		if requirement.ExternalIdentifier != before.ExternalID {
			t.Fatalf("清理名称不应修改需求标识: %+v", requirement)
		}
		if requirement.ChapterNumber != before.Chapter {
			t.Fatalf("清理名称不应修改章节号: %+v", requirement)
		}
		switch requirement.ExternalIdentifier {
		case "RQGN001-CMD-001":
			if requirement.Name != "指令参数管理" {
				t.Fatalf("第一条需求名称清理错误: %+v", requirement)
			}
		case "RQGN001-CMD-002":
			if requirement.Name != "指令发送管理" {
				t.Fatalf("第二条需求名称清理错误: %+v", requirement)
			}
		default:
			t.Fatalf("意外的需求标识: %+v", requirement)
		}
		events := listRequirementEvents(t, handler, token, requirement.ID)
		if events[0].Action != "update" || !strings.Contains(events[0].Detail, "批量清理名称") {
			t.Fatalf("清理名称应写入审计: %+v", events[0])
		}
	}
}

func TestRequirementBulkUpdate(t *testing.T) {
	handler := newTestHandler(t)
	token := loginForProjectTest(t, handler)
	projectCode := createWorkObjectTestProject(t, handler, token)

	docx := buildRequirementTestDOCX(t)
	source := uploadWorkObjectTestFile(t, handler, token, projectCode,
		"BCD星指令生成与发控软件需求规格说明V1.01.docx", docx)
	postJSON(t, handler, token, http.MethodPost,
		"/api/v1/work-object-versions/"+source.ID+"/confirm", nil, http.StatusOK)

	first := postRequirement(t, handler, token, projectCode, requirementTestPayload{
		SourceVersionID: source.ID,
		Chapter:         "8.1.1",
		ExternalID:      "RQGN001",
		Name:            "BCD星指令参数管理",
		Description:     "系统应支持BCD星指令参数的配置与管理。",
		Kind:            "functional",
	}, http.StatusOK)
	second := postRequirement(t, handler, token, projectCode, requirementTestPayload{
		SourceVersionID: source.ID,
		Chapter:         "8.1.2",
		ExternalID:      "RQGN002",
		Name:            "BCD星遥测处理",
		Description:     "系统应完成BCD星遥测数据的采集与处理。",
		Kind:            "functional",
	}, http.StatusOK)
	if first.IdentifierAutoGenerated || second.IdentifierAutoGenerated {
		t.Fatalf("手工录入标识不应标记为待确认标识: %+v, %+v", first, second)
	}

	bulkUpdate := func(body map[string]any, expectedStatus int) map[string]any {
		t.Helper()
		return postJSONMap(t, handler, token, http.MethodPost,
			"/api/v1/projects/"+projectCode+"/requirements/bulk-update", body, expectedStatus)
	}

	result := bulkUpdate(map[string]any{
		"ids":         []string{first.ID, second.ID},
		"primaryKind": "interface",
		"replace": map[string]any{
			"find":              "BCD星",
			"replacement":       "A星",
			"applyToName":       true,
			"applyToIdentifier": false,
		},
	}, http.StatusOK)
	if result["updatedCount"].(float64) != 2 {
		t.Fatalf("批量修改应更新两条需求: %+v", result)
	}

	workbench := listRequirementsWorkbench(t, handler, token, projectCode)
	updatedFirst := requirementTestResponse{}
	updatedSecond := requirementTestResponse{}
	for _, requirement := range workbench.Requirements {
		switch requirement.ID {
		case first.ID:
			updatedFirst = requirementTestResponse{
				ID: requirement.ID, Name: requirement.Name,
				ExternalIdentifier: requirement.ExternalIdentifier,
				PrimaryKind:        requirement.PrimaryKind,
				SecondaryKinds:     requirement.SecondaryKinds,
			}
		case second.ID:
			updatedSecond = requirementTestResponse{
				ID: requirement.ID, Name: requirement.Name,
				PrimaryKind:    requirement.PrimaryKind,
				SecondaryKinds: requirement.SecondaryKinds,
			}
		}
	}
	if updatedFirst.Name != "A星指令参数管理" || updatedFirst.PrimaryKind != "interface" ||
		updatedFirst.ExternalIdentifier != "RQGN001" {
		t.Fatalf("第一条需求批量修改结果错误: %+v", updatedFirst)
	}
	if updatedSecond.Name != "A星遥测处理" || updatedSecond.PrimaryKind != "interface" {
		t.Fatalf("第二条需求批量修改结果错误: %+v", updatedSecond)
	}

	events := listRequirementEvents(t, handler, token, first.ID)
	if len(events) < 2 || events[0].Action != "update" ||
		!strings.Contains(events[0].Detail, "批量修改") ||
		!strings.Contains(events[0].Detail, "BCD星") || !strings.Contains(events[0].Detail, "A星") ||
		!strings.Contains(events[0].Detail, "功能") || !strings.Contains(events[0].Detail, "接口") {
		t.Fatalf("批量修改应写入包含变更明细的审计事件: %+v", events)
	}

	// 替换精确匹配大小写：小写查找词不命中，无变化应返回 400。
	bulkUpdate(map[string]any{
		"ids": []string{first.ID},
		"replace": map[string]any{
			"find":        "bcd星",
			"replacement": "X",
			"applyToName": true,
		},
	}, http.StatusBadRequest)

	// 替换后与同版本其他需求名称冲突应返回 409。
	bulkUpdate(map[string]any{
		"ids": []string{first.ID},
		"replace": map[string]any{
			"find":        "指令参数管理",
			"replacement": "遥测处理",
			"applyToName": true,
		},
	}, http.StatusConflict)

	// 跨来源版本允许同名需求，批量替换不得把不同版本的同值误判为冲突。
	taskBook := postJSONMap(t, handler, token, http.MethodPost,
		"/api/v1/projects/"+projectCode+"/work-objects/manual", map[string]string{
			"objectKind":  "task_book",
			"objectName":  "A星软件研制任务书",
			"version":     "1.00",
			"source":      "研制方",
			"receivedAt":  "2026-09-18",
			"receiveMode": "onsite",
		}, http.StatusOK)
	postJSON(t, handler, token, http.MethodPost,
		"/api/v1/work-object-versions/"+taskBook["id"].(string)+"/confirm", nil, http.StatusOK)
	crossSource := postRequirement(t, handler, token, projectCode, requirementTestPayload{
		SourceVersionID: taskBook["id"].(string),
		Chapter:         "3.1",
		ExternalID:      "RQGN001",
		Name:            "A星指令参数管理",
		Description:     "任务书来源的同名需求。",
		Kind:            "functional",
	}, http.StatusOK)
	crossResult := bulkUpdate(map[string]any{
		"ids": []string{first.ID, crossSource.ID},
		"replace": map[string]any{
			"find":        "A星",
			"replacement": "B星",
			"applyToName": true,
		},
	}, http.StatusOK)
	if crossResult["updatedCount"].(float64) != 2 {
		t.Fatalf("跨来源版本的同名需求应允许批量替换: %+v", crossResult)
	}

	// 批量设置副类型：去重保存后再次提交相同值应因无变化返回 400。
	bulkUpdate(map[string]any{
		"ids":            []string{second.ID},
		"secondaryKinds": []string{"performance", "performance"},
	}, http.StatusOK)
	bulkUpdate(map[string]any{
		"ids":            []string{second.ID},
		"secondaryKinds": []string{"performance"},
	}, http.StatusBadRequest)

	workbench = listRequirementsWorkbench(t, handler, token, projectCode)
	for _, requirement := range workbench.Requirements {
		if requirement.ID != second.ID {
			continue
		}
		if len(requirement.SecondaryKinds) != 1 || requirement.SecondaryKinds[0] != "performance" {
			t.Fatalf("副类型批量设置结果错误: %+v", requirement)
		}
	}

	// 查找词为空应返回 400。
	bulkUpdate(map[string]any{
		"ids": []string{first.ID},
		"replace": map[string]any{
			"find":        "  ",
			"applyToName": true,
		},
	}, http.StatusBadRequest)

	// 空集合应返回 400。
	bulkUpdate(map[string]any{"ids": []string{}}, http.StatusBadRequest)

	// 已删除需求不允许批量修改。
	postJSON(t, handler, token, http.MethodPost,
		"/api/v1/projects/"+projectCode+"/requirements/status",
		map[string]any{
			"ids":    []string{second.ID},
			"action": "exclude",
			"reason": "批量修改测试用",
		}, http.StatusOK)
	bulkUpdate(map[string]any{
		"ids":         []string{second.ID},
		"primaryKind": "performance",
	}, http.StatusConflict)

	// 批量删除复用状态迁移接口，应在一个事务中排除多条已确认需求并逐条写审计。
	deleteResult := postJSONMap(t, handler, token, http.MethodPost,
		"/api/v1/projects/"+projectCode+"/requirements/status", map[string]any{
			"ids":    []string{first.ID, crossSource.ID},
			"action": "exclude",
			"reason": "批量删除测试",
		}, http.StatusOK)
	if deleteResult["updatedCount"].(float64) != 2 {
		t.Fatalf("批量删除应排除两条确认需求: %+v", deleteResult)
	}
	workbench = listRequirementsWorkbench(t, handler, token, projectCode)
	for _, requirement := range workbench.Requirements {
		if requirement.ID != first.ID && requirement.ID != crossSource.ID {
			continue
		}
		if requirement.Status != "excluded" || requirement.DeletedFromStatus != "official" {
			t.Fatalf("批量删除后的需求状态错误: %+v", requirement)
		}
	}
	events = listRequirementEvents(t, handler, token, first.ID)
	if len(events) == 0 || events[0].Action != "exclude" ||
		events[0].FromStatus != "official" || events[0].ToStatus != "excluded" {
		t.Fatalf("批量删除应写入排除审计: %+v", events)
	}
}

type requirementContentTestResponse struct {
	ID             string `json:"id"`
	Description    string `json:"description"`
	HasDescription bool   `json:"hasDescription"`
	UpdatedAt      string `json:"updatedAt"`
}

type requirementSearchTestResponse struct {
	Items []struct {
		ID      string   `json:"id"`
		Fields  []string `json:"fields"`
		Excerpt string   `json:"excerpt"`
	} `json:"items"`
	Total int `json:"total"`
}
