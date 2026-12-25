import { ParsedItalic } from "@/utils/parse-italic";
import { usePrintable } from "@/hooks/use-printable";
import { formatDocumentDate, getOrdinalSuffix } from "@/utils/date";
import { displayedDefenseDate } from "@/utils/thesis-dates";
import { format } from "date-fns";
import React from "react";

export const AbstractIndonesian = () => {
  const { document, profile } = usePrintable();
  const nextDoc = document?.getDocument();
  if (!nextDoc) return null;
  const { title, config, keywords } = nextDoc;

  return (
    <section className="new-page introduction">
      <h1
        style={{
          pageBreakBefore: "always",
          fontSize: "14pt",
          fontWeight: "bold",
          textTransform: "uppercase",
          textAlign: "center",
          marginBottom: "0.7cm",
        }}
        className="pra-title"
      >
        <span
          data-hxc-field="title"
          data-hxc-source="document.title"
          data-hxc-type="text"
        >
          <ParsedItalic text={title} />
        </span>
      </h1>

      <div
        style={{
          textAlign: "center",
          fontSize: "14pt",
          fontWeight: "bold",
          textTransform: "uppercase",
        }}
      >
        <span
          data-hxc-field="author"
          data-hxc-source="profile.name"
          data-hxc-type="text"
        >
          {profile?.name}
        </span>
      </div>
      <div
        style={{
          textAlign: "center",
          fontSize: "14pt",
          fontWeight: "bold",
          textTransform: "uppercase",
          marginBottom: "0.7cm",
        }}
      >
        NIM:
        <span
          data-hxc-field="nim"
          data-hxc-source="profile.nim"
          data-hxc-type="text"
        >
          {profile?.nim}
        </span>
      </div>

      <div
        style={{
          marginBottom: "0.7cm",
          fontSize: "12pt",
          lineHeight: "14.4pt",
        }}
      >
        <p style={{ textAlign: "center" }}>
          Tanggal Sidang :{" "}
          <span
            data-hxc-field="defenseDate"
            data-hxc-source="document.config.defenseDate"
            data-hxc-type="date"
          >
            {formatDocumentDate(displayedDefenseDate(config))}
          </span>
        </p>

        <p style={{ textAlign: "center" }}>
          Periode Wisuda :
          <span style={{ display: "inline-block", width: "120pt" }}>
            &nbsp;
          </span>
        </p>
      </div>

      <div
        style={{
          marginBottom: "0.7cm",
          fontSize: "12pt",
          lineHeight: "14.4pt",
        }}
      >
        <p style={{ textAlign: "center" }}>Program Studi Sistem Informasi</p>
        <p style={{ textAlign: "center" }}>Fakultas Sains dan Teknologi</p>
        <p style={{ textAlign: "center" }}>
          Universitas Islam Negeri Sultan Syarif Kasim Riau
        </p>
        <p style={{ textAlign: "center" }}>
          Jl. Soebrantas, No. 155, Pekanbaru
        </p>
      </div>

      <h1
        id="abstract-id"
        style={{
          textAlign: "center",
          fontSize: "12pt",
          marginBottom: "0.7cm",
          marginTop: "1.5cm",
        }}
      >
        ABSTRAK
      </h1>

      <div
        className="abstract-id"
        style={{ textAlign: "justify", fontSize: "12pt", lineHeight: "1.5" }}
      ></div>
      <p data-abstract-keywords="indonesian" style={{ marginTop: "1em" }}>
        <b>Kata Kunci: </b>{" "}
        {keywords.indonesian.map((k, i) => (
          <React.Fragment key={i}>
            <ParsedItalic text={k} />
            {i !== keywords.indonesian.length - 1 && ", "}
          </React.Fragment>
        ))}
      </p>
    </section>
  );
};
export const AbstractEnglish = () => {
  const { document, profile } = usePrintable();
  const nextDoc = document?.getDocument();
  if (!nextDoc) return null;
  const { title, config, keywords, altTitle } = nextDoc;

  const defense = displayedDefenseDate(config);

  return (
    <section
      className="new-page introduction italic"
      style={{ fontStyle: "italic" }}
    >
      <h1
        style={{
          pageBreakBefore: "always",
          fontSize: "14pt",
          fontWeight: "bold",
          textTransform: "uppercase",
          textAlign: "center",
          marginBottom: "0.7cm",
          fontStyle: "italic",
        }}
        className="pra-title"
      >
        <span
          data-hxc-field="alternateTitle"
          data-hxc-source="document.altTitle"
          data-hxc-type="text"
        >
          {altTitle || title}
        </span>
      </h1>

      <div
        style={{
          textAlign: "center",
          fontSize: "14pt",
          fontWeight: "bold",
          textTransform: "uppercase",
          fontStyle: "normal",
        }}
      >
        <span
          data-hxc-field="author"
          data-hxc-source="profile.name"
          data-hxc-type="text"
        >
          {profile?.name}
        </span>
      </div>
      <div
        style={{
          textAlign: "center",
          fontSize: "14pt",
          fontWeight: "bold",
          textTransform: "uppercase",
          marginBottom: "0.7cm",
          fontStyle: "normal",
        }}
      >
        NIM:
        <span
          data-hxc-field="nim"
          data-hxc-source="profile.nim"
          data-hxc-type="text"
        >
          {profile?.nim}
        </span>
      </div>

      <div
        style={{
          marginBottom: "0.7cm",
          fontSize: "12pt",
          lineHeight: "14.4pt",
        }}
      >
        {
          <p style={{ textAlign: "center", fontStyle: "italic" }}>
            Date of Final Exam:{" "}
            <span
              data-hxc-field="defenseDate"
              data-hxc-source="document.config.defenseDate"
              data-hxc-type="date"
            >
              {defense ? (
                <>
                  {format(defense, "MMMM dd")}
                  <sup>{getOrdinalSuffix(format(defense, "dd"))}</sup> {format(defense, "yyyy")}
                </>
              ) : "\u00a0"}
            </span>
          </p>
        }
        <p style={{ textAlign: "center", fontStyle: "italic" }}>
          Graduation Period:
          <span style={{ display: "inline-block", width: "120pt" }}>
            &nbsp;
          </span>
        </p>
      </div>

      <div
        style={{
          marginBottom: "0.7cm",
          fontSize: "12pt",
          lineHeight: "14.4pt",
        }}
      >
        <p style={{ textAlign: "center", fontStyle: "italic" }}>
          Department of Information System
        </p>
        <p style={{ textAlign: "center", fontStyle: "italic" }}>
          Faculty of Science and Technology
        </p>
        <p style={{ textAlign: "center", fontStyle: "italic" }}>
          State Islamic University of Sultan Syarif Kasim Riau
        </p>
        <p style={{ textAlign: "center", fontStyle: "italic" }}>
          Soebrantas Street, No. 155, Pekanbaru
        </p>
      </div>

      <h1
        id="abstract-en"
        style={{
          textAlign: "center",
          fontSize: "12pt",
          marginBottom: "0.7cm",
          marginTop: "1.5cm",
        }}
      >
        ABSTRACT
      </h1>

      <div
        className="abstract-en"
        style={{
          textAlign: "justify",
          fontSize: "12pt",
          lineHeight: "1.5",
          fontStyle: "italic",
        }}
      >
        {/* {abstractEn && (
                    <div dangerouslySetInnerHTML={{ __html: abstractEn }} />
                )} */}
        {/* {keywords?.english && (
                    <p style={{ marginTop: '1em' }}>
                        <b>Keywords: </b>
                        <span dangerouslySetInnerHTML={{ __html: keywords.english }} />
                    </p>
                )} */}
      </div>
      <p data-abstract-keywords="english" style={{ marginTop: "1em" }}>
        <b>Keywords: </b>{" "}
        {keywords.english.map((k, i) => (
          <span key={i}>
            {k}
            {i !== keywords.english.length - 1 && ", "}
          </span>
        ))}
      </p>
    </section>
  );
};
