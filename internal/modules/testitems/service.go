package testitems

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"gorm.io/gorm"

	"chenmeridian/internal/id"
	"chenmeridian/internal/modules/contentblocks"
	"chenmeridian/internal/projectref"
)

var (
	// ErrNotFound 目标不存在。
	ErrNotFound = errors.New("目标不存在")
	// ErrNameRequired 名称必填。
	ErrNameRequired = errors.New("名称不能为空")
	// ErrTypeNotFound 类型不存在或未启用。
	ErrTypeNotFound = errors.New("测试项类型不存在或未启用")
	// ErrTypePlatformMismatch 类型不适用于当前项目平台。
	ErrTypePlatformMismatch = errors.New("当前项目平台不适用该测试项类型")
	// ErrStaticNoRequirementLink 静态测试项不建立需求关联。
	ErrStaticNoRequirementLink = errors.New("静态测试项不建立需求关联")
	// ErrStaticTypeExists 同一轮次已存在该类型静态测试项。
	ErrStaticTypeExists = errors.New("同一轮次只能创建一个该类型静态测试项")
	// ErrImplicitWithRequirement 已关联需求的测试项不能标记为隐含需求（互斥）。
	ErrImplicitWithRequirement = errors.New("已关联需求，不能标记为隐含需求")
	// ErrSwitchToStaticWithLinks 已关联需求的测试项不能改为静态类型（静态项不建立需求关联）。
	ErrSwitchToStaticWithLinks = errors.New("已关联需求，不能改为静态测试项，请先解除关联")
	// ErrStaticTypeLocked 静态测试项（DC/SA/CR/CW）的类型不可修改。
	ErrStaticTypeLocked = errors.New("静态测试项的类型不可修改")
	// ErrStaticTypeDuplicate 静态测试项不允许复制新增（同类静态每轮只能建一个）。
	ErrStaticTypeDuplicate = errors.New("静态测试项不支持复制新增，请用「新增测试项」按类型创建")
	// ErrStaticAfterFirstRound 静态测试项只存在于第 1 轮。
	ErrStaticAfterFirstRound = errors.New("静态测试项只能存在于第 1 轮，不能出现在第二轮及以后轮次")
	// ErrRequirementIncomplete 需求描述待补全，暂不能建立关联。
	ErrRequirementIncomplete = errors.New("需求描述待补全，暂不能关联")
	// ErrRequirementNotOfficial 只有已确认需求可以建立测试项关联。
	ErrRequirementNotOfficial = errors.New("只有已确认需求可以关联测试项")
	// ErrProjectNotFound 项目不存在。
	ErrProjectNotFound = errors.New("项目不存在")
	// ErrFolderMismatch 目标文件夹与测试项类型不一致。
	ErrFolderMismatch = errors.New("目标文件夹与测试项类型不一致")
	// ErrSuffixExhausted 名称拼音前缀相同的测试项过多，后缀自动生成空间用尽（3 位前缀 + 36 种尾字符）。
	ErrSuffixExhausted = errors.New("名称前缀相同的测试项过多，标识自动生成失败，请手工指定标识后缀")
	// ErrImportAcrossProjects 跨用例复制步骤只允许在同一项目内。
	ErrImportAcrossProjects = errors.New("只能在同一项目内的用例之间复制步骤")
	// ErrRequirementSelectionRequired 批量创建必须指定需求。
	ErrRequirementSelectionRequired = errors.New("请选择需求")
)

// FindProjectID 按项目标识（RXXXXX）解析项目 id。
func (s *Service) FindProjectID(ctx context.Context, projectCode string) (string, error) {
	project, err := projectref.FindByCode(ctx, s.db, projectCode)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return "", ErrProjectNotFound
	}
	if err != nil {
		return "", fmt.Errorf("查询项目失败: %w", err)
	}
	return project.ID, nil
}

// Service 测试项与执行领域服务。
type Service struct {
	db *gorm.DB
	// blocks 内容块服务（用例步骤富文本，切片 5b）；未接线时步骤块退化为空视图。
	blocks *contentblocks.Service
}

func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// WithBlocks 接线内容块服务（步骤「输入及操作 / 实测结果」富文本）。
func (s *Service) WithBlocks(blocks *contentblocks.Service) *Service {
	s.blocks = blocks
	return s
}

func timeNow() time.Time { return time.Now() }

// itemTypePlatforms 项目平台枚举（projects.platform）到类型字典平台口径的映射。
var itemTypePlatforms = map[string]string{
	"CPU/非嵌": "cpu",
	"FPGA":   "fpga",
}

func typeFitsPlatform(typeScope string, projectPlatform string) bool {
	if typeScope == "" || typeScope == "all" {
		return true
	}
	return itemTypePlatforms[projectPlatform] == typeScope
}

func projectPlatform(tx *gorm.DB, projectID string) (string, error) {
	var platform string
	if err := tx.Table("projects").Select("platform").Where("id = ?", projectID).
		Scan(&platform).Error; err != nil {
		return "", fmt.Errorf("查询项目平台失败: %w", err)
	}
	if platform == "" {
		return "", ErrNotFound
	}
	return platform, nil
}

// projectProfile 一次取回默认静态状态需要的项目字段（平台与测评性质），避免对同一行 projects 重复点查。
func projectProfile(tx *gorm.DB, projectID string) (platform, nature string, err error) {
	var profile struct {
		Platform string `gorm:"column:platform"`
		Nature   string `gorm:"column:nature"`
	}
	if err := tx.Table("projects").Select("platform, nature").Where("id = ?", projectID).
		Scan(&profile).Error; err != nil {
		return "", "", fmt.Errorf("查询项目静态配置失败: %w", err)
	}
	if profile.Platform == "" {
		return "", "", ErrNotFound
	}
	return profile.Platform, profile.Nature, nil
}

func findItemType(tx *gorm.DB, code string) (ItemType, error) {
	var itemType ItemType
	err := tx.Where("code = ? AND is_enabled = 1", strings.ToUpper(strings.TrimSpace(code))).
		First(&itemType).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ItemType{}, ErrTypeNotFound
	}
	if err != nil {
		return ItemType{}, fmt.Errorf("查询测试项类型失败: %w", err)
	}
	return itemType, nil
}

// ListTypes 返回按输出顺序排列的启用类型字典。
func (s *Service) ListTypes(ctx context.Context) ([]ItemType, error) {
	var items []ItemType
	if err := s.db.WithContext(ctx).Where("is_enabled = 1").
		Order("output_order asc").Find(&items).Error; err != nil {
		return nil, fmt.Errorf("查询测试项类型失败: %w", err)
	}
	return items, nil
}

func findTestItem(tx *gorm.DB, testItemID string) (TestItem, error) {
	var item TestItem
	err := tx.Where("id = ?", testItemID).First(&item).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return TestItem{}, ErrNotFound
	}
	if err != nil {
		return TestItem{}, fmt.Errorf("查询测试项失败: %w", err)
	}
	return item, nil
}

// EnsureRound 保证项目存在第 1 轮：新建项目在创建事务内调用，历史项目在进入测试项页时懒补齐。
func (s *Service) EnsureRound(ctx context.Context, projectID string) (Round, error) {
	return ensureRound(ctx, s.db, projectID)
}

// EnsureFirstRound 供项目创建事务调用（历史项目懒补齐走 Service.EnsureRound）。
func EnsureFirstRound(ctx context.Context, tx *gorm.DB, projectID string) error {
	_, err := ensureRound(ctx, tx, projectID)
	return err
}

func ensureRound(ctx context.Context, db *gorm.DB, projectID string) (Round, error) {
	db = db.Session(&gorm.Session{NewDB: true}).WithContext(ctx)

	var existing Round
	err := db.Table("test_rounds").Where("project_id = ? AND round_number = 1", projectID).First(&existing).Error
	if err == nil {
		return existing, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return Round{}, fmt.Errorf("查询轮次失败: %w", err)
	}

	roundID, err := id.New()
	if err != nil {
		return Round{}, err
	}
	now := time.Now()
	round := Round{
		ID:          roundID,
		ProjectID:   projectID,
		RoundNumber: 1,
		Name:        "第 1 轮",
		RoundType:   "initial",
		Status:      "draft",
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if err := db.Session(&gorm.Session{NewDB: true}).Create(&round).Error; err != nil {
		// 并发下可能已被另一个请求创建，重新读取。
		var retry Round
		if readErr := db.Table("test_rounds").Where("project_id = ? AND round_number = 1", projectID).First(&retry).Error; readErr == nil {
			return retry, nil
		}
		return Round{}, fmt.Errorf("创建第 1 轮失败: %w", err)
	}
	return round, nil
}

// ListTestItems 返回项目内测试项（跨轮查询；兼容既有调用）。
func (s *Service) ListTestItems(ctx context.Context, projectID string) ([]TestItem, error) {
	return s.listTestItems(ctx, projectID, "")
}

// ListTestItemsByRound 返回指定轮次内的测试项（按类型、容器内排序）。
func (s *Service) ListTestItemsByRound(ctx context.Context, projectID, roundID string) ([]TestItem, error) {
	return s.listTestItems(ctx, projectID, roundID)
}

func (s *Service) listTestItems(ctx context.Context, projectID, roundID string) ([]TestItem, error) {
	query := s.db.WithContext(ctx).Where("project_id = ?", projectID)
	if roundID != "" {
		query = query.Where("round_id = ?", roundID)
	}
	var items []TestItem
	if err := query.Order("type_code asc, sort_order asc, created_at asc").Find(&items).Error; err != nil {
		return nil, fmt.Errorf("查询测试项失败: %w", err)
	}
	return items, nil
}

// GetTestItem 按 id 返回测试项。
func (s *Service) GetTestItem(ctx context.Context, testItemID string) (TestItem, error) {
	return findTestItem(s.db.WithContext(ctx), testItemID)
}

// EnsureStaticItemDefaults 为历史静态测试项懒补齐默认测试方法子项（幂等；已被用户改动过的不覆盖）。
func (s *Service) EnsureStaticItemDefaults(ctx context.Context, projectID string) error {
	// 工作台 GET 每次都走这里；先在事务外用一条查询确认确有待补齐项，避免空事务锁住单连接 SQLite。
	db := s.db.WithContext(ctx)
	var firstRound Round
	err := db.Table("test_rounds").Where("project_id = ? AND round_number = 1", projectID).First(&firstRound).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return fmt.Errorf("查询轮次失败: %w", err)
	}
	if err == nil {
		var pending int64
		if err := db.Table("test_items AS ti").
			Joins("JOIN test_item_types AS it ON it.code = ti.type_code").
			Where("ti.project_id = ? AND ti.round_id = ?", projectID, firstRound.ID).
			Where("it.is_static = 1 AND (it.default_test_method <> '' OR it.default_test_method_fpga <> '')").
			Where("NOT EXISTS (SELECT 1 FROM test_sub_items AS si WHERE si.test_item_id = ti.id)").
			Count(&pending).Error; err != nil {
			return fmt.Errorf("检查静态测试项默认子项失败: %w", err)
		}
		if pending == 0 {
			return nil
		}
	}
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		firstRound, err := ensureRound(ctx, tx, projectID)
		if err != nil {
			return err
		}
		var types []ItemType
		if err := tx.Where("is_static = 1 AND (default_test_method <> '' OR default_test_method_fpga <> '')").
			Find(&types).Error; err != nil {
			return fmt.Errorf("查询静态类型默认方法失败: %w", err)
		}
		if len(types) == 0 {
			return nil
		}
		platform, err := projectPlatform(tx, projectID)
		if err != nil {
			return err
		}
		now := time.Now()
		for _, itemType := range types {
			method := defaultTestMethod(itemType, platform)
			if method == "" {
				continue
			}
			var items []TestItem
			if err := tx.Where("project_id = ? AND round_id = ? AND type_code = ?", projectID, firstRound.ID, itemType.Code).
				Find(&items).Error; err != nil {
				return fmt.Errorf("查询静态测试项失败: %w", err)
			}
			for _, item := range items {
				var existing int64
				if err := tx.Model(&SubItem{}).Where("test_item_id = ?", item.ID).
					Count(&existing).Error; err != nil {
					return fmt.Errorf("查询子项失败: %w", err)
				}
				if existing > 0 {
					continue
				}
				if err := createDefaultMethodSubItem(tx, item, itemType, method, now); err != nil {
					return err
				}
			}
		}
		return nil
	})
}
