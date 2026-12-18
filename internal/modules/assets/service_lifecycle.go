package assets

import (
	"chenmeridian/internal/id"
	"context"
	"errors"
	"fmt"
	"gorm.io/gorm"
	"path"
	"path/filepath"
	"strings"
	"time"
)

func (s *Service) Confirm(
	ctx context.Context,
	versionID string,
	operatedBy string,
) (WorkObjectResponse, error) {
	var current WorkObjectVersion
	if err := s.db.WithContext(ctx).Where("id = ?", versionID).First(&current).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return WorkObjectResponse{}, ErrVersionNotFound
		}
		return WorkObjectResponse{}, fmt.Errorf("查询工作对象版本失败: %w", err)
	}
	if current.Status != "draft" {
		return WorkObjectResponse{}, ErrVersionNotDraft
	}

	var object WorkObject
	if err := s.db.WithContext(ctx).Where("id = ?", current.WorkObjectID).First(&object).Error; err != nil {
		return WorkObjectResponse{}, fmt.Errorf("查询工作对象失败: %w", err)
	}
	if err := validateObject(object.ObjectKind, object.Name); err != nil {
		return WorkObjectResponse{}, err
	}
	if err := validateReceiveInfo(current.Source, current.ReceivedAt, current.ReceiveMode); err != nil {
		return WorkObjectResponse{}, err
	}
	if strings.TrimSpace(current.Version) == "" {
		return WorkObjectResponse{}, fmt.Errorf("版本不能为空")
	}

	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		now := time.Now()
		var activeVersions []WorkObjectVersion
		if err := tx.
			Where("work_object_id = ? AND status = ? AND id <> ?", current.WorkObjectID, "confirmed", current.ID).
			Find(&activeVersions).Error; err != nil {
			return fmt.Errorf("查询当前有效版本失败: %w", err)
		}

		for _, previous := range activeVersions {
			if err := tx.Model(&WorkObjectVersion{}).Where("id = ?", previous.ID).Updates(map[string]any{
				"status":                   "superseded",
				"superseded_by_version_id": current.ID,
				"updated_at":               now,
			}).Error; err != nil {
				return fmt.Errorf("标记旧版本为已替代失败: %w", err)
			}
			if err := createLifecycleEvent(
				tx, previous.ProjectID, previous.ID, "supersede", "confirmed", "superseded",
				current.ID, "新版本 "+current.Version+" 确认后自动替代", operatedBy, now,
			); err != nil {
				return err
			}
		}

		if err := tx.Model(&WorkObjectVersion{}).Where("id = ?", current.ID).Updates(map[string]any{
			"status":                   "confirmed",
			"superseded_by_version_id": nil,
			"updated_at":               now,
		}).Error; err != nil {
			return fmt.Errorf("确认工作对象失败: %w", err)
		}
		return createLifecycleEvent(
			tx, current.ProjectID, current.ID, "confirm", "draft", "confirmed",
			"", "确认工作对象版本", operatedBy, now,
		)
	})
	if err != nil {
		return WorkObjectResponse{}, err
	}
	return s.findResponseByVersionID(ctx, versionID)
}

func (s *Service) Withdraw(ctx context.Context, input LifecycleInput) (WorkObjectResponse, error) {
	reason := strings.TrimSpace(input.Reason)
	if reason == "" {
		return WorkObjectResponse{}, ErrReasonRequired
	}
	if err := validateReason(reason); err != nil {
		return WorkObjectResponse{}, err
	}

	var current WorkObjectVersion
	if err := s.db.WithContext(ctx).Where("id = ?", input.VersionID).First(&current).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return WorkObjectResponse{}, ErrVersionNotFound
		}
		return WorkObjectResponse{}, fmt.Errorf("查询工作对象版本失败: %w", err)
	}
	if current.Status != "confirmed" {
		return WorkObjectResponse{}, ErrVersionNotCurrent
	}

	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		now := time.Now()
		if err := tx.Model(&WorkObjectVersion{}).Where("id = ?", current.ID).Updates(map[string]any{
			"status":                   "draft",
			"superseded_by_version_id": nil,
			"updated_at":               now,
		}).Error; err != nil {
			return fmt.Errorf("撤回确认失败: %w", err)
		}
		if err := createLifecycleEvent(
			tx, current.ProjectID, current.ID, "withdraw", "confirmed", "draft",
			"", reason, input.OperatedBy, now,
		); err != nil {
			return err
		}

		var supersedeEvent LifecycleEvent
		err := tx.
			Where("action = ? AND replacement_version_id = ?", "supersede", current.ID).
			Order("operated_at DESC, rowid DESC").
			First(&supersedeEvent).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("查询被替代版本失败: %w", err)
		}

		var previous WorkObjectVersion
		if err := tx.
			Where("id = ? AND status = ?", supersedeEvent.WorkObjectVersionID, "superseded").
			First(&previous).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil
			}
			return fmt.Errorf("查询待恢复版本失败: %w", err)
		}

		if err := tx.Model(&WorkObjectVersion{}).Where("id = ?", previous.ID).Updates(map[string]any{
			"status":                   "confirmed",
			"superseded_by_version_id": nil,
			"updated_at":               now,
		}).Error; err != nil {
			return fmt.Errorf("恢复上一版本失败: %w", err)
		}
		return createLifecycleEvent(
			tx, previous.ProjectID, previous.ID, "restore", "superseded", "confirmed",
			"", "撤回 "+current.Version+" 后恢复为当前版本", input.OperatedBy, now,
		)
	})
	if err != nil {
		return WorkObjectResponse{}, err
	}
	return s.findResponseByVersionID(ctx, current.ID)
}

func (s *Service) Revoke(ctx context.Context, input LifecycleInput) (WorkObjectResponse, error) {
	reason := strings.TrimSpace(input.Reason)
	if reason == "" {
		return WorkObjectResponse{}, ErrReasonRequired
	}
	if err := validateReason(reason); err != nil {
		return WorkObjectResponse{}, err
	}

	var current WorkObjectVersion
	if err := s.db.WithContext(ctx).Where("id = ?", input.VersionID).First(&current).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return WorkObjectResponse{}, ErrVersionNotFound
		}
		return WorkObjectResponse{}, fmt.Errorf("查询工作对象版本失败: %w", err)
	}
	if current.Status != "confirmed" {
		return WorkObjectResponse{}, ErrVersionNotCurrent
	}

	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		now := time.Now()
		if err := tx.Model(&WorkObjectVersion{}).Where("id = ?", current.ID).Updates(map[string]any{
			"status":                   "revoked",
			"superseded_by_version_id": nil,
			"updated_at":               now,
		}).Error; err != nil {
			return fmt.Errorf("作废工作对象失败: %w", err)
		}
		return createLifecycleEvent(
			tx, current.ProjectID, current.ID, "revoke", "confirmed", "revoked",
			"", reason, input.OperatedBy, now,
		)
	})
	if err != nil {
		return WorkObjectResponse{}, err
	}
	return s.findResponseByVersionID(ctx, current.ID)
}

func (s *Service) UploadParseCopy(ctx context.Context, input ParseCopyInput) (result WorkObjectResponse, err error) {
	if input.File.Size <= 0 || !strings.EqualFold(fileExtension(input.File.OriginalName), "docx") {
		return WorkObjectResponse{}, ErrParseCopyInvalid
	}
	if input.File.Size > maxFileSize {
		return WorkObjectResponse{}, fmt.Errorf("解析副本超过 2GB 大小限制")
	}

	var row struct {
		WorkObjectVersion
		ObjectKind  string `gorm:"column:object_kind"`
		StoragePath string `gorm:"column:storage_path"`
	}
	err = s.db.WithContext(ctx).
		Table("work_object_versions AS v").
		Select("v.*, w.object_kind, COALESCE(a.storage_path, '') AS storage_path").
		Joins("JOIN work_objects AS w ON w.id = v.work_object_id").
		Joins("LEFT JOIN received_assets AS a ON a.work_object_version_id = v.id").
		Where("v.id = ?", input.VersionID).
		Scan(&row).Error
	if err != nil {
		return WorkObjectResponse{}, fmt.Errorf("查询工作对象版本失败: %w", err)
	}
	if row.ID == "" {
		return WorkObjectResponse{}, ErrVersionNotFound
	}
	if row.Status != "confirmed" || row.ObjectKind != "srs" ||
		!strings.EqualFold(filepath.Ext(row.StoragePath), ".doc") {
		return WorkObjectResponse{}, ErrParseCopyNotAllowed
	}

	fileID, err := id.New()
	if err != nil {
		return WorkObjectResponse{}, err
	}
	relativePath := path.Join(path.Dir(filepath.ToSlash(row.StoragePath)), fileID+".parse.docx")
	if _, _, err = s.saveFile(relativePath, input.File.Reader); err != nil {
		return WorkObjectResponse{}, err
	}
	databaseSaved := false
	defer func() {
		if err != nil && !databaseSaved {
			s.removeFiles([]string{relativePath})
		}
	}()

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&WorkObjectVersion{}).Where("id = ?", row.ID).Updates(map[string]any{
			"parse_storage_path": relativePath,
			"updated_at":         time.Now(),
		}).Error; err != nil {
			return fmt.Errorf("保存解析副本失败: %w", err)
		}
		return nil
	})
	if err != nil {
		return WorkObjectResponse{}, err
	}
	databaseSaved = true
	if row.ParseStoragePath != "" && row.ParseStoragePath != relativePath {
		s.removeFiles([]string{row.ParseStoragePath})
	}
	return s.findResponseByVersionID(ctx, row.ID)
}

func (s *Service) Lifecycle(ctx context.Context, versionID string) ([]LifecycleEventResponse, error) {
	var current WorkObjectVersion
	if err := s.db.WithContext(ctx).Where("id = ?", versionID).First(&current).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrVersionNotFound
		}
		return nil, fmt.Errorf("查询工作对象版本失败: %w", err)
	}

	var events []LifecycleEvent
	if err := s.db.WithContext(ctx).
		Where("work_object_version_id = ?", versionID).
		Order("operated_at DESC, created_at DESC, rowid DESC").
		Find(&events).Error; err != nil {
		return nil, fmt.Errorf("查询生命周期记录失败: %w", err)
	}

	result := make([]LifecycleEventResponse, 0, len(events))
	for _, event := range events {
		result = append(result, LifecycleEventResponse{
			ID:                   event.ID,
			WorkObjectVersionID:  event.WorkObjectVersionID,
			Action:               event.Action,
			FromStatus:           event.FromStatus,
			ToStatus:             event.ToStatus,
			ReplacementVersionID: dereference(event.ReplacementVersionID),
			Reason:               event.Reason,
			OperatedBy:           event.OperatedBy,
			OperatedAt:           event.OperatedAt.Format(time.RFC3339),
		})
	}
	return result, nil
}

func (s *Service) Delete(ctx context.Context, versionID string) error {
	row, err := s.findRowByVersionID(ctx, versionID)
	if err != nil {
		return err
	}
	if row.Status != "draft" {
		return ErrVersionNotDeletable
	}

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("work_object_version_id = ?", versionID).Delete(&ReceivedAsset{}).Error; err != nil {
			return fmt.Errorf("删除接收资产失败: %w", err)
		}
		if err := tx.Where("id = ?", versionID).Delete(&WorkObjectVersion{}).Error; err != nil {
			return fmt.Errorf("删除工作对象版本失败: %w", err)
		}
		var count int64
		if err := tx.Model(&WorkObjectVersion{}).Where("work_object_id = ?", row.WorkObjectID).Count(&count).Error; err != nil {
			return fmt.Errorf("检查工作对象版本失败: %w", err)
		}
		if count == 0 {
			if err := tx.Where("id = ?", row.WorkObjectID).Delete(&WorkObject{}).Error; err != nil {
				return fmt.Errorf("删除工作对象失败: %w", err)
			}
		}
		return nil
	})
	if err != nil {
		return err
	}
	s.removeFiles([]string{row.StoragePath, row.ParseStoragePath})
	return nil
}
