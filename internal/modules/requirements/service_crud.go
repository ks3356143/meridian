package requirements

import (
	"chenmeridian/internal/id"
	"context"
	"errors"
	"fmt"
	"gorm.io/gorm"
	"strings"
	"time"
)

func (s *Service) CreateSection(ctx context.Context, input CreateSectionInput) (SectionResponse, error) {
	source, err := s.findSource(ctx, input.ProjectCode, input.SourceVersionID)
	if err != nil {
		return SectionResponse{}, err
	}
	chapter, title, err := validateSection(input.ChapterNumber, input.Title)
	if err != nil {
		return SectionResponse{}, err
	}

	var created Section
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		parentID, parentErr := resolveParentID(tx, source, input.ParentID, chapter)
		if parentErr != nil {
			return parentErr
		}
		section, createErr := createSectionInTx(tx, source.ProjectID, source.ID, parentID, chapter, title, OriginManual, "", input.OperatedBy)
		if createErr != nil {
			return createErr
		}
		created = section
		return nil
	})
	if err != nil {
		return SectionResponse{}, err
	}
	return toSectionResponse(created), nil
}

func (s *Service) CreateRequirement(ctx context.Context, input CreateRequirementInput) (RequirementResponse, error) {
	source, err := s.findSource(ctx, input.ProjectCode, input.SourceVersionID)
	if err != nil {
		return RequirementResponse{}, err
	}
	if err := validatePrimaryKind(input.PrimaryKind); err != nil {
		return RequirementResponse{}, err
	}
	secondaryKinds, err := normalizeSecondaryKinds(input.PrimaryKind, input.SecondaryKinds)
	if err != nil {
		return RequirementResponse{}, err
	}
	chapter, name, description, err := validateRequirement(input.ChapterNumber, input.Name, input.Description)
	if err != nil {
		return RequirementResponse{}, err
	}

	var created Requirement
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		requirement, createErr := createRequirementInTx(tx, source, input.SectionID, chapter,
			strings.TrimSpace(input.ExternalIdentifier), name, description, input.PrimaryKind,
			secondaryKinds, normalizeTags(input.Tags), OriginManual, "", StatusOfficial, input.OperatedBy)
		if createErr != nil {
			return createErr
		}
		created = requirement
		return nil
	})
	if err != nil {
		return RequirementResponse{}, err
	}
	return toRequirementResponse(created), nil
}

func (s *Service) BulkCreate(ctx context.Context, input BulkCreateInput) (BulkCreateResult, error) {
	if len(input.Items) == 0 {
		return BulkCreateResult{}, fmt.Errorf("批量录入内容不能为空")
	}
	if len(input.Items) > 1000 {
		return BulkCreateResult{}, fmt.Errorf("单次最多批量录入 1000 行")
	}
	source, err := s.findSource(ctx, input.ProjectCode, input.SourceVersionID)
	if err != nil {
		return BulkCreateResult{}, err
	}

	result := BulkCreateResult{}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for _, item := range input.Items {
			nodeType := strings.TrimSpace(item.NodeType)
			if nodeType != "requirement" {
				return ErrInvalidBulkNodeType
			}

			kind := strings.TrimSpace(item.PrimaryKind)
			if validateErr := validatePrimaryKind(kind); validateErr != nil {
				return validateErr
			}
			chapter, name, description, validateErr := validateBulkRequirement(
				item.ChapterNumber, item.Name, item.Description,
			)
			if validateErr != nil {
				return validateErr
			}
			if _, createErr := createRequirementInTx(tx, source, "", chapter, "", name,
				description, kind, nil, normalizeTags(nil), OriginManual, "", StatusOfficial, input.OperatedBy); createErr != nil {
				return createErr
			}
			result.RequirementCount++
		}
		return nil
	})
	if err != nil {
		return BulkCreateResult{}, err
	}
	return result, nil
}

func (s *Service) UpdateRequirement(ctx context.Context, input UpdateRequirementInput) (RequirementResponse, error) {
	var current Requirement
	if err := s.db.WithContext(ctx).Where("id = ?", input.ID).First(&current).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return RequirementResponse{}, ErrRequirementNotFound
		}
		return RequirementResponse{}, fmt.Errorf("查询软件需求失败: %w", err)
	}
	if current.Status != StatusCandidate && current.Status != StatusOfficial {
		return RequirementResponse{}, ErrRequirementNotActive
	}
	if err := validatePrimaryKind(input.PrimaryKind); err != nil {
		return RequirementResponse{}, err
	}
	var secondaryKinds []string
	if input.SecondaryKinds == nil {
		var normalizeErr error
		secondaryKinds, normalizeErr = normalizeSecondaryKinds(
			input.PrimaryKind, parseStringArray(current.SecondaryKinds),
		)
		if normalizeErr != nil {
			return RequirementResponse{}, normalizeErr
		}
	} else {
		var normalizeErr error
		secondaryKinds, normalizeErr = normalizeSecondaryKinds(input.PrimaryKind, input.SecondaryKinds)
		if normalizeErr != nil {
			return RequirementResponse{}, normalizeErr
		}
	}
	chapter, name, description, err := validateRequirement(input.ChapterNumber, input.Name, input.Description)
	if err != nil {
		return RequirementResponse{}, err
	}
	tags := normalizeTags(input.Tags)
	externalID := strings.TrimSpace(input.ExternalIdentifier)
	if len(externalID) > 64 {
		return RequirementResponse{}, fmt.Errorf("需求标识最多 64 个字符")
	}
	if current.ChapterNumber == chapter && current.Name == name &&
		current.Description == description && current.PrimaryKind == input.PrimaryKind &&
		strings.Join(parseSecondaryKinds(current.SecondaryKinds), ",") == strings.Join(secondaryKinds, ",") &&
		strings.Join(parseTags(current.Tags), ",") == strings.Join(tags, ",") &&
		current.ExternalIdentifier == externalID {
		return RequirementResponse{}, ErrNoChanges
	}

	now := time.Now()
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		source := SourceRow{ID: current.SourceVersionID, ProjectID: current.ProjectID}
		section, sectionErr := resolveOrCreateRequirementSection(
			tx, source, "", chapter, name, OriginManual, "", input.OperatedBy,
		)
		if sectionErr != nil {
			return sectionErr
		}
		sectionID := &section.ID
		var count int64
		if countErr := tx.Model(&Requirement{}).
			Where("source_version_id = ? AND name = ? AND id <> ? AND status IN (?, ?)",
				current.SourceVersionID, name, current.ID, StatusCandidate, StatusOfficial).
			Count(&count).Error; countErr != nil {
			return fmt.Errorf("检查需求名称冲突失败: %w", countErr)
		}
		if count > 0 {
			return ErrRequirementName
		}
		// 标记以“本次是否由系统生成”为准：清空标识后自动补的新码必须标 true。
		identifierAutoGenerated := externalID == ""
		if externalID == "" {
			var err error
			externalID, err = uniqueRequirementCode(tx, current.SourceVersionID, name)
			if err != nil {
				return err
			}
		} else if err := requirementCodeExists(tx, current.SourceVersionID, externalID, current.ID); err != nil {
			return err
		}
		if countErr := tx.Model(&Requirement{}).
			Where("source_version_id = ? AND chapter_number = ? AND id <> ? AND status IN (?, ?)",
				current.SourceVersionID, chapter, current.ID, StatusCandidate, StatusOfficial).
			Count(&count).Error; countErr != nil {
			return fmt.Errorf("检查需求章节冲突失败: %w", countErr)
		}
		if count > 0 {
			return ErrRequirementExists
		}
		if updateErr := tx.Model(&Requirement{}).Where("id = ?", current.ID).Updates(map[string]any{
			"section_id":                sectionID,
			"chapter_number":            chapter,
			"external_identifier":       externalID,
			"identifier_auto_generated": identifierAutoGenerated,
			"name":                      name,
			"description":               description,
			"primary_kind":              input.PrimaryKind,
			"secondary_kinds":           marshalTags(secondaryKinds),
			"tags":                      marshalTags(tags),
			"updated_at":                now,
		}).Error; updateErr != nil {
			return fmt.Errorf("更新软件需求失败: %w", updateErr)
		}
		nextTestTaskStatus := current.TestItemTaskStatus
		if current.Status == StatusOfficial {
			// 正文块是权威源：description 只服务还没落块的解析数据。
			effective := effectiveDescription(bodyPlainTextWith(ctx, tx, current.ID), description)
			nextTestTaskStatus = resolveTestItemTaskStatus(StatusOfficial, effective)
		}
		if nextTestTaskStatus != current.TestItemTaskStatus {
			if taskErr := tx.Model(&Requirement{}).Where("id = ?", current.ID).
				Update("test_item_task_status", nextTestTaskStatus).Error; taskErr != nil {
				return fmt.Errorf("更新测试项任务状态失败: %w", taskErr)
			}
		}
		return createEvent(tx, current.ProjectID, current.ID, "update", current.Status, current.Status,
			"修改需求登记信息", input.OperatedBy, now)
	})
	if err != nil {
		return RequirementResponse{}, err
	}

	var updated Requirement
	if err := s.db.WithContext(ctx).Where("id = ?", current.ID).First(&updated).Error; err != nil {
		return RequirementResponse{}, fmt.Errorf("查询更新后的需求失败: %w", err)
	}
	return toRequirementResponse(updated), nil
}

func (s *Service) ChangeStatus(ctx context.Context, input StatusActionInput) (StatusActionResult, error) {
	if len(input.IDs) == 0 {
		return StatusActionResult{}, ErrNoRequirements
	}
	projectID, err := s.findProject(ctx, input.ProjectCode)
	if err != nil {
		return StatusActionResult{}, err
	}
	action := strings.TrimSpace(input.Action)
	if action != "confirm" && action != "exclude" && action != "restore" {
		return StatusActionResult{}, fmt.Errorf("不支持的需求状态操作")
	}
	reason := strings.TrimSpace(input.Reason)
	if action == "exclude" && len([]rune(reason)) > 500 {
		return StatusActionResult{}, ErrReasonTooLong
	}

	result := StatusActionResult{}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for _, requirementID := range input.IDs {
			var current Requirement
			if err := tx.Where("id = ?", requirementID).First(&current).Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return ErrRequirementNotFound
				}
				return fmt.Errorf("查询软件需求失败: %w", err)
			}
			if current.ProjectID != projectID {
				return ErrRequirementNotFound
			}
			if action == "confirm" {
				if current.Status != StatusCandidate {
					continue
				}
				now := time.Now()
				// 正文块是权威源：确认后按正文判断测试项创建资格。
				nextTestTaskStatus := resolveTestItemTaskStatus(StatusOfficial, effectiveDescription(bodyPlainTextWith(ctx, tx, current.ID), current.Description))
				if err := tx.Model(&Requirement{}).Where("id = ?", current.ID).Updates(map[string]any{
					"status":                StatusOfficial,
					"test_item_task_status": nextTestTaskStatus,
					"updated_at":            now,
				}).Error; err != nil {
					return fmt.Errorf("确认软件需求失败: %w", err)
				}
				if err := createEvent(tx, current.ProjectID, current.ID, "confirm", StatusCandidate, StatusOfficial,
					"确认候选需求为正式需求", input.OperatedBy, now); err != nil {
					return err
				}
				result.UpdatedCount++
				continue
			}

			if action == "restore" {
				if current.Status != StatusExcluded {
					return ErrRequirementNotDeleted
				}
				latestDelete, eventErr := latestExcludeEvent(tx, current.ID)
				if eventErr != nil {
					return eventErr
				}
				if latestDelete == nil ||
					(latestDelete.FromStatus != StatusOfficial && latestDelete.FromStatus != StatusCandidate) {
					return ErrRequirementNotDeleted
				}
				if conflictErr := ensureRestorableRequirement(tx, &current); conflictErr != nil {
					return conflictErr
				}

				nextStatus := latestDelete.FromStatus
				nextTestTaskStatus := resolveTestItemTaskStatus(nextStatus, effectiveDescription(bodyPlainTextWith(ctx, tx, current.ID), current.Description))
				detail := "恢复为已确认需求"
				if nextStatus == StatusCandidate {
					detail = "撤回排除，恢复为待确认需求"
				}
				now := time.Now()
				if err := tx.Model(&Requirement{}).Where("id = ?", current.ID).Updates(map[string]any{
					"status":                nextStatus,
					"test_item_task_status": nextTestTaskStatus,
					"updated_at":            now,
				}).Error; err != nil {
					return fmt.Errorf("恢复软件需求失败: %w", err)
				}
				if err := createEvent(tx, current.ProjectID, current.ID, "restore", StatusExcluded, nextStatus,
					detail, input.OperatedBy, now); err != nil {
					return err
				}
				result.UpdatedCount++
				continue
			}

			if current.Status != StatusCandidate && current.Status != StatusOfficial {
				continue
			}
			now := time.Now()
			if err := tx.Model(&Requirement{}).Where("id = ?", current.ID).Updates(map[string]any{
				"status":                StatusExcluded,
				"test_item_task_status": "none",
				"updated_at":            now,
			}).Error; err != nil {
				return fmt.Errorf("排除软件需求失败: %w", err)
			}
			if err := createEvent(tx, current.ProjectID, current.ID, "exclude", current.Status, StatusExcluded,
				reason, input.OperatedBy, now); err != nil {
				return err
			}
			result.UpdatedCount++
		}
		if result.UpdatedCount == 0 {
			return ErrNoRequirements
		}
		return nil
	})
	if err != nil {
		return StatusActionResult{}, err
	}
	return result, nil
}

func createRequirementInTx(
	tx *gorm.DB,
	source SourceRow,
	requestSectionID string,
	chapter string,
	externalID string,
	name string,
	description string,
	primaryKind string,
	secondaryKinds []string,
	tags []string,
	origin string,
	sourceAnchor string,
	status string,
	operatedBy string,
) (Requirement, error) {
	section, sectionErr := resolveOrCreateRequirementSection(
		tx, source, requestSectionID, chapter, name, origin, sourceAnchor, operatedBy,
	)
	if sectionErr != nil {
		return Requirement{}, sectionErr
	}

	var count int64
	if err := tx.Model(&Requirement{}).
		Where("source_version_id = ? AND name = ? AND status IN (?, ?)",
			source.ID, name, StatusCandidate, StatusOfficial).
		Count(&count).Error; err != nil {
		return Requirement{}, fmt.Errorf("检查需求名称冲突失败: %w", err)
	}
	if count > 0 {
		return Requirement{}, ErrRequirementName
	}

	var err error
	requestExternalID := externalID
	externalID = strings.TrimSpace(externalID)
	if len(externalID) > 64 {
		return Requirement{}, fmt.Errorf("需求标识最多 64 个字符")
	}
	if externalID == "" {
		externalID, err = uniqueRequirementCode(tx, source.ID, name)
		if err != nil {
			return Requirement{}, err
		}
	} else if err := requirementCodeExists(tx, source.ID, externalID, ""); err != nil {
		return Requirement{}, err
	}

	if err := tx.Model(&Requirement{}).
		Where("source_version_id = ? AND chapter_number = ? AND status IN (?, ?)",
			source.ID, chapter, StatusCandidate, StatusOfficial).
		Count(&count).Error; err != nil {
		return Requirement{}, fmt.Errorf("检查需求冲突失败: %w", err)
	}
	if count > 0 {
		return Requirement{}, ErrRequirementExists
	}

	requirementID, err := id.New()
	if err != nil {
		return Requirement{}, err
	}
	now := time.Now()
	testTaskStatus := resolveTestItemTaskStatus(status, description)
	identifierAutoGenerated := strings.TrimSpace(requestExternalID) == ""
	requirement := Requirement{
		ID: requirementID, ProjectID: source.ProjectID, SourceVersionID: source.ID,
		SectionID: &section.ID, ChapterNumber: chapter, ExternalIdentifier: externalID,
		IdentifierAutoGenerated: identifierAutoGenerated,
		Name:                    name, Description: description, PrimaryKind: primaryKind,
		SecondaryKinds: marshalTags(secondaryKinds), Tags: marshalTags(tags),
		Origin: origin, SourceAnchor: sourceAnchor,
		Status: status, TestItemTaskStatus: testTaskStatus, CreatedBy: operatedBy,
		CreatedAt: now, UpdatedAt: now,
	}
	if err := tx.Create(&requirement).Error; err != nil {
		return Requirement{}, fmt.Errorf("保存软件需求失败: %w", err)
	}
	if err := createEvent(tx, source.ProjectID, requirement.ID, "create", "", status,
		"创建"+originLabel(origin)+"需求", operatedBy, now); err != nil {
		return Requirement{}, err
	}
	return requirement, nil
}

func resolveTestItemTaskStatus(status string, description string) string {
	if status == StatusOfficial && strings.TrimSpace(description) != "" {
		return "pending"
	}
	return "none"
}

func requirementCodeExists(tx *gorm.DB, sourceVersionID string, code string, exceptID string) error {
	query := tx.Model(&Requirement{}).
		Where("source_version_id = ? AND external_identifier = ?", sourceVersionID, code)
	if exceptID != "" {
		query = query.Where("id <> ?", exceptID)
	}

	var count int64
	if err := query.Count(&count).Error; err != nil {
		return fmt.Errorf("检查需求标识冲突失败: %w", err)
	}
	if count > 0 {
		return ErrRequirementCode
	}
	return nil
}
