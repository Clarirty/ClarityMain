import React from "react";
import { Badge, InlineEmpty } from "@/components/ui";
import { JOB_ERROR, JOB_STATUS, formatDateTime } from "../utils/bankLabels";

const WAITING = ["queued", "retrying", "waiting_quota"];

/** La cola de generación: un renglón por trabajo sin terminar, con su intento, estado y qué pasó o cuándo sigue. */
const BankQueue = ({ jobs }) => (
  <section className="banks-queue" aria-labelledby="banks-queue-title">
    <h3 id="banks-queue-title">Cola de generación</h3>
    {jobs.length === 0 ? <InlineEmpty>No hay trabajos en espera ni fallidos.</InlineEmpty> : (
      <ul>
        {jobs.map((job) => (
          <li key={job.id}>
            <span className="banks-queue__job">
              <strong>{job.positionName ?? "—"}</strong>
              <small>{job.variantNo != null ? `Variante ${job.variantNo} · ` : ""}intento {job.attempts} de {job.maxAttempts}</small>
            </span>
            <Badge variant={JOB_STATUS[job.status]?.variant}>{JOB_STATUS[job.status]?.label ?? job.status}</Badge>
            <span className="banks-queue__detail">
              {job.errorCode ? JOB_ERROR[job.errorCode] ?? job.errorCode : WAITING.includes(job.status) && job.nextAttemptAt ? `Próximo intento: ${formatDateTime(job.nextAttemptAt)}` : ""}
            </span>
          </li>
        ))}
      </ul>
    )}
  </section>
);

export default BankQueue;
