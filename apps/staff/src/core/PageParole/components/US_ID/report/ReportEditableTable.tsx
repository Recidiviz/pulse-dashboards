// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2026 Recidiviz, Inc.
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.
// =============================================================================

import { spacing, typography } from "@recidiviz/design-system";
import { rem } from "polished";
import { ReactNode, useEffect, useRef, useState } from "react";
import styled from "styled-components";

import { palette } from "~design-system";

import { ParoleBoardReportMode } from "../../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { newPhiRowId } from "../../../../../ParoleStore/report/newPhiRowId";
import { ResolvedRow } from "../../../../../ParoleStore/report/resolveSection";
import { EmptyState } from "../../shared";
import { MISSING_VALUE_TEXT } from "./constants";
import { NoLongerInAtlasNote } from "./NoLongerInAtlasNote";
import { ReportRowFlushContext } from "./ReportEditableCells";
import { ReportAddButton, ReportRemoveRowButton } from "./reportFieldControls";
import { ReportMissingValue } from "./ReportMissingValue";
import { ReportRowValues } from "./reportRowValues";
import { Removal, useRemoveWithUndo } from "./useRemoveWithUndo";

const TableWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: ${rem(spacing.md)};
`;

const Table = styled.table`
  ${typography.Sans14}
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  text-align: left;
`;

const HeaderCell = styled.th`
  color: ${palette.slate70};
  font-weight: 400;
  padding: 0 ${rem(spacing.lg)} ${rem(spacing.sm)} 0;
  border-bottom: 1px solid ${palette.slate10};
`;

// $continued drops the border under a row whose note follows on the next
// line, so the two read as one row.
const Cell = styled.td<{ $continued?: boolean }>`
  color: ${palette.pine1};
  padding: ${rem(spacing.md)} ${rem(spacing.lg)} ${rem(spacing.md)} 0;
  border-bottom: ${({ $continued }) =>
    $continued ? "none" : `1px solid ${palette.slate10}`};
  vertical-align: top;
  overflow-wrap: anywhere;
`;

const ActionsColumn = styled.col`
  width: ${rem(40)};
`;

const ActionsCell = styled(Cell)`
  padding-right: 0;
  text-align: right;
`;

const NoteCell = styled(Cell)`
  padding-top: 0;
`;

const RowLabel = styled.div`
  ${typography.Sans14}
  color: ${palette.pine1};
  margin-bottom: ${rem(spacing.xs)};
`;

/** What a column's control receives for one row. */
export type ReportEditableCell<Fields> = {
  row: ResolvedRow<Fields>;
  // Saves some of the row's values. A row the PHI added is created by its
  // first save.
  save: (changes: Partial<ReportRowValues<Fields>>) => Promise<void>;
  // Deletes the PHI's value for a field so Atlas's shows again.
  revert: (field: keyof Fields) => Promise<void>;
  // Whether the row comes from Atlas, so the cell marks the PHI's changes.
  marksEdits: boolean;
};

/** One column of a report table whose rows the PHI edits in place. */
export type ReportEditableColumn<Fields> = {
  header: string;
  // The column's width as a CSS length. Columns without one share the rest.
  width?: string;
  // Shows the row's value as text, in read mode and on a row no longer in
  // Atlas. Null shows the missing-value text.
  read: (row: ResolvedRow<Fields>) => ReactNode;
  // The field the column shows, so read mode can mark it Missing.
  field?: keyof Fields;
  // Renders the row's control, such as a ReportDateCell, which saves as the
  // PHI changes it.
  edit: (cell: ReportEditableCell<Fields>) => ReactNode;
};

/**
 * Returns the row order to show while the PHI edits, given the order shown
 * so far and the rows' IDs in the section's order. Rows already shown keep
 * their places. A new row goes after the row it follows in the section's
 * order, or first if it leads. Rows that left keep their places too, so one
 * restored with Undo returns to where it was.
 *
 * For example, with B and C swapped by a new date, and D new:
 *
 *   shown:    A  B  C
 *   section:  A  C  D  B
 *   result:   A  B  C  D
 *
 * @param order - The row IDs in the order shown so far.
 * @param ids - The rows' IDs, in the section's order.
 */
function holdRowOrder(
  order: ReadonlyArray<string>,
  ids: ReadonlyArray<string>,
): ReadonlyArray<string> {
  const shown = new Set(order);
  if (ids.every((id) => shown.has(id))) return order;
  const held = [...order];
  ids.forEach((id, index) => {
    if (shown.has(id)) return;
    // The row before it is in held by now, either shown or just placed.
    const before = index === 0 ? -1 : held.indexOf(ids[index - 1]);
    held.splice(before + 1, 0, id);
    shown.add(id);
  });
  return held;
}

/**
 * A table of report rows that the PHI edits in place, such as Programming,
 * where rows come from Atlas and the PHI can also add their own. It takes
 * rows and callbacks as props rather than reading the report.
 *
 * In edit mode:
 * - Every row from Atlas or the PHI shows each column's control, which saves
 *   as the PHI changes it. Controls on a row from Atlas mark the values the
 *   PHI changed, with Revert to Atlas version.
 * - Rows keep the order they had when editing began, so a save that changes
 *   what the section sorts by, such as a row's date, doesn't move the row.
 *   A row that arrives later goes after the row it follows in the section's
 *   order, and one restored with Undo returns to its place.
 * - Add opens a blank row at the bottom, where it stays. Nothing is saved
 *   until the PHI enters a value, and the row's first save creates it.
 * - Each row's remove button removes it and shows an undo toast. It first
 *   saves any text still waiting on a pause in typing, and waits for any
 *   save already in flight, so no save can land after the removal and bring
 *   the row back. A blank row that hasn't saved anything just closes, as
 *   does one whose saves all failed.
 * - A row the PHI edited that has dropped out of Atlas shows its values as
 *   text under its saved label, with "No longer in Atlas" and Remove.
 *
 * In read mode, for the review page and commissioners, every row shows as
 * text with no controls.
 *
 * @param mode - EDIT or READ. The report presenter picks it.
 * @param rows - The section's resolved rows, in the section's order. Read
 *   mode shows them in that order, and edit mode starts from it.
 * @param columns - What each column shows and how the PHI edits it.
 * @param itemName - Names one row in labels and messages, such as "Program"
 *   in "Remove Program".
 * @param emptyState - Shows in place of the table when there are no rows.
 * @param addLabel - The Add button's text, such as "Add Additional
 *   Programming".
 * @param newRow - Returns a blank row the PHI is adding, resolved the way
 *   resolveSection resolves a row the PHI added with no values.
 * @param onSave - Saves some of a row's values.
 * @param onRevert - Deletes the PHI's value for one field on a row from
 *   Atlas.
 * @param onRemove - Starts removing the row and returns the write and its
 *   undo, as ParoleBoardReportPresenter.removeRow does.
 * @param isMissing - Whether a row's field is required and empty, which read
 *   mode marks Missing in the column that shows the field.
 */
export function ReportEditableTable<Fields>({
  mode,
  rows,
  columns,
  itemName,
  emptyState,
  addLabel,
  newRow,
  onSave,
  onRevert,
  onRemove,
  isMissing,
}: {
  mode: ParoleBoardReportMode;
  rows: ReadonlyArray<ResolvedRow<Fields>>;
  columns: ReadonlyArray<ReportEditableColumn<Fields>>;
  itemName: string;
  emptyState: ReactNode;
  addLabel: string;
  newRow: (id: string) => ResolvedRow<Fields>;
  onSave: (
    row: ResolvedRow<Fields>,
    changes: Partial<ReportRowValues<Fields>>,
  ) => Promise<void>;
  onRevert: (row: ResolvedRow<Fields>, field: keyof Fields) => Promise<void>;
  onRemove: (row: ResolvedRow<Fields>) => Removal;
  isMissing?: (field: keyof Fields, rowId: string) => boolean;
}) {
  const editable = mode === "EDIT";
  // Rows the PHI added that the report listener hasn't sent back yet. Each
  // shows as a blank row until its first save comes back or the PHI closes
  // it.
  const [addedRowIds, setAddedRowIds] = useState<ReadonlyArray<string>>([]);
  // Rows with a save that succeeded, so removing one the PHI added removes
  // what was saved rather than only closing it.
  const savedRowIds = useRef(new Set<string>());
  // Each row's saves still in flight, which removing the row waits for.
  const pendingSaves = useRef(new Map<string, Set<Promise<void>>>());
  // The rows the listener sent last, which removeRow reads after it waits.
  const latestRowIds = useRef(new Set<string>());
  const [focusRowId, setFocusRowId] = useState<string>();
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  // Each row's registered text-cell flushes, and the function its cells
  // register them with, kept per row so it doesn't change between renders.
  const flushes = useRef(new Map<string, Set<() => Promise<void>>>());
  const registers = useRef(
    new Map<string, (flush: () => Promise<void>) => () => void>(),
  );

  const { remove } = useRemoveWithUndo({
    removedMessage: `${itemName} removed`,
    failedMessage: `${itemName} wasn't removed. Try again.`,
    undoFailedMessage: `${itemName} wasn't restored.`,
  });

  // Drops an added row once the listener sends it back, so it shows once.
  // Returning the same array when nothing arrived skips the re-render.
  useEffect(() => {
    const arrivedIds = new Set(rows.map((row) => row.id));
    latestRowIds.current = arrivedIds;
    setAddedRowIds((current) =>
      current.some((id) => arrivedIds.has(id))
        ? current.filter((id) => !arrivedIds.has(id))
        : current,
    );
  }, [rows]);

  // Moves focus into a row Add just opened.
  useEffect(() => {
    if (!focusRowId) return;
    bodyRef.current
      ?.querySelector(`[data-row-id="${focusRowId}"]`)
      ?.querySelector<HTMLElement>("button, input, textarea")
      ?.focus();
    setFocusRowId(undefined);
  }, [focusRowId]);

  // The order rows show in while the PHI edits, with the rows and mode it was
  // worked out for. It updates during render when the listener sends rows or
  // the mode changes, and starts over from the section's order when editing
  // begins again.
  const rowIds = rows.map((row) => row.id);
  const [heldOrder, setHeldOrder] = useState<{
    rows: ReadonlyArray<ResolvedRow<Fields>>;
    editable: boolean;
    order: ReadonlyArray<string>;
  }>({ rows, editable, order: rowIds });
  let order = heldOrder.order;
  if (heldOrder.rows !== rows || heldOrder.editable !== editable) {
    order =
      editable && heldOrder.editable ? holdRowOrder(order, rowIds) : rowIds;
    setHeldOrder({ rows, editable, order });
  }

  const rowsById = new Map(rows.map((row) => [row.id, row]));
  // One list, so a row keeps its controls, and the PHI's place in them, when
  // the listener sends back a row they added.
  const shownRows = editable
    ? order.flatMap((id) => {
        const row = rowsById.get(id);
        if (row) return [row];
        return addedRowIds.includes(id) ? [newRow(id)] : [];
      })
    : rows;

  const registerFor = (rowId: string) => {
    let register = registers.current.get(rowId);
    if (!register) {
      register = (flush) => {
        const rowFlushes = flushes.current.get(rowId) ?? new Set();
        rowFlushes.add(flush);
        flushes.current.set(rowId, rowFlushes);
        return () => rowFlushes.delete(flush);
      };
      registers.current.set(rowId, register);
    }
    return register;
  };

  const save = (
    row: ResolvedRow<Fields>,
    changes: Partial<ReportRowValues<Fields>>,
  ) => {
    const saving = onSave(row, changes);
    const rowSaves = pendingSaves.current.get(row.id) ?? new Set();
    rowSaves.add(saving);
    pendingSaves.current.set(row.id, rowSaves);
    // The cell that saved handles a failure, so this only records success.
    saving
      .then(
        () => savedRowIds.current.add(row.id),
        () => undefined,
      )
      .finally(() => rowSaves.delete(saving));
    return saving;
  };

  const addRow = () => {
    const id = newPhiRowId();
    setAddedRowIds((current) => [...current, id]);
    setHeldOrder((current) => ({ ...current, order: [...current.order, id] }));
    setFocusRowId(id);
  };

  const removeRow = async (row: ResolvedRow<Fields>) => {
    const unsavedText = [...(flushes.current.get(row.id) ?? [])];
    try {
      await Promise.all(unsavedText.map((flush) => flush()));
    } catch {
      // The cell shows that its save failed, and the row stays.
      return;
    }
    // A save in flight, such as a status the PHI just picked, has then
    // either created the row or failed.
    await Promise.allSettled([...(pendingSaves.current.get(row.id) ?? [])]);
    if (!latestRowIds.current.has(row.id) && !savedRowIds.current.has(row.id)) {
      setAddedRowIds((current) => current.filter((id) => id !== row.id));
      return;
    }
    remove(row.id, () => onRemove(row));
  };

  const columnCount = columns.length + (editable ? 1 : 0);

  const readCells = (row: ResolvedRow<Fields>, continued: boolean) =>
    columns.map((column) => (
      <Cell key={column.header} $continued={continued}>
        {!editable &&
        column.field !== undefined &&
        isMissing?.(column.field, row.id) ? (
          <ReportMissingValue />
        ) : (
          column.read(row) ?? MISSING_VALUE_TEXT
        )}
      </Cell>
    ));

  const editCells = (row: ResolvedRow<Fields>) =>
    columns.map((column) => (
      <Cell key={column.header}>
        {column.edit({
          row,
          save: (changes) => save(row, changes),
          revert: (field) => onRevert(row, field),
          marksEdits: row.status === "IN_ATLAS",
        })}
      </Cell>
    ));

  return (
    <TableWrapper>
      {shownRows.length === 0 ? (
        <EmptyState>{emptyState}</EmptyState>
      ) : (
        <Table>
          <colgroup>
            {columns.map((column) => (
              <col key={column.header} style={{ width: column.width }} />
            ))}
            {editable && <ActionsColumn />}
          </colgroup>
          <thead>
            <tr>
              {columns.map((column) => (
                <HeaderCell key={column.header} scope="col">
                  {column.header}
                </HeaderCell>
              ))}
              {editable && <HeaderCell scope="col" aria-label="Actions" />}
            </tr>
          </thead>
          <tbody ref={bodyRef}>
            {shownRows.map((row) => {
              const gone = row.status === "NO_LONGER_IN_ATLAS";
              return (
                <ReportRowFlushContext.Provider
                  key={row.id}
                  value={registerFor(row.id)}
                >
                  <tr data-row-id={row.id}>
                    {editable && !gone ? editCells(row) : readCells(row, gone)}
                    {editable && (
                      <ActionsCell $continued={gone}>
                        {!gone && (
                          <ReportRemoveRowButton
                            label={`Remove ${itemName}`}
                            onClick={() => removeRow(row)}
                          />
                        )}
                      </ActionsCell>
                    )}
                  </tr>
                  {gone && (
                    <tr>
                      <NoteCell colSpan={columnCount}>
                        {row.label && <RowLabel>{row.label}</RowLabel>}
                        {editable && (
                          <NoLongerInAtlasNote
                            label={row.label ?? itemName}
                            onRemove={() => removeRow(row)}
                          />
                        )}
                      </NoteCell>
                    </tr>
                  )}
                </ReportRowFlushContext.Provider>
              );
            })}
          </tbody>
        </Table>
      )}
      {editable && <ReportAddButton label={addLabel} onClick={addRow} />}
    </TableWrapper>
  );
}
