const EACH_UNIT = /[\s\S]/g;

const escapedUnit = (unit: string) =>
  "\\u" + ("000" + unit.charCodeAt(0).toString(16)).slice(-4);

export default (text: string, flags: string) =>
  new RegExp(text.replace(EACH_UNIT, escapedUnit), flags);
