// 학생이 고르는 '출제 범위(영역)' — 배틀·문제풀이 공통.
// 태그 "과목·영역(단원)"에서
//   · 출제 중 문제의 과목이 2개 이상이면 과목으로 묶고
//   · 과목이 하나뿐이면(예: 전부 "수학·…") '·' 뒷부분(영역·단원)으로 묶는다.
export const subjectOf = (tag: string | null | undefined) =>
  (String(tag ?? "").split("·")[0] ?? "").trim() || "미분류";

export const unitOf = (tag: string | null | undefined) => {
  const parts = String(tag ?? "").split("·").map((x) => x.trim()).filter(Boolean);
  return parts.length > 1 ? parts.slice(1).join("·") : parts[0] || "미분류";
};

export function areaGrouping(tags: (string | null | undefined)[]) {
  const byUnit = new Set(tags.map(subjectOf)).size <= 1;
  const areaOf = (tag: string | null | undefined) => (byUnit ? unitOf(tag) : subjectOf(tag));
  const areas = [...new Set(tags.map(areaOf))].sort((a, b) => a.localeCompare(b, "ko"));
  return { byUnit, areaOf, areas, label: byUnit ? "영역" : "과목" };
}

// ── 교과 → 단원 두 단계 선택 ──
// 태그 "교과·단원"(예: "수학·초3-4 도형과 측정")을 교과별 단원 목록으로 묶는다.
export interface AreaNode { subject: string; units: string[] }
export interface AreaPick { subject: string; unit: string } // "" = 전체

const byKo = (a: string, b: string) => a.localeCompare(b, "ko", { numeric: true });

export function areaTree(tags: (string | null | undefined)[]): AreaNode[] {
  const m = new Map<string, Set<string>>();
  for (const t of tags) {
    const s = subjectOf(t);
    (m.get(s) ?? m.set(s, new Set()).get(s)!).add(unitOf(t));
  }
  return [...m.entries()].sort(([a], [b]) => byKo(a, b)).map(([subject, us]) => ({ subject, units: [...us].sort(byKo) }));
}

export const matchPick = (tag: string | null | undefined, pick: AreaPick | null | undefined) =>
  !pick || ((!pick.subject || subjectOf(tag) === pick.subject) && (!pick.unit || unitOf(tag) === pick.unit));

// 단원 칸이 필요한지: 그 교과 단원이 2개 이상일 때만 (태그에 '·'가 없으면 교과=단원이라 1개)
export const unitsOf = (tree: AreaNode[], subject: string) =>
  (tree.find((n) => n.subject === subject)?.units ?? []).filter((u) => u !== subject || tree.length === 1);
