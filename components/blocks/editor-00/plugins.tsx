import { useState } from "react";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { FORMAT_TEXT_COMMAND, $createParagraphNode, $getSelection, $isRangeSelection } from "lexical";
import { $patchStyleText, $setBlocksType } from "@lexical/selection";
import { $createHeadingNode, $createQuoteNode } from "@lexical/rich-text";
import { INSERT_ORDERED_LIST_COMMAND, INSERT_UNORDERED_LIST_COMMAND, REMOVE_LIST_COMMAND } from "@lexical/list";

import { ContentEditable } from "@/components/editor/editor-ui/content-editable";
import { Button } from "@/components/ui/button";
import { type Lang } from "@/lib/i18n";

function Toolbar({ lang }: { lang: Lang }) {
  const [editor] = useLexicalComposerContext();

  function setHeading(tag: "h1" | "h2") {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        $setBlocksType(selection, () => $createHeadingNode(tag));
      }
    });
  }

  function setParagraph() {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        $setBlocksType(selection, () => $createParagraphNode());
      }
    });
  }

  function setQuote() {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        $setBlocksType(selection, () => $createQuoteNode());
      }
    });
  }

  function setColor(color: string) {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        $patchStyleText(selection, { color });
      }
    });
  }

  return (
    <div className="flex flex-wrap gap-2 border-b border-slate-200 bg-slate-50 p-2">
      <Button type="button" variant="outline" onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "bold")}>B</Button>
      <Button type="button" variant="outline" onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "italic")}>I</Button>
      <Button type="button" variant="outline" onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "underline")}>U</Button>
      <Button type="button" variant="outline" onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "strikethrough")}>S</Button>
      <Button type="button" variant="outline" onClick={() => setHeading("h1")}>H1</Button>
      <Button type="button" variant="outline" onClick={() => setHeading("h2")}>H2</Button>
      <Button type="button" variant="outline" onClick={() => setParagraph()}>P</Button>
      <Button type="button" variant="outline" onClick={() => setQuote()}>{lang === "es" ? "Cita" : "Quote"}</Button>
      <Button type="button" variant="outline" onClick={() => editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined)}>{lang === "es" ? "• Lista" : "• List"}</Button>
      <Button type="button" variant="outline" onClick={() => editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined)}>{lang === "es" ? "1. Lista" : "1. List"}</Button>
      <Button type="button" variant="outline" onClick={() => editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined)}>{lang === "es" ? "Quitar lista" : "No list"}</Button>
      <div className="ml-auto flex items-center gap-2">
        <span className="text-xs text-slate-500">{lang === "es" ? "Color de fuente" : "Font color"}</span>
        <input
          type="color"
          aria-label={lang === "es" ? "Color de fuente" : "Font color"}
          defaultValue="#111827"
          onChange={(event) => setColor(event.target.value)}
          className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-white p-1"
        />
      </div>
    </div>
  );
}

export function Plugins({ lang = "en" }: { lang?: Lang }) {
  const [floatingAnchorElem, setFloatingAnchorElem] = useState<HTMLDivElement | null>(null);

  const onRef = (_floatingAnchorElem: HTMLDivElement) => {
    if (_floatingAnchorElem !== null) {
      setFloatingAnchorElem(_floatingAnchorElem);
    }
  };

  return (
    <div className="relative">
      <Toolbar lang={lang} />
      <div className="relative">
        <RichTextPlugin
          contentEditable={
            <div className="">
              <div className="" ref={onRef}>
                <ContentEditable placeholder={lang === "es" ? "Empieza a escribir..." : "Start typing ..."} className="ContentEditable__root relative block min-h-40 overflow-auto px-4 py-3 focus:outline-none" />
              </div>
            </div>
          }
          ErrorBoundary={LexicalErrorBoundary}
        />
        <ListPlugin />
      </div>
    </div>
  );
}
