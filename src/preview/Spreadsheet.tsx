import { useEffect, useState } from 'react';
import type { WorkBook } from 'xlsx';

type Cell = string | number | boolean | Date | null | undefined;

/** Drawing every row of a huge sheet would stall the browser. */
const MOST_ROWS = 1000;
const MOST_COLUMNS = 60;

export default function Spreadsheet({ blob }: { blob: Blob }) {
  const [book, setBook] = useState<{ workbook: WorkBook; rows: (name: string) => Cell[][] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState(0);

  useEffect(() => {
    let active = true;
    void Promise.all([import('xlsx'), blob.arrayBuffer()])
      .then(([{ read, utils }, data]) => {
        const workbook = read(data, { type: 'array', cellFormula: false, cellHTML: false, sheetRows: MOST_ROWS + 1 });
        const rows = (name: string) => utils.sheet_to_json<Cell[]>(workbook.Sheets[name], { header: 1, raw: false, blankrows: true });
        if (active) setBook({ workbook, rows });
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [blob]);

  if (failed) return <div className="show-none"><h3>This spreadsheet couldn't be read</h3><p>You can still download it.</p></div>;
  if (!book) return null;
  const names = book.workbook.SheetNames;
  const rows = book.rows(names[sheet]);
  const columns = Math.min(MOST_COLUMNS, Math.max(0, ...rows.map((row) => row.length)));

  return (
    <div className="show-sheet">
      {names.length > 1 && (
        <div className="choice" role="group" aria-label="Sheet">
          {names.map((name, i) => <button key={name} type="button" aria-pressed={i === sheet} onClick={() => setSheet(i)}>{name}</button>)}
        </div>
      )}
      {(rows.length > MOST_ROWS || rows.some((row) => row.length > MOST_COLUMNS)) && <p className="say">This sheet is large, so only the start is shown.</p>}
      {rows.length === 0 ? <p>This sheet is empty.</p> : (
        <div className="sheet-scroll" tabIndex={0}>
          <table>
            <tbody>
              {rows.slice(0, MOST_ROWS).map((row, i) => (
                <tr key={i}>
                  <th scope="row">{i + 1}</th>
                  {Array.from({ length: columns }, (_, column) => <td key={column}>{row[column] === null || row[column] === undefined ? '' : String(row[column])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
