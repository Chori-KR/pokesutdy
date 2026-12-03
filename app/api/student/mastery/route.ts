import { NextRequest, NextResponse } from "next/server";
import { requireStudent, getClassSettings } from "@/lib/api";
import { normalizeLibSettings, scopeOf } from "@/lib/libraryShared";
import { unitStdsMap } from "@/lib/library";
import { studentMastery } from "@/lib/masteryServe";
import type { StudentMastery, UnitMastery } from "@/lib/types";

// 학습경로 2-2 C — 학생 자신의 성취기준 진행도와 추천 단원.
// 단원 = 학생의 공부 범위(없으면 반에서 켠 기본 문제 단원) 중 성취기준이 있는 단원.
export async function GET(req: NextRequest) {
  const auth = await requireStudent(req);
  if (auth instanceof NextResponse) return auth;
  const { supa, student } = auth;
  const { lib } = await getClassSettings(supa, student.class_id);
  const scope = scopeOf(lib, student.id);
  const tags = scope ? scope.tags : normalizeLibSettings(lib).libUnits;
  const { stds, order } = unitStdsMap();
  const cells = await studentMastery(supa, student.id);

  const units: UnitMastery[] = [];
  for (const tag of new Set(tags)) {
    const list = stds.get(tag) ?? [];
    if (!list.length) continue;
    let passed = 0, help = 0, learning = 0;
    for (const c of list) {
      const st = cells[c]?.st ?? "none";
      if (st === "passed") passed++; else if (st === "help") help++; else if (st === "learning") learning++;
    }
    const st = help > 0 ? "help" : passed === list.length ? "passed" : passed + learning > 0 ? "learning" : "none";
    units.push({ tag, st, total: list.length, passed, help, learning });
  }
  units.sort((a, b) => (order.get(a.tag) ?? 1e9) - (order.get(b.tag) ?? 1e9));

  // 추천: 도움 필요가 있는 단원 → 공부 중인데 통과가 적은 단원 → 아직 안 해 본 첫 단원
  const helpU = units.filter((u) => u.st === "help").sort((a, b) => b.help - a.help);
  const learnU = units.filter((u) => u.st === "learning").sort((a, b) => a.passed / a.total - b.passed / b.total);
  const noneU = units.filter((u) => u.st === "none");
  const recommend = helpU.length ? helpU.slice(0, 2).map((u) => ({ tag: u.tag, reason: `도움 필요 ${u.help}개` }))
    : learnU.length ? learnU.slice(0, 2).map((u) => ({ tag: u.tag, reason: `통과 ${u.passed}/${u.total}` }))
    : noneU.length ? [{ tag: noneU[0].tag, reason: "새로 시작" }] : [];

  // 진행도: 범위가 있으면 범위 전체, 없으면 풀어 본 단원만(켠 단원 전체로 세면 너무 커서)
  const counted = scope ? units : units.filter((u) => u.st !== "none");
  const summary = counted.reduce((s, u) => ({ passed: s.passed + u.passed, learning: s.learning + u.learning, help: s.help + u.help, total: s.total + u.total }),
    { passed: 0, learning: 0, help: 0, total: 0 });

  const out: StudentMastery = { units, recommend, summary };
  return NextResponse.json(out);
}
