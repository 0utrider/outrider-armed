/** The Defaults window: which states show on the token, in the effects panel only, or not at all. */
import { CSS, DATA_ID, I18N_ROOT } from "../constants.js";
import { COLUMNS, DEFAULT_MATRIX, MODES, ROWS, fullMatrix } from "../display/compose.js";

const t = (key) => game.i18n.localize(`${I18N_ROOT}.Window.${key}`);

export class DefaultsWindow extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${CSS}-defaults`,
    classes: [`${CSS}-window`],
    tag: "form",
    window: { title: `${I18N_ROOT}.Window.Title`, icon: "fa-solid fa-shield-halved" },
    position: { width: 520, height: "auto" },
    form: { handler: DefaultsWindow.save, closeOnSubmit: true },
    actions: { defaults: DefaultsWindow.restore },
  };

  async _renderHTML() {
    const matrix = fullMatrix(game.settings.get(DATA_ID, "display"));
    const select = (row, col) =>
      `<select name="${row}.${col}">${MODES.map(
        (m) => `<option value="${m}"${matrix[row][col] === m ? " selected" : ""}>${t(`Mode.${m}`)}</option>`,
      ).join("")}</select>`;
    return `
      <h3>${t("Defaults")}</h3>
      <p class="hint">${t("Hint")}</p>
      <table class="${CSS}-matrix">
        <thead><tr><th>${t("State")}</th>${COLUMNS.map((c) => `<th>${t(`Column.${c}`)}</th>`).join("")}</tr></thead>
        <tbody>${ROWS.map(
          (row) =>
            `<tr><th><span class="${CSS}-dot" data-row="${row}"></span>${t(`Row.${row}`)}</th>${COLUMNS.map(
              (col) => `<td>${select(row, col)}</td>`,
            ).join("")}</tr>`,
        ).join("")}</tbody>
      </table>
      <footer class="form-footer">
        <button type="button" data-action="defaults"><i class="fa-solid fa-rotate-left"></i> ${t("Reset")}</button>
        <button type="submit"><i class="fa-solid fa-floppy-disk"></i> ${t("Save")}</button>
      </footer>`;
  }

  _replaceHTML(html, content) {
    content.innerHTML = html;
  }

  /** Put the defaults in the form; nothing is stored until Save. */
  static restore() {
    for (const row of ROWS) {
      for (const col of COLUMNS) this.element.querySelector(`[name="${row}.${col}"]`).value = DEFAULT_MATRIX[row][col];
    }
  }

  static async save(_event, _form, formData) {
    await game.settings.set(DATA_ID, "display", fullMatrix(foundry.utils.expandObject(formData.object)));
  }
}
