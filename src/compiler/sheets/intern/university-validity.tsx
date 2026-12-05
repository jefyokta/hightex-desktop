import { usePrintable } from "@/hooks/use-printable";
// import { ParsedItalic } from "@/utils/parse-italic";
import { formatDate } from "@/utils/date";
import { name } from "@/utils/name";
import { ParsedItalic } from "@/utils/parse-italic";

export const UniversityConsent = () => {
  const { document, profile } = usePrintable();

  if (!document) return null;
  const doc = document.getDocument();
  return (
    <section className="introduction page-break new-page">
      <h1
        className="chapter"
        id="univ-consent"
        style={{ textTransform: "uppercase" }}
      >
        Lembar Pengesahan Program Studi
      </h1>
      <h1 className="chapter">
        <ParsedItalic text={doc.title} />
      </h1>

      <div
        style={{
          marginTop: "1.5cm",
          textAlign: "center",
        }}
      >
        <h1 className="chapter">LAPORAN KERJA PRAKTEK</h1>

        <div
          style={{
            fontSize: "13.5pt",
            marginBottom: "1.5cm",
            lineHeight: "16.2pt",
            marginTop: "1.5cm",
          }}
        >
          Oleh:
          <br />
          <br />
          <div
            style={{
              textTransform: "uppercase",
              fontWeight: "bold",
              marginTop: ".3cm",
            }}
          >
            {profile?.name}
          </div>
          <div
            style={{
              textTransform: "uppercase",
              fontWeight: "bold",
            }}
          >
            {profile?.nim}
          </div>
        </div>

        <div style={{ textAlign: "center" }}>
          Telah diperiksa dan disetujui sebagai Laporan Kerja Praktek
          <br />
          di Pekanbaru, pada tanggal{" "}
          {formatDate(
            doc.config.intern?.validity ?? doc.config.validityDate,
          )}{" "}
          <br />
          Pembimbing Kerja Praktek
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            marginTop: "50pt",
            marginBottom: "50pt",
          }}
        >
          <div style={{ textAlign: "center" }}>
            <span style={{ fontWeight: "bold" }}>
              {name(profile?.advisorName)}
            </span>
            <br />
            <span
              style={{
                fontWeight: "bold",
                paddingTop: "1px",
                display: "inline-block",
              }}
            >
              NIP. {profile?.advisorNip}
            </span>
          </div>
        </div>

        <div style={{ textAlign: "center" }}>
          Mengetahui,
          <br />
          Ketua Program Studi Sistem Informasi <br />
          Fakultas Sains dan Teknologi <br />
          Unversitas Islam Negeri Sultan Syarif Kasim Riau <br />
          Pekanbaru, pada tanggal{" "}
          {formatDate(doc.config.intern?.validity ?? doc.config.validityDate)}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            marginTop: "50pt",
            marginBottom: "50pt",
          }}
        >
          <div style={{ textAlign: "center" }}>
            <span style={{ fontWeight: "bold" }}>
              {name(doc.config.kaprodi?.name)}
            </span>
            <br />
            <span
              style={{
                fontWeight: "bold",
                paddingTop: "1px",
                display: "inline-block",
              }}
            >
              NIP. {doc.config.kaprodi?.nip}
            </span>
          </div>
        </div>
        {/* <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: "1cm",
            breakInside: "avoid",
          }}
        >
          <div
            style={{
              paddingTop: "5em",
              textAlign: "center",
              flex: 1,
              minWidth: 0,
              overflowWrap: "anywhere",
            }}
          >
            <b>Ketua Program Studi</b>

            <br />
            <br />
            <br />
            <br />
            <br />
            <br />

            <span style={{ fontWeight: "bold" }}>
              {name(doc.config.kaprodi?.name)}
            </span>

            <br />

            <span
              style={{
                fontWeight: "bold",
                paddingTop: "1px",
                display: "inline-block",
              }}
            >
              NIP. {doc.config.kaprodi?.nip}
            </span>
          </div>
          <div
            style={{
              paddingTop: "5em",
              textAlign: "center",
              flex: 1,
              minWidth: 0,
              overflowWrap: "anywhere",
            }}
          >
            <b>Pembimbing Kerja Praktek</b>

            <br />
            <br />
            <br />
            <br />
            <br />
            <br />

            <span style={{ fontWeight: "bold" }}>
              {name(profile?.advisorName)}
            </span>

            <br />

            <span
              style={{
                fontWeight: "bold",
                paddingTop: "1px",
                display: "inline-block",
              }}
            >
              NIP. {profile?.advisorNip}
            </span>
          </div>
        </div> */}
      </div>
    </section>
  );
};
