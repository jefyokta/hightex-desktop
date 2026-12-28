import { Paper } from "@/components/paper";
import type { Document } from "@/editor/document";
import { sortAliases } from "@/utils/sort-aliases";
import { useEffect, useState } from "react";
import { AbbreviationRow, abbreviationColumns } from "./abbreviation-row";

type Abbrevation = Omit<Alias, "documentId">;

export const AbbrevationList = ({
  onReady,
  owner,
  embedded = false,
}: {
  onReady?: (ready: boolean) => void;
  owner: Document;
  embedded?: boolean;
}) => {
  const [abbrevations, setAbbrevations] = useState<Abbrevation[]>([]);
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");

  useEffect(() => {
    let alive = true;
    const loadAbbrevations = async () => {
      await owner.aliases.load();
      if (!alive) return;
      setAbbrevations(Array.from(owner.aliases.hints, ([key, value]) => ({ key, value })));
      onReady?.(true);
    };

    void loadAbbrevations();
    return () => {
      alive = false;
    };
  }, [owner, onReady]);

  const addAbbrevation = async () => {
    const normalizedKey = key.trim();
    const normalizedValue = value.trim();

    if (!normalizedKey || !normalizedValue) {
      return;
    }

    await owner.aliases.set(normalizedKey, normalizedValue);

    setAbbrevations((current) =>
      sortAliases([
        ...current.filter((item) => item.key !== normalizedKey),
        {
          key: normalizedKey,
          value: normalizedValue,
        },
      ]),
    );

    setKey("");
    setValue("");
  };

  const removeAbbrevation = async (item: Abbrevation) => {
    await owner.aliases.remove(item.key);

    setAbbrevations((current) =>
      current.filter((abbrevation) => abbrevation.key !== item.key),
    );
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") {
      return;
    }

    event.preventDefault();
    void addAbbrevation();
  };

  const content = (
    <>
      <div className={embedded ? "relative pr-10" : "relative mt-6"}>
        <div
          className="grid wrap-anywhere"
          style={{
            gridTemplateColumns: embedded ? "minmax(4rem, 1fr) 1rem minmax(0, 2fr)" : abbreviationColumns,
          }}
        >
          {abbrevations.map((item) => (
            <AbbreviationRow
              key={item.key}
              item={item}
              onRemove={() => void removeAbbrevation(item)}
            />
          ))}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <input
          value={key}
          onChange={(event) => setKey(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="API"
          className="w-32 rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
        />

        <span className="text-muted-foreground">=</span>

        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Application Programming Interface"
          className="min-w-0 flex-1 rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
        />
      </div>
    </>
  );

  return embedded ? content : (
    <Paper>
      <h1 className="text-[14pt] font-bold text-center mb-[10pt] mt-[10pt]">
        DAFTAR SINGKATAN
      </h1>
      {content}
    </Paper>
  );
};
