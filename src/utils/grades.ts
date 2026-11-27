import type { EvalConfig, GradeRecord } from '../types';

export interface AverageComputation {
  average: number | null;
  weightedSum: number;
  totalCoeff: number;
  effectiveEval3: number | null;
  pendingBonus: boolean;
  formulaText: string;
}

/**
 * Règle métier exacte :
 * - Chaque classe dispose de 4 évaluations (vides initialement).
 * - Un compteur de points +/- (`bonusPoints`) s'ajoute à l'Évaluation 3 lorsqu'elle est saisie
 *   (sinon il reste en attente pour être compté ultérieurement avec Évaluation 3).
 * - La moyenne compte la somme des évaluations cochées en haut parmi les 3 premières (coeff 1 chacune)
 *   + 2 * la 4ème évaluation (coeff 2).
 */
export function computeStudentAverage(
  grade: Pick<GradeRecord, 'eval1' | 'eval2' | 'eval3' | 'eval4' | 'bonusPoints'> | undefined,
  config: Pick<EvalConfig, 'includeEval1' | 'includeEval2' | 'includeEval3'>
): AverageComputation {
  if (!grade) {
    return {
      average: null,
      weightedSum: 0,
      totalCoeff: 0,
      effectiveEval3: null,
      pendingBonus: false,
      formulaText: 'Aucune note saisie',
    };
  }

  const effectiveEval3 =
    grade.eval3 !== null ? Math.max(0, Number((grade.eval3 + grade.bonusPoints).toFixed(2))) : null;
  const pendingBonus = grade.eval3 === null && grade.bonusPoints !== 0;

  let weightedSum = 0;
  let totalCoeff = 0;
  const parts: string[] = [];

  if (config.includeEval1 && grade.eval1 !== null) {
    weightedSum += grade.eval1;
    totalCoeff += 1;
    parts.push(`É1(${formatNum(grade.eval1)})`);
  }
  if (config.includeEval2 && grade.eval2 !== null) {
    weightedSum += grade.eval2;
    totalCoeff += 1;
    parts.push(`É2(${formatNum(grade.eval2)})`);
  }
  if (config.includeEval3 && effectiveEval3 !== null) {
    weightedSum += effectiveEval3;
    totalCoeff += 1;
    if (grade.bonusPoints !== 0) {
      const sign = grade.bonusPoints > 0 ? '+' : '';
      parts.push(`É3(${formatNum(grade.eval3!)}${sign}${formatNum(grade.bonusPoints)})`);
    } else {
      parts.push(`É3(${formatNum(effectiveEval3)})`);
    }
  }
  if (grade.eval4 !== null) {
    weightedSum += 2 * grade.eval4;
    totalCoeff += 2;
    parts.push(`2×É4(${formatNum(grade.eval4)})`);
  }

  const average = totalCoeff > 0 ? Number((weightedSum / totalCoeff).toFixed(2)) : null;
  const formulaText =
    totalCoeff > 0
      ? `(${parts.join(' + ')}) / ${totalCoeff} = ${average!.toFixed(2)}/20`
      : 'Aucune évaluation comptée saisie';

  return {
    average,
    weightedSum: Number(weightedSum.toFixed(2)),
    totalCoeff,
    effectiveEval3,
    pendingBonus,
    formulaText,
  };
}

export function formatNum(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
}

export function formatGrade(value: number | null): string {
  if (value === null || Number.isNaN(value)) return '—';
  return value.toFixed(2).replace(/\.00$/, '');
}

export function getAppreciationFromAverage(avg: number | null): string {
  if (avg === null) return 'En cours';
  if (avg >= 16) return 'Très bien';
  if (avg >= 14) return 'Bien';
  if (avg >= 12) return 'Assez bien';
  if (avg >= 10) return 'Passable';
  return 'Insuffisant';
}

export function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(2));
  }
  return Number(sorted[mid].toFixed(2));
}
