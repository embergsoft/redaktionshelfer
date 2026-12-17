// Button in the rich text editor. The window is an own page in a modal; it sends the
// finished HTML through a channel that only this one window knows.
import { Plugin } from "@ckeditor/ckeditor5-core";
import { ButtonView } from "@ckeditor/ckeditor5-ui";
import Modal from "@typo3/backend/modal.js";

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
      const fragment = editor.data.toModel(editor.data.processor.toView(data.html));
      editor.model.insertContent(fragment);   // at the cursor, only what the preset allows
      modal.hideModal(); editor.editing.view.focus();
    };
  }
}
export default Redaktionshelfer;
