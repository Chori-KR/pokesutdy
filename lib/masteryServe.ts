import { SupabaseClient } from "@supabase/supabase-js";
import { isMissingColumn } from "@/lib/api";
import { getLibrary } from "@/lib/library";
import { textKey } from "@/lib/bankImport";
import { isLibId } from "@/lib/libraryShared";
import { Attempt, computeMastery, Level, MasteryCell } from "@/lib/mastery";

// 학습경로 2-2 — 학생 한 명의 성취기준 숙달 상태를 서버에서 구하고, 출제 가중치로 쓴다.
// (교사용 현황표 /api/teacher/mastery 와 같은 규칙: 기본 문제 → 성취기준, 우리 반에 복사된 기본 문제·지운 문제는
//  같은 단원·같은 본문의 기본 문제로 찾아 연결)

// 문제 → 성취기준 코드
export function stdOf(q: { id: string; tag?: string | null; body?: string | null }): string | null {
  const lib = getLibrary();
  if (isLibId(q.id)) return lib.byId.get(q.id)?.standard ?? null;
  if (!q.tag || !q.body) return null;
  return lib.byBody.get(`${q.tag}|${textKey(q.body)}`)?.standard ?? null;
}

type Log = { question_id: string | null; lib_qid?: string | null; q_tag?: string | null; q_body?: string | null; correct: boolean; created_at: string };

// 한 학생의 최근 풀이 기록(최대 limit개) → 성취기준별 시도 목록
export async function studentAttempts(supa: SupabaseClient, studentId: string, limit = 3000): Promise<Attempt[]> {
  const logs: Log[] = [];
  let cols = "question_id, lib_qid, q_tag, q_body, correct, created_at";
  for (let from = 0; from < limit; from += 1000) {
    const to = Math.min(limit, from + 1000) - 1;
    let { data, error } = await supa.from("answer_logs").select(cols).eq("student_id", studentId)
      .order("created_at", { ascending: false }).order("id").range(from, to);
    if (error && isMissingColumn(error)) {
      cols = "question_id, correct, created_at";
      ({ data, error } = await supa.from("answer_logs").select(cols).eq("student_id", studentId)
        .order("created_at", { ascending: false }).order("id").range(from, to));
    }
    const rows = (data ?? []) as unknown as Log[];
    logs.push(...rows);
    if (rows.length < to - from + 1) break;
  }
  // 우리 반 문제(복사된 기본 문제)의 단원·본문
  const lib = getLibrary();
  const ownIds = [...new Set(logs.filter((l) => !l.lib_qid && l.question_id).map((l) => l.question_id!))];
  const own = new Map<string, { tag: string; body: string }>();
  for (let i = 0; i < ownIds.length; i += 200) {
    const { data } = await supa.from("questions").select("id, tag, body").in("id", ownIds.slice(i, i + 200));
    for (const q of data ?? []) own.set(q.id as string, { tag: q.tag as string, body: q.body as string });
  }
  const out: Attempt[] = [];
  for (const l of logs) {
    const lq = l.lib_qid ? lib.byId.get(l.lib_qid)
      : l.question_id && own.has(l.question_id) ? lib.byBody.get(`${own.get(l.question_id)!.tag}|${textKey(own.get(l.question_id)!.body)}`)
      : l.q_tag && l.q_body ? lib.byBody.get(`${l.q_tag}|${textKey(l.q_body)}`) : undefined;
    if (lq?.standard) out.push({ std: lq.standard, level: lq.difficulty as Level, correct: !!l.correct, at: String(l.created_at) });
  }
  return out;
}

export async function studentMastery(supa: SupabaseClient, studentId: string, limit?: number): Promise<Record<string, MasteryCell>> {
  return computeMastery(await studentAttempts(supa, studentId, limit));
}

// 맞춤 출제 가중치 (똑똑한 출제 가중치에 곱함)
//   도움 필요 → 더 자주, 쉬운 문제부터 / 공부 중 → 아직 못 맞힌 수준을 조금 더 / 통과 → 가끔 복습 / 아직·성취기준 없음 → 그대로
export function masteryWeight(cell: MasteryCell | undefined, difficulty: string): number {
  if (!cell || cell.st === "none") return 1;
  if (cell.st === "help") return difficulty === "easy" ? 3 : difficulty === "medium" ? 2 : 0.8;
  if (cell.st === "passed") return 0.35;
  const L = difficulty === "easy" ? "E" : difficulty === "medium" ? "M" : "H";
  return cell.lv.includes(L) ? 1.1 : 1.6;
}

// 성취기준을 방금 통과했는지 (정답일 때만 부름) — 통과 보상용
export async function newlyPassed(supa: SupabaseClient, studentId: string, std: string, already: string[]): Promise<boolean> {
  if (already.includes(std)) return false;
  const atts = (await studentAttempts(supa, studentId, 600)).filter((a) => a.std === std);
  return computeMastery(atts)[std]?.st === "passed";
}

// 성취기준 통과 보상 — 정답으로 성취기준을 처음 통과하면 +STD_PASS_REWARD P (한 성취기준당 한 번)
export const STD_PASS_REWARD = 100;
export async function rewardStdPass(
  supa: SupabaseClient, studentId: string, q: { id: string; tag?: string | null; body?: string | null }, points: number,
): Promise<{ points: number; stdPassed: { code: string; text: string; reward: number } | null }> {
  const std = stdOf(q);
  if (!std) return { points, stdPassed: null };
  // 다른 요청(배틀 승리 등)과 겹쳐 게임 상태를 덮어쓰지 않도록 바로 직전에 다시 읽음
  const { data: fresh } = await supa.from("students").select("points, game_state").eq("id", studentId).single();
  const gs = (fresh?.game_state ?? {}) as Record<string, unknown>;
  const done = Array.isArray(gs.passedStds) ? (gs.passedStds as string[]) : [];
  if (!(await newlyPassed(supa, studentId, std, done))) return { points, stdPassed: null };
  const next = Number(fresh?.points ?? points) + STD_PASS_REWARD;
  await supa.from("students").update({ points: next, game_state: { ...gs, passedStds: [...done, std].slice(-1000) } }).eq("id", studentId);
  const { standardText } = await import("@/lib/library");
  return { points: next, stdPassed: { code: std, text: standardText(std), reward: STD_PASS_REWARD } };
}
