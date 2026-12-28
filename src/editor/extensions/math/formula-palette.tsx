import { useState, memo } from "react";
import { useAppLanguage } from "@/hooks/use-app-language";
import { Button } from "@/components/ui/button";
import { t, type LocaleKey } from "@/utils/lang";
import { mathPresentation } from "./presentation";

type Key = [symbol: string, command: string, name?: LocaleKey];
const fraction: Key = ["\\frac{a}{b}", "\\frac{#@}{#?}", "writing.fraction"];
const root: Key = ["\\sqrt{x}", "\\sqrt{#@}", "writing.squareRoot"];
const power: Key = ["x^2", "#@^{#?}", "writing.power"];
const index: Key = ["x_2", "#@_{#?}", "writing.subscriptKey"];

function matrix(env: string, rows: number, cols: number): Key {
  const row = Array(cols).fill("#?").join("&");
  const command = `\\begin{${env}}${Array(rows).fill(row).join("\\\\")}\\end{${env}}`;
  return [command.replace(/#\?/g, "\\cdot"), command, cols === 1 ? "writing.vectorKey" : "writing.matrixKey"];
}

const groups: { label: LocaleKey; keys: Key[] }[] = [
  { label: "writing.mathBasic", keys: [
    fraction, root, power, index, ["π","\\pi"], ["±","\\pm"], ["×","\\times"], ["∞","\\infty"],
  ] },
  { label: "writing.mathStructure", keys: [
    fraction, root, power, index,
    ["\\int","\\int_{#?}^{#?}#?\\,dx","writing.integral"],
    ["\\sum","\\sum_{#?}^{#?}#?","writing.sumKey"],
    ["\\prod","\\prod_{#?}^{#?}#?","writing.product"],
    ["\\lim","\\lim_{#?\\to #?}#?","writing.limit"],
  ] },
  { label: "writing.mathGreek", keys: [
    ["α","\\alpha"], ["β","\\beta"], ["γ","\\gamma"], ["δ","\\delta"],
    ["θ","\\theta"], ["λ","\\lambda"], ["μ","\\mu"], ["σ","\\sigma"],
    ["π","\\pi"], ["ρ","\\rho"], ["φ","\\phi"], ["ω","\\omega"],
  ] },
  { label: "writing.mathOperators", keys: [
    ["±","\\pm"], ["×","\\times"], ["÷","\\div"], ["≤","\\le"], ["≥","\\ge"],
    ["≠","\\ne"], ["≈","\\approx"], ["→","\\to"], ["∈","\\in"], ["∩","\\cap"], ["∪","\\cup"], ["∞","\\infty"],
  ] },
  { label: "writing.mathMatrix", keys: [
    matrix("pmatrix", 2, 2), matrix("bmatrix", 2, 2), matrix("vmatrix", 2, 2),
    matrix("pmatrix", 3, 3), matrix("bmatrix", 3, 3), matrix("pmatrix", 3, 1),
  ] },
];

export const FormulaPalette = memo(function FormulaPalette({ insert }: { insert(command: string): void }) {
  useAppLanguage();
  const [group, select] = useState(groups[0]);
  return (
    <div role="group" aria-label={t("writing.mathSymbols")}>
      <div className="flex flex-wrap gap-1">
        {groups.map(item => (
          <Button key={item.label} size="xs" variant={item === group ? "secondary" : "ghost"}
            aria-pressed={group === item} onClick={() => select(item)}>{t(item.label)}</Button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {group.keys.map(([label, command, name]) => {
          const hint = name ? t(name) : label;
          const syntax = command.replace(/#[@?]/g, "□");
          return (
            <Button key={command} variant="outline" className="h-11 min-w-11 text-base"
              title={hint + " · " + syntax} aria-label={name ? hint + " " + syntax : label}
              onMouseDown={e => e.preventDefault()} onClick={() => insert(command)}>
              {name ? <span dangerouslySetInnerHTML={{ __html: mathPresentation(label, false).html }} /> : label}
            </Button>
          );
        })}
      </div>
    </div>
  );
});
