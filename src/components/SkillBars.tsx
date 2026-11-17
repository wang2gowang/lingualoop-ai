import { SKILL_LABELS } from "@/lib/cefr";
import type { Skill, SkillScores } from "@/lib/types";
import { cefrToScore } from "@/lib/cefr";

export function SkillBars({ skills }: { skills: SkillScores }) {
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {(Object.keys(skills) as Skill[]).map((skill) => (
        <div key={skill}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginBottom: 6,
              fontSize: 13,
            }}
          >
            <span>{SKILL_LABELS[skill]}</span>
            <strong>{skills[skill]}</strong>
          </div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${cefrToScore(skills[skill])}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
