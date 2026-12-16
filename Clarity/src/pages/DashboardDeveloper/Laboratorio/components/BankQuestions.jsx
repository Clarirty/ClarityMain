import React, { useState } from "react";
import { Disclosure, InlineEmpty, Tabs, Tag } from "@/components/ui";
import { Flag } from "lucide-react";
import { plural } from "@/lib/plural";
import QuestionCard from "./QuestionCard";
import { groupBySkill } from "../utils/bankLabels";

/**
 * Preguntas de un banco: se elige la variante, se agrupan por competencia (cada una se despliega) y se puede ver solo lo
 * marcado. Con muchas preguntas, lo difícil es ubicarse: por eso la lista nunca aparece completa de golpe.
 */
const BankQuestions = ({ variants, onFlag, isBusy }) => {
  const [variantNo, setVariantNo] = useState(variants[0]?.variantNo ?? 1);
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [openSkills, setOpenSkills] = useState({});
  const variant = variants.find(item => item.variantNo === variantNo) ?? variants[0];

  if (!variant) return <InlineEmpty>Aún no hay variantes.</InlineEmpty>;

  const flaggedCount = variant.questions.filter(question => question.flagged).length;
  const visible = onlyFlagged ? variant.questions.filter(question => question.flagged) : variant.questions;
  const groups = groupBySkill(visible);
  // Por defecto solo se abre la primera competencia (o todas, si se filtra por marcadas).
  const isOpen = (skillId, index) => openSkills[`${variant.variantNo}:${skillId}`] ?? (onlyFlagged || index === 0);
  const setAll = open => setOpenSkills(Object.fromEntries(groups.map(group => [`${variant.variantNo}:${group.skillId}`, open])));

  return (
    <div className="bank-questions-tab">
      <div className="bank-questions-tab__controls">
        <Tabs
          size="sm" ariaLabel="Variante"
          tabs={variants.map(item => ({ id: String(item.variantNo), label: `Variante ${item.variantNo}`, count: item.questions.length }))}
          activeTab={String(variant.variantNo)} onChange={id => { setVariantNo(Number(id)); setOnlyFlagged(false); }}
        />
        <div className="bank-questions-tab__filters">
          <button type="button" className={`bank-filter${onlyFlagged ? " is-active" : ""}`} aria-pressed={onlyFlagged} onClick={() => setOnlyFlagged(!onlyFlagged)} disabled={flaggedCount === 0 && !onlyFlagged}>
            <Flag size={14} /> Solo marcadas ({flaggedCount})
          </button>
          <button type="button" className="bank-filter" onClick={() => setAll(true)}>Expandir todo</button>
          <button type="button" className="bank-filter" onClick={() => setAll(false)}>Contraer todo</button>
        </div>
      </div>

      {groups.length === 0 ? <InlineEmpty>Esta variante todavía no tiene preguntas.</InlineEmpty> : (
        <div className="bank-questions-tab__groups">
          {groups.map((group, index) => {
            const flagged = group.questions.filter(question => question.flagged).length;
            return (
              <Disclosure
                key={group.skillId} title={group.skillName} open={isOpen(group.skillId, index)}
                onToggle={open => setOpenSkills(previous => ({ ...previous, [`${variant.variantNo}:${group.skillId}`]: open }))}
                meta={<>{flagged > 0 && <Tag tone="warning">{plural(flagged, "marcada", "marcadas")}</Tag>}{plural(group.questions.length, "pregunta", "preguntas")}</>}
              >
                <ol className="bank-question-list">
                  {group.questions.map(question => (
                    <QuestionCard key={question.id} question={question} number={variant.questions.indexOf(question) + 1} onFlag={onFlag} flagging={isBusy(`flag:${question.id}`)} />
                  ))}
                </ol>
              </Disclosure>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default BankQuestions;
