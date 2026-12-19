import { Mark } from "@tiptap/core";
import { UUIDAttributes } from "../uuid";
import { ReactMarkViewRenderer } from "@tiptap/react";
import { NoteComponent } from "./component";
import { notePresentation } from "./presentation";

export const Note = Mark.create({
  name: "note",
  renderHTML({ HTMLAttributes, mark }) {
    const presentation = notePresentation(mark.attrs.id);
    return [
      "abbr",
      {
        ...HTMLAttributes,
        title: HTMLAttributes["data-note"] ?? "",
        style: `background-color:${presentation.backgroundColor};mix-blend-mode:${presentation.mixBlendMode}`,
      },
      0,
    ];
  },
  addAttributes() {
    const uuid = UUIDAttributes();
    return {
      ...this.parent?.(),
      note: {
        default: "",
        parseHTML(element) {
          return element.getAttribute("data-note");
        },
        renderHTML(attributes) {
          return {
            "data-note": attributes.note,
          };
        },
      },
      created: {
        default: new Date().toISOString(),
        parseHTML(element) {
          return new Date(
            element.getAttribute("data-created") || new Date(),
          ).toISOString();
        },
        renderHTML(attributes) {
          return {
            "data-created": attributes.created,
          };
        },
      },
      ...uuid,
      // A note can span several text runs. Its shared mark ID is not a document anchor.
      id: {
        ...uuid.id,
        parseHTML: element => element.getAttribute("data-note-id") || uuid.id.parseHTML(element),
        renderHTML: attributes => ({ "data-note-id": attributes.id || null }),
      },
    };
  },
  addMarkView() {
    return ReactMarkViewRenderer(NoteComponent);
  },
});
