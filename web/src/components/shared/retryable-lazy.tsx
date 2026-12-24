import { Component, type ReactNode } from "react";
import { QueryError, QueryLoading } from "@/components/shared/query-state";
import {
  canAutoReloadModule,
  isModuleLoadFailure,
  markModuleAutoReload,
} from "@/lib/module-load-recovery";

type LazyChunkBoundaryProps = {
  children: ReactNode;
  errorTitle: string;
};

type LazyChunkBoundaryState = {
  failed: boolean;
  autoReloading: boolean;
};

export class LazyChunkBoundary extends Component<LazyChunkBoundaryProps, LazyChunkBoundaryState> {
  state: LazyChunkBoundaryState = { failed: false, autoReloading: false };

  static getDerivedStateFromError(error: unknown): LazyChunkBoundaryState {
    return {
      failed: true,
      autoReloading: isModuleLoadFailure(error) && canAutoReloadModule(),
    };
  }

  componentDidCatch() {
    if (!this.state.autoReloading) return;
    markModuleAutoReload();
    window.location.reload();
  }

  render() {
    if (this.state.autoReloading) {
      return <QueryLoading label="页面模块已更新，正在重新加载" rows={4} />;
    }
    if (this.state.failed) {
      return (
        <QueryError
          title={this.props.errorTitle}
          description="本地资源加载失败，请检查服务后重试。"
          onRetry={() => window.location.reload()}
        />
      );
    }
    return this.props.children;
  }
}
