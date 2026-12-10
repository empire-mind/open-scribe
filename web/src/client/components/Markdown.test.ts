import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "./Markdown";

const render = (text: string) =>
  renderToStaticMarkup(createElement(Markdown, { text }));

describe("Markdown tables", () => {
  it("renders a header row, a rule and rows as a table", () => {
    const html = render(
      [
        "## Metrics",
        "| Metric | Value |",
        "| --- | ---: |",
        "| Paying teams | **1,200** |",
        "| Runway | 26 months |",
        "",
        "After the table.",
      ].join("\n"),
    );
    expect(html).toContain(
      '<div class="o-md-table"><table><thead><tr><th>Metric</th><th>Value</th></tr></thead>',
    );
    expect(html).toContain(
      "<tr><td>Paying teams</td><td><strong>1,200</strong></td></tr>",
    );
    expect(html).toContain("<tr><td>Runway</td><td>26 months</td></tr>");
    expect(html).toContain("<p>After the table.</p>");
    expect(html).not.toContain("|");
  });

  it("gives a short row empty cells, and drops cells past the header", () => {
    const html = render("| A | B |\n|---|---|\n| one |\n| x | y | z |");
    expect(html).toContain("<tr><td>one</td><td></td></tr>");
    expect(html).toContain("<tr><td>x</td><td>y</td></tr>");
  });

  it("leaves pipes without a rule under them as text", () => {
    expect(render("| not | a table |")).toBe(
      '<div class="o-md"><p>| not | a table |</p></div>',
    );
  });

  it("ends the table at the first line that isn't a row", () => {
    const html = render("| A |\n|---|\n| 1 |\n- a bullet");
    expect(html).toContain("<tbody><tr><td>1</td></tr></tbody>");
    expect(html).toContain("<span>a bullet</span>");
  });
});
