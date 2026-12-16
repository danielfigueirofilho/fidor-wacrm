/** Line stored on the lead card. The team’s own notes stay above it. */
export function simulationNoteLine(code: string): string {
  return `Simulação ${code}`;
}

/**
 * Appends the simulation code under whatever is already in the card notes.
 * A blank note is replaced. Existing text, including a line the team wrote,
 * is kept and the new code goes on the next line.
 */
export function appendSimulationNote(
  notes: string | null | undefined,
  code: string
): string {
  const line = simulationNoteLine(code);
  if (notes == null || notes.trim() === '') return line;
  return `${notes}\n${line}`;
}
