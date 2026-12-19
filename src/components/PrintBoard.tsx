import kabeerMark from "../assets/kabeer-mark.png";
import { PENDING_SECTIONS, type FinishedJob, type PendingJob, type RunningJob } from "../types/board";

type PrintBoardProps = {
  boardDate: string;
  pending: PendingJob[];
  running: RunningJob[];
  finished: FinishedJob[];
};

const EXACT_COLOR = {
  WebkitPrintColorAdjust: "exact" as const,
  printColorAdjust: "exact" as const,
};

export function PrintBoard({ boardDate, pending, running, finished }: PrintBoardProps) {
  return (
    <div className="print-only">
      <div style={{ border: "3px solid #000", fontFamily: "Arial, sans-serif" }}>
        <div
          style={{
            background: "#1e4fa3",
            color: "#fff",
            textAlign: "center",
            padding: "14px 10px 10px",
            ...EXACT_COLOR,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14 }}>
            <div
              style={{
                width: 50,
                height: 50,
                borderRadius: 10,
                background: "#fff",
                padding: 6,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                ...EXACT_COLOR,
              }}
            >
              <img
                src={kabeerMark}
                alt="Kabeer Packaging SPC"
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </div>
            <div style={{ textAlign: "left" }}>
              <div style={{ fontSize: 26, fontWeight: 900, letterSpacing: 1, lineHeight: 1 }}>
                KABEER PACKAGING SPC
              </div>
              <div style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.2 }}>
                كبير للتعبئة والتغليف ش ش و
              </div>
            </div>
          </div>
        </div>

        <div
          style={{
            background: "#1e4fa3",
            color: "#fff",
            textAlign: "center",
            padding: "5px",
            fontWeight: 800,
            fontSize: 13,
            letterSpacing: 1,
            borderTop: "2px solid #fff",
            ...EXACT_COLOR,
          }}
        >
          PRODUCTION UPDATES {boardDate}
        </div>

        <div
          style={{
            textAlign: "center",
            color: "#1e4fa3",
            fontWeight: 800,
            fontSize: 13,
            padding: "4px",
            borderBottom: "1px solid #000",
          }}
        >
          PENDING JOB
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <tbody>
            {PENDING_SECTIONS.map((section) => {
              const jobs = pending.filter((j) => j.section === section);
              return [
                <tr key={section + "-h"}>
                  <td style={{ width: 36, border: "1px solid #000", textAlign: "center", fontWeight: 800 }} />
                  <td
                    style={{
                      background: "#e30613",
                      color: "#fff",
                      textAlign: "center",
                      fontWeight: 900,
                      padding: "3px",
                      letterSpacing: 1,
                      border: "1px solid #000",
                      ...EXACT_COLOR,
                    }}
                  >
                    {section}
                  </td>
                </tr>,
                ...jobs.map((job, i) => (
                  <tr key={job.id}>
                    <td style={{ border: "1px solid #000", textAlign: "center", fontWeight: 800, padding: "3px" }}>
                      {i + 1}
                    </td>
                    <td style={{ border: "1px solid #000", padding: "3px 6px", fontWeight: 600 }}>{job.name}</td>
                  </tr>
                )),
                ...(jobs.length === 0
                  ? [
                      <tr key={section + "-e"}>
                        <td style={{ border: "1px solid #000" }} />
                        <td style={{ border: "1px solid #000", padding: "8px 6px" }} />
                      </tr>,
                    ]
                  : []),
              ];
            })}
          </tbody>
        </table>

        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, marginTop: 8 }}>
          <thead>
            <tr>
              <th style={{ width: 36, background: "#ffed00", border: "1px solid #000", ...EXACT_COLOR }} />
              <th
                style={{
                  background: "#ffed00",
                  border: "1px solid #000",
                  fontWeight: 900,
                  padding: "4px",
                  letterSpacing: 1,
                  ...EXACT_COLOR,
                }}
              >
                RUNNING JOB
              </th>
              <th
                style={{
                  width: "32%",
                  background: "#ffed00",
                  border: "1px solid #000",
                  fontWeight: 900,
                  padding: "4px",
                  letterSpacing: 1,
                  ...EXACT_COLOR,
                }}
              >
                LOCATION
              </th>
            </tr>
          </thead>
          <tbody>
            {running.map((job, i) => (
              <tr key={job.id}>
                <td style={{ border: "1px solid #000", textAlign: "center", fontWeight: 800, padding: "3px" }}>
                  {i + 1}
                </td>
                <td style={{ border: "1px solid #000", padding: "3px 6px", fontWeight: 600 }}>{job.name}</td>
                <td style={{ border: "1px solid #000", padding: "3px 6px", textAlign: "center", fontWeight: 600 }}>
                  {job.location}
                </td>
              </tr>
            ))}
            {running.length === 0 && (
              <tr>
                <td style={{ border: "1px solid #000", padding: "8px" }} />
                <td style={{ border: "1px solid #000", padding: "8px" }} />
                <td style={{ border: "1px solid #000", padding: "8px" }} />
              </tr>
            )}
          </tbody>
        </table>

        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, marginTop: 8 }}>
          <thead>
            <tr>
              <th style={{ width: 36, background: "#00a651", border: "1px solid #000", ...EXACT_COLOR }} />
              <th
                style={{
                  background: "#00a651",
                  color: "#fff",
                  border: "1px solid #000",
                  fontWeight: 900,
                  padding: "4px",
                  letterSpacing: 1,
                  ...EXACT_COLOR,
                }}
              >
                FINISHED JOB&nbsp;&nbsp;READY TO DELIVERY
              </th>
              <th style={{ width: "32%", background: "#00a651", border: "1px solid #000", ...EXACT_COLOR }} />
            </tr>
          </thead>
          <tbody>
            {finished.map((job, i) => (
              <tr key={job.id}>
                <td style={{ border: "1px solid #000", textAlign: "center", fontWeight: 800, padding: "3px" }}>
                  {i + 1}
                </td>
                <td style={{ border: "1px solid #000", padding: "3px 6px", fontWeight: 600 }}>{job.name}</td>
                <td style={{ border: "1px solid #000", padding: "3px 6px", textAlign: "center", fontWeight: 700 }}>
                  {job.qty != null ? `${job.qty.toLocaleString()} PS` : ""}
                </td>
              </tr>
            ))}
            {finished.length === 0 && (
              <tr>
                <td style={{ border: "1px solid #000", padding: "8px" }} />
                <td style={{ border: "1px solid #000", padding: "8px" }} />
                <td style={{ border: "1px solid #000", padding: "8px" }} />
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
