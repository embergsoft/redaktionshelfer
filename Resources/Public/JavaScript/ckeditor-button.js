// Button in the rich text editor. The window is an own page in a modal; it sends the
// finished HTML through a channel that only this one window knows.
import { Plugin } from "@ckeditor/ckeditor5-core";
import { ButtonView } from "@ckeditor/ckeditor5-ui";
import Modal from "@typo3/backend/modal.js";
import Notification from "@typo3/backend/notification.js";
import { MessageUtility } from "@typo3/backend/utility/message-utility.js";

const ICON = '<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M3 4.5h9M3 9h6M3 13.5h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M14 7l1.3 3.2L18.500 11.500l-3.200 1.300L14 16l-1.300-3.200L9.500 11.500l3.200-1.300z" fill="currentColor"/></svg>';

export class Redaktionshelfer extends Plugin {
  static get pluginName() { return "Redaktionshelfer"; }
  init() {
    const editor = this.editor, config = editor.config.get("redaktionshelfer");
    if (!config?.url) return;
    editor.ui.componentFactory.add("redaktionshelfer", (locale) => {
      const button = new ButtonView(locale);
      button.set({ label: config.label, icon: ICON, tooltip: true });
      button.bind("isEnabled").to(editor, "isReadOnly", (readOnly) => !readOnly);
      button.on("execute", () => this.open(config));
      return button;
    });
  }
  open(config) {
    const editor = this.editor, id = crypto.randomUUID(), channel = new BroadcastChannel(`redaktionshelfer-${id}`);
    const url = new URL(config.url, location.href); url.searchParams.set("channel", id);
    const modal = Modal.advanced({ type: Modal.types.iframe, title: config.label, content: url.toString(), size: Modal.sizes.full });
    modal.addEventListener("typo3-modal-hidden", () => channel.close());
    channel.onmessage = ({ data }) => {
      if (typeof data?.html !== "string") return;
      if (data.html) this.addText(data.html);
      modal.hideModal(); editor.editing.view.focus();
      if (Number.isInteger(data.picture?.uid)) this.addPicture(data.picture, config);
    };
  }
  // At the cursor, only what the preset allows. An empty paragraph on the side where text stands:
  // otherwise the first / last new paragraph would be merged with it.
  addText(html) {
    const { model, data } = this.editor, { selection } = model.document, start = selection.getFirstPosition(), end = selection.getLastPosition(), empty = "<p>&nbsp;</p>";
    const content = `${start.isAtStart ? "" : empty}${html}${end.isAtEnd ? "" : empty}`;
    model.insertContent(data.toModel(data.processor.toView(content)));
  }
  // Nothing is written to the database here: everything happens when the editor saves the form.
  addPicture(picture, { record, labels, label }) {
    const element = this.editor.ui.view.element, form = element.closest("form"), prefix = `data[${record.table}][${record.uid}]`;
    const tell = (type, text) => Notification[type](label, text.replace("{file}", picture.name), 12);
    // 1. the record has a field for files -> like a file chosen in the element browser
    const fields = [...(form?.querySelectorAll('[data-type="file"][data-object-group][data-form-field]') || [])].filter((f) => f.dataset.formField.startsWith(`${prefix}[`));
    const field = ["image", "assets", "media"].map((name) => fields.find((f) => f.dataset.formField === `${prefix}[${name}]`)).find(Boolean) || (record.table !== "tt_content" && fields[0]);
    if (field) {
      const max = Number(field.dataset.max) || Infinity, used = field.querySelectorAll('[data-object-uid]').length;
      if (used >= max) return tell("warning", labels.onlySaved);
      MessageUtility.send({ actionName: "typo3:foreignRelation:insert", objectGroup: field.dataset.objectGroup, table: "sys_file", uid: picture.uid });
      return tell("success", labels.attached);
    }
    // 2. content element without such a field -> own image element after it, created by the server
    // when the form is saved (Classes/Hook/CreatePictureElement.php)
    if (!form || record.table !== "tt_content" || record.translated) return tell("warning", labels.onlySaved);
    const box = document.createElement("div");
    box.className = "callout callout-info"; box.style.marginTop = "1rem"; box.dataset.redaktionshelferPicture = picture.uid;
    box.append(Object.assign(document.createElement("input"), { type: "hidden", name: `redaktionshelfer[pictures][${record.uid}][]`, value: picture.uid }));
    const text = document.createElement("span"), remove = document.createElement("button");
    text.textContent = `${labels.element.replace("{file}", picture.name)} `;
    Object.assign(remove, { type: "button", className: "btn btn-default btn-sm", textContent: labels.remove }); remove.onclick = () => box.remove();
    box.append(text, remove); (element.closest("typo3-rte-ckeditor-ckeditor5") || element).after(box);
    tell("success", labels.element);
  }
}
export default Redaktionshelfer;
