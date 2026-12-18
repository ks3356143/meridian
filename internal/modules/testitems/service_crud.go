package testitems

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"gorm.io/gorm"

	"chenmeridian/internal/modules/contentblocks"
)

// CreateTestItemInput 新建测试项入参。
type CreateTestItemInput struct {
	ProjectID    string
	RoundID      string // 留空时使用当前轮次
	TypeCode     string
	Name         string
	Suffix       string // 留空时按名称自动生成
	Priority     string
	FolderID     *string
	Description  string
	Adequacy     string
	PassCriteria string
	// RequirementID 非空时按该需求创建测试项并建立关联；类型和名称留空时使用需求默认值。
	RequirementID string
	// CreateAnother 为 true 时跳过同类型同名称幂等复用，强制创建一条新的关联测试项。
	CreateAnother bool
	// ImplicitRequirement 隐含需求标记（不关联需求时按已满足追踪关系计）。
	ImplicitRequirement bool
}

// CreateTestItem 新建测试项；标识后缀留空时按名称拼音首字母自动生成，套话按类型预填。
func (s *Service) CreateTestItem(ctx context.Context, input CreateTestItemInput) (TestItem, error) {
	var created TestItem
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var innerErr error
		created, innerErr = createTestItemTx(ctx, tx, input, nil)
		return innerErr
	})
	if err != nil {
		return TestItem{}, err
	}
	return created, nil
}

// UpdateTestItemInput 行内更新入参；nil 字段表示不修改。
type UpdateTestItemInput struct {
	// TypeCode 修改测试项类型：标识、用例编号、树分组与未改动的套话随之更新。
	TypeCode     *string
	Name         *string
	Suffix       *string
	Priority     *string
	FolderID     *string
	ClearFolder  bool
	Description  *string
	Adequacy     *string
	PassCriteria *string
	// ImplicitRequirement 隐含需求标记。
	ImplicitRequirement *bool
}

// UpdateTestItem 行内更新测试项字段；改后缀会同步重排用例标识。
func (s *Service) UpdateTestItem(ctx context.Context, testItemID string, input UpdateTestItemInput) (TestItem, error) {
	var updated TestItem
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		item, err := findTestItem(tx, testItemID)
		if err != nil {
			return err
		}

		updates := map[string]any{"updated_at": timeNow()}
		if input.Name != nil {
			name := strings.TrimSpace(*input.Name)
			if name == "" {
				return ErrNameRequired
			}
			updates["name"] = name
		}
		if input.TypeCode != nil {
			typeCode := strings.TrimSpace(*input.TypeCode)
			if typeCode != "" && typeCode != item.TypeCode {
				// 静态四类（DC/SA/CR/CW）每轮各一个固定槽位，类型锁定不可改。
				if oldType, err := findItemType(tx, item.TypeCode); err == nil && oldType.IsStatic {
					return ErrStaticTypeLocked
				}
				newType, err := findItemType(tx, typeCode)
				if err != nil {
					return err
				}
				platform, err := projectPlatform(tx, item.ProjectID)
				if err != nil {
					return err
				}
				if !typeFitsPlatform(newType.PlatformScope, platform) {
					return ErrTypePlatformMismatch
				}
				if newType.IsStatic && newType.Code != "DC" {
					var round Round
					if err := tx.Where("id = ? AND project_id = ?", item.RoundID, item.ProjectID).First(&round).Error; err != nil {
						return fmt.Errorf("查询测试项轮次失败: %w", err)
					}
					if round.RoundNumber > 1 {
						return ErrStaticAfterFirstRound
					}
				}
				if newType.IsStatic {
					var siblings int64
					if err := tx.Model(&TestItem{}).
						Where("project_id = ? AND round_id = ? AND type_code = ? AND id <> ?", item.ProjectID, item.RoundID, newType.Code, item.ID).
						Count(&siblings).Error; err != nil {
						return fmt.Errorf("查询同类型静态测试项失败: %w", err)
					}
					if siblings > 0 {
						return ErrStaticTypeExists
					}
					var links int64
					if err := tx.Model(&RequirementLink{}).
						Where("test_item_id = ?", item.ID).
						Count(&links).Error; err != nil {
						return fmt.Errorf("查询需求关联失败: %w", err)
					}
					if links > 0 {
						return ErrSwitchToStaticWithLinks
					}
					updates["implicit_requirement"] = false
				}

				// 后缀沿用；被新类型占用时按名称重新生成
				suffix := item.Suffix
				free, err := itemSuffixFree(tx, item.ProjectID, item.RoundID, newType.Code, suffix)
				if err != nil {
					return err
				}
				if !free {
					generated, _, err := uniqueItemSuffix(tx, item.ProjectID, item.RoundID, newType.Code, item.Name)
					if err != nil {
						return err
					}
					suffix = generated
				}
				updates["type_code"] = newType.Code
				updates["suffix"] = suffix
				updates["identifier"] = testItemIdentifier(newType.Code, suffix)

				// 文件夹按类型归属：跨类型后旧文件夹不再匹配，自动移出保证树上可见。
				if item.FolderID != nil {
					var folder Folder
					if err := tx.First(&folder, "id = ?", *item.FolderID).Error; err == nil && folder.TypeCode != newType.Code {
						updates["folder_id"] = nil
					}
				}

				// 套话没被用户改过时，跟随新类型
				if oldType, err := findItemType(tx, item.TypeCode); err == nil {
					if strings.TrimSpace(item.Adequacy) == strings.TrimSpace(oldType.DefaultAdequacy) {
						updates["adequacy"] = newType.DefaultAdequacy
					}
					if strings.TrimSpace(item.PassCriteria) == strings.TrimSpace(oldType.DefaultPassCriteria) {
						updates["pass_criteria"] = newType.DefaultPassCriteria
					}
				}
			}
		}
		if input.Suffix != nil {
			suffix := strings.ToUpper(strings.TrimSpace(*input.Suffix))
			if suffix == "" {
				return ErrNameRequired
			}
			if suffix != item.Suffix {
				free, err := itemSuffixFree(tx, item.ProjectID, item.RoundID, item.TypeCode, suffix)
				if err != nil {
					return err
				}
				if !free {
					return fmt.Errorf("标识后缀 %s 已被占用", suffix)
				}
				updates["suffix"] = suffix
				updates["identifier"] = testItemIdentifier(item.TypeCode, suffix)
			}
		}
		if input.Priority != nil {
			updates["priority"] = strings.TrimSpace(*input.Priority)
		}
		if input.ClearFolder {
			updates["folder_id"] = nil
		} else if input.FolderID != nil {
			folderType := item.TypeCode
			if updatedType, ok := updates["type_code"].(string); ok {
				folderType = updatedType
			}
			var folder Folder
			if err := tx.Where("id = ? AND project_id = ? AND round_id = ? AND type_code = ?",
				*input.FolderID, item.ProjectID, item.RoundID, folderType).First(&folder).Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return ErrFolderMismatch
				}
				return fmt.Errorf("查询目标文件夹失败: %w", err)
			}
			updates["folder_id"] = *input.FolderID
		}
		if input.Description != nil {
			updates["description"] = strings.TrimSpace(*input.Description)
		}
		if input.Adequacy != nil {
			updates["adequacy"] = strings.TrimSpace(*input.Adequacy)
		}
		if input.PassCriteria != nil {
			updates["pass_criteria"] = strings.TrimSpace(*input.PassCriteria)
		}
		if input.ImplicitRequirement != nil {
			if *input.ImplicitRequirement {
				// 隐含需求 = 没有可关联的需求：已有关联时拒绝（与前端按钮禁用同源）。
				var linkCount int64
				if err := tx.Model(&RequirementLink{}).
					Where("test_item_id = ?", testItemID).
					Count(&linkCount).Error; err != nil {
					return fmt.Errorf("查询需求关联失败: %w", err)
				}
				if linkCount > 0 {
					return ErrImplicitWithRequirement
				}
			}
			updates["implicit_requirement"] = *input.ImplicitRequirement
		}

		if err := tx.Model(&TestItem{}).Where("id = ?", testItemID).Updates(updates).Error; err != nil {
			return fmt.Errorf("更新测试项失败: %w", err)
		}
		if _, changed := updates["suffix"]; changed {
			if err := renumberCases(tx, testItemID); err != nil {
				return err
			}
		}
		updated, err = findTestItem(tx, testItemID)
		return err
	})
	if err != nil {
		return TestItem{}, err
	}
	return updated, nil
}

// DeleteTestItem 删除测试项（用例/子项/步骤随外键级联删除），并清理其全部内容块。
func (s *Service) DeleteTestItem(ctx context.Context, testItemID string) error {
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var item TestItem
		if err := tx.Where("id = ?", testItemID).First(&item).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return fmt.Errorf("查询测试项失败: %w", err)
		}
		// 先取关联需求：级联删 link 后要把它们的任务状态从 completed 收回来。
		var requirementIDs []string
		if err := tx.Model(&RequirementLink{}).
			Where("test_item_id = ?", testItemID).
			Pluck("requirement_id", &requirementIDs).Error; err != nil {
			return fmt.Errorf("查询测试项关联需求失败: %w", err)
		}
		if err := deleteTestItemTreeBlocksTx(tx, item.ID); err != nil {
			return err
		}
		result := tx.Where("id = ?", testItemID).Delete(&TestItem{})
		if result.Error != nil {
			return fmt.Errorf("删除测试项失败: %w", result.Error)
		}
		if result.RowsAffected == 0 {
			return ErrNotFound
		}
		return syncRequirementTaskStatusTx(tx, requirementIDs)
	})
}

// deleteTestItemTreeBlocksTx 删除测试项自身、子项及用例树上的内容块。
// content_blocks 是 owner_type + owner_id 的多态表，无法用单列外键级联。
func deleteTestItemTreeBlocksTx(tx *gorm.DB, testItemID string) error {
	var cases []Case
	if err := tx.Where("test_item_id = ?", testItemID).Find(&cases).Error; err != nil {
		return fmt.Errorf("查询测试项用例失败: %w", err)
	}
	for _, itemCase := range cases {
		if err := contentblocks.DeleteOwnerBlocksTx(tx, contentblocks.OwnerTypeTestCase, itemCase.ID); err != nil {
			return err
		}
	}
	return contentblocks.DeleteOwnerBlocksTx(tx, contentblocks.OwnerTypeTestItem, testItemID)
}
