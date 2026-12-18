package assets

import (
	"chenmeridian/internal/id"
	"chenmeridian/internal/projectref"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"gorm.io/gorm"
	"io"
	"os"
	"path/filepath"
	"time"
)

func (s *Service) findProject(ctx context.Context, projectCode string) (projectref.Project, error) {
	project, err := projectref.FindByCode(ctx, s.db, projectCode)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return projectref.Project{}, ErrProjectNotFound
	}
	if err != nil {
		return projectref.Project{}, fmt.Errorf("查询项目失败: %w", err)
	}
	return project, nil
}

func (s *Service) listRows(ctx context.Context, projectID string) ([]WorkObjectVersionRow, error) {
	var rows []WorkObjectVersionRow
	err := s.db.WithContext(ctx).
		Table("work_object_versions AS v").
		Select(`
			v.id, v.project_id, v.work_object_id, v.version, v.platform, v.status,
			COALESCE(v.superseded_by_version_id, '') AS superseded_by_version, v.source,
			v.received_at, v.receive_mode, v.created_at, v.updated_at,
			w.object_kind, w.name AS object_name,
			COALESCE(a.id, '') AS asset_id,
			COALESCE(a.original_name, '') AS original_name,
			COALESCE(a.file_size, 0) AS file_size,
			COALESCE(a.file_type, '') AS file_type,
			COALESCE(a.mime_type, '') AS mime_type,
			COALESCE(a.sha256, '') AS sha256,
			COALESCE(a.storage_path, '') AS storage_path,
			v.parse_storage_path
		`).
		Joins("JOIN work_objects AS w ON w.id = v.work_object_id").
		Joins("LEFT JOIN received_assets AS a ON a.work_object_version_id = v.id").
		Where("v.project_id = ?", projectID).
		Order("v.updated_at DESC, w.object_kind ASC, w.name ASC").
		Scan(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("查询工作对象列表失败: %w", err)
	}
	return rows, nil
}

func (s *Service) findRowByVersionID(ctx context.Context, versionID string) (WorkObjectVersionRow, error) {
	var current WorkObjectVersion
	if err := s.db.WithContext(ctx).Where("id = ?", versionID).First(&current).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return WorkObjectVersionRow{}, ErrVersionNotFound
		}
		return WorkObjectVersionRow{}, fmt.Errorf("查询工作对象版本失败: %w", err)
	}

	allRows, err := s.listRows(ctx, current.ProjectID)
	if err != nil {
		return WorkObjectVersionRow{}, err
	}
	for _, row := range allRows {
		if row.ID == versionID {
			return row, nil
		}
	}
	return WorkObjectVersionRow{}, ErrVersionNotFound
}

func (s *Service) findResponseByVersionID(ctx context.Context, versionID string) (WorkObjectResponse, error) {
	row, err := s.findRowByVersionID(ctx, versionID)
	if err != nil {
		return WorkObjectResponse{}, err
	}
	return toResponse(row), nil
}

func (s *Service) saveFile(relativePath string, reader io.Reader) (string, int64, error) {
	absolutePath := filepath.Join(s.root, filepath.FromSlash(relativePath))
	if err := os.MkdirAll(filepath.Dir(absolutePath), 0o750); err != nil {
		return "", 0, fmt.Errorf("创建文件存储目录失败: %w", err)
	}

	file, err := os.OpenFile(absolutePath, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o640)
	if err != nil {
		return "", 0, fmt.Errorf("保存接收文件失败: %w", err)
	}
	defer file.Close()

	hash := sha256.New()
	size, err := io.Copy(io.MultiWriter(file, hash), reader)
	if err != nil {
		_ = os.Remove(absolutePath)
		return "", 0, fmt.Errorf("写入接收文件失败: %w", err)
	}
	if size > maxFileSize {
		_ = os.Remove(absolutePath)
		return "", 0, fmt.Errorf("文件超过 2GB 大小限制")
	}
	return hex.EncodeToString(hash.Sum(nil)), size, nil
}

func (s *Service) removeFiles(relativePaths []string) {
	for _, relativePath := range relativePaths {
		if relativePath == "" {
			continue
		}
		absolutePath := filepath.Join(s.root, filepath.FromSlash(relativePath))
		_ = os.Remove(absolutePath)
		_ = os.Remove(filepath.Dir(absolutePath))
		_ = os.Remove(filepath.Dir(filepath.Dir(absolutePath)))
		_ = os.Remove(filepath.Dir(filepath.Dir(filepath.Dir(absolutePath))))
	}
}

func dereference(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

func createLifecycleEvent(
	tx *gorm.DB,
	projectID string,
	versionID string,
	action string,
	fromStatus string,
	toStatus string,
	replacementVersionID string,
	reason string,
	operatedBy string,
	now time.Time,
) error {
	eventID, err := id.New()
	if err != nil {
		return err
	}
	var replacementID *string
	if replacementVersionID != "" {
		replacementID = &replacementVersionID
	}
	return tx.Create(&LifecycleEvent{
		ID:                   eventID,
		ProjectID:            projectID,
		WorkObjectVersionID:  versionID,
		Action:               action,
		FromStatus:           fromStatus,
		ToStatus:             toStatus,
		ReplacementVersionID: replacementID,
		Reason:               reason,
		OperatedBy:           operatedBy,
		OperatedAt:           now,
		CreatedAt:            now,
		UpdatedAt:            now,
	}).Error
}

func toResponses(rows []WorkObjectVersionRow) []WorkObjectResponse {
	result := make([]WorkObjectResponse, 0, len(rows))
	for _, row := range rows {
		result = append(result, toResponse(row))
	}
	return result
}

func toResponse(row WorkObjectVersionRow) WorkObjectResponse {
	return WorkObjectResponse{
		ID: row.ID, ProjectID: row.ProjectID, WorkObjectID: row.WorkObjectID,
		ObjectKind: row.ObjectKind, ObjectName: row.ObjectName, OriginalName: row.OriginalName,
		Version: row.Version, Platform: row.Platform, Status: row.Status, Source: row.Source,
		SupersededBy: row.SupersededByVersion,
		ReceivedAt:   row.ReceivedAt, ReceiveMode: row.ReceiveMode, FileSize: row.FileSize,
		FileType: row.FileType, MimeType: row.MimeType, SHA256: row.SHA256, AssetID: row.AssetID,
		HasLocalFile: row.AssetID != "", CreatedAt: row.CreatedAt.Format(time.RFC3339),
		UpdatedAt: row.UpdatedAt.Format(time.RFC3339),
	}
}
