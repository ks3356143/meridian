package requirements

import (
	"chenmeridian/internal/modules/contentblocks"
	"chenmeridian/internal/projectref"
	"context"
	"errors"
	"fmt"
	"gorm.io/gorm"
	"path/filepath"
	"slices"
	"time"
)

func (s *Service) Parse(ctx context.Context, projectCode string, sourceVersionID string, operatedBy string) (ParseResult, error) {
	source, err := s.findSource(ctx, projectCode, sourceVersionID)
	if err != nil {
		return ParseResult{}, err
	}
	if source.ObjectKind != "srs" {
		return ParseResult{}, ErrSourceNotSrs
	}
	if source.StoragePath == "" {
		return ParseResult{}, ErrNoSourceFile
	}
	if !hasDocxExtension(source.StoragePath) {
		return ParseResult{}, ErrNeedsDocx
	}
	parsed, err := ParseDOCX(filepath.Join(s.root, filepath.FromSlash(source.StoragePath)))
	if err != nil {
		return ParseResult{}, err
	}

	result := ParseResult{}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var staleCandidates []Requirement
		if err := tx.Where("source_version_id = ? AND status = ? AND origin = ?", source.ID, StatusCandidate, OriginParsed).
			Find(&staleCandidates).Error; err != nil {
			return fmt.Errorf("查询旧候选需求失败: %w", err)
		}
		for _, stale := range staleCandidates {
			if err := contentblocks.DeleteOwnerBlocksTx(tx, contentblocks.OwnerTypeRequirement, stale.ID); err != nil {
				return err
			}
		}
		if err := tx.Where("source_version_id = ? AND status = ? AND origin = ?", source.ID, StatusCandidate, OriginParsed).
			Delete(&Requirement{}).Error; err != nil {
			return fmt.Errorf("清理旧候选需求失败: %w", err)
		}

		sectionsByChapter := make(map[string]Section)
		var existingSections []Section
		if err := tx.Where("source_version_id = ?", source.ID).Find(&existingSections).Error; err != nil {
			return fmt.Errorf("查询已有章节失败: %w", err)
		}
		for _, section := range existingSections {
			sectionsByChapter[section.ChapterNumber] = section
		}

		// 一次预加载本章版本全部需求，替代逐节点按章节查询（解析路径 N+1）；按 id 排序，保持与逐条 First（按主键取首条）相同的取舍。
		requirementsByChapter := make(map[string]Requirement)
		var existingRequirements []Requirement
		if err := tx.Where("source_version_id = ?", source.ID).Order("id").Find(&existingRequirements).Error; err != nil {
			return fmt.Errorf("查询已有需求失败: %w", err)
		}
		for _, requirement := range existingRequirements {
			if _, exists := requirementsByChapter[requirement.ChapterNumber]; !exists {
				requirementsByChapter[requirement.ChapterNumber] = requirement
			}
		}

		now := time.Now()
		parsedChapters := make(map[string]bool, len(parsed))
		for _, node := range parsed {
			parsedChapters[node.ChapterNumber] = true
			parentID := new(string)
			if node.ParentChapter == "" {
				parentID = nil
			} else {
				parent, ok := sectionsByChapter[node.ParentChapter]
				if !ok {
					return fmt.Errorf("解析出的章节 %s 缺少父章节 %s", node.ChapterNumber, node.ParentChapter)
				}
				*parentID = parent.ID
			}

			section, ok := sectionsByChapter[node.ChapterNumber]
			if ok {
				section.ParentID = parentID
				section.Title = node.Title
				section.SourceAnchor = node.SourceAnchor
				section.UpdatedAt = now
				sectionUpdates := map[string]any{
					"parent_id":     section.ParentID,
					"title":         section.Title,
					"source_anchor": section.SourceAnchor,
					"updated_at":    section.UpdatedAt,
				}
				if section.Origin != OriginManual {
					sectionUpdates["origin"] = OriginParsed
				}
				if err := tx.Model(&Section{}).Where("id = ?", section.ID).Updates(sectionUpdates).Error; err != nil {
					return fmt.Errorf("同步解析章节失败: %w", err)
				}
			} else {
				newSection, createErr := createSectionInTx(tx, source.ProjectID, source.ID, parentID,
					node.ChapterNumber, node.Title, OriginParsed, node.SourceAnchor, operatedBy)
				if createErr != nil {
					return createErr
				}
				section = newSection
			}
			sectionsByChapter[node.ChapterNumber] = section
			result.SectionCount++

			if !node.IsRequirement {
				continue
			}

			existing, found := requirementsByChapter[node.ChapterNumber]
			if found {
				if existing.Status == StatusOfficial {
					result.OfficialMatchCount++
					continue
				}
				if existing.Status == StatusExcluded || existing.Status == StatusSuperseded {
					result.ExcludedMatchCount++
					continue
				}
				existingTags := parseTags(existing.Tags)
				for _, tag := range node.Tags {
					if !slices.Contains(existingTags, tag) {
						existingTags = append(existingTags, tag)
					}
				}
				// 解析同步不能裸写标识：撞唯一索引会让整次解析事务 500，空标识也必须补生成。
				updateIdentifier := node.ExternalIdentifier
				updateIdentifierGenerated := updateIdentifier == ""
				if updateIdentifier == "" {
					generated, genErr := uniqueRequirementCode(tx, source.ID, node.Title)
					if genErr != nil {
						return genErr
					}
					updateIdentifier = generated
				} else if conflictErr := requirementCodeExists(tx, source.ID, updateIdentifier, existing.ID); conflictErr != nil {
					return conflictErr
				}
				if updateErr := tx.Model(&Requirement{}).Where("id = ?", existing.ID).Updates(map[string]any{
					"section_id":                section.ID,
					"external_identifier":       updateIdentifier,
					"identifier_auto_generated": updateIdentifierGenerated,
					"name":                      node.Title,
					"description":               node.Description,
					"primary_kind":              node.PrimaryKind,
					"tags":                      marshalTags(existingTags),
					"source_anchor":             node.SourceAnchor,
					"origin":                    OriginParsed,
					"updated_at":                now,
				}).Error; updateErr != nil {
					return fmt.Errorf("更新候选需求失败: %w", updateErr)
				}
				existing.ExternalIdentifier = updateIdentifier
				existing.SectionID = &section.ID
				requirementsByChapter[node.ChapterNumber] = existing
				result.CandidateCount++
				result.Bodies = append(result.Bodies, RequirementBodyRange{
					RequirementID: existing.ID,
					Start:         node.Position,
					End:           node.EndPosition,
				})
				continue
			}

			created, createErr := createRequirementInTx(tx, source, section.ID, node.ChapterNumber, node.ExternalIdentifier,
				node.Title, node.Description, node.PrimaryKind, nil, node.Tags, OriginParsed,
				node.SourceAnchor, StatusCandidate, operatedBy)
			if createErr != nil {
				return createErr
			}
			if eventErr := createEvent(tx, source.ProjectID, created.ID, "parse", "", StatusCandidate,
				"自动解析生成候选需求", operatedBy, now); eventErr != nil {
				return eventErr
			}
			requirementsByChapter[created.ChapterNumber] = created
			result.CandidateCount++
			result.Bodies = append(result.Bodies, RequirementBodyRange{
				RequirementID: created.ID,
				Start:         node.Position,
				End:           node.EndPosition,
			})
		}
		if err := cleanupParsedSections(tx, source.ID, parsedChapters); err != nil {
			return err
		}
		return nil
	})
	if err != nil {
		return ParseResult{}, err
	}

	// 正文块构建是可选能力：缺少构建器或外部引擎不可用时降级为纯文本，不阻断解析。
	if len(result.Bodies) > 0 {
		if s.bodyBuilder == nil {
			result.BodyBuildSkipped = true
		} else {
			built, buildErr := s.bodyBuilder.BuildRequirementBodies(
				ctx,
				filepath.Join(s.root, filepath.FromSlash(source.StoragePath)),
				source.ProjectID,
				result.Bodies,
				operatedBy,
			)
			if buildErr != nil {
				result.BodyBuildSkipped = true
				result.BodyBuildError = buildErr.Error()
			} else {
				result.BodyBlockCount = built
			}
		}
	}
	return result, nil
}

func (s *Service) findProject(ctx context.Context, projectCode string) (string, error) {
	project, err := projectref.FindByCode(ctx, s.db, projectCode)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return "", ErrProjectNotFound
	}
	if err != nil {
		return "", fmt.Errorf("查询项目失败: %w", err)
	}
	return project.ID, nil
}

func (s *Service) listSources(ctx context.Context, projectID string) ([]SourceRow, error) {
	var rows []SourceRow
	err := s.db.WithContext(ctx).
		Table("work_object_versions AS v").
		Select(`
			v.id, v.project_id, v.version, v.updated_at,
			w.object_kind,
			w.name AS object_name,
			COALESCE(a.file_type, '') AS file_type,
			COALESCE(NULLIF(v.parse_storage_path, ''), a.storage_path, '') AS storage_path,
			COALESCE(a.original_name, '') AS original_name
		`).
		Joins("JOIN work_objects AS w ON w.id = v.work_object_id").
		Joins("LEFT JOIN received_assets AS a ON a.work_object_version_id = v.id").
		Where(`v.project_id = ? AND v.status = ? AND w.object_kind IN ?`,
			projectID, "confirmed", []string{"srs", "task_book", "technical_requirement", "development_requirement"}).
		Order(`CASE w.object_kind
			WHEN 'srs' THEN 1
			WHEN 'task_book' THEN 2
			WHEN 'technical_requirement' THEN 3
			WHEN 'development_requirement' THEN 4
			ELSE 5 END, v.updated_at DESC`).
		Scan(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("查询可解析 SRS 失败: %w", err)
	}
	return rows, nil
}

func (s *Service) findSource(ctx context.Context, projectCode string, sourceVersionID string) (SourceRow, error) {
	projectID, err := s.findProject(ctx, projectCode)
	if err != nil {
		return SourceRow{}, err
	}
	sources, err := s.listSources(ctx, projectID)
	if err != nil {
		return SourceRow{}, err
	}
	for _, source := range sources {
		if source.ID == sourceVersionID {
			return source, nil
		}
	}
	return SourceRow{}, ErrSourceNotFound
}
