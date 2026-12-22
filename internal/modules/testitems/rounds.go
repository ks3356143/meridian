package testitems

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"gorm.io/gorm"
)

var (
	// ErrRoundNotFound 轮次不存在或不属于当前项目。
	ErrRoundNotFound = errors.New("轮次不存在")
	// ErrRoundMismatch 目标对象不属于当前轮次，禁止跨轮写入。
	ErrRoundMismatch = errors.New("目标对象不属于当前轮次")
	// ErrRoundCopyItemOutsideSource 客户端提交了不属于来源轮次的测试项。
	ErrRoundCopyItemOutsideSource = errors.New("所选测试项不属于来源轮次")
	// ErrRoundCopyStaticForbidden 静态测试项不能带入第二轮及以后轮次。
	ErrRoundCopyStaticForbidden = errors.New("静态测试项不能带入第二轮及以后轮次")
	// ErrRoundCopyItemIDRequired 选择的测试项 id 不能为空。
	ErrRoundCopyItemIDRequired = errors.New("测试项 id 不能为空")
	// ErrRoundCopyFolderMissing 来源测试项的文件夹链不完整。
	ErrRoundCopyFolderMissing = errors.New("来源测试项的文件夹链不完整")
	// ErrRoundCopySourceNotPrevious 只能从紧邻上一轮复制。
	ErrRoundCopySourceNotPrevious = errors.New("来源轮次不是紧邻上一轮")
)

// ListRounds 返回项目全部轮次，按轮次号升序；历史项目首次访问时补齐第 1 轮。
func (s *Service) ListRounds(ctx context.Context, projectID string) ([]Round, error) {
	if _, err := s.EnsureRound(ctx, projectID); err != nil {
		return nil, err
	}
	var rounds []Round
	if err := s.db.WithContext(ctx).Where("project_id = ?", projectID).
		Order("round_number asc").Find(&rounds).Error; err != nil {
		return nil, fmt.Errorf("查询轮次列表失败: %w", err)
	}
	return rounds, nil
}

// ResolveRound 解析当前轮次：有 roundId 时严格校验；没有时取最新未关闭轮次，全部关闭则取最新轮次。
func (s *Service) ResolveRound(ctx context.Context, projectID, roundID string) (Round, error) {
	return resolveRound(ctx, s.db, projectID, roundID)
}

func resolveRound(ctx context.Context, db *gorm.DB, projectID, roundID string) (Round, error) {
	roundID = strings.TrimSpace(roundID)
	if roundID != "" {
		var round Round
		err := db.WithContext(ctx).Where("id = ? AND project_id = ?", roundID, projectID).First(&round).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return Round{}, ErrRoundNotFound
		}
		if err != nil {
			return Round{}, fmt.Errorf("查询轮次失败: %w", err)
		}
		return round, nil
	}

	var round Round
	err := db.WithContext(ctx).Where("project_id = ? AND status <> ?", projectID, "closed").
		Order("round_number desc").First(&round).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		err = db.WithContext(ctx).Where("project_id = ?", projectID).
			Order("round_number desc").First(&round).Error
	}
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ensureRound(ctx, db, projectID)
	}
	if err != nil {
		return Round{}, fmt.Errorf("查询当前轮次失败: %w", err)
	}
	return round, nil
}
