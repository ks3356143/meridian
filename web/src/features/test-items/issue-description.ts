export type IssueDescriptionSegment =
  | { type: "text"; text: string }
  | { type: "image"; assetId: string; index: number };

/** 描述里的图片占位符：[截图1]、[截图2]… 从 1 开始，对应 images 的顺序；全角括号也认。 */
const IMAGE_TOKEN = /[【[]截图(\d+)[】\]]/g;

/** 第 index 张截图（从 0 开始）的占位符文本。 */
export function issueImageToken(index: number) {
  return `[截图${index + 1}]`;
}

/**
 * 把问题描述拆成「文字行 + 图片」：占位符换成对应图片并独占一行；
 * 没被占位符引用的截图排在最后，早先只有图片没有占位符的问题单也能看到图。
 */
export function parseIssueDescription(
  description: string,
  images: string[],
): IssueDescriptionSegment[] {
  const segments: IssueDescriptionSegment[] = [];
  const used = new Set<number>();
  const pushText = (chunk: string) => {
    for (const line of chunk.split("\n")) {
      if (line.trim() !== "") segments.push({ type: "text", text: line.trimEnd() });
    }
  };

  let cursor = 0;
  for (const match of description.matchAll(IMAGE_TOKEN)) {
    const index = Number(match[1]) - 1;
    const assetId = images[index];
    // 指向不存在的截图：按普通文字处理。
    if (!assetId) continue;
    pushText(description.slice(cursor, match.index));
    segments.push({ type: "image", assetId, index });
    used.add(index);
    cursor = match.index + match[0].length;
  }
  pushText(description.slice(cursor));

  images.forEach((assetId, index) => {
    if (!used.has(index)) segments.push({ type: "image", assetId, index });
  });
  return segments;
}
