package assets

import (
	"chenmeridian/internal/id"
	"context"
	"errors"
	"fmt"
	"gorm.io/gorm"
	"strings"
	"time"
)

func (s *Service) CreateManual(ctx context.Context, input ManualInput) (WorkObjectResponse, error) {
	if err := validateObject(input.ObjectKind, input.ObjectName); err != nil {
		return WorkObjectResponse{}, err
	}
	if err := validateReceiveInfo(input.Source, input.ReceivedAt, input.ReceiveMode); err != nil {
		return WorkObjectResponse{}, err
	}
	versionValue, err := normalizeVersion(input.Version)
	if err != nil {
		return WorkObjectResponse{}, err
	}

	project, err := s.findProject(ctx, input.ProjectCode)
	if err != nil {
		return WorkObjectResponse{}, err
	}

	var object WorkObject
	err = s.db.WithContext(ctx).
		Where("project_id = ? AND object_kind = ? AND LOWER(name) = LOWER(?)", project.ID, input.ObjectKind, input.ObjectName).
		First(&object).Error
	createdVersionID := ""

	now := time.Now()
	platformValue := projectPlatform(project.Platform)
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			objectID, idErr := id.New()
			if idErr != nil {
				return idErr
			}
			object = WorkObject{
				ID: objectID, ProjectID: project.ID, ObjectKind: input.ObjectKind,
				Name: strings.TrimSpace(input.ObjectName), CreatedAt: now, UpdatedAt: now,
			}
			if createErr := tx.Create(&object).Error; createErr != nil {
				return fmt.Errorf("保存工作对象失败: %w", createErr)
			}
		} else if err != nil {
			return fmt.Errorf("查询工作对象失败: %w", err)
		}

		var count int64
		if countErr := tx.Model(&WorkObjectVersion{}).
			Where("work_object_id = ? AND version = ?", object.ID, versionValue).
			Count(&count).Error; countErr != nil {
			return fmt.Errorf("查询工作对象版本失败: %w", countErr)
		}
		if count > 0 {
			return ErrVersionExists
		}

		versionID, idErr := id.New()
		if idErr != nil {
			return idErr
		}
		createdVersionID = versionID
		version := WorkObjectVersion{
			ID: versionID, ProjectID: project.ID, WorkObjectID: object.ID,
			Version: versionValue, Platform: platformValue,
			Status: "draft", Source: strings.TrimSpace(input.Source), ReceivedAt: input.ReceivedAt,
			ReceiveMode: input.ReceiveMode, CreatedBy: input.CreatedBy, CreatedAt: now, UpdatedAt: now,
		}
		return tx.Create(&version).Error
	})
	if err != nil {
		return WorkObjectResponse{}, err
	}
	return s.findResponseByVersionID(ctx, createdVersionID)
}

func (s *Service) Update(ctx context.Context, input UpdateInput) (WorkObjectResponse, error) {
	if err := validateObject(input.ObjectKind, input.ObjectName); err != nil {
		return WorkObjectResponse{}, err
	}
	if err := validateReceiveInfo(input.Source, input.ReceivedAt, input.ReceiveMode); err != nil {
		return WorkObjectResponse{}, err
	}
	versionValue, err := normalizeVersion(input.Version)
	if err != nil {
		return WorkObjectResponse{}, err
	}
	var current WorkObjectVersion
	if err := s.db.WithContext(ctx).Where("id = ?", input.ID).First(&current).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return WorkObjectResponse{}, ErrVersionNotFound
		}
		return WorkObjectResponse{}, fmt.Errorf("查询工作对象版本失败: %w", err)
	}
	platformValue := current.Platform
	if current.Status != "draft" && current.Status != "confirmed" {
		return WorkObjectResponse{}, ErrVersionNotEditable
	}
	correctionReason := strings.TrimSpace(input.CorrectionReason)
	if current.Status == "confirmed" {
		if correctionReason == "" {
			return WorkObjectResponse{}, ErrReasonRequired
		}
		if err := validateReason(correctionReason); err != nil {
			return WorkObjectResponse{}, err
		}
	}

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var object WorkObject
		if err := tx.Where("id = ?", current.WorkObjectID).First(&object).Error; err != nil {
			return fmt.Errorf("查询工作对象失败: %w", err)
		}
		changes := correctionChanges(object, current, input, versionValue)
		if current.Status == "confirmed" && len(changes) == 0 {
			return ErrCorrectionNoChanges
		}

		var conflictCount int64
		if err := tx.Model(&WorkObject{}).
			Where(
				"project_id = ? AND object_kind = ? AND LOWER(name) = LOWER(?) AND id <> ?",
				current.ProjectID, input.ObjectKind, input.ObjectName, current.WorkObjectID,
			).Count(&conflictCount).Error; err != nil {
			return fmt.Errorf("检查工作对象冲突失败: %w", err)
		}
		if conflictCount > 0 {
			return ErrObjectExists
		}

		now := time.Now()
		if err := tx.Model(&WorkObject{}).Where("id = ?", object.ID).Updates(map[string]any{
			"object_kind": input.ObjectKind,
			"name":        strings.TrimSpace(input.ObjectName),
			"updated_at":  now,
		}).Error; err != nil {
			return fmt.Errorf("更新工作对象失败: %w", err)
		}

		var versionCount int64
		if err := tx.Model(&WorkObjectVersion{}).
			Where("work_object_id = ? AND version = ? AND id <> ?", current.WorkObjectID, versionValue, current.ID).
			Count(&versionCount).Error; err != nil {
			return fmt.Errorf("检查版本冲突失败: %w", err)
		}
		if versionCount > 0 {
			return ErrVersionExists
		}

		if err := tx.Model(&WorkObjectVersion{}).Where("id = ?", current.ID).Updates(map[string]any{
			"version":      versionValue,
			"platform":     platformValue,
			"source":       strings.TrimSpace(input.Source),
			"received_at":  input.ReceivedAt,
			"receive_mode": input.ReceiveMode,
			"updated_at":   now,
		}).Error; err != nil {
			return fmt.Errorf("更新工作对象版本失败: %w", err)
		}

		if current.Status != "confirmed" {
			return nil
		}
		return createLifecycleEvent(
			tx, current.ProjectID, current.ID, "correct", current.Status, current.Status,
			"", correctionAuditReason(changes, correctionReason),
			input.OperatedBy, now,
		)
	})
	if err != nil {
		return WorkObjectResponse{}, err
	}
	return s.findResponseByVersionID(ctx, current.ID)
}

func correctionChanges(
	object WorkObject,
	current WorkObjectVersion,
	input UpdateInput,
	nextVersion string,
) []string {
	changes := make([]string, 0, 7)
	appendChange := func(label, oldValue, newValue string) {
		if oldValue != newValue {
			changes = append(changes, label+" "+oldValue+" -> "+newValue)
		}
	}
	appendChange("对象类型", object.ObjectKind, input.ObjectKind)
	appendChange("名称", object.Name, strings.TrimSpace(input.ObjectName))
	appendChange("版本", current.Version, nextVersion)
	appendChange("提供方", current.Source, strings.TrimSpace(input.Source))
	appendChange("接收日期", current.ReceivedAt, input.ReceivedAt)
	appendChange("接收方式", current.ReceiveMode, input.ReceiveMode)
	return changes
}

func correctionAuditReason(changes []string, reason string) string {
	return "登记纠错：" + strings.Join(changes, "；") + "。原因：" + reason
}
