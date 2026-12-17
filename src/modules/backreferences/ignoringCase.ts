const SURROGATE_PAIR = /[\ud800-\udbff][\udc00-\udfff]/g;

function findsIgnoringCase(
  text: string,
  part: string,
  isUnicode: boolean,
  gap: string
) {
  const characters = isUnicode
    ? part.replace(SURROGATE_PAIR, "_").length
    : part.length;
  return new RegExp(
    "^([\\s\\S]{" + String(characters) + "})\\n" + gap + "\\1",
    isUnicode ? "iu" : "i"
  ).test(part + "\n" + text);
}

export const startsWithIgnoringCase = (
  text: string,
  prefix: string,
  isUnicode: boolean
) => findsIgnoringCase(text, prefix, isUnicode, "");

export const includesIgnoringCase = (
  text: string,
  part: string,
  isUnicode: boolean
) => findsIgnoringCase(text, part, isUnicode, "[\\s\\S]*?");
