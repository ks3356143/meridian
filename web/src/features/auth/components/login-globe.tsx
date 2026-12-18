import { useRef, type CSSProperties } from "react";
import styles from "./login-globe.module.css";

const LATITUDES = [-60, -30, 0, 30, 60];
const LONGITUDES = [0, 30, 60, 90, 120, 150];
const RADIUS = 46;

/** 登录页品牌地球：CSS 3D 线框，支持拖动旋转与点击脉冲。装饰元素，不进无障碍树。 */
export function LoginGlobe({ className, style }: { className?: string; style?: CSSProperties }) {
  const autoRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const pulseRef = useRef<HTMLSpanElement>(null);
  const drag = useRef({ active: false, lastX: 0, lastY: 0, yaw: 18, pitch: -12, moved: 0 });

  const applyTilt = () => {
    tiltRef.current?.style.setProperty("--yaw", `${drag.current.yaw}deg`);
    tiltRef.current?.style.setProperty("--pitch", `${drag.current.pitch}deg`);
  };

  const pulse = () => {
    pulseRef.current?.animate(
      [
        { opacity: 0.45, transform: "translate(-50%, -50%) scale(0.9)" },
        { opacity: 0, transform: "translate(-50%, -50%) scale(1.18)" },
      ],
      { duration: 750, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  };

  return (
    <div
      className={`${styles.globe} ${className ?? ""}`}
      style={style}
      aria-hidden
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current.active = true;
        drag.current.moved = 0;
        drag.current.lastX = event.clientX;
        drag.current.lastY = event.clientY;
        if (autoRef.current) autoRef.current.style.animationPlayState = "paused";
      }}
      onPointerMove={(event) => {
        const state = drag.current;
        if (!state.active) return;
        const dx = event.clientX - state.lastX;
        const dy = event.clientY - state.lastY;
        state.lastX = event.clientX;
        state.lastY = event.clientY;
        state.moved += Math.abs(dx) + Math.abs(dy);
        state.yaw += dx * 0.35;
        state.pitch = Math.max(-72, Math.min(72, state.pitch - dy * 0.25));
        applyTilt();
      }}
      onPointerUp={() => {
        const state = drag.current;
        if (!state.active) return;
        state.active = false;
        if (autoRef.current) autoRef.current.style.animationPlayState = "";
        if (state.moved < 4) pulse();
      }}
      onPointerCancel={() => {
        drag.current.active = false;
        if (autoRef.current) autoRef.current.style.animationPlayState = "";
      }}
    >
      <div className={styles.stage}>
        <div ref={autoRef} className={styles.auto}>
          <div ref={tiltRef} className={styles.tilt}>
            {LATITUDES.map((degree) => {
              const rad = (degree * Math.PI) / 180;
              const size = 2 * RADIUS * Math.cos(rad);
              return (
                <span
                  key={`lat-${degree}`}
                  className={styles.ring}
                  style={{
                    width: `${size}%`,
                    height: `${size}%`,
                    left: `${50 - size / 2}%`,
                    top: `${50 - RADIUS * Math.sin(rad) - size / 2}%`,
                    transform: "rotateX(90deg)",
                  }}
                />
              );
            })}
            {LONGITUDES.map((degree) => (
              <span
                key={`lon-${degree}`}
                className={styles.ring}
                style={{ transform: `rotateY(${degree}deg)` }}
              />
            ))}
          </div>
        </div>
      </div>
      <span ref={pulseRef} className={styles.pulse} />
    </div>
  );
}
