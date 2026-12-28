export type PlaybookSource = "builtin" | "custom";

export interface PlaybookPhase {
  name: string;
  description: string;
  expectedArtifacts?: string[];
  specialistId?: string;
}

export interface PlaybookManifest {
  playbookId: string;
  title: string;
  description: string;
  idealFor: string;
  goalTypes: string[];
  requiredInputs: string[];
  optionalInputs: string[];
  skillRefs: string[];
  defaultPhases: PlaybookPhase[];
  artifactTypes: string[];
  taskPolicy: string;
  approvalPolicy: string;
  evaluationRubric: string;
  version: string;
  source: PlaybookSource;
  timeToFirstValue: string;
  createsTrackedWork: boolean;
}

export type GoalType =
  | "launch"
  | "conversion"
  | "outbound"
  | "seo"
  | "content"
  | "competitive"
  | "lead-gen"
  | "onboarding";
