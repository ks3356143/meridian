import { useEffect, useState, type ReactNode } from "react";
import { motion, prefersReducedMotion } from "@/lib/motion";
import styles from "./round-switcher-slot.module.css";

const HIDDEN = { opacity: 0, scale: 0.96, y: -6 };
const SHOWN = { opacity: 1, scale: 1, y: 0 };

/**
 * 轮次切换器的入场/退场承载：切到「测试与执行」时淡入上移出现，离开时淡出。
 * 入场动画等首帧绘制后再启动——页签切换的渲染会占住主线程，挂着就启动会被吃掉大半段。
 */
export function RoundSwitcherSlot({ children }: { children: ReactNode }) {
  const [entered, setEntered] = useState(false);
  const reduced = prefersReducedMotion();

  useEffect(() => {
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, []);

  return (
    <motion.span
      className={styles.slot}
      initial={reduced ? false : HIDDEN}
      animate={entered || reduced ? SHOWN : HIDDEN}
      exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: -4 }}
      transition={reduced ? { duration: 0 } : { duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
    >
      {children}
    </motion.span>
  );
}
