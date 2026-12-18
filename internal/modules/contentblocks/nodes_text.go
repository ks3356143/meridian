package contentblocks

import (
	"encoding/json"
	"strings"
)

// PlainText 提取用于完善度统计与搜索的纯文本。
func PlainText(root Node) string {
	return strings.TrimSpace(plainTextOf(root))
}

// HasContent 判断正文是否包含可展示内容；图片和表格结构也算内容，不能只看纯文本。
func HasContent(root Node) bool {
	return hasContentWithPlainText(root, PlainText(root))
}

// hasContentWithPlainText 复用调用方已算好的纯文本，避免同一棵树再遍历一遍。
func hasContentWithPlainText(root Node, plainText string) bool {
	if plainText != "" {
		return true
	}
	return hasStructuredContent(root)
}

func hasStructuredContent(n Node) bool {
	if n.Type == NodeAssetImage || n.Type == NodeTable {
		return true
	}
	for _, child := range n.Content {
		if hasStructuredContent(child) {
			return true
		}
	}
	return false
}

func plainTextOf(n Node) string {
	switch n.Type {
	case NodeText:
		return n.Text
	case NodeParagraph, NodeHeading:
		return joinInline(n) + "\n"
	case NodeTableHeader, NodeTableCell:
		return joinInline(n)
	case NodeTableRow:
		cells := make([]string, 0, len(n.Content))
		for _, cell := range n.Content {
			cells = append(cells, strings.TrimSpace(plainTextOf(cell)))
		}
		return strings.Join(cells, "\t") + "\n"
	case NodeListItem:
		return joinInline(n)
	default:
		return joinInline(n)
	}
}

func joinInline(n Node) string {
	var b strings.Builder
	for _, child := range n.Content {
		b.WriteString(plainTextOf(child))
	}
	return b.String()
}

func stringAttr(attrs map[string]any, key string) (string, bool) {
	if attrs == nil {
		return "", false
	}
	if value, ok := attrs[key].(string); ok {
		return value, true
	}
	return "", false
}

func intAttr(attrs map[string]any, key string) (int, bool) {
	if attrs == nil {
		return 0, false
	}
	switch value := attrs[key].(type) {
	case float64:
		return int(value), true
	case int:
		return value, true
	case json.Number:
		parsed, err := value.Int64()
		if err != nil {
			return 0, false
		}
		return int(parsed), true
	}
	return 0, false
}
