package assets

import (
	"chenmeridian/internal/id"
	"context"
	"errors"
	"fmt"
	"gorm.io/gorm"
	"io"
	"path"
	"path/filepath"
	"strings"
	"time"
)

var (
	ErrProjectNotFound     = errors.New("项目不存在")
	ErrVersionNotFound     = errors.New("工作对象版本不存在")
	ErrVersionExists       = errors.New("同名工作对象版本已存在")
	ErrObjectExists        = errors.New("目标工作对象已存在")
	ErrVersionNotDraft     = errors.New("只有待确认版本允许执行此操作")
	ErrVersionNotEditable  = errors.New("只有待确认或当前已确认版本允许修改")
	ErrCorrectionNoChanges = errors.New("没有需要修正的登记信息")
	ErrVersionNotCurrent   = errors.New("只有当前已确认版本允许执行此操作")
	ErrReasonRequired      = errors.New("操作原因不能为空")
	ErrVersionNotDeletable = errors.New("只有待确认版本允许删除")
	ErrInvalidVersion      = errors.New("版本号格式不正确")
	ErrParseCopyNotAllowed = errors.New("只有已确认的主 SRS .doc 版本允许补传 DOCX 解析副本")
	ErrParseCopyInvalid    = errors.New("解析副本必须是 .docx 文件")
)

const maxFileSize = 2 << 30

type Service struct {
	db   *gorm.DB
	root string
}

func NewService(db *gorm.DB, storageRoot string) *Service {
	return &Service{db: db, root: storageRoot}
}

type UploadFile struct {
	Reader       io.Reader
	OriginalName string
	MimeType     string
	Size         int64
}

type UploadInput struct {
	ProjectCode string
	Source      string
	ReceivedAt  string
	ReceiveMode string
	CreatedBy   string
	Files       []UploadFile
}

type ManualInput struct {
	ProjectCode string
	ObjectKind  string
	ObjectName  string
	Version     string
	Source      string
	ReceivedAt  string
	ReceiveMode string
	CreatedBy   string
}

type UpdateInput struct {
	ID               string
	ObjectKind       string
	ObjectName       string
	Version          string
	Source           string
	ReceivedAt       string
	ReceiveMode      string
	CorrectionReason string
	OperatedBy       string
}

type LifecycleInput struct {
	VersionID  string
	Reason     string
	OperatedBy string
}

type ParseCopyInput struct {
	VersionID  string
	File       UploadFile
	OperatedBy string
}

type WorkObjectResponse struct {
	ID           string `json:"id"`
	ProjectID    string `json:"projectId"`
	WorkObjectID string `json:"workObjectId"`
	ObjectKind   string `json:"objectKind"`
	ObjectName   string `json:"objectName"`
	OriginalName string `json:"originalName"`
	Version      string `json:"version"`
	Platform     string `json:"platform"`
	Status       string `json:"status"`
	SupersededBy string `json:"supersededBy"`
	Source       string `json:"source"`
	ReceivedAt   string `json:"receivedAt"`
	ReceiveMode  string `json:"receiveMode"`
	FileSize     int64  `json:"fileSize"`
	FileType     string `json:"fileType"`
	MimeType     string `json:"mimeType"`
	SHA256       string `json:"sha256"`
	AssetID      string `json:"assetId"`
	HasLocalFile bool   `json:"hasLocalFile"`
	CreatedAt    string `json:"createdAt"`
	UpdatedAt    string `json:"updatedAt"`
}

type LifecycleEventResponse struct {
	ID                   string `json:"id"`
	WorkObjectVersionID  string `json:"workObjectVersionId"`
	Action               string `json:"action"`
	FromStatus           string `json:"fromStatus"`
	ToStatus             string `json:"toStatus"`
	ReplacementVersionID string `json:"replacementVersionId"`
	Reason               string `json:"reason"`
	OperatedBy           string `json:"operatedBy"`
	OperatedAt           string `json:"operatedAt"`
}

func (s *Service) List(ctx context.Context, projectCode string) ([]WorkObjectResponse, error) {
	project, err := s.findProject(ctx, projectCode)
	if err != nil {
		return nil, err
	}
	rows, err := s.listRows(ctx, project.ID)
	if err != nil {
		return nil, err
	}
	return toResponses(rows), nil
}

func (s *Service) Upload(ctx context.Context, input UploadInput) (result []WorkObjectResponse, err error) {
	if len(input.Files) == 0 {
		return nil, fmt.Errorf("上传文件不能为空")
	}
	if err := validateReceiveInfo(input.Source, input.ReceivedAt, input.ReceiveMode); err != nil {
		return nil, err
	}

	project, err := s.findProject(ctx, input.ProjectCode)
	if err != nil {
		return nil, err
	}

	type plannedObject struct {
		object WorkObject
		isNew  bool
	}
	type plannedVersion struct {
		version WorkObjectVersion
		asset   ReceivedAsset
	}

	objects := make(map[string]plannedObject)
	versions := make(map[string]plannedVersion)
	savedFiles := make([]string, 0)
	databaseSaved := false
	defer func() {
		if err != nil && !databaseSaved {
			s.removeFiles(savedFiles)
		}
	}()

	for _, file := range input.Files {
		originalName := sanitizeOriginalName(file.OriginalName)
		if originalName == "" {
			return nil, fmt.Errorf("上传文件名不能为空")
		}
		if file.Size > maxFileSize {
			return nil, fmt.Errorf("文件 %s 超过 2GB 大小限制", originalName)
		}

		objectKind := inferObjectKind(originalName)
		objectName := inferObjectName(originalName)
		if err := validateObject(objectKind, objectName); err != nil {
			return nil, err
		}

		objectKey := strings.ToLower(objectKind + "\x00" + objectName)
		objectPlan, ok := objects[objectKey]
		if !ok {
			var existing WorkObject
			err := s.db.WithContext(ctx).
				Where("project_id = ? AND object_kind = ? AND LOWER(name) = LOWER(?)", project.ID, objectKind, objectName).
				First(&existing).Error
			if errors.Is(err, gorm.ErrRecordNotFound) {
				objectID, newErr := id.New()
				if newErr != nil {
					return nil, newErr
				}
				objectPlan = plannedObject{
					object: WorkObject{ID: objectID, ProjectID: project.ID, ObjectKind: objectKind, Name: objectName},
					isNew:  true,
				}
			} else if err != nil {
				return nil, fmt.Errorf("查询工作对象失败: %w", err)
			} else {
				objectPlan = plannedObject{object: existing}
			}
			objects[objectKey] = objectPlan
		}

		versionValue := inferVersion(originalName)
		versionKey := objectPlan.object.ID + "\x00" + strings.ToLower(versionValue)
		if _, exists := versions[versionKey]; exists {
			return nil, fmt.Errorf("上传批次中 %s V%s 重复", objectName, versionValue)
		}

		var count int64
		if err := s.db.WithContext(ctx).Model(&WorkObjectVersion{}).
			Where("work_object_id = ? AND version = ?", objectPlan.object.ID, versionValue).
			Count(&count).Error; err != nil {
			return nil, fmt.Errorf("查询工作对象版本失败: %w", err)
		}
		if count > 0 {
			return nil, ErrVersionExists
		}

		versionID, err := id.New()
		if err != nil {
			return nil, err
		}
		assetID, err := id.New()
		if err != nil {
			return nil, err
		}

		extension := fileExtension(originalName)
		relativePath := path.Join(
			"projects", project.Code, objectPlan.object.ID, versionID,
			assetID+".original."+extension,
		)
		hash, size, err := s.saveFile(relativePath, file.Reader)
		if err != nil {
			return nil, err
		}
		savedFiles = append(savedFiles, relativePath)

		now := time.Now()
		versions[versionKey] = plannedVersion{
			version: WorkObjectVersion{
				ID:           versionID,
				ProjectID:    project.ID,
				WorkObjectID: objectPlan.object.ID,
				Version:      versionValue,
				Platform:     projectPlatform(project.Platform),
				Status:       "draft",
				Source:       strings.TrimSpace(input.Source),
				ReceivedAt:   input.ReceivedAt,
				ReceiveMode:  input.ReceiveMode,
				CreatedBy:    input.CreatedBy,
				CreatedAt:    now,
				UpdatedAt:    now,
			},
			asset: ReceivedAsset{
				ID:                  assetID,
				ProjectID:           project.ID,
				WorkObjectVersionID: versionID,
				OriginalName:        originalName,
				StoragePath:         filepath.ToSlash(relativePath),
				FileSize:            size,
				FileType:            extension,
				MimeType:            strings.TrimSpace(file.MimeType),
				SHA256:              hash,
				CreatedBy:           input.CreatedBy,
				CreatedAt:           now,
				UpdatedAt:           now,
			},
		}
	}

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		now := time.Now()
		for _, objectPlan := range objects {
			if !objectPlan.isNew {
				continue
			}
			object := objectPlan.object
			object.CreatedAt = now
			object.UpdatedAt = now
			if err := tx.Create(&object).Error; err != nil {
				return fmt.Errorf("保存工作对象失败: %w", err)
			}
		}
		for _, versionPlan := range versions {
			if err := tx.Create(&versionPlan.version).Error; err != nil {
				return fmt.Errorf("保存工作对象版本失败: %w", err)
			}
			if versionPlan.asset.ID != "" {
				if err := tx.Create(&versionPlan.asset).Error; err != nil {
					return fmt.Errorf("保存接收资产失败: %w", err)
				}
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	databaseSaved = true

	rows, err := s.listRows(ctx, project.ID)
	if err != nil {
		return nil, err
	}
	versionIDs := make(map[string]bool, len(versions))
	for _, versionPlan := range versions {
		versionIDs[versionPlan.version.ID] = true
	}
	result = make([]WorkObjectResponse, 0, len(versionIDs))
	for _, row := range rows {
		if versionIDs[row.ID] {
			result = append(result, toResponse(row))
		}
	}
	return result, nil
}
