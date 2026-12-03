import type { Difficulty, Inventory } from "@/lib/game";

// API 응답 형태 (클라이언트 공용)
export interface StudentData {
  id: string;
  nickname: string;
  points: number;
  inventory: Inventory;
  hp: number;
  level: number;
  xp: number;
}

// 일일 카운터 (자정 Asia/Seoul 리셋, 명세 §4.7)
export interface DayInfo {
  quizDone: boolean;
  encUsed: number;
  solveCount: number;
  battleUsed: number;
  exploreLimit: number;
  solveLimit: number;
  battleLimit: number;
}

// 배틀 포켓몬 시스템 (M4/M5)
export interface GameInfo {
  starter: number | null;
  battlePid: number;
  battleShiny?: boolean; // M12: 배틀 포켓몬을 이로치 모습으로 출전
  wins: Record<string, number>;
  evoCount: number;
  dexRewards: number[]; // 수령한 도감 달성 보상 임계값 목록
}

export interface ClassSettings {
  moveDiff: boolean;
  gens?: number[]; // 등장 포켓몬 세대(1~9). 없으면 1세대만
  allowStudentSubject?: boolean; // 학생이 배틀 출제 과목/단원을 고를 수 있는지 (기본 false)
  exploreLimit?: number;
  solveLimit?: number;
  battleLimit?: number;
  timerOn?: boolean;
  timeScale?: number;
}

export interface ClassInfo {
  name: string;
  class_code: string;
  settings: ClassSettings;
  scope?: StudyScope | null; // 선생님이 정해 준 이 학생의 공부 범위 (없으면 반 전체)
}

export interface StudyScope { tags: string[]; group: string | null; color: string | null }

export interface ApiQuestion {
  id: string;
  body: string;
  options: string[];
  answer_idx: number;
  difficulty: Difficulty;
  tag: string;
  last?: "none" | "wrong" | "correct"; // 이 학생의 최신 결과(똑똑한 출제 가중치용)
  passage_id?: string | null;          // 딸린 지문 (내용은 /api/question/media 로 따로 받음)
  has_svg?: boolean;                   // 문제 그림이 있는지
  read_len?: number;                   // 읽을 글 길이(지문+문제)
  mw?: number;                         // 맞춤 출제 가중치(성취기준 숙달 상태) — 없으면 1
}

// 학습경로 2-2 C — 학생 자신의 성취기준 진행도·추천 단원 (/api/student/mastery)
export type UnitStatus = "passed" | "learning" | "help" | "none";
export interface UnitMastery { tag: string; st: UnitStatus; total: number; passed: number; help: number; learning: number }
export interface StudentMastery {
  units: UnitMastery[];
  recommend: { tag: string; reason: string }[];
  summary: { passed: number; learning: number; help: number; total: number };
}

// 지문 (출처 포함) — 학생 화면용
export interface PassageData { id: string; title: string; body: string; source: string; svg: string | null }
export interface QuestionMediaData { svg: string | null; passage: PassageData | null }

// 문제풀이 탭용: 정답 인덱스를 클라이언트에 노출하지 않는다 (포인트가 걸려 있어서)
export interface SolveQuestion {
  id: string;
  body: string;
  options: string[];
  difficulty: Difficulty;
  tag: string;
  type?: string; // "multiple"(기본) | "short"(단답형)
  svg?: string | null;            // 문제 그림
  passage?: PassageData | null;   // 딸린 지문
}
