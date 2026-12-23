import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, History, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { TestRoundRecord } from "@/features/test-items/types";
import { NewRoundWizard } from "./round-copy-wizard";
import { ALL_ROUNDS_ID } from "./use-round-selection";
import styles from "./round-switcher.module.css";

export function RoundSwitcher({
  projectCode,
  rounds,
  roundId,
  allowAll,
  loading,
  onRoundChange,
}: {
  projectCode: string;
  rounds: TestRoundRecord[];
  roundId: string;
  allowAll: boolean;
  loading?: boolean;
  onRoundChange: (roundId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const optionsRef = useRef<HTMLDivElement>(null);
  const current = rounds.find((round) => round.id === roundId);
  const label = roundId === ALL_ROUNDS_ID ? "全部轮次" : (current?.name ?? "选择轮次");
  const latestRound = rounds.at(-1);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const options = optionsRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]');
      const selected = optionsRef.current?.querySelector<HTMLButtonElement>(
        '[role="option"][aria-selected="true"]',
      );
      (selected ?? options?.[0])?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open, roundId]);

  const moveOptionFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const options = Array.from(
      optionsRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [],
    );
    if (options.length === 0) return;
    event.preventDefault();
    const activeIndex = options.indexOf(document.activeElement as HTMLButtonElement);
    const nextIndex =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? options.length - 1
          : event.key === "ArrowDown"
            ? (activeIndex + 1 + options.length) % options.length
            : (activeIndex - 1 + options.length) % options.length;
    options[nextIndex]?.focus();
  };

  const choose = (nextRoundId: string) => {
    setOpen(false);
    onRoundChange(nextRoundId);
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={styles.trigger}
            aria-label={`切换轮次，当前 ${label}`}
            disabled={loading}
          >
            <History aria-hidden />
            <span className={styles.caption}>轮次</span>
            <span className={styles.triggerLabel}>{loading ? "读取轮次" : label}</span>
            <ChevronDown className={styles.chevron} data-open={open || undefined} aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className={styles.menu}>
          <div className={styles.menuTitle}>选择轮次</div>
          <div
            ref={optionsRef}
            role="listbox"
            aria-label="轮次"
            tabIndex={-1}
            className={styles.options}
            onKeyDown={moveOptionFocus}
          >
            {allowAll ? (
              <button
                type="button"
                role="option"
                aria-selected={roundId === ALL_ROUNDS_ID}
                tabIndex={roundId === ALL_ROUNDS_ID ? 0 : -1}
                className={styles.option}
                onClick={() => choose(ALL_ROUNDS_ID)}
              >
                <span>
                  <strong>全部</strong>
                  <small>跨轮只读聚合</small>
                </span>
                {roundId === ALL_ROUNDS_ID ? <Check aria-hidden /> : null}
              </button>
            ) : null}
            {rounds.map((round) => (
              <button
                key={round.id}
                type="button"
                role="option"
                aria-selected={round.id === roundId}
                tabIndex={round.id === roundId ? 0 : -1}
                className={styles.option}
                onClick={() => choose(round.id)}
              >
                <span>
                  <strong>{round.name}</strong>
                  <small>
                    {round.dutVersion ? `${round.dutVersion} · ` : ""}
                    {round.status === "closed" ? "已关闭" : "进行中"}
                  </small>
                </span>
                {round.id === roundId ? <Check aria-hidden /> : null}
              </button>
            ))}
          </div>
          <div className={styles.menuFooter}>
            <Button
              type="button"
              size="sm"
              className={styles.newRoundButton}
              disabled={!latestRound}
              onClick={() => {
                setOpen(false);
                setWizardOpen(true);
              }}
            >
              <Plus aria-hidden />
              新建轮次
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      {latestRound ? (
        <NewRoundWizard
          open={wizardOpen}
          projectCode={projectCode}
          latestRound={latestRound}
          onOpenChange={setWizardOpen}
          onCreated={(newRoundId) => {
            setWizardOpen(false);
            onRoundChange(newRoundId);
          }}
        />
      ) : null}
    </>
  );
}
