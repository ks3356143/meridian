// Package projectref 按项目标识解析项目引用，供多个模块共用，避免各模块重复实现。
// 只投影跨模块必需的三列，避免依赖 modules/projects（其反向依赖 testitems，直接引用会成环）。
package projectref

import (
	"context"
	"strings"

	"gorm.io/gorm"
)

// Project 是跨模块共用的项目最小投影。
type Project struct {
	ID       string `gorm:"column:id"`
	Code     string `gorm:"column:code"`
	Platform string `gorm:"column:platform"`
}

// FindByCode 按项目标识（忽略大小写与首尾空白）取项目 ID / 标识 / 平台。
// 找不到时返回 gorm.ErrRecordNotFound，由调用方映射为各自的业务错误。
func FindByCode(ctx context.Context, db *gorm.DB, code string) (Project, error) {
	var project Project
	err := db.WithContext(ctx).Table("projects").
		Select("id, code, platform").
		Where("code = ?", strings.ToUpper(strings.TrimSpace(code))).
		Scan(&project).Error
	if err != nil {
		return Project{}, err
	}
	if project.ID == "" {
		return Project{}, gorm.ErrRecordNotFound
	}
	return project, nil
}
