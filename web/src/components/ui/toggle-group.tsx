import * as React from "react";
import { Item, Root } from "@animate-ui/react/primitives/radix-ui/toggle-group";
import { cn } from "cn";
import styles from "./toggle-group.module.css";

/** 分段切换（单选/多选）容器：Radix ToggleGroup 原语 + 与 shadcn Tabs 同源的可点击表面。 */
function ToggleGroup({ className, ...props }: React.ComponentProps<typeof Root>) {
  return <Root data-slot="toggle-group" className={cn(styles.root, className)} {...props} />;
}

function ToggleGroupItem({ className, ...props }: React.ComponentProps<typeof Item>) {
  return <Item data-slot="toggle-group-item" className={cn(styles.item, className)} {...props} />;
}

export { ToggleGroup, ToggleGroupItem };
