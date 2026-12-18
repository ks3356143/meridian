export let requirementsPanelLayout: Record<string, number> | undefined;
export let candidatePanelLayout: Record<string, number> | undefined;

export function saveRequirementsPanelLayout(layout: Record<string, number>) {
  requirementsPanelLayout = layout;
}

export function saveCandidatePanelLayout(layout: Record<string, number>) {
  candidatePanelLayout = layout;
}
