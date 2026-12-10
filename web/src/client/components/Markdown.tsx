import type { ReactNode } from "react";

/** **bold** and `code` inside a line; everything else stays text. */
function inline(text: string): ReactNode[] {
  return text
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .filter(Boolean)
    .map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={i}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return <code key={i}>{part.slice(1, -1)}</code>;
      }
      return part.replace(/^_(.*)_$/, "$1");
    });
}

/** The cells of a `| a | b |` row. */
function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;

/**
 * The notes are Markdown with headings, bullets (nested by indent, with
 * task boxes), tables and paragraphs; that is all this renders. A table is a
 * header row, a `|---|` rule, then rows.
 */
export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let bullets: { depth: number; text: string; done: boolean | null }[] = [];
  const flush = () => {
    if (!bullets.length) return;
    blocks.push(
      <ul key={blocks.length}>
        {bullets.map((bullet, i) => (
          <li
            key={i}
            data-depth={bullet.depth || undefined}
            style={{ paddingLeft: `${bullet.depth * 1.5}rem` }}
          >
            {bullet.done === null ? (
              <span aria-hidden className="o-md-dot" />
            ) : (
              <input
                type="checkbox"
                checked={bullet.done}
                readOnly
                className="o-md-task"
              />
            )}
            <span>{inline(bullet.text)}</span>
          </li>
        ))}
      </ul>,
    );
    bullets = [];
  };
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trimEnd();
    if (TABLE_ROW.test(line) && TABLE_RULE.test(lines[i + 1] ?? "")) {
      flush();
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && TABLE_ROW.test(lines[i]!)) {
        rows.push(cells(lines[i]!));
        i++;
      }
      i--;
      blocks.push(
        <div key={blocks.length} className="o-md-table">
          <table>
            <thead>
              <tr>
                {head.map((cell, c) => (
                  <th key={c}>{inline(cell)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r}>
                  {head.map((_, c) => (
                    <td key={c}>{inline(row[c] ?? "")}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    const bullet = /^(\s*)(?:[-*]|\d+\.)\s+(.*)$/.exec(line);
    if (bullet) {
      const task = /^\[( |x)\]\s*(.*)$/i.exec(bullet[2]!);
      bullets.push({
        depth: Math.min(3, Math.floor(bullet[1]!.length / 2)),
        text: task ? task[2]! : bullet[2]!,
        done: task ? task[1]!.toLowerCase() === "x" : null,
      });
      continue;
    }
    flush();
    if (!line.trim()) continue;
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push(<h3 key={blocks.length}>{inline(heading[2]!)}</h3>);
    } else {
      blocks.push(<p key={blocks.length}>{inline(line)}</p>);
    }
  }
  flush();
  return <div className="o-md">{blocks}</div>;
}
