package testitems

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
)

// ItemCounts 树徽章用的每项子级计数。
type ItemCounts struct {
	SubItemCount     int `json:"subItemCount"`
	RequirementCount int `json:"requirementCount"`
	// IncompleteSubItemCount：操作步骤或通过准则为空的子项数（测试方法完善度、树徽章"未完善"共用）。
	IncompleteSubItemCount int `json:"incompleteSubItemCount"`
	// 静态工作台进度（DC/CR 已审 / 总数；CW 文件数）。
	StaticReviewed  int `json:"staticReviewed,omitempty"`
	StaticTotal     int `json:"staticTotal,omitempty"`
	StaticFailed    int `json:"staticFailed,omitempty"`
	StaticFileCount int `json:"staticFileCount,omitempty"`
	// SubItemNames：子项名称（树搜索按子项名匹配用）。
	SubItemNames []string `json:"subItemNames"`
}

// CountItemChildren 按测试项统计子项数与关联需求数（跨轮查询；兼容既有调用）。
func (s *Service) CountItemChildren(ctx context.Context, projectID string) (map[string]ItemCounts, error) {
	return s.countItemChildren(ctx, projectID, "")
}

// CountItemChildrenByRound 按指定轮次统计树徽章数据。
func (s *Service) CountItemChildrenByRound(ctx context.Context, projectID, roundID string) (map[string]ItemCounts, error) {
	return s.countItemChildren(ctx, projectID, roundID)
}

func (s *Service) countItemChildren(ctx context.Context, projectID, roundID string) (map[string]ItemCounts, error) {
	counts := map[string]ItemCounts{}

	var subRows []struct {
		TestItemID string
		Total      int
		Incomplete int
	}
	subQuery := s.db.WithContext(ctx).Table("test_sub_items AS sub").
		Select(`sub.test_item_id AS test_item_id, COUNT(*) AS total,
			SUM(CASE WHEN TRIM(COALESCE(sub.ops, ''), ' ' || char(9) || char(10) || char(13)) = ''
				OR TRIM(COALESCE(sub.expected, ''), ' ' || char(9) || char(10) || char(13)) = ''
				THEN 1 ELSE 0 END) AS incomplete`).
		Joins("JOIN test_items AS item ON item.id = sub.test_item_id").
		Where("item.project_id = ?", projectID)
	if roundID != "" {
		subQuery = subQuery.Where("item.round_id = ?", roundID)
	}
	if err := subQuery.Group("sub.test_item_id").Scan(&subRows).Error; err != nil {
		return nil, fmt.Errorf("统计测试子项失败: %w", err)
	}
	for _, row := range subRows {
		counts[row.TestItemID] = ItemCounts{
			SubItemCount:           row.Total,
			IncompleteSubItemCount: row.Incomplete,
		}
	}

	var linkRows []struct {
		TestItemID string
		Total      int
	}
	linkQuery := s.db.WithContext(ctx).Table("requirement_test_items AS link").
		Select("link.test_item_id AS test_item_id, COUNT(*) AS total").
		Where("link.project_id = ?", projectID)
	if roundID != "" {
		linkQuery = linkQuery.Joins("JOIN test_items AS item ON item.id = link.test_item_id").
			Where("item.round_id = ?", roundID)
	}
	if err := linkQuery.Group("link.test_item_id").Scan(&linkRows).Error; err != nil {
		return nil, fmt.Errorf("统计关联需求失败: %w", err)
	}
	for _, row := range linkRows {
		entry := counts[row.TestItemID]
		entry.RequirementCount = row.Total
		counts[row.TestItemID] = entry
	}

	// 子项名称（树搜索按子项名匹配；按子项排序输出，供工作台一次下发）。
	var nameRows []struct {
		TestItemID string
		Name       string
	}
	nameQuery := s.db.WithContext(ctx).Table("test_sub_items AS sub").
		Select("sub.test_item_id AS test_item_id, sub.name AS name").
		Joins("JOIN test_items AS item ON item.id = sub.test_item_id").
		Where("item.project_id = ?", projectID)
	if roundID != "" {
		nameQuery = nameQuery.Where("item.round_id = ?", roundID)
	}
	if err := nameQuery.Order("sub.test_item_id, sub.sort_order, sub.seq").Scan(&nameRows).Error; err != nil {
		return nil, fmt.Errorf("读取测试子项名称失败: %w", err)
	}
	for _, row := range nameRows {
		entry := counts[row.TestItemID]
		entry.SubItemNames = append(entry.SubItemNames, row.Name)
		counts[row.TestItemID] = entry
	}

	var staticRows []staticWorkbenchRow
	staticQuery := s.db.WithContext(ctx).Where("project_id = ?", projectID)
	if roundID != "" {
		staticQuery = staticQuery.Where("test_item_id IN (SELECT id FROM test_items WHERE project_id = ? AND round_id = ?)", projectID, roundID)
	}
	if err := staticQuery.Find(&staticRows).Error; err != nil {
		return nil, fmt.Errorf("统计静态测试进度失败: %w", err)
	}
	for _, row := range staticRows {
		var state StaticState
		if err := json.Unmarshal([]byte(row.Payload), &state); err != nil {
			continue
		}
		entry := counts[row.TestItemID]
		switch row.Kind {
		case "DC":
			for _, sheet := range state.ReviewSheets {
				categories := make(map[string]bool, len(sheet.Checks))
				for _, check := range sheet.Checks {
					categories[strings.TrimSpace(check.Category)] = true
				}
				for _, check := range sheet.Checks {
					// 旧模板把类别标题也存成了检查项：标题与类别同名，或标题是某类别名，都不计入进度。
					title := strings.TrimSpace(check.Title)
					if title != "" && (title == strings.TrimSpace(check.Category) || categories[title]) {
						continue
					}
					entry.StaticTotal++
					if check.Result != "" && check.Result != "unreviewed" {
						entry.StaticReviewed++
					}
					if check.Result == "failed" {
						entry.StaticFailed++
					}
				}
			}
		case "CR":
			for _, target := range state.ReviewTargets {
				entry.StaticTotal += len(target.Checks)
				for _, check := range target.Checks {
					if check.Result != "" && check.Result != "unreviewed" {
						entry.StaticReviewed++
					}
					if check.Result == "failed" {
						entry.StaticFailed++
					}
				}
			}
		case "CW":
			entry.StaticFileCount = len(state.CodeFiles)
		}
		counts[row.TestItemID] = entry
	}

	return counts, nil
}
