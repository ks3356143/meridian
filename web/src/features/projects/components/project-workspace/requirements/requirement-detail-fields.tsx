import type { Dispatch, SetStateAction } from "react";
import { MultiSelectCombobox } from "@/components/shared/multi-select-combobox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { RequirementPrimaryKind } from "@/features/requirements/types";
import {
  getRequirementDraftErrors,
  getRequirementSecondaryKindOptions,
  requirementKindOptions,
  type RequirementDraft,
} from "./requirement-form";
import styles from "./requirement-detail.module.css";

type RequirementDetailFieldsProps = {
  draft: RequirementDraft;
  errors: ReturnType<typeof getRequirementDraftErrors>;
  update: <K extends keyof RequirementDraft>(key: K, value: RequirementDraft[K]) => void;
  setDraft: Dispatch<SetStateAction<RequirementDraft>>;
  onEditing: () => void;
};

export function RequirementDetailFields({
  draft,
  errors,
  update,
  setDraft,
  onEditing,
}: RequirementDetailFieldsProps) {
  return (
    <div className={styles.grid}>
      <Field data-invalid={errors.chapterNumber ? true : undefined}>
        <FieldLabel htmlFor="detail-chapter">
          章节号
          <span className={styles.requiredMark} aria-hidden>
            *
          </span>
        </FieldLabel>
        <Input
          id="detail-chapter"
          value={draft.chapterNumber}
          autoComplete="off"
          aria-invalid={errors.chapterNumber ? true : undefined}
          aria-required="true"
          aria-describedby={errors.chapterNumber ? "detail-chapter-error" : undefined}
          onChange={(event) => update("chapterNumber", event.target.value)}
        />
        <FieldError id="detail-chapter-error">{errors.chapterNumber}</FieldError>
      </Field>
      <Field>
        <FieldLabel htmlFor="detail-code">标识</FieldLabel>
        <Input
          id="detail-code"
          value={draft.externalIdentifier}
          autoComplete="off"
          onChange={(event) => update("externalIdentifier", event.target.value)}
        />
      </Field>
      <Field data-invalid={errors.name ? true : undefined}>
        <FieldLabel htmlFor="detail-name">
          名称
          <span className={styles.requiredMark} aria-hidden>
            *
          </span>
        </FieldLabel>
        <Input
          id="detail-name"
          value={draft.name}
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          aria-required="true"
          aria-describedby={errors.name ? "detail-name-error" : undefined}
          onChange={(event) => update("name", event.target.value)}
        />
        <FieldError id="detail-name-error">{errors.name}</FieldError>
      </Field>
      <Field data-invalid={errors.primaryKind ? true : undefined}>
        <FieldLabel htmlFor="detail-kind">
          需求类型
          <span className={styles.requiredMark} aria-hidden>
            *
          </span>
        </FieldLabel>
        <Select
          value={draft.primaryKind}
          onValueChange={(value) => {
            const primaryKind = value as RequirementPrimaryKind;
            setDraft((previous) => ({
              ...previous,
              primaryKind,
              secondaryKinds: previous.secondaryKinds.filter((kind) => kind !== primaryKind),
            }));
            onEditing();
          }}
        >
          <SelectTrigger
            id="detail-kind"
            className="h-8"
            aria-invalid={errors.primaryKind ? true : undefined}
            aria-required="true"
            aria-describedby={errors.primaryKind ? "detail-kind-error" : undefined}
          >
            <SelectValue placeholder="请选择" />
          </SelectTrigger>
          <SelectContent>
            {requirementKindOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError id="detail-kind-error">{errors.primaryKind}</FieldError>
      </Field>

      <Field className={styles.secondary}>
        <FieldLabel htmlFor="detail-secondary-kind">副类型</FieldLabel>
        <MultiSelectCombobox
          id="detail-secondary-kind"
          ariaLabel="编辑副类型"
          options={getRequirementSecondaryKindOptions(draft.primaryKind)}
          value={draft.secondaryKinds}
          onChange={(secondaryKinds) =>
            update("secondaryKinds", secondaryKinds as RequirementDraft["secondaryKinds"])
          }
          placeholder="可选，多选"
          searchPlaceholder="搜索副类型"
          emptyText="没有匹配的副类型"
        />
        <FieldError id="detail-secondary-kind-error">{errors.secondaryKinds}</FieldError>
      </Field>
    </div>
  );
}
