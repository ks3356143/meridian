package testitems

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"gorm.io/gorm"
)

const (
	BatchOutcomeCreated            = "created"
	BatchOutcomeSkippedExisting    = "skipped_existing"
	BatchOutcomeSkippedIncomplete  = "skipped_incomplete"
	BatchOutcomeSkippedNotOfficial = "skipped_not_official"
	BatchOutcomeFailed             = "failed"
)

// BatchCreateFromRequirementsItem 单个需求的批量创建结果。
type BatchCreateFromRequirementsItem struct {
	RequirementID      string `json:"requirementId"`
	ChapterNumber      string `json:"chapterNumber"`
	Name               string `json:"name"`
	Outcome            string `json:"outcome"`
	TestItemID         string `json:"testItemId,omitempty"`
	TestItemIdentifier string `json:"testItemIdentifier,omitempty"`
	Message            string `json:"message,omitempty"`
}

// BatchCreateFromRequirementsResult 批量创建汇总。
type BatchCreateFromRequirementsResult struct {
	Total   int                               `json:"total"`
	Created int                               `json:"created"`
	Skipped int                               `json:"skipped"`
	Failed  int                               `json:"failed"`
	Items   []BatchCreateFromRequirementsItem `json:"items"`
}

type batchRequirement struct {
	ID            string `gorm:"column:id"`
	ChapterNumber string `gorm:"column:chapter_number"`
	Name          string `gorm:"column:name"`
	Status        string `gorm:"column:status"`
	Description   string `gorm:"column:description"`
	PrimaryKind   string `gorm:"column:primary_kind"`
}

// CreateTestItemsFromRequirements 按需求批量创建测试项；默认跳过已关联和待补描述需求。
func (s *Service) CreateTestItemsFromRequirements(
	ctx context.Context,
	projectID string,
	roundID string,
	requirementIDs []string,
	all bool,
) (BatchCreateFromRequirementsResult, error) {
	result := BatchCreateFromRequirementsResult{}
	round, err := s.ResolveRound(ctx, projectID, roundID)
	if err != nil {
		return result, err
	}
	query := s.db.WithContext(ctx).Table("software_requirements").
		Select("id, chapter_number, name, status, description, primary_kind").
		Where("project_id = ?", projectID)
	if all {
		query = query.Where("status = ?", "official").Order("chapter_number asc, name asc")
	} else {
		ids := uniqueRequirementIDs(requirementIDs)
		if len(ids) == 0 {
			return result, ErrRequirementSelectionRequired
		}
		query = query.Where("id IN ? AND status = ?", ids, "official").Order("chapter_number asc, name asc")
	}

	var requirements []batchRequirement
	if err := query.Scan(&requirements).Error; err != nil {
		return result, fmt.Errorf("查询待创建需求失败: %w", err)
	}
	result.Total = len(requirements)
	result.Items = make([]BatchCreateFromRequirementsItem, 0, len(requirements))

	if len(requirements) == 0 {
		return result, nil
	}

	// 整批一个事务：逐条创建复用预加载数据，避免每条一次提交与重复查询。
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		linkedRequirementIDs := make(map[string]struct{})
		var linkedIDs []string
		if err := tx.Table("requirement_test_items AS link").
			Joins("JOIN test_items AS item ON item.id = link.test_item_id").
			Where("link.project_id = ? AND item.round_id = ?", projectID, round.ID).
			Distinct("link.requirement_id").
			Pluck("link.requirement_id", &linkedIDs).Error; err != nil {
			return fmt.Errorf("查询需求测试项关联失败: %w", err)
		}
		for _, requirementID := range linkedIDs {
			linkedRequirementIDs[requirementID] = struct{}{}
		}

		lookups, err := loadItemCreateLookups(tx, projectID, round, requirements)
		if err != nil {
			return err
		}

		for _, requirement := range requirements {
			item := BatchCreateFromRequirementsItem{
				RequirementID: requirement.ID,
				ChapterNumber: requirement.ChapterNumber,
				Name:          requirement.Name,
			}
			if requirement.Status != "official" {
				item.Outcome = BatchOutcomeSkippedNotOfficial
				item.Message = ErrRequirementNotOfficial.Error()
				result.Skipped++
				result.Items = append(result.Items, item)
				continue
			}
			if strings.TrimSpace(requirement.Description) == "" {
				item.Outcome = BatchOutcomeSkippedIncomplete
				item.Message = ErrRequirementIncomplete.Error()
				result.Skipped++
				result.Items = append(result.Items, item)
				continue
			}

			if _, linked := linkedRequirementIDs[requirement.ID]; linked {
				item.Outcome = BatchOutcomeSkippedExisting
				item.Message = "已有关联测试项"
				result.Skipped++
				result.Items = append(result.Items, item)
				continue
			}

			// 每条用 SAVEPOINT 保持单条原子性：中途失败只回滚该条。
			var created TestItem
			createErr := tx.Transaction(func(itemTx *gorm.DB) error {
				var innerErr error
				created, innerErr = createTestItemTx(ctx, itemTx, CreateTestItemInput{
					ProjectID:     projectID,
					RoundID:       round.ID,
					RequirementID: requirement.ID,
				}, lookups)
				return innerErr
			})
			if createErr != nil {
				switch {
				case errors.Is(createErr, ErrRequirementIncomplete):
					item.Outcome = BatchOutcomeSkippedIncomplete
					item.Message = createErr.Error()
					result.Skipped++
				case errors.Is(createErr, ErrRequirementNotOfficial):
					item.Outcome = BatchOutcomeSkippedNotOfficial
					item.Message = createErr.Error()
					result.Skipped++
				default:
					item.Outcome = BatchOutcomeFailed
					item.Message = createErr.Error()
					result.Failed++
				}
				result.Items = append(result.Items, item)
				continue
			}
			item.Outcome = BatchOutcomeCreated
			item.TestItemID = created.ID
			item.TestItemIdentifier = created.Identifier
			result.Created++
			result.Items = append(result.Items, item)
		}
		return nil
	})
	if err != nil {
		return result, err
	}
	return result, nil
}

func uniqueRequirementIDs(ids []string) []string {
	seen := make(map[string]struct{}, len(ids))
	result := make([]string, 0, len(ids))
	for _, id := range ids {
		id = strings.TrimSpace(id)
		if id == "" {
			continue
		}
		if _, exists := seen[id]; exists {
			continue
		}
		seen[id] = struct{}{}
		result = append(result, id)
	}
	return result
}
