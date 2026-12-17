const SURROGATE_PAIR = /[\ud800-\udbff]([\udc00-\udfff])/g;

export default function oneUnitPerCharacter(text: string, isUnicode: boolean) {
  return isUnicode ? text.replace(SURROGATE_PAIR, "$1") : text;
}
