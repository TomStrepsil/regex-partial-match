export function withoutHiddenGroups(
  match: RegExpExecArray | null,
  hiddenGroups: readonly number[],
  groupsAtEach: number
) {
  if (match === null) return null;
  for (let index = hiddenGroups.length - 1; index >= 0; index--) {
    match.splice(hiddenGroups[index], groupsAtEach);
    match.indices?.splice(hiddenGroups[index], groupsAtEach);
  }
  return match;
}
