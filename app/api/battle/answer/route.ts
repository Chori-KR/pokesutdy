import { NextRequest, NextResponse } from "next/server";
import { requireStudent, jsonError, insertAnswerLog } from "@/lib/api";
import { loadGradable, bumpQuestionStats } from "@/lib/questionServe";
import { applyXp } from "@/lib/game";
import { rewardStdPass } from "@/lib/masteryServe";

// 배틀 답안 기록 — 서버가 정답을 대조해 통계(tries/wrong)와
// 정답당 +2XP(승패 무관)를 권위 있게 반영한다.
// M6: 레벨업 시 보상 포인트(+100P, 5의 배수 레벨 +500P)도 함께 지급.
// chosen_idx: 0~3, 시간 초과는 null.
export async function POST(req: NextRequest) {
  const auth = await requireStudent(req);
  if (auth instanceof NextResponse) return auth;
  const { supa, student } = auth;

  const body = await req.json().catch(() => null);
  const questionId = String(body?.question_id ?? "");
  const chosenIdx =
    body?.chosen_idx === null || body?.chosen_idx === undefined
      ? null
      : Number(body.chosen_idx);
  if (!questionId) return jsonError(400, "question_id가 필요해요.");

  const q = await loadGradable(supa, student.class_id, questionId); // 우리 반 문제 또는 기본 문제
  if (!q) return jsonError(404, "문제를 찾을 수 없어요.");

  const correct = chosenIdx !== null && chosenIdx === q.answer_idx;

  const updates: Promise<unknown>[] = [
    bumpQuestionStats(supa, q, correct),
    insertAnswerLog(supa, { student_id: student.id, question_id: q.id, correct, context: "battle" }, q),
  ];

  let xp = student.xp;
  let level = student.level;
  let points = student.points;
  let levelBonus = 0;
  if (correct) {
    const g = applyXp(student, 2);
    xp = g.xp;
    level = g.level;
    levelBonus = g.levelBonus;
    points = student.points + levelBonus;
    updates.push(
      Promise.resolve(supa.from("students").update({ xp, level, points }).eq("id", student.id))
    );
  }
  await Promise.all(updates);

  // 학습경로 2-2 C: 정답으로 성취기준을 처음 통과하면 보상
  let stdPassed = null;
  if (correct) ({ points, stdPassed } = await rewardStdPass(supa, student.id, q, points));

  return NextResponse.json({ correct, answer_idx: q.answer_idx, xp, level, points, levelBonus, stdPassed });
}
