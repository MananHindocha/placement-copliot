import type { CodebaseScenario } from "../scenarios";
import type { ComprehensionRoleId } from "../repo-factory";

export async function getScenariosByRole(roleId: ComprehensionRoleId): Promise<CodebaseScenario[]> {
  switch (roleId) {
    case "backend-engineer": {
      const { BACKEND_ENGINEER_PACK } = await import("./backend-engineer");
      return BACKEND_ENGINEER_PACK;
    }
    case "frontend-developer": {
      const { FRONTEND_DEVELOPER_PACK } = await import("./frontend-developer");
      return FRONTEND_DEVELOPER_PACK;
    }
    case "full-stack-sde": {
      const { FULL_STACK_SDE_PACK } = await import("./full-stack-sde");
      return FULL_STACK_SDE_PACK;
    }
    case "ml-data-engineer": {
      const { ML_DATA_ENGINEER_PACK } = await import("./ml-data-engineer");
      return ML_DATA_ENGINEER_PACK;
    }
    case "devops-cloud-engineer": {
      const { DEVOPS_CLOUD_ENGINEER_PACK } = await import("./devops-cloud-engineer");
      return DEVOPS_CLOUD_ENGINEER_PACK;
    }
    case "cloud-sre": {
      const { CLOUD_SRE_PACK } = await import("./cloud-sre");
      return CLOUD_SRE_PACK;
    }
    case "data-analyst": {
      const { DATA_ANALYST_PACK } = await import("./data-analyst");
      return DATA_ANALYST_PACK;
    }
    case "mobile-app-developer": {
      const { MOBILE_APP_DEVELOPER_PACK } = await import("./mobile-app-developer");
      return MOBILE_APP_DEVELOPER_PACK;
    }
    case "cybersecurity-systems-engineer": {
      const { CYBERSECURITY_SYSTEMS_ENGINEER_PACK } = await import("./cybersecurity-systems-engineer");
      return CYBERSECURITY_SYSTEMS_ENGINEER_PACK;
    }
    default:
      return [];
  }
}

export async function getScenarioById(scenarioId: string): Promise<CodebaseScenario | null> {
  const roles: ComprehensionRoleId[] = [
    "backend-engineer",
    "frontend-developer",
    "full-stack-sde",
    "ml-data-engineer",
    "devops-cloud-engineer",
    "cloud-sre",
    "data-analyst",
    "mobile-app-developer",
    "cybersecurity-systems-engineer",
  ];

  for (const role of roles) {
    const pack = await getScenariosByRole(role);
    const found = pack.find((s) => s.id === scenarioId);
    if (found) return found;
  }

  return null;
}

export async function getAllScenariosList(): Promise<CodebaseScenario[]> {
  const roles: ComprehensionRoleId[] = [
    "backend-engineer",
    "frontend-developer",
    "full-stack-sde",
    "ml-data-engineer",
    "devops-cloud-engineer",
    "cloud-sre",
    "data-analyst",
    "mobile-app-developer",
    "cybersecurity-systems-engineer",
  ];

  const all: CodebaseScenario[] = [];
  for (const role of roles) {
    const pack = await getScenariosByRole(role);
    all.push(...pack);
  }
  return all;
}
