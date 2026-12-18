import { useLayoutEffect, type RefObject } from "react";
import { animate, prefersReducedMotion } from "@/lib/motion";

/** 元素位于可滚动容器内时，入场只做透明度：上浮位移会让容器瞬间多出 10px 溢出，闪出滚动条。 */
function inScrollContainer(element: HTMLElement): boolean {
  let parent = element.parentElement;
  while (parent && parent !== document.body) {
    const overflowY = getComputedStyle(parent).overflowY;
    if (overflowY === "auto" || overflowY === "scroll") return true;
    parent = parent.parentElement;
  }
  return false;
}

/**
 * 作用域内元素依次淡入上浮：透明度 + 轻位移 + 错峰，负责页面级入场编排；
 * 复杂动效（弹性、循环、测量驱动）走具体组件。
 */
export function useSubtleReveal(
  scopeRef: RefObject<HTMLElement | null>,
  selector: string,
  enabled = true,
) {
  useLayoutEffect(() => {
    const scope = scopeRef.current;
    if (!enabled || !scope) return;
    // 减少动态效果：不写入首帧也不播放，直接呈现终态。
    if (prefersReducedMotion()) return;
    const elements = [...scope.querySelectorAll<HTMLElement>(selector)];
    const fadeOnly = elements.map((element) => inScrollContainer(element));
    // 绘制前先写首帧，避免元素以终态闪一帧再回落到入场态。
    elements.forEach((element, index) => {
      element.style.opacity = "0.45";
      if (!fadeOnly[index]) element.style.transform = "translateY(10px)";
    });
    const controls = elements.map((element, index) =>
      animate(
        element,
        fadeOnly[index] ? { opacity: [0.45, 1] } : { opacity: [0.45, 1], y: [10, 0] },
        {
          duration: 0.34,
          delay: Math.min(index * 0.05, 0.3),
          ease: [0.23, 1, 0.32, 1],
        },
      ),
    );
    return () => controls.forEach((control) => control.stop());
  }, [scopeRef, selector, enabled]);
}
