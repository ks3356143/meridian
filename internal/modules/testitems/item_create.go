package testitems

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"gorm.io/gorm"

	"chenmeridian/internal/id"
)

// itemCreateLookups 批量创建测试项时复用的预加载数据；单条创建传 nil，保持逐条查询。
type itemCreateLookups struct {
	round        Round
	platform     string
	types        map[string]ItemType
	requirements map[string]requirementForLink
	identifiers  map[string]struct{}
	nextSort     map[string]int
}

// loadItemCreateLookups 一次性预加载批量创建所需的类型、平台、标识占用与排序游标。
func loadItemCreateLookups(tx *gorm.DB, projectID string, round Round, requirements []batchRequirement) (*itemCreateLookups, error) {
	platform, err := projectPlatform(tx, projectID)
	if err != nil {
		return nil, err
	}
	lookups := &itemCreateLookups{
		round:        round,
		platform:     platform,
		types:        make(map[string]ItemType),
		requirements: make(map[string]requirementForLink, len(requirements)),
		identifiers:  make(map[string]struct{}),
		nextSort:     make(map[string]int),
	}
	for _, requirement := range requirements {
		lookups.requirements[requirement.ID] = requirementForLink{
			Status:      requirement.Status,
			PrimaryKind: requirement.PrimaryKind,
			Name:        requirement.Name,
			Description: requirement.Description,
		}
		code := requirementTestItemType(requirement.PrimaryKind)
		if _, exists := lookups.types[code]; exists {
			continue
		}
		itemType, err := findItemType(tx, code)
		if err != nil {
			return nil, err
		}
		lookups.types[code] = itemType
	}

	var identifiers []string
	if err := tx.Model(&TestItem{}).
		Where("project_id = ? AND round_id = ?", projectID, round.ID).
		Pluck("identifier", &identifiers).Error; err != nil {
		return nil, fmt.Errorf("查询测试项标识失败: %w", err)
	}
	for _, identifier := range identifiers {
		lookups.identifiers[identifier] = struct{}{}
	}

	var rows []struct {
		TypeCode string `gorm:"column:type_code"`
		FolderID string `gorm:"column:folder_id"`
		MaxOrder *int   `gorm:"column:max_order"`
	}
	if err := tx.Model(&TestItem{}).
		Select("type_code, COALESCE(folder_id, '') AS folder_id, MAX(sort_order) AS max_order").
		Where("project_id = ? AND round_id = ?", projectID, round.ID).
		Group("type_code, COALESCE(folder_id, '')").
		Scan(&rows).Error; err != nil {
		return nil, fmt.Errorf("查询测试项排序失败: %w", err)
	}
	for _, row := range rows {
		if row.MaxOrder == nil {
			continue
		}
		lookups.nextSort[row.TypeCode+"|"+row.FolderID] = *row.MaxOrder + 1
	}
	return lookups, nil
}

func itemSortKey(typeCode string, folderID *string) string {
	folder := ""
	if folderID != nil {
		folder = *folderID
	}
	return typeCode + "|" + folder
}

// createTestItemTx 在给定事务内新建测试项；lookups 非空时复用批量预加载结果。
func createTestItemTx(ctx context.Context, tx *gorm.DB, input CreateTestItemInput, lookups *itemCreateLookups) (TestItem, error) {
	var created TestItem
	round := Round{}
	if lookups != nil {
		round = lookups.round
	} else {
		var err error
		round, err = resolveRound(ctx, tx, input.ProjectID, input.RoundID)
		if err != nil {
			return TestItem{}, err
		}
	}
	input.RoundID = round.ID
	if input.RequirementID != "" {
		var requirement requirementForLink
		if lookups != nil {
			found, ok := lookups.requirements[input.RequirementID]
			if !ok {
				return TestItem{}, ErrNotFound
			}
			requirement = found
		} else {
			loaded, err := loadRequirementForLink(tx, input.ProjectID, input.RequirementID)
			if err != nil {
				return TestItem{}, err
			}
			requirement = loaded
		}
		if requirement.Status != "official" {
			return TestItem{}, ErrRequirementNotOfficial
		}
		if strings.TrimSpace(requirement.Description) == "" {
			return TestItem{}, ErrRequirementIncomplete
		}
		if strings.TrimSpace(input.TypeCode) == "" {
			input.TypeCode = requirementTestItemType(requirement.PrimaryKind)
		}
		if strings.TrimSpace(input.Name) == "" {
			input.Name = requirement.Name
		}
		if input.ImplicitRequirement {
			return TestItem{}, ErrImplicitWithRequirement
		}
	}

	name := strings.TrimSpace(input.Name)
	if name == "" {
		return TestItem{}, ErrNameRequired
	}

	var itemType ItemType
	if lookups != nil {
		found, ok := lookups.types[strings.ToUpper(strings.TrimSpace(input.TypeCode))]
		if !ok {
			return TestItem{}, ErrTypeNotFound
		}
		itemType = found
	} else {
		found, err := findItemType(tx, input.TypeCode)
		if err != nil {
			return TestItem{}, err
		}
		itemType = found
	}
	if itemType.IsStatic && input.RequirementID != "" {
		return TestItem{}, ErrStaticNoRequirementLink
	}
	platform := ""
	if lookups != nil {
		platform = lookups.platform
	} else {
		found, err := projectPlatform(tx, input.ProjectID)
		if err != nil {
			return TestItem{}, err
		}
		platform = found
	}
	if !typeFitsPlatform(itemType.PlatformScope, platform) {
		return TestItem{}, ErrTypePlatformMismatch
	}
	if input.FolderID != nil {
		var folder Folder
		if err := tx.Where("id = ? AND project_id = ? AND round_id = ? AND type_code = ?",
			*input.FolderID, input.ProjectID, input.RoundID, itemType.Code).First(&folder).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return TestItem{}, ErrFolderMismatch
			}
			return TestItem{}, fmt.Errorf("查询目标文件夹失败: %w", err)
		}
	}
	// DC 随轮存在；SA/CR/CW 仍只允许第 1 轮（2026-11-03）。
	if itemType.IsStatic && itemType.Code != "DC" && round.RoundNumber > 1 {
		return TestItem{}, ErrStaticAfterFirstRound
	}
	// 每个轮次内 DC/SA/CR/CW 各只允许一个静态测试项。
	if itemType.IsStatic {
		var existing int64
		if err := tx.Model(&TestItem{}).
			Where("project_id = ? AND round_id = ? AND type_code = ?", input.ProjectID, input.RoundID, itemType.Code).
			Count(&existing).Error; err != nil {
			return TestItem{}, fmt.Errorf("查询静态测试项失败: %w", err)
		}
		if existing > 0 {
			return TestItem{}, ErrStaticTypeExists
		}
	}

	// 一键创建按「同需求 + 同类型 + 同名称」幂等；用户确认“再建一个”时跳过复用。
	// 批量路径已按需求预判本轮无关联，逐条查询只会命中空结果，故跳过。
	if input.RequirementID != "" && !input.CreateAnother && lookups == nil {
		var existing TestItem
		err := tx.Table("test_items AS item").
			Select("item.*").
			Joins("JOIN requirement_test_items AS link ON link.test_item_id = item.id").
			Where("link.requirement_id = ? AND item.project_id = ? AND item.round_id = ? AND item.type_code = ? AND item.name = ?",
				input.RequirementID, input.ProjectID, input.RoundID, itemType.Code, name).
			Take(&existing).Error
		if err == nil {
			created = existing
			return created, markRequirementTestItemCompletedTx(tx, input.ProjectID, input.RequirementID)
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return TestItem{}, fmt.Errorf("查询已关联测试项失败: %w", err)
		}
	}

	suffix := strings.ToUpper(strings.TrimSpace(input.Suffix))
	if suffix == "" {
		if lookups != nil {
			generated, _, err := allocateItemSuffix(name, func(candidate string) (bool, error) {
				_, used := lookups.identifiers[testItemIdentifier(itemType.Code, candidate)]
				return !used, nil
			})
			if err != nil {
				return TestItem{}, err
			}
			suffix = generated
		} else {
			generated, _, err := uniqueItemSuffix(tx, input.ProjectID, input.RoundID, itemType.Code, name)
			if err != nil {
				return TestItem{}, err
			}
			suffix = generated
		}
	} else {
		if lookups != nil {
			if _, used := lookups.identifiers[testItemIdentifier(itemType.Code, suffix)]; used {
				return TestItem{}, fmt.Errorf("标识后缀 %s 已被占用", suffix)
			}
		} else {
			free, err := itemSuffixFree(tx, input.ProjectID, input.RoundID, itemType.Code, suffix)
			if err != nil {
				return TestItem{}, err
			}
			if !free {
				return TestItem{}, fmt.Errorf("标识后缀 %s 已被占用", suffix)
			}
		}
	}
	priority := strings.TrimSpace(input.Priority)
	if priority == "" {
		priority = "中"
	}
	adequacy := strings.TrimSpace(input.Adequacy)
	if adequacy == "" {
		adequacy = itemType.DefaultAdequacy
	}
	passCriteria := strings.TrimSpace(input.PassCriteria)
	if passCriteria == "" {
		passCriteria = itemType.DefaultPassCriteria
	}

	var sortOrder int
	if lookups != nil {
		sortOrder = lookups.nextSort[itemSortKey(itemType.Code, input.FolderID)]
	} else {
		next, err := nextItemSortOrder(tx, input.ProjectID, input.RoundID, itemType.Code, input.FolderID)
		if err != nil {
			return TestItem{}, err
		}
		sortOrder = next
	}

	itemID, err := id.New()
	if err != nil {
		return TestItem{}, err
	}
	now := time.Now()
	created = TestItem{
		ID:           itemID,
		ProjectID:    input.ProjectID,
		RoundID:      input.RoundID,
		TypeCode:     itemType.Code,
		Identifier:   testItemIdentifier(itemType.Code, suffix),
		Suffix:       suffix,
		Name:         name,
		Priority:     priority,
		FolderID:     input.FolderID,
		SortOrder:    sortOrder,
		Description:  defaultItemDescription(itemType, input.Description),
		Adequacy:     adequacy,
		PassCriteria: passCriteria,

		ImplicitRequirement: input.ImplicitRequirement,
		CreatedAt:           now,
		UpdatedAt:           now,
	}
	if err := tx.Create(&created).Error; err != nil {
		return TestItem{}, fmt.Errorf("创建测试项失败: %w", err)
	}

	// 静态测试项自动带 1 条壳用例（老项目口径）；DC 额外初始化三条复审步骤。
	if itemType.IsStatic {
		shellCase, err := createCase(tx, created, "用例", "")
		if err != nil {
			return TestItem{}, err
		}
		if itemType.Code == "DC" {
			if err := createDCShellSteps(tx, shellCase.ID); err != nil {
				return TestItem{}, err
			}
		}
	}
	// 类型带默认测试方法时（静态四类），同步种入 1 条默认子项，详情页开箱即用。
	if method := defaultTestMethod(itemType, platform); method != "" {
		if err := createDefaultMethodSubItem(tx, created, itemType, method, now); err != nil {
			return TestItem{}, err
		}
	}
	if input.RequirementID != "" {
		if err := createRequirementLinkTx(tx, input.ProjectID, input.RequirementID, created.ID); err != nil {
			return TestItem{}, err
		}
	}
	if lookups != nil {
		// 全部写库成功后才登记占用：SAVEPOINT 回滚时内存里的标识与排序游标保持干净。
		lookups.identifiers[testItemIdentifier(itemType.Code, suffix)] = struct{}{}
		lookups.nextSort[itemSortKey(itemType.Code, input.FolderID)] = sortOrder + 1
	}
	return created, nil
}

// defaultItemDescription 测试项描述缺省时回落到类型默认描述（如文档审查）。
func defaultItemDescription(itemType ItemType, input string) string {
	if text := strings.TrimSpace(input); text != "" {
		return text
	}
	return strings.TrimSpace(itemType.DefaultDescription)
}

// defaultTestMethod 取类型默认测试方法（FPGA 项目优先用 FPGA 变体）。
func defaultTestMethod(itemType ItemType, platform string) string {
	if platform == "FPGA" && strings.TrimSpace(itemType.DefaultTestMethodFPGA) != "" {
		return strings.TrimSpace(itemType.DefaultTestMethodFPGA)
	}
	return strings.TrimSpace(itemType.DefaultTestMethod)
}

func createDefaultMethodSubItem(tx *gorm.DB, item TestItem, itemType ItemType, method string, now time.Time) error {
	subID, err := id.New()
	if err != nil {
		return err
	}
	// 默认子项口径（迁移 0024）：名称默认"<类型名>方法"，类型给了 default_sub_item_name 时用类型名；
	// 测试方法文案写进"操作步骤"，通过准则取 default_expected。
	name := strings.TrimSpace(itemType.DefaultSubItemName)
	if name == "" {
		name = itemType.Name + "方法"
	}
	sub := SubItem{
		ID:          subID,
		TestItemID:  item.ID,
		Seq:         1,
		Name:        name,
		Description: strings.TrimSpace(itemType.DefaultSubItemDesc),
		Ops:         method,
		Expected:    strings.TrimSpace(itemType.DefaultExpected),
		SortOrder:   0,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if err := tx.Create(&sub).Error; err != nil {
		return fmt.Errorf("创建默认测试方法子项失败: %w", err)
	}
	return nil
}

func requirementTestItemType(primaryKind string) string {
	switch strings.TrimSpace(primaryKind) {
	case "interface":
		return "IO"
	case "performance":
		return "AC"
	case "safety":
		return "SE"
	case "reliability":
		return "KK"
	default:
		return "SU"
	}
}

func nextItemSortOrder(tx *gorm.DB, projectID, roundID, typeCode string, folderID *string) (int, error) {
	query := tx.Model(&TestItem{}).Where("project_id = ? AND round_id = ? AND type_code = ?", projectID, roundID, typeCode)
	if folderID == nil {
		query = query.Where("folder_id IS NULL")
	} else {
		query = query.Where("folder_id = ?", *folderID)
	}
	var maxOrder *int
	if err := query.Select("MAX(sort_order)").Scan(&maxOrder).Error; err != nil {
		return 0, fmt.Errorf("查询排序失败: %w", err)
	}
	if maxOrder == nil {
		return 0, nil
	}
	return *maxOrder + 1, nil
}
