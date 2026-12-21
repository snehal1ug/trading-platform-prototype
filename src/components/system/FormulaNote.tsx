interface FormulaNoteProps {
  formula: string;
  inputs?: string;
  label?: string;
}

/** Shows the exact calculation inputs and formula so no number is a black box. */
export function FormulaNote({ formula, inputs, label = "Formula" }: FormulaNoteProps) {
  return (
    <div className="formula-note">
      <span className="formula-note__tag">{label}</span>
      <code className="formula-note__formula">{formula}</code>
      {inputs ? <span className="formula-note__inputs">{inputs}</span> : null}
    </div>
  );
}
