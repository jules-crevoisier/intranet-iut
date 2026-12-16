/** Accorde un mot selon le nombre : 0 et 1 au singulier, au-delà au pluriel (règle française). */
export function pluriel(n: number, singulier: string, plur: string = `${singulier}s`): string {
  return Math.abs(n) >= 2 ? plur : singulier;
}

/** « 3 séances », « 1 séance », « 0 séance ». */
export function compter(n: number, singulier: string, plur?: string): string {
  return `${n} ${pluriel(n, singulier, plur)}`;
}
