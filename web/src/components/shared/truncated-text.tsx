import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "cn";
import {
  Content as HoverCardContent,
  Portal as HoverCardPortal,
  Root as HoverCard,
  Trigger as HoverCardTrigger,
} from "@animate-ui/react/primitives/radix-ui/hover-card";
import styles from "./truncated-text.module.css";

export function TruncatedText({
  value,
  placeholder = "--",
  className,
  tooltipValue,
  hoverDelayMs = 0,
}: {
  value: string;
  placeholder?: string;
  className?: string;
  /** 悬浮提示内容；缺省与列表显示内容一致（例如列表只显示摘要、悬浮看全文）。 */
  tooltipValue?: string;
  /** 鼠标悬停多久后出现全文提示（毫秒）；键盘 focus 始终立即出现。 */
  hoverDelayMs?: number;
}) {
  const textRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const text = value.length > 0 ? value : placeholder;
  const tooltipText = tooltipValue && tooltipValue.length > 0 ? tooltipValue : text;

  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
      }
    },
    [],
  );

  const showIfTruncated = () => {
    const element = textRef.current;
    if (!element) return;

    // 首次挂载不扫描整页文本。只有用户真正指向或聚焦某个单元格时才读取一次，
    // 避免树和表格同时出现几十上百个截断文本时形成强制布局长任务。
    const nextTruncated = element.scrollWidth > element.clientWidth + 2;
    if (!nextTruncated) {
      setTruncated(false);
      return;
    }

    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setTruncated(true);
    setOpen(true);
  };

  const handlePointerEnter = () => {
    if (hoverDelayMs <= 0) {
      showIfTruncated();
      return;
    }
    if (openTimerRef.current !== null) return;
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      showIfTruncated();
    }, hoverDelayMs);
  };

  const hideTooltip = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    setOpen(false);
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setTruncated(false);
      closeTimerRef.current = null;
    }, 140);
  }, []);

  // 滚动时内容会从静止的指针下方移走，浏览器不会补发 pointerleave，悬停卡片会滞留。
  useEffect(() => {
    if (!open) return;
    window.addEventListener("scroll", hideTooltip, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", hideTooltip, { capture: true });
  }, [open, hideTooltip]);

  const label = (
    <span
      ref={textRef}
      className={cn("block max-w-full truncate", className)}
      aria-label={tooltipText}
      title={truncated ? undefined : tooltipText}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={hideTooltip}
      onFocus={showIfTruncated}
      onBlur={hideTooltip}
    >
      {text}
    </span>
  );

  if (!truncated) return label;

  return (
    <HoverCard open={open} onOpenChange={setOpen} openDelay={0} closeDelay={80}>
      <HoverCardTrigger asChild>{label}</HoverCardTrigger>
      <HoverCardPortal>
        <HoverCardContent side="top" align="center" className={styles.compactCard}>
          {tooltipText}
        </HoverCardContent>
      </HoverCardPortal>
    </HoverCard>
  );
}
