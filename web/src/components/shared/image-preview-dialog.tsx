import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import styles from "./image-preview-dialog.module.css";

/** 单图预览：点缩略图在弹窗里看图，不再跳新页面。src 可在打开后换成原图。 */
export function ImagePreviewDialog({
  src,
  alt,
  open,
  onOpenChange,
  children,
}: {
  src: string;
  alt: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className={styles.content}>
        <DialogTitle className="sr-only">{alt}</DialogTitle>
        <DialogDescription className="sr-only">按 Esc 或点右上角关闭预览</DialogDescription>
        <img src={src} alt={alt} className={styles.image} />
      </DialogContent>
    </Dialog>
  );
}
