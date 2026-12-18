package requirements

import (
	"chenmeridian/internal/modules/contentblocks"
	"context"
	"errors"
	"fmt"
	"gorm.io/gorm"
)

func (s *Service) PurgeRequirement(ctx context.Context, input PurgeRequirementInput) (PurgeRequirementResult, error) {
	projectID, err := s.findProject(ctx, input.ProjectCode)
	if err != nil {
		return PurgeRequirementResult{}, err
	}
	if err := validatePurgeReason(input.Reason); err != nil {
		return PurgeRequirementResult{}, err
	}

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var current Requirement
		if err := tx.Where("id = ?", input.ID).First(&current).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrRequirementNotFound
			}
			return fmt.Errorf("查询软件需求失败: %w", err)
		}
		if current.ProjectID != projectID || current.Status != StatusExcluded {
			return ErrRequirementNotPurgeable
		}

		latestDelete, eventErr := latestExcludeEvent(tx, current.ID)
		if eventErr != nil {
			return eventErr
		}
		if latestDelete == nil || latestDelete.FromStatus != StatusOfficial {
			return ErrRequirementNotPurgeable
		}
		if err := contentblocks.DeleteOwnerBlocksTx(tx, contentblocks.OwnerTypeRequirement, current.ID); err != nil {
			return err
		}
		if err := tx.Where("id = ?", current.ID).Delete(&Requirement{}).Error; err != nil {
			return fmt.Errorf("彻底删除软件需求失败: %w", err)
		}
		return nil
	})
	if err != nil {
		return PurgeRequirementResult{}, err
	}
	return PurgeRequirementResult{DeletedCount: 1}, nil
}

func (s *Service) PurgeRequirements(ctx context.Context, input PurgeRequirementsInput) (PurgeRequirementResult, error) {
	if !input.All && len(input.IDs) == 0 {
		return PurgeRequirementResult{}, ErrNoRequirements
	}
	if input.All && len(input.IDs) > 0 {
		return PurgeRequirementResult{}, ErrPurgeSelectionInvalid
	}
	projectID, err := s.findProject(ctx, input.ProjectCode)
	if err != nil {
		return PurgeRequirementResult{}, err
	}
	if err := validatePurgeReason(input.Reason); err != nil {
		return PurgeRequirementResult{}, err
	}

	result := PurgeRequirementResult{}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var excluded []Requirement
		if err := tx.Where("project_id = ? AND status = ?", projectID, StatusExcluded).
			Find(&excluded).Error; err != nil {
			return fmt.Errorf("查询已删除需求失败: %w", err)
		}
		excludedByID := make(map[string]Requirement, len(excluded))
		for _, requirement := range excluded {
			excludedByID[requirement.ID] = requirement
		}

		var events []Event
		if err := tx.Where("project_id = ? AND action = ?", projectID, "exclude").
			Order("rowid ASC").
			Find(&events).Error; err != nil {
			return fmt.Errorf("查询需求删除记录失败: %w", err)
		}
		latestDelete := make(map[string]Event, len(events))
		for _, event := range events {
			latestDelete[event.RequirementID] = event
		}

		purgeIDs := input.IDs
		if input.All {
			purgeIDs = make([]string, 0, len(excluded))
			for _, requirement := range excluded {
				if latestDelete[requirement.ID].FromStatus == StatusOfficial {
					purgeIDs = append(purgeIDs, requirement.ID)
				}
			}
		}
		seen := make(map[string]bool, len(purgeIDs))
		for _, requirementID := range purgeIDs {
			if seen[requirementID] {
				continue
			}
			seen[requirementID] = true
			current, exists := excludedByID[requirementID]
			if !exists || current.ProjectID != projectID {
				return ErrRequirementNotFound
			}
			event := latestDelete[current.ID]
			if event.ID == "" || event.FromStatus != StatusOfficial {
				return ErrRequirementNotPurgeable
			}
			if err := contentblocks.DeleteOwnerBlocksTx(tx, contentblocks.OwnerTypeRequirement, current.ID); err != nil {
				return err
			}
			if err := tx.Where("id = ?", current.ID).Delete(&Requirement{}).Error; err != nil {
				return fmt.Errorf("彻底删除软件需求失败: %w", err)
			}
			result.DeletedCount++
		}
		if result.DeletedCount == 0 {
			return ErrNoRequirements
		}
		return nil
	})
	if err != nil {
		return PurgeRequirementResult{}, err
	}
	return result, nil
}

func ensureRestorableRequirement(tx *gorm.DB, requirement *Requirement) error {
	var count int64
	if err := tx.Model(&Requirement{}).
		Where(
			"source_version_id = ? AND chapter_number = ? AND id <> ? AND status IN (?, ?)",
			requirement.SourceVersionID, requirement.ChapterNumber, requirement.ID,
			StatusCandidate, StatusOfficial,
		).
		Count(&count).Error; err != nil {
		return fmt.Errorf("检查需求章节冲突失败: %w", err)
	}
	if count > 0 {
		return ErrRequirementExists
	}

	if err := tx.Model(&Requirement{}).
		Where(
			"source_version_id = ? AND name = ? AND id <> ? AND status IN (?, ?)",
			requirement.SourceVersionID, requirement.Name, requirement.ID,
			StatusCandidate, StatusOfficial,
		).
		Count(&count).Error; err != nil {
		return fmt.Errorf("检查需求名称冲突失败: %w", err)
	}
	if count > 0 {
		return ErrRequirementName
	}

	if requirement.ExternalIdentifier != "" {
		if err := requirementCodeExists(
			tx, requirement.SourceVersionID, requirement.ExternalIdentifier, requirement.ID,
		); err != nil {
			return err
		}
	}
	return nil
}
