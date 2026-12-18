package requirements

import (
	"chenmeridian/internal/id"
	"context"
	"errors"
	"fmt"
	pinyinlib "github.com/mozillazg/go-pinyin"
	"gorm.io/gorm"
	"strings"
	"time"
)

func latestExcludeEvent(tx *gorm.DB, requirementID string) (*Event, error) {
	var event Event
	err := tx.Where("requirement_id = ? AND action = ?", requirementID, "exclude").
		Order("rowid DESC").First(&event).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("查询需求删除记录失败: %w", err)
	}
	return &event, nil
}

func uniqueRequirementCode(tx *gorm.DB, sourceVersionID string, name string) (string, error) {
	code, _, err := generateUniqueRequirementCode(tx, sourceVersionID, name)
	return code, err
}

func generateUniqueRequirementCode(
	tx *gorm.DB,
	sourceVersionID string,
	name string,
) (string, bool, error) {
	codeSeed := requirementCodeSeed(name)
	seed := codeSeed
	if len(seed) > 3 {
		seed = seed[:3]
	}
	for len(seed) < 3 {
		seed += "X"
	}

	if len(codeSeed) >= 4 {
		code := codeSeed[:4]
		if err := requirementCodeExists(tx, sourceVersionID, code, ""); err == nil {
			return code, false, nil
		} else if !errors.Is(err, ErrRequirementCode) {
			return "", false, err
		}
	}

	for _, suffix := range "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ" {
		code := seed + string(suffix)
		if err := requirementCodeExists(tx, sourceVersionID, code, ""); err == nil {
			return code, true, nil
		} else if !errors.Is(err, ErrRequirementCode) {
			return "", false, err
		}
	}
	return "", false, fmt.Errorf("需求标识自动生成失败，请手工录入标识")
}

func (s *Service) PreviewRequirementIdentifier(
	ctx context.Context,
	projectCode string,
	sourceVersionID string,
	name string,
) (RequirementIdentifierPreviewResponse, error) {
	source, err := s.findSource(ctx, projectCode, sourceVersionID)
	if err != nil {
		return RequirementIdentifierPreviewResponse{}, err
	}

	trimmedName := strings.TrimSpace(name)
	if trimmedName == "" {
		return RequirementIdentifierPreviewResponse{}, fmt.Errorf("需求名称不能为空")
	}
	if len([]rune(trimmedName)) > 240 {
		return RequirementIdentifierPreviewResponse{}, fmt.Errorf("需求名称最多 240 个字符")
	}

	code, conflictAdjusted, err := generateUniqueRequirementCode(s.db, source.ID, trimmedName)
	if err != nil {
		return RequirementIdentifierPreviewResponse{}, err
	}
	return RequirementIdentifierPreviewResponse{
		Identifier:       code,
		ConflictAdjusted: conflictAdjusted,
	}, nil
}

func requirementCodeSeed(name string) string {
	args := pinyinlib.NewArgs()
	args.Style = pinyinlib.FirstLetter
	args.Fallback = func(r rune, _ pinyinlib.Args) []string {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') {
			return []string{strings.ToUpper(string(r))}
		}
		return nil
	}

	var seed strings.Builder
	for _, values := range pinyinlib.Pinyin(name, args) {
		if len(values) == 0 || values[0] == "" {
			continue
		}
		seed.WriteString(strings.ToUpper(values[0][:1]))
	}
	if seed.Len() == 0 {
		return "XQ"
	}
	return seed.String()
}

func createEvent(
	tx *gorm.DB,
	projectID string,
	requirementID string,
	action string,
	fromStatus string,
	toStatus string,
	detail string,
	operatedBy string,
	now time.Time,
) error {
	eventID, err := id.New()
	if err != nil {
		return err
	}
	return tx.Create(&Event{
		ID: eventID, ProjectID: projectID, RequirementID: requirementID, Action: action,
		FromStatus: fromStatus, ToStatus: toStatus, Detail: detail, OperatedBy: operatedBy,
		OperatedAt: now, CreatedAt: now, UpdatedAt: now,
	}).Error
}
