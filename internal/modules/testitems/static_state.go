package testitems

import (
	"strings"

	"chenmeridian/internal/id"
)

// 本文件承接静态工作台状态的生命周期：默认状态构造、字段归一与提交校验。

func normalizeStaticState(state *StaticState) {
	if state.Documents == nil {
		state.Documents = []StaticDocument{}
	}
	if state.ReviewSheets == nil {
		state.ReviewSheets = []StaticReviewSheet{}
	}
	if state.DocumentVersions == nil {
		state.DocumentVersions = map[string]string{}
	}
	for index := range state.ReviewSheets {
		sheet := &state.ReviewSheets[index]
		if strings.TrimSpace(sheet.DocumentType) == "" {
			sheet.DocumentType = legacySheetDocumentType(*sheet)
		}
		if sheet.TargetDocumentName == "" && sheet.DocumentType != "" {
			sheet.TargetDocumentName = sheet.DocumentType
		}
		if sheet.DocumentType != "" && sheet.TargetDocumentVersion != "" {
			if _, exists := state.DocumentVersions[sheet.DocumentType]; !exists {
				state.DocumentVersions[sheet.DocumentType] = sheet.TargetDocumentVersion
			}
		}
		for checkIndex := range sheet.Checks {
			check := &sheet.Checks[checkIndex]
			if check.Images == nil {
				check.Images = []string{}
			}
			if check.PreviousImages == nil {
				check.PreviousImages = []string{}
			}
		}
	}
	if state.RuleViolations == nil {
		state.RuleViolations = []StaticRuleViolation{}
	}
	if state.AnalysisChecks == nil {
		state.AnalysisChecks = []StaticAnalysisCheck{}
	}
	if state.ReviewTargets == nil {
		state.ReviewTargets = []StaticReviewTarget{}
	}
	if state.CodeFiles == nil {
		state.CodeFiles = []StaticCodeFile{}
	}
}

func validateStaticState(kind string, state StaticState) error {
	valid := func(result string) bool {
		return result == "" || result == "unreviewed" || result == "passed" || result == "failed" || result == "na"
	}
	seenCodes := make(map[string]bool, len(state.ReviewSheets))
	seenTypes := make(map[string]bool, len(state.ReviewSheets))
	for _, sheet := range state.ReviewSheets {
		if sheet.TemplateCode != "" {
			if seenCodes[sheet.TemplateCode] {
				return ErrStaticInvalidState
			}
			seenCodes[sheet.TemplateCode] = true
		}
		documentType := sheet.DocumentType
		if documentType == "" {
			documentType = legacySheetDocumentType(sheet)
		}
		if documentType != "" {
			if seenTypes[documentType] {
				return ErrStaticInvalidState
			}
			seenTypes[documentType] = true
		}
		for _, check := range sheet.Checks {
			if !valid(check.Result) {
				return ErrStaticInvalidState
			}
			if len(check.Images) > 9 {
				return ErrStaticInvalidState
			}
		}
	}
	for _, target := range state.ReviewTargets {
		for _, check := range target.Checks {
			if !valid(check.Result) {
				return ErrStaticInvalidState
			}
		}
	}
	if kind == "SA" {
		for _, check := range state.AnalysisChecks {
			if check.Form != "C3" && check.Form != "C4" {
				return ErrStaticInvalidState
			}
		}
	}
	return nil
}

func defaultStaticState(kind, platform, nature string, sheets []StaticSheetTemplate) (StaticState, error) {
	state := StaticState{}
	catalog := catalogFor(kind)
	switch kind {
	case "DC":
		documents := documentsFor(platform, nature)
		coveredTypes := make(map[string]bool, len(documents))
		for index, name := range documents {
			docID, err := id.New()
			if err != nil {
				return StaticState{}, err
			}
			state.Documents = append(state.Documents, StaticDocument{ID: docID, Name: name, Category: "GJB 438C", Seq: index + 1})
			if documentType := reviewDocumentTypeOf(name); documentType != "" {
				coveredTypes[documentType] = true
			}
		}
		state.DocumentVersions = make(map[string]string, len(sheets))
		for _, template := range sheets {
			if template.DocumentType == "" {
				continue
			}
			if template.DocumentVersion != "" {
				state.DocumentVersions[template.DocumentType] = template.DocumentVersion
			}
		}
		// 项目初始只生成需求规格说明审查单；该模板不存在时回退到默认受审文档能匹配的第一张模板，
		// 都匹配不上就不生成，避免出现与受审文档清单对不上的审查单（清单强约束）。
		var defaultTemplate *StaticSheetTemplate
		for index := range sheets {
			template := &sheets[index]
			if template.DocumentType == "" || template.DocumentType == "齐套性" || !coveredTypes[template.DocumentType] {
				continue
			}
			if defaultTemplate == nil {
				defaultTemplate = template
			}
			if template.DocumentType == "需求规格说明" {
				defaultTemplate = template
				break
			}
		}
		if defaultTemplate != nil {
			sheet, err := newReviewSheet(*defaultTemplate)
			if err != nil {
				return StaticState{}, err
			}
			state.ReviewSheets = append(state.ReviewSheets, sheet)
		}
	case "SA":
		for _, form := range []string{"C3", "C4"} {
			for _, requirement := range catalog.AnalysisChecks[form] {
				checkID, err := id.New()
				if err != nil {
					return StaticState{}, err
				}
				state.AnalysisChecks = append(state.AnalysisChecks, StaticAnalysisCheck{
					ID: checkID, Form: form, Seq: requirement.Seq, Requirement: requirement.Requirement,
				})
			}
		}
	case "CW":
		state.CodeFiles = []StaticCodeFile{}
	}
	normalizeStaticState(&state)
	return state, nil
}

// reviewDocumentTypeOf 受审文档名称 → 审查单文档类型；与前端 reviewDocumentTypeOfDocument 同一套归类。
func reviewDocumentTypeOf(name string) string {
	text := strings.TrimSpace(name)
	switch {
	case text == "":
		return ""
	case strings.Contains(text, "需求规格"):
		return "需求规格说明"
	case strings.Contains(text, "用户手册"):
		return "用户手册"
	case strings.Contains(text, "任务书"):
		return "任务书"
	case strings.Contains(text, "概要设计"):
		return "概要设计"
	case strings.Contains(text, "设计"):
		return "详细设计"
	}
	return ""
}
