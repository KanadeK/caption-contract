import { renderHtml } from "./html.js";
import { renderJson } from "./json.js";
import { renderSarif } from "./sarif.js";
import { renderStylish } from "./stylish.js";

export function renderReport(report, format = "stylish", options = {}) {
  if (format === "json") {
    return renderJson(report);
  }
  if (format === "sarif") {
    return renderSarif(report);
  }
  if (format === "html") {
    return renderHtml(report);
  }
  if (format !== "stylish") {
    throw new Error(`Unknown report format: ${format}`);
  }
  return renderStylish(report, options);
}

export { renderHtml } from "./html.js";
export { publicFinding, publicReport, renderJson } from "./json.js";
export { renderSarif, toSarif } from "./sarif.js";
export { renderStylish } from "./stylish.js";
