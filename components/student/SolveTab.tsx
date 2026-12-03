"use client";

import { useEffect, useState } from "react";
import { S } from "@/lib/styles";
import { DIFF, SOLVE_REWARD } from "@/lib/game";
import { SFX } from "@/lib/sound";
import { StudentData, DayInfo, SolveQuestion , StudentMastery } from "@/lib/types";
import MathText from "@/components/MathText";
import AreaPicker, { areaPickerVisible } from "@/components/student/AreaPicker";
import { AreaNode, AreaPick } from "@/lib/areas";
import { PassageBox, SvgImage } from "@/components/student/QuestionMedia";

interface Props {
  student: StudentData;
  setStudent: (s: StudentData) => void;
  day: DayInfo;
  setDay: (d: DayInfo) => void;
  allowSubject?: boolean;
  mastery?: StudentMastery | null; // 학습경로 2-2 C: 추천 단원·진행도 // 교사 설정: 학생이 출제 영역(과목·단원)을 고를 수 있는지
}

interface Result { stdPassed?: { code: string; text: string; reward: number } | null; correct: boolean; answer_idx: number; answerText?: string; reward: number; level: number; levelBonus: number }

// 문제풀이 (명세 §4.5): 정답 +20P, 하루 한도까지. 출제·채점은 전부 서버. (단답형 지원)
export default function SolveTab({ student, setStudent, day, setDay, allowSubject = false, mastery }: Props) {
  const [q, setQ] = useState<SolveQuestion | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [sel, setSel] = useState<number | null>(null); // 선택→제출 2단계(제출 전 선택)
  const [input, setInput] = useState("");   // 단답형 입력
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const isShort = q?.type === "short";
  // 출제 범위 선택(교과 → 단원, 교사가 허용한 학급만) — 목록은 서버가 이 학생이 받을 수 있는 문제로 만든다
  const [tree, setTree] = useState<AreaNode[]>([]);
  // pick: null = 아직 안 고름(문제 받기 잠김), subject/unit "" = 전체
  const [pick, setPick] = useState<AreaPick | null>(null);
  const [areasReady, setAreasReady] = useState(!allowSubject);
  useEffect(() => {
    if (!allowSubject) { setTree([]); setPick(null); setAreasReady(true); return; }
    setAreasReady(false);
    fetch("/api/solve/question")
      .then((r) => r.json())
      .then((d) => setTree(d.allowed && Array.isArray(d.tree) ? d.tree : []))
      .catch(() => setTree([]))
      .finally(() => setAreasReady(true));
  }, [allowSubject]);
  const mustPick = allowSubject && areaPickerVisible(tree); // 범위를 먼저 골라야 문제를 받을 수 있음
  const needPick = mustPick && pick === null;
  const areaPicker = mustPick ? <AreaPicker tree={tree} pick={pick} onChange={setPick} requirePick mastery={mastery} /> : null;

  const left = Math.max(0, day.solveLimit - day.solveCount);

  async function next() {
    if (busy || !areasReady || needPick) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/solve/question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mustPick && pick ? { subject: pick.subject, unit: pick.unit } : {}),
      });
      const data = await res.json();
      if (!res.ok) { setErr(data.error ?? "문제를 받지 못했어요."); return; }
      setQ(data.question);
      setPicked(null);
      setSel(null);
      setInput("");
      setResult(null);
    } catch {
      setErr("연결에 실패했어요. 다시 시도해주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(payload: { chosen_idx?: number; text?: string }) {
    if (!q || result || busy) return;
    setBusy(true);
    if (payload.chosen_idx != null) setPicked(payload.chosen_idx);
    try {
      const res = await fetch("/api/solve/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question_id: q.id, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) { setErr(data.error ?? "채점에 실패했어요."); setPicked(null); return; }
      setResult(data);
      if (data.correct) SFX.correct(); else SFX.wrong();
      setStudent({ ...student, points: data.points, xp: data.xp, level: data.level });
      setDay({ ...day, solveCount: data.solveCount });
    } catch {
      setErr("연결에 실패했어요. 다시 시도해주세요.");
      setPicked(null);
    } finally {
      setBusy(false);
    }
  }

  if (!q)
    return (
      <div style={{ ...S.panel, textAlign: "center", padding: 32 }}>
        <div style={{ fontSize: 15, marginBottom: 4 }}>문제풀이</div>
        <div style={{ fontSize: 11, color: "#5b7a99", marginBottom: 6 }}>
          정답 1개당 +{SOLVE_REWARD}P · 오늘 {day.solveCount}/{day.solveLimit} 문제
        </div>
        {err && <div style={{ ...S.warn, textAlign: "left" }}>{err}</div>}
        {left > 0 && areaPicker}
        {left > 0 ? (
          <button onClick={next} disabled={busy || !areasReady || needPick} style={{ ...S.primaryBtn, marginTop: 8, opacity: !areasReady || needPick ? 0.45 : 1 }}>
            {busy ? "출제 중..." : !areasReady ? "불러오는 중..." : needPick ? "공부할 범위를 먼저 골라주세요" : "문제 받기"}
          </button>
        ) : (
          <div style={{ fontSize: 12, color: "#5b7a99", padding: 8 }}>
            오늘의 문제풀이를 모두 마쳤어요! 내일 또 만나요.
          </div>
        )}
      </div>
    );

  return (
    <div style={S.panel}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <span style={{ fontSize: 10, padding: "2px 9px", borderRadius: 8, background: DIFF[q.difficulty].bg, color: DIFF[q.difficulty].fg }}>
          {DIFF[q.difficulty].label} · {q.tag}
        </span>
        <span style={{ fontSize: 11, color: "#5b7a99" }}>{day.solveCount}/{day.solveLimit} 문제</span>
      </div>

      {q.passage && <PassageBox passage={q.passage} />}
      {q.svg && <SvgImage svg={q.svg} />}
      <div style={{ fontSize: 14, lineHeight: 1.6, marginBottom: 14, whiteSpace: "pre-wrap" }}><MathText>{q.body}</MathText></div>

      {isShort ? (
        <div>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && input.trim() && !result) submit({ text: input }); }}
            disabled={!!result || busy}
            placeholder="정답을 입력하세요"
            style={{ ...S.input, marginBottom: 8, textAlign: "center" }}
          />
          {!result && (
            <button onClick={() => input.trim() && submit({ text: input })} disabled={busy || !input.trim()} style={{ ...S.primaryBtn, width: "100%", opacity: input.trim() ? 1 : 0.5 }}>
              정답 제출
            </button>
          )}
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gap: 8 }}>
            {q.options.map((opt, i) => {
              const isAns = result && i === result.answer_idx;
              const isWrongPick = result && picked === i && !isAns;
              const on = !result && sel === i;
              return (
                <button
                  key={i}
                  onClick={() => !result && setSel(i)}
                  disabled={busy || !!result}
                  style={{
                    ...S.choiceBtn,
                    textAlign: "left",
                    background: isAns ? "#dbf6e3" : isWrongPick ? "#fddede" : on ? "#eaf0ff" : (S.choiceBtn.background as string),
                    borderColor: isAns ? "#34c759" : isWrongPick ? "#ff3b30" : on ? "#4b7bec" : "var(--line)",
                    fontWeight: on ? 700 : 600,
                  }}
                >
                  {i + 1}. <MathText>{opt}</MathText>
                </button>
              );
            })}
          </div>
          {!result && (
            <button
              onClick={() => sel != null && submit({ chosen_idx: sel })}
              disabled={busy || sel == null}
              style={{ ...S.primaryBtn, width: "100%", marginTop: 10, opacity: sel == null ? 0.45 : 1 }}
            >
              {sel == null ? "답을 골라주세요" : "정답 제출"}
            </button>
          )}
        </>
      )}

      {result && (
        <div style={{ textAlign: "center", marginTop: 12, animation: "pop 0.3s ease-out" }}>
          <div style={{ fontSize: 14, color: result.correct ? "#34c759" : "#ff3b30" }}>
            {result.correct ? `정답! +${result.reward}P +2XP` : isShort ? `아쉬워요! 정답: ${result.answerText}` : "아쉬워요! 정답을 확인하세요."}
          </div>
          {result.stdPassed && (
            <div style={{ fontSize: 12.5, color: "#7b5410", background: "#fff7e0", border: "1px solid #f6d27a", borderRadius: 10, padding: "6px 10px", marginTop: 6, lineHeight: 1.5 }}>
              🏅 <b>성취기준 통과!</b> +{result.stdPassed.reward}P
              {result.stdPassed.text && <div style={{ fontSize: 11, color: "#8a6d2b" }}>{result.stdPassed.text}</div>}
            </div>
          )}
          {result.levelBonus > 0 && (
            <div style={{ fontSize: 13, color: "#eaa300", marginTop: 4 }}>
              🎉 레벨 업! Lv.{result.level} — 보상 +{result.levelBonus}P
            </div>
          )}
          {left > 0 && areaPicker}
          {left > 0 ? (
            <button onClick={next} disabled={busy} style={{ ...S.primaryBtn, marginTop: 10, padding: "9px 18px", fontSize: 13 }}>
              다음 문제 ({left}문제 남음)
            </button>
          ) : (
            <div style={{ fontSize: 11, color: "#5b7a99", marginTop: 8 }}>
              오늘의 문제풀이 완료! 내일 또 만나요.
            </div>
          )}
        </div>
      )}
      {err && <div style={S.warn}>{err}</div>}
    </div>
  );
}
