"use client";

import { S } from "@/lib/styles";
import { AreaNode, AreaPick, unitsOf } from "@/lib/areas";

// 학생 출제 범위 선택 — 교과 → 단원 두 단계 (배틀·문제풀이 공통)
//  · 교과가 하나뿐이면 교과 칸은 숨기고 단원 칸만
//  · 고른 교과의 단원이 하나뿐이면 단원 칸은 숨김
//  · pick이 null이면 "먼저 골라주세요" 상태(문제풀이에서 사용)
interface Props {
  tree: AreaNode[];
  pick: AreaPick | null;
  onChange: (p: AreaPick) => void;
  requirePick?: boolean;
}

const sel = { ...S.input, marginBottom: 0, flex: 1, minWidth: 0, padding: "8px 10px", fontSize: 12 };
const lab = { fontSize: 11, color: "#5b7a99", flexShrink: 0, width: 28 } as const;

export function areaPickerVisible(tree: AreaNode[]) {
  return tree.length > 1 || (tree.length === 1 && unitsOf(tree, tree[0].subject).length > 1);
}

export default function AreaPicker({ tree, pick, onChange, requirePick = false }: Props) {
  if (!areaPickerVisible(tree)) return null;
  const single = tree.length === 1;
  const subject = single ? tree[0].subject : pick?.subject ?? null;
  const units = subject ? unitsOf(tree, subject) : [];
  const waiting = requirePick && pick === null;
  return (
    <div style={{ display: "grid", gap: 6, margin: "8px 0", textAlign: "left" }}>
      {!single && (
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={lab}>교과</span>
          <select
            value={subject === null ? "__pick" : subject}
            onChange={(e) => onChange({ subject: e.target.value, unit: "" })}
            style={{ ...sel, borderColor: waiting ? "#4b7bec" : undefined }}
          >
            {subject === null && <option value="__pick" disabled>— 교과를 먼저 골라주세요 —</option>}
            <option value="">전체 교과 섞어서</option>
            {tree.map((n) => <option key={n.subject} value={n.subject}>{n.subject}</option>)}
          </select>
        </div>
      )}
      {subject && units.length > 1 && (
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={lab}>단원</span>
          <select
            value={single && pick === null ? "__pick" : pick?.unit ?? ""}
            onChange={(e) => onChange({ subject, unit: e.target.value })}
            style={{ ...sel, borderColor: waiting ? "#4b7bec" : undefined }}
          >
            {single && pick === null && <option value="__pick" disabled>— 단원을 먼저 골라주세요 —</option>}
            <option value="">{single ? "전체 단원 섞어서" : `${subject} 전체`}</option>
            {units.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}
