import {
  Database,
  Download,
  Info,
  Layers,
  Palette,
  PenLine,
  Quote,
  Plug,
} from "lucide-react";

export const settingsSections = [
  { id: "appearance", title: "settings.appearance", Icon: Palette },
  { id: "editor", title: "settings.editor.title", Icon: PenLine },
  { id: "export", title: "settings.export.export", Icon: Download },
  { id: "mcp", title: "mcp.title", Icon: Plug },
  { id: "zotero", title: "settings.zotero.zotero", Icon: Quote },
  { id: "categories", title: "settings.categories.title", Icon: Layers },
  { id: "data", title: "settings.data.title", Icon: Database },
  { id: "about", title: "settings.about.title", Icon: Info },
] as const;
